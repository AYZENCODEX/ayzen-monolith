import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

export async function logActivity(
  userId: number,
  action: string,
  entityType?: string | null,
  entityId?: number | null,
  entityName?: string | null,
  meta?: Record<string, unknown> | null,
  opts?: { throwOnError?: boolean },
): Promise<void> {
  if (!userId || userId <= 0) return;
  try {
    // Every value below is a bound parameter: the statement text is a constant, so no
    // caller-supplied string can ever be parsed as SQL (independent of the server's
    // standard_conforming_strings / escape-string settings).
    await db.execute(sql`
      INSERT INTO user_activity (user_id, action, entity_type, entity_id, entity_name, meta, created_at)
      VALUES (
        ${userId},
        ${String(action)},
        ${entityType ? String(entityType) : null},
        ${entityId ? Number(entityId) : null},
        ${entityName ? String(entityName) : null},
        ${meta ? JSON.stringify(meta) : null},
        NOW()
      )
    `);
  } catch (err) {
    if (opts?.throwOnError) throw err; // VLT-GAP-19: lets a caller retry; default stays fire-and-forget
  }
}
