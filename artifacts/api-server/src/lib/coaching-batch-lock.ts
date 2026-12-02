import { and, eq } from "drizzle-orm";
import { db, coachingBatchesTable } from "@workspace/db";
import type { CoachingMembership } from "./coaching-access";
import { HttpError, type Tx } from "./coaching-enroll";

/**
 * Run `fn` in a transaction with the batch row locked (the same lock enrolling, capacity edits, syllabus and
 * attendance changes take), so two requests cannot change a batch at once. Archived batches are read-only.
 */
export async function withBatch<T>(
  m: CoachingMembership,
  batchId: number,
  fn: (tx: Tx, batch: typeof coachingBatchesTable.$inferSelect) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const [batch] = await tx.select().from(coachingBatchesTable)
      .where(and(eq(coachingBatchesTable.id, batchId), eq(coachingBatchesTable.workspaceId, m.workspaceId))).for("update");
    if (!batch) throw new HttpError(404, { error: "Batch not found" });
    if (batch.status === "archived") {
      throw new HttpError(409, { error: "Archived batch cannot be changed. Unarchive it first.", code: "BATCH_ARCHIVED" });
    }
    return fn(tx, batch);
  });
}
