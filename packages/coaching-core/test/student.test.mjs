import test from "node:test";
import assert from "node:assert/strict";
import { normalizeBdPhone, validateStudentInput, effectiveFee, checkEnroll, parseFeeOverride } from "../src/student.mjs";
import { can } from "../src/roles.mjs";

test("BD phone normalisation", () => {
  for (const raw of ["01712345678", "8801712345678", "+8801712345678", "017 1234-5678", "+88 01712 345678"]) {
    assert.equal(normalizeBdPhone(raw), "+8801712345678", raw);
  }
  for (const raw of ["0171234567", "01212345678", "+9779812345678", "abc", "", null, 1712345678]) {
    assert.equal(normalizeBdPhone(raw), null, String(raw));
  }
});

test("student validation: required, optional, guardian name default", () => {
  const bad = validateStudentInput({});
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.fullName && bad.errors.guardianPhone);

  const r = validateStudentInput({ fullName: "  Rahim   Uddin ", guardianPhone: "01712345678", fatherName: "Karim Uddin", nickname: "" });
  assert.equal(r.ok, true);
  assert.equal(r.value.fullName, "Rahim Uddin");
  assert.equal(r.value.nickname, null);
  assert.equal(r.value.guardianRelation, "father");
  assert.equal(r.value.guardianName, "Karim Uddin"); // defaults to father's name
  assert.equal(r.value.guardianPhone, "+8801712345678");

  const m = validateStudentInput({ fullName: "A", guardianPhone: "01712345678", guardianRelation: "mother", motherName: "Salma" });
  assert.equal(m.value.guardianName, "Salma");
  const o = validateStudentInput({ fullName: "A", guardianPhone: "01712345678", guardianRelation: "other" });
  assert.equal(o.value.guardianName, null);
  assert.ok(validateStudentInput({ fullName: "A", guardianPhone: "01712345678", guardianRelation: "uncle" }).errors.guardianRelation);
  assert.ok(validateStudentInput({ fullName: "x".repeat(121), guardianPhone: "01712345678" }).errors.fullName);
});

test("fee override and capacity check", () => {
  assert.equal(effectiveFee(1500, null), 1500);
  assert.equal(effectiveFee(1500, 1000), 1000);
  assert.equal(effectiveFee(1500, 0), 0); // free seat is a real override
  assert.deepEqual(parseFeeOverride(""), { ok: true, value: null });
  assert.deepEqual(parseFeeOverride("900"), { ok: true, value: 900 });
  assert.equal(parseFeeOverride(-5).ok, false);
  assert.equal(parseFeeOverride("1.5").ok, false);

  assert.deepEqual(checkEnroll({ capacity: 10, enrolled: 9, batchStatus: "active" }), { allowed: true, left: 1 });
  assert.deepEqual(checkEnroll({ capacity: 10, enrolled: 10, batchStatus: "active" }), { allowed: false, reason: "BATCH_FULL" });
  assert.deepEqual(checkEnroll({ capacity: 10, enrolled: 0, batchStatus: "archived" }), { allowed: false, reason: "BATCH_ARCHIVED" });
  assert.throws(() => checkEnroll({ capacity: 0, enrolled: 0, batchStatus: "active" }), RangeError);
});

test("assistant can enroll but not manage fees/enrollments", () => {
  assert.equal(can("assistant", "students.enroll"), true);
  assert.equal(can("assistant", "batches.manage"), false);
});
