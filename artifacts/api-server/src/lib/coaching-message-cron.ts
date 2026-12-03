import cron from "node-cron";
import { logger } from "./logger";
import { logBus } from "./log-bus";
import { runMessageSweep } from "./coaching-messaging";

let scheduled = false;

async function sweep(reason: string): Promise<void> {
  try {
    const out = await runMessageSweep();
    if (out && (out.sent || out.failed || out.invoicesQueued || out.alertsQueued)) {
      logger.info({ ...out, reason }, "Coaching message sweep done");
    }
    if (out && out.failed > 0) logBus.warn(`Coaching WhatsApp: ${out.failed} message(s) failed to send`);
  } catch (err: any) {
    logger.error({ err }, "Coaching message sweep failed");
    logBus.error(`Coaching message sweep failed: ${err?.message ?? err}`);
  }
}

/**
 * Phase 5 — the outbox drain. Every minute: queue anything the business actions missed, then send what is due.
 * Both halves are idempotent (dedupe_key on enqueue, status guards + row locks on send), so overlapping runs are safe.
 */
export function startCoachingMessageCron(): void {
  if (scheduled) return;
  scheduled = true;

  if (process.env.COACHING_MESSAGING_ENABLED === "false") {
    logger.info("Coaching messaging cron disabled by COACHING_MESSAGING_ENABLED=false");
    return;
  }

  const expr = process.env.COACHING_MESSAGE_CRON ?? "* * * * *";
  if (!cron.validate(expr)) {
    logger.warn({ expr }, "COACHING_MESSAGE_CRON is invalid — coaching WhatsApp outbox disabled");
    logBus.warn(`Coaching message cron disabled: invalid schedule "${expr}"`);
    return;
  }

  cron.schedule(expr, () => { void sweep("scheduled"); }, { timezone: "Asia/Dhaka" });
  setTimeout(() => { void sweep("startup"); }, 90_000).unref();

  logBus.system(`✅ Coaching WhatsApp outbox scheduled ("${expr}")`);
  logger.info({ expr }, "Coaching message cron scheduled");
}
