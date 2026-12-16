import { Router } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, coachingBillsTable, coachingSubscriptionsTable, coachingWorkspacesTable } from "@workspace/db";
import {
  canEnrollOnPlan, isLapsed, monthlyMessageCapForPlan, nearPlanLimit, normalizePlanKey, okasPlanQuote, suggestUpgrade,
} from "@ayzen/coaching-core";
import { messageUsage } from "../lib/coaching-messaging";
import { loadWorkspacePlans, pickPlan } from "../lib/coaching-plans";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { writeAudit, clientIp } from "../lib/coaching-audit";

/**
 * Teacher subscription + monthly bill.
 *
 * The workspace picks ONE Okas plan (Lite / Go / XP / Hexa, each in base, + and Premium). The bill is that
 * plan's flat price plus 20 BDT per student above its capacity, so the plan the owner chose is the plan billed.
 * Corpo (over 300 students) is custom: nothing is priced or billed automatically, the owner talks to us.
 *
 * Every endpoint needs `subscription.manage`, which only the owner role holds. Teachers and assistants
 * cannot read, switch or pay for a subscription.
 */
const router = Router();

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

// GET /coaching/subscription — the whole subscription screen in one call: plans, usage, quote, upgrade hint, bills.
router.get("/coaching/subscription", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "subscription.manage");
  if (!m) return;

  const [students, sub, plans] = await Promise.all([
    activeStudentCount(m.workspaceId),
    currentSubscription(m.workspaceId),
    loadWorkspacePlans(m.workspaceId),
  ]);
  const planKey = normalizePlanKey(sub?.planKey ?? m.planKey) ?? "go";
  const plan = pickPlan(plans, planKey);
  const lapsed = sub ? isLapsed(sub.periodEnd) : false;
  const usage = await messageUsage(m.workspaceId);
  const overrides = Object.fromEntries(plans.map((p) => [p.key, { priceBdt: p.priceBdt, studentLimit: p.studentLimit }]));
  const bills = await db
    .select()
    .from(coachingBillsTable)
    .where(eq(coachingBillsTable.workspaceId, m.workspaceId))
    .orderBy(desc(coachingBillsTable.periodStart))
    .limit(12);

  res.json({
    plans: plans.map((p) => ({ ...p, quote: okasPlanQuote(p, students) })),
    overagePerStudentBdt: plan?.overagePerStudentBdt ?? 20,
    planKey,
    plan,
    subscription: sub,
    studentCount: students,
    quote: okasPlanQuote(plan, students),
    upgrade: suggestUpgrade(plan, students, overrides),
    nearLimit: nearPlanLimit(plan, students),
    canEnrollMore: canEnrollOnPlan(plan, students).allowed && !lapsed,
    lapsed,
    periodEnd: sub?.periodEnd ?? null,
    messages: {
      lapsed: usage.lapsed || lapsed,
      used: usage.used,
      cap: monthlyMessageCapForPlan(plan, students),
      unlimited: !!plan?.unlimitedAlerts,
    },
    bills,
  });
});

// POST /coaching/subscription { planKey } — switch plan. One active row per workspace, idempotent per plan and period.
router.post("/coaching/subscription", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "subscription.manage", { write: true });
  if (!m) return;

  const planKey = normalizePlanKey(String(req.body?.planKey ?? ""));
  const plans = await loadWorkspacePlans(m.workspaceId);
  const plan = pickPlan(plans, planKey);
  if (!plan) {
    res.status(400).json({ error: "Unknown plan", code: "BAD_PLAN", plans: plans.map((p) => p.key) });
    return;
  }
  if (plan.contactOnly) {
    res.status(409).json({ error: "Okas Corpo is a custom plan. Contact us and we will set it up with you.", code: "CONTACT_REQUIRED" });
    return;
  }

  const students = await activeStudentCount(m.workspaceId);
  const { start, end } = await currentPeriod();
  const quote = okasPlanQuote(plan, students);
  if (!quote) {
    res.status(409).json({ error: "This plan has no price set yet.", code: "PRICE_NOT_SET" });
    return;
  }

  const result = await db.transaction(async (tx) => {
    // Serialise concurrent switches for this workspace so two clicks can never leave two active rows.
    await tx.execute(sql`SELECT id FROM coaching_workspaces WHERE id = ${m.workspaceId}::int FOR UPDATE`);
    const [live] = await tx.select().from(coachingSubscriptionsTable)
      .where(and(eq(coachingSubscriptionsTable.workspaceId, m.workspaceId), eq(coachingSubscriptionsTable.status, "active")))
      .orderBy(desc(coachingSubscriptionsTable.id)).limit(1);
    if (live && live.planKey === plan.key && live.periodStart === start) {
      return { subscription: live, changed: false };
    }
    const now = new Date();
    await tx.update(coachingSubscriptionsTable)
      .set({ status: "superseded", updatedAt: now })
      .where(and(eq(coachingSubscriptionsTable.workspaceId, m.workspaceId), eq(coachingSubscriptionsTable.status, "active")));
    const [created] = await tx.insert(coachingSubscriptionsTable).values({
      workspaceId: m.workspaceId, planKey: plan.key, status: "active",
      periodStart: start, periodEnd: end, studentsBilled: students, amountBdt: quote.totalBdt,
    }).returning();
    await tx.update(coachingWorkspacesTable).set({ planKey: plan.key, updatedAt: now })
      .where(eq(coachingWorkspacesTable.id, m.workspaceId));
    return { subscription: created, changed: true, from: live?.planKey ?? m.planKey };
  });

  if (result.changed) {
    await writeAudit({
      workspaceId: m.workspaceId, actorUserId: m.userId, action: "subscription.plan_changed",
      entity: "coaching_subscription", entityId: result.subscription.id,
      meta: { from: result.from, planKey: plan.key, students, amountBdt: quote.totalBdt }, ip: clientIp(req),
    });
  }
  res.json({ subscription: result.subscription, changed: result.changed, studentCount: students, quote });
});

// GET /coaching/bills — newest first.
router.get("/coaching/bills", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "subscription.manage");
  if (!m) return;
  const bills = await db.select().from(coachingBillsTable)
    .where(eq(coachingBillsTable.workspaceId, m.workspaceId))
    .orderBy(desc(coachingBillsTable.periodStart)).limit(24);
  res.json({ bills });
});

// POST /coaching/bills/generate — idempotent for the current month (unique ws+period).
router.post("/coaching/bills/generate", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "subscription.manage", { write: true });
  if (!m) return;

  const [students, sub, plans] = await Promise.all([
    activeStudentCount(m.workspaceId), currentSubscription(m.workspaceId), loadWorkspacePlans(m.workspaceId),
  ]);
  const plan = pickPlan(plans, sub?.planKey ?? m.planKey);
  if (plan?.contactOnly) {
    res.status(409).json({ error: "Okas Corpo is billed by agreement. Contact us for your invoice.", code: "CONTACT_REQUIRED" });
    return;
  }
  const quote = okasPlanQuote(plan, students);
  if (!quote) {
    res.status(409).json({ error: "Your plan has no price set yet.", code: "PRICE_NOT_SET" });
    return;
  }
  const { start, end } = await currentPeriod();

  const [bill] = await db.insert(coachingBillsTable).values({
    workspaceId: m.workspaceId, periodStart: start, periodEnd: end,
    studentCount: students, baseBdt: quote.baseBdt, extraBdt: quote.extraBdt, totalBdt: quote.totalBdt,
    status: "due", dueOn: end, note: plan ? `${plan.name}` : null,
  }).onConflictDoNothing({ target: [coachingBillsTable.workspaceId, coachingBillsTable.periodStart] }).returning();

  if (!bill) {
    const [existing] = await db.select().from(coachingBillsTable)
      .where(and(eq(coachingBillsTable.workspaceId, m.workspaceId), eq(coachingBillsTable.periodStart, start))).limit(1);
    res.json({ bill: existing, created: false });
    return;
  }

  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: "bill.generated",
    entity: "coaching_bill", entityId: bill.id, meta: { totalBdt: bill.totalBdt, students, planKey: plan?.key }, ip: clientIp(req),
  });
  res.status(201).json({ bill, created: true });
});

// POST /coaching/bills/:id/pay { note? } — teacher paid AYZEN out of band (bKash / bank). Paying twice is a no-op.
router.post("/coaching/bills/:id/pay", requireAuth, async (req, res) => {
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
    .where(and(eq(coachingBillsTable.id, id), eq(coachingBillsTable.workspaceId, m.workspaceId), eq(coachingBillsTable.status, "due")))
    .returning();

  if (!bill) {
    const [existing] = await db.select().from(coachingBillsTable)
      .where(and(eq(coachingBillsTable.id, id), eq(coachingBillsTable.workspaceId, m.workspaceId))).limit(1);
    if (!existing) { res.status(404).json({ error: "Bill not found" }); return; }
    res.json({ bill: existing, alreadyPaid: existing.status === "paid" });
    return;
  }
  await writeAudit({
    workspaceId: m.workspaceId, actorUserId: m.userId, action: "bill.paid",
    entity: "coaching_bill", entityId: bill.id, meta: { totalBdt: bill.totalBdt }, ip: clientIp(req),
  });
  res.json({ bill });
});

export default router;
