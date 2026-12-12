import { Router, type Request, type Response } from "express";
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import {
  db, coachingBatchesTable, coachingGuardiansTable, coachingInvoicesTable, coachingPaymentSettingsTable,
  coachingPaymentsTable, coachingStudentsTable,
} from "@workspace/db";
import {
  PAYMENT_LIMITS, daysLate, displayStatus, invoiceNumber, isPeriod, nextInvoiceStatus, periodOf, recentPeriods,
  claimSettlement, outstandingAmount, summarizeInvoices, todayInDhaka, validateDueDay, validatePaymentNote,
  type InvoiceAction,
} from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission, type CoachingMembership } from "../lib/coaching-access";
import { enrolledCounts, HttpError, type Tx } from "../lib/coaching-enroll";
import { parseId } from "../lib/coaching-syllabus";
import { generateInvoices, invoiceGaps } from "../lib/coaching-invoices";
import { sensitiveWriteLimiter } from "../middlewares/security";
import { writeAudit, clientIp } from "../lib/coaching-audit";

const router = Router();
const B = coachingBatchesTable;
const S = coachingStudentsTable;
const G = coachingGuardiansTable;
const I = coachingInvoicesTable;
const P = coachingPaymentsTable;
const PS = coachingPaymentSettingsTable;

// Every query is scoped by the caller's workspaceId; ids, periods and filters from the client are validated, never trusted.
// Payments are owner-only for now: both permissions (payments.view, payments.verify) are held by the owner role only.

const DUE_LIST_MAX = 2000;

function sendError(res: Response, e: unknown): boolean {
  if (e instanceof HttpError) { res.status(e.status).json(e.body); return true; }
  return false;
}

function bad(res: Response, error: string): null { res.status(400).json({ error }); return null; }

/** Shared ?batchId= & ?q= filters. Sends a 400 and returns null on bad input. */
function listFilters(req: Request, res: Response, ws: number): { conds: SQL[] } | null {
  const conds: SQL[] = [eq(I.workspaceId, ws)];
  const rawBatch = req.query.batchId;
  if (rawBatch !== undefined && rawBatch !== "") {
    const batchId = parseId(rawBatch);
    if (!batchId) return bad(res, "Invalid batch id");
    conds.push(eq(I.batchId, batchId));
  }
  const q = String(req.query.q ?? "").trim().slice(0, 80);
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    conds.push(or(
      ilike(S.fullName, pattern),
      ilike(S.nickname, pattern),
      inArray(I.studentId, db.select({ id: G.studentId }).from(G).where(and(eq(G.workspaceId, ws), ilike(G.phone, pattern)))),
    )!);
  }
  return { conds };
}

const invoiceSelect = {
  id: I.id, period: I.period, batchId: I.batchId, batchName: B.name, studentId: I.studentId,
  fullName: S.fullName, nickname: S.nickname, amount: I.amount, dueAt: I.dueAt, status: I.status, paidAt: I.paidAt,
  // The guardian to call: the first one on file.
  phone: sql<string | null>`(select g.phone from coaching_guardians g where g.student_id = ${I.studentId} and g.workspace_id = ${I.workspaceId} order by g.id limit 1)`,
};
type InvoiceRow = {
  id: number; period: string; batchId: number; batchName: string; studentId: number; fullName: string; nickname: string | null;
  amount: number; dueAt: string; status: string; paidAt: Date | null; phone: string | null;
};
interface ClaimInfo { paymentId: number; claimedAt: string; note: string | null; source: string }

/** Open (not yet verified) cash claims for these invoices. */
async function openClaims(ws: number, invoiceIds: number[]): Promise<Map<number, ClaimInfo>> {
  const map = new Map<number, ClaimInfo>();
  if (invoiceIds.length === 0) return map;
  const rows = await db.select().from(P)
    .where(and(eq(P.workspaceId, ws), eq(P.status, "claimed"), inArray(P.invoiceId, invoiceIds)));
  for (const p of rows) map.set(p.invoiceId, { paymentId: p.id, claimedAt: p.claimedAt.toISOString(), note: p.note, source: p.claimSource });
  return map;
}

function invoiceDto(r: InvoiceRow, today: string, claim?: ClaimInfo) {
  const unpaid = r.status === "pending" || r.status === "rejected" || r.status === "claimed";
  return {
    id: r.id, number: invoiceNumber(r.period, r.id), period: r.period,
    batchId: r.batchId, batchName: r.batchName, studentId: r.studentId, fullName: r.fullName, nickname: r.nickname,
    phone: r.phone, amount: r.amount, dueAt: r.dueAt,
    status: r.status, display: displayStatus({ status: r.status, dueAt: r.dueAt }, today),
    daysLate: unpaid ? daysLate(r.dueAt, today) : 0,
    paidAt: r.paidAt ? r.paidAt.toISOString() : null,
    claim: claim ?? null,
  };
}

async function dueDayOf(ws: number): Promise<number> {
  const [row] = await db.select({ d: PS.invoiceDueDay }).from(PS).where(eq(PS.workspaceId, ws)).limit(1);
  return row?.d ?? PAYMENT_LIMITS.defaultDueDay;
}

// ---------------------------------------------------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------------------------------------------------

// GET /api/coaching/payments/overview?period=YYYY-MM — "Payment Batch": collection per batch for one month.
router.get("/coaching/payments/overview", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.view");
  if (!m) return;
  const ws = m.workspaceId;
  const today = todayInDhaka();
  const currentPeriod = periodOf(today);
  const period = req.query.period === undefined || req.query.period === "" ? currentPeriod : String(req.query.period);
  if (!isPeriod(period)) { res.status(400).json({ error: "Invalid period (use YYYY-MM)" }); return; }

  const [rows, batches, [claims], dueDay] = await Promise.all([
    db.select({ batchId: I.batchId, amount: I.amount, status: I.status, dueAt: I.dueAt }).from(I)
      .where(and(eq(I.workspaceId, ws), eq(I.period, period))),
    db.select({ id: B.id, name: B.name, status: B.status, monthlyFee: B.monthlyFee }).from(B)
      .where(eq(B.workspaceId, ws)).orderBy(asc(B.status), asc(sql`lower(${B.name})`)),
    db.select({ n: count() }).from(P).where(and(eq(P.workspaceId, ws), eq(P.status, "claimed"))),
    dueDayOf(ws),
  ]);

  const withInvoices = new Set(rows.map((r) => r.batchId));
  const shown = batches.filter((b) => b.status === "active" || withInvoices.has(b.id));
  const enrolled = await enrolledCounts(ws, shown.map((b) => b.id));

  res.json({
    today, period, currentPeriod, periods: recentPeriods(today), dueDay,
    canGenerate: period === currentPeriod,
    pendingClaims: Number(claims?.n ?? 0),
    totals: summarizeInvoices(rows, today),
    batches: shown.map((b) => ({
      id: b.id, name: b.name, status: b.status, monthlyFee: b.monthlyFee, enrolled: enrolled.get(b.id) ?? 0,
      ...summarizeInvoices(rows.filter((r) => r.batchId === b.id), today),
    })),
  });
});

// GET /api/coaching/payments/due?batchId=&q=&scope=overdue|all — everything not collected yet, oldest due date first.
router.get("/coaching/payments/due", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.view");
  if (!m) return;
  const ws = m.workspaceId;
  const today = todayInDhaka();
  const f = listFilters(req, res, ws);
  if (!f) return;
  const scope = req.query.scope === "all" ? "all" : "overdue";

  const conds = [...f.conds, inArray(I.status, ["pending", "rejected", "claimed"])];
  if (scope === "overdue") conds.push(sql`${I.dueAt} < ${today}::date`);

  const rows = await db.select(invoiceSelect).from(I)
    .innerJoin(S, eq(S.id, I.studentId)).innerJoin(B, eq(B.id, I.batchId))
    .where(and(...conds))
    .orderBy(asc(I.dueAt), asc(sql`lower(${S.fullName})`), asc(I.id))
    .limit(DUE_LIST_MAX + 1);
  const truncated = rows.length > DUE_LIST_MAX;
  const shown = rows.slice(0, DUE_LIST_MAX);
  const claims = await openClaims(ws, shown.filter((r) => r.status === "claimed").map((r) => r.id));

  res.json({
    today, scope, truncated,
    summary: summarizeInvoices(shown, today),
    invoices: shown.map((r) => invoiceDto(r, today, claims.get(r.id))),
  });
});

// GET /api/coaching/invoices?period=YYYY-MM|all&status=&batchId=&q=&limit=&offset=
router.get("/coaching/invoices", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.view");
  if (!m) return;
  const ws = m.workspaceId;
  const today = todayInDhaka();
  const f = listFilters(req, res, ws);
  if (!f) return;

  const rawPeriod = req.query.period === undefined || req.query.period === "" ? periodOf(today) : String(req.query.period);
  if (rawPeriod !== "all") {
    if (!isPeriod(rawPeriod)) { res.status(400).json({ error: "Invalid period (use YYYY-MM or all)" }); return; }
    f.conds.push(eq(I.period, rawPeriod));
  }
  const limit = Math.min(PAYMENT_LIMITS.pageSizeMax, Math.max(1, parseInt(String(req.query.limit ?? PAYMENT_LIMITS.pageSizeDefault), 10) || PAYMENT_LIMITS.pageSizeDefault));
  const offset = Math.max(0, parseInt(String(req.query.offset ?? "0"), 10) || 0);

  // Summary ignores the status filter, so the chips above the list keep showing the whole month.
  const summaryRows = await db.select({ amount: I.amount, status: I.status, dueAt: I.dueAt }).from(I)
    .innerJoin(S, eq(S.id, I.studentId)).where(and(...f.conds));

  const status = String(req.query.status ?? "all");
  const conds = [...f.conds];
  switch (status) {
    case "pending": conds.push(eq(I.status, "pending"), sql`${I.dueAt} >= ${today}::date`); break;
    case "overdue": conds.push(eq(I.status, "pending"), sql`${I.dueAt} < ${today}::date`); break;
    case "claimed": case "paid": case "rejected": case "void": conds.push(eq(I.status, status)); break;
    case "all": break;
    default: res.status(400).json({ error: "Invalid status" }); return;
  }

  const [{ n: total }] = await db.select({ n: count() }).from(I).innerJoin(S, eq(S.id, I.studentId)).where(and(...conds));
  const rows = await db.select(invoiceSelect).from(I)
    .innerJoin(S, eq(S.id, I.studentId)).innerJoin(B, eq(B.id, I.batchId))
    .where(and(...conds))
    .orderBy(desc(I.period), asc(sql`lower(${S.fullName})`), asc(I.id))
    .limit(limit).offset(offset);
  const claims = await openClaims(ws, rows.filter((r) => r.status === "claimed").map((r) => r.id));

  res.json({
    today, period: rawPeriod, total: Number(total), limit, offset,
    summary: summarizeInvoices(summaryRows, today),
    invoices: rows.map((r) => invoiceDto(r, today, claims.get(r.id))),
  });
});

// GET /api/coaching/payments/history?status=&method=&q=&limit=&offset= — every payment attempt, newest first.
router.get("/coaching/payments/history", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.view");
  if (!m) return;
  const status = String(req.query.status ?? "all");
  const method = String(req.query.method ?? "all");
  if (!["all", "claimed", "verified", "rejected"].includes(status)) { res.status(400).json({ error: "Invalid status" }); return; }
  if (!["all", "cash", "gateway"].includes(method)) { res.status(400).json({ error: "Invalid method" }); return; }
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? "25"), 10) || 25));
  const offset = Math.max(0, parseInt(String(req.query.offset ?? "0"), 10) || 0);
  const where = sql`p.workspace_id = ${m.workspaceId}
    ${status === "all" ? sql`` : sql`AND p.status = ${status}`}
    ${method === "all" ? sql`` : sql`AND p.method = ${method}`}
    ${q ? sql`AND (s.full_name ILIKE ${"%" + q.replace(/[%_]/g, "") + "%"} OR s.nickname ILIKE ${"%" + q.replace(/[%_]/g, "") + "%"})` : sql``}`;
  const [rows, tot] = await Promise.all([
    db.execute(sql`SELECT p.id, p.method, p.amount, p.status, p.claim_source AS "source", p.note, p.reject_reason AS "rejectReason",
        p.claimed_at AS "claimedAt", p.verified_at AS "verifiedAt", i.id AS "invoiceId", i.period, s.id AS "studentId",
        s.full_name AS "fullName", b.name AS "batchName"
      FROM coaching_payments p JOIN coaching_invoices i ON i.id = p.invoice_id
      JOIN coaching_students s ON s.id = i.student_id JOIN coaching_batches b ON b.id = i.batch_id
      WHERE ${where} ORDER BY p.claimed_at DESC, p.id DESC LIMIT ${limit} OFFSET ${offset}`),
    db.execute(sql`SELECT count(*)::int AS n FROM coaching_payments p JOIN coaching_invoices i ON i.id = p.invoice_id
      JOIN coaching_students s ON s.id = i.student_id WHERE ${where}`),
  ]);
  res.json({ total: Number(((tot as any).rows ?? [])[0]?.n ?? 0), limit, offset, payments: (rows as any).rows ?? [] });
});

// GET /api/coaching/payments/revenue?months=6 — billed vs collected per month, by method, by batch.
router.get("/coaching/payments/revenue", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.view");
  if (!m) return;
  const months = Math.min(24, Math.max(1, parseInt(String(req.query.months ?? "6"), 10) || 6));
  const from = sql`to_char(date_trunc('month', current_date) - ((${months}::int - 1) * interval '1 month'), 'YYYY-MM')`;
  // Collected money and its method breakdown are ONE number seen two ways: both are summed from the verified payment
  // rows (`coaching_payments`, status = 'verified'), which is the ledger the business actually holds. Reading `collected`
  // off invoices with status = 'paid' used to disagree with the breakdown the moment a student paid part of an invoice
  // (500 taka verified: total said 0, cash said 500). A paid invoice is now always covered by its verified rows, and a
  // partially paid one contributes exactly what was paid.
  const [monthly, methods, batches] = await Promise.all([
    db.execute(sql`SELECT i.period,
        COALESCE(sum(i.amount) FILTER (WHERE i.status <> 'void'), 0)::int AS billed,
        COALESCE(sum(v.paid), 0)::int AS collected
      FROM coaching_invoices i
      LEFT JOIN (
        SELECT p.invoice_id, COALESCE(sum(p.amount), 0)::int AS paid
        FROM coaching_payments p
        WHERE p.workspace_id = ${m.workspaceId} AND p.status = 'verified'
        GROUP BY p.invoice_id
      ) v ON v.invoice_id = i.id
      WHERE i.workspace_id = ${m.workspaceId} AND i.period >= ${from}
      GROUP BY i.period ORDER BY i.period`),
    db.execute(sql`SELECT p.method, count(*)::int AS n, COALESCE(sum(p.amount), 0)::int AS amount
      FROM coaching_payments p JOIN coaching_invoices i ON i.id = p.invoice_id
      WHERE p.workspace_id = ${m.workspaceId} AND p.status = 'verified' AND i.period >= ${from} GROUP BY p.method ORDER BY amount DESC`),
    db.execute(sql`SELECT b.id, b.name, COALESCE(sum(v.paid), 0)::int AS collected,
        COALESCE(sum(i.amount) FILTER (WHERE i.status <> 'void'), 0)::int AS billed
      FROM coaching_invoices i JOIN coaching_batches b ON b.id = i.batch_id
      LEFT JOIN (
        SELECT p.invoice_id, COALESCE(sum(p.amount), 0)::int AS paid
        FROM coaching_payments p
        WHERE p.workspace_id = ${m.workspaceId} AND p.status = 'verified'
        GROUP BY p.invoice_id
      ) v ON v.invoice_id = i.id
      WHERE i.workspace_id = ${m.workspaceId} AND i.period >= ${from} GROUP BY b.id, b.name ORDER BY collected DESC LIMIT 12`),
  ]);
  res.json({ months, monthly: (monthly as any).rows ?? [], methods: (methods as any).rows ?? [], batches: (batches as any).rows ?? [] });
});

// GET /api/coaching/payments/claims — "Verify Requests": cash claims waiting for the teacher, oldest first.
router.get("/coaching/payments/claims", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.verify");
  if (!m) return;
  const today = todayInDhaka();
  const rows = await db.select({
    paymentId: P.id, claimedAt: P.claimedAt, note: P.note, source: P.claimSource, ...invoiceSelect,
  }).from(P)
    .innerJoin(I, eq(I.id, P.invoiceId)).innerJoin(S, eq(S.id, I.studentId)).innerJoin(B, eq(B.id, I.batchId))
    .where(and(eq(P.workspaceId, m.workspaceId), eq(P.status, "claimed")))
    .orderBy(asc(P.claimedAt), asc(P.id)).limit(200);
  res.json({
    today,
    claims: rows.map((r) => ({
      ...invoiceDto(r, today),
      paymentId: r.paymentId, claimedAt: r.claimedAt.toISOString(), note: r.note, source: r.source,
    })),
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Writes (all need payments.verify and an active workspace)
// ---------------------------------------------------------------------------------------------------------------------

// POST /api/coaching/payments/generate  { period? } — create the missing invoices of a month (default: this one) for my workspace.
// Also says why some students got none (fee 0), so an empty result is never a mystery.
router.post("/coaching/payments/generate", requireAuth, sensitiveWriteLimiter, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  if (!m) return;
  const current = periodOf(todayInDhaka());
  const asked = (req.body as { period?: unknown } | undefined)?.period;
  const period = asked === undefined || asked === "" ? current : String(asked);
  if (!isPeriod(period) || period > current) { res.status(400).json({ error: "Pick this month or an earlier one (YYYY-MM)" }); return; }
  const { created } = await generateInvoices({ period, workspaceId: m.workspaceId });
  await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "invoices.generated", entity: "coaching_invoice", meta: { period, created: Array.isArray(created) ? created.length : created }, ip: clientIp(req) });
  res.json({ period, created, ...(await invoiceGaps(m.workspaceId, period)) });
});

// POST /api/coaching/invoices  { studentId, batchId, period, amount, dueAt? } — one invoice by hand (fee 0 batches, extras, back-dating).
router.post("/coaching/invoices", requireAuth, sensitiveWriteLimiter, (req, res) => mutate(req, res, async (m) => {
  const b = (req.body ?? {}) as { studentId?: unknown; batchId?: unknown; period?: unknown; amount?: unknown; dueAt?: unknown };
  const studentId = Number(b.studentId), batchId = Number(b.batchId), amount = Number(b.amount);
  const period = String(b.period ?? periodOf(todayInDhaka()));
  if (!Number.isInteger(studentId) || studentId <= 0 || !Number.isInteger(batchId) || batchId <= 0) throw new HttpError(400, { error: "Pick a student and a batch" });
  if (!isPeriod(period)) throw new HttpError(400, { error: "Invalid month (use YYYY-MM)" });
  if (!Number.isInteger(amount) || amount <= 0 || amount > 10_000_000) throw new HttpError(400, { error: "Amount must be a whole number of taka above 0" });
  const ok = await db.execute(sql`SELECT e.id FROM coaching_enrollments e
    WHERE e.workspace_id = ${m.workspaceId} AND e.student_id = ${studentId} AND e.batch_id = ${batchId} AND e.status = 'active' LIMIT 1`);
  const enrollmentId = ((ok as any).rows ?? [])[0]?.id;
  if (!enrollmentId) throw new HttpError(404, { error: "That student is not actively enrolled in that batch" });
  const day = await dueDayOf(m.workspaceId);
  const dueAt = typeof b.dueAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.dueAt) ? b.dueAt : `${period}-${String(day).padStart(2, "0")}`;
  const r: any = await db.execute(sql`INSERT INTO coaching_invoices (workspace_id, batch_id, student_id, enrollment_id, period, amount, due_at)
    VALUES (${m.workspaceId}, ${batchId}, ${studentId}, ${enrollmentId}, ${period}, ${amount}, ${dueAt}::date)
    ON CONFLICT (batch_id, student_id, period) WHERE status <> 'void' DO NOTHING RETURNING id`);
  const id = (r?.rows ?? [])[0]?.id;
  if (!id) throw new HttpError(409, { error: "That student already has an invoice for this month in this batch" });
  await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "invoice.created", entity: "coaching_invoice", entityId: id, meta: { studentId, batchId, period }, ip: clientIp(req) });
  return { id };
}));

// PUT /api/coaching/payments/settings  { invoiceDueDay } — applies to invoices created from now on.
router.put("/coaching/payments/settings", requireAuth, sensitiveWriteLimiter, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  if (!m) return;
  const parsed = validateDueDay((req.body as { invoiceDueDay?: unknown } | undefined)?.invoiceDueDay);
  if (!parsed.ok) { res.status(400).json({ error: parsed.error }); return; }
  await db.insert(PS).values({ workspaceId: m.workspaceId, invoiceDueDay: parsed.value })
    .onConflictDoUpdate({ target: PS.workspaceId, set: { invoiceDueDay: parsed.value, updatedAt: new Date() } });
  res.json({ dueDay: parsed.value });
});

const STATE_MESSAGE: Record<string, string> = {
  paid: "This invoice is already paid.",
  claimed: "A payment claim is waiting for you. Confirm or reject it on Verify Requests.",
  void: "This invoice was cancelled.",
  pending: "This invoice has no payment claim to review.",
  rejected: "This invoice has no payment claim to review.",
};

async function lockInvoice(tx: Tx, ws: number, id: number) {
  const [inv] = await tx.select().from(I).where(and(eq(I.id, id), eq(I.workspaceId, ws))).for("update");
  if (!inv) throw new HttpError(404, { error: "Invoice not found" });
  return inv;
}

/**
 * Taka still owed on `inv`, from the verified ledger rows (the only money the business actually holds). Anything
 * written against the invoice must be this remainder, so a second record of the same invoice can never over-collect
 * it. Throws 409 when there is nothing left to collect.
 */
async function outstandingFor(tx: Tx, inv: { id: number; amount: number }): Promise<number> {
  const [sum] = await tx
    .select({ total: sql<number>`COALESCE(SUM(${P.amount}), 0)::int` })
    .from(P)
    .where(and(eq(P.invoiceId, inv.id), eq(P.status, "verified")));
  const outstanding = outstandingAmount(inv.amount, Number(sum?.total ?? 0));
  if (outstanding <= 0) {
    throw new HttpError(409, {
      error: "This invoice is already fully collected.", code: "ALREADY_SETTLED", status: "paid",
    });
  }
  return outstanding;
}

/**
 * Repair an invoice that a claim left behind. A WhatsApp claim used to write the `claimed` payment without moving the
 * invoice, so confirm/reject hit INVALID_STATE on a `pending` invoice and the claim could never be reviewed. Under the
 * invoice lock the invoice is moved to `claimed` (the transition `claim` allows from pending/rejected), and paid/void
 * invoices are returned untouched so `targetStatus` can answer with its usual 409.
 */
async function claimDriftedInvoice(tx: Tx, inv: { id: number; status: string }) {
  const claimed = nextInvoiceStatus(inv.status, "claim");
  if (!claimed) return inv;
  await tx.update(I).set({ status: claimed, updatedAt: new Date() }).where(eq(I.id, inv.id));
  return { ...inv, status: claimed };
}

/** The status `action` moves `inv` to, or a 409 that says why not. */
function targetStatus(inv: { status: string }, action: InvoiceAction): string {
  const next = nextInvoiceStatus(inv.status, action);
  if (!next) throw new HttpError(409, { error: STATE_MESSAGE[inv.status] ?? "Not allowed for this invoice.", code: "INVALID_STATE", status: inv.status });
  return next;
}

function readNote(body: unknown, key: string): string | null {
  const parsed = validatePaymentNote((body as Record<string, unknown> | undefined)?.[key]);
  if (!parsed.ok) throw new HttpError(400, { error: parsed.error });
  return parsed.value;
}

function idParam(req: Request): number {
  const id = parseId(req.params.id);
  if (!id) throw new HttpError(400, { error: "Invalid id" });
  return id;
}

async function mutate(req: Request, res: Response, fn: (m: CoachingMembership) => Promise<unknown>): Promise<void> {
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  if (!m) return;
  try {
    res.json(await fn(m));
  } catch (e) {
    if (sendError(res, e)) return;
    throw e;
  }
}

// POST /api/coaching/invoices/:id/claim  { note? } — "the guardian says they paid cash"; waits on Verify Requests.
// (Phase 5 adds the same claim from a guardian's WhatsApp "paid" reply.)
router.post("/coaching/invoices/:id/claim", requireAuth, sensitiveWriteLimiter, (req, res) => mutate(req, res, async (m) => {
  const id = idParam(req);
  const note = readNote(req.body, "note");
  const out = await db.transaction(async (tx) => {
    const inv = await lockInvoice(tx, m.workspaceId, id);
    const next = targetStatus(inv, "claim");
    const now = new Date();
    const outstanding = await outstandingFor(tx, inv);
    const [pay] = await tx.insert(P).values({
      workspaceId: m.workspaceId, invoiceId: inv.id, method: "cash", amount: outstanding, status: "claimed",
      claimSource: "manual", note, claimedBy: m.userId, claimedAt: now,
    }).returning({ id: P.id });
    await tx.update(I).set({ status: next, updatedAt: now }).where(eq(I.id, inv.id));
    return { invoice: { id: inv.id, status: next, amount: inv.amount, claimed: outstanding }, paymentId: pay.id };
  });
  await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "payment.claimed", entity: "coaching_payment", entityId: out.paymentId, meta: { invoiceId: out.invoice.id }, ip: clientIp(req) });
  return out;
}));

// POST /api/coaching/invoices/:id/mark-paid  { note? } — the teacher took the cash: claim + verify in one step.
router.post("/coaching/invoices/:id/mark-paid", requireAuth, sensitiveWriteLimiter, (req, res) => mutate(req, res, async (m) => {
  const id = idParam(req);
  const note = readNote(req.body, "note");
  const out = await db.transaction(async (tx) => {
    const inv = await lockInvoice(tx, m.workspaceId, id);
    const next = targetStatus(inv, "mark_paid");
    const now = new Date();
    // A student may already have paid part of this invoice (500 of 2,000 taka, verified). "Mark paid" collects the
    // REST, not the full amount again: writing the invoice amount on top of the verified 500 would claim 2,500 taka
    // of ledger for a 2,000 taka invoice and make every collected total disagree with the payment rows.
    const outstanding = await outstandingFor(tx, inv);
    const [pay] = await tx.insert(P).values({
      workspaceId: m.workspaceId, invoiceId: inv.id, method: "cash", amount: outstanding, status: "verified",
      claimSource: "manual", note, claimedBy: m.userId, claimedAt: now, verifiedBy: m.userId, verifiedAt: now,
    }).returning({ id: P.id });
    await tx.update(I).set({ status: next, paidAt: now, updatedAt: now }).where(eq(I.id, inv.id));
    return { invoice: { id: inv.id, status: next, amount: inv.amount, remaining: 0 }, paymentId: pay.id, collected: outstanding };
  });
  await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "invoice.marked_paid", entity: "coaching_invoice", entityId: out.invoice.id, meta: { paymentId: out.paymentId }, ip: clientIp(req) });
  return out;
}));

// POST /api/coaching/invoices/:id/void  { note? } — cancel an invoice that should never have been billed.
router.post("/coaching/invoices/:id/void", requireAuth, sensitiveWriteLimiter, (req, res) => mutate(req, res, async (m) => {
  const id = idParam(req);
  const note = readNote(req.body, "note");
  const out = await db.transaction(async (tx) => {
    const inv = await lockInvoice(tx, m.workspaceId, id);
    const next = targetStatus(inv, "void");
    await tx.update(I).set({ status: next, voidNote: note, updatedAt: new Date() }).where(eq(I.id, inv.id));
    return { invoice: { id: inv.id, status: next } };
  });
  await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "invoice.voided", entity: "coaching_invoice", entityId: out.invoice.id, ip: clientIp(req) });
  return out;
}));

/** Confirm or reject one open claim. The invoice row is locked first, so two clicks (or two people) cannot both win. */
async function reviewClaim(m: CoachingMembership, paymentId: number, action: "confirm" | "reject", reason: string | null) {
  return db.transaction(async (tx) => {
    const [first] = await tx.select({ invoiceId: P.invoiceId }).from(P)
      .where(and(eq(P.id, paymentId), eq(P.workspaceId, m.workspaceId))).limit(1);
    if (!first) throw new HttpError(404, { error: "Payment claim not found" });
    const locked = await lockInvoice(tx, m.workspaceId, first.invoiceId);
    const [pay] = await tx.select().from(P).where(eq(P.id, paymentId)).for("update");
    if (!pay || pay.status !== "claimed") {
      throw new HttpError(409, { error: "This claim was already handled.", code: "CLAIM_ALREADY_HANDLED" });
    }
    // A claimed payment means the invoice belongs in `claimed`; older WhatsApp claims never moved it, so repair first.
    const inv = locked.status === "claimed" ? locked : await claimDriftedInvoice(tx, locked);
    const now = new Date();
    await tx.update(P).set({
      status: action === "confirm" ? "verified" : "rejected",
      rejectReason: action === "reject" ? reason : null,
      verifiedBy: m.userId, verifiedAt: now, updatedAt: now,
    }).where(eq(P.id, paymentId));
    // A student may legitimately have paid part of the invoice (500 of a 2,000 taka invoice). Confirming
    // that claim must not settle the invoice: count what is actually verified on this invoice and only go
    // to `paid` when it covers the total. A short payment goes back to `pending` (confirm_partial) so the
    // rest stays collectible and keeps being reminded — the ledger keeps the verified 500 either way.
    let next: string;
    let invoiceAmount = 0;
    let settlement: { total: number; remaining: number; overpaid: number; settled: boolean } | null = null;
    if (action === "confirm") {
      const [sum] = await tx
        .select({ total: sql<number>`COALESCE(SUM(${P.amount}), 0)::int` })
        .from(P)
        .where(and(eq(P.invoiceId, inv.id), eq(P.status, "verified")));
      const [amountRow] = await tx.select({ amount: I.amount }).from(I).where(eq(I.id, inv.id));
      invoiceAmount = Number(amountRow?.amount ?? 0);
      const settled = claimSettlement({ invoiceAmount, claimAmount: Number(sum?.total ?? 0) });
      settlement = settled;
      const decision = nextInvoiceStatus(inv.status, settled.settled ? "confirm" : "confirm_partial");
      if (!decision) throw new HttpError(409, { error: "Invoice cannot move from its current state", code: "INVOICE_STATE_CONFLICT" });
      next = decision;
    } else {
      next = targetStatus(inv, action);
    }
    await tx.update(I).set({ status: next, paidAt: next === "paid" ? now : null, updatedAt: now }).where(eq(I.id, inv.id));
    return {
      invoice: { id: inv.id, status: next, amount: invoiceAmount, remaining: settlement?.remaining ?? 0 },
      paymentId,
    };
  });
}

// POST /api/coaching/payments/:id/confirm — the cash arrived: invoice becomes paid.
router.post("/coaching/payments/:id/confirm", requireAuth, sensitiveWriteLimiter, (req, res) => mutate(req, res, async (m) => {
  const out = await reviewClaim(m, idParam(req), "confirm", null);
  await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "payment.confirmed", entity: "coaching_payment", entityId: out.paymentId, meta: { invoiceId: out.invoice.id }, ip: clientIp(req) });
  return out;
}));

// POST /api/coaching/payments/:id/reject  { reason? } — "payment ashe nai": invoice goes back to unpaid (status rejected).
router.post("/coaching/payments/:id/reject", requireAuth, sensitiveWriteLimiter, (req, res) => mutate(req, res, async (m) => {
  const out = await reviewClaim(m, idParam(req), "reject", readNote(req.body, "reason"));
  await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "payment.rejected", entity: "coaching_payment", entityId: out.paymentId, meta: { invoiceId: out.invoice.id }, ip: clientIp(req) });
  return out;
}));

export default router;
