import { and, count, eq, inArray, isNotNull } from "drizzle-orm";
import { db, coachingBatchesTable, coachingBatchTopicsTable, coachingClassSessionsTable } from "@workspace/db";
import { addDays, computeProgress, suggestTarget, type Progress, type ProgressTopic, type TopicStatus } from "@ayzen/coaching-core";

export const T = coachingBatchTopicsTable;
export const CS = coachingClassSessionsTable;

export type TopicRow = typeof T.$inferSelect;
export type SessionRow = typeof CS.$inferSelect;
export type BatchRow = typeof coachingBatchesTable.$inferSelect;

export function parseId(raw: unknown): number | null {
  const s = String(raw);
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/** batchId -> (topicId -> number of HELD classes that taught it). */
export async function taughtCounts(workspaceId: number, batchIds: number[]): Promise<Map<number, Map<number, number>>> {
  const out = new Map<number, Map<number, number>>();
  if (batchIds.length === 0) return out;
  const rows = await db
    .select({ batchId: CS.batchId, topicId: CS.taughtTopicId, n: count() })
    .from(CS)
    .where(and(
      eq(CS.workspaceId, workspaceId), eq(CS.status, "held"), isNotNull(CS.taughtTopicId), inArray(CS.batchId, batchIds),
    ))
    .groupBy(CS.batchId, CS.taughtTopicId);
  for (const r of rows) {
    if (r.topicId == null) continue;
    const m = out.get(r.batchId) ?? new Map<number, number>();
    m.set(r.topicId, Number(r.n));
    out.set(r.batchId, m);
  }
  return out;
}

/** Batch ids that already held today's class. */
export async function heldTodaySet(workspaceId: number, batchIds: number[], today: string): Promise<Set<number>> {
  if (batchIds.length === 0) return new Set();
  const rows = await db.select({ batchId: CS.batchId }).from(CS).where(and(
    eq(CS.workspaceId, workspaceId), eq(CS.sessionDate, today), eq(CS.status, "held"), inArray(CS.batchId, batchIds),
  ));
  return new Set(rows.map((r) => r.batchId));
}

/**
 * Progress for one batch. `asOf` is today when today's class is already held, otherwise yesterday, so the
 * morning of a class day never shows as "behind".
 */
export function progressForBatch(
  batch: Pick<BatchRow, "classDays">,
  topics: TopicRow[],
  taught: Map<number, number> | undefined,
  today: string,
  heldToday: boolean,
): Progress {
  const input: ProgressTopic[] = topics.map((t) => ({
    id: t.id, position: t.position, plannedClasses: t.plannedClasses, plannedStart: t.plannedStart,
    status: t.status as TopicStatus, taughtClasses: taught?.get(t.id) ?? 0,
  }));
  return computeProgress({ topics: input, classDays: batch.classDays, asOf: heldToday ? today : addDays(today, -1) });
}

export function nextTopicOf(topics: TopicRow[]): TopicRow | null {
  const id = suggestTarget(topics.map((t) => ({ id: t.id, position: t.position, status: t.status })));
  return topics.find((t) => t.id === id) ?? null;
}

export function sessionDto(s: SessionRow) {
  return {
    id: s.id,
    date: s.sessionDate,
    status: s.status,
    targetTopicId: s.targetTopicId,
    taughtTopicId: s.taughtTopicId,
    topicCompleted: s.topicCompleted,
    note: s.note,
    heldAt: s.heldAt ? s.heldAt.toISOString() : null,
  };
}

export function topicDto(t: TopicRow, taughtClasses: number, p?: Progress["perTopic"][number]) {
  return {
    id: t.id,
    title: t.title,
    position: t.position,
    plannedClasses: t.plannedClasses,
    plannedStart: t.plannedStart,
    status: t.status,
    completedAt: t.completedAt ? t.completedAt.toISOString() : null,
    taughtClasses,
    pct: p?.pct ?? 0,
    expectedClasses: p?.expectedClasses ?? null,
    scheduledStart: p?.startDate ?? null,
    scheduledEnd: p?.endDate ?? null,
  };
}

/** Progress summary without the per-topic list (the list is merged into the topics). */
export function progressSummary(p: Progress) {
  const { perTopic: _perTopic, ...rest } = p;
  return rest;
}
