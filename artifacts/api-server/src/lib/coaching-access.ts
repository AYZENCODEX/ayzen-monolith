import type { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { db, coachingWorkspacesTable, coachingMembersTable } from "@workspace/db";
import { can } from "@ayzen/coaching-core";
import { getRequestUser } from "../middlewares/auth";

export interface CoachingMembership {
  userId: number;
  workspaceId: number;
  name: string;
  planKey: string;
  status: string;
  role: string;
}

/** The caller's workspace + role (a user belongs to at most one workspace in this phase). */
export async function loadMembership(userId: number): Promise<CoachingMembership | null> {
  const [row] = await db
    .select({
      workspaceId: coachingWorkspacesTable.id,
      name: coachingWorkspacesTable.name,
      planKey: coachingWorkspacesTable.planKey,
      status: coachingWorkspacesTable.status,
      role: coachingMembersTable.role,
    })
    .from(coachingMembersTable)
    .innerJoin(coachingWorkspacesTable, eq(coachingWorkspacesTable.id, coachingMembersTable.workspaceId))
    .where(eq(coachingMembersTable.userId, userId))
    .limit(1);
  return row ? { userId, ...row } : null;
}

/**
 * Resolve the caller's membership and check `permission`. On failure it has ALREADY sent the
 * response (401 / 404 needsSetup / 403) and returns null, so callers just `if (!m) return;`.
 * `write: true` additionally blocks mutations while the workspace is paused.
 */
export async function requireCoachingPermission(
  req: Request,
  res: Response,
  permission: string,
  opts: { write?: boolean } = {},
): Promise<CoachingMembership | null> {
  const auth = getRequestUser(req);
  if (!auth) { res.status(401).json({ error: "Unauthorized" }); return null; }
  const m = await loadMembership(auth.userId);
  if (!m) { res.status(404).json({ error: "No coaching workspace", needsSetup: true }); return null; }
  if (!can(m.role, permission)) { res.status(403).json({ error: "Not allowed", code: "FORBIDDEN" }); return null; }
  if (opts.write && m.status !== "active") {
    res.status(403).json({ error: "Workspace is paused", code: "WORKSPACE_PAUSED" });
    return null;
  }
  return m;
}
