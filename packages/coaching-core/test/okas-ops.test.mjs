import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OKAS_PLAN_CATALOG,
  okasPlan,
  okasPlanKeys,
  resolveOkasPlan,
  validatePlanOverride,
  okasCapacity,
  okasPlanQuote,
  planAllowsAlert,
  suggestUpgrade,
} from "../src/okas-plans.mjs";
import {
  quickView,
  planBatchMerge,
  planStudentMigration,
  canTransitionAbsenceRequest,
  canTransitionBackupRequest,
  validateAbsenceRequest,
  validateBackupRequest,
  attendanceHeatmap,
} from "../src/okas-ops.mjs";

test("catalog keeps every literal tier and price the owner gave", () => {
  assert.deepEqual(okasPlanKeys(), [
    "lite", "lite_plus", "go", "go_plus", "go_premium",
    "xp", "xp_plus", "xp_premium", "hexa", "hexa_plus", "hexa_premium", "corpo",
  ]);
  const prices = {
    lite: 700, lite_plus: 1000, go: 1250, go_plus: 1750, go_premium: 3250,
    xp: 2500, xp_plus: 3500, xp_premium: 5500, hexa: 3750, hexa_plus: 5250, hexa_premium: 8500, corpo: null,
  };
  for (const [key, price] of Object.entries(prices)) assert.equal(okasPlan(key).priceBdt, price, key);
  const limits = {
    lite: 50, lite_plus: 50, go: 100, go_plus: 100, go_premium: 100,
    xp: 200, xp_plus: 200, xp_premium: 200, hexa: 300, hexa_plus: 300, hexa_premium: 300, corpo: null,
  };
  for (const [key, limit] of Object.entries(limits)) assert.equal(okasPlan(key).studentLimit, limit, key);
  assert.equal(OKAS_PLAN_CATALOG.length, 12);
  assert.equal(okasPlan("corpo").contactOnly, true);
  assert.equal(okasPlan("corpo").minStudents, 301);
  const keys = okasPlanKeys();
  assert.equal(new Set(keys).size, keys.length, "plan keys are unique");
});

test("each tier carries the entitlements the owner described", () => {
  assert.deepEqual([...okasPlan("go").alerts], ["payment"]);
  assert.deepEqual([...okasPlan("lite").alerts], ["payment"]);
  assert.deepEqual([...okasPlan("lite_plus").alerts].sort(), ["payment", "schedule", "test"]);
  for (const k of ["go_plus", "xp_plus", "hexa_plus"]) {
    assert.deepEqual([...okasPlan(k).alerts].sort(), ["absence", "payment", "schedule", "test"], k);
    assert.equal(okasPlan(k).unlimitedAlerts, true, k);
    assert.equal(okasPlan(k).personalAssistant, false, k);
  }
  for (const k of ["go_premium", "xp_premium", "hexa_premium"]) {
    assert.equal(okasPlan(k).personalAssistant, true, k);
    assert.equal(okasPlan(k).paymentCalls, true, k);
    assert.equal(okasPlan(k).unlimitedAlerts, true, k);
  }
  for (const k of ["go", "xp", "hexa", "lite"]) {
    assert.equal(okasPlan(k).unlimitedAlerts, false, k);
    assert.equal(okasPlan(k).personalAssistant, false, k);
  }
  assert.equal(planAllowsAlert(okasPlan("go"), "absence"), false);
  assert.equal(planAllowsAlert(okasPlan("go_plus"), "absence"), true);
});

test("prices are literal facts, never multiplied from another tier", () => {
  for (const key of okasPlanKeys()) {
    assert.equal(okasPlan(key).multiplierHint, null, `${key} must not carry a multiplier`);
  }
  // XP happens to be exactly 2x Go, but Go+ -> XP+ (1750 -> 3500) and Go Premium -> XP Premium (3250 -> 5500) are not.
  assert.notEqual(okasPlan("xp_premium").priceBdt, okasPlan("go_premium").priceBdt * 2);
  assert.deepEqual(okasPlanQuote(resolveOkasPlan("hexa"), 300), {
    baseBdt: 3750, extraStudents: 0, extraBdt: 0, totalBdt: 3750, sortable: true,
  });
});

test("upgrade suggestion appears when overage costs more than the next tier", () => {
  const go = resolveOkasPlan("go");
  assert.equal(suggestUpgrade(go, 100), null);
  // 125 students on Go: 1250 + 25*20 = 1750; XP is 2500, so staying is cheaper.
  assert.equal(suggestUpgrade(go, 125), null);
  // 160 students on Go: 1250 + 60*20 = 2450 < 2500, still cheaper to stay.
  assert.equal(suggestUpgrade(go, 160), null);
  // 170 students on Go: 1250 + 70*20 = 2650 > 2500, so XP saves 150.
  const s = suggestUpgrade(go, 170);
  assert.equal(s.planKey, "xp");
  assert.equal(s.savesBdt, 150);
  // Above 300 on Hexa there is no bigger priced tier: talk to us.
  assert.equal(suggestUpgrade(resolveOkasPlan("hexa"), 400).planKey, "corpo");
  assert.equal(suggestUpgrade(resolveOkasPlan("corpo"), 900), null);
});

test("admin override wins and is labelled as an override", () => {
  const p = resolveOkasPlan("lite", { priceBdt: 300, studentLimit: 60 });
  assert.equal(p.priceBdt, 300);
  assert.equal(p.studentLimit, 60);
  assert.equal(p.priceSource, "override");
  assert.equal(p.limitSource, "override");
  assert.equal(okasPlanQuote(p, 60).totalBdt, 300);
  assert.equal(resolveOkasPlan("nope"), null);
});

test("override validation rejects fractional and negative numbers", () => {
  assert.equal(validatePlanOverride({ priceBdt: 12.5 }).ok, false);
  assert.equal(validatePlanOverride({ priceBdt: -1 }).ok, false);
  assert.equal(validatePlanOverride({ studentLimit: 0 }).ok, false);
  const ok = validatePlanOverride({ priceBdt: 1250, studentLimit: 50 });
  assert.deepEqual(ok, { ok: true, value: { priceBdt: 1250, studentLimit: 50 } });
  assert.deepEqual(validatePlanOverride({}), { ok: true, value: { priceBdt: null, studentLimit: null } });
});

test("capacity treats an unset limit as unknown, not full", () => {
  const corpo = resolveOkasPlan("corpo");
  assert.deepEqual(okasCapacity(corpo, 500), { known: false, allowed: true, left: null, full: false });
  const go = resolveOkasPlan("go");
  assert.equal(okasCapacity(go, 99).left, 1);
  assert.equal(okasCapacity(go, 100).full, true);
});

test("quick view: absence rate and test percentage", () => {
  const q = quickView({
    attendance: { present: 8, absent: 2, late: 0, expected: 10 },
    tests: [{ marks: 18, total: 20 }, { marks: 25, total: 30 }, { marks: null, total: 40 }],
    dueBdt: 1200,
  });
  assert.equal(q.absenceRatePct, 20);
  assert.equal(q.testsCounted, 2);
  assert.equal(q.testPerformancePct, 86);
  assert.equal(q.payment.state, "due");
  assert.equal(q.payment.dueBdt, 1200);
});

test("quick view: no sessions and no tests stay null, not 0", () => {
  const q = quickView({});
  assert.equal(q.absenceRatePct, null);
  assert.equal(q.testPerformancePct, null);
  assert.equal(q.payment.state, "none");
});

test("merge moves only students not already in the target and respects seats", () => {
  const plan = planBatchMerge({
    targetCapacity: 20,
    targetActive: 18,
    targetStudentIds: [1, 2],
    sourceStudents: [{ studentId: 1 }, { studentId: 3 }, { studentId: 4 }, { studentId: 5 }],
  });
  assert.equal(plan.moves.length, 3);
  assert.equal(plan.alreadyEnrolled.length, 1);
  assert.equal(plan.seatsNeeded, 3);
  assert.equal(plan.seatsLeft, 2);
  assert.equal(plan.ok, false);
  assert.equal(plan.overflow, 1);
});

test("merge refuses to overflow and dedupes source rows", () => {
  const plan = planBatchMerge({ targetCapacity: 10, targetActive: 10, sourceStudents: [{ studentId: 7 }] });
  assert.equal(plan.ok, false);
  assert.equal(plan.seatsLeft, 0);
  const fits = planBatchMerge({ targetCapacity: 10, targetActive: 8, sourceStudents: [{ studentId: 7 }, { studentId: 8 }] });
  assert.equal(fits.ok, true);
  assert.equal(fits.seatsNeeded, 2);
});

test("single student migration guard", () => {
  assert.deepEqual(planStudentMigration({ alreadyInTarget: true }), { ok: false, reason: "already_enrolled" });
  assert.deepEqual(planStudentMigration({ targetCapacity: 5, targetActive: 5 }), { ok: false, reason: "full" });
  assert.deepEqual(planStudentMigration({ targetCapacity: 5, targetActive: 4 }), { ok: true, reason: null });
  assert.deepEqual(planStudentMigration({ targetCapacity: null, targetActive: 999 }), { ok: true, reason: null });
});

test("request lifecycles only move forward", () => {
  assert.equal(canTransitionAbsenceRequest("pending", "approved"), true);
  assert.equal(canTransitionAbsenceRequest("approved", "pending"), false);
  assert.equal(canTransitionAbsenceRequest("cancelled", "approved"), false);
  assert.equal(canTransitionBackupRequest("pending", "scheduled"), true);
  assert.equal(canTransitionBackupRequest("scheduled", "completed"), true);
  assert.equal(canTransitionBackupRequest("declined", "scheduled"), false);
  assert.equal(canTransitionAbsenceRequest("weird", "approved"), false);
});

test("request validation", () => {
  const bad = validateAbsenceRequest({ fromDate: "2026-12-10", toDate: "2026-12-09", reason: "sick" });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.toDate);
  const ok = validateAbsenceRequest({ fromDate: "2026-12-10", toDate: "2026-12-11", reason: "family trip" });
  assert.equal(ok.ok, true);

  const b = validateBackupRequest({ missedDate: "2026-12-10", preferredDate: "2026-12-12", preferredTime: "18:30" });
  assert.equal(b.ok, true);
  assert.equal(validateBackupRequest({ missedDate: "x" }).ok, false);
});

test("heatmap buckets a window and marks absent days", () => {
  const h = attendanceHeatmap({
    todayIso: "2026-12-05",
    days: 3,
    events: [
      { date: "2026-12-03", status: "present" },
      { date: "2026-12-04", status: "absent" },
      { date: "2026-12-04", status: "present" },
    ],
  });
  assert.equal(h.cells.length, 3);
  assert.equal(h.startIso, "2026-12-03");
  assert.equal(h.endIso, "2026-12-05");
  assert.equal(h.cells[0].status, "present");
  assert.equal(h.cells[1].total, 2);
  assert.equal(h.cells[1].status, "absent");
  assert.equal(h.cells[2].status, "none");
  assert.equal(h.max, 2);
});

test("heatmap survives garbage input", () => {
  assert.deepEqual(attendanceHeatmap({ todayIso: "not-a-date" }).cells, []);
  assert.equal(attendanceHeatmap({ todayIso: "2026-12-05", days: 100000 }).cells.length, 730);
});
