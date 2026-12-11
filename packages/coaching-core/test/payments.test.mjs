import test from "node:test";
import assert from "node:assert/strict";
import {
  PAYMENT_LIMITS, isPeriod, periodOf, periodStart, periodEnd, recentPeriods, dueDateFor, daysLate, invoiceNumber,
  displayStatus, nextInvoiceStatus, validateDueDay, validatePaymentNote, summarizeInvoices,
  GATEWAY_PAYABLE_STATUSES, canApplyGatewayPayment, gatewayPaymentDecision,
} from "../src/payments.mjs";
import { can } from "../src/roles.mjs";
import { navForRole } from "../src/nav.mjs";

test("period helpers", () => {
  assert.equal(isPeriod("2026-12"), true);
  for (const bad of ["2026-13", "2026-00", "26-12", "2026-1", "2026-12-01", "", null, 202612, "1999-12"]) assert.equal(isPeriod(bad), false, String(bad));
  assert.equal(periodOf("2026-12-02"), "2026-12");
  assert.equal(periodStart("2026-12"), "2026-12-01");
  assert.equal(periodEnd("2026-12"), "2026-12-31");
  assert.equal(periodEnd("2026-02"), "2026-02-28");
  assert.equal(periodEnd("2028-02"), "2028-02-29");
  assert.equal(periodEnd("2026-04"), "2026-04-30");
});

test("recentPeriods: newest first, crosses the year", () => {
  assert.deepEqual(recentPeriods("2026-02-10", 4), ["2026-02", "2026-01", "2025-12", "2025-11"]);
  assert.equal(recentPeriods("2026-12-02").length, PAYMENT_LIMITS.recentPeriods);
});

test("due date: dueDay of the month for someone who was there on the 1st", () => {
  assert.equal(dueDateFor({ period: "2026-12", dueDay: 10, joinedAt: "2026-11-20" }), "2026-12-10");
  assert.equal(dueDateFor({ period: "2026-12", dueDay: 10, joinedAt: "2026-12-01" }), "2026-12-10");
  assert.equal(dueDateFor({ period: "2026-12", dueDay: 5, joinedAt: null }), "2026-12-05");
});

test("due date: mid-month joiner gets at least 7 days", () => {
  assert.equal(dueDateFor({ period: "2026-12", dueDay: 10, joinedAt: "2026-12-02" }), "2026-12-10");  // base later than 2+7=9
  assert.equal(dueDateFor({ period: "2026-12", dueDay: 10, joinedAt: "2026-12-05" }), "2026-12-12");
  assert.equal(dueDateFor({ period: "2026-12", dueDay: 10, joinedAt: "2026-12-28" }), "2027-01-04"); // may spill into next month
});

test("daysLate: 0 until the day after due", () => {
  assert.equal(daysLate("2026-12-10", "2026-12-09"), 0);
  assert.equal(daysLate("2026-12-10", "2026-12-10"), 0);
  assert.equal(daysLate("2026-12-10", "2026-12-11"), 1);
  assert.equal(daysLate("2026-12-10", "2027-01-09"), 30);
});

test("invoice number is stable and padded", () => {
  assert.equal(invoiceNumber("2026-12", 123), "INV-202612-000123");
});

test("display status: pending turns overdue the day after due; others stay as stored", () => {
  assert.equal(displayStatus({ status: "pending", dueAt: "2026-12-10" }, "2026-12-10"), "pending");
  assert.equal(displayStatus({ status: "pending", dueAt: "2026-12-10" }, "2026-12-11"), "overdue");
  assert.equal(displayStatus({ status: "rejected", dueAt: "2026-01-10" }, "2026-12-11"), "rejected");
  assert.equal(displayStatus({ status: "paid", dueAt: "2026-01-10" }, "2026-12-11"), "paid");
  assert.equal(displayStatus({ status: "claimed", dueAt: "2026-01-10" }, "2026-12-11"), "claimed");
});

test("transitions", () => {
  assert.equal(nextInvoiceStatus("pending", "claim"), "claimed");
  assert.equal(nextInvoiceStatus("rejected", "claim"), "claimed"); // guardian can claim again after a rejection
  assert.equal(nextInvoiceStatus("pending", "mark_paid"), "paid");
  assert.equal(nextInvoiceStatus("claimed", "confirm"), "paid");
  assert.equal(nextInvoiceStatus("claimed", "reject"), "rejected");
  assert.equal(nextInvoiceStatus("pending", "void"), "void");
  // refused
  assert.equal(nextInvoiceStatus("claimed", "mark_paid"), null); // must go through verify
  assert.equal(nextInvoiceStatus("claimed", "void"), null);
  assert.equal(nextInvoiceStatus("claimed", "claim"), null);
  assert.equal(nextInvoiceStatus("paid", "claim"), null);
  assert.equal(nextInvoiceStatus("paid", "void"), null);
  assert.equal(nextInvoiceStatus("void", "mark_paid"), null);
  assert.equal(nextInvoiceStatus("pending", "confirm"), null);
  assert.equal(nextInvoiceStatus("pending", "delete"), null);
});

test("due day validation", () => {
  assert.deepEqual(validateDueDay(10), { ok: true, value: 10 });
  assert.deepEqual(validateDueDay("5"), { ok: true, value: 5 });
  for (const bad of [0, 29, 1.5, "abc", "", null, undefined, "30"]) assert.equal(validateDueDay(bad).ok, false, String(bad));
});

test("note validation", () => {
  assert.deepEqual(validatePaymentNote(undefined), { ok: true, value: null });
  assert.deepEqual(validatePaymentNote("  "), { ok: true, value: null });
  assert.deepEqual(validatePaymentNote(" paid by father "), { ok: true, value: "paid by father" });
  assert.equal(validatePaymentNote("x".repeat(301)).ok, false);
  assert.equal(validatePaymentNote(5).ok, false);
});

test("summary: void ignored, outstanding includes claimed, overdue excludes claimed", () => {
  const today = "2026-12-15";
  const s = summarizeInvoices([
    { amount: 1000, status: "paid", dueAt: "2026-12-10" },
    { amount: 1000, status: "pending", dueAt: "2026-12-10" },   // overdue
    { amount: 500, status: "pending", dueAt: "2026-12-20" },    // not yet due
    { amount: 700, status: "claimed", dueAt: "2026-12-10" },    // waiting for verify
    { amount: 300, status: "rejected", dueAt: "2026-12-10" },   // overdue again
    { amount: 999, status: "void", dueAt: "2026-12-10" },
  ], today);
  assert.deepEqual(s, {
    count: 5, billed: 3500,
    paidCount: 1, paid: 1000,
    claimedCount: 1, claimed: 700,
    outstandingCount: 4, outstanding: 2500,
    overdueCount: 2, overdue: 1300,
    collectionPct: 29,
  });
  assert.equal(summarizeInvoices([], today).collectionPct, 0);
});

test("payments stay owner-only: assistants have no payments.* permission", () => {
  for (const p of ["payments.view", "payments.verify"]) {
    assert.equal(can("owner", p), true);
    assert.equal(can("assistant", p), false);
  }
  const keys = navForRole("assistant").map((i) => i.key);
  assert.equal(keys.includes("payments"), false);
});

test("gateway may only settle an invoice that is still payable", () => {
  for (const s of ["pending", "claimed", "rejected"]) assert.equal(canApplyGatewayPayment(s), true, s);
  for (const s of ["void", "paid", "", "VOID", "cancelled", "unknown", null, undefined]) {
    assert.equal(canApplyGatewayPayment(s), false, String(s));
  }
  assert.deepEqual([...GATEWAY_PAYABLE_STATUSES], ["pending", "claimed", "rejected"]);
  assert.equal(Object.isFrozen(GATEWAY_PAYABLE_STATUSES), true);
  // void is reachable from pending/rejected only, and nothing moves out of void: it is terminal.
  assert.equal(nextInvoiceStatus("pending", "void"), "void");
  assert.equal(nextInvoiceStatus("void", "confirm"), null);
  assert.equal(nextInvoiceStatus("void", "mark_paid"), null);
});

test("a delayed callback on a voided invoice is refused, not turned into paid", () => {
  // Regression: the guardian paid on a checkout link minted before the teacher voided the invoice.
  assert.equal(
    gatewayPaymentDecision({ invoiceStatus: "void", invoiceAmount: 1500, paidAmount: 1500 }),
    "invoice_closed",
  );
  // Status wins over the amount: a mismatched amount on a closed invoice is still closed, never amount_mismatch
  // (which would invite the provider to retry).
  assert.equal(
    gatewayPaymentDecision({ invoiceStatus: "void", invoiceAmount: 1500, paidAmount: 999 }),
    "invoice_closed",
  );
  // An unknown status is refused rather than guessed.
  assert.equal(
    gatewayPaymentDecision({ invoiceStatus: "cancelled", invoiceAmount: 1500, paidAmount: 1500 }),
    "invoice_closed",
  );
});

test("gateway decision is idempotent on paid and exact on amount", () => {
  assert.equal(
    gatewayPaymentDecision({ invoiceStatus: "paid", invoiceAmount: 1500, paidAmount: 1500 }),
    "already_paid",
  );
  // already_paid wins over an amount mismatch so a redelivery is never retried or re-recorded.
  assert.equal(
    gatewayPaymentDecision({ invoiceStatus: "paid", invoiceAmount: 1500, paidAmount: 1 }),
    "already_paid",
  );
  for (const s of ["pending", "claimed", "rejected"]) {
    assert.equal(gatewayPaymentDecision({ invoiceStatus: s, invoiceAmount: 1500, paidAmount: 1500 }), "applied", s);
  }
  assert.equal(
    gatewayPaymentDecision({ invoiceStatus: "pending", invoiceAmount: 1500, paidAmount: 1499 }),
    "amount_mismatch",
  );
  // Postgres returns integer columns as strings; the comparison must not fall over on "1500" vs 1500.
  assert.equal(
    gatewayPaymentDecision({ invoiceStatus: "pending", invoiceAmount: "1500", paidAmount: 1500 }),
    "applied",
  );
  assert.equal(
    gatewayPaymentDecision({ invoiceStatus: "pending", invoiceAmount: 1500, paidAmount: "1500" }),
    "applied",
  );
});
