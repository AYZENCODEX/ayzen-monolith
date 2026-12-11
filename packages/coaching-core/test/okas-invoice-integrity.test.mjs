/**
 * Regression tests for three money bugs from the second Okas audit.
 *
 * 1. Due dates are DATE-only values, so "due today" must not read as overdue. The portal used to compare the date's
 *    UTC midnight against the current clock, which marks an invoice late for the whole Dhaka morning (UTC+6).
 * 2. A partial payment must never be collected twice: whatever is written against an invoice is the remainder after
 *    the money already verified, and never a negative amount.
 * 3. displayStatus / summarizeInvoices have to use that same calendar-day rule, or the teacher board and the portal
 *    disagree about the same invoice.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  claimSettlement, displayStatus, dueDateIso, daysLate, isOverdue, outstandingAmount, summarizeInvoices,
  todayInDhaka,
} from "../src/index.mjs";

const dhaka = (iso) => todayInDhaka(new Date(iso));

test("a date-only due date never shifts a calendar day", () => {
  assert.equal(dueDateIso("2026-12-05"), "2026-12-05");
  // A driver that hands the DATE column back as a Date gives UTC midnight of the same day.
  assert.equal(dueDateIso(new Date("2026-12-05T00:00:00.000Z")), "2026-12-05");
  assert.equal(dueDateIso("2026-12-05T00:00:00.000Z"), "2026-12-05");
  assert.equal(dueDateIso(null), "");
  assert.equal(dueDateIso(undefined), "");
  assert.equal(dueDateIso("not a date"), "");
});

test("due today is not overdue, but the next local day is", () => {
  // 09:00 on the 5th in Dhaka is 03:00Z the same day: UTC midnight of the due date has already passed.
  const morning = dhaka("2026-12-05T03:00:00.000Z");
  assert.equal(morning, "2026-12-05");
  assert.equal(isOverdue("2026-12-05", morning), false);
  assert.equal(isOverdue("2026-12-04", morning), true);
  assert.equal(isOverdue("2026-12-06", morning), false);

  // The Dhaka day rolls over at 18:00Z, and the invoice becomes late with it.
  assert.equal(dhaka("2026-12-05T17:59:00.000Z"), "2026-12-05");
  assert.equal(dhaka("2026-12-05T18:01:00.000Z"), "2026-12-06");
  assert.equal(isOverdue("2026-12-05", dhaka("2026-12-05T18:01:00.000Z")), true);
});

test("an unparseable due date is never called overdue", () => {
  assert.equal(isOverdue("", "2026-12-05"), false);
  assert.equal(isOverdue(null, "2026-12-05"), false);
  assert.equal(isOverdue("2026-12-05", ""), false);
});

test("displayStatus marks an invoice overdue only after its due date", () => {
  const inv = { status: "pending", dueAt: "2026-12-05" };
  assert.equal(displayStatus(inv, "2026-12-05"), "pending");
  assert.equal(displayStatus(inv, "2026-12-06"), "overdue");
  // Terminal statuses are reported as stored, whatever the date says.
  assert.equal(displayStatus({ status: "paid", dueAt: "2026-01-01" }, "2026-12-06"), "paid");
  assert.equal(displayStatus({ status: "void", dueAt: "2026-01-01" }, "2026-12-06"), "void");
});

test("summarizeInvoices counts an invoice due today as outstanding, not overdue", () => {
  const s = summarizeInvoices([
    { status: "pending", dueAt: "2026-12-05", amount: 2000, paidAmount: 0 },
    { status: "pending", dueAt: "2026-12-04", amount: 1000, paidAmount: 0 },
  ], "2026-12-05");
  assert.equal(s.overdueCount, 1);
  assert.equal(s.overdue, 1000);
});

test("daysLate is 0 on the due date", () => {
  assert.equal(daysLate("2026-12-05", "2026-12-05"), 0);
  assert.equal(daysLate("2026-12-05", "2026-12-08"), 3);
  assert.equal(daysLate("2026-12-05", ""), 0);
});

test("outstandingAmount is what is left after the verified money, never negative", () => {
  assert.equal(outstandingAmount(2000, 0), 2000);
  assert.equal(outstandingAmount(2000, 500), 1500);
  assert.equal(outstandingAmount(2000, 2000), 0);
  assert.equal(outstandingAmount(2000, 2500), 0);
  assert.equal(outstandingAmount(2000), 2000);
  assert.equal(outstandingAmount(0, 0), 0);
  assert.equal(outstandingAmount(2000, undefined), 2000);
});

test("a 500 taka payment on a 2,000 taka invoice settles only the remaining 1,500", () => {
  // What "Mark paid" records for a student who already paid 500: the remainder, so the ledger totals 2,000.
  const before = claimSettlement({ invoiceAmount: 2000, verifiedSoFar: 500, claimAmount: outstandingAmount(2000, 500) });
  assert.equal(before.total, 2000);
  assert.equal(before.remaining, 0);
  assert.equal(before.overpaid, 0);
  assert.equal(before.settled, true);

  // Recording the full amount again is the bug that used to appear: 2,500 collected for a 2,000 invoice.
  const doubled = claimSettlement({ invoiceAmount: 2000, verifiedSoFar: 500, claimAmount: 2000 });
  assert.equal(doubled.total, 2500);
  assert.equal(doubled.overpaid, 500);
});
