import { pgTable, serial, text, integer, boolean, timestamp, date, index } from "drizzle-orm/pg-core";

/**
 * Coaching syllabus (Phase 2). CHECK constraints, the unique (batch_id, session_date) index and the
 * "done <=> completed_at" rule live in migration 135 only; drizzle reads/writes rows without them.
 */
export const coachingBatchTopicsTable = pgTable("coaching_batch_topics", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  batchId: integer("batch_id").notNull(),
  title: text("title").notNull(),
  position: integer("position").notNull(),
  plannedClasses: integer("planned_classes").notNull().default(1),
  plannedStart: date("planned_start"),
  status: text("status").notNull().default("pending"),
  completedAt: timestamp("completed_at"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("coaching_batch_topics_batch_idx").on(t.batchId, t.position)]);

/** One row per (batch, date). Phase 3 attendance will hang off this id. */
export const coachingClassSessionsTable = pgTable("coaching_class_sessions", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  batchId: integer("batch_id").notNull(),
  sessionDate: date("session_date").notNull(),
  targetTopicId: integer("target_topic_id"),
  taughtTopicId: integer("taught_topic_id"),
  topicCompleted: boolean("topic_completed").notNull().default(false),
  status: text("status").notNull().default("planned"),
  note: text("note"),
  heldAt: timestamp("held_at"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("coaching_class_sessions_batch_idx").on(t.batchId, t.sessionDate)]);
