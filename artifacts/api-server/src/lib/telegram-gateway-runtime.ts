/** Wires the gateway dispatcher to the real DB, adapters and Telegram API. */
import { logger } from "./logger";
import { claimTelegramUpdate, listFailedTelegramUpdates, markTelegramUpdate } from "./telegram-gateway";
import { getTelegramBotDescriptor } from "./telegram-bot-registry";
import { sendMessage, telegramCall } from "./telegram-api";
import { createGatewayDispatcher } from "./telegram-gateway-dispatch";
import { TELEGRAM_ADAPTERS } from "./telegram-adapters";
import { telegramLinks } from "./telegram-link-service";

export { telegramLinks };

export interface ReplyExtra { reply_markup?: unknown; parse_mode?: string; edit_message_id?: number }

export async function sendBotMessage(botKey: string, chatId: string, text: string, extra?: ReplyExtra): Promise<boolean> {
  const descriptor = getTelegramBotDescriptor(botKey);
  const token = descriptor ? process.env[descriptor.tokenEnvVar] : undefined;
  if (!token) return false;
  const opts: Record<string, unknown> = {};
  if (extra?.reply_markup) opts.reply_markup = extra.reply_markup;
  if (extra?.parse_mode) opts.parse_mode = extra.parse_mode;
  try {
    if (extra?.edit_message_id) {
      try {
        await telegramCall(token, "editMessageText", { chat_id: chatId, message_id: extra.edit_message_id, text: text.slice(0, 4000), disable_web_page_preview: true, ...opts });
        return true;
      } catch (err) {
        // Same content (e.g. a 2FA code that did not change yet) is fine; anything else falls back to a fresh message.
        if (err instanceof Error && /not modified/i.test(err.message)) return true;
      }
    }
    await sendMessage(token, chatId, text, undefined, opts);
    return true;
  } catch (err) {
    // The error never contains the token (see telegram-api.ts).
    logger.warn({ botKey, err: err instanceof Error ? err.message : String(err) }, "Telegram reply failed");
    return false;
  }
}

/** Stops the loading spinner on a pressed inline button. Best effort. */
export async function ackCallback(botKey: string, callbackQueryId: string): Promise<void> {
  const descriptor = getTelegramBotDescriptor(botKey);
  const token = descriptor ? process.env[descriptor.tokenEnvVar] : undefined;
  if (!token) return;
  try { await telegramCall(token, "answerCallbackQuery", { callback_query_id: callbackQueryId }); } catch { /* spinner times out by itself */ }
}

export const gatewayDispatcher = createGatewayDispatcher({
  claim: claimTelegramUpdate,
  mark: markTelegramUpdate,
  links: telegramLinks,
  adapters: TELEGRAM_ADAPTERS,
  sendReply: sendBotMessage,
  ack: ackCallback,
  getFailures: async () => listFailedTelegramUpdates(),
  adminOwnerId: () => process.env.TELEGRAM_ADMIN_OWNER_ID,
});
