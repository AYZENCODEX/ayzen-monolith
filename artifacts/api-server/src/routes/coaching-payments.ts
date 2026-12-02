import { Router, type Request, type Response } from "express";
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import {
  db, coachingBatchesTable, coachingGuardiansTable, coachingInvoicesTable, coachingPaymentSettingsTable,
  coachingPaymentsTable, coachingStudentsTable,
} from "@workspace/db";
import {
  PAYMENT_LIMITS, daysLate, displayStatus, invoiceNumber, isPeriod, nextInvoiceStatus, periodOf, recentPeriods,
  summarizeInvoices, todayInDhaka, validateDueDay, validatePaymentNote, type InvoiceAction,
} from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission, type CoachingMembership } from "../lib/coaching-access";
import { enrolledCounts, HttpError, type Tx } from "../lib/coaching-enroll";
import { parseId } from "../lib/coaching-syllabus";
import { generateInvoices } from "../lib/coaching-invoices";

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

// POST /api/coaching/payments/generate — create this month's missing invoices for my workspace (the cron does it for everyone daily).
router.post("/coaching/payments/generate", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  if (!m) return;
  const period = periodOf(todayInDhaka());
  const { created } = await generateInvoices({ period, workspaceId: m.workspaceId });
  res.json({ period, created });
});

// PUT /api/coaching/payments/settings  { invoiceDueDay } — applies to invoices created from now on.
router.put("/coaching/payments/settings", requireAuth, async (req, res): Promise<void> => {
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
router.post("/coaching/invoices/:id/claim", requireAuth, (req, res) => mutate(req, res, async (m) => {
  const id = idParam(req);
  const note = readNote(req.body, "note");
  return db.transaction(async (tx) => {
    const inv = await lockInvoice(tx, m.workspaceId, id);
    const next = targetStatus(inv, "claim");
    const now = new Date();
    const [pay] = await tx.insert(P).values({
      workspaceId: m.workspaceId, invoiceId: inv.id, method: "cash", amount: inv.amount, status: "claimed",
      claimSource: "manual", note, claimedBy: m.userId, claimedAt: now,
    }).returning({ id: P.id });
    await tx.update(I).set({ status: next, updatedAt: now }).where(eq(I.id, inv.id));
    return { invoice: { id: inv.id, status: next }, paymentId: pay.id };
  });
}));

// POST /api/coaching/invoices/:id/mark-paid  { note? } — the teacher took the cash: claim + verify in one step.
router.post("/coaching/invoices/:id/mark-paid", requireAuth, (req, res) => mutate(req, res, async (m) => {
  const id = idParam(req);
  const note = readNote(req.body, "note");
  return db.transaction(async (tx) => {
    const inv = await lockInvoice(tx, m.workspaceId, id);
    const next = targetStatus(inv, "mark_paid");
    const now = new Date();
    const [pay] = await tx.insert(P).values({
      workspaceId: m.workspaceId, invoiceId: inv.id, method: "cash", amount: inv.amount, status: "verified",
      claimSource: "manual", note, claimedBy: m.userId, claimedAt: now, verifiedBy: m.userId, verifiedAt: now,
    }).returning({ id: P.id });
    await tx.update(I).set({ status: next, paidAt: now, updatedAt: now }).where(eq(I.id, inv.id));
    return { invoice: { id: inv.id, status: next }, paymentId: pay.id };
  });
}));

// POST /api/coaching/invoices/:id/void  { note? } — cancel an invoice that should never have been billed.
router.post("/coaching/invoices/:id/void", requireAuth, (req, res) => mutate(req, res, async (m) => {
  const id = idParam(req);
  const note = readNote(req.body, "note");
  return db.transaction(async (tx) => {
    const inv = await lockInvoice(tx, m.workspaceId, id);
    const next = targetStatus(inv, "void");
    await tx.update(I).set({ status: next, voidNote: note, updatedAt: new Date() }).where(eq(I.id, inv.id));
    return { invoice: { id: inv.id, status: next } };
  });
}));

/** Confirm or reject one open claim. The invoice row is locked first, so two clicks (or two people) cannot both win. */
async function reviewClaim(m: CoachingMembership, paymentId: number, action: "confirm" | "reject", reason: string | null) {
  return db.transaction(async (tx) => {
    const [first] = await tx.select({ invoiceId: P.invoiceId }).from(P)
      .where(and(eq(P.id, paymentId), eq(P.workspaceId, m.workspaceId))).limit(1);
    if (!first) throw new HttpError(404, { error: "Payment claim not found" });
    const inv = await lockInvoice(tx, m.workspaceId, first.invoiceId);
    const [pay] = await tx.select().from(P).where(eq(P.id, paymentId)).for("update");
    if (!pay || pay.status !== "claimed") {
      throw new HttpError(409, { error: "This claim was already handled.", code: "CLAIM_ALREADY_HANDLED" });
    }
    const next = targetStatus(inv, action);
    const now = new Date();
    await tx.update(P).set({
      status: action === "confirm" ? "verified" : "rejected",
      rejectReason: action === "reject" ? reason : null,
      verifiedBy: m.userId, verifiedAt: now, updatedAt: now,
    }).where(eq(P.id, paymentId));
    await tx.update(I).set({ status: next, paidAt: action === "confirm" ? now : null, updatedAt: now }).where(eq(I.id, inv.id));
    return { invoice: { id: inv.id, status: next }, paymentId };
  });
}

// POST /api/coaching/payments/:id/confirm — the cash arrived: invoice becomes paid.
router.post("/coaching/payments/:id/confirm", requireAuth, (req, res) => mutate(req, res, async (m) => {
  return reviewClaim(m, idParam(req), "confirm", null);
}));

// POST /api/coaching/payments/:id/reject  { reason? } — "payment ashe nai": invoice goes back to unpaid (status rejected).
router.post("/coaching/payments/:id/reject", requireAuth, (req, res) => mutate(req, res, async (m) => {
  return reviewClaim(m, idParam(req), "reject", readNote(req.body, "reason"));
}));

export default router;
