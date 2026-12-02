import { pgTable, serial, text, integer, boolean, timestamp, date, index } from "drizzle-orm/pg-core";

/** Constraints, the lower(full_name) index and the partial unique index on active enrollments live in migration 134. */
export const coachingStudentsTable = pgTable("coaching_students", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  fullName: text("full_name").notNull(),
  nickname: text("nickname"),
  schoolCollege: text("school_college"),
  curriculum: text("curriculum"),
  fatherName: text("father_name"),
  motherName: text("mother_name"),
  address: text("address"),
  residentialAddress: text("residential_address"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const coachingGuardiansTable = pgTable("coaching_guardians", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  studentId: integer("student_id").notNull(),
  name: text("name"),
  phone: text("phone").notNull(),
  relation: text("relation").notNull().default("father"),
  whatsappOptIn: boolean("whatsapp_opt_in").notNull().default(false),
  optedInAt: timestamp("opted_in_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("coaching_guardians_student_idx").on(t.studentId)]);

export const coachingEnrollmentsTable = pgTable("coaching_enrollments", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  batchId: integer("batch_id").notNull(),
  studentId: integer("student_id").notNull(),
  feeOverride: integer("fee_override"),
  joinedAt: date("joined_at", { mode: "string" }).notNull().defaultNow(),
  status: text("status").notNull().default("active"),
  leftAt: timestamp("left_at"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("coaching_enrollments_batch_idx").on(t.batchId, t.status),
  index("coaching_enrollments_student_idx").on(t.workspaceId, t.studentId),
]);
