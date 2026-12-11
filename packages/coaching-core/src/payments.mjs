// Payment / invoice domain rules (Phase 4A). Pure functions: no DB, no clock. Money is whole BDT.
import { addDays } from "./syllabus.mjs";
import { daysBetween } from "./dates.mjs";

// Stored invoice status. "due" from the roadmap is derived (an unpaid invoice past its due date), not stored,
// so nothing has to flip a row when midnight passes.
export const INVOICE_STATUSES = Object.freeze(["pending", "claimed", "paid", "rejected", "void"]);
export const PAYMENT_METHODS = Object.freeze(["cash", "gateway"]);
export const PAYMENT_STATUSES = Object.freeze(["claimed", "verified", "rejected"]);
export const CLAIM_SOURCES = Object.freeze(["manual", "whatsapp", "gateway"]);
export const INVOICE_ACTIONS = Object.freeze(["claim", "mark_paid", "confirm", "reject", "void"]);

export const PAYMENT_LIMITS = Object.freeze({
  dueDayMin: 1,
  dueDayMax: 28, // every month has these days
  defaultDueDay: 10,
  noteMax: 300,
  /** A student who joins mid-month gets at least this many days to pay their first invoice. */
  newJoinGraceDays: 7,
  pageSizeMax: 100,
  pageSizeDefault: 50,
  recentPeriods: 12,
});

export function isPeriod(value) {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;
  return Number(value.slice(0, 4)) >= 2000;
}

/** "2026-12-02" -> "2026-12" */
export function periodOf(iso) { return iso.slice(0, 7); }
export function periodStart(period) { return `${period}-01`; }
export function periodEnd(period) {
  const y = Number(period.slice(0, 4));
  const m = Number(period.slice(5, 7));
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${period}-${String(last).padStart(2, "0")}`;
}
/** The last `n` periods ending at today's, newest first. */
export function recentPeriods(todayIso, n = PAYMENT_LIMITS.recentPeriods) {
  const out = [];
  let y = Number(todayIso.slice(0, 4));
  let m = Number(todayIso.slice(5, 7));
  for (let i = 0; i < n; i++) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) { m = 12; y -= 1; }
  }
  return out;
}

/**
 * Due date of an invoice: `dueDay` of the billing month, or - for a student who joined after the 1st - at least
 * `newJoinGraceDays` after they joined, whichever is later. (The invoice generator's SQL mirrors this rule.)
 */
export function dueDateFor({ period, dueDay, joinedAt }) {
  const base = `${period}-${String(dueDay).padStart(2, "0")}`;
  if (joinedAt && joinedAt > periodStart(period)) {
    const grace = addDays(joinedAt, PAYMENT_LIMITS.newJoinGraceDays);
    return grace > base ? grace : base;
  }
  return base;
}

/** Whole days past the due date (0 when not late yet). */
export function daysLate(dueIso, todayIso) {
  const due = dueDateIso(dueIso);
  const today = dueDateIso(todayIso);
  if (!due || !today) return 0;
  return Math.max(0, daysBetween(due, today));
}

/** "INV-202612-000123": stable, human-readable invoice number from the period and row id. */
export function invoiceNumber(period, id) {
  return `INV-${period.replace("-", "")}-${String(id).padStart(6, "0")}`;
}

/**
 * A stored due date as the calendar date it means: "YYYY-MM-DD".
 * `coaching_invoices.due_at` is a DATE, so a driver that hands back a Date gives UTC midnight of that day - never
 * shift it into a local timezone, or the due date moves a day for anyone east of UTC (Dhaka is UTC+6).
 */
export function dueDateIso(dueAt) {
  if (dueAt instanceof Date) return Number.isNaN(dueAt.getTime()) ? "" : dueAt.toISOString().slice(0, 10);
  const s = String(dueAt ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (!s) return "";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

/**
 * Is an invoice past its due date *by calendar day*? Due today is not overdue: both sides are compared as
 * date-only strings in the business timezone (Dhaka), never as an instant, so a due date is never "late" at
 * 00:00 UTC while the teacher's day has barely started.
 */
export function isOverdue(dueAt, todayIso) {
  const due = dueDateIso(dueAt);
  const today = dueDateIso(todayIso);
  if (!due || !today) return false;
  return due < today;
}

/** What the screens show: paid / claimed / rejected / void as stored, otherwise overdue or pending by date. */
export function displayStatus(inv, todayIso) {
  if (inv.status === "pending") return isOverdue(inv.dueAt, todayIso) ? "overdue" : "pending";
  return inv.status;
}

// action -> { from: [...], to }
const TRANSITIONS = Object.freeze({
  claim: { from: ["pending", "rejected"], to: "claimed" },
  mark_paid: { from: ["pending", "rejected"], to: "paid" },
  confirm: { from: ["claimed"], to: "paid" },
  // Confirming a claim that only covers part of the invoice: the money is verified, but the invoice is NOT settled,
  // so it goes back to `pending` and the remaining balance stays collectible (and reminders keep a reason to exist).
  confirm_partial: { from: ["claimed"], to: "pending" },
  reject: { from: ["claimed"], to: "rejected" },
  void: { from: ["pending", "rejected"], to: "void" },
});

/** The status an invoice moves to, or null when `action` is not allowed from `status`. */
export function nextInvoiceStatus(status, action) {
  const t = TRANSITIONS[action];
  return t && t.from.includes(status) ? t.to : null;
}

/**
 * Invoice statuses a hosted-checkout webhook may still settle. `void` is terminal: a checkout link minted before the
 * invoice was cancelled can be paid by the guardian afterwards, and that callback must never mark the invoice paid.
 * `paid` is terminal too (idempotency), and anything else unknown is refused rather than guessed.
 */
export const GATEWAY_PAYABLE_STATUSES = Object.freeze(["pending", "claimed", "rejected"]);

export function canApplyGatewayPayment(status) {
  return GATEWAY_PAYABLE_STATUSES.includes(status);
}

/**
 * What a confirmed gateway callback means for one invoice, decided before anything is written.
 *   already_paid   the invoice is already settled; the callback is a redelivery
 *   invoice_closed the invoice is void (or an unknown status); no ledger row, no status change
 *   amount_mismatch the callback amount is not the invoice amount
 *   applied        the invoice may transition to paid
 */
export function gatewayPaymentDecision({ invoiceStatus, invoiceAmount, paidAmount }) {
  if (invoiceStatus === "paid") return "already_paid";
  if (!canApplyGatewayPayment(invoiceStatus)) return "invoice_closed";
  if (Number(invoiceAmount) !== Number(paidAmount)) return "amount_mismatch";
  return "applied";
}

/** Whole 1..28, from a number or numeric string. */
export function validateDueDay(raw) {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && /^\d{1,2}$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
  if (!Number.isInteger(n) || n < PAYMENT_LIMITS.dueDayMin || n > PAYMENT_LIMITS.dueDayMax) {
    return { ok: false, error: `Due day must be ${PAYMENT_LIMITS.dueDayMin} to ${PAYMENT_LIMITS.dueDayMax}` };
  }
  return { ok: true, value: n };
}

/** Optional free-text note / reject reason: trimmed, empty -> null, max 300 characters. */
export function validatePaymentNote(raw) {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false, error: "Note must be text" };
  const v = raw.trim();
  if (v.length > PAYMENT_LIMITS.noteMax) return { ok: false, error: `Note is too long (max ${PAYMENT_LIMITS.noteMax} characters)` };
  return { ok: true, value: v || null };
}

/**
 * Totals for a set of invoices ({ amount, status, dueAt }). Void invoices are ignored.
 *  billed       everything invoiced
 *  paid         collected (verified)
 *  claimed      guardian says paid, waiting for the teacher to verify
 *  outstanding  "koto baki": pending + rejected + claimed (not collected yet)
 *  overdue      outstanding invoices past their due date and not merely waiting for verification
 */
export function summarizeInvoices(rows, todayIso) {
  const s = {
    count: 0, billed: 0,
    paidCount: 0, paid: 0,
    claimedCount: 0, claimed: 0,
    outstandingCount: 0, outstanding: 0,
    overdueCount: 0, overdue: 0,
    collectionPct: 0,
  };
  for (const r of rows) {
    if (r.status === "void") continue;
    s.count++; s.billed += r.amount;
    if (r.status === "paid") { s.paidCount++; s.paid += r.amount; continue; }
    s.outstandingCount++; s.outstanding += r.amount;
    if (r.status === "claimed") { s.claimedCount++; s.claimed += r.amount; continue; }
    if (isOverdue(r.dueAt, todayIso)) { s.overdueCount++; s.overdue += r.amount; }
  }
  s.collectionPct = s.billed ? Math.round((s.paid * 100) / s.billed) : 0;
  return s;
}

/**
 * What confirming one claim should do to its invoice. A student may claim less than the invoice asks (they paid
 * 500 of 2000 taka), so "confirm" must not settle the invoice on the strength of any claim: the verified sum
 * decides. `settled` false means the invoice stays collectible and `remaining` is what is still owed.
 */
export function claimSettlement({ invoiceAmount, verifiedSoFar = 0, claimAmount }) {
  const invoice = Math.max(0, Math.trunc(Number(invoiceAmount) || 0));
  const before = Math.max(0, Math.trunc(Number(verifiedSoFar) || 0));
  const claim = Math.max(0, Math.trunc(Number(claimAmount) || 0));
  const total = before + claim;
  const remaining = Math.max(0, invoice - total);
  return { settled: remaining === 0, total, remaining, overpaid: Math.max(0, total - invoice) };
}

/**
 * What is still owed on an invoice given the money already verified in the ledger. Never negative: an invoice that
 * was over-collected owes 0, and a caller writing a new payment must not add anything on top of it.
 */
export function outstandingAmount(invoiceAmount, verifiedSoFar = 0) {
  const invoice = Math.max(0, Math.trunc(Number(invoiceAmount) || 0));
  const before = Math.max(0, Math.trunc(Number(verifiedSoFar) || 0));
  return Math.max(0, invoice - before);
}
