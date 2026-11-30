import crypto from "node:crypto";
import { totpGenerate } from "../totp";
import type { TelegramAdapterContext, TelegramCommandAdapter } from "../telegram-command-adapter";
import { resolveIdentityFor, issueToken } from "./identity";

/**
 * Sylo bot. Cards in HTML (codes are <code>, so one tap copies them), inline buttons for everything,
 * pages for long lists, and cards that refresh in place when a button is pressed.
 * Every command calls the same REST routes the app uses with a 60-second token for the linked account, so
 * permissions, credit fees and audit are identical. Passwords are never sent to chat: open the app for those.
 * Anything not handled here falls through to the generic capability adapter.
 */
type Kind = "entity" | "local" | "kyc" | "game";
interface KindDef {
  label: string; plural: string; emoji: string; cmd: string; web: string; list: string; one: (id: string) => string;
  head: (r: any) => string; sub: (r: any) => string; fields: [string, string, string][];
}
const KINDS: Record<Kind, KindDef> = {
  entity: {
    label: "Entity", plural: "Entities", emoji: "🛡", cmd: "/entities", web: "entity", list: "/api/vault", one: (id) => `/api/vault/${id}`,
    head: (r) => r.projectName || `Entity ${r.id}`, sub: (r) => r.email || r.entitySerial || "",
    fields: [["📧", "Email", "email"], ["🐦", "Twitter", "twitterUsername"], ["💬", "Discord", "discordUsername"], ["✈️", "Telegram", "telegramUsername"], ["🔖", "Serial", "entitySerial"], ["📌", "Status", "status"]],
  },
  local: {
    label: "Local account", plural: "Local accounts", emoji: "👤", cmd: "/local", web: "local", list: "/api/local-accounts", one: (id) => `/api/local-accounts/${id}`,
    head: (r) => r.label || r.username || r.email || `Account ${r.id}`, sub: (r) => [r.category, r.email ?? r.username].filter(Boolean).join(" · "),
    fields: [["🌐", "Platform", "category"], ["🙍", "Username", "username"], ["📧", "Email", "email"], ["👥", "Followers", "followers"], ["💰", "Worth $", "account_worth"], ["🏷", "Bought $", "buy_price"], ["🕒", "Last login", "account_last_login_date"]],
  },
  kyc: {
    label: "KYC entry", plural: "KYC entries", emoji: "🪪", cmd: "/kyc", web: "kyc", list: "/api/kyc-entries", one: (id) => `/api/kyc-entries/${id}`,
    head: (r) => r.name || r.username || r.email || `Entry ${r.id}`, sub: (r) => [r.category, r.email].filter(Boolean).join(" · "),
    fields: [["🏦", "Exchange", "category"], ["🙍", "Name", "name"], ["🧾", "Username", "username"], ["📧", "Email", "email"], ["💰", "Worth $", "account_worth"], ["📌", "Status", "status"]],
  },
  game: {
    label: "Game account", plural: "Game accounts", emoji: "🎮", cmd: "/game", web: "game", list: "/api/game-entries", one: (id) => `/api/game-entries/${id}`,
    head: (r) => r.username || `Entry ${r.id}`, sub: (r) => [r.category, r.email].filter(Boolean).join(" · "),
    fields: [["🕹", "Platform", "category"], ["🙍", "Username", "username"], ["📧", "Email", "email"], ["🏅", "Rank", "rank"], ["⬆️", "Level", "level"]],
  },
};
const ALIAS: Record<string, Kind> = { "/entities": "entity", "/entity": "entity", "/local": "local", "/kyc": "kyc", "/game": "game" };
const KIND_BY_WORD: Record<string, Kind> = { entity: "entity", local: "local", kyc: "kyc", game: "game" };
const OWN = new Set([...Object.keys(ALIAS), "/2fa", "/credit", "/plans", "/buy", "/orders", "/usage", "/add", "/delete"]);
const PAGE = 8;

type Btn = { text: string; callback_data?: string; url?: string };
const kb = (rows: Btn[][]) => ({ inline_keyboard: rows.filter((r) => r.length) });
const cb = (text: string, data: string): Btn => ({ text, callback_data: data.slice(0, 64) });
const MENU = kb([
  [cb("🛡 Entities", "/entities"), cb("👤 Local", "/local")],
  [cb("🪪 KYC", "/kyc"), cb("🎮 Game", "/game")],
  [cb("🔐 2FA codes", "/2fa"), cb("💳 Credit", "/credit")],
  [cb("⭐ Plans", "/plans"), cb("❓ Help", "/help")],
]);
const home = cb("🏠 Menu", "/menu");

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const usd = (azn: number, price = 0.01) => `$${(azn * price).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const aznUsd = (azn: number, price = 0.01) => `<b>${azn.toLocaleString("en-US", { maximumFractionDigits: 4 })} AZN</b> <i>(${usd(azn, price)})</i>`;
const bar = (left: number, total = 30) => { const n = Math.max(0, Math.min(8, Math.round((left / total) * 8))); return "▰".repeat(n) + "▱".repeat(8 - n); };
const appUrl = (path: string) => `${(process.env.PUBLIC_APP_URL ?? "https://sylo.ayzen.tech").replace(/\/$/, "")}${path}`;

const html = (message: string, markup?: unknown, edit = true) => ({ status: 200, body: { accepted: true, message, parseMode: "HTML", ...(markup ? { replyMarkup: markup } : {}), ...(edit ? {} : { edit: false }) } });
const deny = (status: number, code: string) => ({ status, body: { accepted: false, code } });

interface Code { label: string; code: string }
/** Every 2FA-looking secret on a record becomes a live code. */
function codesOf(r: Record<string, unknown>): Code[] {
  const out: Code[] = [];
  for (const [k, v] of Object.entries(r)) {
    if (!/2fa$|^twofa$/i.test(k) || typeof v !== "string" || !v.trim()) continue;
    const m = /secret=([^&\s]+)/i.exec(v);
    const secret = (m ? m[1] : v).replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z2-7]{8,}$/.test(secret)) continue;
    try { const c = totpGenerate(secret); out.push({ label: k.replace(/_/g, " ").replace(/2fa$/i, " 2FA").replace(/^twofa$/i, "2FA").trim(), code: `${c.slice(0, 3)} ${c.slice(3)}` }); } catch { /* bad secret */ }
  }
  return out;
}
const codeBlock = (codes: Code[]) => {
  const left = 30 - (Math.floor(Date.now() / 1000) % 30);
  return [`🔐 <b>Live 2FA</b>   ${bar(left)} <i>${left}s</i>`, ...codes.map((c) => `   ▸ ${esc(c.label)}  <code>${c.code}</code>`)].join("\n");
};

export function createSyloAdapter(generic: TelegramCommandAdapter, opts: { apiBaseUrl?: string; fetchImpl?: typeof fetch } = {}): TelegramCommandAdapter {
  const base = () => (opts.apiBaseUrl ?? process.env.TELEGRAM_ADAPTER_API_BASE_URL ?? `http://127.0.0.1:${process.env.PORT ?? 8080}`).replace(/\/+$/, "");
  const doFetch = opts.fetchImpl ?? fetch;
  const resolve = resolveIdentityFor("sylo");

  const welcome = () => html(["✨ <b>SYLO</b>", "<i>Your vault, in your pocket.</i>", "", "Browse accounts, grab live 2FA codes, check credit and buy plans. Tap a button to start."].join("\n"), MENU, false);
  const helpText = () => html([
    "❓ <b>Commands</b>", "",
    "🛡 <code>/entities [search]</code>  list or search", "👤 <code>/local</code> · 🪪 <code>/kyc</code> · 🎮 <code>/game</code>",
    "📂 <code>/entity 12</code>  open one (same for local, kyc, game)",
    "🔐 <code>/2fa [kind]</code>  live codes", "➕ <code>/add Name</code>  new entity", "🗑 <code>/delete kind id</code>",
    "", "💳 <code>/credit</code> · ⭐ <code>/plans</code> · 🧾 <code>/orders</code> · 📊 <code>/usage</code>", "🛒 <code>/buy pro 6</code>",
    "", "<i>Passwords are never sent to chat. Open the app to reveal them.</i>",
  ].join("\n"), kb([[cb("🏠 Menu", "/menu")]]), false);

  return {
    botKey: "sylo",
    async handle(ctx: TelegramAdapterContext) {
      const { command, args, message } = ctx;
      if (command === "/start") return welcome();
      if (command === "/menu") return html("🏠 <b>Menu</b>\nWhat do you need?", MENU);
      if (command === "/help") return helpText();
      if (!OWN.has(command)) return generic.handle(ctx);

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
      const fail = (r: { status: number; data: any }, back = "/menu") =>
        html(r.status === 402 ? "💸 <b>Out of credits</b>\nAdd credit in the app (Credit → Buy AZN)."
          : r.status === 404 ? "🔎 <b>Not found.</b>"
          : `⚠️ <b>Couldn’t do that</b>${r.data?.error ? `\n<i>${esc(String(r.data.error).slice(0, 200))}</i>` : ""}`, kb([[cb("‹ Back", back), home]]));

      try {
        const kind = ALIAS[command];
        // ── Open one record ──
        if (kind && /^\d+$/.test(args[0] ?? "")) {
          const K = KINDS[kind];
          const r = await call("GET", K.one(args[0]));
          if (!r.ok) return fail(r, K.cmd);
          const rec = r.data?.entry ?? r.data;
          const lines = [`${K.emoji} <b>${esc(K.head(rec))}</b>`, `<i>${esc(K.label)} · #${esc(args[0])}</i>`, ""];
          for (const [emo, label, key] of K.fields) {
            const v = rec[key];
            if (v !== null && v !== undefined && v !== "") lines.push(`${emo} ${esc(label)}  <code>${esc(String(v).slice(0, 120))}</code>`);
          }
          const codes = codesOf(rec);
          if (codes.length) lines.push("", codeBlock(codes));
          return html(lines.join("\n"), kb([
            codes.length ? [cb("🔄 Refresh codes", `${K.cmd} ${args[0]}`)] : [],
            [{ text: "📝 Open in app", url: appUrl(`/vault/${K.web}/${args[0]}`) }],
            [cb("🗑 Delete", `/delete ${kind} ${args[0]}`), cb(`‹ ${K.plural}`, K.cmd)],
          ]));
        }
        // ── List / search with pages ──
        if (kind) {
          const K = KINDS[kind];
          let page = 0;
          let words = [...args];
          if (/^p\d+$/i.test(words[0] ?? "")) { page = Math.max(0, Number(words[0].slice(1)) - 1); words = words.slice(1); }
          const needle = words.join(" ").toLowerCase();
          const r = await call("GET", K.list);
          if (!r.ok) return fail(r);
          const all: any[] = Array.isArray(r.data) ? r.data : (r.data?.entries ?? r.data?.items ?? []);
          const rows = needle ? all.filter((x) => JSON.stringify([K.head(x), K.sub(x)]).toLowerCase().includes(needle)) : all;
          if (!rows.length) return html(`${K.emoji} <b>${esc(K.plural)}</b>\n${needle ? `No match for <i>${esc(words.join(" "))}</i>.` : "Nothing here yet. Add one in the app."}`, kb([[{ text: "➕ Add in app", url: appUrl(`/vault/account/${K.web}/new`) }], [home]]));
          const pages = Math.ceil(rows.length / PAGE);
          page = Math.min(page, pages - 1);
          const slice = rows.slice(page * PAGE, page * PAGE + PAGE);
          const q = needle ? ` ${words.join(" ").slice(0, 28)}` : "";
          const nav: Btn[] = [];
          if (page > 0) nav.push(cb("‹ Prev", `${K.cmd} p${page}${q}`));
          if (pages > 1) nav.push(cb(`${page + 1} / ${pages}`, `${K.cmd} p${page + 1}${q}`));
          if (page < pages - 1) nav.push(cb("Next ›", `${K.cmd} p${page + 2}${q}`));
          return html(`${K.emoji} <b>${esc(K.plural)}</b> · ${rows.length}${needle ? `\n🔍 <i>${esc(words.join(" "))}</i>` : ""}\n<i>Tap one to open. Search: ${esc(K.cmd)} word</i>`, kb([
            ...slice.map((x) => [cb(`${K.head(x)}${K.sub(x) ? ` · ${K.sub(x)}` : ""}`.slice(0, 48), `${K.cmd} ${x.id}`)]),
            nav, [home],
          ]));
        }

        // ── 2FA ──
        if (command === "/2fa") {
          const k = KIND_BY_WORD[(args[0] ?? "").toLowerCase()];
          if (!k) return html("🔐 <b>2FA codes</b>\nPick where to look.", kb([[cb("🛡 Entities", "/2fa entity"), cb("👤 Local", "/2fa local")], [cb("🪪 KYC", "/2fa kyc"), cb("🎮 Game", "/2fa game")], [home]]));
          const K = KINDS[k];
          if (/^\d+$/.test(args[1] ?? "")) return this.handle({ ...ctx, command: K.cmd, args: [args[1]] });
          const r = await call("GET", K.list);
          if (!r.ok) return fail(r);
          const all: any[] = Array.isArray(r.data) ? r.data : (r.data?.entries ?? r.data?.items ?? []);
          const withCodes = all.map((x) => ({ x, c: codesOf(x) })).filter((y) => y.c.length).slice(0, 6);
          if (!withCodes.length) return html(`🔐 <b>${esc(K.plural)}</b>\nNo 2FA secrets saved here yet.`, kb([[cb("‹ 2FA", "/2fa"), home]]));
          const left = 30 - (Math.floor(Date.now() / 1000) % 30);
          return html([`🔐 <b>${esc(K.plural)} · live codes</b>   ${bar(left)} <i>${left}s</i>`, "", ...withCodes.map(({ x, c }) => `${K.emoji} <b>${esc(K.head(x))}</b>\n${c.map((y) => `   ▸ ${esc(y.label)}  <code>${y.code}</code>`).join("\n")}`)].join("\n"),
            kb([[cb("🔄 Refresh", `/2fa ${k}`)], ...withCodes.map(({ x }) => [cb(`📂 ${K.head(x)}`.slice(0, 40), `${K.cmd} ${x.id}`)]), [cb("‹ 2FA", "/2fa"), home]]));
        }

        // ── Create / delete ──
        if (command === "/add") {
          const name = args.join(" ").trim();
          if (!name) return html("➕ <b>New entity</b>\nSend <code>/add Name</code>, e.g. <code>/add Arbitrum airdrop</code>.\nLocal, KYC and game accounts use the app form.", kb([[{ text: "➕ Add in app", url: appUrl("/vault/account/entity/new") }], [home]]));
          const r = await call("POST", "/api/vault", { projectName: name.slice(0, 120), tags: [], score: 5 });
          if (!r.ok) return fail(r);
          return html(`✅ <b>Entity created</b>\n🛡 ${esc(name)}${r.data?.id ? ` · #${r.data.id}` : ""}`, kb([[r.data?.id ? cb("📂 Open", `/entity ${r.data.id}`) : cb("🛡 Entities", "/entities"), { text: "✏️ Add details", url: appUrl(r.data?.id ? `/vault/account/entity/${r.data.id}/edit` : "/vault") }], [home]]), false);
        }
        if (command === "/delete") {
          const k = KIND_BY_WORD[(args[0] ?? "").toLowerCase()];
          if (!k || !/^\d+$/.test(args[1] ?? "")) return html("🗑 Usage: <code>/delete entity 12</code>", kb([[home]]));
          const K = KINDS[k];
          if ((args[2] ?? "").toLowerCase() !== "confirm")
            return html(`🗑 <b>Delete ${esc(K.label.toLowerCase())} #${esc(args[1])}?</b>\nThis can’t be undone.`, kb([[cb("✅ Yes, delete", `/delete ${k} ${args[1]} confirm`), cb("✖ Cancel", `${K.cmd} ${args[1]}`)]]));
          const r = await call("DELETE", K.one(args[1]));
          return r.ok ? html(`✅ <b>Deleted</b> ${esc(K.label.toLowerCase())} #${esc(args[1])}`, kb([[cb(`‹ ${K.plural}`, K.cmd), home]])) : fail(r, K.cmd);
        }

        // ── Credit ──
        if (command === "/credit") {
          const r = await call("GET", "/api/sylo/credit/summary");
          if (!r.ok) return fail(r);
          const d = r.data;
          return html(["💳 <b>Credit</b>", "", `🪙 AZN  ${aznUsd(d.aznBalance, d.pricing?.priceUsd)}`, `⚡ Credits  <b>${d.creditBalance}</b>`, `🧾 Pending orders  <b>${d.pendingOrders}</b>`].join("\n"),
            kb([[cb("⭐ Plans", "/plans"), cb("🧾 Orders", "/orders")], [cb("📊 Usage", "/usage"), { text: "➕ Buy AZN", url: appUrl("/vault/credit") }], [home]]));
        }
        if (command === "/orders") {
          const r = await call("GET", "/api/sylo/credit/orders");
          if (!r.ok) return fail(r, "/credit");
          const list: any[] = (r.data?.orders ?? []).slice(0, 8);
          const icon = (s: string) => (s === "approved" ? "✅" : s === "rejected" ? "❌" : "⏳");
          return html(list.length ? ["🧾 <b>Recent orders</b>", "", ...list.map((o) => `${icon(o.status)} <code>${esc(o.orderNo)}</code>\n     ${aznUsd(o.aznAmount, o.unitPriceUsd)} · ${esc(o.status)}`)].join("\n") : "🧾 <b>Orders</b>\nNo orders yet.", kb([[cb("‹ Credit", "/credit"), home]]));
        }
        if (command === "/usage") {
          const r = await call("GET", "/api/sylo/credit/usage");
          if (!r.ok) return fail(r, "/credit");
          const d = r.data;
          return html(["📊 <b>Usage</b>", "", `⚡ Credits left  <b>${d.balance}</b>`, `🔥 Spent in 30 days  <b>${d.spent30d}</b>`, ...(d.byAction ?? []).slice(0, 6).map((a: any) => `   ▸ ${esc(a.actionKey)}  <b>${a.spent}</b> <i>(${a.uses}×)</i>`)].join("\n"), kb([[cb("‹ Credit", "/credit"), home]]));
        }

        // ── Plans ──
        if (command === "/plans") {
          const [p, m] = await Promise.all([call("GET", "/api/sylo/subscription/plans"), call("GET", "/api/sylo/subscription")]);
          if (!p.ok) return fail(p, "/credit");
          const lines = ["⭐ <b>Plans</b>  <i>paid with AZN</i>"];
          const rows: Btn[][] = [];
          for (const pl of p.data.plans) {
            lines.push("", `${pl.id === "ultra" ? "💎" : "⭐"} <b>${esc(pl.label)}</b>`);
            for (const t of pl.tiers) lines.push(`   ▸ ${t.months}m  <b>${t.azn} AZN</b> <i>($${t.usd})</i>${t.wasAzn ? `  <s>${t.wasAzn}</s> save ${t.saveAzn}` : ""}`);
            rows.push(pl.tiers.map((t: any) => cb(`${pl.label} ${t.months}m`, `/buy ${pl.id} ${t.months}`)));
          }
          if (m.ok) lines.push("", m.data.plan === "free" ? "🆓 You’re on <b>Free</b>." : `✅ You’re on <b>${esc(String(m.data.plan).toUpperCase())}</b> until <b>${esc(String(m.data.expiresAt).slice(0, 10))}</b>.`);
          return html(lines.join("\n"), kb([...rows, [cb("💳 Credit", "/credit"), home]]));
        }
        if (command === "/buy") {
          const plan = (args[0] ?? "").toLowerCase();
          const months = Number(args[1]);
          if (!["pro", "ultra"].includes(plan) || ![1, 6, 12].includes(months)) return html("🛒 Usage: <code>/buy pro 6</code>", kb([[cb("⭐ Plans", "/plans")]]));
          if ((args[2] ?? "").toLowerCase() !== "confirm") {
            const p = await call("GET", "/api/sylo/subscription/plans");
            const t = p.data?.plans?.find((x: any) => x.id === plan)?.tiers?.find((x: any) => x.months === months);
            return html(`🛒 <b>${esc(plan.toUpperCase())} · ${months} month${months > 1 ? "s" : ""}</b>${t ? `\nPay ${aznUsd(t.azn)} from your AZN balance?` : ""}`, kb([[cb(`✅ Pay${t ? ` ${t.azn} AZN` : ""}`, `/buy ${plan} ${months} confirm`), cb("✖ Cancel", "/plans")]]));
          }
          const r = await call("POST", "/api/sylo/subscription/buy", { plan, months });
          if (!r.ok) return html(r.status === 402 ? `💸 <b>Not enough AZN</b>\n<i>${esc(String(r.data?.error ?? ""))}</i>` : "⚠️ <b>Couldn’t buy that plan.</b>\nNothing was charged.", kb([[{ text: "➕ Buy AZN", url: appUrl("/vault/credit") }, cb("‹ Plans", "/plans")]]));
          return html(`🎉 <b>${esc(plan.toUpperCase())} is active</b>\nUntil <b>${esc(String(r.data.expiresAt).slice(0, 10))}</b>\nSpent ${aznUsd(r.data.aznSpent)}\nBalance ${aznUsd(r.data.aznBalance)}`, kb([[cb("🏠 Menu", "/menu")]]));
        }
      } catch (err) {
        return html(`⚠️ <b>Couldn’t reach Sylo</b>${err instanceof Error && err.name === "TimeoutError" ? " <i>(timed out)</i>" : ""}\nTry again in a moment.`, kb([[home]]));
      }
      return generic.handle(ctx);
    },
  };
}
