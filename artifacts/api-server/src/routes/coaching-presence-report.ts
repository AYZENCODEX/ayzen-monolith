import { Router } from "express";
import { and, asc, between, desc, eq, inArray, ne, sql } from "drizzle-orm";
import {
  db, coachingAttendanceTable, coachingBatchesTable, coachingClassSessionsTable, coachingStudentsTable,
} from "@workspace/db";
import {
  REPORT_LIMITS, groupAbsences, reportTotals, resolveRange, sortPerformance, studentPerformance, todayInDhaka,
} from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { parseId } from "../lib/coaching-syllabus";

const router = Router();
const B = coachingBatchesTable;
const S = coachingStudentsTable;
const CS = coachingClassSessionsTable;
const A = coachingAttendanceTable;

// Every query is scoped by the caller's workspaceId; ids and dates from the client are validated, never trusted.
// Only marks on classes that were not cancelled count. A student with no mark on a class (never taken) counts for nothing.

// GET /api/coaching/presence/report?batchId=&from=YYYY-MM-DD&to=YYYY-MM-DD   (default: last 30 days, all batches)
router.get("/coaching/presence/report", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "presence.view");
  if (!m) return;
  const ws = m.workspaceId;

  const today = todayInDhaka();
  const range = resolveRange({ from: req.query.from, to: req.query.to }, today);
  if (!range.ok) { res.status(400).json({ error: range.error }); return; }

  const batchId = req.query.batchId === undefined || req.query.batchId === "" ? null : parseId(req.query.batchId);
  if (req.query.batchId !== undefined && req.query.batchId !== "" && !batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }

  const batches = await db.select({ id: B.id, name: B.name, status: B.status }).from(B)
    .where(eq(B.workspaceId, ws)).orderBy(asc(B.status), asc(sql`lower(${B.name})`));
  if (batchId && !batches.some((b) => b.id === batchId)) { res.status(404).json({ error: "Batch not found" }); return; }
  const batchName = new Map(batches.map((b) => [b.id, b.name]));

  const scope = and(
    eq(A.workspaceId, ws),
    eq(CS.workspaceId, ws),
    between(CS.sessionDate, range.from, range.to),
    ne(CS.status, "cancelled"),
    batchId ? eq(CS.batchId, batchId) : undefined,
  );

  const [perStudentRows, [taken], notPresent] = await Promise.all([
    // One row per student + status: counts and total minutes late.
    db.select({
      studentId: S.id, fullName: S.fullName, nickname: S.nickname, status: A.status,
      n: sql<number>`count(*)::int`,
      minutes: sql<number>`coalesce(sum(${A.minutesLate}), 0)::int`,
    })
      .from(A).innerJoin(CS, eq(CS.id, A.sessionId)).innerJoin(S, eq(S.id, A.studentId))
      .where(scope).groupBy(S.id, S.fullName, S.nickname, A.status),
    // Classes on which attendance was actually taken.
    db.select({ n: sql<number>`count(distinct ${A.sessionId})::int` })
      .from(A).innerJoin(CS, eq(CS.id, A.sessionId)).where(scope),
    // Every absent / late mark, newest class first (one extra row tells us whether the list was cut).
    db.select({
      date: CS.sessionDate, batchId: CS.batchId, studentId: S.id, fullName: S.fullName, nickname: S.nickname,
      status: A.status, minutesLate: A.minutesLate,
    })
      .from(A).innerJoin(CS, eq(CS.id, A.sessionId)).innerJoin(S, eq(S.id, A.studentId))
      .where(and(scope, inArray(A.status, ["absent", "late"])))
      .orderBy(desc(CS.sessionDate), asc(CS.batchId), asc(sql`lower(${S.fullName})`), asc(S.id))
      .limit(REPORT_LIMITS.absentRowsMax + 1),
  ]);

  // Fold the (student, status) rows into one record per student.
  const byStudent = new Map<number, { studentId: number; fullName: string; nickname: string | null; present: number; absent: number; late: number; minutesLateTotal: number }>();
  for (const r of perStudentRows) {
    let s = byStudent.get(r.studentId);
    if (!s) { s = { studentId: r.studentId, fullName: r.fullName, nickname: r.nickname, present: 0, absent: 0, late: 0, minutesLateTotal: 0 }; byStudent.set(r.studentId, s); }
    if (r.status === "present") s.present = r.n;
    else if (r.status === "absent") s.absent = r.n;
    else if (r.status === "late") { s.late = r.n; s.minutesLateTotal = r.minutes; }
  }
  const students = sortPerformance(
    [...byStudent.values()].map((s) => ({ studentId: s.studentId, fullName: s.fullName, nickname: s.nickname, ...studentPerformance(s) })),
  );

  const daysTruncated = notPresent.length > REPORT_LIMITS.absentRowsMax;
  const days = groupAbsences(
    notPresent.slice(0, REPORT_LIMITS.absentRowsMax).map((r) => ({ ...r, batchName: batchName.get(r.batchId) ?? "Batch" })),
  );

  res.json({
    from: range.from, to: range.to, today, batchId,
    batches: batches.map((b) => ({ id: b.id, name: b.name, archived: b.status === "archived" })),
    summary: reportTotals(students, Number(taken?.n ?? 0)),
    days,
    students: students.slice(0, REPORT_LIMITS.studentsMax),
    truncated: { days: daysTruncated, students: students.length > REPORT_LIMITS.studentsMax },
  });
});

export default router;
