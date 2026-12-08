/**
 * Phase 5 — guardian messaging (WhatsApp first).
 *
 * Everything here is pure: template text, the opt-in gate, retry policy and the keyword parser used by the inbound
 * webhook. The API server owns the tables (`coaching_messages`, `coaching_whatsapp_inbound`) and the provider adapter;
 * this module owns the rules so they can be unit tested without a database or network.
 */

import { normalizeBdPhone } from "./student.mjs";

export const MESSAGE_CHANNELS = Object.freeze(["whatsapp", "sms", "log"]);
export const MESSAGE_STATUSES = Object.freeze(["queued", "sending", "sent", "failed", "skipped"]);

/** Template ids. A guardian always gets one of these, never free text typed by hand. */
export const MESSAGE_TEMPLATES = Object.freeze({
  invoiceCreated: "invoice_created",
  paymentDue: "payment_due",
  paymentReceived: "payment_received",
  paymentNotReceived: "payment_not_received",
  absent: "absent",
  late: "late",
  testResult: "test_result",
  welcome: "welcome",
  announcement: "announcement",
});

export const MESSAGE_LIMITS = Object.freeze({
  bodyMax: 900,
  maxAttempts: 5,
  retryBaseSeconds: 120,
  retryMaxSeconds: 3600,
  batchSize: 25,
  logPageMax: 200,
  inboundBodyMax: 700,
});

const TEMPLATE_BODY = Object.freeze({
  [MESSAGE_TEMPLATES.invoiceCreated]:
    "আসসালামু আলাইকুম। {student} ({batch}) — {period} মাসের কোচিং ফি ৳{amount}, শেষ তারিখ {due}। পেমেন্ট করার পর এই নাম্বারে PAID লিখে রিপ্লাই দিন। — AYZEN",
  [MESSAGE_TEMPLATES.paymentDue]:
    "{student}-এর {period} মাসের ফি ৳{amount} এখনো বাকি, শেষ তারিখ {due}। পেমেন্টের পর PAID লিখুন। — AYZEN",
  [MESSAGE_TEMPLATES.paymentReceived]:
    "ধন্যবাদ। {student}-এর {period} মাসের ৳{amount} পেমেন্ট পেয়েছি। — AYZEN",
  [MESSAGE_TEMPLATES.paymentNotReceived]:
    "{student}-এর {period} মাসের ৳{amount} পেমেন্ট এখনো পাইনি। টাকা দিয়ে থাকলে TrxID পাঠান বা PAID লিখুন। — AYZEN",
  [MESSAGE_TEMPLATES.absent]:
    "{student} আজ ({date}) ক্লাসে আসেনি। — AYZEN Coaching",
  [MESSAGE_TEMPLATES.late]:
    "{student} আজ ({date}) {minutes} মিনিট দেরিতে এসেছে। — AYZEN Coaching",
  [MESSAGE_TEMPLATES.testResult]:
    "{student}-এর {test} টেস্টে স্কোর {marks}/{max} ({pct}%)। — AYZEN Coaching",
  // Owner-written broadcast text. The route passes the rendered body as an override (renderMessage caps vars at 120 chars).
  [MESSAGE_TEMPLATES.announcement]: "{text}",
  [MESSAGE_TEMPLATES.welcome]:
    "AYZEN Coaching-এ {student}-কে স্বাগতম। ফি ও ক্লাসের আপডেট এই নাম্বারে পাবেন। বিস্তারিত জানতে HELP লিখুন।",
});

/** Every template id, as an array (handy for validation and for the settings screen). */
export const MESSAGE_TEMPLATE_IDS = Object.freeze(Object.values(MESSAGE_TEMPLATES));

/**
 * Fill a template. Unknown placeholders become an empty string rather than the literal `{amount}`.
 * Returns null for an unknown template id or when the rendered body is over the WhatsApp-safe limit.
 */
export function renderMessage(template, ctx = {}) {
  const body = TEMPLATE_BODY[template];
  if (!body) return null;
  const vars = ctx && typeof ctx === "object" ? ctx : {};
  const text = body.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
    const raw = vars[key];
    if (raw === undefined || raw === null) return "";
    return String(raw).slice(0, 120);
  }).replace(/\s+/g, " ").trim();
  if (!text || text.length > MESSAGE_LIMITS.bodyMax) return null;
  return text;
}

/** Is this guardian reachable on WhatsApp right now? Opt-in is explicit; a missing/invalid number is never a yes. */
export function canMessageGuardian(guardian) {
  if (!guardian || typeof guardian !== "object") return false;
  if (guardian.whatsappOptIn !== true && guardian.whatsapp_opt_in !== true) return false;
  return normalizeBdPhone(guardian.phone) !== null;
}

/** The send target for a guardian: E.164 without the "+" (WhatsApp Cloud API style), or null. */
export function whatsappTarget(phone) {
  const e164 = normalizeBdPhone(phone);
  return e164 ? e164.slice(1) : null;
}

/** 2 min, 4 min, 8 min ... capped. Attempt 1 means "after the first failure", so attempt 0 is instant. */
export function retryDelaySeconds(attempts) {
  const n = Number.isInteger(attempts) && attempts > 0 ? attempts : 0;
  const base = MESSAGE_LIMITS.retryBaseSeconds;
  return Math.min(base * 2 ** Math.max(0, n - 1), MESSAGE_LIMITS.retryMaxSeconds);
}

/** Should a row that just failed be tried again, or parked as failed? */
export function shouldRetry(attempts) {
  return (Number.isInteger(attempts) ? attempts : 0) < MESSAGE_LIMITS.maxAttempts;
}

/** Coarse status for the message log: queued | sending | sent | failed | skipped. */
export function isRetryableStatus(status) {
  return status === "queued" || status === "sending";
}

/**
 * What a guardian meant by their reply. `paid` is the only intent that touches money (it opens a cash claim that a
 * teacher still has to verify); `stop` turns opt-in off; `balance` asks what is due.
 */
export function parseInboundIntent(body) {
  const text = typeof body === "string" ? body.trim().toLowerCase().slice(0, MESSAGE_LIMITS.inboundBodyMax) : "";
  if (!text) return "unknown";
  if (/^(stop|unsubscribe|band koro)\b/.test(text) || /^(বন্ধ|স্টপ)/.test(text)) return "stop";
  if (/^(help)\b/.test(text) || /^সাহায্য/.test(text)) return "help";
  if (/^(balance|due|baki)\b/.test(text) || /^(কত বাকি|বাকি|ব্যালেন্স)/.test(text)) return "balance";
  if (/^(1|paid|pay done|payment done|paid hoyeche|hoyechi)\b/.test(text) || /^(পেমেন্ট দিয়েছি|দিয়ে দিয়েছি|দিয়েছি|পেইড)/.test(text)) return "paid";
  if (/(paid|পেমেন্ট|দিয়েছি)/.test(text)) return "paid";
  return "unknown";
}

/** Counts for the dashboard: how many of each status in the current page of the log. */
export function summarizeMessages(rows) {
  const out = { total: 0, queued: 0, sending: 0, sent: 0, failed: 0, skipped: 0 };
  for (const row of Array.isArray(rows) ? rows : []) {
    out.total += 1;
    const key = MESSAGE_STATUSES.includes(row?.status) ? row.status : "queued";
    out[key] += 1;
  }
  return out;
}

/** dedupe key for an attendance alert, so a retried sweep can never send the same absence twice. */
export function alertDedupeKey(alertId) {
  return `alert:${Number(alertId)}`;
}

/** dedupe key for the "your invoice is ready" message of one invoice. */
export function invoiceCreatedDedupeKey(invoiceId) {
  return `invoice:${Number(invoiceId)}:created`;
}

/** dedupe key for a result notification: one per test result row. */
export function testResultDedupeKey(resultId) {
  return `result:${Number(resultId)}`;
}
