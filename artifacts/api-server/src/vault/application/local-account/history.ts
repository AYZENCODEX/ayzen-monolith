import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { decryptRow, encryptField, decryptField } from "../../crypto/field-encryption";
import { LOCAL_SENSITIVE_FIELDS } from "../../domain/local-account";
import type { VaultOperationResult as UseCaseResult } from "../use-case-result";

/**
 * Local account per-field change history + follower tracking.
 * Mirrors the entity feature (vault_field_history / PATCH /vault/:id/field) for local_accounts.
 * Old/new values are encrypted at rest and only decrypted for the owner on read.
 */
type Kind = "text" | "num" | "date";
/** column → type. Only these can be changed one at a time or show up in history. */
const FIELDS: Record<string, { label: string; kind: Kind }> = {
  label: { label: "Label", kind: "text" }, username: { label: "Username", kind: "text" }, email: { label: "Email", kind: "text" },
  password: { label: "Password", kind: "text" }, recovery_email: { label: "Recovery email", kind: "text" },
  recovery_email_password: { label: "Recovery password", kind: "text" }, backup_codes: { label: "Backup codes", kind: "text" },
  twofa: { label: "2FA", kind: "text" }, recovery_email_twofa: { label: "Recovery 2FA", kind: "text" },
  followers: { label: "Followers", kind: "text" }, account_worth: { label: "Value", kind: "num" }, buy_price: { label: "Buy price", kind: "num" },
  account_create_date: { label: "Created", kind: "date" }, account_buy_date: { label: "Bought", kind: "date" }, account_last_login_date: { label: "Last login", kind: "date" },
  notes: { label: "Notes", kind: "text" },
  seller_name: { label: "Seller name", kind: "text" }, seller_connection: { label: "Seller connection", kind: "text" }, seller_platform: { label: "Seller platform", kind: "text" },
  seller_price: { label: "Seller price", kind: "num" }, seller_date: { label: "Purchase date", kind: "date" }, seller_social: { label: "Seller social", kind: "text" }, seller_phone: { label: "Seller phone", kind: "text" },
};
const SENSITIVE = new Set<string>(LOCAL_SENSITIVE_FIELDS);
const show = (kind: Kind, v: unknown): string | null => {
  if (v === null || v === undefined || v === "") return null;
  if (kind === "date") { const d = new Date(v as string); return Number.isNaN(d.getTime()) ? String(v) : d.toISOString().slice(0, 10); }
  return String(v);
};

async function log(userId: number, id: number, field: string, oldV: string | null, newV: string | null) {
  await db.execute(sql`INSERT INTO local_field_history (local_account_id, user_id, field, old_value, new_value)
    VALUES (${id}, ${userId}, ${field}, ${encryptField(oldV)}, ${encryptField(newV)})`);
}

/** Row as the owner sees it (secrets decrypted). */
export async function loadLocalRow(userId: number, id: number): Promise<Record<string, unknown> | null> {
  const r = await db.execute(sql`SELECT * FROM local_accounts WHERE id = ${id} AND user_id = ${userId} LIMIT 1`);
  const row = r.rows[0] as Record<string, unknown> | undefined;
  return row ? (decryptRow(row as any, LOCAL_SENSITIVE_FIELDS as any) as Record<string, unknown>) : null;
}

/** After a full PUT: record every field whose value changed. Never throws. */
export async function recordLocalDiff(userId: number, id: number, before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  if (!before || !after) return;
  try {
    for (const [col, { kind }] of Object.entries(FIELDS)) {
      if (!(col in after)) continue;
      const a = show(kind, before[col]); const b = show(kind, after[col]);
      if (a !== b) await log(userId, id, col, a, b);
    }
  } catch (err) { console.error("local field history diff failed:", err); }
}

// PATCH /local-accounts/:id/field — { field, value }
export async function updateLocalField(userId: number, idParam: unknown, body: { field?: string; value?: unknown }): Promise<UseCaseResult> {
  const id = Number(idParam); const f = body.field ? FIELDS[body.field] : undefined;
  if (!Number.isInteger(id) || !body.field || !f) return { status: 400, body: { error: "Unknown or non-editable field" } };
  const before = await loadLocalRow(userId, id);
  if (!before) return { status: 404, body: { error: "Account not found" } };
  let stored: unknown;
  const raw = body.value === "" || body.value === undefined ? null : body.value;
  if (f.kind === "num") { if (raw === null) stored = 0; else { const n = Number(raw); if (!Number.isFinite(n)) return { status: 400, body: { error: `${f.label} must be a number` } }; stored = n; } }
  else if (f.kind === "date") { if (raw === null) stored = null; else { const d = new Date(String(raw)); if (Number.isNaN(d.getTime())) return { status: 400, body: { error: "Invalid date" } }; stored = d.toISOString(); } }
  else stored = raw === null ? null : (SENSITIVE.has(body.field) ? encryptField(String(raw)) : String(raw));
  try {
    const r = await db.execute(sql`UPDATE local_accounts SET ${sql.raw(body.field)} = ${stored}, updated_at = NOW() WHERE id = ${id} AND user_id = ${userId} RETURNING *`);
    const row = r.rows[0] as Record<string, unknown> | undefined;
    if (!row) return { status: 404, body: { error: "Account not found" } };
    const out = decryptRow(row as any, LOCAL_SENSITIVE_FIELDS as any) as Record<string, unknown>;
    await log(userId, id, body.field, show(f.kind, before[body.field]), show(f.kind, out[body.field]));
    return { status: 200, body: out };
  } catch (err: any) { return { status: 500, body: { error: "Unable to update field", detail: err?.message } }; }
}

// GET /local-accounts/:id/field-history[?field=]
export async function listLocalFieldHistory(userId: number, idParam: unknown, query: Record<string, unknown>): Promise<UseCaseResult> {
  const id = Number(idParam); const field = typeof query.field === "string" ? query.field : null;
  try {
    const own = await db.execute(sql`SELECT 1 FROM local_accounts WHERE id = ${id} AND user_id = ${userId}`);
    if (!own.rows.length) return { status: 404, body: { error: "Account not found" } };
    const r = field
      ? await db.execute(sql`SELECT * FROM local_field_history WHERE local_account_id = ${id} AND user_id = ${userId} AND field = ${field} ORDER BY changed_at DESC, id DESC LIMIT 500`)
      : await db.execute(sql`SELECT * FROM local_field_history WHERE local_account_id = ${id} AND user_id = ${userId} ORDER BY changed_at DESC, id DESC LIMIT 500`);
    return { status: 200, body: (r.rows as any[]).map((h) => ({
      id: h.id, field: h.field, fieldLabel: FIELDS[h.field]?.label ?? h.field,
      oldValue: decryptField(h.old_value), newValue: decryptField(h.new_value), changedAt: new Date(h.changed_at).toISOString(),
    })) };
  } catch (err: any) { return { status: 500, body: { error: "Unable to load field history", detail: err?.message } }; }
}

// POST /local-accounts/:id/followers — { value, mode: "add" | "set", note?, label? }
export async function saveLocalFollowers(userId: number, idParam: unknown, body: { value?: unknown; mode?: unknown; note?: unknown; label?: unknown }): Promise<UseCaseResult> {
  const id = Number(idParam); const amount = Number(body.value);
  if (!Number.isInteger(id) || !Number.isFinite(amount)) return { status: 400, body: { error: "Valid follower count required" } };
  try {
    const cur = await db.execute(sql`SELECT followers FROM local_accounts WHERE id = ${id} AND user_id = ${userId}`);
    if (!cur.rows.length) return { status: 404, body: { error: "Account not found" } };
    const before = Number.parseFloat(String((cur.rows[0] as any).followers ?? "").replace(/[^\d.-]/g, "")) || 0;
    const followers = Math.max(0, Math.round(body.mode === "add" ? before + amount : amount));
    await db.execute(sql`UPDATE local_accounts SET followers = ${String(followers)}, updated_at = NOW() WHERE id = ${id} AND user_id = ${userId}`);
    const h = await db.execute(sql`INSERT INTO value_history (user_id, source_type, source_id, target, label, metric, value, buy_value, note)
      VALUES (${userId}, 'local', ${id}, 'account', ${String(body.label || "Account")}, 'follower', ${followers}, 0, ${body.note ? String(body.note) : null}) RETURNING *`);
    await log(userId, id, "followers", String(before), String(followers));
    return { status: 201, body: { followers, history: h.rows[0] } };
  } catch (err: any) { return { status: 500, body: { error: "Unable to save follower count", detail: err?.message } }; }
}
