import { asc, eq } from "drizzle-orm";
import { db, coachingPlanOverridesTable, coachingPlanTiersTable } from "@workspace/db";
import {
  OKAS_PLAN_CATALOG, normalizePlanKey, resolveOkasPlan,
  type OkasPlanOverride, type ResolvedOkasPlan,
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
