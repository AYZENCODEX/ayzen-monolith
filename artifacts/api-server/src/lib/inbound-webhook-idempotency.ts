/**
 * inbound-webhook-idempotency.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure helpers for the Okass WhatsApp inbound webhook
 * (routes/coaching-messages.ts → POST /webhooks/coaching/whatsapp).
 *
 * Why this exists: the provider (Meta) retries a webhook delivery until it gets
 * a 2xx, and a captured body+signature pair can be replayed. Signature
 * verification proves the payload is genuine — it does NOT prove it is the
 * first time we have seen it. `handleInboundMessage` has real side effects (it
 * can open a "paid" claim on a guardian's invoice and send messages), so the
 * dedupe decision has to be made BEFORE those side effects run, keyed on the
 * provider's message id.
 *
 * Kept dependency-free (node:crypto only) so it is unit-testable without a DB.
 */

import { createHash } from "node:crypto";

/** Longest key we will store / compare; provider ids are ~60 chars. */
export const MAX_INBOUND_KEY_LENGTH = 200;

/** Synthetic keys are bucketed by hour so a re-send after an hour still runs. */
export const SYNTHETIC_KEY_BUCKET_MS = 60 * 60 * 1000;

/**
 * Stable idempotency key for one inbound message.
 *
 * - Normal case: the provider message id (`wamid....`), trimmed and bounded.
 * - Malformed payload with no id: a hash of (from, body) bucketed by the hour.
 *   That still collapses the retry storm a missing id would otherwise cause,
 *   without permanently swallowing a second identical message next hour.
 */
export function deriveInboundMessageKey(
  msg: { id?: unknown; from?: unknown; text?: unknown },
  now: number = Date.now(),
): string {
  const id = typeof msg.id === "string" ? msg.id.trim() : "";
  if (id) return id.slice(0, MAX_INBOUND_KEY_LENGTH);
  const from = typeof msg.from === "string" ? msg.from : String(msg.from ?? "");
  const text = typeof msg.text === "string" ? msg.text : String(msg.text ?? "");
  const bucket = Math.floor(now / SYNTHETIC_KEY_BUCKET_MS);
  const digest = createHash("sha256").update(`${from}\u0000${text}\u0000${bucket}`).digest("hex");
  return `synthetic:${digest.slice(0, 40)}`;
}

/** Outcome written while the handler is still running, so a crash is visible. */
export const INBOUND_PENDING_OUTCOME = "processing";

/** Outcome written when the handler threw; the row is kept so it is not re-run. */
export const INBOUND_FAILED_OUTCOME = "error";

/**
 * A claim row is "mine to process" only when the INSERT ... ON CONFLICT DO
 * NOTHING actually returned a row. Anything else is a duplicate delivery.
 */
export function claimedByInsert(returnedRows: number): boolean {
  return returnedRows === 1;
}
