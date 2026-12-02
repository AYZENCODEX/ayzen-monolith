import test from "node:test";
import assert from "node:assert/strict";
import { daysBetween } from "../src/dates.mjs";
import {
  REPORT_LIMITS, resolveRange, studentPerformance, needsAttention, sortPerformance, reportTotals, groupAbsences,
} from "../src/presence-report.mjs";

test("daysBetween: across month, year and leap day", () => {
  assert.equal(daysBetween("2026-12-02", "2026-12-02"), 0);
  assert.equal(daysBetween("2026-12-02", "2026-12-12"), 10);
  assert.equal(daysBetween("2026-12-12", "2026-12-02"), -10);
  assert.equal(daysBetween("2026-12-30", "2027-01-02"), 3);
  assert.equal(daysBetween("2028-02-28", "2028-03-01"), 2);
});

test("range: defaults to the last 30 days ending today", () => {
  const r = resolveRange({}, "2026-12-02");
  assert.deepEqual(r, { ok: true, from: "2026-11-03", to: "2026-12-02", days: 30 });
});

test("range: explicit values, single day, and the 92-day cap", () => {
  assert.equal(resolveRange({ from: "2026-12-02", to: "2026-12-02" }, "2026-12-02").days, 1);
  assert.equal(resolveRange({ from: "2026-09-02", to: "2026-12-02" }, "2026-12-02").days, 92);
  assert.equal(resolveRange({ from: "2026-09-01", to: "2026-12-02" }, "2026-12-02").ok, false);
});

test("range: rejects bad, reversed and future dates", () => {
  assert.equal(resolveRange({ from: "nope" }, "2026-12-02").ok, false);
  assert.equal(resolveRange({ to: "2026-13-40" }, "2026-12-02").ok, false);
  assert.equal(resolveRange({ from: "2026-12-05", to: "2026-12-01" }, "2026-12-02").ok, false);
  assert.equal(resolveRange({ to: "2026-12-03" }, "2026-12-02").ok, false);
  assert.equal(resolveRange({ from: 5 }, "2026-12-02").ok, false);
});

test("performance: late counts as attended, minutes averaged", () => {
  const p = studentPerformance({ present: 6, absent: 2, late: 2, minutesLateTotal: 25 });
  assert.equal(p.marked, 10);
  assert.equal(p.attendancePct, 80);
  assert.equal(p.avgMinutesLate, 13); // 12.5 rounds up
  assert.deepEqual(p.flags, { repeatLate: false, repeatAbsent: false, lowAttendance: false });
});

test("performance: nothing marked gives null, not 0%", () => {
  const p = studentPerformance({});
  assert.equal(p.attendancePct, null);
  assert.equal(p.avgMinutesLate, null);
  assert.equal(needsAttention(p), false);
});

test("flags: repeat late / repeat absent at 3; low attendance needs 4+ classes", () => {
  assert.equal(studentPerformance({ present: 7, late: 3, minutesLateTotal: 30 }).flags.repeatLate, true);
  assert.equal(studentPerformance({ present: 7, late: 2, minutesLateTotal: 20 }).flags.repeatLate, false);
  assert.equal(studentPerformance({ present: 7, absent: 3 }).flags.repeatAbsent, true);
  // 1 of 3 attended is 33% but only 3 classes: too little to judge.
  assert.equal(studentPerformance({ present: 1, absent: 2 }).flags.lowAttendance, false);
  assert.equal(studentPerformance({ present: 1, absent: 3 }).flags.lowAttendance, true);
  // exactly 75% is not "below" 75%
  assert.equal(studentPerformance({ present: 3, absent: 1 }).flags.lowAttendance, false);
  assert.equal(REPORT_LIMITS.lowAttendancePct, 75);
});

test("sort: attention first, then lowest attendance, nothing-marked last, then name", () => {
  const mk = (studentId, fullName, c) => ({ studentId, fullName, ...studentPerformance(c) });
  const rows = [
    mk(1, "Zed", { present: 10 }),
    mk(2, "Amy", {}),
    mk(3, "Bob", { present: 5, late: 3, minutesLateTotal: 30 }), // repeat late, 100%
    mk(4, "Cat", { present: 6, absent: 4 }),                       // repeat absent + low (60%)
    mk(5, "Dan", { present: 9, absent: 1 }),
  ];
  assert.deepEqual(sortPerformance(rows).map((r) => r.studentId), [4, 3, 5, 1, 2]);
});

test("totals: sums counts, late counts as attended", () => {
  const t = reportTotals([{ present: 8, absent: 1, late: 1 }, { present: 4, absent: 4, late: 2 }], 12);
  assert.deepEqual(t, { classesTaken: 12, marks: 20, present: 12, absent: 5, late: 3, attendancePct: 75 });
  assert.equal(reportTotals([], 0).attendancePct, null);
});

test("groupAbsences: one entry per date+batch, newest first, names sorted", () => {
  const g = groupAbsences([
    { date: "2026-12-01", batchId: 2, batchName: "Chem", studentId: 9, fullName: "Zara", status: "absent" },
    { date: "2026-12-02", batchId: 1, batchName: "Phy", studentId: 5, fullName: "Rafi", nickname: "R", status: "late", minutesLate: 15 },
    { date: "2026-12-02", batchId: 1, batchName: "Phy", studentId: 4, fullName: "Anika", status: "absent" },
    { date: "2026-12-02", batchId: 1, batchName: "Phy", studentId: 3, fullName: "Abir", status: "absent" },
  ]);
  assert.equal(g.length, 2);
  assert.equal(g[0].date, "2026-12-02");
  assert.deepEqual(g[0].absent.map((s) => s.fullName), ["Abir", "Anika"]);
  assert.deepEqual(g[0].late, [{ studentId: 5, fullName: "Rafi", nickname: "R", minutesLate: 15 }]);
  assert.equal(g[1].batchName, "Chem");
});
