import { Router, type Response } from "express";
import { and, asc, count, eq } from "drizzle-orm";
import { db, coachingBatchesTable, coachingEnrollmentsTable } from "@workspace/db";
import { validateBatchInput } from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { enrolledCounts, HttpError } from "../lib/coaching-enroll";
import { writeAudit, clientIp } from "../lib/coaching-audit";

const router = Router();

type BatchRow = typeof coachingBatchesTable.$inferSelect;

/** What the API returns: no workspace id / creator, dates as ISO strings. */
function toDto(r: BatchRow, enrolled = 0) {
  return {
    id: r.id,
    name: r.name,
    subject: r.subject,
    classLevel: r.classLevel,
    classDays: r.classDays,
    startTime: r.startTime,
    endTime: r.endTime,
    location: r.location,
    capacity: r.capacity,
    enrolled,
    monthlyFee: r.monthlyFee,
    institutionType: r.institutionType,
    institutionNames: r.institutionNames,
    curriculumType: r.curriculumType,
    curriculumValues: r.curriculumValues,
    status: r.status,
    archivedAt: r.archivedAt ? r.archivedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function parseId(raw: unknown): number | null {
  const s = String(raw);
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } } | null;
  return err?.code === "23505" || err?.cause?.code === "23505";
}

function duplicateName(res: Response): void {
  res.status(409).json({
    error: "A batch with this name already exists",
    code: "DUPLICATE_BATCH_NAME",
    errors: { name: "You already have an active batch with this name" },
  });
}

// Every query below is scoped by the caller's workspaceId. Never accept a workspace id from the client.

// GET /api/coaching/batches?status=active|archived|all   (default: active)
router.get("/coaching/batches", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "batches.view");
  if (!m) return;
  const status = String(req.query.status ?? "active");
  if (!["active", "archived", "all"].includes(status)) { res.status(400).json({ error: "Invalid status filter" }); return; }

  const where = status === "all"
    ? eq(coachingBatchesTable.workspaceId, m.workspaceId)
    : and(eq(coachingBatchesTable.workspaceId, m.workspaceId), eq(coachingBatchesTable.status, status));
  const rows = await db.select().from(coachingBatchesTable).where(where).orderBy(asc(coachingBatchesTable.name));
  const counts = await enrolledCounts(m.workspaceId, rows.map((r) => r.id));
  res.json({ batches: rows.map((r) => toDto(r, counts.get(r.id) ?? 0)) });
});

// GET /api/coaching/batches/:id
router.get("/coaching/batches/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "batches.view");
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { res.status(400).json({ error: "Invalid batch id" }); return; }
  const [row] = await db.select().from(coachingBatchesTable)
    .where(and(eq(coachingBatchesTable.id, id), eq(coachingBatchesTable.workspaceId, m.workspaceId))).limit(1);
  if (!row) { res.status(404).json({ error: "Batch not found" }); return; }
  const counts = await enrolledCounts(m.workspaceId, [row.id]);
  res.json({ batch: toDto(row, counts.get(row.id) ?? 0) });
});

// POST /api/coaching/batches   (owner only)
router.post("/coaching/batches", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "batches.manage", { write: true });
  if (!m) return;
  const parsed = validateBatchInput(req.body);
  if (!parsed.ok) { res.status(400).json({ error: "Invalid batch", errors: parsed.errors }); return; }
  try {
    const [row] = await db.insert(coachingBatchesTable)
      .values({ ...parsed.value, workspaceId: m.workspaceId, createdBy: m.userId })
      .returning();
    await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "batch.created", entity: "coaching_batch", entityId: row.id, ip: clientIp(req) });
    res.status(201).json({ batch: toDto(row) });
  } catch (e) {
    if (isUniqueViolation(e)) { duplicateName(res); return; }
    throw e;
  }
});

const EDITABLE = [
  "name", "subject", "classLevel", "location", "classDays", "startTime", "endTime",
  "capacity", "monthlyFee", "institutionType", "institutionNames", "curriculumType", "curriculumValues",
] as const;

// PATCH /api/coaching/batches/:id   (owner only; send only the fields you change)
router.patch("/coaching/batches/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "batches.manage", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { res.status(400).json({ error: "Invalid batch id" }); return; }
  const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;

  try {
    // One transaction with the batch row locked: enrolling a student takes the same lock, so the
    // capacity check below cannot race with someone taking a seat.
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(coachingBatchesTable)
        .where(and(eq(coachingBatchesTable.id, id), eq(coachingBatchesTable.workspaceId, m.workspaceId))).for("update");
      if (!existing) throw new HttpError(404, { error: "Batch not found" });
      if (existing.status === "archived") {
        throw new HttpError(409, { error: "Archived batch cannot be edited. Unarchive it first.", code: "BATCH_ARCHIVED" });
      }

      // Merge the patch over the stored row, then validate the WHOLE batch so cross-field rules still hold.
      const merged: Record<string, unknown> = { ...toDto(existing) };
      for (const k of EDITABLE) if (k in body) merged[k] = body[k];
      const parsed = validateBatchInput(merged);
      if (!parsed.ok) throw new HttpError(400, { error: "Invalid batch", errors: parsed.errors });

      const [{ n }] = await tx.select({ n: count() }).from(coachingEnrollmentsTable).where(and(
        eq(coachingEnrollmentsTable.batchId, id), eq(coachingEnrollmentsTable.status, "active")));
      const enrolled = Number(n);
      if (parsed.value.capacity < enrolled) {
        throw new HttpError(409, {
          error: `Capacity cannot be below the ${enrolled} students already enrolled`,
          code: "CAPACITY_BELOW_ENROLLED",
          errors: { capacity: `${enrolled} students are enrolled; capacity must be at least ${enrolled}` },
        });
      }

      const [row] = await tx.update(coachingBatchesTable)
        .set({ ...parsed.value, updatedAt: new Date() })
        .where(and(eq(coachingBatchesTable.id, id), eq(coachingBatchesTable.workspaceId, m.workspaceId)))
        .returning();
      return toDto(row, enrolled);
    });
    await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "batch.updated", entity: "coaching_batch", entityId: id, ip: clientIp(req) });
    res.json({ batch: result });
  } catch (e) {
    if (e instanceof HttpError) { res.status(e.status).json(e.body); return; }
    if (isUniqueViolation(e)) { duplicateName(res); return; }
    throw e;
  }
});

async function setArchived(req: Parameters<typeof requireCoachingPermission>[0], res: Response, archive: boolean): Promise<void> {
  const m = await requireCoachingPermission(req, res, "batches.manage", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { res.status(400).json({ error: "Invalid batch id" }); return; }
  try {
    const [row] = await db.update(coachingBatchesTable)
      .set({ status: archive ? "archived" : "active", archivedAt: archive ? new Date() : null, updatedAt: new Date() })
      .where(and(eq(coachingBatchesTable.id, id), eq(coachingBatchesTable.workspaceId, m.workspaceId)))
      .returning();
    if (!row) { res.status(404).json({ error: "Batch not found" }); return; }
    const counts = await enrolledCounts(m.workspaceId, [row.id]);
    await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: archive ? "batch.archived" : "batch.unarchived", entity: "coaching_batch", entityId: row.id, ip: clientIp(req) });
    res.json({ batch: toDto(row, counts.get(row.id) ?? 0) });
  } catch (e) {
    if (isUniqueViolation(e)) { duplicateName(res); return; } // unarchive while another active batch has the name
    throw e;
  }
}

// POST /api/coaching/batches/:id/archive | /unarchive   (soft delete; data is kept)
router.post("/coaching/batches/:id/archive", requireAuth, (req, res) => setArchived(req, res, true));
router.post("/coaching/batches/:id/unarchive", requireAuth, (req, res) => setArchived(req, res, false));

export default router;
