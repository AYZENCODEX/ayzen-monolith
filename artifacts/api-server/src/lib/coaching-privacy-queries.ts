/**
 * Read side of the privacy queue (`GET /coaching/privacy/requests`).
 *
 * Lives outside the router so the SQL can be asserted in a regression test without an Express app: the list used to
 * select `s.name`, a column `coaching_students` does not have (it is `full_name`), so the whole endpoint failed with a
 * 500 for any workspace that had a request. The join is workspace-scoped as well, so a request can only ever show the
 * name from its own workspace.
 */

import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

export const DATA_REQUEST_PAGE_MAX = 200;

export type DataRequestRow = {
  id: number;
  student_id: number | null;
  student_name: string | null;
  kind: string;
  status: string;
  note: string | null;
  requested_at: Date | string;
  completed_at: Date | string | null;
};

export async function listDataRequests(
  workspaceId: number,
  limit: number = DATA_REQUEST_PAGE_MAX,
): Promise<DataRequestRow[]> {
  const pageSize = Math.min(Math.max(Math.trunc(Number(limit) || DATA_REQUEST_PAGE_MAX), 1), DATA_REQUEST_PAGE_MAX);
  const rows = await db.execute(sql`
    SELECT r.id, r.student_id, s.full_name AS student_name, r.kind, r.status, r.note,
           r.requested_at, r.completed_at
    FROM coaching_data_requests r
    LEFT JOIN coaching_students s ON s.id = r.student_id AND s.workspace_id = r.workspace_id
    WHERE r.workspace_id = ${workspaceId}::int
    ORDER BY r.requested_at DESC
    LIMIT ${pageSize}::int
  `);
  return (rows.rows ?? []) as DataRequestRow[];
}
