import { Router, type Request, type Response } from "express";
import { and, asc, count, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, coachingBatchesTable, coachingEnrollmentsTable } from "@workspace/db";
import {
  TOPIC_LIMITS, canRecordSession, isClassDay, isIsoDate, addDays, parseTopicLines, suggestTarget,
  todayInDhaka, validateNote, validateTopicInput,
} from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission, type CoachingMembership } from "../lib/coaching-access";
import { HttpError, type Tx } from "../lib/coaching-enroll";
import { withBatch } from "../lib/coaching-batch-lock";
import {
  CS, T, heldTodaySet, nextTopicOf, parseId, progressForBatch, progressSummary, sessionDto, taughtCounts, topicDto,
  type TopicRow,
} from "../lib/coaching-syllabus";

const router = Router();
const B = coachingBatchesTable;
const E = coachingEnrollmentsTable;

/** A class can be recorded back this many days, and a target / cancellation set this many days ahead. */
const MAX_BACKFILL_DAYS = 120;
const MAX_AHEAD_DAYS = 60;

// Every query is scoped by the caller's workspaceId; ids and dates from the client are validated, never trusted.

function sendError(res: Response, e: unknown): boolean {
  if (e instanceof HttpError) { res.status(e.status).json(e.body); return true; }
  return false;
}

async function loadTopic(tx: Tx, m: CoachingMembership, batchId: number, topicId: number): Promise<TopicRow> {
  const [t] = await tx.select().from(T)
    .where(and(eq(T.id, topicId), eq(T.batchId, batchId), eq(T.workspaceId, m.workspaceId))).limit(1);
  if (!t) throw new HttpError(404, { error: "Topic not found", code: "TOPIC_NOT_FOUND" });
  return t;
}

async function topicCount(tx: Tx, batchId: number): Promise<number> {
  const [{ n }] = await tx.select({ n: count() }).from(T).where(eq(T.batchId, batchId));
  return Number(n);
}

function bodyOf(req: Request): Record<string, unknown> {
  return (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
}

function parseDateParam(raw: unknown): string {
  if (typeof raw !== "string" || !isIsoDate(raw)) throw new HttpError(400, { error: "Invalid date (use YYYY-MM-DD)" });
  return raw;
}

/** null/undefined -> no topic; otherwise the topic must exist in THIS batch (and workspace). */
async function optionalTopic(tx: Tx, m: CoachingMembership, batchId: number, raw: unknown): Promise<TopicRow | null> {
  if (raw === null || raw === undefined) return null;
  const id = parseId(raw);
  if (!id) throw new HttpError(400, { error: "Invalid topic", errors: { topicId: "Choose a topic from this batch" } });
  return loadTopic(tx, m, batchId, id);
}

// ------------------------------------------------------------------ reads

// GET /api/coaching/batches/:id/syllabus — everything the syllabus screen needs in one call.
router.get("/coaching/batches/:id/syllabus", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "batches.view");
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  const [batch] = await db.select().from(B).where(and(eq(B.id, batchId), eq(B.workspaceId, m.workspaceId))).limit(1);
  if (!batch) { res.status(404).json({ error: "Batch not found" }); return; }

  const today = todayInDhaka();
  const topics = await db.select().from(T).where(and(eq(T.batchId, batchId), eq(T.workspaceId, m.workspaceId))).orderBy(asc(T.position), asc(T.id));
  const taught = (await taughtCounts(m.workspaceId, [batchId])).get(batchId);
  const sessions = await db.select().from(CS)
    .where(and(
      eq(CS.batchId, batchId), eq(CS.workspaceId, m.workspaceId),
      gte(CS.sessionDate, addDays(today, -30)), lte(CS.sessionDate, addDays(today, 14)),
    ))
    .orderBy(desc(CS.sessionDate)).limit(60);
  const todaySession = sessions.find((s) => s.sessionDate === today) ?? null;

  const progress = progressForBatch(batch, topics, taught, today, todaySession?.status === "held");
  const perTopic = new Map(progress.perTopic.map((p) => [p.id, p]));

  res.json({
    batch: {
      id: batch.id, name: batch.name, subject: batch.subject, classLevel: batch.classLevel, classDays: batch.classDays,
      startTime: batch.startTime, endTime: batch.endTime, status: batch.status,
    },
    topics: topics.map((t) => topicDto(t, taught?.get(t.id) ?? 0, perTopic.get(t.id))),
    progress: progressSummary(progress),
    today: {
      date: today,
      isClassDay: isClassDay(batch.classDays, today),
      session: todaySession ? sessionDto(todaySession) : null,
      suggestedTopicId: suggestTarget(topics.map((t) => ({ id: t.id, position: t.position, status: t.status }))),
    },
    sessions: sessions.map(sessionDto),
  });
});

// GET /api/coaching/syllabus/overview — Batch Progress page: one row per active batch.
router.get("/coaching/syllabus/overview", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "batches.view");
  if (!m) return;
  const today = todayInDhaka();

  const batches = await db.select().from(B)
    .where(and(eq(B.workspaceId, m.workspaceId), eq(B.status, "active"))).orderBy(asc(B.name));
  const ids = batches.map((b) => b.id);
  if (ids.length === 0) { res.json({ today, batches: [] }); return; }

  const [allTopics, taught, heldToday, todaySessions, enrolledRows] = await Promise.all([
    db.select().from(T).where(eq(T.workspaceId, m.workspaceId)).orderBy(asc(T.position), asc(T.id)),
    taughtCounts(m.workspaceId, ids),
    heldTodaySet(m.workspaceId, ids, today),
    db.select().from(CS).where(and(eq(CS.workspaceId, m.workspaceId), eq(CS.sessionDate, today))),
    db.select({ batchId: E.batchId, n: count() }).from(E)
      .where(and(eq(E.workspaceId, m.workspaceId), eq(E.status, "active"))).groupBy(E.batchId),
  ]);
  const enrolled = new Map(enrolledRows.map((r) => [r.batchId, Number(r.n)]));

  res.json({
    today,
    batches: batches.map((b) => {
      const topics = allTopics.filter((t) => t.batchId === b.id);
      const p = progressForBatch(b, topics, taught.get(b.id), today, heldToday.has(b.id));
      const next = nextTopicOf(topics);
      const ts = todaySessions.find((s) => s.batchId === b.id);
      return {
        id: b.id, name: b.name, subject: b.subject, classLevel: b.classLevel, classDays: b.classDays,
        enrolled: enrolled.get(b.id) ?? 0,
        progress: progressSummary(p),
        nextTopic: next ? { id: next.id, title: next.title } : null,
        todayIsClassDay: isClassDay(b.classDays, today),
        todayStatus: ts?.status ?? null,
      };
    }),
  });
});

// ------------------------------------------------------------------ topics (owner only)

// POST /api/coaching/batches/:id/topics
router.post("/coaching/batches/:id/topics", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "syllabus.manage", { write: true });
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  const parsed = validateTopicInput({ ...bodyOf(req), status: "pending" });
  if (!parsed.ok) { res.status(400).json({ error: "Invalid topic", errors: parsed.errors }); return; }
  try {
    const topic = await withBatch(m, batchId, async (tx) => {
      if ((await topicCount(tx, batchId)) >= TOPIC_LIMITS.topicsPerBatchMax) {
        throw new HttpError(409, { error: `A batch can have at most ${TOPIC_LIMITS.topicsPerBatchMax} topics`, code: "TOPIC_LIMIT" });
      }
      const [{ top }] = await tx.select({ top: sql<number>`coalesce(max(${T.position}), 0)` }).from(T).where(eq(T.batchId, batchId));
      const [row] = await tx.insert(T).values({
        workspaceId: m.workspaceId, batchId, createdBy: m.userId,
        title: parsed.value.title, plannedClasses: parsed.value.plannedClasses, plannedStart: parsed.value.plannedStart,
        position: Number(top) + 1,
      }).returning();
      return row;
    });
    res.status(201).json({ topic: topicDto(topic, 0) });
  } catch (e) { if (sendError(res, e)) return; throw e; }
});

// POST /api/coaching/batches/:id/topics/bulk  { text, defaultClasses? } — one topic per line.
router.post("/coaching/batches/:id/topics/bulk", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "syllabus.manage", { write: true });
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  const body = bodyOf(req);
  const dc = body.defaultClasses === undefined ? 1 : Number(body.defaultClasses);
  if (!Number.isInteger(dc) || dc < 1 || dc > TOPIC_LIMITS.plannedClassesMax) {
    res.status(400).json({ error: "Invalid default classes", errors: { defaultClasses: `Whole number from 1 to ${TOPIC_LIMITS.plannedClassesMax}` } });
    return;
  }
  const parsed = parseTopicLines(body.text, dc);
  // All-or-nothing: a half-imported syllabus is harder to fix than a rejected paste.
  if (parsed.errors.length > 0) { res.status(400).json({ error: "Some lines are invalid", lineErrors: parsed.errors }); return; }
  if (parsed.topics.length === 0) { res.status(400).json({ error: "Paste at least one topic" }); return; }
  try {
    const created = await withBatch(m, batchId, async (tx) => {
      const existing = await topicCount(tx, batchId);
      if (existing + parsed.topics.length > TOPIC_LIMITS.topicsPerBatchMax) {
        throw new HttpError(409, { error: `A batch can have at most ${TOPIC_LIMITS.topicsPerBatchMax} topics (you have ${existing})`, code: "TOPIC_LIMIT" });
      }
      const [{ top }] = await tx.select({ top: sql<number>`coalesce(max(${T.position}), 0)` }).from(T).where(eq(T.batchId, batchId));
      return tx.insert(T).values(parsed.topics.map((t, i) => ({
        workspaceId: m.workspaceId, batchId, createdBy: m.userId,
        title: t.title, plannedClasses: t.plannedClasses, position: Number(top) + i + 1,
      }))).returning();
    });
    res.status(201).json({ created: created.length });
  } catch (e) { if (sendError(res, e)) return; throw e; }
});

// POST /api/coaching/batches/:id/topics/reorder  { orderedIds: number[] } — must list every topic exactly once.
router.post("/coaching/batches/:id/topics/reorder", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "syllabus.manage", { write: true });
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  const raw = bodyOf(req).orderedIds;
  const ids = Array.isArray(raw) ? raw.map(parseId) : null;
  if (!ids || ids.some((x) => x === null) || new Set(ids).size !== ids.length) {
    res.status(400).json({ error: "orderedIds must be a list of unique topic ids" });
    return;
  }
  try {
    await withBatch(m, batchId, async (tx) => {
      const rows = await tx.select({ id: T.id }).from(T).where(eq(T.batchId, batchId));
      const have = new Set(rows.map((r) => r.id));
      if (ids.length !== have.size || ids.some((x) => !have.has(x as number))) {
        throw new HttpError(409, { error: "The topic list changed. Reload and try again.", code: "TOPICS_CHANGED" });
      }
      for (let i = 0; i < ids.length; i++) {
        await tx.update(T).set({ position: i + 1, updatedAt: new Date() }).where(and(eq(T.id, ids[i] as number), eq(T.batchId, batchId)));
      }
    });
    res.json({ ok: true });
  } catch (e) { if (sendError(res, e)) return; throw e; }
});

// PATCH /api/coaching/batches/:id/topics/:topicId — title, plannedClasses, plannedStart, status.
router.patch("/coaching/batches/:id/topics/:topicId", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "syllabus.manage", { write: true });
  if (!m) return;
  const batchId = parseId(req.params.id);
  const topicId = parseId(req.params.topicId);
  if (!batchId || !topicId) { res.status(400).json({ error: "Invalid id" }); return; }
  const body = bodyOf(req);
  try {
    const topic = await withBatch(m, batchId, async (tx) => {
      const existing = await loadTopic(tx, m, batchId, topicId);
      const merged: Record<string, unknown> = {
        title: existing.title, plannedClasses: existing.plannedClasses, plannedStart: existing.plannedStart, status: existing.status,
      };
      for (const k of ["title", "plannedClasses", "plannedStart", "status"] as const) if (k in body) merged[k] = body[k];
      const parsed = validateTopicInput(merged);
      if (!parsed.ok) throw new HttpError(400, { error: "Invalid topic", errors: parsed.errors });
      const v = parsed.value;
      // done <=> completed_at is a DB constraint; keep the original completion time when it stays done.
      const completedAt = v.status === "done" ? (existing.completedAt ?? new Date()) : null;
      const [row] = await tx.update(T)
        .set({ title: v.title, plannedClasses: v.plannedClasses, plannedStart: v.plannedStart, status: v.status, completedAt, updatedAt: new Date() })
        .where(and(eq(T.id, topicId), eq(T.batchId, batchId))).returning();
      return row;
    });
    res.json({ topic: topicDto(topic, 0) });
  } catch (e) { if (sendError(res, e)) return; throw e; }
});

// DELETE /api/coaching/batches/:id/topics/:topicId — refused once the topic has been taught in a class.
router.delete("/coaching/batches/:id/topics/:topicId", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "syllabus.manage", { write: true });
  if (!m) return;
  const batchId = parseId(req.params.id);
  const topicId = parseId(req.params.topicId);
  if (!batchId || !topicId) { res.status(400).json({ error: "Invalid id" }); return; }
  try {
    await withBatch(m, batchId, async (tx) => {
      await loadTopic(tx, m, batchId, topicId);
      const [{ n }] = await tx.select({ n: count() }).from(CS).where(and(eq(CS.taughtTopicId, topicId), eq(CS.status, "held")));
      if (Number(n) > 0) {
        throw new HttpError(409, {
          error: `This topic was taught in ${Number(n)} class${Number(n) === 1 ? "" : "es"}, so it cannot be deleted. Rename it or mark it done instead.`,
          code: "TOPIC_HAS_CLASSES",
        });
      }
      await tx.delete(T).where(and(eq(T.id, topicId), eq(T.batchId, batchId)));
      // Close the gap so positions stay 1..n.
      await tx.execute(sql`
        UPDATE coaching_batch_topics AS t SET position = r.rn
        FROM (SELECT id, row_number() OVER (ORDER BY position, id) AS rn FROM coaching_batch_topics WHERE batch_id = ${batchId}) AS r
        WHERE t.id = r.id AND t.position <> r.rn`);
    });
    res.json({ ok: true });
  } catch (e) { if (sendError(res, e)) return; throw e; }
});

// ------------------------------------------------------------------ class sessions (owner only)

type SessionTx = { tx: Tx; batchId: number; date: string };

async function findSession({ tx, batchId, date }: SessionTx) {
  const [s] = await tx.select().from(CS).where(and(eq(CS.batchId, batchId), eq(CS.sessionDate, date))).limit(1);
  return s ?? null;
}

function checkWindow(date: string, today: string, past: boolean, future: boolean): void {
  if (past && date < addDays(today, -MAX_BACKFILL_DAYS)) {
    throw new HttpError(400, { error: `Dates older than ${MAX_BACKFILL_DAYS} days cannot be changed` });
  }
  if (future && date > addDays(today, MAX_AHEAD_DAYS)) {
    throw new HttpError(400, { error: `Dates more than ${MAX_AHEAD_DAYS} days ahead cannot be planned yet` });
  }
}

/** After a held class is undone, put the topic back to the state the remaining classes justify. */
async function refreshTopicAfterUndo(tx: Tx, topicId: number, wasCompleted: boolean): Promise<void> {
  const [{ held }] = await tx.select({ held: count() }).from(CS).where(and(eq(CS.taughtTopicId, topicId), eq(CS.status, "held")));
  const [{ completedBy }] = await tx.select({ completedBy: count() }).from(CS)
    .where(and(eq(CS.taughtTopicId, topicId), eq(CS.status, "held"), eq(CS.topicCompleted, true)));
  const [t] = await tx.select().from(T).where(eq(T.id, topicId)).limit(1);
  if (!t) return;
  if (wasCompleted && t.status === "done" && Number(completedBy) === 0) {
    await tx.update(T).set({ status: Number(held) > 0 ? "in_progress" : "pending", completedAt: null, updatedAt: new Date() }).where(eq(T.id, topicId));
  } else if (t.status === "in_progress" && Number(held) === 0) {
    await tx.update(T).set({ status: "pending", updatedAt: new Date() }).where(eq(T.id, topicId));
  }
}

// PUT /api/coaching/batches/:id/sessions/:date/target  { topicId | null, note? } — plan what to cover (today or later).
router.put("/coaching/batches/:id/sessions/:date/target", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "syllabus.manage", { write: true });
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  const body = bodyOf(req);
  try {
    const date = parseDateParam(req.params.date);
    const today = todayInDhaka();
    if (date < today) throw new HttpError(400, { error: "A target can only be set for today or a later date" });
    checkWindow(date, today, false, true);
    const note = validateNote(body.note);
    if (!note.ok) throw new HttpError(400, { error: note.error, errors: { note: note.error } });

    const session = await withBatch(m, batchId, async (tx) => {
      const topicId = (await optionalTopic(tx, m, batchId, body.topicId))?.id ?? null;
      const existing = await findSession({ tx, batchId, date });
      if (existing && existing.status !== "planned") {
        throw new HttpError(409, { error: "This class is already recorded. Reopen it to change the target.", code: "SESSION_NOT_PLANNED" });
      }
      if (existing) {
        const [row] = await tx.update(CS).set({ targetTopicId: topicId, note: "note" in body ? note.value : existing.note, updatedAt: new Date() })
          .where(eq(CS.id, existing.id)).returning();
        return row;
      }
      const [row] = await tx.insert(CS).values({
        workspaceId: m.workspaceId, batchId, sessionDate: date, targetTopicId: topicId, note: note.value, createdBy: m.userId,
      }).returning();
      return row;
    });
    res.json({ session: sessionDto(session) });
  } catch (e) { if (sendError(res, e)) return; throw e; }
});

// POST /api/coaching/batches/:id/sessions/:date/held  { topicId?, topicDone?, note? } — record a class as taught (today or earlier).
router.post("/coaching/batches/:id/sessions/:date/held", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "syllabus.manage", { write: true });
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  const body = bodyOf(req);
  try {
    const date = parseDateParam(req.params.date);
    const today = todayInDhaka();
    if (!canRecordSession(date, today)) throw new HttpError(400, { error: "A class can only be marked taught for today or an earlier date" });
    checkWindow(date, today, true, false);
    const note = validateNote(body.note);
    if (!note.ok) throw new HttpError(400, { error: note.error, errors: { note: note.error } });
    if (body.topicDone !== undefined && typeof body.topicDone !== "boolean") throw new HttpError(400, { error: "topicDone must be true or false" });
    const topicDone = body.topicDone === true;

    const session = await withBatch(m, batchId, async (tx) => {
      const existing = await findSession({ tx, batchId, date });
      if (existing?.status === "held") {
        throw new HttpError(409, { error: "This class is already marked taught. Reopen it to change it.", code: "ALREADY_HELD" });
      }
      // topicId omitted -> the planned target; null -> a class with no syllabus topic (test, doubt class, revision).
      const rawTopic = "topicId" in body ? body.topicId : existing?.targetTopicId ?? null;
      const topic = await optionalTopic(tx, m, batchId, rawTopic);
      if (topicDone && !topic) throw new HttpError(400, { error: "Choose the topic you finished", errors: { topicId: "Choose a topic" } });

      const values = {
        status: "held", taughtTopicId: topic?.id ?? null, topicCompleted: topicDone,
        heldAt: new Date(), updatedAt: new Date(),
        ...("note" in body ? { note: note.value } : {}),
      };
      let row;
      if (existing) [row] = await tx.update(CS).set(values).where(eq(CS.id, existing.id)).returning();
      else [row] = await tx.insert(CS).values({
        ...values, workspaceId: m.workspaceId, batchId, sessionDate: date, createdBy: m.userId, note: note.value,
      }).returning();

      if (topic) {
        if (topicDone && topic.status !== "done") {
          await tx.update(T).set({ status: "done", completedAt: new Date(), updatedAt: new Date() }).where(eq(T.id, topic.id));
        } else if (topic.status === "pending") {
          await tx.update(T).set({ status: "in_progress", updatedAt: new Date() }).where(eq(T.id, topic.id));
        }
      }
      return row;
    });
    res.json({ session: sessionDto(session) });
  } catch (e) { if (sendError(res, e)) return; throw e; }
});

// POST /api/coaching/batches/:id/sessions/:date/cancel  { note? } — the class did not happen.
router.post("/coaching/batches/:id/sessions/:date/cancel", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "syllabus.manage", { write: true });
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  const body = bodyOf(req);
  try {
    const date = parseDateParam(req.params.date);
    checkWindow(date, todayInDhaka(), true, true);
    const note = validateNote(body.note);
    if (!note.ok) throw new HttpError(400, { error: note.error, errors: { note: note.error } });
    const session = await withBatch(m, batchId, async (tx) => {
      const existing = await findSession({ tx, batchId, date });
      if (existing?.status === "held") {
        throw new HttpError(409, { error: "This class is marked taught. Reopen it first.", code: "ALREADY_HELD" });
      }
      if (existing) {
        const [row] = await tx.update(CS).set({ status: "cancelled", note: "note" in body ? note.value : existing.note, updatedAt: new Date() })
          .where(eq(CS.id, existing.id)).returning();
        return row;
      }
      const [row] = await tx.insert(CS).values({
        workspaceId: m.workspaceId, batchId, sessionDate: date, status: "cancelled", note: note.value, createdBy: m.userId,
      }).returning();
      return row;
    });
    res.json({ session: sessionDto(session) });
  } catch (e) { if (sendError(res, e)) return; throw e; }
});

// POST /api/coaching/batches/:id/sessions/:date/reopen — undo "taught" or "cancelled" (back to planned).
router.post("/coaching/batches/:id/sessions/:date/reopen", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "syllabus.manage", { write: true });
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  try {
    const date = parseDateParam(req.params.date);
    checkWindow(date, todayInDhaka(), true, true);
    const session = await withBatch(m, batchId, async (tx) => {
      const existing = await findSession({ tx, batchId, date });
      if (!existing) throw new HttpError(404, { error: "No class recorded on this date" });
      if (existing.status === "planned") return existing;
      const [row] = await tx.update(CS)
        .set({ status: "planned", taughtTopicId: null, topicCompleted: false, heldAt: null, updatedAt: new Date() })
        .where(eq(CS.id, existing.id)).returning();
      if (existing.status === "held" && existing.taughtTopicId) {
        await refreshTopicAfterUndo(tx, existing.taughtTopicId, existing.topicCompleted);
      }
      return row;
    });
    res.json({ session: sessionDto(session) });
  } catch (e) { if (sendError(res, e)) return; throw e; }
});

export default router;
