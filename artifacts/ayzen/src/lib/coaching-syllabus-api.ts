import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Pace, SessionStatus, TopicStatus, WeekDay } from "@ayzen/coaching-core";
import { coachingFetch } from "@/lib/coaching-api";

export interface SyllabusTopic {
  id: number;
  title: string;
  position: number;
  plannedClasses: number;
  plannedStart: string | null; // YYYY-MM-DD
  status: TopicStatus;
  completedAt: string | null;
  taughtClasses: number;
  pct: number;
  expectedClasses: number | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
}

export interface ProgressSummary {
  pct: number;
  totalClasses: number;
  doneClasses: number;
  remainingClasses: number;
  topicsTotal: number;
  topicsDone: number;
  expectedPct: number | null;
  aheadClasses: number; // negative = behind
  pace: Pace;
  unscheduledTopics: number;
}

export interface SyllabusSession {
  id: number;
  date: string;
  status: SessionStatus;
  targetTopicId: number | null;
  taughtTopicId: number | null;
  topicCompleted: boolean;
  note: string | null;
  heldAt: string | null;
}

export interface Syllabus {
  batch: { id: number; name: string; subject: string; classLevel: string; classDays: WeekDay[]; startTime: string; endTime: string; status: string };
  topics: SyllabusTopic[];
  progress: ProgressSummary;
  today: { date: string; isClassDay: boolean; session: SyllabusSession | null; suggestedTopicId: number | null };
  sessions: SyllabusSession[];
}

export interface OverviewBatch {
  id: number;
  name: string;
  subject: string;
  classLevel: string;
  classDays: WeekDay[];
  enrolled: number;
  progress: ProgressSummary;
  nextTopic: { id: number; title: string } | null;
  todayIsClassDay: boolean;
  todayStatus: SessionStatus | null;
}

const KEY = ["coaching", "syllabus"] as const;

export function useSyllabus(batchId: number) {
  return useQuery({
    queryKey: [...KEY, "batch", batchId],
    queryFn: () => coachingFetch<Syllabus>(`/batches/${batchId}/syllabus`),
  });
}

export function useSyllabusOverview() {
  return useQuery({
    queryKey: [...KEY, "overview"],
    queryFn: () => coachingFetch<{ today: string; batches: OverviewBatch[] }>("/syllabus/overview"),
  });
}

/** Every syllabus change refreshes both the batch screen and the overview. */
function useSyllabusMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export interface TopicFields { title: string; plannedClasses: number | string; plannedStart: string | null }

export const useAddTopic = (batchId: number) =>
  useSyllabusMutation((v: TopicFields) => coachingFetch(`/batches/${batchId}/topics`, json("POST", v)));

export const useBulkAddTopics = (batchId: number) =>
  useSyllabusMutation((v: { text: string; defaultClasses: number }) => coachingFetch(`/batches/${batchId}/topics/bulk`, json("POST", v)));

export const useUpdateTopic = (batchId: number) =>
  useSyllabusMutation((v: { id: number } & Partial<TopicFields & { status: TopicStatus }>) => {
    const { id, ...patch } = v;
    return coachingFetch(`/batches/${batchId}/topics/${id}`, json("PATCH", patch));
  });

export const useDeleteTopic = (batchId: number) =>
  useSyllabusMutation((id: number) => coachingFetch(`/batches/${batchId}/topics/${id}`, json("DELETE")));

export const useReorderTopics = (batchId: number) =>
  useSyllabusMutation((orderedIds: number[]) => coachingFetch(`/batches/${batchId}/topics/reorder`, json("POST", { orderedIds })));

export const useSetTarget = (batchId: number) =>
  useSyllabusMutation((v: { date: string; topicId: number | null; note?: string }) =>
    coachingFetch(`/batches/${batchId}/sessions/${v.date}/target`, json("PUT", { topicId: v.topicId, note: v.note })));

export const useMarkHeld = (batchId: number) =>
  useSyllabusMutation((v: { date: string; topicId: number | null; topicDone: boolean; note?: string }) =>
    coachingFetch(`/batches/${batchId}/sessions/${v.date}/held`, json("POST", { topicId: v.topicId, topicDone: v.topicDone, note: v.note })));

export const useCancelSession = (batchId: number) =>
  useSyllabusMutation((v: { date: string; note?: string }) =>
    coachingFetch(`/batches/${batchId}/sessions/${v.date}/cancel`, json("POST", { note: v.note })));

export const useReopenSession = (batchId: number) =>
  useSyllabusMutation((date: string) => coachingFetch(`/batches/${batchId}/sessions/${date}/reopen`, json("POST")));
