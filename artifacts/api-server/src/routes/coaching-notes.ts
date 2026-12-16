import { Router } from "express";
import { and, desc, eq, ilike, type SQL } from "drizzle-orm";
import { db, coachingNotesTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { writeAudit, clientIp } from "../lib/coaching-audit";
import { assertNoteRefsOwnedByWorkspace } from "../lib/coaching-note-refs";

/**
 * Sidebar "Notes" (roadmap §5.2) — free-form teacher notes, optionally pinned to a batch or student.
 * Kept as its own router so the assistant role (notes.manage) can use it without
 * touching the student write paths.
 */
const router = Router();

const MAX_BODY = 4000;

function cleanBody(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s || s.length > MAX_BODY) return null;
  return s;
}

function optionalId(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// GET /coaching/notes?studentId=&batchId=&q=
router.get("/coaching/notes", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "notes.manage");
  if (!m) return;

  const filters: SQL[] = [eq(coachingNotesTable.workspaceId, m.workspaceId)];
  const studentId = optionalId(req.query.studentId);
  const batchId = optionalId(req.query.batchId);
  if (studentId) filters.push(eq(coachingNotesTable.studentId, studentId));
  if (batchId) filters.push(eq(coachingNotesTable.batchId, batchId));
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
  if (q) filters.push(ilike(coachingNotesTable.body, `%${q}%`));

  const notes = await db.select().from(coachingNotesTable)
    .where(and(...filters))
    .orderBy(desc(coachingNotesTable.pinned), desc(coachingNotesTable.createdAt))
    .limit(200);

  res.json({ notes });
});

// POST /coaching/notes { body, batchId?, studentId?, pinned? }
router.post("/coaching/notes", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "notes.manage", { write: true });
  if (!m) return;

  const body = cleanBody(req.body?.body);
  if (!body) {
    res.status(400).json({ error: "Note text is required", code: "BAD_BODY", errors: { body: "1-4000 characters" } });
    return;
  }

  const batchId = optionalId(req.body?.batchId);
  const studentId = optionalId(req.body?.studentId);
  const foreign = await assertNoteRefsOwnedByWorkspace(m.workspaceId, batchId, studentId);
  if (foreign) {
    res.status(400).json({
      error: foreign === "batch" ? "Unknown batch for this workspace" : "Unknown student for this workspace",
      code: "BAD_REF",
      errors: { [foreign]: "does not belong to this workspace" },
    });
    return;
  }

  const [note] = await db.insert(coachingNotesTable).values({
    workspaceId: m.workspaceId,
    body,
    batchId,
    studentId,
    pinned: req.body?.pinned === true || req.body?.pinned === "yes" ? "yes" : "no",
    authorUserId: m.userId,
  }).returning();

  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: "note.created",
    entity: "coaching_note", entityId: note.id, meta: { studentId: note.studentId, batchId: note.batchId }, ip: clientIp(req),
  });
  res.status(201).json({ note });
});

// PATCH /coaching/notes/:id { body?, pinned? }
router.patch("/coaching/notes/:id", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "notes.manage", { write: true });
  if (!m) return;

  const id = optionalId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Bad note id", code: "BAD_ID" });
    return;
  }

  const patch: { body?: string; pinned?: string; updatedAt: Date } = { updatedAt: new Date() };
  if (req.body?.body !== undefined) {
    const body = cleanBody(req.body.body);
    if (!body) {
      res.status(400).json({ error: "Note text is required", code: "BAD_BODY", errors: { body: "1-4000 characters" } });
      return;
    }
    patch.body = body;
  }
  if (req.body?.pinned !== undefined) patch.pinned = req.body.pinned === true || req.body.pinned === "yes" ? "yes" : "no";

  const [note] = await db.update(coachingNotesTable).set(patch)
    .where(and(eq(coachingNotesTable.id, id), eq(coachingNotesTable.workspaceId, m.workspaceId)))
    .returning();

  if (!note) {
    res.status(404).json({ error: "Note not found" });
    return;
  }
  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: "note.updated",
    entity: "coaching_note", entityId: note.id, ip: clientIp(req),
  });
  res.json({ note });
});

// DELETE /coaching/notes/:id
router.delete("/coaching/notes/:id", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "notes.manage", { write: true });
  if (!m) return;

  const id = optionalId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Bad note id", code: "BAD_ID" });
    return;
  }

  const [gone] = await db.delete(coachingNotesTable)
    .where(and(eq(coachingNotesTable.id, id), eq(coachingNotesTable.workspaceId, m.workspaceId)))
    .returning({ id: coachingNotesTable.id });

  if (!gone) {
    res.status(404).json({ error: "Note not found" });
    return;
  }
  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: "note.deleted",
    entity: "coaching_note", entityId: gone.id, ip: clientIp(req),
  });
  res.json({ ok: true, id: gone.id });
});

export default router;
