import { Router } from "express";
import { db, creditsTable, creditTransactionsTable, subscriptionsTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { broadcastEvent } from "./events";
import { requireAuth, getRequestUser } from "../middlewares/auth";
import { getPricing, getOrCreateCredits } from "./sylo-credit";

/**
 * Sylo subscriptions, priced in AZN (1 AZN = $0.01 by default, so $3 = 300 AZN).
 *
 *   GET  /sylo/subscription/plans   public price list (USD list price, "was" price, AZN price, savings)
 *   GET  /sylo/subscription         my current plan
 *   POST /sylo/subscription/buy     { plan: "pro" | "ultra", months: 1 | 6 | 12 }, paid from the AZN balance
 *
 * Buying the same plan while it is still active extends it; buying a different plan starts it today.
 */
const router = Router();

type PlanId = "pro" | "ultra";
interface Tier { usd: number; wasUsd: number | null }
const PLANS: Record<PlanId, { label: string; tiers: Record<number, Tier> }> = {
  pro: { label: "Pro", tiers: { 1: { usd: 3, wasUsd: null }, 6: { usd: 12, wasUsd: 18 }, 12: { usd: 25, wasUsd: 36 } } },
  ultra: { label: "Ultra", tiers: { 1: { usd: 6, wasUsd: null }, 6: { usd: 25, wasUsd: 36 }, 12: { usd: 50, wasUsd: 72 } } },
};
const DAY = 24 * 60 * 60 * 1000;

const azn = (usd: number, priceUsd: number) => Math.round(usd / priceUsd);

router.get("/sylo/subscription/plans", async (_req, res): Promise<void> => {
  const { priceUsd } = await getPricing();
  res.setHeader("Cache-Control", "public, max-age=60");
  res.json({
    aznPriceUsd: priceUsd,
    plans: (Object.keys(PLANS) as PlanId[]).map((id) => ({
      id, label: PLANS[id].label,
      tiers: Object.entries(PLANS[id].tiers).map(([months, t]) => ({
        months: Number(months), usd: t.usd, wasUsd: t.wasUsd,
        azn: azn(t.usd, priceUsd), wasAzn: t.wasUsd ? azn(t.wasUsd, priceUsd) : null,
        saveAzn: t.wasUsd ? azn(t.wasUsd - t.usd, priceUsd) : 0,
        perMonthAzn: Math.round(azn(t.usd, priceUsd) / Number(months)),
      })),
    })),
  });
});

router.get("/sylo/subscription", requireAuth, async (req, res): Promise<void> => {
  const user = getRequestUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  const [sub] = await db.select().from(subscriptionsTable).where(eq(subscriptionsTable.userId, user.userId));
  const active = !!sub && sub.status === "active" && (sub.isLifetime || !sub.expiresAt || sub.expiresAt.getTime() > Date.now());
  const credits = await getOrCreateCredits(user.userId);
  res.json({ plan: active ? sub!.plan : "free", expiresAt: active ? sub!.expiresAt : null, aznBalance: credits.aznBalance });
});

router.post("/sylo/subscription/buy", requireAuth, async (req, res): Promise<void> => {
  const user = getRequestUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { plan, months } = (req.body ?? {}) as { plan?: string; months?: number };
  const def = plan === "pro" || plan === "ultra" ? PLANS[plan] : undefined;
  const tier = def?.tiers[Number(months)];
  if (!def || !tier) { res.status(400).json({ error: "Choose Pro or Ultra for 1, 6 or 12 months." }); return; }

  const { priceUsd } = await getPricing();
  const cost = azn(tier.usd, priceUsd);
  await getOrCreateCredits(user.userId);

  const result = await db.transaction(async (tx) => {
    // Single atomic UPDATE ... WHERE balance >= cost, so two taps can't both pass a stale balance.
    const [paid] = await tx.update(creditsTable).set({ aznBalance: sql`${creditsTable.aznBalance} - ${cost}`, updatedAt: new Date() })
      .where(and(eq(creditsTable.userId, user.userId), sql`${creditsTable.aznBalance} >= ${cost}`))
      .returning({ aznBalance: creditsTable.aznBalance });
    if (!paid) return null;
    const [sub] = await tx.select().from(subscriptionsTable).where(eq(subscriptionsTable.userId, user.userId));
    const now = Date.now();
    const stillActive = !!sub && sub.status === "active" && sub.plan === plan && !!sub.expiresAt && sub.expiresAt.getTime() > now;
    const from = stillActive ? sub!.expiresAt!.getTime() : now;
    const expiresAt = new Date(from + Number(months) * 30 * DAY);
    if (sub) await tx.update(subscriptionsTable).set({ plan: plan!, status: "active", expiresAt, cancelledAt: null, updatedAt: new Date() }).where(eq(subscriptionsTable.userId, user.userId));
    else await tx.insert(subscriptionsTable).values({ userId: user.userId, plan: plan!, status: "active", expiresAt });
    await tx.insert(creditTransactionsTable).values({
      userId: user.userId, type: "azn_subscription", method: "system", credits: 0, aznAmount: -cost, status: "approved",
      notes: `${def.label} ${months} month${Number(months) > 1 ? "s" : ""} for ${cost} AZN`, approvedAt: new Date(),
    });
    return { expiresAt, balance: paid.aznBalance };
  });

  if (!result) {
    const fresh = await getOrCreateCredits(user.userId);
    res.status(402).json({ error: `You need ${cost} AZN and have ${Number(fresh.aznBalance).toFixed(2)}. Add AZN first.`, needAzn: cost });
    return;
  }
  broadcastEvent("subscription_updated", { userId: user.userId, plan });
  res.json({ ok: true, plan, months: Number(months), aznSpent: cost, expiresAt: result.expiresAt, aznBalance: result.balance });
});

export default router;
