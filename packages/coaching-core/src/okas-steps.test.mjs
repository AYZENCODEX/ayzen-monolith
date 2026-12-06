import assert from "node:assert/strict";
import test from "node:test";
import {
  ABSENCE_STEPS, INVOICE_STEPS, BACKUP_STEPS, BATCH_STEPS, PAYMENT_STEPS, TEST_STEPS,
  firstStepWithError, stepHasError, stepIndexForError, stepProgressPct, stepStatus, studentSteps,
} from "./okas-steps.mjs";

test("batch form is three steps and every step owns at least one field", () => {
  assert.equal(BATCH_STEPS.length, 3);
  for (const s of BATCH_STEPS) assert.ok(s.fields.length > 0, `${s.key} has no fields`);
});

test("a new admission starts at the batch step, an edit does not", () => {
  assert.deepEqual(studentSteps("create").map((s) => s.key), ["batch", "student", "guardian"]);
  assert.deepEqual(studentSteps("edit").map((s) => s.key), ["student", "guardian"]);
  assert.equal(studentSteps("edit").length, 2);
});

test("validation errors are mapped back to the step that owns the field", () => {
  assert.equal(firstStepWithError(BATCH_STEPS, { name: "Required" }), 0);
  assert.equal(firstStepWithError(BATCH_STEPS, { startTime: "Required" }), 1);
  assert.equal(firstStepWithError(BATCH_STEPS, { monthlyFee: "Required" }), 2);
  // earliest offending step wins, so the user fixes top-down
  assert.equal(firstStepWithError(BATCH_STEPS, { monthlyFee: "x", classDays: "y" }), 1);
  assert.equal(firstStepWithError(BATCH_STEPS, {}), 0);
});

test("an error on a field no step lists still lands on a visible step", () => {
  assert.equal(firstStepWithError(BATCH_STEPS, { somethingServerAdded: "nope" }), BATCH_STEPS.length - 1);
  assert.equal(stepIndexForError(BATCH_STEPS, "email"), -1);
});

test("blank messages do not count as errors", () => {
  assert.equal(firstStepWithError(BATCH_STEPS, { name: "" }), 0);
  assert.equal(stepHasError(BATCH_STEPS, 0, { name: "" }), false);
  assert.equal(stepHasError(BATCH_STEPS, 0, { name: "Required" }), true);
});

test("rail status marks the current step, error step and finished steps", () => {
  assert.equal(stepStatus(BATCH_STEPS, 0, 0, {}), "current");
  assert.equal(stepStatus(BATCH_STEPS, 1, 2, { startTime: "bad" }), "error");
  assert.equal(stepStatus(BATCH_STEPS, 0, 2, {}), "done");
  assert.equal(stepStatus(BATCH_STEPS, 2, 0, {}), "todo");
});

test("progress never reads 100% before the last step", () => {
  assert.equal(stepProgressPct(BATCH_STEPS, 0), 33);
  assert.equal(stepProgressPct(BATCH_STEPS, 1), 67);
  assert.equal(stepProgressPct(BATCH_STEPS, 2), 100);
  assert.equal(stepProgressPct(BATCH_STEPS, 99), 100);
  assert.equal(stepProgressPct([], 0), 0);
});

test("payment entry is batch -> student -> how it was paid", () => {
  assert.deepEqual(PAYMENT_STEPS.map((s) => s.key), ["batch", "invoice", "settle"]);
  assert.equal(firstStepWithError(PAYMENT_STEPS, { invoiceId: "Pick one" }), 1);
});

test("test entry keeps batch/title apart from date and total marks", () => {
  assert.deepEqual(TEST_STEPS.map((s) => s.key), ["details", "scoring"]);
  assert.equal(firstStepWithError(TEST_STEPS, { maxMarks: "Too low" }), 1);
});

test("request forms are tabbed and map errors to their tab", () => {
  assert.equal(ABSENCE_STEPS.length, 3);
  assert.equal(BACKUP_STEPS.length, 2);
  assert.equal(firstStepWithError(ABSENCE_STEPS, { toDate: "Required" }), 1);
  assert.equal(firstStepWithError(BACKUP_STEPS, { studentId: "Required" }), 0);
});

test("invoice form maps errors to its tab", () => {
  assert.equal(INVOICE_STEPS.length, 2);
  assert.equal(firstStepWithError(INVOICE_STEPS, { batchId: "Pick" }), 0);
  assert.equal(firstStepWithError(INVOICE_STEPS, { amount: "Pick" }), 1);
});
