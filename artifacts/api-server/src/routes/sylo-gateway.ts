import crypto from "node:crypto";
import { Router } from "express";
import { db, syloCreditOrdersTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { requireAuth, getRequestUser } from "../middlewares/auth";
import { getPricing, orderNo, approveOrder } from "./sylo-credit";

/**
 * Online checkout for AZN (CoinGate hosted page: crypto, auto-confirmed).
 *
 *   POST /sylo/credit/gateway/checkout   { aznAmount } -> { orderId, paymentUrl }; the user pays on the hosted page
 *   POST /sylo/credit/gateway/webhook    CoinGate callback; we never trust the body, we re-fetch the order with our token
 *
 * Needs COINGATE_API_TOKEN (and COINGATE_ENV=sandbox to test). Without it checkout answers 503 and the manual
 * bKash / Nagad / Binance flow keeps working. PUBLIC_API_URL / PUBLIC_APP_URL set the callback and return links.
 */
const router = Router();
const MAX_AZN = 1_000_000;
const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;
const api = () => (process.env["COINGATE_ENV"] === "sandbox" ? "https://api-sandbox.coingate.com/v2" : "https://api.coingate.com/v2");
const token = () => process.env["COINGATE_API_TOKEN"] ?? "";

router.post("/sylo/credit/gateway/checkout", requireAuth, async (req, res): Promise<void> => {
  const user = getRequestUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (!token()) { res.status(503).json({ error: "Online payment isn’t set up yet. Use bKash, Nagad or Binance below." }); return; }
  const pricing = await getPricing();
  const azn = round(Number((req.body ?? {}).aznAmount), 4);
  if (!Number.isFinite(azn) || azn < pricing.minAzn) { res.status(400).json({ error: `The minimum order is ${pricing.minAzn} AZN.` }); return; }
  if (azn > MAX_AZN) { res.status(400).json({ error: `The maximum order is ${MAX_AZN.toLocaleString("en-US")} AZN.` }); return; }

  const totalUsd = round(azn * pricing.priceUsd, 2);
  const no = orderNo();
  const [row] = await db.insert(syloCreditOrdersTable).values({
    orderNo: no, userId: user.userId, aznAmount: String(azn),
    unitPriceUsd: String(pricing.priceUsd), unitPriceBdt: String(pricing.priceBdt),
    totalUsd: String(totalUsd), totalBdt: String(round(azn * pricing.priceBdt, 2)),
    payKind: "coingate", payAccount: "CoinGate", referenceId: `new:${crypto.randomUUID()}`,
  }).returning();

  const host = `${req.protocol}://${req.get("host")}`;
  const apiUrl = (process.env["PUBLIC_API_URL"] ?? host).replace(/\/$/, "");
  const appUrl = (process.env["PUBLIC_APP_URL"] ?? "https://sylo.ayzen.tech").replace(/\/$/, "");
  try {
    const r = await fetch(`${api()}/orders`, {
      method: "POST",
      headers: { Authorization: `Token ${token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: no, price_amount: totalUsd, price_currency: "USD", receive_currency: "DO_NOT_CONVERT",
        title: `${azn} AZN`, description: `Sylo credit order ${no}`,
        callback_url: `${apiUrl}/api/sylo/credit/gateway/webhook`,
        success_url: `${appUrl}/vault/credit/orders/${row.id}`, cancel_url: `${appUrl}/vault/credit`,
      }),
    });
    const body = (await r.json().catch(() => ({}))) as { id?: number; payment_url?: string };
    if (!r.ok || !body.id || !body.payment_url) throw new Error(`gateway ${r.status}`);
    await db.update(syloCreditOrdersTable).set({ referenceId: `coingate:${body.id}`, updatedAt: new Date() }).where(eq(syloCreditOrdersTable.id, row.id));
    res.status(201).json({ orderId: row.id, paymentUrl: body.payment_url });
  } catch (err) {
    console.error("[sylo-gateway] checkout failed:", (err as Error).message);
    await db.update(syloCreditOrdersTable).set({ status: "rejected", adminNote: "Gateway error", updatedAt: new Date() }).where(eq(syloCreditOrdersTable.id, row.id));
    res.status(502).json({ error: "Couldn’t open the payment page. Nothing was charged. Try again." });
  }
});

router.post("/sylo/credit/gateway/webhook", async (req, res): Promise<void> => {
  res.json({ received: true });
  try {
    const no = String((req.body ?? {}).order_id ?? "");
    const cgId = String((req.body ?? {}).id ?? "");
    if (!no.startsWith("SYL-") || !cgId) return;
    const [o] = await db.select().from(syloCreditOrdersTable)
      .where(and(eq(syloCreditOrdersTable.orderNo, no), eq(syloCreditOrdersTable.payKind, "coingate"), eq(syloCreditOrdersTable.status, "pending")));
    if (!o || o.referenceId !== `coingate:${cgId}`) return;
    // Ask CoinGate directly: the callback body itself is never trusted.
    const r = await fetch(`${api()}/orders/${encodeURIComponent(cgId)}`, { headers: { Authorization: `Token ${token()}` } });
    const g = (await r.json().catch(() => ({}))) as { status?: string; order_id?: string; price_amount?: string | number };
    if (!r.ok || g.order_id !== no) return;
    if (g.status === "paid") {
      if (Math.abs(Number(g.price_amount) - Number(o.totalUsd)) > 0.01) return; // amount mismatch: leave pending for an admin
      await approveOrder(o.id, "Paid via CoinGate");
    } else if (["canceled", "expired", "invalid"].includes(g.status ?? "")) {
      await db.update(syloCreditOrdersTable).set({ status: "rejected", adminNote: `CoinGate: ${g.status}`, updatedAt: new Date() })
        .where(and(eq(syloCreditOrdersTable.id, o.id), eq(syloCreditOrdersTable.status, "pending")));
    }
  } catch (err) {
    console.error("[sylo-gateway] webhook error:", (err as Error).message);
  }
});

export default router;
