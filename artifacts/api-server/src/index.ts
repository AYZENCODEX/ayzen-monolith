import { initSentry } from "./lib/sentry";
import "./lib/express-async-errors"; // FIN F12: must run before any router is built
import "./lib/process-guards"; // FIN F12: log unhandled rejections instead of dying silently
initSentry();

import app from "./app";
import "./vault/infrastructure/crypto-key-stores"; // registers the encryption_keys stores behind the Vault crypto key-store ports (VLT-GAP-14-B)
import { logger } from "./lib/logger";
import { clerkTopologyProblems, isClerkFeatureEnabled } from "./lib/clerk-config";
import { logBus } from "./lib/log-bus";
import { initTelegramBot, stopTelegramBot } from "./lib/telegram";
import { startTelegramLauncher, stopTelegramLauncher } from "./lib/telegram-launcher";
import { gatewayDispatcher } from "./lib/telegram-gateway-runtime";
import { startUptimeBot } from "./services/uptime-bot";
import { startVaultHealthCron } from "./vault/application/health-cron";
import { startVaultTrashCron } from "./vault/infrastructure/trash/entry-trash-cron";
import { startEmergencyAccessCron } from "./lib/emergency-access-cron";
import { startDepositWatcher } from "./services/deposit-watcher";
import { startAirdropReminderCron } from "./lib/airdrop-reminder-cron";
import { startFinanceRecurringCron } from "./finance/jobs/recurring";
import { startFinanceReminderCron } from "./finance/jobs/reminder";
import { startFinanceNetWorthCron } from "./finance/jobs/networth";
import { startFinanceDigestCron } from "./finance/jobs/digest";
import { startFinanceReportScheduleCron } from "./finance/jobs/report-schedule";
import { startFinanceInvoiceReminderCron } from "./finance/jobs/invoice-reminder";
import { startFinanceLateFeeCron } from "./finance/jobs/late-fee";
import { startCoachingInvoiceCron } from "./lib/coaching-invoice-cron";
import { startCoachingMessageCron } from "./lib/coaching-message-cron";
import { startMailScheduleCron } from "./lib/mail-schedule-cron";
import { startMailDigestCron } from "./lib/mail-notification-digest";
import { startVaultBackupScheduleCron, startVaultBackupMissedWatchdog } from "./vault/application/backup/schedule-cron";
import { startVaultSnapshotTrashCron } from "./vault/infrastructure/trash/snapshot-trash-cron";
import { startDrTestCron } from "./lib/dr-test-cron";
import { startVaultBackupKeyRotationCron } from "./vault/infrastructure/backup/key-rotation-cron";
import { startSendQueueWorker } from "./lib/mail-send-queue";
// OIDC Roadmap — Season 3, Phase 6e-c (Failure Handling): the backchannel
// logout retry queue's own worker, same "one cron.schedule call per
// durable queue" registration convention every other worker below uses.
import { startBackchannelLogoutQueueWorker } from "./lib/oidc-logout-propagation";
// Mega Engine — J7-J13 lifecycle coordinator. It gates registration,
// recovery, polling, and shutdown behind the database readiness check.
import { startMegaEngine, stopMegaEngine } from "./lib/mega-engine";
import { db, intFromEnv } from "@workspace/db";
import { sql } from "drizzle-orm";
import { MIGRATIONS } from "./lib/schema-migrations";

const rawPort = process.env["AYZEN_API_PORT"] ?? process.env["PORT"] ?? "8080";
const port = Number(rawPort);
if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid port value: "${rawPort}"`);
}

async function waitForDbThenMigrate(): Promise<void> {
  logBus.system("DB probe started — waiting for connection...");
  let attempts = 0;
  while (true) {
    try {
      await db.execute(sql`SELECT 1`);
      break;
    } catch (err: any) {
      attempts++;
      if (attempts % 5 === 0) {
        logBus.warn(`DB still offline after ${attempts} probes: ${err?.message ?? err}`);
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  logBus.system("✅ Database connected — running startup migrations");
  for (const q of MIGRATIONS) {
    try {
      await db.execute(sql.raw(q));
      logBus.system(`Migration OK: ${q.replace("ALTER TABLE ", "").slice(0, 60)}`);
    } catch (err: any) {
      logger.warn({ err, q }, "Migration statement warning (column may already exist)");
      logBus.warn(`Migration skip (exists): ${q.slice(0, 60)}`);
    }
  }
  logBus.system("✅ All startup migrations complete");
  logger.info("Startup migrations complete");

  try {
    const { loadKeyManager, getActiveVersion } = await import("./vault/crypto/field-encryption");
    await loadKeyManager();
    logBus.system(`✅ Vault field-encryption key manager loaded (active version v${getActiveVersion()})`);
  } catch (err: any) {
    // Not fatal — encryptField()/decryptField() fall back to the legacy key
    // until this succeeds, so writes/reads keep working either way.
    logger.warn({ err }, "Vault key manager load failed — falling back to legacy field key for now");
    logBus.warn(`Vault key manager load failed: ${err?.message ?? err}`);
  }

  try {
    const { loadWalletKeyManager, getActiveWalletKeyVersion } = await import("./lib/wallet-crypto");
    await loadWalletKeyManager();
    logBus.system(`✅ Wallet phrase-encryption key manager loaded (active version v${getActiveWalletKeyVersion()})`);
  } catch (err: any) {
    // Not fatal — encryptPhrase()/decryptPhrase() fall back to the legacy
    // key until this succeeds, so writes/reads keep working either way.
    logger.warn({ err }, "Wallet key manager load failed — falling back to legacy phrase key for now");
    logBus.warn(`Wallet key manager load failed: ${err?.message ?? err}`);
  }

  try {
    const { loadBackupEnvelopeKeyManager, getActiveBackupEnvelopeVersion } = await import("./vault/crypto/backup-envelope");
    await loadBackupEnvelopeKeyManager();
    logBus.system(`✅ Vault backup envelope key manager loaded (active version v${getActiveBackupEnvelopeVersion()})`);
  } catch (err: any) {
    // Not fatal on its own, but automatic (scheduled) vault backups will fail
    // until this succeeds — manual, password-protected exports are unaffected.
    logger.warn({ err }, "Vault backup envelope key manager load failed — automatic backups will fail until this loads");
    logBus.warn(`Vault backup envelope key manager load failed: ${err?.message ?? err}`);
  }
}

// ── Mail retention: auto-delete synced mail_messages older than 30 days ────
async function purgeOldMail(): Promise<void> {
  try {
    const result: any = await db.execute(sql`DELETE FROM mail_messages WHERE created_at < NOW() - INTERVAL '30 days'`);
    const removed = result?.rowCount ?? result?.rows?.length ?? 0;
    if (removed) logBus.system(`Mail retention purge: removed ${removed} message(s) older than 30d`);
  } catch (err: any) {
    logger.warn({ err }, "Mail retention purge failed");
  }
}
setTimeout(purgeOldMail, 20000);
setInterval(purgeOldMail, 6 * 60 * 60 * 1000); // re-check every 6h

// ── Mail Hub: scheduled auto-sync — periodically pull new mail for every
// IMAP-configured account so the Mail Hub stays fresh without a manual
// "Sync" click. Runs a few minutes after boot, then every 20 minutes.
async function runScheduledMailSync(): Promise<void> {
  try {
    const { syncAllMailAccounts } = await import("./lib/mail-sync");
    const { synced, failed } = await syncAllMailAccounts();
    if (synced || failed) logBus.system(`Mail auto-sync: ${synced} account(s) synced, ${failed} failed`);
  } catch (err: any) {
    logger.warn({ err }, "Scheduled mail auto-sync failed");
  }
}
setTimeout(runScheduledMailSync, 60000);
setInterval(runScheduledMailSync, 20 * 60 * 1000); // every 20 minutes

if (process.env.AYZEN_RUN_WORKERS !== "false") {
  setTimeout(() => {
    waitForDbThenMigrate()
      .then(() => startMegaEngine())
      .catch((err) => {
        logger.error({ err }, "Mega Engine startup failed");
        logBus.error(`Mega Engine startup failed: ${err?.message ?? err}`);
      });
  }, 2000);
}

const server = app.listen(port, () => {
  logger.info({ port }, "Server listening");
  // W1-P5: per-module Clerk pools must never be shared; a duplicated issuer/webhook secret is a misconfiguration worth shouting about.
  if (isClerkFeatureEnabled()) for (const problem of clerkTopologyProblems()) logger.error({ problem }, "clerk.topology.invalid");
  logBus.system(`🚀 AYZEN API Server started on port ${port}`);
  initTelegramBot();
  // Module bots (every registered bot except AYZENX that has a token): getMe +
  // setWebhook, or per-bot polling fallback. One bot failing never blocks the rest.
  startTelegramLauncher({ handleUpdate: async (botKey, update) => { await gatewayDispatcher.dispatch({ botKey, payload: update }); } })
    .catch((err) => logger.error({ err }, "Telegram launcher failed"));
  startUptimeBot(port);
  startVaultHealthCron();
  startVaultTrashCron();
  startEmergencyAccessCron();
  startDepositWatcher();
  startAirdropReminderCron();
  startFinanceRecurringCron();
  startFinanceReminderCron();
  startFinanceNetWorthCron();
  startFinanceDigestCron();
  startFinanceReportScheduleCron();
  startFinanceInvoiceReminderCron();
  startFinanceLateFeeCron();
  startCoachingInvoiceCron();
  startCoachingMessageCron();
  startMailScheduleCron();
  startMailDigestCron();
  startVaultBackupScheduleCron();
  startVaultBackupMissedWatchdog();
  startVaultSnapshotTrashCron();
  startDrTestCron();
  startVaultBackupKeyRotationCron();
  startSendQueueWorker();
  startBackchannelLogoutQueueWorker();
  // Graceful shutdown — stop Telegram polling before exit so the next start has no 409
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    stopMegaEngine()
      .catch((shutdownErr) => logger.warn({ err: shutdownErr }, "Mega Engine shutdown failed"))
      .finally(() => { stopTelegramLauncher(); return stopTelegramBot(); })
      .finally(() => server.close(() => process.exit(0)));
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
});

// Load-safety: Node's default keep-alive window (5s) is shorter than the idle
// timeout of most proxies/load balancers, so the proxy can send a request on a
// socket Node is already closing -> intermittent 502/ECONNRESET for the client
// under load. Keep the server's window above the proxy's, with headersTimeout
// just above it (Node requires headersTimeout > keepAliveTimeout).
server.keepAliveTimeout = intFromEnv("HTTP_KEEPALIVE_TIMEOUT_MS", 65_000, 5_000, 120_000);
server.headersTimeout = Math.max(
  intFromEnv("HTTP_HEADERS_TIMEOUT_MS", 66_000, 5_000, 180_000),
  server.keepAliveTimeout + 1_000,
);
