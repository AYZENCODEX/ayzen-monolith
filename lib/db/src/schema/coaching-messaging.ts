import { pgTable, serial, text, integer, timestamp, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";

/**
 * Phase 5 — guardian messaging log / outbox.
 *
 * One row per message we owe a guardian. The worker picks `queued` rows whose `next_attempt_at` has passed, sends them
 * through the WhatsApp adapter and writes the outcome back. `dedupe_key` (unique per workspace) is what makes a retried
 * sweep safe: the same absence or the same invoice can only ever produce one message.
 *
 * CHECKs and the indexes live in migration 139.
 */
export const coachingMessagesTable = pgTable("coaching_messages", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  studentId: integer("student_id"),
  guardianId: integer("guardian_id"),
  invoiceId: integer("invoice_id"),
  alertId: integer("alert_id"),
  channel: text("channel").notNull().default("whatsapp"),
  template: text("template").notNull(),
  toPhone: text("to_phone"),
  body: text("body"),
  payload: jsonb("payload").notNull().default({}),
  status: text("status").notNull().default("queued"),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at").notNull().defaultNow(),
  lastError: text("last_error"),
  providerMessageId: text("provider_message_id"),
  dedupeKey: text("dedupe_key"),
  sentAt: timestamp("sent_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("coaching_messages_dedupe_uq").on(t.workspaceId, t.dedupeKey),
  index("coaching_messages_drain_idx").on(t.status, t.nextAttemptAt),
]);

/** Inbound replies we have seen. Kept for audit, and so one provider message id is never processed twice. */
export const coachingInboundTable = pgTable("coaching_whatsapp_inbound", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id"),
  fromPhone: text("from_phone").notNull(),
  body: text("body").notNull(),
  intent: text("intent"),
  outcome: text("outcome"),
  providerMessageId: text("provider_message_id"),
  guardianId: integer("guardian_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("coaching_inbound_provider_uq").on(t.providerMessageId),
  index("coaching_inbound_phone_idx").on(t.fromPhone, t.createdAt),
]);
