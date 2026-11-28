import crypto from "node:crypto";
import { totpGenerate } from "../totp";
import type { TelegramAdapterContext, TelegramCommandAdapter } from "../telegram-command-adapter";
import { resolveIdentityFor, issueToken } from "./identity";

/**
 * Sylo bot: the everyday app features as chat commands. Every command calls the same REST routes the app
 * uses, with a 60-second token for the linked account, so permissions, credit fees and audit are identical.
 * Passwords are never sent to chat: records show handles, details and live 2FA codes; open the app for passwords.
 * Anything not handled here falls through to the generic capability adapter.
 */
type Kind = "entity" | "local" | "kyc" | "game";
const KINDS: Record<Kind, { label: string; list: string; one: (id: string) => string; head: (r: any) => string; sub: (r: any) => string; fields: [string, string][] }> = {
  entity: {
    label: "Entity", list: "/api/vault", one: (id) => `/api/vault/${id}`,
    head: (r) => r.projectName || `Entity ${r.id}`, sub: (r) => r.email || r.entitySerial || "",
    fields: [["Serial", "entitySerial"], ["Email", "email"], ["Twitter", "twitterUsername"], ["Discord", "discordUsername"], ["Telegram", "telegramUsername"], ["Status", "status"]],
  },
  local: {
    label: "Local account", list: "/api/local-accounts", one: (id) => `/api/local-accounts/${id}`,
    head: (r) => r.label || r.username || r.email || `Account ${r.id}`, sub: (r) => `${r.category ?? ""} ${r.email ?? r.username ?? ""}`.trim(),
    fields: [["Platform", "category"], ["Username", "username"], ["Email", "email"], ["Followers", "followers"], ["Worth", "account_worth"], ["Bought for", "buy_price"], ["Last login", "account_last_login_date"]],
  },
  kyc: {
    label: "KYC entry", list: "/api/kyc-entries", one: (id) => `/api/kyc-entries/${id}`,
    head: (r) => r.name || r.username || r.email || `Entry ${r.id}`, sub: (r) => `${r.category ?? ""} ${r.email ?? ""}`.trim(),
    fields: [["Exchange", "category"], ["Name", "name"], ["Username", "username"], ["Email", "email"], ["Worth", "account_worth"], ["Status", "status"]],
  },
  game: {
    label: "Game account", list: "/api/game-entries", one: (id) => `/api/game-entries/${id}`,
    head: (r) => r.username || `Entry ${r.id}`, sub: (r) => `${r.category ?? ""} ${r.email ?? ""}`.trim(),
    fields: [["Platform", "category"], ["Username", "username"], ["Email", "email"], ["Rank", "rank"], ["Level", "level"]],
  },
};
const ALIAS: Record<string, Kind> = { "/entities": "entity", "/entity": "entity", "/local": "local", "/kyc": "kyc", "/game": "game" };
const KIND_BY_WORD: Record<string, Kind> = { entity: "entity", local: "local", kyc: "kyc", game: "game" };

const MENU = {
  keyboard: [["/entities", "/local"], ["/kyc", "/game"], ["/2fa", "/credit"], ["/plans", "/help"]],
  resize_keyboard: true, is_persistent: true, input_field_placeholder: "Pick a command…",
};
const HELP = [
  "SYLO bot. Everything below works the same as in the app.",
  "",
  "Accounts",
  "/entities [search]   list or search entities",
  "/entity <id>   open one (also /local, /kyc, /game)",
  "/local [search] · /kyc [search] · /game [search]",
  "/add <entity name>   create an entity",
  "/delete <kind> <id> confirm",
  "",
  "2FA",
  "/2fa <kind> <id>   live 6-digit codes for a record",
  "",
  "Credit",
  "/credit   AZN balance with $ value",
  "/plans   Pro / Ultra prices and your plan",
  "/buy <pro|ultra> <1|6|12> [confirm]",
  "/orders · /usage",
  "",
  "Passwords are never sent to chat. Open the app to reveal them.",
].join("\n");

const usd = (azn: number, price = 0.01) => `$${(azn * price).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const aznUsd = (azn: number, price = 0.01) => `${azn.toLocaleString("en-US", { maximumFractionDigits: 4 })} AZN (${usd(azn, price)})`;
const ok = (message: string, menu = false) => ({ status: 200, body: { accepted: true, message, ...(menu ? { replyMarkup: MENU } : {}) } });
const deny = (status: number, code: string) => ({ status, body: { accepted: false, code } });

/** Every 2FA-looking secret on a record becomes a live code. Backup codes are not secrets we can compute from. */
function codesOf(r: Record<string, unknown>): string[] {
  const out: string[] = [];
  const left = 30 - (Math.floor(Date.now() / 1000) % 30);
  for (const [k, v] of Object.entries(r)) {
    if (!/2fa$|^twofa$/i.test(k) || typeof v !== "string" || !v.trim()) continue;
    const m = /secret=([^&\s]+)/i.exec(v);
    const secret = (m ? m[1] : v).replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z2-7]{8,}$/.test(secret)) continue;
    try { const c = totpGenerate(secret); out.push(`${k.replace(/_/g, " ")}: ${c.slice(0, 3)} ${c.slice(3)}  (${left}s)`); } catch { /* bad secret: skip */ }
  }
  return out;
}

export function createSyloAdapter(generic: TelegramCommandAdapter, opts: { apiBaseUrl?: string; fetchImpl?: typeof fetch } = {}): TelegramCommandAdapter {
  const base = () => (opts.apiBaseUrl ?? process.env.TELEGRAM_ADAPTER_API_BASE_URL ?? `http://127.0.0.1:${process.env.PORT ?? 8080}`).replace(/\/+$/, "");
  const doFetch = opts.fetchImpl ?? fetch;
  const resolve = resolveIdentityFor("sylo");

  return {
    botKey: "sylo",
    async handle(ctx: TelegramAdapterContext) {
      const { command, args, message } = ctx;
      if (command === "/start" || command === "/help" || command === "/menu") return ok(HELP, true);
      const own = command in ALIAS || ["/2fa", "/credit", "/plans", "/buy", "/orders", "/usage", "/add", "/delete"].includes(command);
      if (!own) return generic.handle(ctx);

      if (!message) return deny(400, "TELEGRAM_MESSAGE_REQUIRED");
      if (message.chatId === undefined || String(message.chatId) !== String(message.telegramUserId)) return deny(403, "TELEGRAM_PRIVATE_CHAT_REQUIRED");
      const identity = await resolve({ telegramUserId: message.telegramUserId, chatId: message.chatId });
      if (!identity) return deny(403, "TELEGRAM_ACCOUNT_NOT_LINKED");
      if ("inactive" in identity) return deny(403, "TELEGRAM_BOT_INACTIVE");
      const token = await issueToken(identity);

      const call = async (method: string, path: string, body?: unknown) => {
        const r = await doFetch(`${base()}${path}`, {
          method,
          headers: { accept: "application/json", "content-type": "application/json", authorization: `Bearer ${token}`, "x-request-id": ctx.requestId, "x-telegram-bot-key": "sylo", ...(method === "POST" ? { "idempotency-key": crypto.randomUUID() } : {}) },
          signal: AbortSignal.timeout(10_000),
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        const data: any = await r.json().catch(() => ({}));
        return { ok: r.ok, status: r.status, data };
      };
      const fail = (r: { status: number; data: any }) =>
        ok(r.status === 402 ? "Out of credits. Add credit in the app (Credit → Buy AZN)."
          : r.status === 404 ? "Not found."
          : `Couldn’t do that${r.data?.error ? `: ${String(r.data.error).slice(0, 200)}` : ""}.`);

      try {
        // ── Accounts: list / search / open ──
        const kind = ALIAS[command];
        if (kind) {
          const K = KINDS[kind];
          if (args[0] && /^\d+$/.test(args[0])) {
            const r = await call("GET", K.one(args[0]));
            if (!r.ok) return fail(r);
            const rec = r.data?.entry ?? r.data;
            const lines = [`${K.label} · ${K.head(rec)}`, ...K.fields.map(([l, k]) => (rec[k] !== null && rec[k] !== undefined && rec[k] !== "" ? `${l}: ${String(rec[k]).slice(0, 120)}` : "")).filter(Boolean)];
            const codes = codesOf(rec);
            if (codes.length) lines.push("", "2FA codes", ...codes);
            lines.push("", `/2fa ${kind} ${args[0]} refreshes the codes`);
            return ok(lines.join("\n"));
          }
          const r = await call("GET", K.list);
          if (!r.ok) return fail(r);
          const all: any[] = Array.isArray(r.data) ? r.data : (r.data?.entries ?? r.data?.items ?? []);
          const needle = args.join(" ").toLowerCase();
          const rows = needle ? all.filter((x) => JSON.stringify([K.head(x), K.sub(x)]).toLowerCase().includes(needle)) : all;
          if (!rows.length) return ok(needle ? `No ${K.label.toLowerCase()} matches “${args.join(" ")}”.` : `No ${K.label.toLowerCase()} yet. Add one in the app.`);
          const top = rows.slice(0, 15).map((x) => `#${x.id}  ${K.head(x)}${K.sub(x) ? `  ·  ${K.sub(x)}` : ""}`);
          return ok([`${K.label} · ${rows.length}${rows.length > 15 ? " (first 15)" : ""}`, ...top, "", `Open one: ${command === "/entities" ? "/entity" : command} <id>`].join("\n"));
        }

        // ── 2FA ──
        if (command === "/2fa") {
          const k = KIND_BY_WORD[(args[0] ?? "").toLowerCase()];
          if (!k || !/^\d+$/.test(args[1] ?? "")) return ok("Usage: /2fa <entity|local|kyc|game> <id>\nExample: /2fa local 12");
          const r = await call("GET", KINDS[k].one(args[1]));
          if (!r.ok) return fail(r);
          const rec = r.data?.entry ?? r.data;
          const codes = codesOf(rec);
          return ok(codes.length ? [`${KINDS[k].head(rec)}`, ...codes].join("\n") : "This record has no 2FA secret saved.");
        }

        // ── Create / delete ──
        if (command === "/add") {
          const name = args.join(" ").trim();
          if (!name) return ok("Usage: /add <entity name>\nFor local, KYC or game accounts use the app form.");
          const r = await call("POST", "/api/vault", { projectName: name.slice(0, 120), tags: [], score: 5 });
          if (!r.ok) return fail(r);
          return ok(`Entity “${name}” created${r.data?.id ? ` (#${r.data.id})` : ""}. Add credentials in the app.`);
        }
        if (command === "/delete") {
          const k = KIND_BY_WORD[(args[0] ?? "").toLowerCase()];
          if (!k || !/^\d+$/.test(args[1] ?? "")) return ok("Usage: /delete <entity|local|kyc|game> <id> confirm");
          if ((args[2] ?? "").toLowerCase() !== "confirm") return ok(`This permanently deletes ${KINDS[k].label.toLowerCase()} #${args[1]}.\nSend: /delete ${k} ${args[1]} confirm`);
          const r = await call("DELETE", KINDS[k].one(args[1]));
          return r.ok ? ok(`Deleted ${KINDS[k].label.toLowerCase()} #${args[1]}.`) : fail(r);
        }

        // ── Credit ──
        if (command === "/credit") {
          const r = await call("GET", "/api/sylo/credit/summary");
          if (!r.ok) return fail(r);
          const d = r.data;
          return ok([`AZN balance: ${aznUsd(d.aznBalance, d.pricing?.priceUsd)}`, `Credits: ${d.creditBalance}`, `Pending orders: ${d.pendingOrders}`, "", "Buy AZN in the app (Credit). Plans: /plans"].join("\n"));
        }
        if (command === "/orders") {
          const r = await call("GET", "/api/sylo/credit/orders");
          if (!r.ok) return fail(r);
          const list: any[] = (r.data?.orders ?? []).slice(0, 8);
          return ok(list.length ? ["Recent orders", ...list.map((o) => `${o.orderNo}  ${aznUsd(o.aznAmount, o.unitPriceUsd)}  ${o.status}`)].join("\n") : "No orders yet.");
        }
        if (command === "/usage") {
          const r = await call("GET", "/api/sylo/credit/usage");
          if (!r.ok) return fail(r);
          const d = r.data;
          return ok([`Credits left: ${d.balance}`, `Spent in 30 days: ${d.spent30d}`, ...(d.byAction ?? []).slice(0, 6).map((a: any) => `${a.actionKey}: ${a.spent} (${a.uses}×)`)].join("\n"));
        }
        if (command === "/plans") {
          const [p, m] = await Promise.all([call("GET", "/api/sylo/subscription/plans"), call("GET", "/api/sylo/subscription")]);
          if (!p.ok) return fail(p);
          const lines = ["Plans (paid with AZN)"];
          for (const pl of p.data.plans) {
            lines.push("", pl.label);
            for (const t of pl.tiers) lines.push(`  ${t.months}m: ${t.azn} AZN ($${t.usd})${t.wasAzn ? `  was ${t.wasAzn}, save ${t.saveAzn}` : ""}`);
          }
          if (m.ok) lines.push("", m.data.plan === "free" ? "You’re on Free." : `You’re on ${String(m.data.plan).toUpperCase()} until ${String(m.data.expiresAt).slice(0, 10)}.`);
          lines.push("", "Buy: /buy <pro|ultra> <1|6|12>");
          return ok(lines.join("\n"));
        }
        if (command === "/buy") {
          const plan = (args[0] ?? "").toLowerCase();
          const months = Number(args[1]);
          if (!["pro", "ultra"].includes(plan) || ![1, 6, 12].includes(months)) return ok("Usage: /buy <pro|ultra> <1|6|12>\nExample: /buy pro 6");
          if ((args[2] ?? "").toLowerCase() !== "confirm") {
            const p = await call("GET", "/api/sylo/subscription/plans");
            const t = p.data?.plans?.find((x: any) => x.id === plan)?.tiers?.find((x: any) => x.months === months);
            return ok(`${plan.toUpperCase()} · ${months} month${months > 1 ? "s" : ""}${t ? ` costs ${aznUsd(t.azn)}` : ""}.\nTo pay from your AZN balance send:\n/buy ${plan} ${months} confirm`);
          }
          const r = await call("POST", "/api/sylo/subscription/buy", { plan, months });
          if (!r.ok) return ok(r.status === 402 ? String(r.data?.error ?? "Not enough AZN.") : "Couldn’t buy that plan. Nothing was charged.");
          return ok(`${plan.toUpperCase()} active until ${String(r.data.expiresAt).slice(0, 10)}.\nSpent ${aznUsd(r.data.aznSpent)}. Balance ${aznUsd(r.data.aznBalance)}.`);
        }
      } catch (err) {
        return ok(`Couldn’t reach Sylo right now${err instanceof Error && err.name === "TimeoutError" ? " (timed out)" : ""}. Try again in a moment.`);
      }
      return generic.handle(ctx);
    },
  };
}
