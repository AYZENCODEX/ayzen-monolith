import { Router } from "express";
import { db, creditsTable, creditTransactionsTable, settingsTable, subscriptionsTable, syloCreditOrdersTable, usersTable } from "@workspace/db";
import { and, desc, eq, gt, gte, ilike, or, sql } from "drizzle-orm";
import { broadcastEvent } from "./events";
import { requireAdmin, getRequestUser } from "../middlewares/auth";

/**
 * Sylo admin portal API (admin only). Orders and AZN price live in routes/sylo-credit.ts.
 *
 *   GET  /admin/sylo/stats             headline numbers
 *   GET  /admin/sylo/subscriptions     active Pro / Ultra subscribers
 *   GET  /admin/sylo/users?q=          find a user and see their AZN balance
 *   POST /admin/sylo/users/:id/azn     { amount, note } add (or remove with a negative amount) AZN
 *   GET  /admin/sylo/pay-to            where manual payments are sent
 *   PUT  /admin/sylo/pay-to
 */
const router = Router();
const num = (v: unknown) => (typeof v === "number" ? v : Number(v));
const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

router.get("/admin/sylo/stats", requireAdmin, async (_req, res): Promise<void> => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [[orders], [sales], [subs], [users], [bal]] = await Promise.all([
    db.select({ pending: sql<number>`count(*) filter (where ${syloCreditOrdersTable.status} = 'pending')::int` }).from(syloCreditOrdersTable),
    db.select({ azn: sql<number>`coalesce(sum(${syloCreditOrdersTable.aznAmount}),0)::float`, usd: sql<number>`coalesce(sum(${syloCreditOrdersTable.totalUsd}),0)::float`, n: sql<number>`count(*)::int` })
      .from(syloCreditOrdersTable).where(and(eq(syloCreditOrdersTable.status, "approved"), gte(syloCreditOrdersTable.createdAt, since))),
    db.select({ n: sql<number>`count(*)::int` }).from(subscriptionsTable)
      .where(and(eq(subscriptionsTable.status, "active"), sql`${subscriptionsTable.plan} in ('pro','ultra')`, gt(subscriptionsTable.expiresAt, new Date()))),
    db.select({ n: sql<number>`count(*)::int` }).from(usersTable),
    db.select({ azn: sql<number>`coalesce(sum(${creditsTable.aznBalance}),0)::float` }).from(creditsTable),
  ]);
  res.json({ pendingOrders: orders?.pending ?? 0, sales30d: { azn: sales?.azn ?? 0, usd: sales?.usd ?? 0, orders: sales?.n ?? 0 }, activeSubscribers: subs?.n ?? 0, users: users?.n ?? 0, aznInCirculation: bal?.azn ?? 0 });
});

router.get("/admin/sylo/subscriptions", requireAdmin, async (_req, res): Promise<void> => {
  const rows = await db.select({ userId: subscriptionsTable.userId, plan: subscriptionsTable.plan, status: subscriptionsTable.status, expiresAt: subscriptionsTable.expiresAt, username: usersTable.username, email: usersTable.email })
    .from(subscriptionsTable).leftJoin(usersTable, eq(usersTable.id, subscriptionsTable.userId))
    .where(sql`${subscriptionsTable.plan} <> 'free'`).orderBy(desc(subscriptionsTable.updatedAt)).limit(300);
  res.json({ subscriptions: rows });
});

router.get("/admin/sylo/users", requireAdmin, async (req, res): Promise<void> => {
  const q = typeof req.query["q"] === "string" ? req.query["q"].trim().slice(0, 64) : "";
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = await db.select({ id: usersTable.id, username: usersTable.username, email: usersTable.email, role: usersTable.role, status: usersTable.status, aznBalance: creditsTable.aznBalance, credits: creditsTable.balance })
    .from(usersTable).leftJoin(creditsTable, eq(creditsTable.userId, usersTable.id))
    .where(q ? or(ilike(usersTable.username, like), ilike(usersTable.email, like)) : undefined)
    .orderBy(desc(usersTable.id)).limit(50);
  res.json({ users: rows.map((r) => ({ ...r, aznBalance: Number(r.aznBalance ?? 0), credits: Number(r.credits ?? 0) })) });
});

router.post("/admin/sylo/users/:id/azn", requireAdmin, async (req, res): Promise<void> => {
  const admin = getRequestUser(req);
  const id = parseInt(String(req.params["id"]), 10);
  const amount = Math.round(num((req.body ?? {}).amount) * 10000) / 10000;
  const note = str((req.body ?? {}).note, 300);
  if (!Number.isSafeInteger(id) || !Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1_000_000) { res.status(400).json({ error: "Enter a non-zero AZN amount." }); return; }
  const [u] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.id, id));
  if (!u) { res.status(404).json({ error: "User not found." }); return; }
  await db.insert(creditsTable).values({ userId: id }).onConflictDoNothing();
  // A deduction can never push the balance below zero.
  const [row] = await db.update(creditsTable).set({ aznBalance: sql`${creditsTable.aznBalance} + ${amount}`, updatedAt: new Date() })
    .where(and(eq(creditsTable.userId, id), amount < 0 ? sql`${creditsTable.aznBalance} >= ${-amount}` : sql`true`))
    .returning({ aznBalance: creditsTable.aznBalance });
  if (!row) { res.status(409).json({ error: "That would take the balance below zero." }); return; }
  await db.insert(creditTransactionsTable).values({ userId: id, type: "sylo_admin_adjust", method: "admin", credits: 0, aznAmount: amount, status: "approved", approvedAt: new Date(), notes: `Admin ${admin?.userId ?? "?"}: ${note ?? "manual adjustment"}` });
  broadcastEvent("credits_updated", { userId: id, azn: amount });
  res.json({ ok: true, aznBalance: Number(row.aznBalance) });
});

router.get("/admin/sylo/pay-to", requireAdmin, async (_req, res): Promise<void> => {
  const [s] = await db.select().from(settingsTable).limit(1);
  res.json({ bkash: s?.bkashNumber ?? "", nagad: s?.nagadNumber ?? "", binance: s?.usdtAddress ?? "", network: s?.usdtNetwork ?? "TRC20" });
});

router.put("/admin/sylo/pay-to", requireAdmin, async (req, res): Promise<void> => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const set = { bkashNumber: str(b["bkash"], 40), nagadNumber: str(b["nagad"], 40), usdtAddress: str(b["binance"], 128), usdtNetwork: str(b["network"], 16) ?? "TRC20" };
  const [s] = await db.select({ id: settingsTable.id }).from(settingsTable).limit(1);
  if (s) await db.update(settingsTable).set(set).where(eq(settingsTable.id, s.id));
  else await db.insert(settingsTable).values(set);
  res.json({ ok: true });
});

export default router;
