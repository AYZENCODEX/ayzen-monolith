import test from "node:test";
import assert from "node:assert/strict";
import { guardianRollup, normalizeGuardianPhone, peopleRollup, teacherRollup, PEOPLE_AT_RISK_ABSENCE_PCT } from "./people.mjs";

test("normalizeGuardianPhone keeps a clean dialable number and rejects junk", () => {
  assert.equal(normalizeGuardianPhone("+880 1711-223344"), "+8801711223344");
  assert.equal(normalizeGuardianPhone("01711223344"), "01711223344");
  assert.equal(normalizeGuardianPhone("(017) 1122 3344"), "01711223344");
  assert.equal(normalizeGuardianPhone("  +8801711223344  "), "+8801711223344");
  assert.equal(normalizeGuardianPhone("01711223344 and 018"), null);
  assert.equal(normalizeGuardianPhone("abc"), null);
  assert.equal(normalizeGuardianPhone("123"), null);
  assert.equal(normalizeGuardianPhone("+8801711223344556677"), null);
  assert.equal(normalizeGuardianPhone(undefined), null);
  assert.equal(normalizeGuardianPhone(8801711223344), null);
});

test("peopleRollup totals dues, averages what is rated and flags the at-risk", () => {
  const r = peopleRollup([
    { dueBdt: 1500, absenceRatePct: 40, testPct: 55 },
    { dueBdt: 0, absenceRatePct: 5, testPct: 85 },
    { dueBdt: 500, absenceRatePct: null, testPct: null },
  ]);
  assert.equal(r.students, 3);
  assert.equal(r.dueBdt, 2000);
  assert.equal(r.dueStudents, 2);
  // Only the two students with a real absence rate are averaged.
  assert.equal(r.avgAbsencePct, 23);
  // A student with no tests is not a zero in the test average.
  assert.equal(r.avgTestPct, 70);
  assert.equal(r.atRisk, 2);
});

test("peopleRollup survives an empty roster and junk rows", () => {
  assert.deepEqual(peopleRollup([]), { students: 0, dueBdt: 0, dueStudents: 0, avgAbsencePct: 0, avgTestPct: null, atRisk: 0 });
  assert.equal(peopleRollup(undefined).students, 0);
  assert.equal(peopleRollup([null, 3, "x"]).students, 0);
  assert.equal(peopleRollup([{ dueBdt: "1500", absenceRatePct: undefined }]).dueBdt, 0);
});

test("the at-risk line is absence at or above the threshold, or any due", () => {
  const at = PEOPLE_AT_RISK_ABSENCE_PCT;
  assert.equal(peopleRollup([{ dueBdt: 0, absenceRatePct: at }]).atRisk, 1);
  assert.equal(peopleRollup([{ dueBdt: 0, absenceRatePct: at - 1 }]).atRisk, 0);
  assert.equal(peopleRollup([{ dueBdt: 1, absenceRatePct: 0 }]).atRisk, 1);
});

test("teacher and guardian pages use the same numbers as the student cards", () => {
  const students = [
    { id: 1, dueBdt: 800, absenceRatePct: 10, testPct: 60 },
    { id: 2, dueBdt: 0, absenceRatePct: 30, testPct: null },
  ];
  const t = teacherRollup(students, [{ id: 7, name: "HSC Physics" }, { id: 8, name: "Admission" }]);
  assert.equal(t.batches, 2);
  assert.equal(t.students, 2);
  assert.equal(t.dueBdt, 800);
  assert.equal(t.atRisk, 2);
  assert.equal(teacherRollup(students, null).batches, 0);
  const g = guardianRollup(students);
  assert.equal(g.dueBdt, t.dueBdt);
  assert.equal(g.avgAbsencePct, 20);
});
