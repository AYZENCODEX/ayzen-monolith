import { Router } from "express";
import { and, asc, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import {
  db, coachingBatchesTable, coachingEnrollmentsTable, coachingGuardiansTable, coachingStudentsTable,
  coachingSubscriptionsTable,
} from "@workspace/db";
import { can, canEnrollOnPlan, effectiveFee, isLapsed, parseFeeOverride, resolveOkasPlan, validateStudentInput } from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { enrollInBatch, HttpError } from "../lib/coaching-enroll";
import { writeAudit, clientIp } from "../lib/coaching-audit";

const router = Router();
const S = coachingStudentsTable;
const G = coachingGuardiansTable;
const E = coachingEnrollmentsTable;
const B = coachingBatchesTable;

function parseId(raw: unknown): number | null {
  const s = String(raw);
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

function studentDto(s: typeof S.$inferSelect) {
  return {
    id: s.id, fullName: s.fullName, nickname: s.nickname, schoolCollege: s.schoolCollege, curriculum: s.curriculum,
    fatherName: s.fatherName, motherName: s.motherName, address: s.address, residentialAddress: s.residentialAddress,
    createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString(),
  };
}

function guardianDto(g: typeof G.$inferSelect) {
  return {
    id: g.id, name: g.name, phone: g.phone, relation: g.relation,
    whatsappOptIn: g.whatsappOptIn, optedInAt: g.optedInAt ? g.optedInAt.toISOString() : null,
  };
}

function sendHttpError(res: import("express").Response, e: unknown): boolean {
  if (e instanceof HttpError) { res.status(e.status).json(e.body); return true; }
  const err = e as { code?: string; cause?: { code?: string } } | null;
  if (err?.code === "23505" || err?.cause?.code === "23505") {
    res.status(409).json({ error: "Student is already in this batch", code: "ALREADY_ENROLLED" });
    return true;
  }
  return false;
}

// Every query is scoped by the caller's workspaceId; ids from the client are never trusted on their own.

// GET /api/coaching/students?search=&batchId=&enrolled=active|any&limit=&offset=
router.get("/coaching/students", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "students.view");
  if (!m) return;
  const ws = m.workspaceId;

  const search = String(req.query.search ?? "").trim().slice(0, 80);
  const batchId = req.query.batchId ? parseId(req.query.batchId) : null;
  if (req.query.batchId && !batchId) { res.status(400).json({ error: "Invalid batch id" }); return; }
  const enrolled = req.query.enrolled === "any" ? "any" : "active";
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? "50"), 10) || 50));
  const offset = Math.max(0, parseInt(String(req.query.offset ?? "0"), 10) || 0);

  const conds = [eq(S.workspaceId, ws)];
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    conds.push(or(
      ilike(S.fullName, pattern),
      ilike(S.nickname, pattern),
      inArray(S.id, db.select({ id: G.studentId }).from(G).where(and(eq(G.workspaceId, ws), ilike(G.phone, pattern)))),
    )!);
  }
  if (batchId) {
    conds.push(inArray(S.id, db.select({ id: E.studentId }).from(E)
      .where(and(eq(E.workspaceId, ws), eq(E.batchId, batchId), eq(E.status, "active")))));
  } else if (enrolled === "active") {
    conds.push(inArray(S.id, db.select({ id: E.studentId }).from(E).where(and(eq(E.workspaceId, ws), eq(E.status, "active")))));
  }

  const [{ n: total }] = await db.select({ n: count() }).from(S).where(and(...conds));
  const rows = await db.select().from(S).where(and(...conds))
    .orderBy(asc(sql`lower(${S.fullName})`), asc(S.id)).limit(limit).offset(offset);
  const ids = rows.map((r) => r.id);

  const guardians = ids.length ? await db.select().from(G).where(and(eq(G.workspaceId, ws), inArray(G.studentId, ids))).orderBy(asc(G.id)) : [];
  const enrollments = ids.length
    ? await db.select({ id: E.id, studentId: E.studentId, batchId: E.batchId, batchName: B.name })
        .from(E).innerJoin(B, eq(B.id, E.batchId))
        .where(and(eq(E.workspaceId, ws), eq(E.status, "active"), inArray(E.studentId, ids)))
        .orderBy(asc(B.name))
    : [];

  // What each listed student still owes (not paid, not void) and how much of it is past due.
  const dues = new Map<number, { due: number; overdue: number }>();
  if (ids.length) {
    const r: any = await db.execute(sql`SELECT student_id AS id, COALESCE(sum(amount), 0)::int AS due,
        COALESCE(sum(amount) FILTER (WHERE due_at < current_date), 0)::int AS overdue
      FROM coaching_invoices WHERE workspace_id = ${ws} AND status IN ('pending','rejected','claimed')
        AND student_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) GROUP BY student_id`);
    for (const x of r?.rows ?? []) dues.set(Number(x.id), { due: Number(x.due), overdue: Number(x.overdue) });
  }

  res.json({
    total: Number(total), limit, offset,
    students: rows.map((s) => ({
      dueBdt: dues.get(s.id)?.due ?? 0, overdueBdt: dues.get(s.id)?.overdue ?? 0,
      id: s.id, fullName: s.fullName, nickname: s.nickname, schoolCollege: s.schoolCollege,
      guardianPhone: guardians.find((g) => g.studentId === s.id)?.phone ?? null,
      batches: enrollments.filter((e) => e.studentId === s.id).map((e) => ({ enrollmentId: e.id, batchId: e.batchId, batchName: e.batchName })),
    })),
  });
});

// GET /api/coaching/students/:id
router.get("/coaching/students/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "students.view");
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { res.status(400).json({ error: "Invalid student id" }); return; }
  const [s] = await db.select().from(S).where(and(eq(S.id, id), eq(S.workspaceId, m.workspaceId))).limit(1);
  if (!s) { res.status(404).json({ error: "Student not found" }); return; }

  const guardians = await db.select().from(G).where(and(eq(G.studentId, id), eq(G.workspaceId, m.workspaceId))).orderBy(asc(G.id));
  const rows = await db
    .select({ e: E, batchName: B.name, batchFee: B.monthlyFee, batchStatus: B.status })
    .from(E).innerJoin(B, eq(B.id, E.batchId))
    .where(and(eq(E.studentId, id), eq(E.workspaceId, m.workspaceId)))
    .orderBy(asc(E.status), asc(B.name));

  res.json({
    student: studentDto(s),
    guardians: guardians.map(guardianDto),
    enrollments: rows.map(({ e, batchName, batchFee, batchStatus }) => ({
      id: e.id, batchId: e.batchId, batchName, batchStatus, status: e.status,
      joinedAt: e.joinedAt, leftAt: e.leftAt ? e.leftAt.toISOString() : null,
      feeOverride: e.feeOverride, monthlyFee: effectiveFee(batchFee, e.feeOverride),
    })),
  });
});

// POST /api/coaching/students  — create the student + primary guardian and enroll in one batch, atomically.
router.post("/coaching/students", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "students.enroll", { write: true });
  if (!m) return;
  const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;

  const parsed = validateStudentInput(body);
  const errors: Record<string, string> = parsed.ok ? {} : { ...parsed.errors };
  const batchId = parseId(body.batchId);
  if (!batchId) errors.batchId = "Choose a batch";
  const fee = parseFeeOverride(body.feeOverride);
  if (!fee.ok) errors.feeOverride = "Fee must be a whole taka amount";
  if (fee.ok && fee.value !== null && !can(m.role, "batches.manage")) {
    res.status(403).json({ error: "Only the owner can set a custom fee", code: "FORBIDDEN" });
    return;
  }
  if (!parsed.ok || !batchId || !fee.ok || Object.keys(errors).length) {
    res.status(400).json({ error: "Invalid student", errors });
    return;
  }
  const v = parsed.value;

  // Phase 8 (§4B): a teacher cannot outgrow their plan silently. "pro" always allows and bills
  // the overflow as extra students, so the console never blocks a genuine admission.
  const [{ n: currentStudents }] = await db
    .select({ n: count() })
    .from(S)
    .where(eq(S.workspaceId, m.workspaceId));
  const enrolled = Number(currentStudents ?? 0);
  // Phase 8 (§4B): a lapsed subscription pauses admissions (data stays, nothing is deleted).
  const [sub] = await db
    .select({ periodEnd: coachingSubscriptionsTable.periodEnd })
    .from(coachingSubscriptionsTable)
    .where(and(eq(coachingSubscriptionsTable.workspaceId, m.workspaceId), eq(coachingSubscriptionsTable.status, "active")))
    .orderBy(desc(coachingSubscriptionsTable.id))
    .limit(1);
  if (sub && isLapsed(sub.periodEnd)) {
    res.status(402).json({
      error: "Subscription lapsed: renew to enroll new students",
      code: "SUBSCRIPTION_LAPSED",
      periodEnd: sub.periodEnd,
    });
    return;
  }

  // Going past the plan's student limit is never blocked (it is billed as extra); only an unknown plan stops enrollment.
  const gate = canEnrollOnPlan(resolveOkasPlan(m.planKey), enrolled);
  if (!gate.allowed) {
    res.status(409).json({
      error: "Student limit reached for this plan",
      code: "PLAN_LIMIT_REACHED",
      planKey: m.planKey,
      studentCount: enrolled,
      upgradeRequired: true,
    });
    return;
  }

  // Same name + same guardian phone is almost certainly the same child: point at the existing record.
  const [dup] = await db.select({ id: S.id }).from(S)
    .innerJoin(G, eq(G.studentId, S.id))
    .where(and(eq(S.workspaceId, m.workspaceId), eq(G.workspaceId, m.workspaceId), eq(G.phone, v.guardianPhone), sql`lower(${S.fullName}) = lower(${v.fullName})`))
    .limit(1);
  if (dup) {
    res.status(409).json({ error: "This student already exists", code: "DUPLICATE_STUDENT", studentId: dup.id });
    return;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [student] = await tx.insert(S).values({
        workspaceId: m.workspaceId, createdBy: m.userId,
        fullName: v.fullName, nickname: v.nickname, schoolCollege: v.schoolCollege, curriculum: v.curriculum,
        fatherName: v.fatherName, motherName: v.motherName, address: v.address, residentialAddress: v.residentialAddress,
      }).returning();
      await tx.insert(G).values({
        workspaceId: m.workspaceId, studentId: student.id, name: v.guardianName, phone: v.guardianPhone, relation: v.guardianRelation,
      });
      const { enrollment } = await enrollInBatch(tx, {
        workspaceId: m.workspaceId, batchId, studentId: student.id, feeOverride: fee.value, userId: m.userId,
      });
      return { student, enrollment };
    });
    await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "student.created", entity: "coaching_student", entityId: result.student.id, meta: { batchId, enrollmentId: result.enrollment.id }, ip: clientIp(req) });
    res.status(201).json({ student: studentDto(result.student), enrollmentId: result.enrollment.id });
  } catch (e) {
    if (sendHttpError(res, e)) return;
    throw e;
  }
});

// PATCH /api/coaching/students/:id — edit profile and primary guardian (send the full form).
router.patch("/coaching/students/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "students.enroll", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { res.status(400).json({ error: "Invalid student id" }); return; }
  const parsed = validateStudentInput(req.body);
  if (!parsed.ok) { res.status(400).json({ error: "Invalid student", errors: parsed.errors }); return; }
  const v = parsed.value;

  const updated = await db.transaction(async (tx) => {
    const [s] = await tx.update(S).set({
      fullName: v.fullName, nickname: v.nickname, schoolCollege: v.schoolCollege, curriculum: v.curriculum,
      fatherName: v.fatherName, motherName: v.motherName, address: v.address, residentialAddress: v.residentialAddress,
      updatedAt: new Date(),
    }).where(and(eq(S.id, id), eq(S.workspaceId, m.workspaceId))).returning();
    if (!s) return null;
    const [primary] = await tx.select().from(G).where(and(eq(G.studentId, id), eq(G.workspaceId, m.workspaceId))).orderBy(asc(G.id)).limit(1);
    if (primary) {
      // A new phone number is a new person to consent: reset opt-in so we never message without it.
      const phoneChanged = primary.phone !== v.guardianPhone;
      await tx.update(G).set({
        name: v.guardianName, phone: v.guardianPhone, relation: v.guardianRelation, updatedAt: new Date(),
        ...(phoneChanged ? { whatsappOptIn: false, optedInAt: null } : {}),
      }).where(eq(G.id, primary.id));
    } else {
      await tx.insert(G).values({ workspaceId: m.workspaceId, studentId: id, name: v.guardianName, phone: v.guardianPhone, relation: v.guardianRelation });
    }
    return s;
  });
  if (!updated) { res.status(404).json({ error: "Student not found" }); return; }
  await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "student.updated", entity: "coaching_student", entityId: id, ip: clientIp(req) });
  res.json({ student: studentDto(updated) });
});

// POST /api/coaching/students/:id/enrollments  { batchId, feeOverride? } — enroll an existing student in another batch.
router.post("/coaching/students/:id/enrollments", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "students.enroll", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
  const batchId = parseId(body.batchId);
  if (!id) { res.status(400).json({ error: "Invalid student id" }); return; }
  if (!batchId) { res.status(400).json({ error: "Invalid student", errors: { batchId: "Choose a batch" } }); return; }
  const fee = parseFeeOverride(body.feeOverride);
  if (!fee.ok) { res.status(400).json({ error: "Invalid fee", errors: { feeOverride: "Fee must be a whole taka amount" } }); return; }
  if (fee.value !== null && !can(m.role, "batches.manage")) {
    res.status(403).json({ error: "Only the owner can set a custom fee", code: "FORBIDDEN" });
    return;
  }
  const [s] = await db.select({ id: S.id }).from(S).where(and(eq(S.id, id), eq(S.workspaceId, m.workspaceId))).limit(1);
  if (!s) { res.status(404).json({ error: "Student not found" }); return; }

  try {
    const { enrollment } = await db.transaction((tx) =>
      enrollInBatch(tx, { workspaceId: m.workspaceId, batchId, studentId: id, feeOverride: fee.value, userId: m.userId }));
    await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "enrollment.created", entity: "coaching_enrollment", entityId: enrollment.id, meta: { studentId: id, batchId }, ip: clientIp(req) });
    res.status(201).json({ enrollmentId: enrollment.id });
  } catch (e) {
    if (sendHttpError(res, e)) return;
    throw e;
  }
});

// PATCH /api/coaching/enrollments/:id  { feeOverride?: number|null, status?: "dropped" }  (owner only)
router.patch("/coaching/enrollments/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "batches.manage", { write: true });
  if (!m) return;
  const id = parseId(req.params.id);
  if (!id) { res.status(400).json({ error: "Invalid enrollment id" }); return; }
  const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;

  const set: Partial<typeof E.$inferInsert> = { updatedAt: new Date() };
  if ("feeOverride" in body) {
    const fee = parseFeeOverride(body.feeOverride);
    if (!fee.ok) { res.status(400).json({ error: "Invalid fee", errors: { feeOverride: "Fee must be a whole taka amount" } }); return; }
    set.feeOverride = fee.value;
  }
  if ("status" in body) {
    if (body.status !== "dropped") { res.status(400).json({ error: "status can only be set to dropped" }); return; }
    set.status = "dropped";
    set.leftAt = new Date();
  }
  if (!("feeOverride" in body) && !("status" in body)) { res.status(400).json({ error: "Nothing to update" }); return; }

  const [row] = await db.update(E).set(set)
    .where(and(eq(E.id, id), eq(E.workspaceId, m.workspaceId), eq(E.status, "active"))).returning();
  if (!row) { res.status(404).json({ error: "Active enrollment not found" }); return; }
  await writeAudit({ workspaceId: m.workspaceId, actorUserId: m.userId, action: "enrollment.updated", entity: "coaching_enrollment", entityId: row.id, meta: { status: row.status }, ip: clientIp(req) });
  res.json({ enrollment: { id: row.id, status: row.status, feeOverride: row.feeOverride } });
});

export default router;
