/**
 * routes/entry-receipts.ts — public receipt links for KYC and Game accounts.
 *
 *   POST   /kyc-entries/:id/receipt            mint (or fetch) the link         (owner)
 *   DELETE /kyc-entries/:id/receipt            revoke the link                   (owner)
 *   GET    /kyc-entries/receipt/:token(/pdf)   public payload / PDF              (token = auth)
 *   …same four for /game-entries
 *
 * Possession-is-auth, like the Local / Entity receipts: the public payload carries only the
 * "worth showing" facts — never passwords, 2FA, backup codes, e-mail, NID or the holder's name.
 * Registered before the KYC / game routers so "/receipt/:token" is not read as "/:id/…".
 */
import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { requireAuth, pepDecisionObserver } from "../middlewares/auth";
import { requirePublicAudit } from "../lib/policy/pep/middleware";
import { streamFantasticReceiptPdf, type FantasticReceiptConfig } from "../lib/receipt-theme";
import { generateVaultReceiptToken, vaultReceiptLink } from "../vault/security/receipt-token";
import { calcAgeLabel } from "../vault/domain/local-account-values";

const router = Router();

type Kind = "kyc" | "game";
const TABLE: Record<Kind, string> = { kyc: "kyc_entries", game: "game_entries" };

const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const date = (v: unknown): string | null => { if (!v) return null; const d = new Date(v as string); return Number.isNaN(+d) ? null : d.toISOString().slice(0, 10); };
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signed = (n: number) => `${n >= 0 ? "+" : "-"}${usd(Math.abs(n))}`;
const GREEN = "#0f9d58"; const RED = "#e4453a";

function parseJson<T>(raw: unknown, fallback: T): T {
  try { const v = typeof raw === "string" ? JSON.parse(raw) : raw; return (v ?? fallback) as T; } catch { return fallback; }
}

/** KYC → country, exchange, age, worth, balance. */
export function buildKycReceipt(row: any, issuedBy: string | null): FantasticReceiptConfig & { generatedAt: string } {
  const worth = num(row.account_worth);
  const buy = num(row.account_buy_price ?? row.buy_price);
  const profit = buy > 0 ? worth - buy : null;
  const roi = buy > 0 ? ((worth - buy) / buy) * 100 : null;
  const bals = parseJson<{ asset: string; amount?: string; usd?: string }[]>(row.balances, []);
  const balTotal = bals.reduce((n, b) => n + num(b.usd), 0);
  const stats: FantasticReceiptConfig["stats"] = [
    { label: "Exchange / platform", value: row.platform || row.category || "—" },
    { label: "Country", value: row.location || "—" },
    { label: "Account age", value: calcAgeLabel(row.account_create_date) ?? "—" },
    { label: "Created", value: date(row.account_create_date) ?? "—" },
    { label: "Bought", value: date(row.account_buy_date ?? row.buy_date) ?? "—" },
    { label: "Followers", value: row.followers ? String(row.followers) : "—" },
    ...bals.filter((b) => b.asset).slice(0, 12).map((b) => ({ label: `Balance · ${b.asset}`, value: [b.amount && `${b.amount} tokens`, b.usd && `$${b.usd}`].filter(Boolean).join(" · ") || "—" })),
    ...(bals.length ? [{ label: "Balance total", value: usd(balTotal), color: GREEN }] : []),
    { label: "Current worth", value: usd(worth), color: GREEN },
    { label: "Buy price", value: usd(buy) },
    { label: "Net profit", value: profit !== null ? signed(profit) : "—", color: profit !== null ? (profit >= 0 ? GREEN : RED) : undefined },
  ];
  const title = [row.platform, row.category].filter(Boolean).join(" · ") || `KYC #${row.id}`;
  return {
    kicker: "KYC Account Receipt", title, subtitle: [row.location, calcAgeLabel(row.account_create_date)].filter(Boolean).join(" · ") || undefined,
    avatarLetter: title, heroLabel: roi !== null ? "Profit & Loss" : "Account Worth",
    heroValue: roi !== null ? `${roi >= 0 ? "+" : ""}${roi.toFixed(1)}%` : usd(worth), heroPositive: roi !== null ? roi >= 0 : undefined,
    stats, receiptId: row.id, issuedBy, filenamePrefix: "kyc", generatedAt: new Date().toISOString(),
  };
}

/** Game → the account's in-game details. */
export function buildGameReceipt(row: any, issuedBy: string | null): FantasticReceiptConfig & { generatedAt: string } {
  const gi = parseJson<Record<string, string>>(row.game_info, {});
  const tags: string[] = Array.isArray(row.tags) ? row.tags : parseJson<string[]>(row.tags, []);
  const inv = num(gi.inventoryValue);
  const pick = (label: string, value: unknown) => ({ label, value: value ? String(value) : "—" });
  const stats: FantasticReceiptConfig["stats"] = [
    pick("Game", row.category), pick("Username", row.username ? `@${row.username}` : ""),
    pick("Rank", row.rank), pick("Level", row.level), pick("Account age", row.account_age),
    pick("Server / region", gi.region), pick("Hours played", gi.hours),
    pick("Characters", gi.characters), pick("Weapons", gi.weapons), pick("Skins", gi.skins), pick("Other items", gi.items),
    ...(inv > 0 ? [{ label: "Inventory value", value: usd(inv), color: GREEN }] : []),
    pick("Added", date(row.created_at)),
  ];
  const title = row.username ? `${row.category} · @${row.username}` : `${row.category} account`;
  return {
    kicker: "Game Account Receipt", title, subtitle: [row.rank, row.level && `Lv ${row.level}`].filter(Boolean).join(" · ") || undefined,
    avatarLetter: title, heroLabel: inv > 0 ? "Inventory value" : "Rank", heroValue: inv > 0 ? usd(inv) : (row.rank || row.category || "—"),
    heroPositive: undefined, stats, notes: tags.length ? tags.map((t) => `#${t}`).join("  ") : undefined,
    receiptId: row.id, issuedBy, filenamePrefix: "game", generatedAt: new Date().toISOString(),
  };
}

const BUILD: Record<Kind, (row: any, by: string | null) => FantasticReceiptConfig & { generatedAt: string }> = { kyc: buildKycReceipt, game: buildGameReceipt };

function mount(kind: Kind, seg: string): void {
  const table = TABLE[kind];

  router.post(`/${seg}/:id/receipt`, requireAuth, async (req, res): Promise<void> => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
    try {
      const own = await db.execute(sql`SELECT receipt_token FROM ${sql.raw(table)} WHERE id = ${id} AND user_id = ${req.user!.userId}`);
      const row = (own.rows as any[])[0];
      if (!row) { res.status(404).json({ error: "Not found" }); return; }
      let token: string | null = row.receipt_token ?? null;
      for (let i = 0; i < 3 && !token; i++) {
        try {
          const r = await db.execute(sql`UPDATE ${sql.raw(table)} SET receipt_token = ${generateVaultReceiptToken()} WHERE id = ${id} AND user_id = ${req.user!.userId} RETURNING receipt_token`);
          token = (r.rows as any[])[0]?.receipt_token ?? null;
        } catch { /* unique collision — retry */ }
      }
      if (!token) { res.status(500).json({ error: "Could not generate a receipt link, please try again" }); return; }
      res.json({ token, url: vaultReceiptLink(kind, token) });
    } catch { res.status(500).json({ error: "Could not create the receipt link" }); }
  });

  router.delete(`/${seg}/:id/receipt`, requireAuth, async (req, res): Promise<void> => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
    try {
      const r = await db.execute(sql`UPDATE ${sql.raw(table)} SET receipt_token = NULL WHERE id = ${id} AND user_id = ${req.user!.userId} RETURNING id`);
      if (!(r.rows as any[]).length) { res.status(404).json({ error: "Not found" }); return; }
      res.json({ success: true });
    } catch { res.status(500).json({ error: "Could not revoke the receipt link" }); }
  });

  const resolve = async (token: string) => {
    const r = await db.execute(sql`SELECT t.*, u.username AS owner_username FROM ${sql.raw(table)} t JOIN users u ON u.id = t.user_id WHERE t.receipt_token = ${token} LIMIT 1`);
    const row = (r.rows as any[])[0];
    return row ? BUILD[kind](row, row.owner_username ?? null) : null;
  };

  router.get(`/${seg}/receipt/:token`, requirePublicAudit(`${kind}_receipt.view`, { onDecision: pepDecisionObserver }), async (req, res): Promise<void> => {
    try {
      const spec = await resolve(String(req.params.token || ""));
      if (!spec) { res.status(404).json({ error: "This receipt link is invalid or has been revoked." }); return; }
      res.json(spec);
    } catch { res.status(500).json({ error: "Could not load the receipt" }); }
  });

  router.get(`/${seg}/receipt/:token/pdf`, requirePublicAudit(`${kind}_receipt.pdf`, { onDecision: pepDecisionObserver }), async (req, res): Promise<void> => {
    try {
      const spec = await resolve(String(req.params.token || ""));
      if (!spec) { res.status(404).json({ error: "This receipt link is invalid or has been revoked." }); return; }
      streamFantasticReceiptPdf(res, spec);
    } catch { if (!res.headersSent) res.status(500).json({ error: "Could not build the PDF" }); }
  });
}

mount("kyc", "kyc-entries");
mount("game", "game-entries");

export default router;
