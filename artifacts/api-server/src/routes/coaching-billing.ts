import { Router } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, coachingBillsTable, coachingSubscriptionsTable } from "@workspace/db";
import { EXTRA_STUDENT_PRICE_BDT, PLANS, canEnroll, isLapsed, nearLimit, priceForStudents } from "@ayzen/coaching-core";
import { messageAllowance } from "../lib/coaching-messaging";
import { requireCoachingPermission } from "../lib/coaching-access";
import { writeAudit, clientIp } from "../lib/coaching-audit";

/**
 * Phase 8 — teacher subscription + monthly bill (roadmap §4B).
 *
 * The teacher pays AYZEN per enrolled-student bracket, not per batch. Student count is read
 * from the live enrollments table, so a bill always reflects reality at generation time.
 */
const router = Router();

const PLAN_KEYS = PLANS.map((p) => p.key);

function planFor(key: string) {
  return PLANS.find((p) => p.key === key);
}

/** Current month window in Asia/Dhaka — the trading day the teacher actually lives in. */
async function currentPeriod(): Promise<{ start: string; end: string }> {
  const r = await db.execute(sql`
    SELECT to_char(date_trunc('month', (now() AT TIME ZONE 'Asia/Dhaka'))::date, 'YYYY-MM-DD') AS start,
           to_char((date_trunc('month', (now() AT TIME ZONE 'Asia/Dhaka')) + interval '1 month - 1 day')::date, 'YYYY-MM-DD') AS end
  `);
  const row = (r.rows ?? [])[0] as { start: string; end: string };
  return { start: row.start, end: row.end };
}

/** Distinct students holding at least one active enrollment. */
async function activeStudentCount(workspaceId: number): Promise<number> {
  const r = await db.execute(sql`
    SELECT count(DISTINCT e.student_id)::int AS n
    FROM coaching_enrollments e
    JOIN coaching_batches b ON b.id = e.batch_id
    WHERE e.workspace_id = ${workspaceId}::int AND e.status = 'active' AND b.archived_at IS NULL
  `);
  return Number((r.rows ?? [{ n: 0 }])[0]?.n ?? 0);
}

async function currentSubscription(workspaceId: number) {
  const [row] = await db
    .select()
    .from(coachingSubscriptionsTable)
    .where(and(eq(coachingSubscriptionsTable.workspaceId, workspaceId), eq(coachingSubscriptionsTable.status, "active")))
    .orderBy(desc(coachingSubscriptionsTable.id))
    .limit(1);
  return row ?? null;
}

// GET /coaching/subscription — plan, usage, price preview and the last few bills.
router.get("/coaching/subscription", async (req, res) => {
  const m = await requireCoachingPermission(req, res, "subscription.manage");
  if (!m) return;

  const students = await activeStudentCount(m.workspaceId);
  const sub = await currentSubscription(m.workspaceId);
  const planKey = sub?.planKey ?? m.planKey;
  const quote = priceForStudents(students);
  const allowance = await messageAllowance(m.workspaceId);
  const lapsed = sub ? isLapsed(sub.periodEnd) : false;
  const bills = await db
    .select()
    .from(coachingBillsTable)
    .where(eq(coachingBillsTable.workspaceId, m.workspaceId))
    .orderBy(desc(coachingBillsTable.periodStart))
    .limit(6);

  res.json({
    plans: PLANS,
    extraStudentPriceBdt: EXTRA_STUDENT_PRICE_BDT,
    planKey,
    subscription: sub,
    studentCount: students,
    quote,
    nearLimit: nearLimit(planKey, students),
    canEnrollMore: canEnroll(planKey, students).allowed && !lapsed,
    lapsed,
    periodEnd: sub?.periodEnd ?? null,
    messages: allowance,
    bills,
  });
});

// POST /coaching/subscription { planKey } — switch plan; keeps one active row per workspace.
router.post("/coaching/subscription", async (req, res) => {
  const m = await requireCoachingPermission(req, res, "subscription.manage", { write: true });
  if (!m) return;

  const planKey = String(req.body?.planKey ?? "");
  const plan = planFor(planKey);
  if (!plan) {
    res.status(400).json({ error: "Unknown plan", code: "BAD_PLAN", plans: PLAN_KEYS });
    return;
  }

  const students = await activeStudentCount(m.workspaceId);
  const { start, end } = await currentPeriod();
  const extraStudents = Math.max(0, students - plan.studentLimit);
  const amountBdt = plan.priceBdt + extraStudents * EXTRA_STUDENT_PRICE_BDT;
  const now = new Date();

  await db.update(coachingSubscriptionsTable)
    .set({ status: "superseded", updatedAt: now })
    .where(and(eq(coachingSubscriptionsTable.workspaceId, m.workspaceId), eq(coachingSubscriptionsTable.status, "active")));

  const [sub] = await db.insert(coachingSubscriptionsTable).values({
    workspaceId: m.workspaceId, planKey, status: "active",
    periodStart: start, periodEnd: end, studentsBilled: students, amountBdt,
  }).returning();

  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: "subscription.plan_changed",
    entity: "coaching_subscription", entityId: sub.id, meta: { planKey, students, amountBdt }, ip: clientIp(req),
  });

  res.json({ subscription: sub, studentCount: students, quote: priceForStudents(students) });
});

// GET /coaching/bills — newest first.
router.get("/coaching/bills", async (req, res) => {
  const m = await requireCoachingPermission(req, res, "subscription.manage");
  if (!m) return;
  const bills = await db.select().from(coachingBillsTable)
    .where(eq(coachingBillsTable.workspaceId, m.workspaceId))
    .orderBy(desc(coachingBillsTable.periodStart)).limit(24);
  res.json({ bills });
});

// POST /coaching/bills/generate — idempotent for the current month (unique ws+period).
router.post("/coaching/bills/generate", async (req, res) => {
  const m = await requireCoachingPermission(req, res, "subscription.manage", { write: true });
  if (!m) return;

  const students = await activeStudentCount(m.workspaceId);
  const quote = priceForStudents(students);
  const { start, end } = await currentPeriod();

  const [bill] = await db.insert(coachingBillsTable).values({
    workspaceId: m.workspaceId, periodStart: start, periodEnd: end,
    studentCount: students, baseBdt: quote.baseBdt, extraBdt: quote.extraBdt, totalBdt: quote.totalBdt,
    status: "due", dueOn: end,
  }).onConflictDoNothing({ target: [coachingBillsTable.workspaceId, coachingBillsTable.periodStart] }).returning();

  if (!bill) {
    const [existing] = await db.select().from(coachingBillsTable)
      .where(and(eq(coachingBillsTable.workspaceId, m.workspaceId), eq(coachingBillsTable.periodStart, start))).limit(1);
    res.json({ bill: existing, created: false });
    return;
  }

  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: "bill.generated",
    entity: "coaching_bill", entityId: bill.id, meta: { totalBdt: bill.totalBdt, students }, ip: clientIp(req),
  });
  res.status(201).json({ bill, created: true });
});

// POST /coaching/bills/:id/pay { note? } — teacher paid AYZEN out of band (bKash / bank).
router.post("/coaching/bills/:id/pay", async (req, res) => {
  const m = await requireCoachingPermission(req, res, "subscription.manage", { write: true });
  if (!m) return;

  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "Bad bill id", code: "BAD_ID" });
    return;
  }
  const note = typeof req.body?.note === "string" ? req.body.note.slice(0, 500) : null;

  const [bill] = await db.update(coachingBillsTable)
    .set({ status: "paid", paidAt: new Date(), note, updatedAt: new Date() })
    .where(and(eq(coachingBillsTable.id, id), eq(coachingBillsTable.workspaceId, m.workspaceId)))
    .returning();

  if (!bill) {
    res.status(404).json({ error: "Bill not found" });
    return;
  }
  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: "bill.paid",
    entity: "coaching_bill", entityId: bill.id, meta: { totalBdt: bill.totalBdt }, ip: clientIp(req),
  });
  res.json({ bill });
});

export default router;
