import cron from "node-cron";
import { logger } from "./logger";
import { logBus } from "./log-bus";
import { runInvoiceSweep } from "./coaching-invoices";

let scheduled = false;

async function sweep(reason: string): Promise<void> {
  try {
    const { period, created } = await runInvoiceSweep();
    if (created > 0) logBus.system(`Coaching invoices (${reason}): created ${created} for ${period}`);
    logger.info({ period, created, reason }, "Coaching invoice sweep done");
  } catch (err: any) {
    logger.error({ err }, "Coaching invoice sweep failed");
    logBus.error(`Coaching invoice sweep failed: ${err?.message ?? err}`);
  }
}

/**
 * Daily invoice generation (00:30 Bangladesh time) plus one catch-up run a minute after boot, so a server that was
 * down at 00:30 still bills the month. Both are idempotent: running twice creates nothing new.
 */
export function startCoachingInvoiceCron(): void {
  if (scheduled) return;
  scheduled = true;

  const expr = process.env.COACHING_INVOICE_CRON ?? "30 0 * * *";
  if (!cron.validate(expr)) {
    logger.warn({ expr }, "COACHING_INVOICE_CRON is not a valid cron expression — coaching invoice auto-generation disabled");
    logBus.warn(`Coaching invoice cron disabled: invalid schedule "${expr}"`);
    return;
  }

  cron.schedule(expr, () => { void sweep("scheduled"); }, { timezone: "Asia/Dhaka" });
  setTimeout(() => { void sweep("startup"); }, 60_000).unref();

  logBus.system(`✅ Coaching invoice cron scheduled ("${expr}", Asia/Dhaka)`);
  logger.info({ expr }, "Coaching invoice cron scheduled");
}
