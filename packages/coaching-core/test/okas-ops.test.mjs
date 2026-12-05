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
  assert.deepEqual(okasPlanKeys(), ["go", "go_plus", "go_premium", "xp", "xp_plus", "hexa", "hexa_plus", "lite"]);
  assert.equal(okasPlan("go").priceBdt, 1250);
  assert.equal(okasPlan("go_plus").priceBdt, 1750);
  assert.equal(okasPlan("go_premium").priceBdt, 3000);
  assert.equal(okasPlan("xp").priceBdt, 2500);
  assert.equal(okasPlan("xp_plus").priceBdt, 3500);
  assert.equal(okasPlan("hexa").priceBdt, 3750);
  assert.equal(okasPlan("hexa_plus").priceBdt, 5250);
  // capacities the owner stated, and nothing invented
  assert.equal(okasPlan("go").studentLimit, 50);
  assert.equal(okasPlan("go_premium").studentLimit, 100);
  assert.equal(okasPlan("xp").studentLimit, 200);
  assert.equal(okasPlan("hexa").studentLimit, 300);
  assert.equal(okasPlan("lite").studentLimit, 50);
  assert.equal(okasPlan("go_plus").studentLimit, null);
  assert.equal(okasPlan("xp_plus").studentLimit, null);
  assert.equal(okasPlan("hexa_plus").studentLimit, null);
  // lite: owner's final word is "lite = half of okas go"
  assert.equal(okasPlan("lite").priceBdt, 625);
  assert.equal(okasPlan("lite").priceBdt * 2, okasPlan("go").priceBdt);
  assert.equal(OKAS_PLAN_CATALOG.length, 8);
});

test("plus variants are priced flat, not derived from the base tier", () => {
  // The owner gave Go+ 1.75K, XP+ 3.5K and Hexa+ 5.25K outright. Nothing here
  // multiplies a base price by 1.4 or 2.
  assert.equal(okasPlan("xp_plus").priceBdt, 3500);
  assert.equal(okasPlan("xp_plus").priceBdt !== okasPlan("xp").priceBdt * 2, true);
  assert.equal(okasPlan("hexa_plus").priceBdt, 5250);
  assert.equal(okasPlan("hexa_plus").priceBdt !== okasPlan("hexa").priceBdt * 2, true);
  for (const key of okasPlanKeys()) {
    assert.equal(okasPlan(key).multiplierHint, null, `${key} must not carry a multiplier`);
  }
  assert.equal(okasPlan("lite").basis, "flat");
  const hexa = resolveOkasPlan("hexa");
  assert.deepEqual(okasPlanQuote(hexa, 300), { totalBdt: 3750, sortable: true });
});

test("admin override wins and is labelled as an override", () => {
  const p = resolveOkasPlan("lite", { priceBdt: 300, studentLimit: 60 });
  assert.equal(p.priceBdt, 300);
  assert.equal(p.studentLimit, 60);
  assert.equal(p.priceSource, "override");
  assert.equal(p.limitSource, "override");
  assert.deepEqual(okasPlanQuote(p, 60), { totalBdt: 300, sortable: true });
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
  const plus = resolveOkasPlan("go_plus");
  assert.deepEqual(okasCapacity(plus, 500), { known: false, allowed: true, left: null, full: false });
  const go = resolveOkasPlan("go");
  assert.equal(okasCapacity(go, 49).left, 1);
  assert.equal(okasCapacity(go, 50).full, true);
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
