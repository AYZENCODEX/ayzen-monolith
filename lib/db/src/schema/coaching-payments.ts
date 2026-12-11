import { pgTable, serial, text, integer, timestamp, date, index } from "drizzle-orm/pg-core";

/**
 * Phase 4A. CHECKs, the unique (batch_id, student_id, period) index over live invoices only (status <> 'void', so a
 * voided invoice never blocks the corrected one - see migration 151), the one-open-claim partial unique index and the
 * gateway_ref idempotency index live in migration 137; the API relies on them (ON CONFLICT DO NOTHING).
 */
export const coachingPaymentSettingsTable = pgTable("coaching_payment_settings", {
  workspaceId: integer("workspace_id").primaryKey(),
  invoiceDueDay: integer("invoice_due_day").notNull().default(10),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const coachingInvoicesTable = pgTable("coaching_invoices", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  batchId: integer("batch_id").notNull(),
  studentId: integer("student_id").notNull(),
  enrollmentId: integer("enrollment_id"),
  period: text("period").notNull(),
  amount: integer("amount").notNull(),
  dueAt: date("due_at", { mode: "string" }).notNull(),
  status: text("status").notNull().default("pending"),
  paidAt: timestamp("paid_at"),
  voidNote: text("void_note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("coaching_invoices_workspace_status_due_idx").on(t.workspaceId, t.status, t.dueAt),
  index("coaching_invoices_workspace_period_idx").on(t.workspaceId, t.period),
]);

export const coachingPaymentsTable = pgTable("coaching_payments", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  invoiceId: integer("invoice_id").notNull(),
  method: text("method").notNull(),
  amount: integer("amount").notNull(),
  status: text("status").notNull().default("claimed"),
  claimSource: text("claim_source").notNull().default("manual"),
  gatewayRef: text("gateway_ref"),
  note: text("note"),
  rejectReason: text("reject_reason"),
  claimedBy: integer("claimed_by"),
  claimedAt: timestamp("claimed_at").notNull().defaultNow(),
  verifiedBy: integer("verified_by"),
  verifiedAt: timestamp("verified_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("coaching_payments_workspace_status_idx").on(t.workspaceId, t.status, t.claimedAt),
  index("coaching_payments_invoice_idx").on(t.invoiceId),
]);
