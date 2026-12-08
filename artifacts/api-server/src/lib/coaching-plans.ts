import { and, asc, desc, eq, sql } from "drizzle-orm";
import {
  db, coachingPlanOverridesTable, coachingPlanTiersTable, coachingSubscriptionsTable, coachingWorkspacesTable,
} from "@workspace/db";
import {
  OKAS_PLAN_CATALOG, normalizePlanKey, resolveOkasPlan,
  type OkasPlanOverride, type OkasQuote, type ResolvedOkasPlan,
} from "@ayzen/coaching-core";

/**
 * The one reader of "which plans exist and what do they cost for this workspace".
 *
 * Shape comes from the code catalog (entitlements, tagline, family); price and capacity come
 * from coaching_plan_tiers, then the workspace's coaching_plan_overrides row wins. Every route
 * (subscription, bills, messaging, console) goes through here, so a plan can never read two ways.
 */
export async function loadWorkspacePlans(workspaceId: number): Promise<ResolvedOkasPlan[]> {
  const [tiers, overrides] = await Promise.all([
    db.select().from(coachingPlanTiersTable).orderBy(asc(coachingPlanTiersTable.sortOrder))
      .catch(() => [] as (typeof coachingPlanTiersTable.$inferSelect)[]),
    db.select().from(coachingPlanOverridesTable).where(eq(coachingPlanOverridesTable.workspaceId, workspaceId))
      .catch(() => [] as (typeof coachingPlanOverridesTable.$inferSelect)[]),
  ]);
  const overrideBy = new Map<string, OkasPlanOverride>(
    overrides.map((o) => [o.planKey, { priceBdt: o.priceBdt, studentLimit: o.studentLimit }]),
  );
  const tierBy = new Map(tiers.map((t) => [t.key, t]));

  const plans: ResolvedOkasPlan[] = [];
  for (const base of OKAS_PLAN_CATALOG) {
    const tier = tierBy.get(base.key);
    if (tier && tier.active !== "true") continue;
    // Catalog is the default; the tier row (editable without a deploy) overrides price/capacity, then the workspace override.
    const resolved = resolveOkasPlan(base.key, overrideBy.get(base.key) ?? null);
    if (!resolved) continue;
    if (tier && !overrideBy.get(base.key)?.priceBdt && tier.priceBdt != null) resolved.priceBdt = tier.priceBdt;
    if (tier && !overrideBy.get(base.key)?.studentLimit && tier.studentLimit != null) resolved.studentLimit = tier.studentLimit;
    plans.push(resolved);
  }
  return plans.sort((a, b) => a.sortOrder - b.sortOrder);
}

/** The plan a stored key refers to, tolerating retired keys. */
export function pickPlan(plans: ResolvedOkasPlan[], key: string | null | undefined): ResolvedOkasPlan | null {
  const k = normalizePlanKey(key);
  return k ? plans.find((p) => p.key === k) ?? null : null;
}

/** Current month window in Asia/Dhaka — the trading day the teacher actually lives in. */
export async function currentPeriod(): Promise<{ start: string; end: string }> {
  const r = await db.execute(sql`
    SELECT to_char(date_trunc('month', (now() AT TIME ZONE 'Asia/Dhaka'))::date, 'YYYY-MM-DD') AS start,
           to_char((date_trunc('month', (now() AT TIME ZONE 'Asia/Dhaka')) + interval '1 month - 1 day')::date, 'YYYY-MM-DD') AS end
  `);
  const row = (r.rows ?? [])[0] as { start: string; end: string };
  return { start: row.start, end: row.end };
}

/** Distinct students holding at least one active enrollment. */
export async function activeStudentCount(workspaceId: number): Promise<number> {
  const r = await db.execute(sql`
    SELECT count(DISTINCT e.student_id)::int AS n
    FROM coaching_enrollments e
    JOIN coaching_batches b ON b.id = e.batch_id
    WHERE e.workspace_id = ${workspaceId}::int AND e.status = 'active' AND b.archived_at IS NULL
  `);
  return Number((r.rows ?? [{ n: 0 }])[0]?.n ?? 0);
}

/**
 * Put a workspace on `plan`. The ONE implementation, used by the owner's Subscription screen and the platform admin.
 * Locks the workspace row so two concurrent switches cannot leave two active subscriptions, and does nothing when the
 * workspace is already on that plan for this period.
 */
export async function switchWorkspacePlan(args: {
  workspaceId: number; plan: ResolvedOkasPlan; students: number; quote: OkasQuote;
  period: { start: string; end: string }; fallbackFrom: string;
}) {
  const { workspaceId, plan, students, quote, period } = args;
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM coaching_workspaces WHERE id = ${workspaceId}::int FOR UPDATE`);
    const [live] = await tx.select().from(coachingSubscriptionsTable)
      .where(and(eq(coachingSubscriptionsTable.workspaceId, workspaceId), eq(coachingSubscriptionsTable.status, "active")))
      .orderBy(desc(coachingSubscriptionsTable.id)).limit(1);
    if (live && live.planKey === plan.key && live.periodStart === period.start) {
      return { subscription: live, changed: false as const, from: live.planKey };
    }
    const now = new Date();
    await tx.update(coachingSubscriptionsTable)
      .set({ status: "superseded", updatedAt: now })
      .where(and(eq(coachingSubscriptionsTable.workspaceId, workspaceId), eq(coachingSubscriptionsTable.status, "active")));
    const [created] = await tx.insert(coachingSubscriptionsTable).values({
      workspaceId, planKey: plan.key, status: "active",
      periodStart: period.start, periodEnd: period.end, studentsBilled: students, amountBdt: quote.totalBdt,
    }).returning();
    await tx.update(coachingWorkspacesTable).set({ planKey: plan.key, updatedAt: now })
      .where(eq(coachingWorkspacesTable.id, workspaceId));
    return { subscription: created, changed: true as const, from: live?.planKey ?? args.fallbackFrom };
  });
}
