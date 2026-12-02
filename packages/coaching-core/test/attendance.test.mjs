import test from "node:test";
import assert from "node:assert/strict";
import { validateAttendanceRecords, summarizeAttendance, planAlerts, sameMark, ATTENDANCE_LIMITS } from "../src/attendance.mjs";
import { can } from "../src/roles.mjs";
import { navForRole } from "../src/nav.mjs";

test("records: normalised, late needs minutes, others drop them", () => {
  const r = validateAttendanceRecords([
    { studentId: "3", status: "present", minutesLate: 9 },
    { studentId: 4, status: "absent" },
    { studentId: 5, status: "late", minutesLate: "15" },
  ]);
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, [
    { studentId: 3, status: "present", minutesLate: null },
    { studentId: 4, status: "absent", minutesLate: null },
    { studentId: 5, status: "late", minutesLate: 15 },
  ]);
});

test("records: per-row errors with index", () => {
  const r = validateAttendanceRecords([
    { studentId: 1, status: "late" },                       // no minutes
    { studentId: 2, status: "late", minutesLate: 181 },     // too long
    { studentId: 3, status: "late", minutesLate: 0 },
    { studentId: 4, status: "sick" },
    { studentId: 0, status: "present" },
    { studentId: 6, status: "present" },
    { studentId: 6, status: "absent" },                     // duplicate
  ]);
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map((e) => e.index), [0, 1, 2, 3, 4, 6]);
});

test("records: empty, non-array and oversize are rejected", () => {
  assert.equal(validateAttendanceRecords([]).ok, false);
  assert.equal(validateAttendanceRecords("x").ok, false);
  const big = Array.from({ length: ATTENDANCE_LIMITS.recordsMax + 1 }, (_, i) => ({ studentId: i + 1, status: "present" }));
  assert.equal(validateAttendanceRecords(big).ok, false);
  assert.equal(validateAttendanceRecords([null]).ok, false);
});

test("summary counts unmarked", () => {
  assert.deepEqual(
    summarizeAttendance([{ status: "present" }, { status: "late" }, { status: "absent" }, { status: null }, {}]),
    { total: 5, present: 1, absent: 1, late: 1, unmarked: 2 },
  );
});

test("planAlerts: queue changes for every transition", () => {
  assert.deepEqual(planAlerts(null, "present"), { enqueue: null, cancel: null });
  assert.deepEqual(planAlerts(null, "absent"), { enqueue: "absent", cancel: null });
  assert.deepEqual(planAlerts(null, "late"), { enqueue: "late", cancel: null });
  assert.deepEqual(planAlerts("absent", "present"), { enqueue: null, cancel: "absent" });
  assert.deepEqual(planAlerts("late", "present"), { enqueue: null, cancel: "late" });
  assert.deepEqual(planAlerts("absent", "late"), { enqueue: "late", cancel: "absent" });
  assert.deepEqual(planAlerts("late", "absent"), { enqueue: "absent", cancel: "late" });
  assert.deepEqual(planAlerts("late", "late"), { enqueue: "late", cancel: null }); // minutes edit: same alert
  assert.deepEqual(planAlerts("present", "present"), { enqueue: null, cancel: null });
});

test("sameMark", () => {
  assert.equal(sameMark({ status: "late", minutesLate: 5 }, { status: "late", minutesLate: 5 }), true);
  assert.equal(sameMark({ status: "late", minutesLate: 5 }, { status: "late", minutesLate: 10 }), false);
  assert.equal(sameMark({ status: "present" }, { status: "present", minutesLate: null }), true);
  assert.equal(sameMark(null, { status: "present" }), false);
});

test("permissions: assistant can take attendance, nav shows Presence", () => {
  assert.equal(can("assistant", "presence.mark"), true);
  assert.equal(can("assistant", "presence.view"), true);
  const presence = navForRole("assistant").find((n) => n.key === "presence");
  assert.ok(presence?.children?.some((c) => c.path === "/coaching/presence"));
});
