import { pgTable, serial, text, integer, timestamp, index } from "drizzle-orm/pg-core";

/**
 * Attendance (Phase 3A). CHECKs, the unique (session_id, student_id) and unique (attendance_id, kind)
 * indexes live in migration 136; the API relies on them for upserts.
 */
export const coachingAttendanceTable = pgTable("coaching_attendance", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  sessionId: integer("session_id").notNull(),
  studentId: integer("student_id").notNull(),
  status: text("status").notNull(),
  minutesLate: integer("minutes_late"),
  markedBy: integer("marked_by").notNull(),
  markedAt: timestamp("marked_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("coaching_attendance_student_idx").on(t.workspaceId, t.studentId)]);

export const coachingAlertQueueTable = pgTable("coaching_alert_queue", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  attendanceId: integer("attendance_id").notNull(),
  kind: text("kind").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("coaching_alert_queue_status_idx").on(t.workspaceId, t.status)]);
