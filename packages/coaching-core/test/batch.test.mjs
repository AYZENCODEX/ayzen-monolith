import test from "node:test";
import assert from "node:assert/strict";
import {
  validateBatchInput, normalizeTime, durationMinutes, formatTime12, formatSchedule, seatsLeft, WEEK_DAYS,
} from "../src/batch.mjs";
import { can } from "../src/roles.mjs";
import { navForRole } from "../src/nav.mjs";

const valid = () => ({
  name: "  HSC   Physics A ", subject: "Physics", classLevel: "HSC 1st year",
  classDays: ["wed", "sat", "mon"], startTime: "4:00", endTime: "17:30",
  location: "", capacity: "40", monthlyFee: 1500,
  institutionType: "mixed", institutionNames: [],
  curriculumType: "specific", curriculumValues: ["Bangla version", "bangla version"],
});

test("valid batch is normalised", () => {
  const r = validateBatchInput(valid());
  assert.equal(r.ok, true);
  assert.equal(r.value.name, "HSC Physics A");
  assert.deepEqual(r.value.classDays, ["sat", "mon", "wed"]); // week order, Saturday first
  assert.equal(r.value.startTime, "04:00");
  assert.equal(r.value.endTime, "17:30");
  assert.equal(r.value.capacity, 40);
  assert.equal(r.value.location, null);
  assert.deepEqual(r.value.curriculumValues, ["Bangla version"]); // case-insensitive dedupe
});

test("required fields and bad numbers are reported per field", () => {
  const r = validateBatchInput({});
  assert.equal(r.ok, false);
  for (const k of ["name", "subject", "classLevel", "classDays", "startTime", "endTime", "capacity", "monthlyFee", "institutionType", "curriculumType"]) {
    assert.ok(r.errors[k], `expected error for ${k}`);
  }
  assert.ok(validateBatchInput({ ...valid(), capacity: 0 }).errors.capacity);
  assert.ok(validateBatchInput({ ...valid(), capacity: 501 }).errors.capacity);
  assert.ok(validateBatchInput({ ...valid(), capacity: 1.5 }).errors.capacity);
  assert.ok(validateBatchInput({ ...valid(), capacity: "12abc" }).errors.capacity);
  assert.ok(validateBatchInput({ ...valid(), monthlyFee: -1 }).errors.monthlyFee);
  assert.equal(validateBatchInput({ ...valid(), monthlyFee: 0 }).ok, true); // free batch allowed
});

test("end must be after start; bad day rejected", () => {
  assert.ok(validateBatchInput({ ...valid(), startTime: "17:00", endTime: "17:00" }).errors.endTime);
  assert.ok(validateBatchInput({ ...valid(), startTime: "18:00", endTime: "17:00" }).errors.endTime);
  assert.ok(validateBatchInput({ ...valid(), startTime: "25:00" }).errors.startTime);
  assert.ok(validateBatchInput({ ...valid(), classDays: ["funday"] }).errors.classDays);
  assert.ok(validateBatchInput({ ...valid(), classDays: [] }).errors.classDays);
});

test("specific needs names, mixed does not", () => {
  const r = validateBatchInput({ ...valid(), institutionType: "specific", institutionNames: [] });
  assert.ok(r.errors.institutionNames);
  const ok = validateBatchInput({ ...valid(), institutionType: "specific", institutionNames: ["Notre Dame College"] });
  assert.equal(ok.ok, true);
  assert.ok(validateBatchInput({ ...valid(), curriculumType: "specific", curriculumValues: [] }).errors.curriculumValues);
  assert.ok(validateBatchInput({ ...valid(), institutionType: "other" }).errors.institutionType);
  assert.ok(validateBatchInput({ ...valid(), institutionNames: "x" }).errors.institutionNames);
});

test("time helpers", () => {
  assert.equal(normalizeTime("9:05"), "09:05");
  assert.equal(normalizeTime("24:00"), null);
  assert.equal(normalizeTime(900), null);
  assert.equal(durationMinutes("16:00", "17:30"), 90);
  assert.equal(formatTime12("00:15"), "12:15 AM");
  assert.equal(formatTime12("12:00"), "12:00 PM");
  assert.equal(formatTime12("16:00"), "4:00 PM");
  assert.equal(
    formatSchedule({ classDays: ["wed", "sat"], startTime: "16:00", endTime: "17:30" }),
    "Sat, Wed · 4:00 PM – 5:30 PM (90 min)",
  );
  assert.equal(WEEK_DAYS[0], "sat");
});

test("seatsLeft", () => {
  assert.deepEqual(seatsLeft(40, 39), { left: 1, full: false });
  assert.deepEqual(seatsLeft(40, 40), { left: 0, full: true });
  assert.deepEqual(seatsLeft(40, 45), { left: 0, full: true });
  assert.throws(() => seatsLeft(0, 0), RangeError);
  assert.throws(() => seatsLeft(10, -1), RangeError);
});

test("batch permissions: assistant can view, only owner can manage", () => {
  assert.equal(can("assistant", "batches.view"), true);
  assert.equal(can("assistant", "batches.manage"), false);
  assert.equal(can("owner", "batches.manage"), true);
  const asst = navForRole("assistant").find((i) => i.key === "batches");
  assert.deepEqual(asst.children.map((c) => c.key), ["batch-dashboard", "batch-progress"]);
});
