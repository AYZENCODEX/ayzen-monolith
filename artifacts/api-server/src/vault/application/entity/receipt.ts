import type { EntityResult } from "./lifecycle";
import { computeEntityWorth, computeEntityBuyValue, computeEntityProfitPct, computeAge } from "../../../lib/entity-worth";
import { findVaultEntryByReceiptToken } from "../../infrastructure/repositories/entity-repository";
import { selectVaultEntriesForCreateReceiptLink, updateVaultEntriesForCreateReceiptLink, updateVaultEntriesForRevokeReceiptLink } from "../../infrastructure/repositories/entity-receipt-repository";
import { generateVaultReceiptToken, vaultReceiptLink } from "../../security/receipt-token";

/**
 * Public entity receipt link (mint / revoke / resolve). Extracted verbatim from
 * routes/vault.ts (VLT-GAP-01-D). Only the two public GET handlers' decision
 * logic is restated as `resolvePublicReceipt`; queries and formatting are the
 * moved helpers below.
 */

// ─── Public receipt link ──────────────────────────────────────────────────────
// One shareable, unauthenticated "PnL card" per Vault Entity — same idea as
// the Local Entity receipt (routes/local-accounts.ts) and the Finance
// ledger receipt (routes/finance.ts), but sourced from computeEntityWorth's
// aggregate across the entity + all linked platforms. Only "worth showing
// off" fields are exposed — no credentials, 2FA, backup codes, wallet
// addresses, or seed phrase, even though those are already encrypted at rest.
const isoDay = (v: unknown): string | null => { if (!v) return null; const d = new Date(v as string); return Number.isNaN(+d) ? null : d.toISOString().slice(0, 10); };
const numOrNull = (v: unknown): number | null => { const n = parseFloat(v as string); return Number.isFinite(n) ? n : null; };

/** Every linked account of the entity (main + X / Discord / Telegram + "other"), show-off fields only. */
function publicAccounts(entry: any) {
  const out: { platform: string; username: string | null; followers: string | null; age: string | null; createDate: string | null; worth: number | null; buyValue: number | null }[] = [];
  const add = (platform: string, username: unknown, followers: unknown, age: unknown, createDate: unknown, worth: unknown, buyValue: unknown) => {
    if (!username && !followers && !age && !createDate && numOrNull(worth) === null) return;
    out.push({
      platform, username: username ? String(username) : null, followers: followers ? String(followers) : null,
      age: age ? String(age) : (createDate ? computeAge(createDate as any) : null), createDate: isoDay(createDate),
      worth: numOrNull(worth), buyValue: numOrNull(buyValue),
    });
  };
  add("Main", entry.username, entry.followers, entry.age, entry.createDate, entry.currentValue, entry.currentBuyValue);
  add("X / Twitter", entry.twitterUsername, entry.twitterFollowers, entry.twitterAge, entry.twitterCreateDate, entry.twitterWorth, entry.twitterBuyValue);
  add("Discord", entry.discordUsername, entry.discordFollowers, entry.discordAge, entry.discordCreateDate, entry.discordWorth, entry.discordBuyValue);
  add("Telegram", entry.telegramUsername, entry.telegramFollowers, entry.telegramAge, entry.telegramCreateDate, entry.telegramWorth, entry.telegramBuyValue);
  try {
    const others = entry.otherAccounts ? JSON.parse(entry.otherAccounts) : [];
    if (Array.isArray(others)) for (const o of others) add(String(o?.platform || o?.name || "Other"), o?.username, o?.followers, o?.age, o?.createDate, o?.worth, o?.buyValue);
  } catch { /* ignore malformed json */ }
  return out;
}

function fmtPublicVaultReceipt(entry: any, issuedBy: string | null) {
  const worth = computeEntityWorth(entry);
  const buyValue = computeEntityBuyValue(entry);
  const roiPct = computeEntityProfitPct(entry);
  return {
    id: entry.id,
    entitySerial: entry.entitySerial,
    projectName: entry.projectName,
    category: entry.category,
    username: entry.username,
    followers: entry.followers,
    age: computeAge(entry.createDate),
    createDate: isoDay(entry.createDate),
    accounts: publicAccounts(entry),
    worth,
    buyValue,
    profit: buyValue > 0 ? worth - buyValue : null,
    roiPct,
    status: entry.status,
    score: entry.score,
    issuedBy,
    generatedAt: new Date().toISOString(),
  };
}

// POST /vault/:id/receipt — mint (or fetch the existing) public link
export async function createReceiptLink(userId: number, idParam: string | string[]): Promise<EntityResult> {
  const id = parseInt(Array.isArray(idParam) ? idParam[0] : idParam, 10);
  if (!Number.isFinite(id)) { return { status: 400, body: { error: "Invalid entity id" } }; }
  try {
    const [row] = await selectVaultEntriesForCreateReceiptLink(id, userId);
    if (!row) { return { status: 404, body: { error: "Vault entry not found" } }; }

    let token = row.receiptToken;
    if (!token) {
      for (let attempt = 0; attempt < 3 && !token; attempt++) {
        const candidate = generateVaultReceiptToken();
        try {
          const [updated] = await updateVaultEntriesForCreateReceiptLink(candidate, id);
          token = updated.receiptToken;
        } catch { /* unique collision — loop and retry */ }
      }
      if (!token) { return { status: 500, body: { error: "Could not generate a receipt link, please try again" } }; }
    }
    return { status: 200, body: { token, url: vaultReceiptLink("entity", token) } };
  } catch (err: any) {
    return { status: 500, body: { error: "Failed to create receipt link", detail: err?.message } };
  }
}

// DELETE /vault/:id/receipt — revoke the public link
export async function revokeReceiptLink(userId: number, idParam: string | string[]): Promise<EntityResult> {
  const id = parseInt(Array.isArray(idParam) ? idParam[0] : idParam, 10);
  if (!Number.isFinite(id)) { return { status: 400, body: { error: "Invalid entity id" } }; }
  const [row] = await updateVaultEntriesForRevokeReceiptLink(id, userId);
  if (!row) { return { status: 404, body: { error: "Vault entry not found" } }; }
  return { status: 200, body: { success: true } };
}

// Presentation spec for the public receipt PDF — moved verbatim from GET /vault/receipt/:token/pdf.
export function buildReceiptPdfSpec(r: ReturnType<typeof fmtPublicVaultReceipt>) {
  const displayName = r.projectName || r.entitySerial || `Vault Entity #${r.id}`;
  return {
    kicker: "Vault Entity Receipt",
    title: displayName,
    subtitle: [r.category, r.username ? `@${r.username}` : null].filter(Boolean).join(" · ") || r.entitySerial || undefined,
    avatarLetter: displayName,
    heroLabel: r.roiPct !== null ? "Profit & Loss" : "Total Worth",
    heroValue: r.roiPct !== null ? `${r.roiPct >= 0 ? "+" : ""}${r.roiPct.toFixed(1)}%` : `$${r.worth.toFixed(2)}`,
    heroPositive: r.roiPct !== null ? r.roiPct >= 0 : undefined,
    stats: [
      { label: "Username", value: r.username || "—" },
      { label: "Followers", value: r.followers ? String(r.followers) : "—" },
      { label: "Account Age", value: r.age ?? "—" },
      { label: "Total Worth", value: `$${r.worth.toFixed(2)}`, color: "#0f9d58" },
      { label: "Buy Value", value: `$${r.buyValue.toFixed(2)}` },
      { label: "Net Profit", value: r.profit !== null ? `${r.profit >= 0 ? "+" : ""}$${r.profit.toFixed(2)}` : "—", color: r.profit !== null ? (r.profit >= 0 ? "#0f9d58" : "#e4453a") : undefined },
      ...r.accounts.map((a) => ({
        label: `${a.platform}${a.username ? ` · @${a.username.replace(/^@/, "")}` : ""}`,
        value: [a.followers && `${a.followers} followers`, a.age && `age ${a.age}`, a.createDate && `created ${a.createDate}`, a.worth !== null && `$${a.worth.toFixed(2)}`].filter(Boolean).join(" · ") || "—",
      })),
    ],
    receiptId: r.id,
    issuedBy: r.issuedBy,
    filenamePrefix: "vault-entity",
  };
}

export interface PublicReceiptResult extends EntityResult { receipt?: ReturnType<typeof fmtPublicVaultReceipt> }

// GET /vault/receipt/:token and /pdf — token parsing, lookup and 400/404 decisions.
export async function resolvePublicReceipt(tokenParam: string | string[]): Promise<PublicReceiptResult> {
  const token = Array.isArray(tokenParam) ? tokenParam[0] : tokenParam;
  if (!token) return { status: 400, body: { error: "Missing token" } };
  const found = await findVaultEntryByReceiptToken(token);
  if (!found) return { status: 404, body: { error: "This receipt link is invalid or has been revoked." } };
  const receipt = fmtPublicVaultReceipt(found.entry, found.issuedBy);
  return { status: 200, body: receipt, receipt };
}
