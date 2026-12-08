import { Router, type Request, type Response } from "express";
import { and, eq, sql } from "drizzle-orm";
import {
  db, coachingBillsTable, coachingPlatformNotesTable, coachingWorkspacesTable,
} from "@workspace/db";
import { LAPSE_GRACE_DAYS, normalizePlanKey, okasPlanQuote } from "@ayzen/coaching-core";
import { requireAdmin, getRequestUser } from "../middlewares/auth";
import { writeAudit, clientIp } from "../lib/coaching-audit";
import {
  activeStudentCount, currentPeriod, loadWorkspacePlans, pickPlan, switchWorkspacePlan,
} from "../lib/coaching-plans";

/**
 * Okas platform admin: the Okas team's view of its CUSTOMERS (the teachers / centres that own a workspace).
 *
 * Everything here is cross-workspace and gated by `requireAdmin` (AYZEN admin or dev). A workspace owner can never reach it,
 * and none of it is reachable with the workspace permission model. Every change is written to coaching_audit_log against
 * the customer's workspace with an `platform.*` action, so the customer-facing audit trail shows what the Okas team did.
 *
 * Money words: "billed" = what a bill says is owed, "collected" = marked paid, "outstanding" = due bills + pending orders,
 * "MRR" = the active subscription amount of every live (not paused, not lapsed) workspace.
 */
const router = Router();
const P = "/coaching/platform";

/* ------------------------------------------------------------------ helpers */

const clampInt = (v: unknown, def: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : def;
};
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const parseId = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
const bad = (res: Response, error: string, code = "BAD_REQUEST", status = 422) => { res.status(status).json({ error, code }); };
const actor = (req: Request) => getRequestUser(req)?.userId ?? null;
const rows = <T,>(r: { rows?: unknown[] }) => (r.rows ?? []) as T[];

/** One workspace as the customer list and detail both need it. */
const CUSTOMER_SELECT = sql`
  w.id, w.name, w.status, w.plan_key AS "planKey",
  to_char(w.created_at, 'YYYY-MM-DD') AS "createdAt",
  u.id AS "ownerId", COALESCE(u.display_name, u.username) AS "ownerName", u.email AS "ownerEmail",
  (SELECT count(DISTINCT e.student_id)::int FROM coaching_enrollments e
     JOIN coaching_batches b ON b.id = e.batch_id
    WHERE e.workspace_id = w.id AND e.status = 'active' AND b.archived_at IS NULL) AS students,
  (SELECT count(*)::int FROM coaching_members m WHERE m.workspace_id = w.id) AS members,
  s.amount_bdt AS "mrrBdt", to_char(s.period_end, 'YYYY-MM-DD') AS "periodEnd",
  (s.period_end IS NOT NULL AND s.period_end + ${LAPSE_GRACE_DAYS}::int < (now() AT TIME ZONE 'Asia/Dhaka')::date) AS lapsed,
  COALESCE((SELECT sum(b.total_bdt) FROM coaching_bills b WHERE b.workspace_id = w.id AND b.status = 'due'), 0)::int AS "dueBdt",
  (SELECT count(*)::int FROM coaching_subscription_orders o WHERE o.workspace_id = w.id AND o.status = 'pending') AS "pendingOrders",
  (SELECT count(*)::int FROM coaching_support_tickets t WHERE t.workspace_id = w.id AND t.status IN ('open', 'pending')) AS "openTickets"
`;
const CUSTOMER_FROM = sql`
  FROM coaching_workspaces w
  LEFT JOIN users u ON u.id = w.owner_user_id
  LEFT JOIN LATERAL (
    SELECT amount_bdt, period_end FROM coaching_subscriptions
     WHERE workspace_id = w.id AND status = 'active' ORDER BY id DESC LIMIT 1
  ) s ON true
`;

async function workspaceExists(id: number) {
  const [w] = await db.select({ id: coachingWorkspacesTable.id, name: coachingWorkspacesTable.name, status: coachingWorkspacesTable.status, planKey: coachingWorkspacesTable.planKey })
    .from(coachingWorkspacesTable).where(eq(coachingWorkspacesTable.id, id)).limit(1);
  return w ?? null;
}

/* ------------------------------------------------------------------ overview */

router.get(`${P}/overview`, requireAdmin, async (_req, res): Promise<void> => {
  const [kpi, mix, trend, attention, capacity] = await Promise.all([
    db.execute(sql`
      WITH ws AS (SELECT ${CUSTOMER_SELECT} ${CUSTOMER_FROM}),
      month AS (SELECT to_char(now() AT TIME ZONE 'Asia/Dhaka', 'YYYY-MM') AS ym)
      SELECT
        (SELECT count(*)::int FROM ws) AS customers,
        (SELECT count(*)::int FROM ws WHERE status = 'active' AND NOT lapsed) AS active,
        (SELECT count(*)::int FROM ws WHERE status = 'paused') AS paused,
        (SELECT count(*)::int FROM ws WHERE lapsed AND status <> 'paused') AS lapsed,
        (SELECT count(*)::int FROM ws WHERE "createdAt" >= to_char((now() AT TIME ZONE 'Asia/Dhaka') - interval '30 days', 'YYYY-MM-DD')) AS "new30d",
        COALESCE((SELECT sum(students) FROM ws), 0)::int AS students,
        COALESCE((SELECT sum("mrrBdt") FROM ws WHERE status = 'active' AND NOT lapsed), 0)::int AS "mrrBdt",
        COALESCE((SELECT sum(b.total_bdt) FROM coaching_bills b, month WHERE to_char(b.period_start, 'YYYY-MM') = month.ym AND b.status <> 'void'), 0)::int AS "billedThisMonth",
        COALESCE((SELECT sum(b.total_bdt) FROM coaching_bills b, month
                   WHERE b.status = 'paid' AND to_char((b.paid_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka', 'YYYY-MM') = month.ym), 0)::int AS "billsCollected",
        COALESCE((SELECT sum(o.amount) FROM coaching_subscription_orders o, month
                   WHERE o.status = 'paid' AND to_char(o.paid_on, 'YYYY-MM') = month.ym), 0)::int AS "ordersCollected",
        COALESCE((SELECT sum(b.total_bdt) FROM coaching_bills b WHERE b.status = 'due'), 0)::int AS "dueBills",
        COALESCE((SELECT sum(o.amount) FROM coaching_subscription_orders o WHERE o.status = 'pending'), 0)::int AS "pendingOrdersBdt",
        (SELECT count(*)::int FROM coaching_subscription_orders WHERE status = 'pending') AS "pendingOrders",
        (SELECT count(*)::int FROM coaching_support_tickets WHERE status IN ('open', 'pending')) AS "openTickets"
    `),
    db.execute(sql`
      SELECT w.plan_key AS "planKey", count(*)::int AS customers,
             COALESCE(sum(s.amount_bdt) FILTER (WHERE w.status = 'active'), 0)::int AS "mrrBdt"
        FROM coaching_workspaces w
        LEFT JOIN LATERAL (SELECT amount_bdt FROM coaching_subscriptions WHERE workspace_id = w.id AND status = 'active' ORDER BY id DESC LIMIT 1) s ON true
       GROUP BY w.plan_key ORDER BY count(*) DESC
    `),
    db.execute(sql`
      WITH months AS (
        SELECT to_char(m, 'YYYY-MM') AS ym FROM generate_series(
          date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka') - interval '5 months',
          date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka'), interval '1 month') m)
      SELECT months.ym AS month,
        COALESCE((SELECT sum(b.total_bdt) FROM coaching_bills b WHERE b.status = 'paid'
                   AND to_char((b.paid_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka', 'YYYY-MM') = months.ym), 0)::int
        + COALESCE((SELECT sum(o.amount) FROM coaching_subscription_orders o WHERE o.status = 'paid'
                   AND to_char(o.paid_on, 'YYYY-MM') = months.ym), 0)::int AS "collectedBdt",
        (SELECT count(*)::int FROM coaching_workspaces w WHERE to_char(w.created_at, 'YYYY-MM') = months.ym) AS "newCustomers"
        FROM months ORDER BY months.ym
    `),
    db.execute(sql`
      WITH ws AS (SELECT ${CUSTOMER_SELECT} ${CUSTOMER_FROM})
      SELECT id, name, "ownerName", "planKey", status, lapsed, "periodEnd", "dueBdt", "openTickets", "pendingOrders", students
        FROM ws WHERE (lapsed AND status <> 'paused') OR "dueBdt" > 0 OR "openTickets" > 0 OR "pendingOrders" > 0
       ORDER BY lapsed DESC, "dueBdt" DESC, "openTickets" DESC LIMIT 8
    `),
    db.execute(sql`
      WITH ws AS (SELECT ${CUSTOMER_SELECT} ${CUSTOMER_FROM})
      SELECT id, name, "ownerName", "planKey", students FROM ws WHERE status = 'active' ORDER BY students DESC LIMIT 60
    `),
  ]);

  // Upsell leads: a customer at or past 90% of their plan's capacity (catalog defaults; per-workspace overrides are ignored here).
  const catalog = await loadWorkspacePlans(0);
  const leads = rows<{ id: number; name: string; ownerName: string; planKey: string; students: number }>(capacity)
    .map((c) => {
      const plan = pickPlan(catalog, c.planKey);
      const limit = plan?.studentLimit ?? null;
      return { ...c, limit, planName: plan?.name ?? c.planKey, usedPct: limit ? Math.round((c.students / limit) * 100) : null };
    })
    .filter((c) => c.usedPct != null && c.usedPct >= 90)
    .sort((a, b) => (b.usedPct ?? 0) - (a.usedPct ?? 0)).slice(0, 8);

  const k = rows<Record<string, number>>(kpi)[0] ?? {};
  res.json({
    kpi: { ...k, collectedThisMonth: Number(k.billsCollected ?? 0) + Number(k.ordersCollected ?? 0), outstandingBdt: Number(k.dueBills ?? 0) + Number(k.pendingOrdersBdt ?? 0) },
    planMix: rows(mix).map((m) => ({ ...(m as object), planName: pickPlan(catalog, (m as { planKey: string }).planKey)?.name ?? (m as { planKey: string }).planKey })),
    trend: rows(trend),
    attention: rows(attention),
    upsell: leads,
  });
});

/* ------------------------------------------------------------------ customers */

router.get(`${P}/customers`, requireAdmin, async (req, res): Promise<void> => {
  const q = str(req.query.q, 80);
  const status = str(req.query.status, 12);
  const plan = normalizePlanKey(str(req.query.plan, 40));
  const limit = clampInt(req.query.limit, 50, 1, 200);
  const offset = clampInt(req.query.offset, 0, 0, 100_000);
  const sortKey = str(req.query.sort, 12);
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;

  const where = sql`
    WHERE (${q === ""} OR w.name ILIKE ${like} OR u.email ILIKE ${like} OR u.username ILIKE ${like} OR COALESCE(u.display_name, '') ILIKE ${like})
      AND (${status === "" || status === "all"} OR (${status === "paused"} AND w.status = 'paused')
           OR (${status === "active"} AND w.status = 'active' AND NOT COALESCE(s.period_end + ${LAPSE_GRACE_DAYS}::int < (now() AT TIME ZONE 'Asia/Dhaka')::date, false))
           OR (${status === "lapsed"} AND COALESCE(s.period_end + ${LAPSE_GRACE_DAYS}::int < (now() AT TIME ZONE 'Asia/Dhaka')::date, false)))
      AND (${plan === null} OR w.plan_key = ${plan ?? ""})`;
  const order = sortKey === "students" ? sql`ORDER BY students DESC, w.id`
    : sortKey === "mrr" ? sql`ORDER BY "mrrBdt" DESC NULLS LAST, w.id`
    : sortKey === "due" ? sql`ORDER BY "dueBdt" DESC, w.id`
    : sortKey === "name" ? sql`ORDER BY lower(w.name), w.id`
    : sql`ORDER BY w.created_at DESC, w.id DESC`;

  const [list, total] = await Promise.all([
    db.execute(sql`SELECT ${CUSTOMER_SELECT} ${CUSTOMER_FROM} ${where} ${order} LIMIT ${limit} OFFSET ${offset}`),
    db.execute(sql`SELECT count(*)::int AS n ${CUSTOMER_FROM} ${where}`),
  ]);
  res.json({ customers: rows(list), total: rows<{ n: number }>(total)[0]?.n ?? 0, limit, offset });
});

router.get(`${P}/customers/:id`, requireAdmin, async (req, res): Promise<void> => {
  const id = parseId(req.params.id);
  if (!id) return bad(res, "Bad customer id", "BAD_ID", 400);
  const [head] = rows(await db.execute(sql`SELECT ${CUSTOMER_SELECT} ${CUSTOMER_FROM} WHERE w.id = ${id}`));
  if (!head) { res.status(404).json({ error: "Customer not found", code: "NOT_FOUND" }); return; }

  const [subs, bills, orders, members, tickets, notes, audit] = await Promise.all([
    db.execute(sql`SELECT id, plan_key AS "planKey", status, to_char(period_start,'YYYY-MM-DD') AS "periodStart", to_char(period_end,'YYYY-MM-DD') AS "periodEnd",
                          students_billed AS "studentsBilled", amount_bdt AS "amountBdt" FROM coaching_subscriptions WHERE workspace_id = ${id} ORDER BY id DESC LIMIT 12`),
    db.execute(sql`SELECT id, to_char(period_start,'YYYY-MM-DD') AS "periodStart", to_char(period_end,'YYYY-MM-DD') AS "periodEnd", student_count AS "studentCount",
                          base_bdt AS "baseBdt", extra_bdt AS "extraBdt", total_bdt AS "totalBdt", status, to_char(due_on,'YYYY-MM-DD') AS "dueOn", paid_at AS "paidAt", note
                     FROM coaching_bills WHERE workspace_id = ${id} ORDER BY period_start DESC LIMIT 12`),
    db.execute(sql`SELECT id, plan_key AS "planKey", amount, status, to_char(ordered_on,'YYYY-MM-DD') AS "orderedOn", to_char(paid_on,'YYYY-MM-DD') AS "paidOn", note, teacher_id AS "teacherId"
                     FROM coaching_subscription_orders WHERE workspace_id = ${id} ORDER BY ordered_on DESC, id DESC LIMIT 20`),
    db.execute(sql`SELECT m.user_id AS "userId", m.role, COALESCE(u.display_name, u.username) AS name, u.email
                     FROM coaching_members m LEFT JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ${id} ORDER BY m.role, name LIMIT 50`),
    db.execute(sql`SELECT id, subject, category, priority, status, created_at AS "createdAt" FROM coaching_support_tickets WHERE workspace_id = ${id} ORDER BY created_at DESC LIMIT 10`),
    db.execute(sql`SELECT n.id, n.body, n.created_at AS "createdAt", COALESCE(u.display_name, u.username) AS author
                     FROM coaching_platform_notes n LEFT JOIN users u ON u.id = n.author_user_id WHERE n.workspace_id = ${id} ORDER BY n.created_at DESC LIMIT 30`),
    db.execute(sql`SELECT id, action, entity, meta, created_at AS "createdAt" FROM coaching_audit_log WHERE workspace_id = ${id} ORDER BY created_at DESC LIMIT 25`),
  ]);
  res.json({ customer: head, subscriptions: rows(subs), bills: rows(bills), orders: rows(orders), members: rows(members), tickets: rows(tickets), notes: rows(notes), audit: rows(audit) });
});

// PATCH /customers/:id { status: "active" | "paused" } — pause or resume a workspace.
router.patch(`${P}/customers/:id`, requireAdmin, async (req, res): Promise<void> => {
  const id = parseId(req.params.id);
  const status = str(req.body?.status, 10);
  if (!id) return bad(res, "Bad customer id", "BAD_ID", 400);
  if (status !== "active" && status !== "paused") return bad(res, "Status must be active or paused", "BAD_STATUS");
  const w = await workspaceExists(id);
  if (!w) { res.status(404).json({ error: "Customer not found", code: "NOT_FOUND" }); return; }
  if (w.status !== status) {
    await db.update(coachingWorkspacesTable).set({ status, updatedAt: new Date() }).where(eq(coachingWorkspacesTable.id, id));
    await writeAudit({ workspaceId: id, actorUserId: actor(req), action: `platform.workspace_${status}`, entity: "coaching_workspace", entityId: id, meta: { from: w.status, to: status, reason: str(req.body?.reason, 300) || null }, ip: clientIp(req) });
  }
  res.json({ id, status, changed: w.status !== status });
});

// POST /customers/:id/plan { planKey } — Okas team moves a customer to another plan (same rules as the owner's screen).
router.post(`${P}/customers/:id/plan`, requireAdmin, async (req, res): Promise<void> => {
  const id = parseId(req.params.id);
  if (!id) return bad(res, "Bad customer id", "BAD_ID", 400);
  const w = await workspaceExists(id);
  if (!w) { res.status(404).json({ error: "Customer not found", code: "NOT_FOUND" }); return; }
  const plans = await loadWorkspacePlans(id);
  const plan = pickPlan(plans, str(req.body?.planKey, 40));
  if (!plan) return bad(res, "Unknown plan", "BAD_PLAN", 400);
  if (plan.contactOnly) return bad(res, "Okas Corpo is custom: agree a price, then record it as an order.", "CONTACT_REQUIRED", 409);
  const students = await activeStudentCount(id);
  const quote = okasPlanQuote(plan, students);
  if (!quote) return bad(res, "This plan has no price set", "PRICE_NOT_SET", 409);
  const result = await switchWorkspacePlan({ workspaceId: id, plan, students, quote, period: await currentPeriod(), fallbackFrom: w.planKey });
  if (result.changed) {
    await writeAudit({ workspaceId: id, actorUserId: actor(req), action: "platform.plan_changed", entity: "coaching_subscription", entityId: result.subscription.id,
      meta: { from: result.from, planKey: plan.key, students, amountBdt: quote.totalBdt }, ip: clientIp(req) });
  }
  res.json({ subscription: result.subscription, changed: result.changed, quote });
});

// POST /customers/:id/notes { body }
router.post(`${P}/customers/:id/notes`, requireAdmin, async (req, res): Promise<void> => {
  const id = parseId(req.params.id);
  const body = str(req.body?.body, 2000);
  if (!id) return bad(res, "Bad customer id", "BAD_ID", 400);
  if (!body) return bad(res, "Write something first", "EMPTY_NOTE");
  if (!(await workspaceExists(id))) { res.status(404).json({ error: "Customer not found", code: "NOT_FOUND" }); return; }
  const [note] = await db.insert(coachingPlatformNotesTable).values({ workspaceId: id, authorUserId: actor(req), body }).returning();
  res.status(201).json({ note });
});

router.delete(`${P}/customers/:id/notes/:noteId`, requireAdmin, async (req, res): Promise<void> => {
  const id = parseId(req.params.id);
  const noteId = parseId(req.params.noteId);
  if (!id || !noteId) return bad(res, "Bad id", "BAD_ID", 400);
  await db.delete(coachingPlatformNotesTable).where(and(eq(coachingPlatformNotesTable.id, noteId), eq(coachingPlatformNotesTable.workspaceId, id)));
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ subscription orders */

router.get(`${P}/orders`, requireAdmin, async (req, res): Promise<void> => {
  const status = str(req.query.status, 12);
  const q = str(req.query.q, 80);
  const limit = clampInt(req.query.limit, 100, 1, 300);
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const [list, totals] = await Promise.all([
    db.execute(sql`
      SELECT o.id, o.workspace_id AS "workspaceId", w.name AS "workspaceName", COALESCE(u.display_name, u.username) AS "ownerName",
             o.plan_key AS "planKey", o.amount, o.status, to_char(o.ordered_on,'YYYY-MM-DD') AS "orderedOn", to_char(o.paid_on,'YYYY-MM-DD') AS "paidOn",
             o.note, o.teacher_id AS "teacherId", t.full_name AS "teacherName",
             (CURRENT_DATE - o.ordered_on)::int AS "ageDays"
        FROM coaching_subscription_orders o
        JOIN coaching_workspaces w ON w.id = o.workspace_id
        LEFT JOIN users u ON u.id = w.owner_user_id
        LEFT JOIN coaching_teachers t ON t.id = o.teacher_id
       WHERE (${status === "" || status === "all"} OR o.status = ${status})
         AND (${q === ""} OR w.name ILIKE ${like} OR COALESCE(u.display_name, u.username) ILIKE ${like} OR o.plan_key ILIKE ${like})
       ORDER BY (o.status = 'pending') DESC, o.ordered_on DESC, o.id DESC LIMIT ${limit}`),
    db.execute(sql`
      SELECT status, count(*)::int AS n, COALESCE(sum(amount), 0)::int AS "amountBdt" FROM coaching_subscription_orders GROUP BY status`),
  ]);
  res.json({ orders: rows(list), totals: rows(totals) });
});

// POST /orders { workspaceId, planKey, amount?, teacherId?, note? } — amount defaults to the plan's price at the workspace's student count.
router.post(`${P}/orders`, requireAdmin, async (req, res): Promise<void> => {
  const workspaceId = parseId(req.body?.workspaceId);
  if (!workspaceId) return bad(res, "Choose a customer", "BAD_WORKSPACE");
  if (!(await workspaceExists(workspaceId))) { res.status(404).json({ error: "Customer not found", code: "NOT_FOUND" }); return; }
  const planKey = normalizePlanKey(str(req.body?.planKey, 40));
  if (!planKey) return bad(res, "Choose one of the Okas plans", "BAD_PLAN");
  const plan = pickPlan(await loadWorkspacePlans(workspaceId), planKey);
  let amount = req.body?.amount === undefined || req.body?.amount === "" ? null : Number(req.body.amount);
  if (amount === null) {
    const quote = plan ? okasPlanQuote(plan, await activeStudentCount(workspaceId)) : null;
    if (!quote) return bad(res, "This plan has no fixed price. Enter the agreed amount.", "AMOUNT_REQUIRED");
    amount = quote.totalBdt;
  }
  if (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000) return bad(res, "Amount must be a whole number of taka", "BAD_AMOUNT");
  const teacherId = req.body?.teacherId ? parseId(req.body.teacherId) : null;
  const note = str(req.body?.note, 300) || null;

  const r = await db.execute(sql`
    INSERT INTO coaching_subscription_orders (workspace_id, teacher_id, plan_key, amount, note)
    VALUES (${workspaceId}, ${teacherId}, ${planKey}, ${amount}, ${note})
    ON CONFLICT (workspace_id, COALESCE(teacher_id, 0), plan_key) WHERE status = 'pending' DO NOTHING RETURNING id`);
  const created = rows<{ id: number }>(r)[0]?.id;
  if (!created) { res.status(200).json({ duplicate: true }); return; }
  await writeAudit({ workspaceId, actorUserId: actor(req), action: "platform.order_created", entity: "coaching_subscription_order", entityId: created, meta: { planKey, amount }, ip: clientIp(req) });
  res.status(201).json({ id: created, duplicate: false, amount });
});

// PATCH /orders/:id { status: pending | paid | cancelled }
router.patch(`${P}/orders/:id`, requireAdmin, async (req, res): Promise<void> => {
  const id = parseId(req.params.id);
  const status = str(req.body?.status, 12);
  if (!id) return bad(res, "Bad order id", "BAD_ID", 400);
  if (!["pending", "paid", "cancelled"].includes(status)) return bad(res, "Unknown status", "BAD_STATUS");
  try {
    const r = await db.execute(sql`
      UPDATE coaching_subscription_orders
         SET status = ${status}, paid_on = CASE WHEN ${status} = 'paid' THEN CURRENT_DATE ELSE NULL END
       WHERE id = ${id} RETURNING id, workspace_id AS "workspaceId", plan_key AS "planKey", amount`);
    const o = rows<{ id: number; workspaceId: number; planKey: string; amount: number }>(r)[0];
    if (!o) { res.status(404).json({ error: "Order not found", code: "NOT_FOUND" }); return; }
    await writeAudit({ workspaceId: o.workspaceId, actorUserId: actor(req), action: `platform.order_${status}`, entity: "coaching_subscription_order", entityId: o.id, meta: { planKey: o.planKey, amount: o.amount }, ip: clientIp(req) });
    res.json({ ok: true });
  } catch (e) {
    // Re-opening an order that has a pending twin trips the unique index; say so instead of a 500.
    if ((e as { code?: string }).code === "23505") return bad(res, "This customer already has a pending order for that plan", "DUPLICATE_PENDING", 409);
    throw e;
  }
});

/* ------------------------------------------------------------------ bills + revenue */

router.get(`${P}/bills`, requireAdmin, async (req, res): Promise<void> => {
  const status = str(req.query.status, 8);
  const limit = clampInt(req.query.limit, 100, 1, 300);
  const r = await db.execute(sql`
    SELECT b.id, b.workspace_id AS "workspaceId", w.name AS "workspaceName", to_char(b.period_start,'YYYY-MM-DD') AS "periodStart",
           b.student_count AS "studentCount", b.total_bdt AS "totalBdt", b.status, to_char(b.due_on,'YYYY-MM-DD') AS "dueOn", b.paid_at AS "paidAt", b.note
      FROM coaching_bills b JOIN coaching_workspaces w ON w.id = b.workspace_id
     WHERE (${status === "" || status === "all"} OR b.status = ${status})
     ORDER BY (b.status = 'due') DESC, b.period_start DESC, b.id DESC LIMIT ${limit}`);
  res.json({ bills: rows(r) });
});

// PATCH /bills/:id { status: paid | due | void, note? }
router.patch(`${P}/bills/:id`, requireAdmin, async (req, res): Promise<void> => {
  const id = parseId(req.params.id);
  const status = str(req.body?.status, 8);
  if (!id) return bad(res, "Bad bill id", "BAD_ID", 400);
  if (!["paid", "due", "void"].includes(status)) return bad(res, "Unknown status", "BAD_STATUS");
  const note = str(req.body?.note, 500) || null;
  const [bill] = await db.update(coachingBillsTable)
    .set({ status, paidAt: status === "paid" ? new Date() : null, ...(note ? { note } : {}), updatedAt: new Date() })
    .where(eq(coachingBillsTable.id, id)).returning();
  if (!bill) { res.status(404).json({ error: "Bill not found", code: "NOT_FOUND" }); return; }
  await writeAudit({ workspaceId: bill.workspaceId, actorUserId: actor(req), action: `platform.bill_${status}`, entity: "coaching_bill", entityId: bill.id, meta: { totalBdt: bill.totalBdt }, ip: clientIp(req) });
  res.json({ bill });
});

router.get(`${P}/revenue`, requireAdmin, async (req, res): Promise<void> => {
  const months = clampInt(req.query.months, 12, 1, 36);
  const [series, top, byPlan] = await Promise.all([
    db.execute(sql`
      WITH m AS (
        SELECT to_char(x, 'YYYY-MM') AS ym FROM generate_series(
          date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka') - make_interval(months => ${months - 1}),
          date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka'), interval '1 month') x)
      SELECT m.ym AS month,
        COALESCE((SELECT sum(total_bdt) FROM coaching_bills WHERE status <> 'void' AND to_char(period_start,'YYYY-MM') = m.ym), 0)::int AS "billedBdt",
        COALESCE((SELECT sum(total_bdt) FROM coaching_bills WHERE status = 'paid'
                   AND to_char((paid_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka','YYYY-MM') = m.ym), 0)::int AS "billsCollectedBdt",
        COALESCE((SELECT sum(amount) FROM coaching_subscription_orders WHERE status = 'paid' AND to_char(paid_on,'YYYY-MM') = m.ym), 0)::int AS "ordersCollectedBdt",
        COALESCE((SELECT sum(total_bdt) FROM coaching_bills WHERE status = 'due' AND to_char(period_start,'YYYY-MM') = m.ym), 0)::int AS "outstandingBdt"
        FROM m ORDER BY m.ym`),
    db.execute(sql`
      SELECT w.id, w.name, COALESCE(u.display_name, u.username) AS "ownerName",
        COALESCE((SELECT sum(total_bdt) FROM coaching_bills WHERE workspace_id = w.id AND status = 'paid'), 0)::int
        + COALESCE((SELECT sum(amount) FROM coaching_subscription_orders WHERE workspace_id = w.id AND status = 'paid'), 0)::int AS "lifetimeBdt"
        FROM coaching_workspaces w LEFT JOIN users u ON u.id = w.owner_user_id ORDER BY "lifetimeBdt" DESC LIMIT 10`),
    db.execute(sql`
      SELECT w.plan_key AS "planKey", count(*)::int AS customers, COALESCE(sum(s.amount_bdt), 0)::int AS "mrrBdt"
        FROM coaching_workspaces w
        LEFT JOIN LATERAL (SELECT amount_bdt FROM coaching_subscriptions WHERE workspace_id = w.id AND status = 'active' ORDER BY id DESC LIMIT 1) s ON true
       WHERE w.status = 'active' GROUP BY w.plan_key ORDER BY "mrrBdt" DESC`),
  ]);
  const catalog = await loadWorkspacePlans(0);
  res.json({
    months,
    series: rows<Record<string, number>>(series).map((s) => ({ ...s, collectedBdt: Number(s.billsCollectedBdt) + Number(s.ordersCollectedBdt) })),
    topCustomers: rows(top),
    byPlan: rows<{ planKey: string }>(byPlan).map((p) => ({ ...p, planName: pickPlan(catalog, p.planKey)?.name ?? p.planKey })),
  });
});

/** CSV of every bill and order, newest first, so accounting can open it in a spreadsheet. Values that start with = + - @ are neutralised. */
router.get(`${P}/revenue.csv`, requireAdmin, async (_req, res): Promise<void> => {
  const r = await db.execute(sql`
    SELECT * FROM (
      SELECT 'bill' AS type, b.id, w.name AS customer, to_char(b.period_start,'YYYY-MM-DD') AS date, b.total_bdt AS amount, b.status,
             COALESCE(to_char((b.paid_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka','YYYY-MM-DD'), '') AS paid_on, COALESCE(b.note, '') AS note
        FROM coaching_bills b JOIN coaching_workspaces w ON w.id = b.workspace_id
      UNION ALL
      SELECT 'order', o.id, w.name, to_char(o.ordered_on,'YYYY-MM-DD'), o.amount, o.status, COALESCE(to_char(o.paid_on,'YYYY-MM-DD'), ''), COALESCE(o.plan_key || ' ' || COALESCE(o.note, ''), '')
        FROM coaching_subscription_orders o JOIN coaching_workspaces w ON w.id = o.workspace_id
    ) t ORDER BY date DESC, type, id DESC LIMIT 20000`);
  const cell = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["type", "id", "customer", "date", "amount_bdt", "status", "paid_on", "note"];
  const body = rows<Record<string, unknown>>(r).map((x) => [x.type, x.id, x.customer, x.date, x.amount, x.status, x.paid_on, x.note].map(cell).join(","));
  res.setHeader("Content-Disposition", 'attachment; filename="okas-revenue.csv"');
  res.type("text/csv; charset=utf-8").send([head.join(","), ...body].join("\n"));
});

/* ------------------------------------------------------------------ support + audit */

router.get(`${P}/support`, requireAdmin, async (req, res): Promise<void> => {
  const status = str(req.query.status, 10);
  const r = await db.execute(sql`
    SELECT t.id, t.workspace_id AS "workspaceId", w.name AS "workspaceName", t.subject, t.body, t.category, t.priority, t.status, t.resolution,
           t.created_at AS "createdAt", t.closed_at AS "closedAt"
      FROM coaching_support_tickets t JOIN coaching_workspaces w ON w.id = t.workspace_id
     WHERE (${status === "" || status === "all"} OR t.status = ${status})
     ORDER BY (t.status IN ('open','pending')) DESC, (t.priority = 'high') DESC, t.created_at DESC LIMIT 150`);
  res.json({ tickets: rows(r) });
});

// PATCH /support/:id { status: open | pending | closed, resolution? }
router.patch(`${P}/support/:id`, requireAdmin, async (req, res): Promise<void> => {
  const id = parseId(req.params.id);
  const status = str(req.body?.status, 10);
  if (!id) return bad(res, "Bad ticket id", "BAD_ID", 400);
  if (!["open", "pending", "closed"].includes(status)) return bad(res, "Unknown status", "BAD_STATUS");
  const resolution = str(req.body?.resolution, 1000) || null;
  const r = await db.execute(sql`
    UPDATE coaching_support_tickets
       SET status = ${status}, resolution = COALESCE(${resolution}, resolution), updated_at = NOW(),
           closed_by = CASE WHEN ${status} = 'closed' THEN ${actor(req)}::int ELSE NULL END,
           closed_at = CASE WHEN ${status} = 'closed' THEN NOW() ELSE NULL END
     WHERE id = ${id} RETURNING id, workspace_id AS "workspaceId"`);
  const t = rows<{ id: number; workspaceId: number }>(r)[0];
  if (!t) { res.status(404).json({ error: "Ticket not found", code: "NOT_FOUND" }); return; }
  await writeAudit({ workspaceId: t.workspaceId, actorUserId: actor(req), action: `platform.ticket_${status}`, entity: "coaching_support_ticket", entityId: t.id, meta: {}, ip: clientIp(req) });
  res.json({ ok: true });
});

router.get(`${P}/audit`, requireAdmin, async (req, res): Promise<void> => {
  const limit = clampInt(req.query.limit, 100, 1, 300);
  const only = str(req.query.scope, 10) === "platform";
  const r = await db.execute(sql`
    SELECT a.id, a.workspace_id AS "workspaceId", w.name AS "workspaceName", a.action, a.entity, a.entity_id AS "entityId", a.meta,
           COALESCE(u.display_name, u.username) AS actor, a.created_at AS "createdAt"
      FROM coaching_audit_log a
      LEFT JOIN coaching_workspaces w ON w.id = a.workspace_id
      LEFT JOIN users u ON u.id = a.actor_user_id
     WHERE (${!only} OR a.action LIKE 'platform.%')
     ORDER BY a.created_at DESC LIMIT ${limit}`);
  res.json({ events: rows(r), platformOnly: only });
});

export default router;
