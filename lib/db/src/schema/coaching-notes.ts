import { pgTable, serial, integer, text, timestamp, index } from "drizzle-orm/pg-core";

/** Sidebar "Notes" — free-form teacher notes, optionally pinned to a batch or a student. */
export const coachingNotesTable = pgTable("coaching_notes", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  batchId: integer("batch_id"),
  studentId: integer("student_id"),
  body: text("body").notNull(),
  pinned: text("pinned").notNull().default("no"),
  authorUserId: integer("author_user_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("coaching_notes_ws_idx").on(t.workspaceId, t.createdAt),
  index("coaching_notes_student_idx").on(t.studentId),
]);
