import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

/**
 * Structural regressions for the Okas audit fixes. These assert the shape of the shipped code (the parts that
 * cannot be reached without a live Postgres), so a later refactor cannot quietly drop a guard.
 */
const here = dirname(fileURLToPath(import.meta.url));
const api = resolve(here, "..");
const read = (p: string) => readFileSync(resolve(api, p), "utf8");

const studentApp = read("portal/student-app.ts");
const ops = read("routes/coaching-ops.ts");
const messaging = read("lib/coaching-messaging.ts");
const payments = read("routes/coaching-payments.ts");

test("student portal claim writes the claim and moves the invoice in one statement", () => {
  assert.match(studentApp, /WITH claimable AS \(/, "claim must be a single CTE statement");
  assert.match(studentApp, /FOR UPDATE/);
  assert.match(studentApp, /UPDATE coaching_invoices[\s\S]{0,120}SET status = 'claimed'/);
  // A returned row means the invoice was still collectable; zero rows is the duplicate-claim answer.
  assert.match(studentApp, /claim_already_pending/);
});

test("student portal claim never writes a claim_source the ledger CHECK rejects", () => {
  // migration 137 allows only manual|whatsapp|gateway; student_portal would 500 at runtime.
  assert.doesNotMatch(studentApp, /'student_portal'/);
  assert.match(studentApp, /claim_source/);
  assert.match(studentApp, /'claimed', 'manual'/);
});

test("student portal dates come from Asia/Dhaka, not UTC", () => {
  assert.doesNotMatch(studentApp, /const todayIso = new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/);
  assert.ok((studentApp.match(/todayInDhaka\(\)/g) ?? []).length >= 2, "schedule default and request validation both use todayInDhaka");
  assert.match(studentApp, /import \{ todayInDhaka \} from "@ayzen\/coaching-core"/);
});

test("absence and backup requests validate the batch against workspace and enrollment", () => {
  assert.match(ops, /async function batchForStudent\(/);
  assert.ok((ops.match(/await batchForStudent\(/g) ?? []).length >= 2, "absence POST and backup POST both guard batchId");
  assert.match(ops, /coachingEnrollmentsTable|\bE\b/);
});

test("scheduling a backup validates the target session before the status moves", () => {
  assert.match(ops, /backupScheduleProblems\(\{/);
  assert.match(ops, /const problems = backupScheduleProblems/);
  assert.match(ops, /res\.status\(422\)\.json\(\{ error: "Invalid session for this backup", problems \}\)/);
  // the guard must run before the backup row is updated (the absence PATCH updates earlier in the file)
  const afterGuard = ops.slice(ops.indexOf("const problems = backupScheduleProblems"));
  assert.match(afterGuard.slice(0, 2000), /scheduledSessionId: sessionId/, "the status update follows the session guard");
});

test("paid and claimed invoices stop getting the payment-due message, and batch-less invoices are not dropped", () => {
  assert.match(messaging, /LEFT JOIN coaching_batches b ON b\.id = i\.batch_id/);
  assert.match(messaging, /WHERE i\.status NOT IN \('void', 'paid', 'claimed'\)/);
});

test("a short verified payment keeps the invoice collectible instead of settling it", () => {
  assert.match(payments, /claimSettlement\(\{/);
  assert.match(payments, /settled\.settled \? "confirm" : "confirm_partial"/);
  assert.match(payments, /paidAt: next === "paid" \? now : null/);
});
