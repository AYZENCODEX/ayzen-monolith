import { Router } from "express";
import { listDataRequests } from "../lib/coaching-privacy-queries";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  db, coachingConsentsTable, coachingDataRequestsTable, coachingGuardiansTable, coachingStudentsTable,
} from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { writeAudit, clientIp } from "../lib/coaching-audit";

/**
 * Phase 9 — privacy & consent (roadmap §5.7) plus the read side of the audit trail (§5.4).
 *
 * Consent rows are the source of truth for guardian WhatsApp messaging; they are mirrored onto
 * coaching_guardians.whatsapp_opt_in so the messenger keeps working off one cheap column.
 */
const router = Router();

const CONSENT_STATUSES = ["opted_in", "opted_out"] as const;
const REQUEST_KINDS = ["export", "delete"] as const;

function posId(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// GET /coaching/privacy/consents — every guardian with their current consent state.
router.get("/coaching/privacy/consents", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "guardian.view");
  if (!m) return;

  const rows = await db.execute(sql`
    SELECT g.id AS guardian_id, g.name, g.phone, g.student_id,
           coalesce(c.status, CASE WHEN g.whatsapp_opt_in THEN 'opted_in' ELSE 'opted_out' END) AS status,
           c.source, c.note, c.updated_at
    FROM coaching_guardians g
    LEFT JOIN coaching_consents c ON c.guardian_id = g.id AND c.channel = 'whatsapp'
    WHERE g.workspace_id = ${m.workspaceId}::int
    ORDER BY g.name ASC
    LIMIT 500
  `);

  res.json({ consents: rows.rows ?? [] });
});

// POST /coaching/privacy/consents { guardianId, status, note? }
router.post("/coaching/privacy/consents", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "settings.manage", { write: true });
  if (!m) return;

  const guardianId = posId(req.body?.guardianId);
  const status = String(req.body?.status ?? "");
  if (!guardianId || !CONSENT_STATUSES.includes(status as (typeof CONSENT_STATUSES)[number])) {
    res.status(400).json({ error: "guardianId and status (opted_in|opted_out) are required", code: "BAD_CONSENT" });
    return;
  }
  const note = typeof req.body?.note === "string" ? req.body.note.slice(0, 300) : null;

  const [guardian] = await db.select({ id: coachingGuardiansTable.id })
    .from(coachingGuardiansTable)
    .where(and(eq(coachingGuardiansTable.id, guardianId), eq(coachingGuardiansTable.workspaceId, m.workspaceId)))
    .limit(1);
  if (!guardian) {
    res.status(404).json({ error: "Guardian not found" });
    return;
  }

  const now = new Date();
  const [consent] = await db.insert(coachingConsentsTable).values({
    workspaceId: m.workspaceId, guardianId, channel: "whatsapp", status, source: "teacher_console", note,
  }).onConflictDoUpdate({
    target: [coachingConsentsTable.guardianId, coachingConsentsTable.channel],
    set: { status, note, source: "teacher_console", updatedAt: now },
  }).returning();

  await db.update(coachingGuardiansTable)
    .set({ whatsappOptIn: status === "opted_in", updatedAt: now })
    .where(and(eq(coachingGuardiansTable.id, guardianId), eq(coachingGuardiansTable.workspaceId, m.workspaceId)));

  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: "consent.changed",
    entity: "coaching_guardian", entityId: guardianId, meta: { status }, ip: clientIp(req),
  });
  res.json({ consent });
});

// GET /coaching/privacy/requests — export/delete queue.
router.get("/coaching/privacy/requests", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "settings.manage");
  if (!m) return;

  // `coaching_students` has `full_name`, not `name`: selecting `s.name` failed the whole list (see listDataRequests).
  res.json({ requests: await listDataRequests(m.workspaceId) });
});

// POST /coaching/privacy/requests { studentId, kind, note? }
router.post("/coaching/privacy/requests", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "settings.manage", { write: true });
  if (!m) return;

  const studentId = posId(req.body?.studentId);
  const kind = String(req.body?.kind ?? "export");
  if (!studentId || !REQUEST_KINDS.includes(kind as (typeof REQUEST_KINDS)[number])) {
    res.status(400).json({ error: "studentId and kind (export|delete) are required", code: "BAD_REQUEST" });
    return;
  }
  const [student] = await db.select({ id: coachingStudentsTable.id }).from(coachingStudentsTable)
    .where(and(eq(coachingStudentsTable.id, studentId), eq(coachingStudentsTable.workspaceId, m.workspaceId))).limit(1);
  if (!student) {
    res.status(404).json({ error: "Student not found" });
    return;
  }

  const [request] = await db.insert(coachingDataRequestsTable).values({
    workspaceId: m.workspaceId, studentId, kind, status: "pending", requestedBy: m.userId,
    note: typeof req.body?.note === "string" ? req.body.note.slice(0, 300) : null,
  }).returning();

  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: `data_request.${kind}`,
    entity: "coaching_student", entityId: studentId, meta: { requestId: request.id }, ip: clientIp(req),
  });
  res.status(201).json({ request });
});

// POST /coaching/privacy/requests/:id/complete { note? } — marks the queue item done (no data is deleted here).
router.post("/coaching/privacy/requests/:id/complete", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "settings.manage", { write: true });
  if (!m) return;

  const id = posId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Bad request id", code: "BAD_ID" });
    return;
  }

  const [request] = await db.update(coachingDataRequestsTable)
    .set({
      status: "completed", completedAt: new Date(),
      note: typeof req.body?.note === "string" ? req.body.note.slice(0, 300) : undefined,
    })
    .where(and(eq(coachingDataRequestsTable.id, id), eq(coachingDataRequestsTable.workspaceId, m.workspaceId)))
    .returning();

  if (!request) {
    res.status(404).json({ error: "Request not found" });
    return;
  }
  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: "data_request.completed",
    entity: "coaching_student", entityId: request.studentId, meta: { requestId: request.id }, ip: clientIp(req),
  });
  res.json({ request });
});

// GET /coaching/privacy/audit?limit=100 — who changed what.
router.get("/coaching/privacy/audit", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "settings.manage");
  if (!m) return;

  const limit = Math.max(10, Math.min(200, Number(req.query.limit) || 100));
  const rows = await db.execute(sql`
    SELECT id, actor_user_id, action, entity, entity_id, meta, ip, created_at
    FROM coaching_audit_log
    WHERE workspace_id = ${m.workspaceId}::int
    ORDER BY created_at DESC, id DESC
    LIMIT ${limit}::int
  `);
  res.json({ entries: rows.rows ?? [] });
});

export default router;
