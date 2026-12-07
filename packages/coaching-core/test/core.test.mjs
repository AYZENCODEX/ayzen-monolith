import test from "node:test";
import assert from "node:assert/strict";
import { monthlyMessageCap, monthlyMessageCapForPlan, MESSAGE_CAP_FLOOR } from "../src/plans.mjs";
import {
  okasPlan, resolveOkasPlan, okasPlanQuote, canEnrollOnPlan, nearPlanLimit, normalizePlanKey, LEGACY_PLAN_KEY_MAP,
} from "../src/okas-plans.mjs";
import { can, OWNER_ONLY_PERMISSIONS } from "../src/roles.mjs";
import { navForRole, NAV } from "../src/nav.mjs";

const plan = (k) => resolveOkasPlan(k);

test("quote is the flat price up to capacity", () => {
  assert.equal(okasPlanQuote(plan("go"), 0).totalBdt, 1250);
  assert.equal(okasPlanQuote(plan("go"), 100).totalBdt, 1250);
  assert.equal(okasPlanQuote(plan("xp"), 200).totalBdt, 2500);
  assert.equal(okasPlanQuote(plan("hexa"), 300).totalBdt, 3750);
  assert.equal(okasPlanQuote(plan("lite"), 50).totalBdt, 700);
});

test("above capacity: 20 tk per extra student until the owner upgrades", () => {
  const q = okasPlanQuote(plan("go"), 110);
  assert.equal(q.extraStudents, 10);
  assert.equal(q.extraBdt, 200);
  assert.equal(q.totalBdt, 1450);
  assert.equal(okasPlanQuote(plan("lite_plus"), 60).totalBdt, 1000 + 10 * 20);
});

test("Corpo and unpriced tiers never produce a number", () => {
  assert.equal(okasPlanQuote(plan("corpo"), 400), null);
  assert.equal(okasPlanQuote({ priceBdt: null, studentLimit: 10, overagePerStudentBdt: 20, contactOnly: false }, 5), null);
});

test("enrollment past capacity is billed, not blocked", () => {
  assert.deepEqual(canEnrollOnPlan(plan("go"), 99), { allowed: true, billedAsExtra: false });
  assert.deepEqual(canEnrollOnPlan(plan("go"), 100), { allowed: true, billedAsExtra: true });
  assert.deepEqual(canEnrollOnPlan(plan("corpo"), 900), { allowed: true, billedAsExtra: false });
});

test("90% warning", () => {
  assert.equal(nearPlanLimit(plan("go"), 89), false);
  assert.equal(nearPlanLimit(plan("go"), 90), true);
  assert.equal(nearPlanLimit(plan("corpo"), 5000), false);
});

test("retired plan keys resolve to a current tier with the same entitlements", () => {
  for (const [old, now] of Object.entries(LEGACY_PLAN_KEY_MAP)) {
    assert.equal(normalizePlanKey(old), now);
    assert.equal(okasPlan(now).unlimitedAlerts, true);
  }
  assert.equal(normalizePlanKey("go"), "go");
  assert.equal(normalizePlanKey("nope"), null);
});

test("message allowance: unlimited tiers have no cap, payment tiers keep the per-student cap", () => {
  assert.equal(monthlyMessageCap(0), MESSAGE_CAP_FLOOR);
  assert.equal(monthlyMessageCapForPlan(plan("go_plus"), 80), null);
  assert.equal(monthlyMessageCapForPlan(plan("go_premium"), 80), null);
  assert.equal(monthlyMessageCapForPlan(plan("go"), 80), 640);
  assert.equal(monthlyMessageCapForPlan(plan("lite"), 5), MESSAGE_CAP_FLOOR);
});

test("only the owner can manage subscriptions, plans and overrides", () => {
  for (const perm of OWNER_ONLY_PERMISSIONS) {
    assert.equal(can("owner", perm), true, `owner ${perm}`);
    assert.equal(can("assistant", perm), false, `assistant ${perm}`);
    assert.equal(can("teacher", perm), false, `teacher ${perm}`);
    assert.equal(can("stranger", perm), false, `stranger ${perm}`);
  }
  assert.equal(can("assistant", "plans.override"), false);
  assert.equal(can("assistant", "subscription.manage"), false);
});

test("roles and nav", () => {
  assert.equal(can("owner", "payments.verify"), true);
  assert.equal(can("assistant", "payments.verify"), false);
  const ownerKeys = navForRole("owner").map((i) => i.key);
  assert.deepEqual(ownerKeys, NAV.map((i) => i.key));
  const asst = navForRole("assistant");
  assert.ok(asst.find((i) => i.key === "presence"));
  assert.equal(asst.find((i) => i.key === "subscription"), undefined);
  assert.equal(asst.find((i) => i.key === "settings"), undefined);
  assert.equal(navForRole("stranger").length, 0);
});
