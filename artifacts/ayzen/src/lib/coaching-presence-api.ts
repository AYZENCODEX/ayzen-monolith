import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import type { AttendanceStatus, SessionStatus } from "@ayzen/coaching-core";
import { coachingFetch } from "@/lib/coaching-api";

export interface SheetStudent {
  studentId: number;
  fullName: string;
  nickname: string | null;
  status: AttendanceStatus | null;
  minutesLate: number | null;
}

export interface AttendanceSheet {
  batch: { id: number; name: string; subject: string; classLevel: string; status: string };
  date: string;
  today: string;
  minDate: string;
  isClassDay: boolean;
  session: { id: number; status: SessionStatus } | null;
  students: SheetStudent[];
  summary: { total: number; present: number; absent: number; late: number; unmarked: number };
}

export interface PresenceBatch {
  id: number;
  name: string;
  subject: string;
  classLevel: string;
  startTime: string;
  endTime: string;
  classToday: boolean;
  sessionStatus: SessionStatus | null;
  enrolled: number;
  marked: number;
  present: number;
  absent: number;
  late: number;
}

const KEY = ["coaching", "presence"] as const;

export function usePresenceToday() {
  return useQuery({
    queryKey: [...KEY, "today"],
    queryFn: () => coachingFetch<{ today: string; pendingAlerts: number; batches: PresenceBatch[] }>("/presence/today"),
  });
}

/** `date` null = today (the server decides what "today" is: Bangladesh time). */
export function useAttendanceSheet(batchId: number, date: string | null) {
  return useQuery({
    queryKey: [...KEY, "sheet", batchId, date],
    queryFn: () => coachingFetch<AttendanceSheet>(`/batches/${batchId}/attendance${date ? `?date=${date}` : ""}`),
    placeholderData: keepPreviousData,
  });
}

export interface SaveRecord { studentId: number; status: AttendanceStatus; minutesLate?: number | string }

export function useSaveAttendance(batchId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { date: string; records: SaveRecord[] }) =>
      coachingFetch<{ saved: number; unchanged: number }>(`/batches/${batchId}/attendance/${v.date}`, {
        method: "PUT", body: JSON.stringify({ records: v.records }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
