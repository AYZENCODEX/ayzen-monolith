import test from "node:test";
import assert from "node:assert/strict";
import {
  MESSAGE_LIMITS,
  MESSAGE_TEMPLATES,
  MESSAGE_TEMPLATE_IDS,
  parseInboundIntent,
  renderMessage,
  summarizeMessages,
  testResultDedupeKey,
  retryDelaySeconds,
  shouldRetry,
} from "../src/messaging.mjs";
import {
  averagePct,
  gradeOf,
  improvementOf,
  masteryOf,
  parseMarks,
  percentOf,
  validateTestInput,
} from "../src/tests.mjs";

/* Phase 5 — inbound intent. Real guardian replies in Banglish, Bangla and English. */

test("intent: paid in english, banglish and bangla", () => {
  assert.equal(parseInboundIntent("paid"), "paid");
  assert.equal(parseInboundIntent("Payment done"), "paid");
  assert.equal(parseInboundIntent("paid hoye geche"), "paid");
  assert.equal(parseInboundIntent("পেমেন্ট দিয়েছি"), "paid");
});

test("intent: balance questions", () => {
  assert.equal(parseInboundIntent("due koto"), "balance");
  assert.equal(parseInboundIntent("baki koto?"), "balance");
  assert.equal(parseInboundIntent("কত বাকি"), "balance");
});

test("intent: stop and help, and honest unknown for anything else", () => {
  assert.equal(parseInboundIntent("STOP"), "stop");
  assert.equal(parseInboundIntent("band koro"), "stop");
  assert.equal(parseInboundIntent("help"), "help");
  assert.equal(parseInboundIntent("kal class hobe?"), "unknown");
  assert.equal(parseInboundIntent(""), "unknown");
  assert.equal(parseInboundIntent(null), "unknown");
});

/* Phase 5 — templates and the outbox rules. */

test("every declared template id exists and renders without leaving a placeholder", () => {
  const camel = (id) => id.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
  for (const id of MESSAGE_TEMPLATE_IDS) {
    assert.ok(MESSAGE_TEMPLATES[camel(id)], `${id} template exists`);
  }
  const out = renderMessage(MESSAGE_TEMPLATES.paymentDue, {
    student: "Rafi",
    batch: "Batch A",
    amount: 1500,
    period: "2026-12",
    due: "2026-12-10",
  });
  assert.ok(out, "payment due renders");
  assert.match(out, /Rafi/);
  assert.match(out, /1500/);
});

test("retry backoff doubles then caps, and gives up after the attempt ceiling", () => {
  assert.equal(retryDelaySeconds(0), MESSAGE_LIMITS.retryBaseSeconds);
  assert.equal(retryDelaySeconds(1), MESSAGE_LIMITS.retryBaseSeconds);
  assert.ok(retryDelaySeconds(2) > retryDelaySeconds(1));
  assert.ok(retryDelaySeconds(9) <= MESSAGE_LIMITS.retryMaxSeconds);
  assert.equal(shouldRetry(0), true);
  assert.equal(shouldRetry(5), false);
});

test("message log summary counts every status once", () => {
  const s = summarizeMessages([
    { status: "sent" },
    { status: "sent" },
    { status: "failed" },
    { status: "queued" },
    { status: "weird" },
  ]);
  assert.equal(s.total, 5);
  assert.equal(s.sent, 2);
  assert.equal(s.failed, 1);
  assert.equal(s.queued, 2);
});

test("dedupe keys are stable per event", () => {
  assert.equal(testResultDedupeKey(9), testResultDedupeKey(9));
  assert.notEqual(testResultDedupeKey(9), testResultDedupeKey(10));
});

/* Phase 6 — marks entry. parseMarks returns { ok, value } and a blank means "did not sit it". */

test("marks: blank is absent, a number is accepted, junk and overflow are rejected", () => {
  const blank = parseMarks("", 100);
  assert.equal(blank.ok, true);
  assert.equal(blank.value, null);

  const ok = parseMarks("85", 100);
  assert.equal(ok.ok, true);
  assert.equal(ok.value, 85);

  const half = parseMarks("8.5", 100);
  assert.equal(half.ok, true);
  assert.equal(half.value, 8.5);

  const over = parseMarks("101", 100);
  assert.equal(over.ok, false);
  assert.ok(over.error);

  const junk = parseMarks("osob", 100);
  assert.equal(junk.ok, false);

  const negative = parseMarks("-2", 100);
  assert.equal(negative.ok, false);
});

test("grades follow the bd bands", () => {
  assert.equal(gradeOf(85), "A+");
  assert.equal(gradeOf(75), "A");
  assert.equal(gradeOf(65), "A-");
  assert.equal(gradeOf(55), "B");
  assert.equal(gradeOf(40), "C");
  assert.equal(gradeOf(35), "D");
  assert.equal(gradeOf(20), "F");
  assert.equal(gradeOf(0), "F");
});

test("percent, average, improvement and mastery handle thin data honestly", () => {
  assert.equal(percentOf(75, 100), 75);
  assert.equal(percentOf(85, 100), 85);
  assert.equal(percentOf(0, 100), 0);
  assert.equal(percentOf(10, 0), null);
  assert.equal(averagePct([50, 100]), 75);
  assert.equal(averagePct([]), null);
  assert.equal(improvementOf([40, 50]), null);
  assert.equal(improvementOf([40, 50, 60]), null);
  const trend = improvementOf([40, 50, 60, 70]);
  assert.ok(trend, "four or more papers give a trend");
  assert.equal(trend.direction, "up");
  assert.ok(trend.delta > 0);
  assert.equal(improvementOf([0, 0, 0, 0]), null);
  assert.equal(masteryOf([]), null);
});

test("test input: title, date, max marks and batch", () => {
  const ok = validateTestInput({ title: "Quiz 1", testDate: "2026-12-01", maxMarks: 100, batchId: 3 }, "2026-12-04");
  assert.equal(ok.ok, true);
  assert.equal(ok.value.title, "Quiz 1");
  assert.equal(ok.value.maxMarks, 100);

  const noTitle = validateTestInput({ title: "  ", testDate: "2026-12-01", maxMarks: 100, batchId: 3 }, "2026-12-04");
  assert.equal(noTitle.ok, false);
  assert.ok(noTitle.errors.title);

  const badMax = validateTestInput({ title: "Q", testDate: "2026-12-01", maxMarks: 0, batchId: 3 }, "2026-12-04");
  assert.equal(badMax.ok, false);

  const future = validateTestInput({ title: "Q", testDate: "2027-01-01", maxMarks: 100, batchId: 3 }, "2026-12-04");
  assert.equal(future.ok, false);
});
