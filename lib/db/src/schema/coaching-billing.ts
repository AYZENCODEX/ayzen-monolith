import { pgTable, serial, integer, text, timestamp, date, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";

/** Phase 8 — the workspace's live subscription (one 'active' row per workspace). */
export const coachingSubscriptionsTable = pgTable("coaching_subscriptions", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  planKey: text("plan_key").notNull(),
  status: text("status").notNull().default("active"),
  periodStart: date("period_start", { mode: "string" }).notNull(),
  periodEnd: date("period_end", { mode: "string" }).notNull(),
  studentsBilled: integer("students_billed").notNull().default(0),
  amountBdt: integer("amount_bdt").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Phase 8 — the monthly bill produced from the plan + student count. */
export const coachingBillsTable = pgTable("coaching_bills", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  periodStart: date("period_start", { mode: "string" }).notNull(),
  periodEnd: date("period_end", { mode: "string" }).notNull(),
  studentCount: integer("student_count").notNull().default(0),
  baseBdt: integer("base_bdt").notNull().default(0),
  extraBdt: integer("extra_bdt").notNull().default(0),
  totalBdt: integer("total_bdt").notNull().default(0),
  status: text("status").notNull().default("due"),
  dueOn: date("due_on", { mode: "string" }),
  paidAt: timestamp("paid_at"),
  note: text("note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("coaching_bills_period_uq").on(t.workspaceId, t.periodStart),
  index("coaching_bills_ws_idx").on(t.workspaceId, t.status),
]);

/** Phase 9 — append-only record of who touched student data. */
export const coachingAuditLogTable = pgTable("coaching_audit_log", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  actorUserId: integer("actor_user_id"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: integer("entity_id"),
  meta: jsonb("meta").notNull().default({}),
  ip: text("ip"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("coaching_audit_ws_idx").on(t.workspaceId, t.createdAt),
  index("coaching_audit_entity_idx").on(t.entity, t.entityId),
]);

/** Phase 9 — per-guardian messaging opt-in / opt-out history. */
export const coachingConsentsTable = pgTable("coaching_consents", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  guardianId: integer("guardian_id").notNull(),
  channel: text("channel").notNull().default("whatsapp"),
  status: text("status").notNull().default("opted_out"),
  source: text("source"),
  note: text("note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("coaching_consents_uq").on(t.guardianId, t.channel)]);

/** Phase 9 — guardian data export / delete queue. */
export const coachingDataRequestsTable = pgTable("coaching_data_requests", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  studentId: integer("student_id").notNull(),
  kind: text("kind").notNull().default("export"),
  status: text("status").notNull().default("pending"),
  requestedBy: integer("requested_by"),
  note: text("note"),
  requestedAt: timestamp("requested_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
}, (t) => [index("coaching_data_requests_ws_idx").on(t.workspaceId, t.status)]);

/** Okas platform admin — internal notes the Okas team keeps about a customer workspace. */
export const coachingPlatformNotesTable = pgTable("coaching_platform_notes", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  authorUserId: integer("author_user_id"),
  body: text("body").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("coaching_platform_notes_ws_idx").on(t.workspaceId, t.createdAt)]);
