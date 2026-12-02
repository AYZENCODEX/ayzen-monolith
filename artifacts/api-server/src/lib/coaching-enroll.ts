import { and, count, eq, inArray } from "drizzle-orm";
import { db, coachingBatchesTable, coachingEnrollmentsTable } from "@workspace/db";
import { checkEnroll } from "@ayzen/coaching-core";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Thrown inside a transaction to roll it back and answer with a specific HTTP error. */
export class HttpError extends Error {
  constructor(public status: number, public body: Record<string, unknown>) {
    super(String(body.error ?? "error"));
  }
}

/** Active enrollment count per batch (empty map entries mean 0). */
export async function enrolledCounts(workspaceId: number, batchIds: number[]): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  if (batchIds.length === 0) return map;
  const rows = await db
    .select({ batchId: coachingEnrollmentsTable.batchId, n: count() })
    .from(coachingEnrollmentsTable)
    .where(and(
      eq(coachingEnrollmentsTable.workspaceId, workspaceId),
      eq(coachingEnrollmentsTable.status, "active"),
      inArray(coachingEnrollmentsTable.batchId, batchIds),
    ))
    .groupBy(coachingEnrollmentsTable.batchId);
  for (const r of rows) map.set(r.batchId, Number(r.n));
  return map;
}

/**
 * Enroll a student in a batch inside the caller's transaction.
 * The batch row is locked (FOR UPDATE) so two people enrolling the last seat at once cannot both succeed;
 * a batch capacity edit takes the same lock. Throws HttpError (409/404) on any refusal.
 */
export async function enrollInBatch(
  tx: Tx,
  a: { workspaceId: number; batchId: number; studentId: number; feeOverride: number | null; userId: number },
) {
  const [batch] = await tx
    .select()
    .from(coachingBatchesTable)
    .where(and(eq(coachingBatchesTable.id, a.batchId), eq(coachingBatchesTable.workspaceId, a.workspaceId)))
    .for("update");
  if (!batch) throw new HttpError(404, { error: "Batch not found", code: "BATCH_NOT_FOUND" });

  const [dup] = await tx
    .select({ id: coachingEnrollmentsTable.id })
    .from(coachingEnrollmentsTable)
    .where(and(
      eq(coachingEnrollmentsTable.batchId, a.batchId),
      eq(coachingEnrollmentsTable.studentId, a.studentId),
      eq(coachingEnrollmentsTable.status, "active"),
    ))
    .limit(1);
  if (dup) throw new HttpError(409, { error: "Student is already in this batch", code: "ALREADY_ENROLLED" });

  const [{ n }] = await tx
    .select({ n: count() })
    .from(coachingEnrollmentsTable)
    .where(and(eq(coachingEnrollmentsTable.batchId, a.batchId), eq(coachingEnrollmentsTable.status, "active")));

  const check = checkEnroll({ capacity: batch.capacity, enrolled: Number(n), batchStatus: batch.status });
  if (!check.allowed) {
    throw new HttpError(409, {
      error: check.reason === "BATCH_FULL" ? "This batch is full" : "This batch is archived",
      code: check.reason,
    });
  }

  const [enrollment] = await tx
    .insert(coachingEnrollmentsTable)
    .values({
      workspaceId: a.workspaceId, batchId: a.batchId, studentId: a.studentId,
      feeOverride: a.feeOverride, createdBy: a.userId,
    })
    .returning();
  return { enrollment, batch };
}
