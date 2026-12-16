import { Router } from "express";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  db,
  coachingAbsenceRequestsTable, coachingAttendanceTable, coachingBackupRequestsTable,
  coachingBatchesTable, coachingClassSessionsTable, coachingEnrollmentsTable,
  coachingGuardiansTable, coachingInvoicesTable, coachingPlanOverridesTable,
  coachingPlanTiersTable, coachingStudentsTable, coachingSupportTicketsTable,
  coachingTestResultsTable, coachingTestsTable,
  coachingPaymentsTable, coachingBatchTopicsTable, coachingTopicMasteryTable,
} from "@workspace/db";
import {
  attendanceHeatmap, backupScheduleProblems, planBatchMerge, planStudentMigration, quickView,
  OKAS_PLAN_CATALOG, normalizePlanKey, resolveOkasPlan, todayInDhaka, validateAbsenceRequest, validateBackupRequest,
  validatePlanOverride, canTransitionAbsenceRequest, canTransitionBackupRequest,
  isIsoDate, can, guardianRollup, normalizeGuardianPhone, teacherRollup,
} from "@ayzen/coaching-core";
import { requireAuth, getRequestUser } from "../middlewares/auth";
import { requireCoachingPermission, type CoachingMembership } from "../lib/coaching-access";
import { isPlatformAdmin } from "../lib/coaching-client-policy";
import { parseId } from "../lib/coaching-syllabus";

const router = Router();

const B = coachingBatchesTable;
const E = coachingEnrollmentsTable;
const S = coachingStudentsTable;
const G = coachingGuardiansTable;
const A = coachingAttendanceTable;
const CS = coachingClassSessionsTable;
const I = coachingInvoicesTable;
const T = coachingTestsTable;
const TR = coachingTestResultsTable;
const AR = coachingAbsenceRequestsTable;
const BR = coachingBackupRequestsTable;
const PT = coachingPlanTiersTable;
const PO = coachingPlanOverridesTable;
const ST = coachingSupportTicketsTable;
const PAY = coachingPaymentsTable;
const BT = coachingBatchTopicsTable;
const TM = coachingTopicMasteryTable;

/**
 * Okas console operations API (PR #45 follow-up).
 *
 * Every read and write is scoped to the caller's workspace. Merge and migration
 * come in two steps on purpose: `preview` returns the plan and touches nothing,
 * and only the `apply` call (which re-runs the same planner) writes rows.
 */

const MAX_HEATMAP_DAYS = 400;

function bad(res: import("express").Response, error: string) {
  res.status(400).json({ error });
}

/** Roster of active enrollments for a batch, with the student row attached. */
async function activeRoster(workspaceId: number, batchId: number) {
  return db
    .select({
      enrollmentId: E.id, studentId: S.id, fullName: S.fullName, nickname: S.nickname,
      joinedAt: E.joinedAt, status: E.status, feeOverride: E.feeOverride,
    })
    .from(E)
    .innerJoin(S, eq(S.id, E.studentId))
    .where(and(eq(E.workspaceId, workspaceId), eq(E.batchId, batchId), eq(E.status, "active")))
    .orderBy(asc(sql`lower(${S.fullName})`), asc(S.id));
}

// ── batch dashboard: cards ────────────────────────────────────────────────────

// GET /api/coaching/dashboard/batches?q=
// One call feeds the card grid: name, subject, roster count, capacity, next class.
router.get("/coaching/dashboard/batches", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "batches.view");
  if (!m) return;
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const today = todayInDhaka();

  const batches = await db
    .select()
    .from(B)
    .where(and(
      eq(B.workspaceId, m.workspaceId),
      q ? sql`(lower(${B.name}) LIKE ${"%" + q.toLowerCase() + "%"} OR lower(coalesce(${B.subject}, '')) LIKE ${"%" + q.toLowerCase() + "%"})` : undefined,
    ))
    .orderBy(asc(sql`lower(${B.name})`), asc(B.id));

  const ids = batches.map((b) => b.id);
  const counts = ids.length
    ? await db
        .select({ batchId: E.batchId, n: sql<number>`count(*)::int` })
        .from(E)
        .where(and(eq(E.workspaceId, m.workspaceId), eq(E.status, "active"), inArray(E.batchId, ids)))
        .groupBy(E.batchId)
    : [];
  const countBy = new Map(counts.map((c) => [c.batchId, c.n]));
  const dues = ids.length
    ? await db
        .select({ batchId: I.batchId, n: sql<number>`coalesce(sum(${I.amount}), 0)::int` })
        .from(I)
        .where(and(eq(I.workspaceId, m.workspaceId), inArray(I.batchId, ids), sql`${I.status} NOT IN ('paid', 'void')`))
        .groupBy(I.batchId)
    : [];
  const dueBy = new Map(dues.map((d) => [d.batchId, d.n]));

  const nextSessions = ids.length
    ? await db
        .select({ batchId: CS.batchId, sessionDate: CS.sessionDate })
        .from(CS)
        .where(and(eq(CS.workspaceId, m.workspaceId), gte(CS.sessionDate, today), inArray(CS.batchId, ids)))
        .orderBy(asc(CS.sessionDate))
    : [];
  const nextBy = new Map<number, string>();
  for (const s of nextSessions) if (!nextBy.has(s.batchId)) nextBy.set(s.batchId, s.sessionDate);

  // Teacher names are best-effort: a workspace that has not run the teacher migration yet still gets its batches.
  const teacherBy = new Map<number, string>();
  try {
    const tr: any = await db.execute(sql`SELECT b.id, t.full_name AS name FROM coaching_batches b
      JOIN coaching_teachers t ON t.id = b.teacher_id WHERE b.workspace_id = ${m.workspaceId}`);
    for (const x of tr?.rows ?? []) teacherBy.set(Number(x.id), String(x.name));
  } catch { /* teachers table not there yet */ }

  res.json({
    today,
    batches: batches.map((b) => ({
      id: b.id, name: b.name, subject: b.subject, classLevel: b.classLevel,
      teacherName: teacherBy.get(b.id) ?? null,
      status: b.status,
      classDays: b.classDays, startTime: b.startTime, endTime: b.endTime, location: b.location,
      monthlyFee: b.monthlyFee, archivedAt: b.archivedAt,
      studentCount: countBy.get(b.id) ?? 0,
      dueBdt: dueBy.get(b.id) ?? 0,
      capacity: b.capacity,
      nextSessionDate: nextBy.get(b.id) ?? null,
      canMerge: true,
    })),
  });
});

// ── batch page: roster + enrolled students ────────────────────────────────────

// GET /api/coaching/batches/:id/roster
router.get("/coaching/batches/:id/roster", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "students.view");
  if (!m) return;
  const batchId = parseId(req.params.id);
  if (!batchId) { bad(res, "Invalid batch id"); return; }
  const [batch] = await db.select().from(B).where(and(eq(B.id, batchId), eq(B.workspaceId, m.workspaceId))).limit(1);
  if (!batch) { res.status(404).json({ error: "Batch not found" }); return; }

  const roster = await activeRoster(m.workspaceId, batchId);
  const ids = roster.map((r) => r.studentId);

  const guardians = ids.length
    ? await db.select().from(G).where(and(eq(G.workspaceId, m.workspaceId), inArray(G.studentId, ids)))
    : [];
  const gBy = new Map<number, typeof guardians>();
  for (const g of guardians) {
    const list = gBy.get(g.studentId) ?? [];
    list.push(g);
    gBy.set(g.studentId, list);
  }

  // Per-student numbers for the roster cards (absence %, open dues in this batch, test average in this batch).
  const att = ids.length
    ? await db.select({ studentId: A.studentId, status: A.status, n: sql<number>`count(*)::int` })
        .from(A).where(and(eq(A.workspaceId, m.workspaceId), inArray(A.studentId, ids))).groupBy(A.studentId, A.status)
    : [];
  const dueRows = ids.length
    ? await db.select({ studentId: I.studentId, n: sql<number>`coalesce(sum(${I.amount}), 0)::int` })
        .from(I)
        .where(and(eq(I.workspaceId, m.workspaceId), eq(I.batchId, batchId), inArray(I.studentId, ids), sql`${I.status} NOT IN ('paid', 'void')`))
        .groupBy(I.studentId)
    : [];
  const testRows = ids.length
    ? await db.select({ studentId: TR.studentId, marks: TR.marks, maxMarks: T.maxMarks })
        .from(TR).innerJoin(T, eq(T.id, TR.testId))
        .where(and(eq(TR.workspaceId, m.workspaceId), eq(T.batchId, batchId), inArray(TR.studentId, ids)))
    : [];
  const absRate = (sid: number) => {
    const rows = att.filter((x) => x.studentId === sid);
    const get = (st: string) => rows.filter((x) => x.status === st).reduce((n, x) => n + x.n, 0);
    const absent = get("absent"), total = absent + get("present") + get("late");
    return total ? Math.round((absent / total) * 100) : 0;
  };
  const testPct = (sid: number) => {
    const rows = testRows.filter((x) => x.studentId === sid && x.marks != null && x.maxMarks);
    if (!rows.length) return null;
    return Math.round(rows.reduce((n, x) => n + (Number(x.marks) / Number(x.maxMarks)) * 100, 0) / rows.length);
  };

  res.json({
    batch: { id: batch.id, name: batch.name, subject: batch.subject, classLevel: batch.classLevel, capacity: batch.capacity, status: batch.status },
    students: roster.map((r) => ({
      ...r,
      absenceRatePct: absRate(r.studentId),
      dueBdt: dueRows.find((d) => d.studentId === r.studentId)?.n ?? 0,
      testPct: testPct(r.studentId),
      guardians: (gBy.get(r.studentId) ?? []).map((g) => ({
        id: g.id, name: g.name, phone: g.phone, relation: g.relation, whatsappOptIn: g.whatsappOptIn,
      })),
    })),
  });
});

// ── student quick view + full detail ──────────────────────────────────────────

async function studentFacts(workspaceId: number, studentId: number) {
  const [student] = await db
    .select()
    .from(S)
    .where(and(eq(S.id, studentId), eq(S.workspaceId, workspaceId)))
    .limit(1);
  if (!student) return null;

  const [attendance, tests, invoices, dueRows, guardians, enrollments] = await Promise.all([
    db
      .select({ status: A.status, n: sql<number>`count(*)::int` })
      .from(A)
      .where(and(eq(A.workspaceId, workspaceId), eq(A.studentId, studentId)))
      .groupBy(A.status),
    db
      .select({
        id: TR.id, testId: TR.testId, marks: TR.marks, recordedAt: TR.createdAt,
        title: T.title, maxMarks: T.maxMarks, testDate: T.testDate,
      })
      .from(TR)
      .leftJoin(T, eq(T.id, TR.testId))
      .where(and(eq(TR.workspaceId, workspaceId), eq(TR.studentId, studentId)))
      .orderBy(desc(TR.createdAt))
      .limit(50),
    db
      .select()
      .from(I)
      .where(and(eq(I.workspaceId, workspaceId), eq(I.studentId, studentId)))
      .orderBy(desc(I.createdAt))
      .limit(50),
    // The amount owed is summed over ALL of the student's invoices, not the newest 50 listed above: a student with
    // more than 50 invoices would otherwise be shown owing less than the guardian list and the students list say.
    db
      .select({ n: sql<number>`coalesce(sum(${I.amount}), 0)::int` })
      .from(I)
      .where(and(eq(I.workspaceId, workspaceId), eq(I.studentId, studentId), sql`${I.status} NOT IN ('paid', 'void')`)),
    db
      .select()
      .from(G)
      .where(and(eq(G.workspaceId, workspaceId), eq(G.studentId, studentId))),
    db
      .select({ batchId: E.batchId, status: E.status, joinedAt: E.joinedAt, batchName: B.name })
      .from(E)
      .innerJoin(B, eq(B.id, E.batchId))
      .where(and(eq(E.workspaceId, workspaceId), eq(E.studentId, studentId)))
      .orderBy(desc(E.joinedAt)),
  ]);

  const sum = (s: string) => attendance.filter((a) => a.status === s).reduce((n, a) => n + a.n, 0);
  const present = sum("present") + sum("late");
  const absent = sum("absent");
  const expected = present + absent;

  // Invoice status vocabulary is the stored one: pending/claimed/paid/rejected/void.
  // Everything except paid and void is still owed; "overdue" is derived from dueAt, not stored.
  const dueBdt = dueRows[0]?.n ?? 0;

  const quality = quickView({
    attendance: { present, absent, late: sum("late"), expected },
    tests: tests.map((t) => ({ marks: t.marks == null ? null : Number(t.marks), total: t.maxMarks ?? null })),
    dueBdt,
  });

  return { student, attendance, tests, invoices, guardians, enrollments, present, absent, dueBdt, quality };
}

// GET /api/coaching/students/:id/quick-view
router.get("/coaching/students/:id/quick-view", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "students.view");
  if (!m) return;
  const studentId = parseId(req.params.id);
  if (!studentId) { bad(res, "Invalid student id"); return; }
  const f = await studentFacts(m.workspaceId, studentId);
  if (!f) { res.status(404).json({ error: "Student not found" }); return; }

  res.json({
    student: {
      id: f.student.id, fullName: f.student.fullName, nickname: f.student.nickname,
      schoolCollege: f.student.schoolCollege, curriculum: f.student.curriculum,
      fatherName: f.student.fatherName, motherName: f.student.motherName,
      address: f.student.address, residentialAddress: f.student.residentialAddress,
    },
    batches: f.enrollments,
    metrics: {
      absenceRatePct: f.quality.absenceRatePct,
      testPerformancePct: f.quality.testPerformancePct,
      testsCounted: f.quality.testsCounted,
      sessions: f.present + f.absent,
      present: f.present,
      absent: f.absent,
    },
    payment: f.quality.payment,
    guardians: f.guardians.map((g) => ({ id: g.id, name: g.name, phone: g.phone, relation: g.relation, whatsappOptIn: g.whatsappOptIn })),
  });
});

// GET /api/coaching/students/:id/full?days=120
router.get("/coaching/students/:id/full", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "students.view");
  if (!m) return;
  const studentId = parseId(req.params.id);
  if (!studentId) { bad(res, "Invalid student id"); return; }
  const f = await studentFacts(m.workspaceId, studentId);
  if (!f) { res.status(404).json({ error: "Student not found" }); return; }

  const days = Math.min(MAX_HEATMAP_DAYS, Math.max(7, Number(req.query.days ?? 120) || 120));
  const today = todayInDhaka();
  const from = new Date(`${today}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - (days - 1));
  const fromIso = from.toISOString().slice(0, 10);

  const events = await db
    .select({ date: CS.sessionDate, status: A.status })
    .from(A)
    .innerJoin(CS, eq(CS.id, A.sessionId))
    .where(and(eq(A.workspaceId, m.workspaceId), eq(A.studentId, studentId), gte(CS.sessionDate, fromIso)))
    .orderBy(asc(CS.sessionDate));

  const payments = await db
    .select({
      id: PAY.id, invoiceId: PAY.invoiceId, method: PAY.method, amount: PAY.amount, status: PAY.status,
      verifiedAt: PAY.verifiedAt, createdAt: PAY.createdAt, period: I.period,
    })
    .from(PAY)
    .innerJoin(I, eq(I.id, PAY.invoiceId))
    .where(and(eq(PAY.workspaceId, m.workspaceId), eq(I.studentId, studentId)))
    .orderBy(desc(PAY.createdAt))
    .limit(50);

  // Student progress: syllabus coverage of each active batch + this student's topic mastery.
  const activeBatchIds = f.enrollments.filter((e) => e.status === "active").map((e) => e.batchId);
  const topics = activeBatchIds.length
    ? await db.select({ id: BT.id, batchId: BT.batchId, title: BT.title, status: BT.status, position: BT.position })
        .from(BT).where(and(eq(BT.workspaceId, m.workspaceId), inArray(BT.batchId, activeBatchIds))).orderBy(asc(BT.position))
    : [];
  const mastery = topics.length
    ? await db.select({ topicId: TM.topicId, pct: TM.masteryPct, measuredAt: TM.measuredAt })
        .from(TM).where(and(eq(TM.workspaceId, m.workspaceId), eq(TM.studentId, studentId), inArray(TM.topicId, topics.map((t) => t.id))))
        .orderBy(desc(TM.measuredAt))
    : [];
  const progress = f.enrollments.filter((e) => e.status === "active").map((e) => {
    const mine = topics.filter((t) => t.batchId === e.batchId);
    const done = mine.filter((t) => t.status === "completed").length;
    return {
      batchId: e.batchId, batchName: e.batchName, topicsTotal: mine.length, topicsDone: done,
      topics: mine.map((t) => ({
        id: t.id, title: t.title, status: t.status,
        masteryPct: mastery.find((x) => x.topicId === t.id)?.pct ?? null,
      })),
    };
  });

  res.json({
    student: f.student,
    batches: f.enrollments,
    payments,
    progress,
    guardians: f.guardians,
    metrics: {
      absenceRatePct: f.quality.absenceRatePct,
      testPerformancePct: f.quality.testPerformancePct,
      sessions: f.present + f.absent,
      present: f.present,
      absent: f.absent,
    },
    payment: f.quality.payment,
    invoices: f.invoices,
    tests: f.tests,
    attendance: attendanceHeatmap({ todayIso: today, days, events }),
  });
});

// ── merge + migrate ──────────────────────────────────────────────────────────

// POST /api/coaching/batches/merge/preview  { targetBatchId, sourceBatchIds: [] }
router.post("/coaching/batches/merge/preview", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "batches.merge");
  if (!m) return;
  const targetBatchId = parseId(req.body?.targetBatchId);
  const rawSources: unknown = req.body?.sourceBatchIds;
  if (!targetBatchId || !Array.isArray(rawSources) || rawSources.length === 0) {
    bad(res, "targetBatchId and sourceBatchIds are required");
    return;
  }
  const sourceIds = rawSources.map((x) => parseId(x)).filter((x): x is number => x != null && x !== targetBatchId);
  if (sourceIds.length === 0) { bad(res, "Pick at least one source batch other than the target"); return; }

  const rows = await db
    .select()
    .from(B)
    .where(and(eq(B.workspaceId, m.workspaceId), inArray(B.id, [targetBatchId, ...sourceIds])));
  const target = rows.find((r) => r.id === targetBatchId);
  if (!target) { res.status(404).json({ error: "Target batch not found" }); return; }
  const missing = sourceIds.filter((id) => !rows.some((r) => r.id === id));
  if (missing.length) { res.status(404).json({ error: "Source batch not found", missing }); return; }

  const targetRoster = await activeRoster(m.workspaceId, targetBatchId);
  const sources = await db
    .select({ batchId: E.batchId, studentId: E.studentId, fullName: S.fullName })
    .from(E)
    .innerJoin(S, eq(S.id, E.studentId))
    .where(and(eq(E.workspaceId, m.workspaceId), eq(E.status, "active"), inArray(E.batchId, sourceIds)))
    .orderBy(asc(E.batchId), asc(sql`lower(${S.fullName})`));

  const plan = planBatchMerge({
    targetCapacity: target.capacity,
    targetActive: targetRoster.length,
    targetStudentIds: targetRoster.map((r) => r.studentId),
    sourceStudents: sources,
  });

  res.json({
    preview: true,
    target: { id: target.id, name: target.name, capacity: target.capacity, active: targetRoster.length },
    sources: rows.filter((r) => r.id !== targetBatchId).map((r) => ({ id: r.id, name: r.name })),
    plan,
    nameByStudentId: Object.fromEntries(sources.map((s) => [s.studentId, s.fullName])),
  });
});

// POST /api/coaching/batches/merge  { targetBatchId, sourceBatchIds: [], archiveSources?: bool, confirm: true }
router.post("/coaching/batches/merge", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "batches.merge", { write: true });
  if (!m) return;
  if (req.body?.confirm !== true) { bad(res, "Send confirm: true to apply this merge"); return; }
  const targetBatchId = parseId(req.body?.targetBatchId);
  const rawSources: unknown = req.body?.sourceBatchIds;
  if (!targetBatchId || !Array.isArray(rawSources)) { bad(res, "targetBatchId and sourceBatchIds are required"); return; }
  const sourceIds = rawSources.map((x) => parseId(x)).filter((x): x is number => x != null && x !== targetBatchId);
  if (!sourceIds.length) { bad(res, "Pick at least one source batch"); return; }

  const rows = await db.select().from(B).where(and(eq(B.workspaceId, m.workspaceId), inArray(B.id, [targetBatchId, ...sourceIds])));
  const target = rows.find((r) => r.id === targetBatchId);
  if (!target || rows.length !== sourceIds.length + 1) { res.status(404).json({ error: "Batch not found" }); return; }

  const result = await db.transaction(async (tx) => {
    const targetRoster = await tx
      .select({ studentId: E.studentId })
      .from(E)
      .where(and(eq(E.workspaceId, m.workspaceId), eq(E.batchId, targetBatchId), eq(E.status, "active")));
    const sourceRows = await tx
      .select({ id: E.id, batchId: E.batchId, studentId: E.studentId })
      .from(E)
      .where(and(eq(E.workspaceId, m.workspaceId), eq(E.status, "active"), inArray(E.batchId, sourceIds)));

    const plan = planBatchMerge({
      targetCapacity: target.capacity,
      targetActive: targetRoster.length,
      targetStudentIds: targetRoster.map((r) => r.studentId),
      sourceStudents: sourceRows,
    });
    if (!plan.ok) return { ok: false as const, plan };

    const moveIds = sourceRows.filter((r) => plan.moves.some((mv) => mv.studentId === r.studentId)).map((r) => r.id);
    if (moveIds.length) {
      await tx
        .update(E)
        .set({ batchId: targetBatchId, updatedAt: new Date() })
        .where(and(eq(E.workspaceId, m.workspaceId), inArray(E.id, moveIds)));
    }
    // Students who were already in the target keep one active row: retire the duplicate source enrollment.
    const dupIds = sourceRows.filter((r) => !plan.moves.some((mv) => mv.studentId === r.studentId)).map((r) => r.id);
    if (dupIds.length) {
      await tx
        .update(E)
        .set({ status: "merged", leftAt: new Date(), updatedAt: new Date() })
        .where(and(eq(E.workspaceId, m.workspaceId), inArray(E.id, dupIds)));
    }

    let archived: number[] = [];
    if (req.body?.archiveSources === true) {
      // Empty source batches only: a source that still holds students is left alone.
      const stillThere = await tx
        .select({ batchId: E.batchId })
        .from(E)
        .where(and(eq(E.workspaceId, m.workspaceId), eq(E.status, "active"), inArray(E.batchId, sourceIds)));
      const busy = new Set(stillThere.map((r) => r.batchId));
      archived = sourceIds.filter((id) => !busy.has(id));
      if (archived.length) {
        await tx
          .update(B)
          .set({ status: "archived", archivedAt: new Date(), updatedAt: new Date() })
          .where(and(eq(B.workspaceId, m.workspaceId), inArray(B.id, archived)));
      }
    }

    return { ok: true as const, plan, moved: moveIds.length, duplicatesRetired: dupIds.length, archived };
  });

  if (!result.ok) {
    res.status(409).json({ error: "Merge would overflow the target batch", plan: result.plan });
    return;
  }
  res.json({ merged: true, ...result });
});

// POST /api/coaching/students/:id/migrate  { targetBatchId, preview?: true }
router.post("/coaching/students/:id/migrate", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "students.migrate", { write: true });
  if (!m) return;
  const studentId = parseId(req.params.id);
  const targetBatchId = parseId(req.body?.targetBatchId);
  if (!studentId || !targetBatchId) { bad(res, "student id and targetBatchId are required"); return; }

  const [target] = await db
    .select()
    .from(B)
    .where(and(eq(B.id, targetBatchId), eq(B.workspaceId, m.workspaceId)))
    .limit(1);
  if (!target) { res.status(404).json({ error: "Target batch not found" }); return; }

  // Tenant check on the STUDENT, not just the batch: the route takes the student id from the
  // URL, so without this a caller could name another workspace's student and the enrollment
  // insert below would copy their name/details into this workspace's roster.
  const [student] = await db
    .select({ id: S.id })
    .from(S)
    .where(and(eq(S.id, studentId), eq(S.workspaceId, m.workspaceId)))
    .limit(1);
  if (!student) { res.status(404).json({ error: "Student not found" }); return; }

  const already = await db
    .select({ id: E.id })
    .from(E)
    .where(and(eq(E.workspaceId, m.workspaceId), eq(E.batchId, targetBatchId), eq(E.studentId, studentId), eq(E.status, "active")))
    .limit(1);
  const [{ n: activeCount }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(E)
    .where(and(eq(E.workspaceId, m.workspaceId), eq(E.batchId, targetBatchId), eq(E.status, "active")));

  const verdict = planStudentMigration({
    alreadyInTarget: already.length > 0,
    targetCapacity: target.capacity,
    targetActive: activeCount,
  });

  // fromBatchId (optional): only leave that batch. Without it the student leaves every active batch.
  const fromBatchId = req.body?.fromBatchId == null ? null : parseId(req.body.fromBatchId);
  if (req.body?.fromBatchId != null && !fromBatchId) { bad(res, "Invalid fromBatchId"); return; }
  const current = await db
    .select({ id: E.id, batchId: E.batchId, batchName: B.name })
    .from(E)
    .innerJoin(B, eq(B.id, E.batchId))
    .where(and(
      eq(E.workspaceId, m.workspaceId), eq(E.studentId, studentId), eq(E.status, "active"),
      fromBatchId ? eq(E.batchId, fromBatchId) : undefined,
    ));
  if (fromBatchId && current.length === 0) { res.status(409).json({ error: "Student is not active in the source batch" }); return; }

  if (req.body?.preview === true || req.query.preview === "true") {
    res.json({ preview: true, target: { id: target.id, name: target.name, active: activeCount, capacity: target.capacity }, current, verdict });
    return;
  }
  if (!verdict.ok) { res.status(409).json({ error: verdict.reason, current, verdict }); return; }

  const done = await db.transaction(async (tx) => {
    const left = await tx
      .update(E)
      .set({ status: "migrated", leftAt: new Date(), updatedAt: new Date() })
      .where(and(
        eq(E.workspaceId, m.workspaceId), eq(E.studentId, studentId), eq(E.status, "active"),
        fromBatchId ? eq(E.batchId, fromBatchId) : undefined,
      ))
      .returning({ id: E.id, batchId: E.batchId });
    const [row] = await tx
      .insert(E)
      .values({
        workspaceId: m.workspaceId, batchId: targetBatchId, studentId,
        joinedAt: todayInDhaka(), status: "active", createdBy: m.userId,
      })
      .returning();
    return { closed: left, enrollment: row };
  });

  res.json({ migrated: true, ...done });
});

// ── subscription tiers ───────────────────────────────────────────────────────

// ── guardians ────────────────────────────────────────────────────────────────

// GET /api/coaching/guardians — one row per guardian phone, with the children it is attached to,
// what is still owed, and the students who have no guardian on file yet.
router.get("/coaching/guardians", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "guardian.view");
  if (!m) return;

  const rows = await db
    .select({ id: G.id, studentId: G.studentId, name: G.name, phone: G.phone, relation: G.relation, whatsappOptIn: G.whatsappOptIn, studentName: S.fullName })
    .from(G)
    .innerJoin(S, eq(S.id, G.studentId))
    .where(eq(G.workspaceId, m.workspaceId))
    .orderBy(asc(S.fullName));
  const studentIds = [...new Set(rows.map((r) => r.studentId))];

  const batches = studentIds.length
    ? await db.select({ studentId: E.studentId, batchId: B.id, batchName: B.name })
        .from(E).innerJoin(B, eq(B.id, E.batchId))
        .where(and(eq(E.workspaceId, m.workspaceId), eq(E.status, "active"), inArray(E.studentId, studentIds)))
    : [];
  const dues = studentIds.length
    ? await db.select({ studentId: I.studentId, n: sql<number>`coalesce(sum(${I.amount}), 0)::int` })
        .from(I)
        .where(and(eq(I.workspaceId, m.workspaceId), inArray(I.studentId, studentIds), sql`${I.status} NOT IN ('paid', 'void')`))
        .groupBy(I.studentId)
    : [];
  const dueBy = new Map(dues.map((d) => [d.studentId, d.n]));

  const byPhone = new Map<string, {
    linkId: number; phone: string; name: string | null; relation: string; whatsappOptIn: boolean; dueBdt: number;
    students: { id: number; fullName: string; dueBdt: number; batches: { id: number; name: string }[] }[];
  }>();
  for (const r of rows) {
    const g = byPhone.get(r.phone) ?? { linkId: r.id, phone: r.phone, name: r.name, relation: r.relation, whatsappOptIn: r.whatsappOptIn, dueBdt: 0, students: [] };
    if (!g.name && r.name) g.name = r.name;
    g.whatsappOptIn = g.whatsappOptIn || r.whatsappOptIn;
    if (!g.students.some((s) => s.id === r.studentId)) {
      const due = dueBy.get(r.studentId) ?? 0;
      g.students.push({
        id: r.studentId, fullName: r.studentName, dueBdt: due,
        batches: batches.filter((b) => b.studentId === r.studentId).map((b) => ({ id: b.batchId, name: b.batchName })),
      });
      g.dueBdt += due;
    }
    byPhone.set(r.phone, g);
  }
  const guardians = [...byPhone.values()].sort((a, b) => (a.name ?? a.phone).localeCompare(b.name ?? b.phone));

  // The list below is the first 50 only, so the count is taken separately: `totals.withoutGuardian` must be the real
  // number of students to fix, not the length of the cut list.
  const noGuardian = and(eq(S.workspaceId, m.workspaceId), sql`NOT EXISTS (SELECT 1 FROM coaching_guardians g WHERE g.student_id = ${S.id})`);
  const [missing, missingCount] = await Promise.all([
    db.select({ id: S.id, fullName: S.fullName }).from(S).where(noGuardian).orderBy(asc(S.fullName)).limit(50),
    db.select({ n: sql<number>`count(*)::int` }).from(S).where(noGuardian),
  ]);

  res.json({
    guardians,
    withoutGuardian: missing,
    totals: {
      guardians: guardians.length,
      withDue: guardians.filter((g) => g.dueBdt > 0).length,
      whatsappOff: guardians.filter((g) => !g.whatsappOptIn).length,
      withoutGuardian: missingCount[0]?.n ?? missing.length,
    },
  });
});

// GET /api/coaching/guardians/:phone — one guardian's page: every child linked to that phone, with
// the fees still open, attendance and test numbers, plus their last few payments.
// Phones are stored as typed, so the match ignores spaces, dashes and brackets.
router.get("/coaching/guardians/:phone", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "guardian.view");
  if (!m) return;
  const phone = normalizeGuardianPhone(req.params.phone);
  if (!phone) { bad(res, "Invalid guardian phone"); return; }

  await sendGuardianPage(res, m, phone);
});

// GET /api/coaching/guardians/link/:id — the same page, addressed by a guardian link id (as returned in `linkId` by the
// list and in `guardian.links[].id`), so a phone number never has to travel in a URL path (F4). The id must belong to the
// caller's workspace; the phone is read from that row on the server.
router.get("/coaching/guardians/link/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "guardian.view");
  if (!m) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) { bad(res, "Invalid guardian id"); return; }
  const [link] = await db.select({ phone: G.phone }).from(G).where(and(eq(G.id, id), eq(G.workspaceId, m.workspaceId))).limit(1);
  const phone = link ? normalizeGuardianPhone(link.phone) : null;
  if (!phone) { res.status(404).json({ error: "Guardian not found" }); return; }
  await sendGuardianPage(res, m, phone);
});

/** One guardian's page for a phone, inside one workspace. Shared by the by-phone and by-link routes. */
async function sendGuardianPage(res: import("express").Response, m: CoachingMembership, phone: string): Promise<void> {
  const rows = await db
    .select({
      id: G.id, studentId: G.studentId, name: G.name, phone: G.phone, relation: G.relation,
      whatsappOptIn: G.whatsappOptIn, studentName: S.fullName, nickname: S.nickname, schoolCollege: S.schoolCollege,
    })
    .from(G)
    .innerJoin(S, eq(S.id, G.studentId))
    .where(and(eq(G.workspaceId, m.workspaceId), sql`regexp_replace(${G.phone}, '[^0-9+]', '', 'g') = ${phone}`))
    .orderBy(asc(sql`lower(${S.fullName})`), asc(S.id));
  if (!rows.length) { res.status(404).json({ error: "Guardian not found" }); return; }

  const ids = [...new Set(rows.map((r) => r.studentId))];
  const [batchRows, dueRows, att, testRows, payments] = await Promise.all([
    db.select({ studentId: E.studentId, batchId: B.id, batchName: B.name })
      .from(E).innerJoin(B, eq(B.id, E.batchId))
      .where(and(eq(E.workspaceId, m.workspaceId), eq(E.status, "active"), inArray(E.studentId, ids))),
    db.select({ studentId: I.studentId, n: sql<number>`coalesce(sum(${I.amount}), 0)::int` })
      .from(I)
      .where(and(eq(I.workspaceId, m.workspaceId), inArray(I.studentId, ids), sql`${I.status} NOT IN ('paid', 'void')`))
      .groupBy(I.studentId),
    db.select({ studentId: A.studentId, status: A.status, n: sql<number>`count(*)::int` })
      .from(A).where(and(eq(A.workspaceId, m.workspaceId), inArray(A.studentId, ids))).groupBy(A.studentId, A.status),
    db.select({ studentId: TR.studentId, marks: TR.marks, maxMarks: T.maxMarks })
      .from(TR).innerJoin(T, eq(T.id, TR.testId))
      .where(and(eq(TR.workspaceId, m.workspaceId), inArray(TR.studentId, ids))),
    db.select({
      id: PAY.id, studentId: I.studentId, amount: PAY.amount, method: PAY.method, status: PAY.status,
      period: I.period, claimedAt: PAY.claimedAt, verifiedAt: PAY.verifiedAt,
    })
      .from(PAY).innerJoin(I, eq(I.id, PAY.invoiceId))
      .where(and(eq(PAY.workspaceId, m.workspaceId), inArray(I.studentId, ids), sql`${PAY.status} <> 'rejected'`))
      .orderBy(desc(PAY.claimedAt))
      .limit(10),
  ]);
  const absenceRate = (sid: number) => {
    const r = att.filter((x) => x.studentId === sid);
    const get = (st: string) => r.filter((x) => x.status === st).reduce((n, x) => n + x.n, 0);
    const absent = get("absent"), total = absent + get("present") + get("late");
    return total ? Math.round((absent / total) * 100) : 0;
  };
  const testPct = (sid: number) => {
    const r = testRows.filter((x) => x.studentId === sid && x.marks != null && x.maxMarks);
    if (!r.length) return null;
    return Math.round(r.reduce((n, x) => n + (Number(x.marks) / Number(x.maxMarks)) * 100, 0) / r.length);
  };

  const students = ids.map((sid) => {
    const first = rows.find((r) => r.studentId === sid)!;
    return {
      studentId: sid,
      fullName: first.studentName,
      nickname: first.nickname,
      schoolCollege: first.schoolCollege,
      relation: first.relation,
      batches: batchRows.filter((b) => b.studentId === sid).map((b) => ({ id: b.batchId, name: b.batchName })),
      dueBdt: dueRows.find((d) => d.studentId === sid)?.n ?? 0,
      absenceRatePct: absenceRate(sid),
      testPct: testPct(sid),
    };
  });

  const first = rows[0];
  res.json({
    guardian: {
      phone: first.phone,
      name: rows.find((r) => r.name)?.name ?? null,
      relation: first.relation,
      whatsappOptIn: rows.some((r) => r.whatsappOptIn),
      links: rows.map((r) => ({ id: r.id, studentId: r.studentId, name: r.name, relation: r.relation })),
    },
    students,
    payments,
    totals: guardianRollup(students),
  });
}

// GET /api/coaching/plans/tiers
router.get("/coaching/plans/tiers", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "console.view");
  if (!m) return;
  const [tiers, overrides] = await Promise.all([
    // Pre-migration the tier table does not exist yet: serve the same catalog
    // the seed would insert so the Plans screen is not a dead end.
    db.select().from(PT).orderBy(asc(PT.sortOrder)).catch(() => [] as (typeof PT.$inferSelect)[]),
    db.select().from(PO).where(eq(PO.workspaceId, m.workspaceId)).catch(() => [] as (typeof PO.$inferSelect)[]),
  ]);
  if (!tiers.length) {
    res.json({
      tiers: OKAS_PLAN_CATALOG.map((t) => ({
        ...t, stated: { priceBdt: t.priceBdt, priceLabel: t.priceLabel, studentLimit: t.studentLimit },
        override: null, overrideAllowed: false, note: "catalog default (tier table empty)", source: "catalog",
      })),
    });
    return;
  }
  const byKey = new Map(overrides.map((o) => [o.planKey, o]));
  // Teachers/assistants may look at the plans; only the owner is told they can adjust them.
  // F10: only the platform administrator may change a workspace's plan price or student limit (not the workspace owner).
  const canAdjust = can(m.role, "plans.manage") && isPlatformAdmin(getRequestUser(req));
  res.json({
    canAdjust,
    tiers: tiers.filter((t) => t.active === "true").map((t) => {
      const o = byKey.get(t.key);
      // Pre-existing type bug: the fallback was the raw tier row, which has
      // `basis` but no `contactOnly` — resolveOkasPlan() derives contactOnly
      // from that basis. Copying the row without deriving it both failed
      // typecheck (TS2339) and would have reported `overrideAllowed: true`
      // for a contact-priced tier if the fallback were ever taken.
      const resolved = resolveOkasPlan(t.key, o ?? null) ?? { ...t, contactOnly: t.basis === "contact" };
      return {
        ...resolved,
        name: t.name, priceLabel: resolved.priceLabel ?? t.priceLabel, basis: t.basis,
        // Literal facts the owner wrote, shown next to whatever is effectively in force.
        stated: { priceBdt: t.priceBdt, priceLabel: t.priceLabel, studentLimit: t.studentLimit },
        override: o ? { priceBdt: o.priceBdt, studentLimit: o.studentLimit, updatedAt: o.updatedAt } : null,
        overrideAllowed: canAdjust && !resolved.contactOnly,
        note: t.note,
      };
    }),
  });
});

// PUT /api/coaching/plans/tiers/:key  { priceBdt, studentLimit }   (null clears the override)
router.put("/coaching/plans/tiers/:key", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "plans.manage", { write: true });
  if (!m) return;
  // F10: the workspace owner holds plans.manage, but a plan price or student limit is a platform-admin decision.
  if (!isPlatformAdmin(getRequestUser(req))) {
    res.status(403).json({ error: "Only a platform administrator can change plan price or limits", code: "PLATFORM_ADMIN_ONLY" });
    return;
  }
  const key = String(req.params.key);
  const [tier] = await db.select().from(PT).where(eq(PT.key, key)).limit(1);
  if (!tier) { res.status(404).json({ error: "Unknown tier" }); return; }
  if (tier.basis === "contact") { res.status(422).json({ error: "Okas Corpo is priced by agreement and cannot be adjusted here", code: "CONTACT_ONLY" }); return; }

  const check = validatePlanOverride({ priceBdt: req.body?.priceBdt ?? null, studentLimit: req.body?.studentLimit ?? null });
  if (!check.ok) { res.status(422).json({ error: "Invalid override", errors: check.errors }); return; }

  if (check.value.priceBdt === null && check.value.studentLimit === null) {
    await db.delete(PO).where(and(eq(PO.workspaceId, m.workspaceId), eq(PO.planKey, key)));
    res.json({ cleared: true, key });
    return;
  }
  const [row] = await db
    .insert(PO)
    .values({ workspaceId: m.workspaceId, planKey: key, priceBdt: check.value.priceBdt, studentLimit: check.value.studentLimit, updatedBy: m.userId, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [PO.workspaceId, PO.planKey],
      set: { priceBdt: check.value.priceBdt, studentLimit: check.value.studentLimit, updatedBy: m.userId, updatedAt: new Date() },
    })
    .returning();
  res.json({ override: row });
});

// ── absence + backup requests ────────────────────────────────────────────────

function statusFilter(req: import("express").Request) {
  const s = typeof req.query.status === "string" ? req.query.status : "";
  return ["pending", "approved", "rejected", "cancelled", "scheduled", "declined", "completed"].includes(s) ? s : null;
}

async function studentInWorkspace(workspaceId: number, studentId: number) {
  const [s] = await db.select({ id: S.id }).from(S).where(and(eq(S.id, studentId), eq(S.workspaceId, workspaceId))).limit(1);
  return s ?? null;
}

/**
 * A batch may only be referenced by a request when it lives in the caller's workspace AND the student is
 * enrolled in it. Without this, an absence/backup request could point at another tenant's batch id (the
 * request row is workspace-scoped but batch_id was taken on trust).
 */
async function batchForStudent(workspaceId: number, studentId: number, batchId: number) {
  const [row] = await db
    .select({ id: B.id })
    .from(B)
    .innerJoin(E, and(eq(E.batchId, B.id), eq(E.studentId, studentId)))
    .where(and(eq(B.id, batchId), eq(B.workspaceId, workspaceId)))
    .limit(1);
  return row ?? null;
}

// GET /api/coaching/absence-requests?status=&studentId=&from=&to=
router.get("/coaching/absence-requests", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "requests.view");
  if (!m) return;
  const status = statusFilter(req);
  const studentId = req.query.studentId ? parseId(req.query.studentId) : null;
  const rows = await db
    .select({
      id: AR.id, studentId: AR.studentId, studentName: S.fullName, batchId: AR.batchId, batchName: B.name,
      fromDate: AR.fromDate, toDate: AR.toDate, reason: AR.reason, status: AR.status,
      decisionNote: AR.decisionNote, decidedAt: AR.decidedAt, createdAt: AR.createdAt,
    })
    .from(AR)
    .innerJoin(S, eq(S.id, AR.studentId))
    .leftJoin(B, eq(B.id, AR.batchId))
    .where(and(
      eq(AR.workspaceId, m.workspaceId),
      status ? eq(AR.status, status) : undefined,
      studentId ? eq(AR.studentId, studentId) : undefined,
    ))
    .orderBy(desc(AR.fromDate), desc(AR.id))
    .limit(200);
  res.json({ requests: rows });
});

// POST /api/coaching/absence-requests
router.post("/coaching/absence-requests", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "requests.create", { write: true });
  if (!m) return;
  const studentId = parseId(req.body?.studentId);
  if (!studentId) { bad(res, "studentId is required"); return; }
  if (!(await studentInWorkspace(m.workspaceId, studentId))) { res.status(404).json({ error: "Student not found" }); return; }
  const body = {
    fromDate: req.body?.fromDate, toDate: req.body?.toDate, reason: String(req.body?.reason ?? "").trim(),
  };
  const check = validateAbsenceRequest(body);
  if (!check.ok) { res.status(422).json({ error: "Invalid request", errors: check.errors }); return; }

  const batchId = parseId(req.body?.batchId);
  // A batchId from the client is only accepted when that batch is in this workspace and the student is
  // actually enrolled in it; otherwise it is rejected (not silently dropped), see batchForStudent.
  if (batchId !== null && !(await batchForStudent(m.workspaceId, studentId, batchId))) {
    res.status(422).json({ error: "batchId does not belong to this workspace or the student is not enrolled in it" });
    return;
  }
  const [row] = await db
    .insert(AR)
    .values({
      workspaceId: m.workspaceId, studentId, batchId: batchId ?? null,
      fromDate: body.fromDate, toDate: body.toDate, reason: body.reason,
      status: "pending", createdBy: m.userId,
    })
    .returning();
  res.status(201).json({ request: row });
});

// PATCH /api/coaching/absence-requests/:id  { action: approve|reject|cancel, note }
router.patch("/coaching/absence-requests/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "requests.decide", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { bad(res, "Invalid request id"); return; }
  const [row] = await db.select().from(AR).where(and(eq(AR.id, id), eq(AR.workspaceId, m.workspaceId))).limit(1);
  if (!row) { res.status(404).json({ error: "Request not found" }); return; }

  const action = String(req.body?.action ?? "");
  const next = action === "approve" ? "approved" : action === "reject" ? "rejected" : action === "cancel" ? "cancelled" : null;
  if (!next) { bad(res, "action must be approve, reject or cancel"); return; }
  if (!canTransitionAbsenceRequest(row.status, next)) {
    res.status(409).json({ error: `Cannot go from ${row.status} to ${next}`, status: row.status });
    return;
  }
  const [updated] = await db
    .update(AR)
    .set({ status: next, decidedBy: m.userId, decidedAt: new Date(), decisionNote: typeof req.body?.note === "string" ? req.body.note : row.decisionNote, updatedAt: new Date() })
    .where(and(eq(AR.id, id), eq(AR.workspaceId, m.workspaceId)))
    .returning();
  res.json({ request: updated });
});

// GET /api/coaching/backup-requests
router.get("/coaching/backup-requests", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "requests.view");
  if (!m) return;
  const status = statusFilter(req);
  const rows = await db
    .select({
      id: BR.id, studentId: BR.studentId, studentName: S.fullName, batchId: BR.batchId, batchName: B.name,
      missedDate: BR.missedDate, preferredDate: BR.preferredDate, preferredTime: BR.preferredTime,
      reason: BR.reason, status: BR.status, decisionNote: BR.decisionNote, createdAt: BR.createdAt,
    })
    .from(BR)
    .innerJoin(S, eq(S.id, BR.studentId))
    .leftJoin(B, eq(B.id, BR.batchId))
    .where(and(eq(BR.workspaceId, m.workspaceId), status ? eq(BR.status, status) : undefined))
    .orderBy(desc(BR.preferredDate), desc(BR.id))
    .limit(200);
  res.json({ requests: rows });
});

// POST /api/coaching/backup-requests
router.post("/coaching/backup-requests", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "requests.create", { write: true });
  if (!m) return;
  const studentId = parseId(req.body?.studentId);
  if (!studentId) { bad(res, "studentId is required"); return; }
  if (!(await studentInWorkspace(m.workspaceId, studentId))) { res.status(404).json({ error: "Student not found" }); return; }
  const body = {
    missedDate: req.body?.missedDate, preferredDate: req.body?.preferredDate,
    preferredTime: req.body?.preferredTime, reason: typeof req.body?.reason === "string" ? req.body.reason.trim() : "",
  };
  const check = validateBackupRequest(body);
  if (!check.ok) { res.status(422).json({ error: "Invalid request", errors: check.errors }); return; }

  const batchId = parseId(req.body?.batchId);
  // Same guard as absence: a batchId is only honoured when the batch is in this workspace and the
  // student is enrolled in it (a foreign batch id must not leak into the request row).
  if (batchId !== null && !(await batchForStudent(m.workspaceId, studentId, batchId))) {
    res.status(422).json({ error: "batchId does not belong to this workspace or the student is not enrolled in it" });
    return;
  }
  const [row] = await db
    .insert(BR)
    .values({
      workspaceId: m.workspaceId, studentId, batchId: batchId ?? null,
      missedDate: body.missedDate, preferredDate: body.preferredDate, preferredTime: body.preferredTime,
      reason: body.reason || null, status: "pending", createdBy: m.userId,
    })
    .returning();
  res.status(201).json({ request: row });
});

// PATCH /api/coaching/backup-requests/:id  { action: schedule|decline|cancel|complete, note, sessionId }
router.patch("/coaching/backup-requests/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "requests.decide", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { bad(res, "Invalid request id"); return; }
  const [row] = await db.select().from(BR).where(and(eq(BR.id, id), eq(BR.workspaceId, m.workspaceId))).limit(1);
  if (!row) { res.status(404).json({ error: "Request not found" }); return; }

  const action = String(req.body?.action ?? "");
  const next = action === "schedule" ? "scheduled" : action === "decline" ? "declined"
    : action === "cancel" ? "cancelled" : action === "complete" ? "completed" : null;
  if (!next) { bad(res, "action must be schedule, decline, cancel or complete"); return; }
  if (!canTransitionBackupRequest(row.status, next)) {
    res.status(409).json({ error: `Cannot go from ${row.status} to ${next}`, status: row.status });
    return;
  }
  const sessionId = parseId(req.body?.sessionId);
  if (sessionId) {
    const [s] = await db
      .select({
        id: CS.id, workspaceId: CS.workspaceId, batchId: CS.batchId, sessionDate: CS.sessionDate,
        status: CS.status, slotTime: B.startTime,
      })
      .from(CS)
      .leftJoin(B, eq(B.id, CS.batchId))
      .where(and(eq(CS.id, sessionId), eq(CS.workspaceId, m.workspaceId)))
      .limit(1);
    if (!s) { res.status(404).json({ error: "Session not found" }); return; }
    // Attaching the wrong class would quietly move the student into another batch's room: check the
    // session is this workspace's, this request's batch, future-dated, live, and on the asked-for
    // date/slot before the status moves to scheduled.
    const problems = backupScheduleProblems({
      request: {
        workspaceId: row.workspaceId, batchId: row.batchId,
        preferredDate: row.preferredDate ? String(row.preferredDate).slice(0, 10) : null,
        preferredTime: row.preferredTime ?? null,
      },
      session: {
        workspaceId: s.workspaceId, batchId: s.batchId,
        sessionDate: s.sessionDate ? String(s.sessionDate).slice(0, 10) : null,
        status: s.status, slotTime: s.slotTime ?? null,
      },
      todayIso: todayInDhaka(),
    });
    if (problems.length) { res.status(422).json({ error: "Invalid session for this backup", problems }); return; }
  }
  const [updated] = await db
    .update(BR)
    .set({
      status: next, decidedBy: m.userId, decidedAt: new Date(),
      decisionNote: typeof req.body?.note === "string" ? req.body.note : row.decisionNote,
      scheduledSessionId: sessionId ?? row.scheduledSessionId,
      updatedAt: new Date(),
    })
    .where(and(eq(BR.id, id), eq(BR.workspaceId, m.workspaceId)))
    .returning();
  res.json({ request: updated });
});

// ── teacher admin portal ─────────────────────────────────────────────────────

const COST_CATEGORIES = ["rent", "staff", "software", "marketing", "utilities", "materials", "other"] as const;

async function costSummary(workspaceId: number, from: string, to: string) {
  const r = await db.execute(sql`SELECT category, COALESCE(SUM(amount),0)::int AS amount, COUNT(*)::int AS n
    FROM coaching_costs WHERE workspace_id = ${workspaceId} AND incurred_on BETWEEN ${from}::date AND ${to}::date GROUP BY category ORDER BY 2 DESC`);
  const paid = await db.execute(sql`SELECT COALESCE(SUM(amount),0)::int AS amount FROM coaching_invoices
    WHERE workspace_id = ${workspaceId} AND status = 'paid' AND paid_at::date BETWEEN ${from}::date AND ${to}::date`).catch(() => ({ rows: [{ amount: 0 }] } as any));
  const byCategory = r.rows as { category: string; amount: number; n: number }[];
  const totalBdt = byCategory.reduce((n, c) => n + c.amount, 0);
  const collectedInWindow = Number((paid.rows as any[])[0]?.amount ?? 0);
  return { totalBdt, byCategory, collectedInWindowBdt: collectedInWindow, netBdt: collectedInWindow - totalBdt, categories: COST_CATEGORIES };
}

// GET /api/coaching/admin/costs?from=&to=
router.get("/coaching/admin/costs", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view");
  if (!m) return;
  const to = typeof req.query.to === "string" && isIsoDate(req.query.to) ? req.query.to : todayInDhaka();
  const from = typeof req.query.from === "string" && isIsoDate(req.query.from)
    ? req.query.from : new Date(new Date(`${to}T00:00:00Z`).getTime() - 29 * 864e5).toISOString().slice(0, 10);
  const rows = await db.execute(sql`SELECT id, to_char(incurred_on,'YYYY-MM-DD') AS "incurredOn", category, amount, note
    FROM coaching_costs WHERE workspace_id = ${m.workspaceId} AND incurred_on BETWEEN ${from}::date AND ${to}::date ORDER BY incurred_on DESC, id DESC LIMIT 300`);
  res.json({ costs: rows.rows, window: { from, to } });
});

// POST /api/coaching/admin/costs  { incurredOn, category, amount, note }
router.post("/coaching/admin/costs", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view", { write: true });
  if (!m) return;
  const incurredOn = String(req.body?.incurredOn ?? todayInDhaka());
  const amount = Number(req.body?.amount);
  const category = String(req.body?.category ?? "other");
  const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 300) : null;
  if (!isIsoDate(incurredOn)) { res.status(422).json({ error: "Date must be YYYY-MM-DD" }); return; }
  if (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000) { res.status(422).json({ error: "Amount must be a whole number of taka" }); return; }
  if (!(COST_CATEGORIES as readonly string[]).includes(category)) { res.status(422).json({ error: "Unknown category" }); return; }
  const r = await db.execute(sql`INSERT INTO coaching_costs (workspace_id, incurred_on, category, amount, note, created_by)
    VALUES (${m.workspaceId}, ${incurredOn}::date, ${category}, ${amount}, ${note}, ${m.userId}) RETURNING id`);
  res.status(201).json({ id: (r.rows as any[])[0]?.id });
});

// DELETE /api/coaching/admin/costs/:id
router.delete("/coaching/admin/costs/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { bad(res, "Invalid cost id"); return; }
  const r = await db.execute(sql`DELETE FROM coaching_costs WHERE id = ${id} AND workspace_id = ${m.workspaceId} RETURNING id`);
  if (!(r.rows as any[]).length) { res.status(404).json({ error: "Cost not found" }); return; }
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Teachers: their own record (profile, pay, status) and the batches they take.
// ---------------------------------------------------------------------------
const TEACHER_STATUS = ["active", "inactive"] as const;
const ORDER_STATUS = ["pending", "paid", "cancelled"] as const;

function teacherInput(body: any): { ok: true; v: { fullName: string; phone: string | null; email: string | null; subjects: string | null; monthlyPay: number; joinedOn: string | null; status: string; note: string | null } } | { ok: false; error: string } {
  const str = (x: unknown, n: number) => (typeof x === "string" && x.trim() ? x.trim().slice(0, n) : null);
  const fullName = str(body?.fullName, 120);
  if (!fullName) return { ok: false, error: "Name is required" };
  const email = str(body?.email, 160);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Email looks wrong" };
  const monthlyPay = body?.monthlyPay === undefined || body?.monthlyPay === "" ? 0 : Number(body.monthlyPay);
  if (!Number.isInteger(monthlyPay) || monthlyPay < 0 || monthlyPay > 10_000_000) return { ok: false, error: "Pay must be a whole number of taka" };
  const joinedOn = str(body?.joinedOn, 10);
  if (joinedOn && !isIsoDate(joinedOn)) return { ok: false, error: "Joined date must be YYYY-MM-DD" };
  const status = String(body?.status ?? "active");
  if (!(TEACHER_STATUS as readonly string[]).includes(status)) return { ok: false, error: "Unknown status" };
  return { ok: true, v: { fullName, phone: str(body?.phone, 40), email, subjects: str(body?.subjects, 200), monthlyPay, joinedOn, status, note: str(body?.note, 500) } };
}

// GET /api/coaching/teachers
router.get("/coaching/teachers", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view");
  if (!m) return;
  const rows = await db.execute(sql`SELECT t.id, t.full_name AS "fullName", t.phone, t.email, t.subjects, t.monthly_pay AS "monthlyPay",
      to_char(t.joined_on,'YYYY-MM-DD') AS "joinedOn", t.status, t.note,
      COALESCE((SELECT json_agg(json_build_object('id', b.id, 'name', b.name) ORDER BY b.name)
        FROM coaching_batches b WHERE b.teacher_id = t.id AND b.workspace_id = t.workspace_id), '[]'::json) AS batches
    FROM coaching_teachers t WHERE t.workspace_id = ${m.workspaceId} ORDER BY t.status, t.full_name`);
  const list = rows.rows as any[];
  res.json({ teachers: list, payroll: list.filter((t) => t.status === "active").reduce((a, t) => a + Number(t.monthlyPay), 0) });
});

// POST /api/coaching/teachers
router.post("/coaching/teachers", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view", { write: true });
  if (!m) return;
  const p = teacherInput(req.body);
  if (!p.ok) { res.status(422).json({ error: p.error }); return; }
  const v = p.v;
  const r = await db.execute(sql`INSERT INTO coaching_teachers (workspace_id, full_name, phone, email, subjects, monthly_pay, joined_on, status, note)
    VALUES (${m.workspaceId}, ${v.fullName}, ${v.phone}, ${v.email}, ${v.subjects}, ${v.monthlyPay}, ${v.joinedOn}::date, ${v.status}, ${v.note}) RETURNING id`);
  res.status(201).json({ id: (r.rows as any[])[0]?.id });
});

// PUT /api/coaching/teachers/:id
router.put("/coaching/teachers/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { bad(res, "Invalid teacher id"); return; }
  const p = teacherInput(req.body);
  if (!p.ok) { res.status(422).json({ error: p.error }); return; }
  const v = p.v;
  const r = await db.execute(sql`UPDATE coaching_teachers SET full_name = ${v.fullName}, phone = ${v.phone}, email = ${v.email}, subjects = ${v.subjects},
      monthly_pay = ${v.monthlyPay}, joined_on = ${v.joinedOn}::date, status = ${v.status}, note = ${v.note}
    WHERE id = ${id} AND workspace_id = ${m.workspaceId} RETURNING id`);
  if (!(r.rows as any[]).length) { res.status(404).json({ error: "Teacher not found" }); return; }
  res.json({ ok: true });
});

// DELETE /api/coaching/teachers/:id  (batches keep running, they just lose the teacher link)
router.delete("/coaching/teachers/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { bad(res, "Invalid teacher id"); return; }
  const r = await db.execute(sql`DELETE FROM coaching_teachers WHERE id = ${id} AND workspace_id = ${m.workspaceId} RETURNING id`);
  if (!(r.rows as any[]).length) { res.status(404).json({ error: "Teacher not found" }); return; }
  res.json({ ok: true });
});

// PUT /api/coaching/teachers/:id/batches  { batchIds: number[] }  (replaces this teacher's batch set)
router.put("/coaching/teachers/:id/batches", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  const ids = Array.isArray(req.body?.batchIds) ? (req.body.batchIds as unknown[]).map(Number) : null;
  if (!id || !ids || ids.some((n) => !Number.isInteger(n) || n <= 0) || ids.length > 100) { bad(res, "batchIds must be a list of batch ids"); return; }
  const t = await db.execute(sql`SELECT id FROM coaching_teachers WHERE id = ${id} AND workspace_id = ${m.workspaceId}`);
  if (!(t.rows as any[]).length) { res.status(404).json({ error: "Teacher not found" }); return; }
  await db.execute(sql`UPDATE coaching_batches SET teacher_id = NULL WHERE teacher_id = ${id} AND workspace_id = ${m.workspaceId}`);
  if (ids.length) {
    await db.execute(sql`UPDATE coaching_batches SET teacher_id = ${id} WHERE workspace_id = ${m.workspaceId} AND id IN (${sql.join(ids.map((n) => sql`${n}`), sql`, `)})`);
  }
  res.json({ ok: true });
});

// GET /api/coaching/teachers/:id/students — the teacher page: the batches this teacher takes and
// every active student across them. A student enrolled in two of their batches is listed once,
// carrying both batches, and the numbers match what the batch roster and the student cards show.
router.get("/coaching/teachers/:id/students", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view");
  if (!m) return;
  const teacherId = parseId(req.params.id);
  if (!teacherId) { bad(res, "Invalid teacher id"); return; }

  const tRows = await db.execute(sql`SELECT t.id, t.full_name AS "fullName", t.phone, t.email, t.subjects,
      t.monthly_pay AS "monthlyPay", to_char(t.joined_on,'YYYY-MM-DD') AS "joinedOn", t.status, t.note
    FROM coaching_teachers t WHERE t.id = ${teacherId} AND t.workspace_id = ${m.workspaceId}`);
  const teacher = (tRows.rows as any[])[0];
  if (!teacher) { res.status(404).json({ error: "Teacher not found" }); return; }

  // teacher_id is not in the drizzle batch model (it arrives with schema-migrations), so filter in SQL.
  const batches = await db
    .select({ id: B.id, name: B.name, subject: B.subject, classLevel: B.classLevel, capacity: B.capacity, status: B.status })
    .from(B)
    .where(and(
      eq(B.workspaceId, m.workspaceId),
      sql`${B.id} IN (SELECT id FROM coaching_batches WHERE teacher_id = ${teacherId} AND workspace_id = ${m.workspaceId})`,
    ))
    .orderBy(asc(sql`lower(${B.name})`), asc(B.id));
  const batchIds = batches.map((b) => b.id);
  const batchName = new Map(batches.map((b) => [b.id, b.name]));

  const enrollmentRows = batchIds.length
    ? await db
        .select({ batchId: E.batchId, studentId: S.id, fullName: S.fullName, nickname: S.nickname, schoolCollege: S.schoolCollege })
        .from(E)
        .innerJoin(S, eq(S.id, E.studentId))
        .where(and(eq(E.workspaceId, m.workspaceId), inArray(E.batchId, batchIds), eq(E.status, "active")))
        .orderBy(asc(sql`lower(${S.fullName})`), asc(S.id))
    : [];
  const ids = [...new Set(enrollmentRows.map((r) => r.studentId))];

  const [att, dueRows, testRows, guardianRows] = await Promise.all([
    ids.length
      ? db.select({ studentId: A.studentId, status: A.status, n: sql<number>`count(*)::int` })
          .from(A).where(and(eq(A.workspaceId, m.workspaceId), inArray(A.studentId, ids))).groupBy(A.studentId, A.status)
      : ([] as { studentId: number; status: string; n: number }[]),
    ids.length
      ? db.select({ studentId: I.studentId, n: sql<number>`coalesce(sum(${I.amount}), 0)::int` })
          .from(I)
          .where(and(eq(I.workspaceId, m.workspaceId), inArray(I.batchId, batchIds), inArray(I.studentId, ids), sql`${I.status} NOT IN ('paid', 'void')`))
          .groupBy(I.studentId)
      : ([] as { studentId: number; n: number }[]),
    ids.length
      ? db.select({ studentId: TR.studentId, marks: TR.marks, maxMarks: T.maxMarks })
          .from(TR).innerJoin(T, eq(T.id, TR.testId))
          .where(and(eq(TR.workspaceId, m.workspaceId), inArray(T.batchId, batchIds), inArray(TR.studentId, ids)))
      : ([] as { studentId: number; marks: number | null; maxMarks: number | null }[]),
    ids.length
      ? db.select({ id: G.id, studentId: G.studentId, name: G.name, phone: G.phone, relation: G.relation, whatsappOptIn: G.whatsappOptIn })
          .from(G).where(and(eq(G.workspaceId, m.workspaceId), inArray(G.studentId, ids)))
      : ([] as { id: number; studentId: number; name: string | null; phone: string; relation: string; whatsappOptIn: boolean }[]),
  ]);
  const absenceRate = (sid: number) => {
    const rows = att.filter((x) => x.studentId === sid);
    const get = (st: string) => rows.filter((x) => x.status === st).reduce((n, x) => n + x.n, 0);
    const absent = get("absent"), total = absent + get("present") + get("late");
    return total ? Math.round((absent / total) * 100) : 0;
  };
  const testPct = (sid: number) => {
    const rows = testRows.filter((x) => x.studentId === sid && x.marks != null && x.maxMarks);
    if (!rows.length) return null;
    return Math.round(rows.reduce((n, x) => n + (Number(x.marks) / Number(x.maxMarks)) * 100, 0) / rows.length);
  };

  const byStudent = new Map<number, {
    studentId: number; fullName: string; nickname: string | null; schoolCollege: string | null;
    batches: { id: number; name: string }[]; absenceRatePct: number; dueBdt: number; testPct: number | null;
    guardians: { id: number; name: string | null; phone: string; relation: string; whatsappOptIn: boolean }[];
  }>();
  for (const r of enrollmentRows) {
    const cur = byStudent.get(r.studentId) ?? {
      studentId: r.studentId, fullName: r.fullName, nickname: r.nickname, schoolCollege: r.schoolCollege,
      batches: [], absenceRatePct: 0, dueBdt: 0, testPct: null,
      guardians: guardianRows.filter((g) => g.studentId === r.studentId),
    };
    if (!cur.batches.some((b) => b.id === r.batchId)) cur.batches.push({ id: r.batchId, name: batchName.get(r.batchId) ?? "Batch" });
    byStudent.set(r.studentId, cur);
  }
  const students = [...byStudent.values()].map((s) => ({
    ...s,
    absenceRatePct: absenceRate(s.studentId),
    dueBdt: dueRows.find((d) => d.studentId === s.studentId)?.n ?? 0,
    testPct: testPct(s.studentId),
  }));

  const perBatch = new Map<number, number>();
  for (const r of enrollmentRows) perBatch.set(r.batchId, (perBatch.get(r.batchId) ?? 0) + 1);

  res.json({
    teacher: { ...teacher, batches: batches.map((b) => ({ id: b.id, name: b.name })) },
    batches: batches.map((b) => ({ ...b, studentCount: perBatch.get(b.id) ?? 0 })),
    students,
    totals: teacherRollup(students, batches),
  });
});

// GET /api/coaching/admin/orders
router.get("/coaching/admin/orders", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view");
  if (!m) return;
  const rows = await db.execute(sql`SELECT o.id, o.plan_key AS "planKey", o.amount, o.status, to_char(o.ordered_on,'YYYY-MM-DD') AS "orderedOn",
      to_char(o.paid_on,'YYYY-MM-DD') AS "paidOn", o.note, o.teacher_id AS "teacherId", t.full_name AS "teacherName"
    FROM coaching_subscription_orders o LEFT JOIN coaching_teachers t ON t.id = o.teacher_id
    WHERE o.workspace_id = ${m.workspaceId} ORDER BY o.ordered_on DESC, o.id DESC LIMIT 200`);
  res.json({ orders: rows.rows });
});

// POST /api/coaching/admin/orders  { planKey, amount, teacherId?, note? }
router.post("/coaching/admin/orders", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "subscription.manage", { write: true });
  if (!m) return;
  const planKey = normalizePlanKey(typeof req.body?.planKey === "string" ? req.body.planKey.trim().slice(0, 40) : "") ?? "";
  const amount = Number(req.body?.amount);
  const teacherId = req.body?.teacherId ? Number(req.body.teacherId) : null;
  const note = typeof req.body?.note === "string" && req.body.note.trim() ? req.body.note.trim().slice(0, 300) : null;
  if (!planKey) { res.status(422).json({ error: "Choose one of the Okas plans", code: "BAD_PLAN" }); return; }
  if (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000) { res.status(422).json({ error: "Amount must be a whole number of taka" }); return; }
  if (teacherId !== null) {
    const t = await db.execute(sql`SELECT id FROM coaching_teachers WHERE id = ${teacherId} AND workspace_id = ${m.workspaceId}`);
    if (!(t.rows as any[]).length) { res.status(422).json({ error: "Teacher not found" }); return; }
  }
  // The pending-order unique index makes a double click (or a retry) a no-op instead of a second order.
  const r = await db.execute(sql`INSERT INTO coaching_subscription_orders (workspace_id, teacher_id, plan_key, amount, note)
    VALUES (${m.workspaceId}, ${teacherId}, ${planKey}, ${amount}, ${note})
    ON CONFLICT (workspace_id, COALESCE(teacher_id, 0), plan_key) WHERE status = 'pending' DO NOTHING
    RETURNING id`);
  const created = (r.rows as any[])[0]?.id;
  if (created) { res.status(201).json({ id: created, duplicate: false }); return; }
  const existing = await db.execute(sql`SELECT id FROM coaching_subscription_orders
    WHERE workspace_id = ${m.workspaceId} AND COALESCE(teacher_id, 0) = ${teacherId ?? 0} AND plan_key = ${planKey} AND status = 'pending'
    ORDER BY id DESC LIMIT 1`);
  res.status(200).json({ id: (existing.rows as any[])[0]?.id ?? null, duplicate: true });
});

// PATCH /api/coaching/admin/orders/:id  { status }
router.patch("/coaching/admin/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "billing.pay", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  const status = String(req.body?.status ?? "");
  if (!id) { bad(res, "Invalid order id"); return; }
  if (!(ORDER_STATUS as readonly string[]).includes(status)) { res.status(422).json({ error: "Unknown status" }); return; }
  const r = await db.execute(sql`UPDATE coaching_subscription_orders
    SET status = ${status}, paid_on = CASE WHEN ${status} = 'paid' THEN CURRENT_DATE ELSE NULL END
    WHERE id = ${id} AND workspace_id = ${m.workspaceId} RETURNING id`);
  if (!(r.rows as any[]).length) { res.status(404).json({ error: "Order not found" }); return; }
  res.json({ ok: true });
});

// GET /api/coaching/admin/overview?from=&to=
// Everything the owner needs on one screen: roster size, revenue in the window,
// outstanding dues, request backlog, support queue, plan capacity, cost inputs.
router.get("/coaching/admin/overview", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view");
  if (!m) return;
  const today = todayInDhaka();
  const fromRaw = typeof req.query.from === "string" ? req.query.from : null;
  const toRaw = typeof req.query.to === "string" ? req.query.to : today;
  if ((fromRaw && !isIsoDate(fromRaw)) || !isIsoDate(toRaw)) { bad(res, "from/to must be YYYY-MM-DD"); return; }
  const to = toRaw;
  const from = fromRaw ?? new Date(new Date(`${toRaw}T00:00:00Z`).getTime() - 29 * 864e5).toISOString().slice(0, 10);

  const [counts, invoiceAgg, attendanceAgg, requestCounts, backupCounts, supportCounts, tiers, overrides, members] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(S).where(eq(S.workspaceId, m.workspaceId)),
    db
      .select({
        status: I.status, n: sql<number>`count(*)::int`,
        amount: sql<number>`coalesce(sum(${I.amount}), 0)::int`,
        paid: sql<number>`coalesce(sum(CASE WHEN ${I.status} = 'paid' THEN ${I.amount} ELSE 0 END), 0)::int`,
      })
      .from(I)
      .where(eq(I.workspaceId, m.workspaceId))
      .groupBy(I.status),
    db
      .select({ status: A.status, n: sql<number>`count(*)::int` })
      .from(A)
      .where(eq(A.workspaceId, m.workspaceId))
      .groupBy(A.status),
    db.select({ status: AR.status, n: sql<number>`count(*)::int` }).from(AR).where(eq(AR.workspaceId, m.workspaceId)).groupBy(AR.status),
    db.select({ status: BR.status, n: sql<number>`count(*)::int` }).from(BR).where(eq(BR.workspaceId, m.workspaceId)).groupBy(BR.status),
    db.select({ status: ST.status, n: sql<number>`count(*)::int` }).from(ST).where(eq(ST.workspaceId, m.workspaceId)).groupBy(ST.status),
    db.select().from(PT).orderBy(asc(PT.sortOrder)),
    db.select().from(PO).where(eq(PO.workspaceId, m.workspaceId)),
    db.select({ n: sql<number>`count(*)::int` }).from(E).where(and(eq(E.workspaceId, m.workspaceId), eq(E.status, "active"))),
  ]);

  const overrideBy = new Map(overrides.map((o) => [o.planKey, o]));
  const tier = tiers.find((t) => t.key === m.planKey) ?? null;
  const effectiveTier = tier
    ? resolveOkasPlan(tier.key, overrideBy.get(tier.key) ?? null)
    : null;

  res.json({
    window: { from, to, today },
    students: counts[0]?.n ?? 0,
    activeEnrollments: members[0]?.n ?? 0,
    payments: {
      byStatus: invoiceAgg,
      outstandingBdt: invoiceAgg
        .filter((r) => r.status !== "paid" && r.status !== "void")
        .reduce((n, r) => n + r.amount, 0),
      collectedBdt: invoiceAgg.reduce((n, r) => n + r.paid, 0),
      invoicedBdt: invoiceAgg.reduce((n, r) => n + r.amount, 0),
    },
    attendance: attendanceAgg,
    requests: { absence: requestCounts, backup: backupCounts },
    support: supportCounts,
    plan: effectiveTier,
    costs: await costSummary(m.workspaceId, from, to),
    owner: await db.execute(sql`SELECT w.name AS workspace, u.username, u.email FROM coaching_workspaces w LEFT JOIN users u ON u.id = w.owner_user_id WHERE w.id = ${m.workspaceId}`)
      .then((r) => (r.rows as any[])[0] ?? null).catch(() => null),
    revenueNote: "Collected = paid invoices (all time). Cost = what you log under Costs for the selected window. Net = collected in the window minus cost in the window.",
  });
});

// GET /api/coaching/admin/support?status=
router.get("/coaching/admin/support", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view");
  if (!m) return;
  const status = typeof req.query.status === "string" && ["open", "pending", "closed"].includes(req.query.status) ? req.query.status : null;
  const rows = await db
    .select()
    .from(ST)
    .where(and(eq(ST.workspaceId, m.workspaceId), status ? eq(ST.status, status) : undefined))
    .orderBy(desc(ST.createdAt))
    .limit(200);
  res.json({ tickets: rows });
});

// POST /api/coaching/admin/support
router.post("/coaching/admin/support", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view", { write: true });
  if (!m) return;
  const subject = String(req.body?.subject ?? "").trim();
  const body = String(req.body?.body ?? "").trim();
  if (subject.length < 3 || body.length < 3) { res.status(422).json({ error: "subject and body are required" }); return; }
  const category = ["general", "billing", "technical", "account"].includes(req.body?.category) ? req.body.category : "general";
  const priority = ["low", "normal", "high"].includes(req.body?.priority) ? req.body.priority : "normal";
  const [row] = await db
    .insert(ST)
    .values({ workspaceId: m.workspaceId, subject, body, category, priority, status: "open", createdBy: m.userId })
    .returning();
  res.status(201).json({ ticket: row });
});

// PATCH /api/coaching/admin/support/:id  { action: close|reopen|resolve, resolution }
router.patch("/coaching/admin/support/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.support", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { bad(res, "Invalid ticket id"); return; }
  const action = String(req.body?.action ?? "");
  if (!["close", "reopen", "resolve"].includes(action)) { bad(res, "action must be close, reopen or resolve"); return; }
  const next = action === "reopen" ? "open" : action === "resolve" ? "pending" : "closed";
  const [row] = await db
    .update(ST)
    .set({
      status: next,
      resolution: typeof req.body?.resolution === "string" ? req.body.resolution : undefined,
      closedBy: next === "closed" ? m.userId : null,
      closedAt: next === "closed" ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(and(eq(ST.id, id), eq(ST.workspaceId, m.workspaceId)))
    .returning();
  if (!row) { res.status(404).json({ error: "Ticket not found" }); return; }
  res.json({ ticket: row });
});

export default router;
