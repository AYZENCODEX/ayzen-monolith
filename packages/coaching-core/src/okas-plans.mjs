/**
 * Okas subscription tiers, as the owner stated them.
 *
 * The price list is deliberately NOT a formula. The owner first gave four
 * ambiguous ratio notes ("OKAS GO=.5O", "OKAS XP= .25", "OKAS HEXA = 2",
 * "OKAS LITE PRICE ER UPOR DEPEND KORE") and then replaced them with literal
 * monthly prices per tier, plus a "+" variant for Go, XP and Hexa, and finally
 * "Lite okas go er half" -> lite is 625, exactly half of Go's 1,250. Nothing here
 * multiplies anything at runtime. Every tier carries the literal facts we were given, plus
 * an admin override path so a tier can be corrected from the UI without a deploy.
 *
 * priceBdt === null means "not stated yet" and every consumer must render it as
 * "not set", never as zero.
 */

export const OKAS_PLAN_BASES = Object.freeze(["flat", "ratio", "per_student"]);

export const OKAS_PLAN_CATALOG = Object.freeze([
  Object.freeze({
    key: "go",
    name: "Okas Go",
    priceBdt: 1250,
    priceLabel: "1.25K",
    studentLimit: 50,
    basis: "flat",
    multiplierHint: null,
    stated: Object.freeze(["price 1.25K", "capacity 50"]),
  }),
  Object.freeze({
    key: "go_plus",
    name: "Okas Go+",
    priceBdt: 1750,
    priceLabel: "1.75K",
    studentLimit: null,
    basis: "flat",
    multiplierHint: null,
    stated: Object.freeze(["price 1.75K", "capacity not stated"]),
  }),
  Object.freeze({
    key: "go_premium",
    name: "Okas Go Premium",
    priceBdt: 3000,
    priceLabel: "3K",
    studentLimit: 100,
    basis: "flat",
    multiplierHint: null,
    stated: Object.freeze(["price 3K", "capacity 100"]),
  }),
  Object.freeze({
    key: "xp",
    name: "Okas XP",
    priceBdt: 2500,
    priceLabel: "2.5K",
    studentLimit: 200,
    basis: "flat",
    multiplierHint: null,
    stated: Object.freeze(["price 2.5K", "capacity 200"]),
  }),
  Object.freeze({
    key: "xp_plus",
    name: "Okas XP+",
    priceBdt: 3500,
    priceLabel: "3.5K",
    studentLimit: null,
    basis: "flat",
    multiplierHint: null,
    stated: Object.freeze(["price 3.5K", "capacity not stated"]),
  }),
  Object.freeze({
    key: "hexa",
    name: "Okas Hexa",
    priceBdt: 3750,
    priceLabel: "3.75K",
    studentLimit: 300,
    basis: "flat",
    multiplierHint: null,
    stated: Object.freeze(["price 3.75K", "capacity 300"]),
  }),
  Object.freeze({
    key: "hexa_plus",
    name: "Okas Hexa+",
    priceBdt: 5250,
    priceLabel: "5.25K",
    studentLimit: null,
    basis: "flat",
    multiplierHint: null,
    stated: Object.freeze(["price 5.25K", "capacity not stated"]),
  }),
  Object.freeze({
    key: "lite",
    name: "Okas Lite",
    // Owner, final: "Lite okas go er half" -> half of Okas Go's stated 1,250 = 625 BDT.
    priceBdt: 625,
    priceLabel: "625",
    studentLimit: 50,
    basis: "flat",
    multiplierHint: null,
    stated: Object.freeze(["price 625 (half of Okas Go 1,250)", "capacity 50"]),
  }),
]);

const BY_KEY = new Map(OKAS_PLAN_CATALOG.map((p) => [p.key, p]));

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
  const plan = okasPlan(key);
  if (!plan) return null;
  const priceBdt = override && override.priceBdt != null ? Number(override.priceBdt) : plan.priceBdt;
  const studentLimit = override && override.studentLimit != null ? Number(override.studentLimit) : plan.studentLimit;
  return {
    key: plan.key,
    name: plan.name,
    priceBdt,
    priceLabel: plan.priceLabel,
    studentLimit,
    basis: plan.basis,
    multiplierHint: plan.multiplierHint,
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
 * A quote only exists when the number is known.
 * - flat: priceBdt as-is.
 * - per_student: needs a per-student amount (admin), else unknown.
 * - ratio: needs an explicit percentage/multiplier to be agreed, so unknown.
 * Returns null for "cannot price yet": callers must display that, not 0.
 */
export function okasPlanQuote(plan, students = null) {
  if (!plan) return null;
  if (plan.priceBdt != null) return { totalBdt: plan.priceBdt, sortable: true };
  if (plan.basis === "per_student" && plan.perStudentBdt != null && Number.isInteger(students)) {
    return { totalBdt: plan.perStudentBdt * students, sortable: true };
  }
  return null;
}

/** Capacity check that tolerates an unset limit (unknown = allowed, flagged). */
export function okasCapacity(plan, activeStudents) {
  if (!plan || plan.studentLimit == null) return { known: false, allowed: true, left: null, full: false };
  const left = Math.max(0, plan.studentLimit - activeStudents);
  return { known: true, allowed: activeStudents < plan.studentLimit, left, full: left === 0 };
}
