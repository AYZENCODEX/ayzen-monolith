import { pgTable, serial, text, integer, timestamp, numeric, uniqueIndex, index } from "drizzle-orm/pg-core";

/**
 * Phase 6 — weekly/topic tests, marks and topic mastery.
 *
 * A test is one batch's paper (marked out of `max_marks`), optionally tied to a syllabus topic. Each student has at most
 * one result row per test; `marks` NULL means "sat no paper" (absent), which is different from 0.
 * `coaching_topic_mastery` is the derived, per-student reading the parent-facing progress view shows.
 *
 * CHECKs and indexes live in migration 140.
 */
export const coachingTestsTable = pgTable("coaching_tests", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  batchId: integer("batch_id").notNull(),
  topicId: integer("topic_id"),
  title: text("title").notNull(),
  testDate: text("test_date").notNull(),
  maxMarks: integer("max_marks").notNull(),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("coaching_tests_batch_idx").on(t.workspaceId, t.batchId, t.testDate)]);

export const coachingTestResultsTable = pgTable("coaching_test_results", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  testId: integer("test_id").notNull(),
  studentId: integer("student_id").notNull(),
  marks: numeric("marks", { precision: 6, scale: 2 }),
  note: text("note"),
  fileUrl: text("file_url"),
  fileName: text("file_name"),
  enteredBy: integer("entered_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("coaching_test_results_uq").on(t.testId, t.studentId)]);

export const coachingTopicMasteryTable = pgTable("coaching_topic_mastery", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  studentId: integer("student_id").notNull(),
  topicId: integer("topic_id").notNull(),
  masteryPct: integer("mastery_pct").notNull(),
  sampleCount: integer("sample_count").notNull().default(0),
  source: text("source").notNull().default("tests"),
  measuredAt: timestamp("measured_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("coaching_topic_mastery_uq").on(t.studentId, t.topicId)]);
