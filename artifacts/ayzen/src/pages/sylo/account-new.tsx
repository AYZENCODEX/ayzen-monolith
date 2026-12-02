/**
 * pages/sylo/account-new.tsx — /vault/account/:section/new
 * and /vault/kyc/data/new  (Data entity)
 *
 * Create-as-a-page for Entity, Local, KYC, Game and KYC Data entities. Mobile
 * first: grouped tabs (platform → Main/Info/Recovery), Back/Next, a sticky Cancel / Save bar, no modal. Fields come
 * from the same config/fields/* definitions as the existing dialogs and every
 * kind posts the exact payload its dialog posts, so the API sees no difference.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Link, Redirect, useLocation, useParams } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import type { FieldDef } from "@/config/types";
import { ENTITY_FIELDS } from "@/config/fields/entity-create";
import { KYC_FIELDS } from "@/config/fields/kyc-create";
import { LOCAL_ACCOUNT_FIELDS } from "@/config/fields/local-account-create";
import { GAME_FIELDS } from "@/config/fields/game-create";
import { KYC_DATA_FIELDS } from "@/config/fields/kyc-data-create";
import { KYC_CATEGORIES } from "@/config/vault-kyc";
import { GAME_CATEGORIES } from "@/config/vault-game";
import { GAME_INFO_FIELDS, parseGameInfo, gameInfoJson } from "@/config/game-info";
import { LOCAL_ACCOUNT_DEFAULT_CATEGORIES, getLocalAccountPlatformMeta } from "@/config/vault-local";
import { useAuth } from "@/hooks/use-auth";
import { ImapSmtpForm, type EmailAccount } from "@/components/mail/imap-smtp-form";
import { accountPath, isAccountSection, type AccountSection } from "@/lib/sylo-routes";

type Values = Record<string, any>;
interface Section { mail?: boolean; others?: boolean; balances?: boolean; group: string; sub?: string; title?: string; note?: string; fields: FieldDef[]; chips?: { key: string; options: string[]; required?: boolean } }
interface Kind {
  eyebrow: string; title: string; sub: string; cta: string; listLabel: string; listHref: string; tone: string;
  sections: Section[]; initial: Values;
  submit: (v: Values, key: string) => Promise<unknown>;
  validate?: (v: Values) => string | null;
  invalidate: string[];
}

const pick = (src: FieldDef[], f: (x: FieldDef) => boolean) => src.filter(f);
const only = (src: FieldDef[], keys: string[]) => keys.map((k) => src.find((f) => f.key === k)).filter(Boolean) as FieldDef[];
const blank = (fields: FieldDef[]) => Object.fromEntries(fields.map((f) => [f.key, f.type === "toggle" ? false : ""]));

/* ── Entity ──────────────────────────────────────────────────────────── */
const ENTITY_HEAD: FieldDef[] = [
  { key: "projectName", label: "Entity name", type: "text", placeholder: "Protocol / Project name", required: true },
  { key: "score", label: "Score (0–10)", type: "number", placeholder: "5" },
  { key: "tags", label: "Tags (comma separated)", type: "text", placeholder: "priority, airdrop" },
];
const SUB_LABEL: Record<string, string> = { main: "Main", info: "Info", recovery: "Recovery" };
/** Split a platform's fields into Main / Info / Recovery sections (empty ones dropped). */
const split = (group: string, fields: FieldDef[], note?: string): Section[] =>
  ["main", "info", "recovery"]
    .map((sub) => ({ group, sub: SUB_LABEL[sub], note, fields: fields.filter((f) => f.subtab === sub) }))
    .filter((x) => x.fields.length);
const platform = (tab: string) => pick(ENTITY_FIELDS, (f) => f.tab === tab);
const EMAIL_FIELDS = only(ENTITY_FIELDS, ["email", "emailPassword", "email2fa", "emailBackupCode", "emailRecovery", "emailRecoveryPassword", "recovery2fa", "recoveryBackupCode"]);
/** Where the entity was bought from. */
const SELLER_FIELDS: FieldDef[] = [
  { key: "sellerName", label: "Seller name", type: "text", placeholder: "Who sold it" },
  { key: "sellerConnection", label: "Connection", type: "text", placeholder: "How you reached them (friend, group, referral…)" },
  { key: "sellerPlatform", label: "Platform", type: "text", placeholder: "Where you bought it (Telegram, marketplace…)" },
  { key: "sellerAddress", label: "Address", type: "text", placeholder: "Their profile link, handle or wallet" },
];
/** Local account: who sold it, how you know them, what you paid and when. */
const LOCAL_SELLER_FIELDS: FieldDef[] = [
  { key: "seller_name", label: "Seller name", type: "text", placeholder: "Who sold it" },
  { key: "seller_connection", label: "Connection", type: "text", placeholder: "How you reached them (friend, group, referral…)" },
  { key: "seller_platform", label: "Platform", type: "text", placeholder: "Where you bought it (Telegram, marketplace…)" },
  { key: "seller_price", label: "Price ($)", type: "number", placeholder: "What you paid", pairKey: "sp" },
  { key: "seller_date", label: "Date purchased", type: "date", pairKey: "sp" },
  { key: "seller_social", label: "Social username or link", type: "text", placeholder: "@handle or https://…" },
  { key: "seller_phone", label: "Phone number", type: "text", placeholder: "+880…" },
];
const MAX_BAL = 30;
type Bal = { asset: string; amount: string; usd: string; _k?: string };
const parseBals = (raw: unknown): Bal[] => {
  try { const a = typeof raw === "string" ? JSON.parse(raw) : raw; return Array.isArray(a) ? a.map((o) => ({ asset: String(o.asset ?? ""), amount: String(o.amount ?? ""), usd: String(o.usd ?? ""), _k: newKey() })) : []; } catch { return []; }
};
const balsJson = (list: unknown) => JSON.stringify(((list ?? []) as Bal[]).filter((b) => b.asset.trim()).slice(0, MAX_BAL).map(({ _k, ...b }) => b));
const MAX_OTHER = 10;
const OTHER_BLANK = { platform: "", username: "", password: "", email: "", metric: "", age: "", worth: "" };
type OtherAcc = typeof OTHER_BLANK & { banned?: boolean; _k?: string };
const parseOthers = (raw: unknown): OtherAcc[] => {
  try { const a = typeof raw === "string" ? JSON.parse(raw) : raw; return Array.isArray(a) ? a.map((o) => ({ ...OTHER_BLANK, ...o, _k: newKey() })) : []; } catch { return []; }
};
/** Mail is not a platform account: it gets its own group, laid out like a platform (Main · Recovery · Info · Server). */
const MAIL_GROUP = "Mail server";
const ENTITY_SECTIONS: Section[] = [
  { group: "Entity", fields: ENTITY_HEAD },
  { group: MAIL_GROUP, sub: "Main", fields: only(ENTITY_FIELDS, ["email", "emailPassword", "email2fa", "emailBackupCode"]) },
  { group: MAIL_GROUP, sub: "Recovery", fields: only(ENTITY_FIELDS, ["emailRecovery", "emailRecoveryPassword", "recovery2fa", "recoveryBackupCode"]) },
  { group: MAIL_GROUP, sub: "Info", fields: only(ENTITY_FIELDS, ["lastLoginAt", "buyDate", "createDate", "currentBuyValue", "currentValue", "followers"]) },
  { group: MAIL_GROUP, sub: "IMAP / SMTP", mail: true, note: "IMAP / SMTP", fields: [] },
  ...split("Twitter", platform("twitter")),
  ...split("Discord", platform("discord")),
  ...split("Telegram", platform("telegram")),
  { group: "Other", sub: "Accounts", note: `up to ${MAX_OTHER}`, others: true, fields: [] },
  { group: "Seller", note: "where it was bought", fields: SELLER_FIELDS },
  { group: "Wallet", fields: only(ENTITY_FIELDS, ["walletAddresses", "backupCodes"]) },
];
void EMAIL_FIELDS;
/** Platform mail inputs mirror into the Email group so the mail only has to be typed once. */
const MAIL_SYNC: Record<string, string> = Object.assign({},
  Object.fromEntries(["twitter", "discord"].flatMap((p) => [
    [`${p}Email`, "email"], [`${p}EmailPassword`, "emailPassword"], [`${p}Email2fa`, "email2fa"], [`${p}EmailBackupCode`, "emailBackupCode"],
    [`${p}EmailRecovery`, "emailRecovery"], [`${p}EmailRecoveryPassword`, "emailRecoveryPassword"], [`${p}Recovery2fa`, "recovery2fa"], [`${p}RecoveryBackupCode`, "recoveryBackupCode"],
  ])),
  { telegramLinkedEmail: "email", telegramLinkedEmailPassword: "emailPassword", telegramEmail2fa: "email2fa", telegramEmailBackupCode: "emailBackupCode", telegramRecovery2fa: "recovery2fa", telegramRecoveryBackupCode: "recoveryBackupCode" },
);
const newKey = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/* ── KYC ─────────────────────────────────────────────────────────────── */
const kycOf = (tab: string, subtab: string) => pick(KYC_FIELDS, (f) => f.tab === tab && f.subtab === subtab);

const KINDS: Record<AccountSection | "kyc-data", Kind> = {
  entity: {
    eyebrow: "Entity · Add", title: "Add entity", sub: "Name it, then fill each platform’s credentials.", cta: "Save entity",
    listLabel: "Entity", listHref: accountPath("entity", "management"), tone: "brass",
    sections: ENTITY_SECTIONS,
    initial: { ...blank(ENTITY_SECTIONS.flatMap((s) => s.fields)), score: "5", otherAccounts: [] },
    validate: (v) => (v.projectName?.trim() ? null : "Entity name is required."),
    submit: (v, key) => {
      const payload: Values = { projectName: v.projectName.trim() };
      for (const f of ENTITY_SECTIONS.flatMap((s) => s.fields)) {
        if (["projectName", "score", "tags", "walletAddresses", "backupCodes"].includes(f.key)) continue;
        if (v[f.key] !== "" && v[f.key] != null) payload[f.key] = f.type === "number" ? Number(v[f.key]) : v[f.key];
      }
      const lines = (s: string) => String(s).split("\n").map((x) => x.trim()).filter(Boolean);
      const others = ((v.otherAccounts ?? []) as OtherAcc[]).filter((o) => o.platform.trim()).slice(0, MAX_OTHER).map(({ _k, ...o }) => o);
      if (others.length) payload.otherAccounts = JSON.stringify(others);
      if (v.walletAddresses) payload.walletAddresses = lines(v.walletAddresses);
      if (v.backupCodes) payload.backupCodes = lines(v.backupCodes);
      payload.tags = String(v.tags ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const sc = Number(v.score);
      payload.score = Number.isFinite(sc) ? Math.max(0, Math.min(10, Math.round(sc))) : 5;
      return customFetch("/api/vault", { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify(payload) });
    },
    invalidate: ["/api/vault"],
  },
  local: {
    eyebrow: "Local · Add", title: "Add account", sub: "Pick a platform, then add credentials, dates and value.", cta: "Save account",
    listLabel: "Local accounts", listHref: accountPath("local", "management"), tone: "patina",
    sections: [
      { group: "Platform", fields: [{ key: "followers", label: "Metric", type: "text", placeholder: "e.g. 1200" }], chips: { key: "category", options: LOCAL_ACCOUNT_DEFAULT_CATEGORIES.map((c) => c.name), required: true } },
      { group: "Account", sub: "Main", fields: only(LOCAL_ACCOUNT_FIELDS, ["username", "password", "email", "twofa"]) },
      { group: "Account", sub: "Info", fields: only(LOCAL_ACCOUNT_FIELDS, ["label", "account_create_date", "account_buy_date", "account_last_login_date"]) },
      { group: "Account", sub: "Mail server", mail: true, note: "IMAP / SMTP", fields: [] },
      { group: "Account", sub: "Recovery", note: "optional", fields: only(LOCAL_ACCOUNT_FIELDS, ["recovery_email", "recovery_email_password", "recovery_email_twofa", "backup_codes"]) },
      { group: "Value", fields: pick(LOCAL_ACCOUNT_FIELDS, (f) => f.tab === "value") },
      { group: "Seller", note: "where it was bought", fields: LOCAL_SELLER_FIELDS },
    ],
    initial: { category: "", ...blank(LOCAL_ACCOUNT_FIELDS), ...blank(LOCAL_SELLER_FIELDS), followers: "", notes: "", score: "5" },
    validate: (v) => (v.category ? null : "Pick a platform."),
    submit: (v) => customFetch("/api/local-accounts", {
      method: "POST",
      body: JSON.stringify({
        category: v.category, label: v.label || null, username: v.username || null, email: v.email || null,
        password: v.password || null, recoveryEmail: v.recovery_email || null,
        recoveryEmailPassword: v.recovery_email_password || null, backupCodes: v.backup_codes || null,
        twofa: v.twofa || null, recoveryEmailTwofa: v.recovery_email_twofa || null, followers: v.followers || null,
        accountWorth: Number(v.account_worth) || 0, buyPrice: Number(v.buy_price) || 0,
        accountCreateDate: v.account_create_date || null, accountBuyDate: v.account_buy_date || null,
        accountLastLoginDate: v.account_last_login_date || null, notes: v.notes || null,
        sellerName: v.seller_name || null, sellerConnection: v.seller_connection || null, sellerPlatform: v.seller_platform || null,
        sellerPrice: v.seller_price === "" || v.seller_price == null ? null : Number(v.seller_price), sellerDate: v.seller_date || null,
        sellerSocial: v.seller_social || null, sellerPhone: v.seller_phone || null,
        score: Math.max(0, Math.min(10, Math.round(Number(v.score) || 5))),
      }),
    }),
    invalidate: ["/api/local-accounts"],
  },
  kyc: {
    eyebrow: "KYC · Add", title: "Add KYC entry", sub: "Pick the exchange, then account details and seller.", cta: "Save entry",
    listLabel: "KYC entries", listHref: accountPath("kyc", "management"), tone: "copper",
    sections: [
      { group: "Exchange", fields: [], chips: { key: "category", options: KYC_CATEGORIES.map((c) => c.name), required: true } },
      ...split("Account", kycOf("account", "main").concat(kycOf("account", "info"), kycOf("account", "recovery"))),
      { group: "Account", sub: "Mail server", mail: true, note: "IMAP / SMTP", fields: [] },
      { group: "Balance", note: "what the account holds", balances: true, fields: [] },
      { group: "Seller", fields: kycOf("kyc", "seller") },
    ],
    initial: { category: "", ...blank(KYC_FIELDS), dataEntityId: null, paid: false, balances: [] },
    validate: (v) => (v.category ? null : "Pick an exchange."),
    submit: (v) => customFetch("/api/kyc-entries", { method: "POST", body: JSON.stringify({ ...v, balances: balsJson(v.balances) }) }),
    invalidate: ["/api/kyc-entries"],
  },
  game: {
    eyebrow: "Game · Add", title: "Add game account", sub: "Pick the platform, then account, email and info.", cta: "Save account",
    listLabel: "Game accounts", listHref: accountPath("game", "management"), tone: "slate",
    sections: [
      { group: "Platform", fields: [], chips: { key: "category", options: GAME_CATEGORIES.map((c) => c.name), required: true } },
      { group: "Account", fields: pick(GAME_FIELDS, (f) => f.tab === "account") },
      { group: "Email", sub: "Details", fields: pick(GAME_FIELDS, (f) => f.tab === "email") },
      { group: "Email", sub: "Mail server", mail: true, note: "IMAP / SMTP", fields: [] },
      { group: "Info", fields: pick(GAME_FIELDS, (f) => f.tab === "info" && f.key !== "tags").concat({ key: "tags", label: "Tags (comma separated)", type: "text", placeholder: "inventory, prime" }) },
      { group: "Game info", note: "weapons, skins, rank…", fields: GAME_INFO_FIELDS },
    ],
    initial: { category: "", ...blank(GAME_FIELDS), ...blank(GAME_INFO_FIELDS), tags: "" },
    validate: (v) => (v.category ? null : "Pick a platform."),
    submit: (v) => customFetch("/api/game-entries", {
      method: "POST",
      body: JSON.stringify({ ...v, tags: String(v.tags ?? "").split(",").map((s) => s.trim()).filter(Boolean), gameInfo: gameInfoJson(v) }),
    }),
    invalidate: ["/api/game-entries"],
  },
  "kyc-data": {
    eyebrow: "KYC · Data entity · Add", title: "Add data entity", sub: "Identity details a KYC entry can link to.", cta: "Save data entity",
    listLabel: "Data entity", listHref: "/vault/kyc/data/overview", tone: "copper",
    sections: [
      { group: "Identity", fields: pick(KYC_DATA_FIELDS, (f) => f.type !== "image" && f.key !== "notes") },
      { group: "Photos", note: "image URLs", fields: pick(KYC_DATA_FIELDS, (f) => f.type === "image").map((f) => ({ ...f, type: "text" as const, placeholder: "https://…" })) },
      { group: "Notes", fields: pick(KYC_DATA_FIELDS, (f) => f.key === "notes") },
    ],
    initial: blank(KYC_DATA_FIELDS),
    submit: (v) => customFetch("/api/kyc-data-entities", { method: "POST", body: JSON.stringify(v) }),
    invalidate: ["/api/kyc-data-entities"],
  },
};

/* ── Rendering ───────────────────────────────────────────────────────── */
function Field({ f, value, onChange, error }: { f: FieldDef; value: any; onChange: (v: any) => void; error?: boolean }) {
  const id = `f-${f.key}`;
  const common = { id, value: value ?? "", placeholder: f.placeholder, "aria-invalid": error || undefined } as const;
  let input: ReactNode;
  if (f.type === "textarea") input = <textarea {...common} rows={f.rows ?? 3} onChange={(e) => onChange(e.target.value)} />;
  else if (f.type === "toggle") {
    return (
      <div className="row" style={{ padding: "12px 0" }}>
        <div className="g"><b style={{ fontWeight: 500 }}>{f.label}</b></div>
        <button type="button" role="switch" aria-checked={!!value} aria-label={f.label} className={`tgl ${value ? "on" : ""}`} onClick={() => onChange(!value)}><i /></button>
      </div>
    );
  } else {
    const type = f.type === "password" ? "password" : f.type === "number" ? "number" : f.type === "date" ? "date" : "text";
    input = <input {...common} type={type} step={f.type === "number" ? "any" : undefined} autoComplete="off" onChange={(e) => onChange(e.target.value)} />;
  }
  return (
    <div className={`fld ${error ? "bad" : ""}`}>
      <label htmlFor={id}>{f.label}{f.required && <span className="req">*</span>}</label>
      <div className={`in ${f.type === "textarea" ? "ta" : ""}`} style={{ color: "var(--tx)" }}>{input}</div>
    </div>
  );
}

/** IMAP / SMTP for the record's email address. Saves straight to /api/email-accounts, the same path as Mail Hub. */
function MailServer({ email }: { email: string }) {
  const { token } = useAuth() as any;
  const addr = String(email ?? "").trim();
  const q = useQuery({ queryKey: ["sylo", "email-accounts"], queryFn: () => customFetch<EmailAccount[]>("/api/email-accounts"), enabled: !!addr });
  if (!addr) return <p className="hint" style={{ margin: 0 }}>Add the account’s email in the Main tab first, then set its IMAP / SMTP here.</p>;
  if (q.isPending) return <div role="status">Loading…</div>;
  const existing = (q.data ?? []).find((a) => a.emailAddress.toLowerCase() === addr.toLowerCase()) ?? null;
  return (
    <>
      <p className="hint" style={{ margin: "0 0 12px" }}>Mail server for <b>{addr}</b>. {existing ? "Already configured. Edit below." : "Not configured yet."} Saved right away, no need to press Save changes.</p>
      <ImapSmtpForm emailAddress={addr} existingAccount={existing} token={token} onSaved={() => void q.refetch()} onDeleted={() => void q.refetch()} />
    </>
  );
}

function Fields({ fields, values, set }: { fields: FieldDef[]; values: Values; set: (k: string, v: any) => void }) {
  const out: ReactNode[] = [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    const next = fields[i + 1];
    if (f.pairKey && next?.pairKey === f.pairKey) {
      out.push(
        <div className="two" key={f.key}>
          <Field f={f} value={values[f.key]} onChange={(v) => set(f.key, v)} />
          <Field f={next} value={values[next.key]} onChange={(v) => set(next.key, v)} />
        </div>,
      );
      i++;
    } else out.push(<Field key={f.key} f={f} value={values[f.key]} onChange={(v) => set(f.key, v)} />);
  }
  return <>{out}</>;
}


/** Balances held on a KYC account: asset / token, how many, and what that is worth in $. */
function Balances({ list, onChange }: { list: Bal[]; onChange: (next: Bal[]) => void }) {
  const upd = (i: number, k: keyof Bal, v: string) => onChange(list.map((o, j) => (j === i ? { ...o, [k]: v } : o)));
  const total = list.reduce((n, b) => n + (Number(b.usd) || 0), 0);
  const f = (i: number, k: "asset" | "amount" | "usd", label: string, type = "text", ph = "") => (
    <div className="fld">
      <label htmlFor={`bal-${i}-${k}`}>{label}</label>
      <div className="in" style={{ color: "var(--tx)" }}>
        <input id={`bal-${i}-${k}`} type={type} inputMode={type === "number" ? "decimal" : undefined} placeholder={ph} autoComplete="off" value={list[i][k]} onChange={(e) => upd(i, k, e.target.value)} />
      </div>
    </div>
  );
  return (
    <>
      {list.length === 0 && <p className="hint" style={{ margin: "0 0 12px" }}>No balance yet. Add each coin / token (or USD) the account holds, how many, and its value in $.</p>}
      {list.map((b, i) => (
        <div key={b._k ?? i} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <div className="row" style={{ padding: "0 0 8px", border: 0 }}>
            <div className="g"><b>Balance {i + 1}</b></div>
            <button type="button" className="btn sm g" onClick={() => onChange(list.filter((_, j) => j !== i))}>Remove</button>
          </div>
          {f(i, "asset", "Asset / token *", "text", "USDT, BTC, USD…")}
          <div className="two">{f(i, "amount", "Amount (tokens)", "number", "0")}{f(i, "usd", "Value ($)", "number", "0")}</div>
        </div>
      ))}
      <button type="button" className="btn" disabled={list.length >= MAX_BAL} onClick={() => onChange([...list, { asset: "", amount: "", usd: "", _k: newKey() }])}>+ Add balance</button>
      {list.length > 0 && <p className="hint" style={{ margin: "12px 0 0" }}>Total: ${total.toLocaleString(undefined, { maximumFractionDigits: 2 })}</p>}
    </>
  );
}

/** Up to 10 free-form accounts (Instagram, GitHub, exchange…), each with its own platform + credentials. */
function OtherAccounts({ list, onChange }: { list: OtherAcc[]; onChange: (next: OtherAcc[]) => void }) {
  const upd = (i: number, k: keyof typeof OTHER_BLANK, v: string) => onChange(list.map((o, j) => (j === i ? { ...o, [k]: v } : o)));
  const field = (i: number, k: keyof typeof OTHER_BLANK, label: string, type = "text") => (
    <div className="fld">
      <label htmlFor={`oa-${i}-${k}`}>{label}</label>
      <div className="in" style={{ color: "var(--tx)" }}>
        <input id={`oa-${i}-${k}`} type={type} autoComplete="off" value={list[i][k] ?? ""} onChange={(e) => upd(i, k, e.target.value)} />
      </div>
    </div>
  );
  return (
    <>
      {list.length === 0 && <p className="hint" style={{ margin: "0 0 12px" }}>No other accounts yet. Add Instagram, GitHub, an exchange… up to {MAX_OTHER}.</p>}
      {list.map((o, i) => (
        <div key={o._k ?? i} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <div className="row" style={{ padding: "0 0 8px", border: 0 }}>
            <div className="g"><b>Account {i + 1}</b></div>
            <button type="button" className="btn sm g" onClick={() => onChange(list.filter((_, j) => j !== i))}>Remove</button>
          </div>
          {field(i, "platform", "Platform *")}
          <div className="two">{field(i, "username", "Username")}{field(i, "password", "Password", "password")}</div>
          {field(i, "email", "Email")}
          <div className="two">{field(i, "metric", "Followers / metric")}{field(i, "age", "Age")}</div>
          {field(i, "worth", "Worth ($)", "number")}
        </div>
      ))}
      <button type="button" className="btn" disabled={list.length >= MAX_OTHER} onClick={() => onChange([...list, { ...OTHER_BLANK, _k: newKey() }])}>
        + Add account ({list.length}/{MAX_OTHER})
      </button>
    </>
  );
}

/* ── Edit ────────────────────────────────────────────────────────────── */
const dateOnly = (v: unknown) => (v ? String(v).slice(0, 10) : "");
const listOf = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string" && v.trim().startsWith("[")) { try { const a = JSON.parse(v); if (Array.isArray(a)) return a.map(String); } catch { /* not JSON */ } }
  return typeof v === "string" && v ? v.split(/[\n,]/).map((x) => x.trim()).filter(Boolean) : [];
};
/** Form values for a stored record: blanks, then every known key from the record (dates trimmed to YYYY-MM-DD). */
function valuesFrom(fields: FieldDef[], rec: Values, base: Values = {}): Values {
  const out: Values = { ...blank(fields), ...base };
  for (const f of fields) {
    const v = rec[f.key];
    if (v === undefined || v === null) continue;
    out[f.key] = f.type === "date" ? dateOnly(v) : f.type === "toggle" ? !!v : f.type === "number" ? String(v) : v;
  }
  return out;
}

const ENTITY_EDIT_SECTIONS: Section[] = [
  { group: "Entity", fields: ENTITY_HEAD },
  ...split(MAIL_GROUP, pick(ENTITY_FIELDS, (f) => f.tab === "account" && ["main", "info", "recovery"].includes(f.subtab ?? ""))),
  { group: MAIL_GROUP, sub: "IMAP / SMTP", mail: true, note: "IMAP / SMTP", fields: [] },
  ...split("Twitter", platform("twitter")),
  ...split("Discord", platform("discord")),
  ...split("Telegram", platform("telegram")),
  { group: "Other", sub: "Accounts", note: `up to ${MAX_OTHER}`, others: true, fields: [] },
  { group: "Seller", note: "where it was bought", fields: SELLER_FIELDS },
  { group: "Wallet", fields: only(ENTITY_FIELDS, ["walletAddresses", "backupCodes"]) },
];

function editKind(key: AccountSection, id: string, rec: Values): Kind {
  const base = KINDS[key];
  const common = { ...base, eyebrow: base.eyebrow.replace("Add", "Edit"), cta: "Save changes", listHref: `${accountPath(key, "management")}` };
  if (key === "entity") {
    const fields = ENTITY_EDIT_SECTIONS.flatMap((x) => x.fields);
    const initial = valuesFrom(fields, rec, { score: rec.score ?? 5 });
    initial.tags = listOf(rec.tags).join(", ");
  const gi = parseGameInfo(rec.game_info ?? rec.gameInfo);
  for (const f of GAME_INFO_FIELDS) initial[f.key] = gi[f.key.slice(3)] ?? "";
    initial.walletAddresses = listOf(rec.walletAddresses).join("\n");
    initial.backupCodes = listOf(rec.backupCodes).join("\n");
    initial.otherAccounts = parseOthers(rec.otherAccounts);
    return {
      ...common, title: "Edit entity", sub: "Change any platform. Only the fields you edit are saved.", sections: ENTITY_EDIT_SECTIONS, initial,
      validate: KINDS.entity.validate,
      submit: (v) => {
        const payload: Values = { projectName: v.projectName.trim() };
        for (const f of fields) {
          if (["projectName", "score", "tags", "walletAddresses", "backupCodes"].includes(f.key)) continue;
          if (v[f.key] === undefined) continue;
          payload[f.key] = f.type === "number" ? (v[f.key] === "" ? undefined : Number(v[f.key])) : v[f.key];
        }
        const lines = (x: string) => String(x ?? "").split("\n").map((y) => y.trim()).filter(Boolean);
        payload.walletAddresses = lines(v.walletAddresses);
        payload.backupCodes = lines(v.backupCodes);
        payload.otherAccounts = JSON.stringify(((v.otherAccounts ?? []) as OtherAcc[]).filter((o) => o.platform.trim()).slice(0, MAX_OTHER).map(({ _k, ...o }) => o));
        payload.tags = String(v.tags ?? "").split(",").map((x) => x.trim()).filter(Boolean);
        const sc = Number(v.score);
        payload.score = Number.isFinite(sc) ? Math.max(0, Math.min(10, Math.round(sc))) : 5;
        return customFetch(`/api/vault/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
      },
      invalidate: ["/api/vault", "sylo"],
    };
  }
  const fields = base.sections.flatMap((x) => x.fields);
  if (key === "local") {
    const initial = valuesFrom(fields, rec, { category: rec.category ?? "", followers: rec.followers ?? "", notes: rec.notes ?? "", score: rec.score ?? 5 });
    initial.account_worth = rec.account_worth != null ? String(rec.account_worth) : "";
    initial.buy_price = rec.buy_price != null ? String(rec.buy_price) : "";
    return {
      ...common, title: "Edit account", sub: "Update credentials, dates or value.", initial,
      submit: (v) => customFetch(`/api/local-accounts/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          category: v.category, label: v.label || null, username: v.username || null, email: v.email || null,
          password: v.password || null, recoveryEmail: v.recovery_email || null,
          recoveryEmailPassword: v.recovery_email_password || null, backupCodes: v.backup_codes || null,
          twofa: v.twofa || null, recoveryEmailTwofa: v.recovery_email_twofa || null, followers: v.followers || null,
          accountWorth: Number(v.account_worth) || 0, buyPrice: Number(v.buy_price) || 0,
          accountCreateDate: v.account_create_date || null, accountBuyDate: v.account_buy_date || null,
          accountLastLoginDate: v.account_last_login_date || null, notes: v.notes || null,
        sellerName: v.seller_name || null, sellerConnection: v.seller_connection || null, sellerPlatform: v.seller_platform || null,
        sellerPrice: v.seller_price === "" || v.seller_price == null ? null : Number(v.seller_price), sellerDate: v.seller_date || null,
        sellerSocial: v.seller_social || null, sellerPhone: v.seller_phone || null,
          score: Math.max(0, Math.min(10, Math.round(Number(v.score) || 5))),
        }),
      }),
      invalidate: ["/api/local-accounts", "sylo"],
    };
  }
  if (key === "kyc") {
    return {
      ...common, title: "Edit KYC entry", sub: "Update account details or seller.", initial: valuesFrom(fields, rec, { category: rec.category ?? "", dataEntityId: rec.dataEntityId ?? null, paid: !!rec.paid, balances: parseBals(rec.balances) }),
      submit: (v) => customFetch(`/api/kyc-entries/${id}`, { method: "PUT", body: JSON.stringify({ ...v, balances: balsJson(v.balances) }) }),
      invalidate: ["/api/kyc-entries", "sylo"],
    };
  }
  const initial = valuesFrom(fields, rec, { category: rec.category ?? "" });
  initial.tags = listOf(rec.tags).join(", ");
  return {
    ...common, title: "Edit game account", sub: "Update account, email or info.", initial,
    submit: (v) => customFetch(`/api/game-entries/${id}`, {
      method: "PUT", body: JSON.stringify({ ...v, tags: String(v.tags ?? "").split(",").map((x) => x.trim()).filter(Boolean), gameInfo: gameInfoJson(v) }),
    }),
    invalidate: ["/api/game-entries", "sylo"],
  };
}

const ONE: Record<AccountSection, (id: string) => string> = {
  entity: (id) => `/api/vault/${id}`, local: (id) => `/api/local-accounts/${id}`,
  kyc: (id) => `/api/kyc-entries/${id}`, game: (id) => `/api/game-entries/${id}`,
};

/** /vault/account/:section/:id/edit — the same grouped form as Add, filled from the saved record. */
export function SyloAccountEdit() {
  const params = useParams<{ section?: string; id?: string }>();
  const section = isAccountSection(params.section) ? params.section : undefined;
  const id = params.id ?? "";
  const q = useQuery({
    queryKey: ["sylo", "edit", section, id], enabled: !!section && /^\d+$/.test(id), staleTime: 0, gcTime: 0,
    queryFn: () => customFetch<Values>(ONE[section!](id)),
  });
  if (!section || !/^\d+$/.test(id)) return <Redirect to="/vault" />;
  const back = accountPath(section, "management");
  if (q.isPending) return <div className="stack" role="status"><Link href={back} className="back">‹ Back</Link><div className="card"><div className="body">Loading…</div></div></div>;
  if (q.error || !q.data) return <div className="stack"><Link href={back} className="back">‹ Back</Link><div className="note" role="alert"><b>Couldn’t load this record.</b></div></div>;
  const rec = (q.data as Values).entry ?? q.data;
  return <Form key={id} kindKey={section} kindObj={editKind(section, id, rec)} />;
}

export default function SyloAccountNew({ kindOverride }: { kindOverride?: "kyc-data" }) {
  const params = useParams<{ section?: string }>();
  const kindKey = kindOverride ?? (isAccountSection(params.section) ? params.section : undefined);
  if (!kindKey) return <Redirect to="/vault" />;
  return <Form kindKey={kindKey} />;
}

function Form({ kindKey, kindObj }: { kindKey: AccountSection | "kyc-data"; kindObj?: Kind }) {
  const kind = kindObj ?? KINDS[kindKey];
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [values, setValues] = useState<Values>(kind.initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idem = useRef(newKey());
  const [step, setStep] = useState(0);
  const set = useMemo(() => (k: string, v: any) => setValues((p) => {
    const next = { ...p, [k]: v };
    // Mirror platform mail → Email group unless the user already typed something different there.
    const t = kindKey === "entity" ? MAIL_SYNC[k] : undefined;
    if (t && (p[t] === "" || p[t] == null || p[t] === p[k])) next[t] = v;
    return next;
  }), [kindKey]);
  const secs = kind.sections;
  const cur = secs[step];
  const groups = useMemo(() => Array.from(new Set(secs.map((x) => x.group))), [secs]);
  const subs = secs.map((x, i) => ({ x, i })).filter((o) => o.x.group === cur.group);
  const filled = (list: Section[]) => list.reduce((n, sec) => {
    let c = sec.fields.filter((f) => f.type !== "toggle" && String(values[f.key] ?? "").trim() !== "" && !(f.key === "score" && values[f.key] === "5")).length;
    if (sec.chips && values[sec.chips.key]) c++;
    if (sec.balances) c += ((values.balances ?? []) as Bal[]).length;
    if (sec.others) c += ((values.otherAccounts ?? []) as OtherAcc[]).length;
    return n + c;
  }, 0);
  const dots = (i: number) => {
    const sec = secs[i];
    return sec.fields.some((f) => f.required && !String(values[f.key] ?? "").trim()) || (sec.chips?.required && !values[sec.chips.key]);
  };

  const save = async () => {
    const problem = kind.validate?.(values) ?? null;
    if (problem) { setError(problem); const j = secs.findIndex((_, i) => dots(i)); setStep(j >= 0 ? j : 0); return; }
    setError(null);
    setSaving(true);
    try {
      await kind.submit(values, idem.current);
      await Promise.all(kind.invalidate.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast({ title: kindObj ? "Changes saved" : "Saved to vault" });
      navigate(kind.listHref);
    } catch {
      setError("Couldn’t save. Nothing was changed. Check the fields and try again.");
    } finally {
      setSaving(false);
    }
  };

  const go = (i: number) => { setStep(i); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); };
  const last = step === secs.length - 1;
  const heading = cur.sub ? `${cur.group} · ${cur.sub}` : cur.group;

  return (
    <div className={`stack t-${kind.tone}`}>
      <Link href={kind.listHref} className="back">‹ {kind.listLabel}</Link>
      <div className="ph"><div><div className="eb">{kind.eyebrow}</div><h1>{kind.title}</h1><p>{kind.sub}</p></div></div>

      {groups.length > 1 && (
        <div className="gtabs" role="tablist" aria-label="Sections">
          {groups.map((g) => {
            const list = secs.filter((x) => x.group === g);
            const n = filled(list);
            const need = list.some((x) => secs.indexOf(x) >= 0 && dots(secs.indexOf(x)));
            return (
              <button key={g} type="button" role="tab" aria-selected={cur.group === g} className={`gtab ${cur.group === g ? "on" : ""}`}
                onClick={() => go(secs.indexOf(list[0]))}>
                {g}{n > 0 ? <em>{n}</em> : need ? <i className="req-dot" aria-label="required" /> : null}
              </button>
            );
          })}
        </div>
      )}

      {subs.length > 1 && (
        <div className="seg" role="tablist" aria-label={`${cur.group} sections`}>
          {subs.map(({ x, i }) => {
            const n = filled([x]);
            return (
              <button key={i} type="button" role="tab" aria-selected={i === step} className={i === step ? "on" : ""} onClick={() => go(i)}>
                {x.sub}{n > 0 && <em>{n}</em>}
              </button>
            );
          })}
        </div>
      )}

      <div className="mb">
        <section className="card" key={step}>
          <header><h3>{heading}</h3><span>{cur.note ?? `${step + 1} / ${secs.length}`}</span></header>
          <div className="body">
            {cur.chips && (
              <div role="radiogroup" aria-label={cur.group} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: cur.fields.length ? 14 : 0 }}>
                {cur.chips.options.map((o) => (
                  <button type="button" role="radio" aria-checked={values[cur.chips!.key] === o} key={o}
                    className={`chip ${values[cur.chips!.key] === o ? "on" : ""}`} onClick={() => set(cur.chips!.key, o)}>{o}</button>
                ))}
              </div>
            )}
            {cur.mail ? <MailServer email={values.email} /> : cur.balances ? <Balances list={(values.balances ?? []) as Bal[]} onChange={(n) => set("balances", n)} /> : cur.others ? <OtherAccounts list={(values.otherAccounts ?? []) as OtherAcc[]} onChange={(n) => set("otherAccounts", n)} /> : <Fields fields={cur.fields} values={values} set={set} />}
            {cur.group === "Platform" && kindKey === "local" && values.category && (
              <div className="hint" style={{ marginTop: -6 }}>{getLocalAccountPlatformMeta(values.category).tips.join(" · ")}</div>
            )}
          </div>
        </section>
      </div>

      <div className="stepnav">
        <button type="button" className="btn" disabled={step === 0} onClick={() => go(step - 1)}>‹ Back</button>
        <span className="stepdots" aria-hidden>{secs.map((_, i) => <i key={i} className={i === step ? "on" : i < step ? "done" : ""} />)}</span>
        <button type="button" className="btn" disabled={last} onClick={() => go(step + 1)}>Next ›</button>
      </div>

      {error && <div className="note" role="alert"><b>{error}</b></div>}

      <div className="actionbar">
        <Link href={kind.listHref} className="btn">Cancel</Link>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn p" disabled={saving} onClick={save}>{saving ? "Saving…" : kind.cta}</button>
      </div>
    </div>
  );
}
