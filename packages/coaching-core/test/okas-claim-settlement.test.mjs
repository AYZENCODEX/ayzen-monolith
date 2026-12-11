import test from "node:test";
import assert from "node:assert/strict";
import { claimSettlement, nextInvoiceStatus } from "../src/index.mjs";
import { backupScheduleProblems } from "../src/index.mjs";

test("a part payment is not a settled invoice", () => {
  const s = claimSettlement({ invoiceAmount: 2000, claimAmount: 500 });
  assert.equal(s.settled, false);
  assert.equal(s.total, 500);
  assert.equal(s.remaining, 1500);
  assert.equal(s.overpaid, 0);
});

test("verified amounts accumulate before the invoice settles", () => {
  const first = claimSettlement({ invoiceAmount: 2000, claimAmount: 500 });
  const second = claimSettlement({ invoiceAmount: 2000, verifiedSoFar: first.total, claimAmount: 1500 });
  assert.equal(second.settled, true);
  assert.equal(second.total, 2000);
  assert.equal(second.remaining, 0);
});

test("an exact payment settles and an overpayment reports the excess", () => {
  assert.equal(claimSettlement({ invoiceAmount: 2000, claimAmount: 2000 }).settled, true);
  const over = claimSettlement({ invoiceAmount: 2000, claimAmount: 2500 });
  assert.equal(over.settled, true);
  assert.equal(over.overpaid, 500);
  assert.equal(over.remaining, 0);
});

test("a zero or missing claim never settles an invoice", () => {
  assert.equal(claimSettlement({ invoiceAmount: 2000, claimAmount: 0 }).settled, false);
  assert.equal(claimSettlement({ invoiceAmount: 2000 }).remaining, 2000);
});

test("confirm_partial sends a claimed invoice back to pending so the rest stays collectible", () => {
  assert.equal(nextInvoiceStatus("claimed", "confirm_partial"), "pending");
  assert.equal(nextInvoiceStatus("per", "confirm_partial"), null);
  assert.equal(nextInvoiceStatus("paid", "confirm_partial"), null);
  assert.equal(nextInvoiceStatus("claimed", "confirm"), "paid");
});

const request = { workspaceId: 7, batchId: 3, preferredDate: "2026-12-15", preferredTime: "17:00" };
const session = { workspaceId: 7, batchId: 3, sessionDate: "2026-12-15", status: "planned", slotTime: "17:00" };

test("a legal backup target has no problems", () => {
  assert.deepEqual(backupScheduleProblems({ request, session, todayIso: "2026-12-11" }), []);
});

test("another tenant's or another batch's session is refused", () => {
  assert.deepEqual(
    backupScheduleProblems({ request, session: { ...session, workspaceId: 8 }, todayIso: "2026-12-11" }),
    ["session_workspace_mismatch"],
  );
  assert.deepEqual(
    backupScheduleProblems({ request, session: { ...session, batchId: 4 }, todayIso: "2026-12-11" }),
    ["session_batch_mismatch"],
  );
});

test("cancelled, past, wrong-date and wrong-slot sessions are refused", () => {
  assert.deepEqual(
    backupScheduleProblems({ request, session: { ...session, status: "cancelled" }, todayIso: "2026-12-11" }),
    ["session_cancelled"],
  );
  assert.deepEqual(
    backupScheduleProblems({ request, session, todayIso: "2026-12-20" }),
    ["session_in_past"],
  );
  assert.deepEqual(
    backupScheduleProblems({ request: { ...request, preferredDate: "2026-12-16" }, session, todayIso: "2026-12-11" }),
    ["session_date_mismatch"],
  );
  assert.deepEqual(
    backupScheduleProblems({ request: { ...request, preferredTime: "18:00" }, session, todayIso: "2026-12-11" }),
    ["session_slot_mismatch"],
  );
});

test("a missing or malformed session is refused, not assumed fine", () => {
  assert.deepEqual(backupScheduleProblems({ request, session: null, todayIso: "2026-12-11" }), ["session_not_found"]);
  assert.deepEqual(
    backupScheduleProblems({ request, session: { ...session, sessionDate: "15/12/2026" }, todayIso: "2026-12-11" }),
    ["session_date_invalid"],
  );
});
