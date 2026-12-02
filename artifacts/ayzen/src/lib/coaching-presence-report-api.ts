import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { AbsenceDay, PerformanceFlags } from "@ayzen/coaching-core";
import { coachingFetch } from "@/lib/coaching-api";

export interface ReportStudent {
  studentId: number;
  fullName: string;
  nickname: string | null;
  present: number;
  absent: number;
  late: number;
  marked: number;
  attendancePct: number | null;
  avgMinutesLate: number | null;
  flags: PerformanceFlags;
}

export interface PresenceReport {
  from: string;
  to: string;
  today: string;
  batchId: number | null;
  batches: { id: number; name: string; archived: boolean }[];
  summary: { classesTaken: number; marks: number; present: number; absent: number; late: number; attendancePct: number | null };
  days: AbsenceDay[];
  students: ReportStudent[];
  truncated: { days: boolean; students: boolean };
}

export interface ReportQuery { batchId: number | null; from: string | null; to: string | null }

/** `from` / `to` null = let the server pick (last 30 days ending today, Bangladesh time). */
export function usePresenceReport(q: ReportQuery, enabled = true) {
  const params = new URLSearchParams();
  if (q.batchId) params.set("batchId", String(q.batchId));
  if (q.from) params.set("from", q.from);
  if (q.to) params.set("to", q.to);
  const qs = params.toString();
  return useQuery({
    queryKey: ["coaching", "presence", "report", q.batchId, q.from, q.to],
    queryFn: () => coachingFetch<PresenceReport>(`/presence/report${qs ? `?${qs}` : ""}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}
