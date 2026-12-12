/**
 * Phase 4B — hosted-checkout gateway adapter.
 *
 * Deliberately provider-agnostic: a Bangladeshi coaching centre will use bKash/SSLCommerz/Nagad, and the shape they all
 * share is "send the payer to a signed URL, receive a signed webhook back". We build the redirect, verify the signature,
 * and record the payment once. No provider SDK, no credentials in the repo.
 *
 * Render env (all optional, feature stays off until they exist):
 *   COACHING_GATEWAY_CHECKOUT_URL  e.g. https://sandbox.sslcommerz.com/gwprocess/v4/api.php
 *   COACHING_GATEWAY_MERCHANT_ID
 *   COACHING_GATEWAY_SECRET        used to sign the checkout redirect and (by default) the webhook body
 *   COACHING_GATEWAY_WEBHOOK_SECRET optional, if the provider signs with a different key
 *   COACHING_GATEWAY_PROVIDER      label stored in notes/audit, e.g. "sslcommerz"
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { gatewayPaymentDecision, todayInDhaka } from "@ayzen/coaching-core";

export type GatewayConfig = {
  provider: string;
  merchantId: string;
  secret: string;
  webhookSecret: string;
  checkoutUrl: string;
};

export function gatewayConfig(): GatewayConfig | null {
  const checkoutUrl = process.env.COACHING_GATEWAY_CHECKOUT_URL?.trim();
  const merchantId = process.env.COACHING_GATEWAY_MERCHANT_ID?.trim();
  const secret = process.env.COACHING_GATEWAY_SECRET?.trim();
  if (!checkoutUrl || !merchantId || !secret) return null;
  return {
    provider: process.env.COACHING_GATEWAY_PROVIDER?.trim() || "gateway",
    merchantId,
    secret,
    webhookSecret: process.env.COACHING_GATEWAY_WEBHOOK_SECRET?.trim() || secret,
    checkoutUrl,
  };
}

export function gatewayConfigured(): boolean {
  return gatewayConfig() !== null;
}

/** Stable, opaque reference for one invoice. The webhook echoes it back, and the unique index makes it idempotent. */
export function gatewayRefFor(workspaceId: number, invoiceId: number): string {
  return `ayz-${workspaceId}-${invoiceId}`;
}

export function parseGatewayRef(ref: string): { workspaceId: number; invoiceId: number } | null {
  const m = /^ayz-(\d{1,9})-(\d{1,9})$/.exec(ref.trim());
  if (!m) return null;
  return { workspaceId: Number(m[1]), invoiceId: Number(m[2]) };
}

/** HMAC-SHA256 hex of the raw body. Used both for the outbound signature and the inbound check. */
export function signPayload(secret: string, raw: string): string {
  return createHmac("sha256", secret).update(raw, "utf8").digest("hex");
}

export function verifySignature(secret: string, raw: string, header: string | undefined | null): boolean {
  // Fail closed. An empty secret is not "no signature required": HMAC with an
  // empty key is trivially reproducible by anyone who knows the body, so a
  // misconfigured deploy must reject rather than accept. gatewayConfig() already
  // refuses to build a config without a secret; this is the second line.
  if (!secret || !header) return false;
  const given = header.trim().replace(/^sha256=/i, "");
  const expected = signPayload(secret, raw);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(given, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Where to send the payer. `sig` covers ref+amount+merchant so a tampered amount cannot be replayed into the checkout.
 * The provider we integrate first only needs these fields; anything it adds (its own token) is its business.
 */
export function buildCheckoutUrl(cfg: GatewayConfig, input: {
  workspaceId: number; invoiceId: number; amount: number; studentName?: string; callbackUrl: string;
}): string {
  const ref = gatewayRefFor(input.workspaceId, input.invoiceId);
  const sig = signPayload(cfg.secret, `${ref}|${input.amount}|${cfg.merchantId}`);
  const url = new URL(cfg.checkoutUrl);
  url.searchParams.set("merchant_id", cfg.merchantId);
  url.searchParams.set("amount", String(input.amount));
  url.searchParams.set("currency", "BDT");
  url.searchParams.set("ref", ref);
  url.searchParams.set("sig", sig);
  url.searchParams.set("desc", `AYZEN coaching fee ${input.studentName ?? ""}`.trim());
  url.searchParams.set("callback", input.callbackUrl);
  return url.toString();
}

export type GatewayApplyResult =
  | { status: "applied"; paymentId: number; invoiceId: number }
  | { status: "duplicate"; invoiceId: number | null }
  | { status: "already_paid"; invoiceId: number }
  | { status: "invoice_closed"; invoiceId: number; invoiceStatus: string }
  | { status: "amount_mismatch"; invoiceId: number; expected: number; received: number }
  | { status: "not_found" };

/** Postgres unique_violation, raised when two webhooks race the same gateway reference past the pre-check. */
function pgErrorCode(err: unknown): string | null {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

/**
 * Record a confirmed gateway payment. Idempotent on `gateway_ref`: a webhook redelivered five times records one payment
 * and one invoice transition.
 *
 * The invoice row is locked, its status is checked *before* anything is written, and the paid transition is a
 * conditional UPDATE restricted to the payable statuses (packages/coaching-core gatewayPaymentDecision). A checkout link
 * minted before the invoice was voided can still be paid at the provider, so a delayed callback arrives for a `void`
 * invoice: it returns `invoice_closed`, writes no payment row and leaves the invoice alone. The `WHERE ... status IN`
 * clause is the guarantee even if the row lock were ever bypassed, and a lost race (0 rows moved) re-reads the status
 * instead of forcing 'paid'. Because the ledger row is inserted only after the transition succeeds, a voided invoice can
 * never end up with a verified gateway payment in coaching_payments.
 */
export async function applyGatewayPayment(input: {
  ref: string; amount: number; gatewayTxnId: string; provider?: string;
}): Promise<GatewayApplyResult> {
  const parsed = parseGatewayRef(input.ref);
  if (!parsed) return { status: "not_found" };
  const { workspaceId, invoiceId } = parsed;

  const existing = await db.execute(sql`
    SELECT id FROM coaching_payments WHERE method = 'gateway' AND gateway_ref = ${input.gatewayTxnId} LIMIT 1
  `);
  if (existing.rows.length > 0) return { status: "duplicate", invoiceId };

  try {
    return await db.transaction(async (tx) => {
      const inv = await tx.execute(sql`
        SELECT id, workspace_id, student_id, status, amount, paid_at
        FROM coaching_invoices
        WHERE id = ${invoiceId}::int AND workspace_id = ${workspaceId}::int
        FOR UPDATE
      `);
      const invoice = inv.rows[0] as
        | { id: number; workspace_id: number; student_id: number; status: string; amount: number; paid_at: string | null }
        | undefined;
      if (!invoice) return { status: "not_found" as const };

      const decision = gatewayPaymentDecision({
        invoiceStatus: invoice.status,
        invoiceAmount: invoice.amount,
        paidAmount: Number(input.amount),
      });
      if (decision === "already_paid") return { status: "already_paid" as const, invoiceId };
      if (decision === "invoice_closed") {
        return { status: "invoice_closed" as const, invoiceId, invoiceStatus: invoice.status };
      }
      if (decision === "amount_mismatch") {
        return {
          status: "amount_mismatch" as const,
          invoiceId,
          expected: invoice.amount,
          received: Number(input.amount),
        };
      }

      // The actual state transition: only a still-payable invoice can move to paid.
      const moved = await tx.execute(sql`
        UPDATE coaching_invoices
        SET status = 'paid', paid_at = NOW(), updated_at = NOW()
        WHERE id = ${invoiceId}::int AND workspace_id = ${workspaceId}::int
          AND status IN ('pending', 'claimed', 'rejected')
        RETURNING id
      `);
      if (moved.rows.length === 0) {
        const again = await tx.execute(sql`
          SELECT status FROM coaching_invoices
          WHERE id = ${invoiceId}::int AND workspace_id = ${workspaceId}::int
          FOR UPDATE
        `);
        const row = again.rows[0] as { status: string } | undefined;
        if (!row) return { status: "not_found" as const };
        if (row.status === "paid") return { status: "already_paid" as const, invoiceId };
        return { status: "invoice_closed" as const, invoiceId, invoiceStatus: row.status };
      }

      // Any open cash claim on this invoice loses to the gateway payment; it is a claim, not money.
      await tx.execute(sql`
        UPDATE coaching_payments
        SET status = 'rejected', reject_reason = 'paid online via gateway', updated_at = NOW()
        WHERE invoice_id = ${invoiceId}::int AND status = 'claimed'
      `);

      // Ledger last: if this insert loses the gateway_ref race, the transaction rolls back and the invoice stays as it was.
      const paid = await tx.execute(sql`
        INSERT INTO coaching_payments
          (workspace_id, invoice_id, method, amount, status, claim_source, gateway_ref, note, verified_at)
        VALUES
          (${workspaceId}::int, ${invoiceId}::int, 'gateway', ${invoice.amount}::int, 'verified', 'gateway',
           ${input.gatewayTxnId}, ${`${input.provider ?? "gateway"} webhook`}, NOW())
        RETURNING id
      `);
      const paymentId = (paid.rows[0] as { id: number }).id;

      return { status: "applied" as const, paymentId, invoiceId };
    });
  } catch (err) {
    if (pgErrorCode(err) === "23505") return { status: "duplicate", invoiceId };
    throw err;
  }
}

/** Today in Dhaka, used by the invoice PDF/serial line. */
export function gatewayToday(): string {
  return todayInDhaka();
}
