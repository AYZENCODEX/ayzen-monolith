/**
 * Okas subscription catalog: the ONE place plan keys, prices, capacities and entitlements live.
 *
 * Owner-stated price list (BDT / month). Nothing here is a formula; every tier carries the literal
 * numbers the owner gave, and a workspace override row can correct price or capacity without a deploy.
 *
 *   Lite      50 students     700 (payment alert)            Lite+  1,000 (+ test, schedule)
 *   Go       100 students  1,250 (payment alert)   Go+     1,750 (all alerts, unlimited)
 *            Go Premium 3,250 (personal assistant + payment calls)
 *   XP       200 students  2,500 / XP+ 3,500 / XP Premium 5,500   (same features as Go family)
 *   Hexa     300 students  3,750 / Hexa+ 5,250 / Hexa Premium 8,500
 *   Corpo    over 300 students: custom, talk to us
 *
 * Above its capacity a fixed tier bills `overagePerStudentBdt` (20) per extra student until the
 * workspace moves up to a bigger tier. Corpo is contact-only and never auto-priced.
 *
 * priceBdt === null means "not stated" and every consumer must render it as "not set", never as zero.
 */

export const OKAS_PLAN_BASES = Object.freeze(["flat", "contact"]);
export const OKAS_PLAN_FAMILIES = Object.freeze(["lite", "go", "xp", "hexa", "corpo"]);
export const OKAS_PLAN_VARIANTS = Object.freeze(["base", "plus", "premium"]);

/** Alert kinds a plan may include. `payment` is the floor every paid tier has. */
export const OKAS_ALERT_KINDS = Object.freeze(["payment", "schedule", "absence", "test"]);

/** Extra students above a fixed tier's capacity are billed at this rate until the owner upgrades. */
export const OVERAGE_PER_STUDENT_BDT = 20;
export const WARN_AT_RATIO = 0.9;

const PAYMENT_ONLY = Object.freeze(["payment"]);
const LITE_PLUS_ALERTS = Object.freeze(["payment", "schedule", "test"]);
const ALL_ALERTS = Object.freeze(["payment", "schedule", "absence", "test"]);

function tier(def) {
  return Object.freeze({
    contactOnly: false,
    minStudents: 0,
    overagePerStudentBdt: OVERAGE_PER_STUDENT_BDT,
    unlimitedAlerts: false,
    personalAssistant: false,
    paymentCalls: false,
    multiplierHint: null,
    ...def,
    alerts: Object.freeze([...def.alerts]),
    stated: Object.freeze([...def.stated]),
  });
}

export const OKAS_PLAN_CATALOG = Object.freeze([
  tier({ key: "lite", name: "Okas Lite", family: "lite", variant: "base", sortOrder: 1, priceBdt: 700, priceLabel: "0.7K", studentLimit: 50, basis: "flat", alerts: PAYMENT_ONLY, tagline: "Payment alerts for a small batch.", stated: ["price 0.7K", "capacity 50", "payment alert"] }),
  tier({ key: "lite_plus", name: "Okas Lite+", family: "lite", variant: "plus", sortOrder: 2, priceBdt: 1000, priceLabel: "1K", studentLimit: 50, basis: "flat", alerts: LITE_PLUS_ALERTS, tagline: "Payment, schedule and test alerts.", stated: ["price 1K", "capacity 50", "test, schedule and payment alerts"] }),

  tier({ key: "go", name: "Okas Go", family: "go", variant: "base", sortOrder: 3, priceBdt: 1250, priceLabel: "1.25K", studentLimit: 100, basis: "flat", alerts: PAYMENT_ONLY, tagline: "Payment alerts for up to 100 students.", stated: ["price 1.25K", "capacity 100", "payment alert", "20 BDT per extra student"] }),
  tier({ key: "go_plus", name: "Okas Go+", family: "go", variant: "plus", sortOrder: 4, priceBdt: 1750, priceLabel: "1.75K", studentLimit: 100, basis: "flat", alerts: ALL_ALERTS, unlimitedAlerts: true, tagline: "Unlimited payment, schedule, absence and test alerts.", stated: ["price 1.75K", "capacity 100", "unlimited alerts: payment, schedule, absence, test"] }),
  tier({ key: "go_premium", name: "Okas Go Premium", family: "go", variant: "premium", sortOrder: 5, priceBdt: 3250, priceLabel: "3.25K", studentLimit: 100, basis: "flat", alerts: ALL_ALERTS, unlimitedAlerts: true, personalAssistant: true, paymentCalls: true, tagline: "A personal assistant does your app data entry and calls for payments.", stated: ["price 3.25K", "capacity 100", "personal assistant does data entry", "payment calls"] }),

  tier({ key: "xp", name: "Okas XP", family: "xp", variant: "base", sortOrder: 6, priceBdt: 2500, priceLabel: "2.5K", studentLimit: 200, basis: "flat", alerts: PAYMENT_ONLY, tagline: "Okas Go for twice the students.", stated: ["price 2.5K", "capacity 200", "payment alert"] }),
  tier({ key: "xp_plus", name: "Okas XP+", family: "xp", variant: "plus", sortOrder: 7, priceBdt: 3500, priceLabel: "3.5K", studentLimit: 200, basis: "flat", alerts: ALL_ALERTS, unlimitedAlerts: true, tagline: "Go+ features for up to 200 students.", stated: ["price 3.5K", "capacity 200", "same as Go+"] }),
  tier({ key: "xp_premium", name: "Okas XP Premium", family: "xp", variant: "premium", sortOrder: 8, priceBdt: 5500, priceLabel: "5.5K", studentLimit: 200, basis: "flat", alerts: ALL_ALERTS, unlimitedAlerts: true, personalAssistant: true, paymentCalls: true, tagline: "Go Premium service for up to 200 students.", stated: ["price 5.5K", "capacity 200", "same as Go Premium"] }),

  tier({ key: "hexa", name: "Okas Hexa", family: "hexa", variant: "base", sortOrder: 9, priceBdt: 3750, priceLabel: "3.75K", studentLimit: 300, basis: "flat", alerts: PAYMENT_ONLY, tagline: "Payment alerts for up to 300 students.", stated: ["price 3.75K", "capacity 300"] }),
  tier({ key: "hexa_plus", name: "Okas Hexa+", family: "hexa", variant: "plus", sortOrder: 10, priceBdt: 5250, priceLabel: "5.25K", studentLimit: 300, basis: "flat", alerts: ALL_ALERTS, unlimitedAlerts: true, tagline: "Unlimited alerts for up to 300 students.", stated: ["price 5.25K", "capacity 300"] }),
  tier({ key: "hexa_premium", name: "Okas Hexa Premium", family: "hexa", variant: "premium", sortOrder: 11, priceBdt: 8500, priceLabel: "8.5K", studentLimit: 300, basis: "flat", alerts: ALL_ALERTS, unlimitedAlerts: true, personalAssistant: true, paymentCalls: true, tagline: "Assistant-run operations for up to 300 students.", stated: ["price 8.5K", "capacity 300"] }),

  tier({ key: "corpo", name: "Okas Corpo", family: "corpo", variant: "base", sortOrder: 12, priceBdt: null, priceLabel: "Custom", studentLimit: null, minStudents: 301, basis: "contact", contactOnly: true, overagePerStudentBdt: 0, alerts: ALL_ALERTS, unlimitedAlerts: true, personalAssistant: true, paymentCalls: true, tagline: "More than 300 students. Talk to us and we will build a plan.", stated: ["over 300 students", "priced with you"] }),
]);

const BY_KEY = new Map(OKAS_PLAN_CATALOG.map((p) => [p.key, p]));

/** Keys of the retired starter/standard/growth/pro plans, mapped to the tier with the same entitlements. */
export const LEGACY_PLAN_KEY_MAP = Object.freeze({
  starter: "go_plus",
  standard: "go_plus",
  growth: "xp_plus",
  pro: "hexa_plus",
});

/** Resolve any stored key (current or retired) to a current catalog key, or null if unknown. */
export function normalizePlanKey(key) {
  const k = String(key ?? "");
  if (BY_KEY.has(k)) return k;
  return LEGACY_PLAN_KEY_MAP[k] ?? null;
}

export function okasPlanKeys() {
  return OKAS_PLAN_CATALOG.map((p) => p.key);
}

export function okasPlan(key) {
  return BY_KEY.get(String(key)) ?? null;
}

export const PLAN_OVERRIDE_LIMITS = Object.freeze({
  priceMax: 10_000_000,
  studentLimitMin: 1,
  studentLimitMax: 20_000,
});

/**
 * Merge the catalog with an admin override row (may be null/undefined).
 * `source` tells the UI whether a number is ours or the owner's edit.
 */
export function resolveOkasPlan(key, override = null) {
  const plan = okasPlan(normalizePlanKey(key));
  if (!plan) return null;
  const priceBdt = override && override.priceBdt != null ? Number(override.priceBdt) : plan.priceBdt;
  const studentLimit = override && override.studentLimit != null ? Number(override.studentLimit) : plan.studentLimit;
  return {
    key: plan.key,
    name: plan.name,
    family: plan.family,
    variant: plan.variant,
    sortOrder: plan.sortOrder,
    priceBdt,
    priceLabel: plan.priceLabel,
    studentLimit,
    minStudents: plan.minStudents,
    overagePerStudentBdt: plan.overagePerStudentBdt,
    contactOnly: plan.contactOnly,
    basis: plan.basis,
    multiplierHint: plan.multiplierHint,
    alerts: plan.alerts,
    unlimitedAlerts: plan.unlimitedAlerts,
    personalAssistant: plan.personalAssistant,
    paymentCalls: plan.paymentCalls,
    tagline: plan.tagline,
    stated: plan.stated,
    priceSource: override && override.priceBdt != null ? "override" : priceBdt != null ? "catalog" : "unset",
    limitSource: override && override.studentLimit != null ? "override" : studentLimit != null ? "catalog" : "unset",
  };
}

/** Validate an admin edit before it is written. Integers only, no silent clamps. */
export function validatePlanOverride(input) {
  const errors = {};
  let priceBdt = null;
  let studentLimit = null;

  if (input && input.priceBdt !== undefined && input.priceBdt !== null && input.priceBdt !== "") {
    const n = Number(input.priceBdt);
    if (!Number.isInteger(n) || n < 0 || n > PLAN_OVERRIDE_LIMITS.priceMax) {
      errors.priceBdt = `Price must be a whole amount from 0 to ${PLAN_OVERRIDE_LIMITS.priceMax}.`;
    } else priceBdt = n;
  }

  if (input && input.studentLimit !== undefined && input.studentLimit !== null && input.studentLimit !== "") {
    const n = Number(input.studentLimit);
    if (
      !Number.isInteger(n) ||
      n < PLAN_OVERRIDE_LIMITS.studentLimitMin ||
      n > PLAN_OVERRIDE_LIMITS.studentLimitMax
    ) {
      errors.studentLimit = `Student limit must be a whole number from ${PLAN_OVERRIDE_LIMITS.studentLimitMin} to ${PLAN_OVERRIDE_LIMITS.studentLimitMax}.`;
    } else studentLimit = n;
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { priceBdt, studentLimit } };
}

/**
 * What a workspace owes for `students` active students on `plan`.
 * - Contact-only (Corpo) or unpriced tiers: null, because the number is not known. Callers show "talk to us".
 * - Otherwise base price plus overage per student above the capacity.
 */
export function okasPlanQuote(plan, students = null) {
  if (!plan || plan.contactOnly || plan.priceBdt == null) return null;
  const count = Number.isInteger(students) && students > 0 ? students : 0;
  const extraStudents = plan.studentLimit != null ? Math.max(0, count - plan.studentLimit) : 0;
  const extraBdt = extraStudents * (plan.overagePerStudentBdt ?? 0);
  return {
    baseBdt: plan.priceBdt,
    extraStudents,
    extraBdt,
    totalBdt: plan.priceBdt + extraBdt,
    sortable: true,
  };
}

/** Capacity check that tolerates an unset limit (unknown = allowed, flagged). */
export function okasCapacity(plan, activeStudents) {
  if (!plan || plan.studentLimit == null) return { known: false, allowed: true, left: null, full: false };
  const left = Math.max(0, plan.studentLimit - activeStudents);
  return { known: true, allowed: activeStudents < plan.studentLimit, left, full: left === 0 };
}

/**
 * Can one more student be enrolled? Going past capacity is never blocked: it is billed as extra
 * until the owner upgrades. Only a lapsed subscription (handled by the caller) stops enrollment.
 */
export function canEnrollOnPlan(plan, currentStudents) {
  if (!plan) return { allowed: false, billedAsExtra: false };
  if (plan.studentLimit == null) return { allowed: true, billedAsExtra: false };
  return { allowed: true, billedAsExtra: currentStudents + 1 > plan.studentLimit };
}

export function nearPlanLimit(plan, currentStudents) {
  if (!plan || plan.studentLimit == null) return false;
  return currentStudents >= Math.floor(plan.studentLimit * WARN_AT_RATIO);
}

/** Does this plan include the alert kind (`payment`, `schedule`, `absence`, `test`)? */
export function planAllowsAlert(plan, kind) {
  if (!plan) return false;
  return plan.alerts.includes(kind);
}

/**
 * The nearest upgrade that is worth suggesting, or null.
 * - More students than Corpo's threshold: Corpo (talk to us).
 * - Current plan's overage makes it cost at least as much as the next tier of the same variant: that tier.
 * Never suggests a downgrade.
 */
export function suggestUpgrade(plan, students, overrides = {}) {
  if (!plan || plan.contactOnly) return null;
  const current = okasPlanQuote(plan, students);
  if (!current || current.extraStudents === 0) return null;
  const sameVariant = OKAS_PLAN_CATALOG
    .filter((p) => !p.contactOnly && p.variant === plan.variant && p.studentLimit > (plan.studentLimit ?? 0))
    .map((p) => resolveOkasPlan(p.key, overrides[p.key] ?? null))
    .sort((a, b) => a.studentLimit - b.studentLimit);
  for (const next of sameVariant) {
    const q = okasPlanQuote(next, students);
    if (q && q.totalBdt <= current.totalBdt) {
      return { planKey: next.key, totalBdt: q.totalBdt, savesBdt: current.totalBdt - q.totalBdt, reason: "cheaper_than_overage" };
    }
  }
  if (students > 300) return { planKey: "corpo", totalBdt: null, savesBdt: null, reason: "above_hexa" };
  return null;
}
