import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { summarizeMessages } from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { handleInboundMessage } from "../lib/coaching-inbound";
import { messageSummary, runMessageSweep } from "../lib/coaching-messaging";
import { verifyWhatsappSignature, whatsappConfigured } from "../lib/coaching-wa";
import {
  INBOUND_FAILED_OUTCOME,
  INBOUND_PENDING_OUTCOME,
  claimedByInsert,
  deriveInboundMessageKey,
} from "../lib/inbound-webhook-idempotency";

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
router.get("/messages", requireAuth, async (req, res) => {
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
router.post("/messages/:id/retry", requireAuth, async (req, res) => {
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
router.post("/messages/run", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "messaging.send", { write: true });
  if (!m) return;
  if (!whatsappConfigured()) {
    return res.status(503).json({ error: "WhatsApp is not configured yet.", code: "WHATSAPP_NOT_CONFIGURED" });
  }
  // A manual sweep is the caller's sweep: queueing and draining every other tenant's pending
  // messages let any single workspace push (and spend) another workspace's WhatsApp traffic.
  const result = await runMessageSweep(m.workspaceId);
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
  const duplicates: string[] = [];

  for (const msg of messages) {
    // Idempotency BEFORE side effects. A valid signature proves the payload is
    // genuine, not that it is new: Meta retries until it sees a 2xx, and a
    // captured body+signature can be replayed. handleInboundMessage() can open a
    // "paid" claim on an invoice and send messages, so the claim row is inserted
    // first and only the delivery that actually inserts it is processed.
    const providerMessageId = deriveInboundMessageKey(msg);
    const claim = await db.execute(sql`
      INSERT INTO coaching_whatsapp_inbound (workspace_id, from_phone, body, intent, outcome, provider_message_id, guardian_id)
      VALUES (NULL, ${msg.from}, ${msg.text}, NULL, ${INBOUND_PENDING_OUTCOME}, ${providerMessageId}, NULL)
      ON CONFLICT (provider_message_id) DO NOTHING
      RETURNING id
    `);
    if (!claimedByInsert(claim.rows.length)) {
      duplicates.push(providerMessageId);
      continue;
    }
    const claimId = Number((claim.rows[0] as { id: number }).id);

    let result: Awaited<ReturnType<typeof handleInboundMessage>>;
    try {
      // The phone number decides the workspace, and ambiguity is a refusal: a "paid" or a STOP that lands in another
      // teacher's workspace hits the wrong student. See lib/coaching-inbound.ts.
      result = await handleInboundMessage({ from: msg.from, text: msg.text });
    } catch (error) {
      // Keep the claim row (so the delivery is not re-run) and surface it: a
      // duplicate invoice claim is worse than one message an operator has to
      // requeue by hand. See docs/security/OKAS_SECURITY_REVIEW.md.
      await db.execute(sql`
        UPDATE coaching_whatsapp_inbound SET outcome = ${INBOUND_FAILED_OUTCOME}
         WHERE id = ${claimId}::int AND outcome = ${INBOUND_PENDING_OUTCOME}
      `);
      console.error(
        "[coaching-whatsapp] inbound handler failed",
        providerMessageId,
        error instanceof Error ? error.message : typeof error,
      );
      return res.status(500).json({ error: "inbound_failed" });
    }

    await db.execute(sql`
      UPDATE coaching_whatsapp_inbound
         SET workspace_id = ${result.workspaceId}::int,
             intent = ${result.intent},
             outcome = ${result.outcome},
             guardian_id = ${result.guardianId}::int
       WHERE id = ${claimId}::int
    `);

    handled.push({ id: msg.id, intent: result.intent, outcome: result.outcome });
  }

  // duplicates is reported so an operator can see retries instead of guessing.
  return res.status(200).json({ ok: true, handled, duplicates });
});
