import { pgTable, serial, text, integer, timestamp, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Coaching batches (Phase 1A). The case-insensitive "one active name per workspace" unique index
 * (coaching_batches_active_name_idx) and the CHECK constraints live in migration 133 only;
 * drizzle does not need to know about them to read/write rows.
 */
export const coachingBatchesTable = pgTable("coaching_batches", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  classLevel: text("class_level").notNull(),
  classDays: text("class_days").array().notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  location: text("location"),
  capacity: integer("capacity").notNull(),
  monthlyFee: integer("monthly_fee").notNull().default(0),
  institutionType: text("institution_type").notNull().default("mixed"),
  institutionNames: text("institution_names").array().notNull().default(sql`'{}'::text[]`),
  curriculumType: text("curriculum_type").notNull().default("mixed"),
  curriculumValues: text("curriculum_values").array().notNull().default(sql`'{}'::text[]`),
  status: text("status").notNull().default("active"),
  archivedAt: timestamp("archived_at"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("coaching_batches_workspace_idx").on(t.workspaceId, t.status)]);
