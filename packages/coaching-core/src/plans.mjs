// Plan keys, prices and capacities live in ./okas-plans.mjs (the single catalog).
// This file only holds the usage rules that apply to every plan: message caps and lapse.

function assertCount(n) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError("studentCount must be a non-negative integer");
}

/**
 * Phase 8 — messages a workspace may send per calendar month, by plan.
 * Roadmap: roughly 8 messages per billed student, with a floor so a tiny batch still gets its alerts.
 */
export const MESSAGE_CAP_PER_STUDENT = 8;
export const MESSAGE_CAP_FLOOR = 40;

export function monthlyMessageCap(studentCount) {
  assertCount(studentCount);
  return Math.max(MESSAGE_CAP_FLOOR, Math.max(0, studentCount) * MESSAGE_CAP_PER_STUDENT);
}

/**
 * Allowance for a resolved plan: `null` means unlimited (Go+, XP+, Hexa+, every Premium, Corpo),
 * otherwise the per-student cap used by the payment-alert tiers.
 */
export function monthlyMessageCapForPlan(plan, studentCount) {
  if (plan && plan.unlimitedAlerts) return null;
  return monthlyMessageCap(studentCount);
}

/**
 * A subscription lapses when its paid period is over and the grace window has passed.
 * Lapse never deletes anything: new enrollments and outgoing alerts pause, data stays.
 */
export const LAPSE_GRACE_DAYS = 7;

export function isLapsed(periodEnd, now = new Date(), graceDays = LAPSE_GRACE_DAYS) {
  if (!periodEnd) return false;
  const end = new Date(`${String(periodEnd).slice(0, 10)}T23:59:59Z`);
  if (Number.isNaN(end.getTime())) return false;
  return now.getTime() > end.getTime() + graceDays * 86400000;
}
