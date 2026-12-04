// Teacher subscription plans (BDT / month). Decided: 50→800, 100→1500, 200→3000, 300→4500.
// Above the top tier: 20 tk per extra student.
export const PLANS = Object.freeze([
  Object.freeze({ key: "starter", studentLimit: 50, priceBdt: 800 }),
  Object.freeze({ key: "standard", studentLimit: 100, priceBdt: 1500 }),
  Object.freeze({ key: "growth", studentLimit: 200, priceBdt: 3000 }),
  Object.freeze({ key: "pro", studentLimit: 300, priceBdt: 4500 }),
]);

export const EXTRA_STUDENT_PRICE_BDT = 20;
export const WARN_AT_RATIO = 0.9;

function assertCount(n) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError("studentCount must be a non-negative integer");
}

/** Cheapest plan that fits `studentCount`, plus overage above the top tier. */
export function priceForStudents(studentCount) {
  assertCount(studentCount);
  const top = PLANS[PLANS.length - 1];
  const plan = PLANS.find((p) => studentCount <= p.studentLimit) ?? top;
  const extraStudents = Math.max(0, studentCount - top.studentLimit);
  const extraBdt = extraStudents * EXTRA_STUDENT_PRICE_BDT;
  return { plan: plan.key, baseBdt: plan.priceBdt, extraStudents, extraBdt, totalBdt: plan.priceBdt + extraBdt };
}

/** Can a teacher on `planKey` enroll one more student? Above "pro" is allowed (billed as extra). */
export function canEnroll(planKey, currentStudents) {
  assertCount(currentStudents);
  const plan = PLANS.find((p) => p.key === planKey);
  if (!plan) throw new RangeError(`unknown plan: ${planKey}`);
  if (plan.key === "pro") return { allowed: true, billedAsExtra: currentStudents + 1 > plan.studentLimit };
  return { allowed: currentStudents + 1 <= plan.studentLimit, billedAsExtra: false };
}

export function nearLimit(planKey, currentStudents) {
  const plan = PLANS.find((p) => p.key === planKey);
  if (!plan) throw new RangeError(`unknown plan: ${planKey}`);
  return currentStudents >= Math.floor(plan.studentLimit * WARN_AT_RATIO);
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
