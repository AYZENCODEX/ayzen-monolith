/**
 * Phase 5 — guardian messaging engine.
 *
 * Flow: something happens (invoice generated, guardian emailed, attendance marked absent, a test marked, a cash claim
 * rejected) -> a row lands in `coaching_messages` with a `dedupe_key` -> the sweep sends it through the WhatsApp adapter
 * and writes the outcome back. Because every enqueue is deduped and every send is retried with backoff, the sweep can run
 * as often as we like, from as many instances as we like, without double-messaging a guardian.
 *
 * Nothing in here throws at the caller for a provider problem: a messaging failure is recorded, never propagated into a
 * teacher's invoice or attendance request.
 */

import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  MESSAGE_LIMITS, MESSAGE_TEMPLATES, isLapsed, monthlyMessageCapForPlan, renderMessage, retryDelaySeconds,
  type MessageTemplate, type OkasAlertKind,
} from "@ayzen/coaching-core";
import { sendWhatsapp, whatsappConfigured } from "./coaching-wa";
import { loadWorkspacePlans, pickPlan } from "./coaching-plans";

/** Which plan alert a template belongs to. `null` = always sent (onboarding), no plan gate. */
const TEMPLATE_ALERT: Record<string, OkasAlertKind | null> = {
  [MESSAGE_TEMPLATES.invoiceCreated]: "payment",
  [MESSAGE_TEMPLATES.paymentDue]: "payment",
  [MESSAGE_TEMPLATES.paymentReceived]: "payment",
  [MESSAGE_TEMPLATES.paymentNotReceived]: "payment",
  [MESSAGE_TEMPLATES.absent]: "absence",
  [MESSAGE_TEMPLATES.late]: "absence",
  [MESSAGE_TEMPLATES.testResult]: "test",
  [MESSAGE_TEMPLATES.welcome]: null,
};

export type EnqueueInput = {
  workspaceId: number;
  studentId: number | null;
  template: MessageTemplate;
  ctx?: Record<string, unknown>;
  dedupeKey: string;
  invoiceId?: number | null;
  alertId?: number | null;
  channel?: "whatsapp" | "sms" | "log";
  /** Pre-rendered body (broadcasts). Still goes through the guardian opt-in, plan cap and lapse gates. */
  bodyOverride?: string;
};

/**
 * `status` is the row's own status: `queued` means the sweep will send it, `held` means the plan cap or a lapsed
 * subscription paused it (the row stays for the retry), `skipped` means it will never be sent. Callers that act on the
 * message existing (the alert queue) must look at `status`, not at `id`.
 */
export type EnqueueResult = { id: number | null; status?: "queued" | "held" | "skipped"; skipped?: string };

type GuardianRow = { id: number; phone: string | null; optIn: boolean };

/** The guardian we message: the student's first guardian that has a phone and has not opted out. */
async function primaryGuardian(studentId: number, workspaceId: number): Promise<GuardianRow | null> {
  const res = await db.execute(sql`
    SELECT id, phone, whatsapp_opt_in
    FROM coaching_guardians
    WHERE student_id = ${studentId}::int AND workspace_id = ${workspaceId}::int
    ORDER BY whatsapp_opt_in DESC, (phone IS NULL OR phone = '') ASC, id ASC
    LIMIT 1
  `);
  const row = res.rows[0] as { id: number; phone: string | null; whatsapp_opt_in: boolean } | undefined;
  if (!row) return null;
  return { id: row.id, phone: row.phone, optIn: row.whatsapp_opt_in !== false };
}

/** This month's usage and lapse state, independent of which plan the workspace is on. */
export async function messageUsage(workspaceId: number): Promise<{ lapsed: boolean; used: number; students: number; planKey: string | null }> {
  const res = await db.execute(sql`
    SELECT
      (SELECT count(DISTINCT e.student_id)
         FROM coaching_enrollments e
         JOIN coaching_batches b ON b.id = e.batch_id
        WHERE e.workspace_id = ${workspaceId}::int AND e.status = 'active' AND b.archived_at IS NULL)::int AS students,
      (SELECT to_char(period_end, 'YYYY-MM-DD')
         FROM coaching_subscriptions
        WHERE workspace_id = ${workspaceId}::int AND status = 'active'
        ORDER BY id DESC LIMIT 1) AS period_end,
      COALESCE(
        (SELECT plan_key FROM coaching_subscriptions
          WHERE workspace_id = ${workspaceId}::int AND status = 'active' ORDER BY id DESC LIMIT 1),
        (SELECT plan_key FROM coaching_workspaces WHERE id = ${workspaceId}::int)) AS plan_key,
      (SELECT count(*)
         FROM coaching_messages
        WHERE workspace_id = ${workspaceId}::int
          AND created_at >= date_trunc('month', (now() AT TIME ZONE 'Asia/Dhaka'))
          AND status IN ('queued', 'sending', 'sent'))::int AS used
  `);
  const row = (res.rows ?? [{}])[0] as { students?: number; period_end?: string | null; used?: number; plan_key?: string | null };
  return {
    lapsed: isLapsed(row.period_end ?? null),
    used: Number(row.used ?? 0),
    students: Number(row.students ?? 0),
    planKey: row.plan_key ?? null,
  };
}

/**
 * Phase 8 gate: the plan's alert allowance for this month. `cap` is null on unlimited plans
 * (Go+/XP+/Hexa+, every Premium, Corpo). A lapsed subscription pauses outgoing alerts; it never deletes
 * a message or a student.
 */
export async function messageAllowance(workspaceId: number): Promise<{ lapsed: boolean; cap: number | null; used: number; alerts: OkasAlertKind[] | null }> {
  const usage = await messageUsage(workspaceId);
  const plan = pickPlan(await loadWorkspacePlans(workspaceId), usage.planKey);
  return {
    lapsed: usage.lapsed,
    cap: monthlyMessageCapForPlan(plan, usage.students),
    used: usage.used,
    alerts: plan ? [...plan.alerts] : null,
  };
}

/**
 * Queue one message. Skips (and records why) when the student has no guardian, the guardian has no usable number, or the
 * guardian opted out — a "skipped" row is audit evidence, not a silent drop.
 */
export async function enqueueMessage(input: EnqueueInput): Promise<EnqueueResult> {
  const { workspaceId, studentId, template, dedupeKey } = input;
  if (!studentId) return { id: null, skipped: "no_student" };

  const guardian = await primaryGuardian(studentId, workspaceId);
  const body = input.bodyOverride?.trim().slice(0, MESSAGE_LIMITS.bodyMax) || renderMessage(template, input.ctx ?? {});
  if (!body) return { id: null, skipped: "unknown_template" };

  let status = "queued";
  let reason: string | null = null;
  let phone: string | null = null;

  if (!guardian) {
    status = "skipped";
    reason = "no_guardian";
  } else if (!guardian.optIn) {
    status = "skipped";
    reason = "opted_out";
    phone = guardian.phone;
  } else if (!guardian.phone) {
    status = "skipped";
    reason = "no_phone";
  } else {
    phone = guardian.phone;
    const allowance = await messageAllowance(workspaceId);
    const kind = TEMPLATE_ALERT[template] ?? null;
    if (kind && allowance.alerts && !allowance.alerts.includes(kind)) {
      // The plan does not include this alert (e.g. absence alerts on Okas Go). Recorded, never silently dropped.
      status = "skipped";
      reason = `plan_excludes_${kind}_alert`;
    } else if (allowance.lapsed) {
      status = "held";
      reason = "subscription_lapsed";
    } else if (allowance.cap !== null && allowance.used >= allowance.cap) {
      status = "held";
      reason = "monthly_message_cap";
    }
  }

  try {
    const res = await db.execute(sql`
      INSERT INTO coaching_messages
        (workspace_id, student_id, guardian_id, invoice_id, alert_id, channel, template, to_phone, body, payload,
         status, next_attempt_at, last_error, dedupe_key)
      VALUES
        (${workspaceId}::int, ${studentId}::int, ${guardian?.id ?? null}::int, ${input.invoiceId ?? null}::int,
         ${input.alertId ?? null}::int, ${input.channel ?? "whatsapp"}, ${template}, ${phone}, ${body},
         ${JSON.stringify(input.ctx ?? {})}::jsonb, ${status}, NOW(), ${reason}, ${dedupeKey})
      ON CONFLICT (workspace_id, dedupe_key) DO NOTHING
      RETURNING id
    `);
    const id = (res.rows[0] as { id: number } | undefined)?.id ?? null;
    if (!id) return { id: null, skipped: "duplicate" };
    // A held (or skipped) row is not a send: report its status and its reason so the alert queue cannot call it delivered.
    return { id, status: status as "queued" | "held" | "skipped", skipped: status === "queued" ? undefined : reason ?? status };
  } catch (err) {
    // A messaging problem must never fail the business action that triggered it.
    console.error("[coaching-messaging] enqueue failed", err instanceof Error ? err.message : err);
    return { id: null, skipped: "enqueue_failed" };
  }
}

/** Convenience wrapper for the routes: the student id is all they have. */
export async function notifyStudent(opts: {
  workspaceId: number;
  studentId: number;
  template: MessageTemplate;
  ctx?: Record<string, unknown>;
  dedupeKey: string;
  invoiceId?: number | null;
}): Promise<EnqueueResult> {
  return enqueueMessage({
    workspaceId: opts.workspaceId,
    studentId: opts.studentId,
    template: opts.template,
    ctx: opts.ctx,
    dedupeKey: opts.dedupeKey,
    invoiceId: opts.invoiceId ?? null,
  });
}

/** Invoices created in the last two days with no message yet -> `invoice_created`. */
export async function queueInvoiceMessages(workspaceId?: number, limit = MESSAGE_LIMITS.batchSize): Promise<number> {
  const res = await db.execute(sql`
    SELECT i.id, i.workspace_id, i.student_id, i.period, i.amount, i.due_at,
           s.full_name, b.name AS batch_title
    FROM coaching_invoices i
    JOIN coaching_students s ON s.id = i.student_id
    LEFT JOIN coaching_batches b ON b.id = i.batch_id
    WHERE i.status NOT IN ('void', 'paid', 'claimed')
      ${workspaceId === undefined ? sql`` : sql`AND i.workspace_id = ${workspaceId}::int`}
      AND i.created_at > NOW() - INTERVAL '2 days'
      AND NOT EXISTS (
        SELECT 1 FROM coaching_messages m
        WHERE m.workspace_id = i.workspace_id AND m.dedupe_key = 'invoice:' || i.id::text || ':created'
      )
    ORDER BY i.id DESC
    LIMIT ${limit}::int
  `);
  let queued = 0;
  for (const row of res.rows as {
    id: number; workspace_id: number; student_id: number; period: string; amount: number; due_at: string;
    full_name: string; batch_title: string;
  }[]) {
    const out = await enqueueMessage({
      workspaceId: row.workspace_id,
      studentId: row.student_id,
      template: MESSAGE_TEMPLATES.invoiceCreated,
      invoiceId: row.id,
      dedupeKey: `invoice:${row.id}:created`,
      ctx: {
        student: row.full_name,
        batch: row.batch_title,
        period: row.period,
        amount: row.amount,
        due: String(row.due_at).slice(0, 10),
      },
    });
    if (out.id) queued += 1;
  }
  return queued;
}

/**
 * Pending absence/late alerts -> guardian messages.
 *
 * An alert is only marked `sent` once its message is actually `queued` (or already sent): a message that was held by the
 * monthly cap or a lapsed subscription never reached the guardian, so the alert has to stay `pending` — both so a later
 * sweep can send it and so the alert is not hidden behind a dedupe key that belongs to a message nobody received.
 *
 * An alert whose message can never be sent (opted out, no guardian, the plan does not include this alert) is `cancelled`
 * instead of pending forever: the reason stays on the message row and the alert stops starving the batch.
 */
export async function queueAlertMessages(workspaceId?: number, limit = MESSAGE_LIMITS.batchSize): Promise<number> {
  const res = await db.execute(sql`
    SELECT a.id, a.workspace_id, a.kind, at.minutes_late, at.student_id, sess.session_date, s.full_name
    FROM coaching_alert_queue a
    JOIN coaching_attendance at ON at.id = a.attendance_id
    JOIN coaching_class_sessions sess ON sess.id = at.session_id
    JOIN coaching_students s ON s.id = at.student_id
    WHERE a.status = 'pending'
      ${workspaceId === undefined ? sql`` : sql`AND a.workspace_id = ${workspaceId}::int`}
    ORDER BY a.id ASC
    LIMIT ${limit}::int
  `);
  let queued = 0;
  const allowances = new Map<number, { lapsed: boolean; cap: number | null; used: number }>();

  for (const row of res.rows as {
    id: number; workspace_id: number; kind: "absent" | "late"; minutes_late: number | null;
    student_id: number; session_date: string; full_name: string;
  }[]) {
    const template = row.kind === "absent" ? MESSAGE_TEMPLATES.absent : MESSAGE_TEMPLATES.late;
    const dedupeKey = `alert:${row.id}`;
    const out = await enqueueMessage({
      workspaceId: row.workspace_id,
      studentId: row.student_id,
      template,
      alertId: row.id,
      dedupeKey,
      ctx: {
        student: row.full_name,
        date: String(row.session_date).slice(0, 10),
        minutes: row.minutes_late ?? 0,
      },
    });

    if (out.status === "queued") {
      await markAlertSent(row.id);
      queued += 1;
      continue;
    }

    if (out.skipped === "duplicate") {
      // A row for this alert already exists. Reconcile the alert with what the row actually says, and if it is only
      // held, send it now when the workspace can send again.
      const state = await reconcileAlertMessage(row.workspace_id, dedupeKey, allowances);
      if (state === "sent") {
        await markAlertSent(row.id);
        queued += 1;
      } else if (state === "cancelled") {
        await cancelAlert(row.id);
      }
      continue;
    }

    if (out.status === "held") continue; // cap / lapsed: leave the alert pending for the next sweep

    // skipped (no guardian, opted out, plan excludes the alert, enqueue failure is transient and excluded here)
    if (out.skipped && out.skipped !== "enqueue_failed") await cancelAlert(row.id);
  }
  return queued;
}

async function markAlertSent(alertId: number): Promise<void> {
  await db.execute(sql`
    UPDATE coaching_alert_queue SET status = 'sent', updated_at = NOW() WHERE id = ${alertId}::int AND status <> 'sent'
  `);
}

async function cancelAlert(alertId: number): Promise<void> {
  await db.execute(sql`
    UPDATE coaching_alert_queue SET status = 'cancelled', updated_at = NOW() WHERE id = ${alertId}::int AND status = 'pending'
  `);
}

/**
 * What the message row behind `dedupeKey` means for its alert: `sent` (queued/sending/sent, or failed with a manual
 * retry in the log), `cancelled` (skipped forever) or `pending` (held). A held message is flipped back to `queued` when
 * the workspace is no longer lapsed and is under its cap, which is how a held alert is delivered instead of lost.
 */
async function reconcileAlertMessage(
  workspaceId: number,
  dedupeKey: string,
  allowances: Map<number, { lapsed: boolean; cap: number | null; used: number }>,
): Promise<"sent" | "pending" | "cancelled" | "missing"> {
  const res = await db.execute(sql`
    SELECT id, status FROM coaching_messages
    WHERE workspace_id = ${workspaceId}::int AND dedupe_key = ${dedupeKey}
    LIMIT 1
  `);
  const msg = res.rows[0] as { id: number; status: string } | undefined;
  if (!msg) return "missing";
  if (msg.status === "held") {
    return (await releaseHeldMessage(workspaceId, dedupeKey, allowances)) ? "sent" : "pending";
  }
  if (msg.status === "skipped") return "cancelled";
  return "sent";
}

/** Turn a held message back into a queued one when the plan allows it again. Returns whether it was released. */
async function releaseHeldMessage(
  workspaceId: number,
  dedupeKey: string,
  allowances: Map<number, { lapsed: boolean; cap: number | null; used: number }>,
): Promise<boolean> {
  let allowance = allowances.get(workspaceId);
  if (!allowance) {
    const live = await messageAllowance(workspaceId);
    allowance = { lapsed: live.lapsed, cap: live.cap, used: live.used };
    allowances.set(workspaceId, allowance);
  }
  if (allowance.lapsed) return false;
  if (allowance.cap !== null && allowance.used >= allowance.cap) return false;

  const res = await db.execute(sql`
    UPDATE coaching_messages
    SET status = 'queued', last_error = NULL, next_attempt_at = NOW(), updated_at = NOW()
    WHERE workspace_id = ${workspaceId}::int AND dedupe_key = ${dedupeKey} AND status = 'held'
    RETURNING id
  `);
  if (res.rows.length === 0) return false;
  allowance.used += 1; // the released row now counts against this month's cap
  return true;
}

/**
 * Send the queued messages that are due. `FOR UPDATE SKIP LOCKED` keeps two instances from claiming the same row; rows
 * move to `sending` before the network call so a crash mid-send retries after the backoff instead of stalling.
 */
export async function drainMessages(workspaceId?: number, limit = MESSAGE_LIMITS.batchSize): Promise<{ sent: number; failed: number; skipped: number }> {
  const claimed = await db.execute(sql`
    WITH picked AS (
      SELECT id FROM coaching_messages
      WHERE status = 'queued' AND next_attempt_at <= NOW()
        ${workspaceId === undefined ? sql`` : sql`AND workspace_id = ${workspaceId}::int`}
      ORDER BY next_attempt_at ASC, id ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${limit}::int
    )
    UPDATE coaching_messages m
    SET status = 'sending', updated_at = NOW()
    FROM picked
    WHERE m.id = picked.id
    RETURNING m.id, m.to_phone, m.body, m.attempts
  `);

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const row of claimed.rows as { id: number; to_phone: string | null; body: string | null; attempts: number }[]) {
    if (!whatsappConfigured()) {
      await db.execute(sql`
        UPDATE coaching_messages
        SET status = 'skipped', last_error = 'whatsapp_not_configured', updated_at = NOW()
        WHERE id = ${row.id}::int
      `);
      skipped += 1;
      continue;
    }
    if (!row.to_phone || !row.body) {
      await db.execute(sql`
        UPDATE coaching_messages SET status = 'skipped', last_error = 'missing_phone_or_body', updated_at = NOW()
        WHERE id = ${row.id}::int
      `);
      skipped += 1;
      continue;
    }

    const result = await sendWhatsapp(row.to_phone, row.body);
    if (result.ok) {
      await db.execute(sql`
        UPDATE coaching_messages
        SET status = 'sent', provider_message_id = ${result.providerId}, sent_at = NOW(), last_error = NULL,
            updated_at = NOW()
        WHERE id = ${row.id}::int
      `);
      sent += 1;
      continue;
    }

    const attempts = row.attempts + 1;
    const giveUp = !result.retryable || attempts >= MESSAGE_LIMITS.maxAttempts;
    const delay = retryDelaySeconds(attempts);
    await db.execute(sql`
      UPDATE coaching_messages
      SET status = ${giveUp ? "failed" : "queued"},
          attempts = ${attempts}::int,
          last_error = ${result.error.slice(0, 400)},
          next_attempt_at = NOW() + (${delay}::int * INTERVAL '1 second'),
          updated_at = NOW()
      WHERE id = ${row.id}::int
    `);
    failed += 1;
  }

  return { sent, failed, skipped };
}

/** One sweep: invoice messages, alert messages, then send. Safe to call from a cron and from the manual "Run now". */
export async function runMessageSweep(workspaceId?: number): Promise<{
  invoicesQueued: number; alertsQueued: number; sent: number; failed: number; skipped: number;
}> {
  const invoicesQueued = await queueInvoiceMessages(workspaceId);
  const alertsQueued = await queueAlertMessages(workspaceId);
  const { sent, failed, skipped } = await drainMessages(workspaceId);
  return { invoicesQueued, alertsQueued, sent, failed, skipped };
}

/** Status counts for the console/notification tab. */
export async function messageSummary(workspaceId: number): Promise<Record<string, number>> {
  const res = await db.execute(sql`
    SELECT status, COUNT(*)::int AS n FROM coaching_messages
    WHERE workspace_id = ${workspaceId}::int
    GROUP BY status
  `);
  const out: Record<string, number> = { queued: 0, sending: 0, sent: 0, failed: 0, skipped: 0 };
  for (const row of res.rows as { status: string; n: number }[]) out[row.status] = row.n;
  return out;
}
