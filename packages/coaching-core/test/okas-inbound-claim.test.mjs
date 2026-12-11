// Regression: a WhatsApp "paid" claim must leave the invoice reviewable. The claim transition existed in the domain
// (pending|rejected -> claimed) but the inbound webhook never applied it, so confirm/reject answered 409 INVALID_STATE on
// a pending invoice and the claim sat in the queue forever. This locks the sequence the route now performs.
import test from "node:test";
import assert from "node:assert/strict";
import { nextInvoiceStatus } from "../src/index.mjs";

test("whatsapp claim: pending invoice becomes claimed, then confirm settles it", () => {
  const claimed = nextInvoiceStatus("pending", "claim");
  assert.equal(claimed, "claimed");
  assert.equal(nextInvoiceStatus(claimed, "confirm"), "paid");
});

test("whatsapp claim: rejecting a claim sends the invoice back to rejected, and it can be claimed again", () => {
  const claimed = nextInvoiceStatus("pending", "claim");
  assert.equal(nextInvoiceStatus(claimed, "reject"), "rejected");
  assert.equal(nextInvoiceStatus("rejected", "claim"), "claimed");
});

test("a claim never exists without the invoice being claimed (the drift the review path now repairs)", () => {
  // pending -> claimed -> paid is the only path a claim may take; confirm from pending is refused, which is exactly the
  // 409 the teacher hit when the webhook skipped the claim step.
  assert.equal(nextInvoiceStatus("pending", "confirm"), null);
  assert.equal(nextInvoiceStatus("pending", "reject"), null);
  assert.equal(nextInvoiceStatus("claimed", "claim"), null);
  assert.equal(nextInvoiceStatus("void", "claim"), null);
  assert.equal(nextInvoiceStatus("paid", "claim"), null);
});

test("claim is idempotent against a second guardian reply: claimed invoices reject a second claim", () => {
  assert.equal(nextInvoiceStatus("claimed", "claim"), null);
});
