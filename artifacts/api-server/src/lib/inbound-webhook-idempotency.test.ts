/**
 * Regression tests for the inbound WhatsApp webhook idempotency helpers.
 *
 * These exist because the webhook used to verify the signature and then run
 * `handleInboundMessage()` for every delivery. A signature proves the payload is
 * genuine, not that it is new: Meta retries until it sees a 2xx, and a captured
 * body+signature pair can be replayed. `handleInboundMessage()` can open a
 * "paid" claim on an invoice, so a replay was a real duplicate-payment path.
 *
 * Run: node --test --import tsx src/lib/inbound-webhook-idempotency.test.ts
 */

import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  INBOUND_FAILED_OUTCOME,
  INBOUND_PENDING_OUTCOME,
  MAX_INBOUND_KEY_LENGTH,
  SYNTHETIC_KEY_BUCKET_MS,
  claimedByInsert,
  deriveInboundMessageKey,
} from "./inbound-webhook-idempotency";

test("a provider message id is the idempotency key, so a retry maps to the same key", () => {
  const first = deriveInboundMessageKey({ id: "wamid.HBgM123", from: "8801700000000", text: "PAID" });
  const retry = deriveInboundMessageKey({ id: "wamid.HBgM123", from: "8801700000000", text: "PAID" });
  assert.equal(first, retry);
  assert.equal(first, "wamid.HBgM123");
});

test("two different provider ids never collide even with identical text", () => {
  const a = deriveInboundMessageKey({ id: "wamid.AAA", from: "8801700000000", text: "PAID" });
  const b = deriveInboundMessageKey({ id: "wamid.BBB", from: "8801700000000", text: "PAID" });
  assert.notEqual(a, b);
});

test("the key is trimmed and bounded so a huge id cannot bloat the unique index", () => {
  const key = deriveInboundMessageKey({ id: `  ${"x".repeat(5000)}  `, from: "1", text: "hi" });
  assert.equal(key.length, MAX_INBOUND_KEY_LENGTH);
  assert.equal(key, key.trim());
});

test("a missing provider id still dedupes retries, and does not swallow next hour's message", () => {
  const now = 1_700_000_000_000;
  const first = deriveInboundMessageKey({ id: "", from: "8801700000000", text: "PAID" }, now);
  const retry = deriveInboundMessageKey({ from: "8801700000000", text: "PAID" }, now + 5_000);
  assert.equal(first, retry, "a retry inside the same hour must map to the same key");
  assert.match(first, /^synthetic:[0-9a-f]{40}$/);

  const nextHour = deriveInboundMessageKey(
    { from: "8801700000000", text: "PAID" },
    now + SYNTHETIC_KEY_BUCKET_MS + 1,
  );
  assert.notEqual(first, nextHour, "the same text next hour is a new message, not a duplicate");
});

test("synthetic keys are scoped to sender and body, not just the clock", () => {
  const now = 1_700_000_000_000;
  const a = deriveInboundMessageKey({ from: "8801700000001", text: "PAID" }, now);
  const b = deriveInboundMessageKey({ from: "8801700000002", text: "PAID" }, now);
  const c = deriveInboundMessageKey({ from: "8801700000001", text: "STOP" }, now);
  assert.notEqual(a, b);
  assert.notEqual(a, c);
});

test("only an INSERT that returned a row claims the delivery", () => {
  // ON CONFLICT DO NOTHING returns zero rows for a duplicate delivery.
  assert.equal(claimedByInsert(1), true);
  assert.equal(claimedByInsert(0), false);
  // Defensive: never treat an unexpected row count as a claim.
  assert.equal(claimedByInsert(2), false);
});

test("pending and failed outcomes are distinct so a crash is visible in the log table", () => {
  assert.equal(INBOUND_PENDING_OUTCOME, "processing");
  assert.equal(INBOUND_FAILED_OUTCOME, "error");
  assert.notEqual(INBOUND_PENDING_OUTCOME, INBOUND_FAILED_OUTCOME);
});
