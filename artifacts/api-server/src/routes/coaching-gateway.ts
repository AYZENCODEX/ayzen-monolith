import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { invoiceNumber } from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import {
  applyGatewayPayment,
  buildCheckoutUrl,
  gatewayConfig,
  gatewayConfigured,
  gatewayRefFor,
  verifySignature,
} from "../lib/coaching-gateway";
import { invoicePdf } from "../lib/coaching-invoice-pdf";
import { attachmentDisposition } from "../lib/download-disposition";

/**
 * Phase 4B — hosted checkout, signed webhook and invoice PDF.
 *
 * The PDF and the checkout link are authenticated; the webhook is public but signed. Both live here so the
 * payment surface is one file.
 */
const router = Router();

function appUrl(): string {
  return (
    process.env.COACHING_PUBLIC_URL?.trim() ||
    process.env.PUBLIC_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    "https://ayzen.tech"
  );
}

type InvoiceRow = {
  id: number;
  workspace_id: number;
  student_id: number;
  batch_id: number;
  period: string;
  amount: number;
  due_at: string;
  status: string;
  paid_at: Date | string | null;
  full_name: string;
  nickname: string | null;
  batch_title: string;
  guardian_name: string | null;
};

async function loadInvoice(workspaceId: number, invoiceId: number): Promise<InvoiceRow | null> {
  const r = await db.execute(sql`
    SELECT i.id, i.workspace_id, i.student_id, i.batch_id, i.period, i.amount, i.due_at, i.status, i.paid_at,
           s.full_name, s.nickname, b.name AS batch_title,
           (SELECT g.name FROM coaching_guardians g WHERE g.student_id = s.id ORDER BY g.id LIMIT 1) AS guardian_name
    FROM coaching_invoices i
    JOIN coaching_students s ON s.id = i.student_id
    JOIN coaching_batches b ON b.id = i.batch_id
    WHERE i.id = ${invoiceId}::int AND i.workspace_id = ${workspaceId}::int
  `);
  return (r.rows[0] as InvoiceRow | undefined) ?? null;
}

/** GET /coaching/invoices/:id/pdf — one A4 invoice, streamed inline. */
router.get("/invoices/:id/pdf", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "payments.view");
  if (!m) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid invoice id" });

  const inv = await loadInvoice(m.workspaceId, id);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });

  const payments = await db.execute(sql`
    SELECT amount, method, status, claimed_at, verified_at, note
    FROM coaching_payments WHERE invoice_id = ${id}::int ORDER BY claimed_at ASC
  `);

  const number = invoiceNumber(inv.period, inv.id);
  const pdf = invoicePdf({
    invoiceNo: number,
    brand: process.env.COACHING_BRAND_NAME?.trim() || "AYZEN Coaching",
    batchTitle: inv.batch_title,
    studentName: inv.full_name,
    guardianName: inv.guardian_name,
    period: inv.period,
    amount: inv.amount,
    dueAt: inv.due_at,
    status: inv.status,
    paidAt: inv.paid_at ? String(inv.paid_at).slice(0, 10) : null,
    payments: (payments.rows as Array<{
      amount: number;
      method: string;
      status: string;
      claimed_at: Date | string | null;
      verified_at: Date | string | null;
      note: string | null;
    }>).map((p) => ({
      at: String(p.verified_at ?? p.claimed_at ?? "").slice(0, 10),
      method: p.method,
      amount: Number(p.amount),
      status: p.status,
    })),
  });

  // application/pdf is on the helper's inline allowlist, so behaviour is
  // unchanged (the PDF still opens in the browser) but the filename now goes
  // through one sanitiser instead of being interpolated into the header.
  const disposition = attachmentDisposition("application/pdf", `${number}.pdf`);
  res.setHeader("Content-Type", disposition.contentType);
  res.setHeader("Content-Disposition", disposition.header);
  res.setHeader("Cache-Control", "private, no-store");
  return res.send(Buffer.from(pdf));
});

/** POST /coaching/invoices/:id/gateway-link — build the signed hosted-checkout redirect. */
router.post("/invoices/:id/gateway-link", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  if (!m) return;

  const cfg = gatewayConfig();
  if (!cfg) {
    return res.status(503).json({
      error: "Hosted checkout is not configured. Set the gateway merchant id, secret and checkout URL first.",
      code: "GATEWAY_NOT_CONFIGURED",
    });
  }

  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid invoice id" });

  const inv = await loadInvoice(m.workspaceId, id);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  if (inv.status === "paid") return res.status(409).json({ error: "Invoice is already paid" });
  if (inv.status === "void") return res.status(409).json({ error: "Invoice is void" });

  const url = buildCheckoutUrl(cfg, {
    workspaceId: m.workspaceId,
    invoiceId: inv.id,
    amount: inv.amount,
    studentName: inv.full_name,
    callbackUrl: `${appUrl().replace(/\/$/, "")}/teacher/payments/invoices?paid=${inv.id}`,
  });

  return res.json({
    url,
    ref: gatewayRefFor(m.workspaceId, inv.id),
    amount: inv.amount,
    provider: cfg.provider,
  });
});

export default router;

/**
 * Public gateway webhook. Mounted at /webhooks/coaching (raw body), so the HMAC is checked over the exact bytes the
 * provider sent.
 */
export const coachingGatewayWebhookRouter = Router();

coachingGatewayWebhookRouter.post("/gateway", async (req, res) => {
  const cfg = gatewayConfig();
  if (!cfg) return res.status(503).json({ error: "Gateway not configured" });

  const raw = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : typeof req.body === "string" ? req.body : "";
  if (!raw) return res.status(400).json({ error: "Empty body" });

  const header =
    (req.header("x-ayzen-signature") ?? req.header("x-gateway-signature") ?? req.header("x-signature")) || undefined;
  if (!verifySignature(cfg.webhookSecret, raw, header)) {
    return res.status(401).json({ error: "Bad signature" });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return res.status(400).json({ error: "Invalid JSON" });
  }

  const ref = String(payload.ref ?? payload.reference ?? "").trim();
  const amount = Number(payload.amount ?? 0);
  const txn =
    String(payload.txn_id ?? payload.transaction_id ?? payload.trx_id ?? payload.payment_id ?? "").trim() || ref;
  const status = String(payload.status ?? "paid").toLowerCase();

  if (!ref) return res.status(400).json({ error: "Missing ref" });
  if (status !== "paid" && status !== "success" && status !== "completed") {
    return res.status(200).json({ ok: true, ignored: true, status });
  }

  const result = await applyGatewayPayment({
    ref,
    amount,
    gatewayTxnId: txn,
    provider: String(payload.provider ?? cfg.provider),
  });

  if (result.status === "amount_mismatch") {
    return res.status(409).json({ ok: false, ...result });
  }
  // A delayed callback for an invoice that was voided (or is otherwise closed) after this checkout link was minted:
  // money reached the provider but the invoice must not be resurrected. Nothing is recorded, and the caller gets a
  // permanent failure so the payment can be refunded/reconciled by hand.
  if (result.status === "invoice_closed") {
    return res.status(409).json({ ok: false, code: "INVOICE_NOT_PAYABLE", ...result });
  }
  return res.status(200).json({ ok: true, ...result });
});
