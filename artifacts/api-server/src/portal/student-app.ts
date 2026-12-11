/**
 * portal/student-app.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Backend for the standalone student app at `/student` (OKAS student portal v2).
 *
 * This is the same data the Okass console writes, read through a second,
 * least-privilege door. The threat model is unchanged from
 * routes/student-portal.ts: the attacker is a logged-in student account.
 *
 * Rules, so a reviewer can check them in one pass:
 *   1. The student id ALWAYS comes from the verified session
 *      (`coaching_students.portal_user_id`) — never from a body, query or path.
 *      The only ids a student surface accepts are ids of *things*
 *      (a class session, an invoice), and every one of those is resolved with
 *      an ownership-aware read (`assertOwnedResource`, or an EXISTS join in SQL)
 *      that answers 404 on a foreign row so existence never leaks.
 *   2. Staff roles (admin/dev/moderator/team_leader) may not use the student
 *      surface: an admin who also studies must use the audited console
 *      endpoints instead. See `assertStudentSurfaceRole`.
 *   3. Writes re-check ownership atomically in SQL (INSERT ... SELECT ... WHERE
 *      student_id = $me) so a race cannot attach a payment claim to someone
 *      else's invoice.
 *   4. Every handler validates its input through the pure validators below;
 *      nothing reaches SQL unchecked, and lengths are capped.
 *
 * The router is built by a factory with an injected `auth` handler and repo so
 * the security tests in student-app.test.ts can drive the real HTTP handlers
 * with fabricated rows and no database.
 */

import { Router, type Request, type RequestHandler, type Response } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { todayInDhaka } from "@ayzen/coaching-core";
// Type-only import: it is what pulls the Express.Request.user augmentation in.
import type {} from "../middlewares/auth";

// ── Errors ───────────────────────────────────────────────────────────────────

export class StudentAppError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status = 400, message?: string) {
    super(message ?? code);
    this.name = "StudentAppError";
    this.code = code;
    this.status = status;
  }
}

const STAFF_ROLES = new Set(["admin", "dev", "moderator", "team_leader"]);

/** Ids are Postgres int4; anything else is a client bug, not a probe surface. */
export function parsePositiveId(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isInteger(raw) && raw > 0 && raw <= 2_147_483_647 ? raw : null;
  }
  if (typeof raw !== "string" || !/^\d{1,10}$/.test(raw.trim())) return null;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 2_147_483_647 ? parsed : null;
}

/** Role guard for the student surface. Unknown/blank roles are refused. */
export function assertStudentSurfaceRole(role: string | null | undefined): void {
  const normalized = (role ?? "").trim().toLowerCase();
  if (normalized === "") throw new StudentAppError("role_unresolved", 403);
  if (STAFF_ROLES.has(normalized)) throw new StudentAppError("staff_account_not_student", 403);
}

/**
 * The single ownership gate. A row that is missing AND a row that belongs to
 * another student both answer the same 404 code, so a probe cannot tell
 * "no such invoice" from "not your invoice".
 */
export function assertOwnedResource<T extends { studentId: number }>(
  row: T | null | undefined,
  studentId: number,
  code: string,
): T {
  if (!row || Number(row.studentId) !== Number(studentId)) {
    throw new StudentAppError(code, 404);
  }
  return row;
}

// ── Input validation (pure) ──────────────────────────────────────────────────

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseIsoDate(value: unknown): string | null {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10) === value ? value : null;
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00.000Z`);
  const to = Date.parse(`${toIso}T00:00:00.000Z`);
  return Math.round((to - from) / 86_400_000);
}

function cleanReason(value: unknown, { required }: { required: boolean }): string | null {
  if (value === undefined || value === null || value === "") {
    if (required) throw new StudentAppError("reason_required", 400);
    return null;
  }
  if (typeof value !== "string") throw new StudentAppError("invalid_reason", 400);
  const trimmed = value.trim();
  if (required && trimmed.length < 3) throw new StudentAppError("reason_required", 400);
  if (trimmed.length > 500) throw new StudentAppError("invalid_reason", 400);
  return trimmed === "" ? null : trimmed;
}

export interface AbsenceRequestInput {
  batchId: number | null;
  fromDate: string;
  toDate: string;
  reason: string;
}

export function validateAbsenceRequest(body: unknown, todayIso: string): AbsenceRequestInput {
  const input = (body ?? {}) as Record<string, unknown>;
  const fromDate = parseIsoDate(input.fromDate);
  const toDate = parseIsoDate(input.toDate);
  if (!fromDate) throw new StudentAppError("invalid_from_date", 400);
  if (!toDate) throw new StudentAppError("invalid_to_date", 400);
  if (daysBetween(fromDate, toDate) < 0) throw new StudentAppError("invalid_date_range", 400);
  if (daysBetween(fromDate, toDate) > 60) throw new StudentAppError("date_range_too_long", 400);
  if (daysBetween(todayIso, fromDate) > 120) throw new StudentAppError("from_date_too_far", 400);
  const batchId = input.batchId === undefined || input.batchId === null ? null : parsePositiveId(input.batchId);
  if (input.batchId !== undefined && input.batchId !== null && batchId === null) {
    throw new StudentAppError("invalid_batch", 400);
  }
  return { batchId, fromDate, toDate, reason: cleanReason(input.reason, { required: true }) as string };
}

export interface BackupRequestInput {
  batchId: number | null;
  missedDate: string;
  preferredDate: string;
  preferredTime: string;
  reason: string | null;
}

export function validateBackupRequest(body: unknown, todayIso: string): BackupRequestInput {
  const input = (body ?? {}) as Record<string, unknown>;
  const missedDate = parseIsoDate(input.missedDate);
  const preferredDate = parseIsoDate(input.preferredDate);
  if (!missedDate) throw new StudentAppError("invalid_missed_date", 400);
  if (!preferredDate) throw new StudentAppError("invalid_preferred_date", 400);
  if (daysBetween(missedDate, preferredDate) < 0) throw new StudentAppError("invalid_date_range", 400);
  if (daysBetween(todayIso, preferredDate) < 0) throw new StudentAppError("preferred_date_in_past", 400);
  if (daysBetween(todayIso, preferredDate) > 60) throw new StudentAppError("preferred_date_too_far", 400);
  const preferredTime = typeof input.preferredTime === "string" ? input.preferredTime.trim() : "";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTime)) throw new StudentAppError("invalid_preferred_time", 400);
  const batchId = input.batchId === undefined || input.batchId === null ? null : parsePositiveId(input.batchId);
  if (input.batchId !== undefined && input.batchId !== null && batchId === null) {
    throw new StudentAppError("invalid_batch", 400);
  }
  return {
    batchId,
    missedDate,
    preferredDate,
    preferredTime,
    reason: cleanReason(input.reason, { required: false }),
  };
}

/**
 * What a student can pick on the fees page. The ledger itself only knows
 * ('cash','gateway') (migration 137 CHECK), so a wallet/bank claim is stored as
 * method='gateway' with the wallet folded into gateway_ref — see toLedgerMethod.
 */
export const PAYMENT_METHODS = ["bkash", "nagad", "bank", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface PaymentClaimInput {
  method: PaymentMethod;
  amount: number;
  reference: string | null;
}

export function toLedgerMethod(input: PaymentClaimInput): { method: "cash" | "gateway"; gatewayRef: string | null } {
  if (input.method === "cash") return { method: "cash", gatewayRef: input.reference };
  return { method: "gateway", gatewayRef: `${input.method}:${input.reference}` };
}

export function validatePaymentClaim(body: unknown): PaymentClaimInput {
  const input = (body ?? {}) as Record<string, unknown>;
  const method = typeof input.method === "string" ? input.method.trim().toLowerCase() : "";
  if (!PAYMENT_METHODS.includes(method as PaymentMethod)) throw new StudentAppError("invalid_method", 400);
  const amount = typeof input.amount === "number" ? input.amount : Number.parseInt(String(input.amount ?? ""), 10);
  if (!Number.isInteger(amount) || amount <= 0 || amount > 10_000_000) throw new StudentAppError("invalid_amount", 400);
  const rawRef = input.reference === undefined || input.reference === null ? "" : String(input.reference).trim();
  if (rawRef.length > 64) throw new StudentAppError("invalid_reference", 400);
  if (method !== "cash" && !/^[A-Za-z0-9._-]{4,64}$/.test(rawRef)) throw new StudentAppError("invalid_reference", 400);
  return { method: method as PaymentMethod, amount, reference: rawRef === "" ? null : rawRef };
}

// ── Shapes ───────────────────────────────────────────────────────────────────

export interface StudentScope {
  studentId: number;
  workspaceId: number;
  studentCode: string;
}

export interface ScheduleItem {
  sessionId: number;
  batchId: number;
  batchName: string;
  subject: string;
  sessionDate: string;
  startTime: string | null;
  endTime: string | null;
  location: string | null;
  topicTitle: string | null;
  status: string;
  myAttendance: string | null;
}

export interface ClassDetail extends ScheduleItem {
  /** Present so assertOwnedResource can prove the row belongs to the caller. */
  studentId: number;
  topicCompleted: boolean;
  note: string | null;
  attendanceNote: string | null;
}

export interface StudentRequestRow {
  id: number;
  kind: "absence" | "backup";
  status: string;
  createdAt: string;
  fromDate: string | null;
  toDate: string | null;
  preferredDate: string | null;
  preferredTime: string | null;
  reason: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
}

export type FeedKind = "notice" | "class" | "fees" | "result";

export interface FeedItem {
  id: string;
  kind: FeedKind;
  title: string;
  body: string;
  at: string;
  unread: boolean;
}

export interface FeedParts {
  notes: { id: number; title: string; body: string; publishedAt: string }[];
  decisions: { id: number; kind: "absence" | "backup"; status: string; at: string; note: string | null }[];
  invoices: { id: number; amount: number; dueAt: string; at: string; status: string }[];
  tests: { id: number; title: string; percentage: number; at: string }[];
}

/** Inbox is derived from the student's OWN rows: nothing new is stored, so
 *  there is no second copy of a notice that can drift from the source. */
export function buildActivityFeed(parts: FeedParts, limit = 40): FeedItem[] {
  const items: FeedItem[] = [];
  for (const note of parts.notes) {
    items.push({
      id: `note:${note.id}`,
      kind: "notice",
      title: note.title,
      body: note.body,
      at: note.publishedAt,
      unread: true,
    });
  }
  for (const decision of parts.decisions) {
    items.push({
      id: `${decision.kind}:${decision.id}`,
      kind: "class",
      title: `${decision.kind === "absence" ? "Absence" : "Backup class"} request ${decision.status}`,
      body: decision.note ?? (decision.kind === "absence" ? "Your absence request was reviewed." : "Your backup class request was reviewed."),
      at: decision.at,
      unread: true,
    });
  }
  for (const invoice of parts.invoices) {
    items.push({
      id: `invoice:${invoice.id}`,
      kind: "fees",
      title: `Invoice BDT ${invoice.amount} due ${invoice.dueAt}`,
      body: invoice.status === "pending" ? "Payment not received yet." : `Status: ${invoice.status}.`,
      at: invoice.at,
      unread: true,
    });
  }
  for (const test of parts.tests) {
    items.push({
      id: `test:${test.id}`,
      kind: "result",
      title: test.title,
      body: `Scored ${test.percentage}%.`,
      at: test.at,
      unread: true,
    });
  }
  return items
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, Math.max(1, Math.min(limit, 100)));
}

// ── Repo interface (db impl below, fake impl in tests) ───────────────────────

export interface StudentAppRepo {
  resolveScope(userId: number): Promise<StudentScope | null>;
  listSchedule(scope: StudentScope, fromIso: string, toIso: string): Promise<ScheduleItem[]>;
  getClassDetail(scope: StudentScope, sessionId: number): Promise<ClassDetail | null>;
  listRequests(scope: StudentScope): Promise<StudentRequestRow[]>;
  createAbsenceRequest(scope: StudentScope, input: AbsenceRequestInput, userId: number): Promise<StudentRequestRow>;
  createBackupRequest(scope: StudentScope, input: BackupRequestInput, userId: number): Promise<StudentRequestRow>;
  getFeedParts(scope: StudentScope): Promise<FeedParts>;
  /** Unscoped single-invoice read on purpose: the route then proves ownership
   *  with assertOwnedResource so the IDOR test drives the same code path. */
  getInvoice(invoiceId: number): Promise<{ id: number; studentId: number; amount: number; status: string; paid: number } | null>;
  createPaymentClaim(
    scope: StudentScope,
    invoice: { id: number; amount: number },
    input: PaymentClaimInput,
    userId: number,
  ): Promise<{ id: number; status: string }>;
}

// ── Router factory ───────────────────────────────────────────────────────────

function sendError(res: Response, error: unknown): void {
  if (error instanceof StudentAppError) {
    res.status(error.status).json({ error: error.code, code: error.code.toUpperCase() });
    return;
  }
  if ((error as { code?: string })?.code === "23505") {
    res.status(409).json({ error: "duplicate", code: "DUPLICATE" });
    return;
  }
  if ((error as { code?: string })?.code === "42P01") {
    // Optional table not provisioned yet: say so instead of a 500.
    res.status(409).json({ error: "not_provisioned", code: "NOT_PROVISIONED" });
    return;
  }
  console.error("[student-app] unhandled", error);
  res.status(500).json({ error: "portal_unavailable", code: "PORTAL_UNAVAILABLE" });
}

export interface StudentAppDeps {
  auth: RequestHandler;
  repo: StudentAppRepo;
}

export function createStudentAppRouter({ auth, repo }: StudentAppDeps): Router {
  const router = Router();

  /** Resolve the caller's own student record, or answer 401/403 and return null. */
  async function scopeFor(req: Request, res: Response): Promise<StudentScope | null> {
    const user = req.user;
    if (!user || !user.userId) {
      res.status(401).json({ error: "Unauthorized", code: "NO_TOKEN" });
      return null;
    }
    try {
      assertStudentSurfaceRole(user.role);
    } catch (error) {
      sendError(res, error);
      return null;
    }
    const scope = await repo.resolveScope(user.userId);
    if (!scope) {
      res.status(403).json({
        error: "no_student_record",
        code: "NO_STUDENT_RECORD",
        solution: "This account is not linked to an Okass student record. Ask the coaching office to link it.",
      });
      return null;
    }
    return scope;
  }

  const handler = (fn: (req: Request, res: Response, scope: StudentScope) => Promise<void>): RequestHandler => {
    return (req, res) => {
      void (async () => {
        try {
          const scope = await scopeFor(req, res);
          if (!scope) return;
          await fn(req, res, scope);
        } catch (error) {
          sendError(res, error);
        }
      })();
    };
  };

  // GET /portal/student/schedule?from&to
  router.get("/portal/student/schedule", auth, handler(async (req, res, scope) => {
    const todayIso = todayInDhaka();
    const from = req.query.from === undefined ? todayIso : parseIsoDate(req.query.from);
    const to = req.query.to === undefined ? null : parseIsoDate(req.query.to);
    if (!from) throw new StudentAppError("invalid_from_date", 400);
    if (req.query.to !== undefined && !to) throw new StudentAppError("invalid_to_date", 400);
    const fromIso = from as string;
    const toIso = (to as string | null) ?? new Date(Date.parse(`${fromIso}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
    if (daysBetween(fromIso, toIso) < 0) throw new StudentAppError("invalid_date_range", 400);
    if (daysBetween(fromIso, toIso) > 180) throw new StudentAppError("date_range_too_long", 400);
    res.json({ from: fromIso, to: toIso, classes: await repo.listSchedule(scope, fromIso, toIso) });
  }));

  // GET /portal/student/classes/:sessionId
  router.get("/portal/student/classes/:sessionId", auth, handler(async (req, res, scope) => {
    const sessionId = parsePositiveId(req.params.sessionId);
    if (!sessionId) throw new StudentAppError("invalid_session", 400);
    const detail = assertOwnedResource(
      await repo.getClassDetail(scope, sessionId),
      scope.studentId,
      "class_not_found",
    );
    res.json(detail);
  }));

  // GET /portal/student/requests
  router.get("/portal/student/requests", auth, handler(async (_req, res, scope) => {
    res.json({ requests: await repo.listRequests(scope) });
  }));

  // POST /portal/student/requests { kind: 'absence' | 'backup', ... }
  router.post("/portal/student/requests", auth, handler(async (req, res, scope) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    // A studentId in the body is ignored, not honoured: identity is the session.
    const kind = typeof body.kind === "string" ? body.kind.trim().toLowerCase() : "";
    const todayIso = todayInDhaka();
    const userId = req.user?.userId as number;
    if (kind === "absence") {
      const input = validateAbsenceRequest(body, todayIso);
      res.status(201).json(await repo.createAbsenceRequest(scope, input, userId));
      return;
    }
    if (kind === "backup") {
      const input = validateBackupRequest(body, todayIso);
      res.status(201).json(await repo.createBackupRequest(scope, input, userId));
      return;
    }
    throw new StudentAppError("invalid_request_kind", 400);
  }));

  // GET /portal/student/inbox
  router.get("/portal/student/inbox", auth, handler(async (req, res, scope) => {
    const limitRaw = req.query.limit === undefined ? 40 : parsePositiveId(req.query.limit);
    if (!limitRaw) throw new StudentAppError("invalid_limit", 400);
    const items = buildActivityFeed(await repo.getFeedParts(scope), limitRaw);
    res.json({ items, source: "own_records" });
  }));

  // POST /portal/student/invoices/:invoiceId/claim
  router.post("/portal/student/invoices/:invoiceId/claim", auth, handler(async (req, res, scope) => {
    const invoiceId = parsePositiveId(req.params.invoiceId);
    if (!invoiceId) throw new StudentAppError("invalid_invoice", 400);
    const input = validatePaymentClaim(req.body);
    const invoice = assertOwnedResource(await repo.getInvoice(invoiceId), scope.studentId, "invoice_not_found");
    if (invoice.status === "claimed") throw new StudentAppError("claim_already_pending", 409);
    if (invoice.status !== "pending") throw new StudentAppError("invoice_not_payable", 409);
    const balance = Math.max(0, invoice.amount - invoice.paid);
    if (balance <= 0) throw new StudentAppError("invoice_already_settled", 409);
    if (input.amount > balance) throw new StudentAppError("amount_exceeds_balance", 400);
    // The amount the student typed is what gets claimed; the invoice status move happens in the same
    // statement (see createPaymentClaim) so the teacher review queue and the one-open-claim index see it.
    const created = await repo.createPaymentClaim(scope, { id: invoice.id, amount: balance }, input, req.user?.userId as number);
    res.status(201).json({ ok: true, claimId: created.id, status: created.status, amount: input.amount });
  }));

  return router;
}

// ── SQL implementation ───────────────────────────────────────────────────────

async function rows<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  const result = (await db.execute(query)) as unknown as { rows: T[] };
  return result.rows ?? [];
}

function code(id: number): string {
  return `STU-${String(id).padStart(4, "0")}`;
}

export const sqlStudentAppRepo: StudentAppRepo = {
  async resolveScope(userId) {
    const data = await rows<{ id: number; workspace_id: number }>(sql`
      SELECT s.id, s.workspace_id
        FROM coaching_students s
       WHERE s.portal_user_id = ${userId}
       LIMIT 2
    `);
    if (data.length !== 1) return null;
    return { studentId: data[0].id, workspaceId: data[0].workspace_id, studentCode: code(data[0].id) };
  },

  async listSchedule(scope, fromIso, toIso) {
    const data = await rows<Record<string, unknown>>(sql`
      SELECT cs.id AS session_id,
             cs.batch_id,
             b.name AS batch_name,
             b.subject,
             b.start_time,
             b.end_time,
             b.location,
             cs.session_date::text AS session_date,
             COALESCE(t.title, cs.note) AS topic_title,
             cs.status,
             a.status AS my_attendance
        FROM coaching_class_sessions cs
        JOIN coaching_batches b ON b.id = cs.batch_id
        JOIN coaching_enrollments e
          ON e.batch_id = cs.batch_id AND e.student_id = ${scope.studentId} AND e.status = 'active'
        LEFT JOIN coaching_batch_topics t ON t.id = COALESCE(cs.taught_topic_id, cs.target_topic_id)
        LEFT JOIN coaching_attendance a
          ON a.student_id = ${scope.studentId} AND a.session_id = cs.id
       WHERE cs.session_date BETWEEN ${fromIso}::date AND ${toIso}::date
       ORDER BY cs.session_date ASC, b.start_time ASC
       LIMIT 200
    `);
    return data.map((row) => ({
      sessionId: Number(row.session_id),
      batchId: Number(row.batch_id),
      batchName: String(row.batch_name ?? ""),
      subject: String(row.subject ?? ""),
      sessionDate: String(row.session_date ?? "").slice(0, 10),
      startTime: row.start_time ? String(row.start_time) : null,
      endTime: row.end_time ? String(row.end_time) : null,
      location: row.location ? String(row.location) : null,
      topicTitle: row.topic_title ? String(row.topic_title) : null,
      status: String(row.status ?? "planned"),
      myAttendance: row.my_attendance ? String(row.my_attendance) : null,
    }));
  },

  async getClassDetail(scope, sessionId) {
    const data = await rows<Record<string, unknown>>(sql`
      SELECT cs.id AS session_id,
             cs.batch_id,
             b.name AS batch_name,
             b.subject,
             b.start_time,
             b.end_time,
             b.location,
             cs.session_date::text AS session_date,
             COALESCE(t.title, cs.note) AS topic_title,
             cs.status,
             cs.topic_completed,
             cs.note,
             a.status AS my_attendance,
             a.minutes_late,
             e.student_id AS enrolled_student_id
        FROM coaching_class_sessions cs
        JOIN coaching_batches b ON b.id = cs.batch_id
        JOIN coaching_enrollments e
          ON e.batch_id = cs.batch_id AND e.student_id = ${scope.studentId} AND e.status = 'active'
        LEFT JOIN coaching_batch_topics t ON t.id = COALESCE(cs.taught_topic_id, cs.target_topic_id)
        LEFT JOIN coaching_attendance a
          ON a.student_id = ${scope.studentId} AND a.session_id = cs.id
       WHERE cs.id = ${sessionId}
       LIMIT 1
    `);
    if (data.length !== 1) return null;
    const row = data[0];
    return {
      studentId: Number(row.enrolled_student_id),
      sessionId: Number(row.session_id),
      batchId: Number(row.batch_id),
      batchName: String(row.batch_name ?? ""),
      subject: String(row.subject ?? ""),
      sessionDate: String(row.session_date ?? "").slice(0, 10),
      startTime: row.start_time ? String(row.start_time) : null,
      endTime: row.end_time ? String(row.end_time) : null,
      location: row.location ? String(row.location) : null,
      topicTitle: row.topic_title ? String(row.topic_title) : null,
      status: String(row.status ?? "planned"),
      myAttendance: row.my_attendance ? String(row.my_attendance) : null,
      topicCompleted: Boolean(row.topic_completed),
      note: row.note ? String(row.note) : null,
      attendanceNote: row.minutes_late ? `Marked ${String(row.minutes_late)} min late` : null,
    };
  },

  async listRequests(scope) {
    const data = await rows<Record<string, unknown>>(sql`
      SELECT 'absence' AS kind, r.id, r.status, r.from_date::text AS from_date, r.to_date::text AS to_date,
             NULL::text AS preferred_date, NULL::text AS preferred_time,
             r.reason, r.decision_note, r.decided_at::text AS decided_at, r.created_at::text AS created_at
        FROM coaching_absence_requests r
       WHERE r.student_id = ${scope.studentId}
      UNION ALL
      SELECT 'backup' AS kind, r.id, r.status, r.missed_date::text AS from_date, NULL::text AS to_date,
             r.preferred_date::text AS preferred_date, r.preferred_time,
             r.reason, r.decision_note, r.decided_at::text AS decided_at, r.created_at::text AS created_at
        FROM coaching_backup_requests r
       WHERE r.student_id = ${scope.studentId}
       ORDER BY created_at DESC
       LIMIT 100
    `);
    return data.map((row) => ({
      id: Number(row.id),
      kind: String(row.kind) === "backup" ? "backup" : "absence",
      status: String(row.status ?? "pending"),
      createdAt: String(row.created_at ?? "").slice(0, 10),
      fromDate: row.from_date ? String(row.from_date).slice(0, 10) : null,
      toDate: row.to_date ? String(row.to_date).slice(0, 10) : null,
      preferredDate: row.preferred_date ? String(row.preferred_date).slice(0, 10) : null,
      preferredTime: row.preferred_time ? String(row.preferred_time) : null,
      reason: row.reason ? String(row.reason) : null,
      decisionNote: row.decision_note ? String(row.decision_note) : null,
      decidedAt: row.decided_at ? String(row.decided_at).slice(0, 10) : null,
    }));
  },

  async createAbsenceRequest(scope, input, userId) {
    const data = await rows<{ id: number; status: string; created_at: string }>(sql`
      INSERT INTO coaching_absence_requests
        (workspace_id, student_id, batch_id, from_date, to_date, reason, created_by)
      VALUES
        (${scope.workspaceId}, ${scope.studentId}, ${input.batchId}, ${input.fromDate}::date, ${input.toDate}::date,
         ${input.reason}, ${userId})
      RETURNING id, status, created_at::text AS created_at
    `);
    if (data.length !== 1) throw new StudentAppError("request_not_created", 500);
    return {
      id: data[0].id,
      kind: "absence",
      status: data[0].status,
      createdAt: String(data[0].created_at).slice(0, 10),
      fromDate: input.fromDate,
      toDate: input.toDate,
      preferredDate: null,
      preferredTime: null,
      reason: input.reason,
      decisionNote: null,
      decidedAt: null,
    };
  },

  async createBackupRequest(scope, input, userId) {
    const data = await rows<{ id: number; status: string; created_at: string }>(sql`
      INSERT INTO coaching_backup_requests
        (workspace_id, student_id, batch_id, missed_date, preferred_date, preferred_time, reason, created_by)
      VALUES
        (${scope.workspaceId}, ${scope.studentId}, ${input.batchId}, ${input.missedDate}::date,
         ${input.preferredDate}::date, ${input.preferredTime}, ${input.reason}, ${userId})
      RETURNING id, status, created_at::text AS created_at
    `);
    if (data.length !== 1) throw new StudentAppError("request_not_created", 500);
    return {
      id: data[0].id,
      kind: "backup",
      status: data[0].status,
      createdAt: String(data[0].created_at).slice(0, 10),
      fromDate: input.missedDate,
      toDate: null,
      preferredDate: input.preferredDate,
      preferredTime: input.preferredTime,
      reason: input.reason,
      decisionNote: null,
      decidedAt: null,
    };
  },

  async getFeedParts(scope) {
    const [notes, decisions, invoices, tests] = await Promise.all([
      rows<{ id: number; title: string; body: string; published_at: string }>(sql`
        SELECT id,
               COALESCE(NULLIF(btrim(title), ''), 'Note from your batch') AS title,
               body,
               created_at::text AS published_at
          FROM coaching_notes
         WHERE student_id = ${scope.studentId} AND visibility = 'student'
         ORDER BY created_at DESC
         LIMIT 20
      `),
      rows<{ id: number; kind: string; status: string; at: string; note: string | null }>(sql`
        SELECT 'absence' AS kind, id, status, COALESCE(decided_at, created_at)::text AS at, decision_note AS note
          FROM coaching_absence_requests
         WHERE student_id = ${scope.studentId} AND status <> 'pending'
        UNION ALL
        SELECT 'backup' AS kind, id, status, COALESCE(decided_at, created_at)::text AS at, decision_note AS note
          FROM coaching_backup_requests
         WHERE student_id = ${scope.studentId} AND status <> 'pending'
         ORDER BY at DESC
         LIMIT 20
      `),
      rows<{ id: number; amount: number; due_at: string; at: string; status: string }>(sql`
        SELECT id, amount, due_at::text AS due_at, created_at::text AS at, status
          FROM coaching_invoices
         WHERE student_id = ${scope.studentId} AND status NOT IN ('void', 'rejected')
         ORDER BY created_at DESC
         LIMIT 12
      `),
      rows<{ id: number; title: string; obtained: number; total: number; at: string }>(sql`
        SELECT t.id,
               t.title,
               COALESCE(m.marks, 0) AS obtained,
               t.max_marks AS total,
               t.test_date AS at
          FROM coaching_test_results m
          JOIN coaching_tests t ON t.id = m.test_id
         WHERE m.student_id = ${scope.studentId}
         ORDER BY t.test_date DESC, t.id DESC
         LIMIT 12
      `),
    ]);
    return {
      notes: notes.map((n) => ({ id: n.id, title: n.title, body: n.body, publishedAt: String(n.published_at).slice(0, 10) })),
      decisions: decisions.map((d) => ({
        id: d.id,
        kind: String(d.kind) === "backup" ? ("backup" as const) : ("absence" as const),
        status: String(d.status),
        at: String(d.at).slice(0, 10),
        note: d.note ? String(d.note) : null,
      })),
      invoices: invoices.map((i) => ({
        id: i.id,
        amount: Number(i.amount),
        dueAt: String(i.due_at).slice(0, 10),
        at: String(i.at).slice(0, 10),
        status: String(i.status),
      })),
      tests: tests.map((t) => ({
        id: t.id,
        title: t.title,
        percentage: Number(t.total) > 0 ? Math.round((Number(t.obtained) / Number(t.total)) * 1000) / 10 : 0,
        at: String(t.at).slice(0, 10),
      })),
    };
  },

  async getInvoice(invoiceId) {
    const data = await rows<{ id: number; student_id: number; amount: number; status: string; paid: number }>(sql`
      SELECT i.id,
             i.student_id,
             i.amount,
             i.status,
             COALESCE((SELECT SUM(p.amount) FROM coaching_payments p
                        WHERE p.invoice_id = i.id AND p.status = 'verified'), 0) AS paid
        FROM coaching_invoices i
       WHERE i.id = ${invoiceId}
       LIMIT 1
    `);
    if (data.length !== 1) return null;
    return {
      id: data[0].id,
      studentId: data[0].student_id,
      amount: Number(data[0].amount),
      status: String(data[0].status),
      paid: Number(data[0].paid),
    };
  },

  async createPaymentClaim(scope, invoice, input, userId) {
    // One statement: the payment row and the invoice->claimed move either both land or neither does. The
    // insert only matches an invoice that is still collectable for this student, so a duplicate claim
    // (or a concurrent one) gets 0 rows instead of a second open payment; the partial unique index
    // (invoice_id WHERE status='claimed') is the backstop under real concurrency.
    // claim_source stays 'manual': migration 137's CHECK allows manual|whatsapp|gateway only, and the
    // portal claim is identifiable by claimed_by + this route.
    const data = await rows<{ id: number; status: string }>(sql`
      WITH claimable AS (
        SELECT i.id, i.workspace_id
          FROM coaching_invoices i
         WHERE i.id = ${invoice.id}
           AND i.student_id = ${scope.studentId}
           AND i.status IN ('pending', 'rejected')
         FOR UPDATE
      ), ins AS (
        INSERT INTO coaching_payments
          (workspace_id, invoice_id, method, amount, status, claim_source, gateway_ref, claimed_by)
        SELECT c.workspace_id, c.id, ${toLedgerMethod(input).method}, ${input.amount}, 'claimed', 'manual',
               ${toLedgerMethod(input).gatewayRef}, ${userId}
          FROM claimable c
        RETURNING id
      ), upd AS (
        UPDATE coaching_invoices i
           SET status = 'claimed'
          FROM ins
         WHERE i.id = ${invoice.id}
           AND i.status IN ('pending', 'rejected')
        RETURNING i.id
      )
      SELECT ins.id, 'claimed'::text AS status FROM ins
    `);
    if (data.length !== 1) throw new StudentAppError("claim_already_pending", 409);
    return { id: data[0].id, status: data[0].status };
  },
};
