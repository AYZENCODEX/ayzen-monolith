import { pgTable, serial, text, integer, timestamp, date, uniqueIndex, index } from "drizzle-orm/pg-core";

/**
 * Okas console operations (migration 145).
 *
 * Everything here is new tables only. The existing `coaching_plans` rows drive
 * the legacy subscription maths and are left untouched: `coaching_plan_tiers`
 * carries the owner's new tier list, which allows an unset price or capacity
 * (NULL) instead of inventing a number.
 */

/** Teacher pre-absence notice: "my student will miss these dates". */
export const coachingAbsenceRequestsTable = pgTable("coaching_absence_requests", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  studentId: integer("student_id").notNull(),
  batchId: integer("batch_id"),
  fromDate: date("from_date", { mode: "string" }).notNull(),
  toDate: date("to_date", { mode: "string" }).notNull(),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("pending"),
  decidedBy: integer("decided_by"),
  decidedAt: timestamp("decided_at"),
  decisionNote: text("decision_note"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("coaching_absence_requests_ws_idx").on(t.workspaceId, t.status, t.fromDate),
  index("coaching_absence_requests_student_idx").on(t.studentId, t.fromDate),
  index("coaching_absence_requests_batch_idx").on(t.batchId, t.fromDate),
]);

/** Make-up class request for a missed session. */
export const coachingBackupRequestsTable = pgTable("coaching_backup_requests", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  studentId: integer("student_id").notNull(),
  batchId: integer("batch_id"),
  missedDate: date("missed_date", { mode: "string" }).notNull(),
  preferredDate: date("preferred_date", { mode: "string" }).notNull(),
  preferredTime: text("preferred_time").notNull(),
  reason: text("reason"),
  status: text("status").notNull().default("pending"),
  scheduledSessionId: integer("scheduled_session_id"),
  decidedBy: integer("decided_by"),
  decidedAt: timestamp("decided_at"),
  decisionNote: text("decision_note"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("coaching_backup_requests_ws_idx").on(t.workspaceId, t.status, t.preferredDate),
  index("coaching_backup_requests_student_idx").on(t.studentId, t.createdAt),
]);

/** Owner-stated subscription tiers. price_bdt / student_limit may be NULL = not settled yet. */
export const coachingPlanTiersTable = pgTable("coaching_plan_tiers", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  priceBdt: integer("price_bdt"),
  priceLabel: text("price_label"),
  studentLimit: integer("student_limit"),
  basis: text("basis").notNull().default("flat"),
  multiplierHint: text("multiplier_hint"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: text("active").notNull().default("true"),
  note: text("note"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Per-workspace correction of a tier, so a price/limit can change without a deploy. */
export const coachingPlanOverridesTable = pgTable("coaching_plan_overrides", {
  workspaceId: integer("workspace_id").notNull(),
  planKey: text("plan_key").notNull(),
  priceBdt: integer("price_bdt"),
  studentLimit: integer("student_limit"),
  updatedBy: integer("updated_by"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("coaching_plan_overrides_uq").on(t.workspaceId, t.planKey)]);

/** Support thread a workspace opens with Okas (platform admin side). */
export const coachingSupportTicketsTable = pgTable("coaching_support_tickets", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  category: text("category").notNull().default("general"),
  priority: text("priority").notNull().default("normal"),
  status: text("status").notNull().default("open"),
  resolution: text("resolution"),
  createdBy: integer("created_by").notNull(),
  closedBy: integer("closed_by"),
  closedAt: timestamp("closed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("coaching_support_tickets_ws_idx").on(t.workspaceId, t.status, t.createdAt)]);
