import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

export type NoteRefProblem = "batch" | "student" | null;

/**
 * Batch/student ids on a note come straight from the request body, so they have to be proved to belong to the
 * caller's workspace before the note is written. Without this a teacher can pin a note to another tenant's
 * batch/student id: a cross-tenant write, plus a 201 that confirms the foreign row exists.
 *
 * Lives in lib/ (not the router) so it can be tested without booting Express.
 */
export async function assertNoteRefsOwnedByWorkspace(
  workspaceId: number,
  batchId: number | null,
  studentId: number | null,
): Promise<NoteRefProblem> {
  if (batchId) {
    const r = await db.execute(sql`
      SELECT id FROM coaching_batches WHERE id = ${batchId}::int AND workspace_id = ${workspaceId}::int LIMIT 1
    `);
    if (r.rows.length === 0) return "batch";
  }
  if (studentId) {
    const r = await db.execute(sql`
      SELECT id FROM coaching_students WHERE id = ${studentId}::int AND workspace_id = ${workspaceId}::int LIMIT 1
    `);
    if (r.rows.length === 0) return "student";
  }
  return null;
}
