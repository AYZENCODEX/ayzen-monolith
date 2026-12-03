import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { parseInboundIntent, summarizeMessages } from "@ayzen/coaching-core";
import { requireCoachingPermission } from "../lib/coaching-access";
import { messageSummary, notifyStudent, runMessageSweep } from "../lib/coaching-messaging";
import { verifyWhatsappSignature, whatsappConfigured } from "../lib/coaching-wa";

/**
 * Phase 5 — message log, manual retry, and the inbound WhatsApp webhook.
 *
 * Nothing here sends on its own: the worker drains the outbox. These routes only read the log, put a failed row back in
 * the queue, or turn a guardian's reply into an audited inbound row.
 */
const router = Router();

type MessageRow = {
  id: number;
  student_id: number | null;
  template: string;
  channel: string;
  status: string;
  attempts: number;
  body: string | null;
  last_error: string | null;
  to_phone: string | null;
  created_at: Date | string;
  sent_at: Date | string | null;
  next_attempt_at: Date | string | null;
  full_name: string | null;
  nickname: string | null;
};

/** GET /coaching/messages — the log, newest first, with status filters and a search box. */
router.get("/messages", async (req, res) => {
  const m = await requireCoachingPermission(req, res, "guardian.view");
  if (!m) return;

  const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 300);

  const conds = [sql`msg.workspace_id = ${m.workspaceId}::int`];
  if (status && status !== "all") conds.push(sql`msg.status = ${status}`);
  if (q) {
    const like = `%${q}%`;
    conds.push(sql`(s.full_name ILIKE ${like} OR s.nickname ILIKE ${like} OR msg.body ILIKE ${like} OR msg.to_phone ILIKE ${like})`);
  }
  const where = sql.join(conds, sql` AND `);

  const rows = await db.execute(sql`
    SELECT msg.id, msg.student_id, msg.template, msg.channel, msg.status, msg.attempts, msg.body, msg.last_error,
           msg.to_phone, msg.created_at, msg.sent_at, msg.next_attempt_at, s.full_name, s.nickname
    FROM coaching_messages msg
    LEFT JOIN coaching_students s ON s.id = msg.student_id
    WHERE ${where}
    ORDER BY msg.created_at DESC
    LIMIT ${limit}::int
  `);

  const list = (rows.rows as MessageRow[]).map((r) => ({
    id: r.id,
    studentId: r.student_id,
    studentName: r.full_name ?? null,
    nickname: r.nickname ?? null,
    template: r.template,
    channel: r.channel,
    status: r.status,
    attempts: r.attempts,
    body: r.body ?? "",
    lastError: r.last_error ?? null,
    toPhone: r.to_phone ?? null,
    createdAt: r.created_at,
    sentAt: r.sent_at,
    nextAttemptAt: r.next_attempt_at,
  }));

  return res.json({
    messages: list,
    counts: summarizeMessages(list),
    workspace: await messageSummary(m.workspaceId),
    whatsapp: whatsappConfigured() ? "configured" : "not_configured",
  });
});

/** POST /coaching/messages/:id/retry — requeue one failed/skipped message now. */
router.post("/messages/:id/retry", async (req, res) => {
  const m = await requireCoachingPermission(req, res, "messaging.send", { write: true });
  if (!m) return;

  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid message id" });

  const upd = await db.execute(sql`
    UPDATE coaching_messages
    SET status = 'queued', attempts = 0, last_error = NULL, next_attempt_at = now(), updated_at = now()
    WHERE id = ${id}::int AND workspace_id = ${m.workspaceId}::int AND status IN ('failed', 'skipped')
    RETURNING id
  `);
  if (upd.rows.length === 0) return res.status(404).json({ error: "No failed message with that id" });
  return res.json({ ok: true, id });
});

/** POST /coaching/messages/run — run one sweep + drain by hand (owner only, useful right after setup). */
router.post("/messages/run", async (req, res) => {
  const m = await requireCoachingPermission(req, res, "messaging.send", { write: true });
  if (!m) return;
  if (!whatsappConfigured()) {
    return res.status(503).json({ error: "WhatsApp is not configured yet.", code: "WHATSAPP_NOT_CONFIGURED" });
  }
  const result = await runMessageSweep();
  return res.json({ ok: true, ...result });
});

export default router;

/** Public inbound webhook. Mounted at /webhooks/coaching with a raw body. */
export const coachingWhatsappWebhookRouter = Router();

function whatsappVerifyToken(): string | null {
  return process.env.WHATSAPP_VERIFY_TOKEN?.trim() || null;
}

/** Meta's GET handshake. */
coachingWhatsappWebhookRouter.get("/whatsapp", (req, res) => {
  const token = whatsappVerifyToken();
  const mode = String(req.query["hub.mode"] ?? "");
  const challenge = String(req.query["hub.challenge"] ?? "");
  const given = String(req.query["hub.verify_token"] ?? "");
  if (!token) return res.status(503).send("not_configured");
  if (mode === "subscribe" && given === token) return res.status(200).send(challenge);
  return res.status(403).send("forbidden");
});

type InboundMessage = { id: string; from: string; text: string };

/** Meta sends { entry: [{ changes: [{ value: { messages: [...] } }] }] }. Flatten it, tolerate the odd shape. */
function inboxOf(payload: unknown): InboundMessage[] {
  const out: InboundMessage[] = [];
  const root = payload as { entry?: Array<{ changes?: Array<{ value?: { messages?: unknown } }> }> };
  for (const entry of root?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const messages = change?.value?.messages;
      if (!Array.isArray(messages)) continue;
      for (const msg of messages as Array<Record<string, unknown>>) {
        const text =
          (msg.text as { body?: string } | undefined)?.body ??
          (msg.button as { text?: string } | undefined)?.text ??
          (msg.interactive as { button_reply?: { title?: string } } | undefined)?.button_reply?.title ??
          "";
        if (!text) continue;
        out.push({ id: String(msg.id ?? ""), from: String(msg.from ?? ""), text: String(text) });
      }
    }
  }
  return out;
}

/** Phone numbers arrive as "8801..." with no plus; compare on the last 10 digits. */
function tailDigits(value: string): string {
  return value.replace(/\D/g, "").slice(-10);
}

coachingWhatsappWebhookRouter.post("/whatsapp", async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : typeof req.body === "string" ? req.body : "";
  if (!raw) return res.status(400).json({ error: "Empty body" });

  const signature = req.header("x-hub-signature-256") ?? undefined;
  const ok = await verifyWhatsappSignature(raw, signature);
  if (!ok) return res.status(401).json({ error: "Bad signature" });

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return res.status(400).json({ error: "Invalid JSON" });
  }

  const messages = inboxOf(payload);
  const handled: Array<{ id: string; intent: string; outcome: string }> = [];

  for (const msg of messages) {
    const intent = parseInboundIntent(msg.text);
    const tail = tailDigits(msg.from);

    const guardian = await db.execute(sql`
      SELECT g.id, g.workspace_id, g.student_id, s.full_name
      FROM coaching_guardians g
      JOIN coaching_students s ON s.id = g.student_id
      WHERE right(regexp_replace(coalesce(g.phone, ''), '\\D', '', 'g'), 10) = ${tail}
      ORDER BY g.id ASC
      LIMIT 1
    `);
    const g = guardian.rows[0] as
      | { id: number; workspace_id: number; student_id: number; full_name: string }
      | undefined;

    let outcome = "logged";

    if (g) {
      if (intent === "stop") {
        await db.execute(sql`
          UPDATE coaching_guardians SET whatsapp_opt_in = false, updated_at = now() WHERE id = ${g.id}::int
        `);
        outcome = "opted_out";
      } else if (intent === "paid") {
        // A guardian saying "paid" opens a cash claim a teacher still has to verify; it never marks an invoice paid.
        const open = await db.execute(sql`
          SELECT i.id, i.amount, i.period
          FROM coaching_invoices i
          WHERE i.workspace_id = ${g.workspace_id}::int AND i.student_id = ${g.student_id}::int
            AND i.status <> 'paid' AND i.status <> 'void'
          ORDER BY i.due_at ASC LIMIT 1
        `);
        const inv = open.rows[0] as { id: number; amount: number; period: string } | undefined;
        if (inv) {
          const existing = await db.execute(sql`
            SELECT id FROM coaching_payments
            WHERE invoice_id = ${inv.id}::int AND status = 'claimed' LIMIT 1
          `);
          if (existing.rows.length === 0) {
            await db.execute(sql`
              INSERT INTO coaching_payments (workspace_id, invoice_id, method, amount, status, claim_source, note, claimed_at)
              VALUES (${g.workspace_id}::int, ${inv.id}::int, 'cash', ${inv.amount}::int, 'claimed', 'whatsapp',
                      ${`Guardian replied "paid" on WhatsApp`}, now())
            `);
            outcome = "claim_opened";
          } else {
            outcome = "claim_exists";
          }
        } else {
          outcome = "nothing_due";
        }
      } else if (intent === "balance") {
        const open = await db.execute(sql`
          SELECT i.id, i.amount, i.period, i.due_at
          FROM coaching_invoices i
          WHERE i.workspace_id = ${g.workspace_id}::int AND i.student_id = ${g.student_id}::int
            AND i.status <> 'paid' AND i.status <> 'void'
          ORDER BY i.due_at ASC LIMIT 1
        `);
        const inv = open.rows[0] as { id: number; amount: number; period: string; due_at: string } | undefined;
        if (inv) {
          await notifyStudent({
            workspaceId: g.workspace_id,
            studentId: g.student_id,
            template: "payment_due",
            invoiceId: inv.id,
            dedupeKey: `balance-${inv.id}-${new Date().toISOString().slice(0, 10)}`,
            ctx: {
              student: g.full_name,
              amount: inv.amount,
              period: inv.period,
              due: inv.due_at,
            },
          });
          outcome = "balance_sent";
        } else {
          outcome = "nothing_due";
        }
      }
    }

    await db.execute(sql`
      INSERT INTO coaching_whatsapp_inbound (workspace_id, from_phone, body, intent, outcome, provider_message_id, guardian_id)
      VALUES (${g?.workspace_id ?? null}, ${msg.from}, ${msg.text}, ${intent}, ${outcome}, ${msg.id || null}, ${g?.id ?? null})
      ON CONFLICT (provider_message_id) DO NOTHING
    `);

    handled.push({ id: msg.id, intent, outcome });
  }

  return res.status(200).json({ ok: true, handled });
});
