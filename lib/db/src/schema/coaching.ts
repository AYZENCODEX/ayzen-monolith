import { pgTable, serial, text, integer, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";

export const coachingPlansTable = pgTable("coaching_plans", {
  key: text("key").primaryKey(),
  studentLimit: integer("student_limit").notNull(),
  priceBdt: integer("price_bdt").notNull(),
  extraStudentPriceBdt: integer("extra_student_price_bdt").notNull().default(20),
});

export const coachingWorkspacesTable = pgTable("coaching_workspaces", {
  id: serial("id").primaryKey(),
  ownerUserId: integer("owner_user_id").notNull(),
  name: text("name").notNull(),
  planKey: text("plan_key").notNull().default("starter"),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("coaching_workspaces_owner_idx").on(t.ownerUserId)]);

export const coachingMembersTable = pgTable("coaching_members", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  userId: integer("user_id").notNull(),
  role: text("role").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("coaching_members_unique_idx").on(t.workspaceId, t.userId),
  index("coaching_members_user_idx").on(t.userId),
]);
