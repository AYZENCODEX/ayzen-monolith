import { Router } from "express";
import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import {
  db, coachingAlertQueueTable, coachingAttendanceTable, coachingBatchesTable, coachingClassSessionsTable,
  coachingEnrollmentsTable, coachingStudentsTable,
} from "@workspace/db";
import {
  ATTENDANCE_LIMITS, addDays, isClassDay, isIsoDate, planAlerts, sameMark, summarizeAttendance, todayInDhaka,
  validateAttendanceRecords,
} from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { HttpError, type Tx } from "../lib/coaching-enroll";
import { withBatch } from "../lib/coaching-batch-lock";
import { parseId } from "../lib/coaching-syllabus";

const router = Router();
const B = coachingBatchesTable;
const E = coachingEnrollmentsTable;
const S = coachingStudentsTable;
const CS = coachingClassSessionsTable;
const A = coachingAttendanceTable;
const Q = coachingAlertQueueTable;

// Every query is scoped by the caller's workspaceId; ids and dates from the client are validated, never trusted.

function dateParam(raw: unknown, today: string): string {
  if (typeof raw !== "string" || !isIsoDate(raw)) throw new HttpError(400, { error: "Invalid date (use YYYY-MM-DD)" });
  if (raw > today) throw new HttpError(400, { error: "Attendance cannot be taken for a future date" });
  if (raw < addDays(today, -ATTENDANCE_LIMITS.backfillDays)) {
    throw new HttpError(400, { error: `Attendance can only be changed for the last ${ATTENDANCE_LIMITS.backfillDays} days` });
  }
  return raw;
}

type Db = typeof db | Tx;

/** Students who belong to the batch on `date`: joined on/before it and still active (or left on/after it). */
async function rosterOn(d: Db, workspaceId: number, batchId: number, date: string) {
  const rows = await d
    .select({ studentId: S.id, fullName: S.fullName, nickname: S.nickname })
    .from(E).innerJoin(S, eq(S.id, E.studentId))
    .where(and(
      eq(E.workspaceId, workspaceId), eq(E.batchId, batchId),
      sql`${E.joinedAt} <= ${date}::date`,
      sql`(${E.status} = 'active' OR ${E.leftAt}::date >= ${date}::date)`,
    ))
    .orderBy(asc(sql`lower(${S.fullName})`), asc(S.id));
  const seen = new Set<number>(); // a student who dropped and re-enrolled has two rows
  return rows.filter((r) => (seen.has(r.studentId) ? false : (seen.add(r.studentId), true)));
}

async function findSession(d: Db, batchId: number, date: string) {
  const [s] = await d.select().from(CS).where(and(eq(CS.batchId, batchId), eq(CS.sessionDate, date))).limit(1);
  return s ?? null;
}

// GET /api/coaching/batches/:id/attendance?date=YYYY-MM-DD  (default today)
router.get("/coaching/batches/:id/attendance", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "presence.view");
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  try {
    const today = todayInDhaka();
    const date = req.query.date === undefined ? today : dateParam(req.query.date, today);
    const [batch] = await db.select().from(B).where(and(eq(B.id, batchId), eq(B.workspaceId, m.workspaceId))).limit(1);
    if (!batch) { res.status(404).json({ error: "Batch not found" }); return; }

    const roster = await rosterOn(db, m.workspaceId, batchId, date);
    const session = await findSession(db, batchId, date);
    const marks = session
      ? await db.select().from(A).where(and(eq(A.sessionId, session.id), eq(A.workspaceId, m.workspaceId)))
      : [];
    const markBy = new Map(marks.map((a) => [a.studentId, a]));

    // A student who already has a mark but is no longer on the roster (dropped later) must not vanish from the sheet.
    const extraIds = marks.map((a) => a.studentId).filter((id) => !roster.some((r) => r.studentId === id));
    const extra = extraIds.length
      ? await db.select({ studentId: S.id, fullName: S.fullName, nickname: S.nickname }).from(S)
          .where(and(eq(S.workspaceId, m.workspaceId), inArray(S.id, extraIds)))
      : [];

    const students = [...roster, ...extra].map((r) => {
      const a = markBy.get(r.studentId);
      return { ...r, status: a?.status ?? null, minutesLate: a?.minutesLate ?? null };
    });

    res.json({
      batch: { id: batch.id, name: batch.name, subject: batch.subject, classLevel: batch.classLevel, status: batch.status },
      date, today, minDate: addDays(today, -ATTENDANCE_LIMITS.backfillDays),
      isClassDay: isClassDay(batch.classDays, date),
      session: session ? { id: session.id, status: session.status } : null,
      students,
      summary: summarizeAttendance(students),
    });
  } catch (e) {
    if (e instanceof HttpError) { res.status(e.status).json(e.body); return; }
    throw e;
  }
});

// PUT /api/coaching/batches/:id/attendance/:date  { records: [{ studentId, status, minutesLate? }] }
// Saves all given marks atomically; unchanged marks are skipped; the guardian alert queue follows the marks.
router.put("/coaching/batches/:id/attendance/:date", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "presence.mark", { write: true });
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  try {
    const date = dateParam(req.params.date, todayInDhaka());
    const parsed = validateAttendanceRecords((req.body as { records?: unknown } | undefined)?.records);
    if (!parsed.ok) { res.status(400).json({ error: "Invalid attendance", errors: parsed.errors }); return; }
    const records = parsed.value;

    const result = await withBatch(m, batchId, async (tx) => {
      const roster = await rosterOn(tx, m.workspaceId, batchId, date);
      let session = await findSession(tx, batchId, date);
      if (session?.status === "cancelled") {
        throw new HttpError(409, { error: "This class is cancelled. Undo the cancellation on the syllabus page first.", code: "SESSION_CANCELLED" });
      }
      const existing = session
        ? await tx.select().from(A).where(and(eq(A.sessionId, session.id), eq(A.workspaceId, m.workspaceId)))
        : [];
      const prevBy = new Map(existing.map((a) => [a.studentId, a]));

      const allowed = new Set([...roster.map((r) => r.studentId), ...existing.map((a) => a.studentId)]);
      const stranger = records.find((r) => !allowed.has(r.studentId));
      if (stranger) {
        throw new HttpError(400, { error: "A student is not in this batch on that date", code: "NOT_ON_ROSTER", studentId: stranger.studentId });
      }

      if (!session) {
        [session] = await tx.insert(CS).values({
          workspaceId: m.workspaceId, batchId, sessionDate: date, createdBy: m.userId,
        }).returning();
      }
      const sessionId = session.id;

      let changed = 0;
      for (const r of records) {
        const prev = prevBy.get(r.studentId);
        if (prev && sameMark(prev, r)) continue;
        changed++;
        const now = new Date();
        const [row] = await tx.insert(A).values({
          workspaceId: m.workspaceId, sessionId, studentId: r.studentId, status: r.status, minutesLate: r.minutesLate, markedBy: m.userId,
        }).onConflictDoUpdate({
          target: [A.sessionId, A.studentId],
          set: { status: r.status, minutesLate: r.minutesLate, markedBy: m.userId, updatedAt: now },
        }).returning();

        const plan = planAlerts(prev?.status, r.status);
        if (plan.cancel) {
          await tx.update(Q).set({ status: "cancelled", updatedAt: now })
            .where(and(eq(Q.attendanceId, row.id), eq(Q.kind, plan.cancel), eq(Q.status, "pending"))); // sent alerts stay sent
        }
        if (plan.enqueue) {
          await tx.insert(Q).values({ workspaceId: m.workspaceId, attendanceId: row.id, kind: plan.enqueue }).onConflictDoNothing();
          // A mark flipped back to absent/late after being cancelled re-opens the same alert.
          await tx.update(Q).set({ status: "pending", updatedAt: now })
            .where(and(eq(Q.attendanceId, row.id), eq(Q.kind, plan.enqueue), eq(Q.status, "cancelled")));
        }
      }
      return { saved: changed, unchanged: records.length - changed };
    });
    res.json(result);
  } catch (e) {
    if (e instanceof HttpError) { res.status(e.status).json(e.body); return; }
    throw e;
  }
});

// GET /api/coaching/presence/today — "Today" page: every active batch with today's attendance counts.
router.get("/coaching/presence/today", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "presence.view");
  if (!m) return;
  const today = todayInDhaka();
  const batches = await db.select().from(B)
    .where(and(eq(B.workspaceId, m.workspaceId), eq(B.status, "active"))).orderBy(asc(B.name));
  const [{ pending }] = await db.select({ pending: count() }).from(Q)
    .where(and(eq(Q.workspaceId, m.workspaceId), eq(Q.status, "pending")));
  if (batches.length === 0) { res.json({ today, pendingAlerts: Number(pending), batches: [] }); return; }
  const ids = batches.map((b) => b.id);

  const [sessions, rosterRows, markRows] = await Promise.all([
    db.select().from(CS).where(and(eq(CS.workspaceId, m.workspaceId), eq(CS.sessionDate, today), inArray(CS.batchId, ids))),
    db.select({ batchId: E.batchId, n: count() }).from(E)
      .where(and(eq(E.workspaceId, m.workspaceId), eq(E.status, "active"), inArray(E.batchId, ids))).groupBy(E.batchId),
    db.select({ batchId: CS.batchId, status: A.status, n: count() }).from(A).innerJoin(CS, eq(CS.id, A.sessionId))
      .where(and(eq(A.workspaceId, m.workspaceId), eq(CS.sessionDate, today), inArray(CS.batchId, ids)))
      .groupBy(CS.batchId, A.status),
  ]);

  res.json({
    today,
    pendingAlerts: Number(pending),
    batches: batches.map((b) => {
      const s = sessions.find((x) => x.batchId === b.id);
      const counts = { present: 0, absent: 0, late: 0 };
      for (const r of markRows) if (r.batchId === b.id && r.status in counts) counts[r.status as keyof typeof counts] = Number(r.n);
      const enrolled = Number(rosterRows.find((r) => r.batchId === b.id)?.n ?? 0);
      const marked = counts.present + counts.absent + counts.late;
      return {
        id: b.id, name: b.name, subject: b.subject, classLevel: b.classLevel,
        startTime: b.startTime, endTime: b.endTime,
        classToday: isClassDay(b.classDays, today), sessionStatus: s?.status ?? null,
        enrolled, marked, ...counts,
      };
    }),
  });
});

export default router;
