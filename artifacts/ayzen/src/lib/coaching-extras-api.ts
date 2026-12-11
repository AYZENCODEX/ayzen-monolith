import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { coachingFetch } from "@/lib/coaching-api";
import { getApiBase } from "@/lib/api-base";
import { isOkassConsoleSummary } from "@/lib/okass-payload";

/** Phase 6/7 client: tests, marks, progress, the message log and the console summary. */

export interface TestItem {
  id: number;
  batchId: number;
  batchTitle: string;
  topicId: number | null;
  topicTitle: string | null;
  title: string;
  testDate: string;
  maxMarks: number;
  entered: number;
  roster: number;
  averagePct: number | null;
  averageGrade: string | null;
}

export interface TestStudentMark {
  id: number;
  name: string;
  nickname: string | null;
  marks: number | null;
  note: string;
  fileUrl: string | null;
  fileName: string | null;
  pct: number | null;
  grade: string | null;
}

export interface TestDetail {
  test: TestItem;
  students: TestStudentMark[];
}

export interface ProgressPoint {
  testId: number;
  title: string;
  date: string;
  marks: number;
  maxMarks: number;
  pct: number | null;
  grade: string | null;
  topic: string | null;
  note: string;
  fileUrl: string | null;
  fileName: string | null;
}

export interface StudentProgress {
  student: { id: number; name: string; nickname: string | null };
  points: ProgressPoint[];
  summary: {
    tests: number;
    averagePct: number;
    averageGrade: string | null;
    bestPct: number | null;
    lastPct: number | null;
    improvement: number | null;
  };
  mastery: { topicId: number; topic: string; masteryPct: number | null; samples: number }[];
}

export interface MessageItem {
  id: number;
  studentId: number | null;
  studentName: string | null;
  nickname: string | null;
  template: string;
  channel: string;
  status: string;
  attempts: number;
  body: string;
  lastError: string | null;
  toPhone: string | null;
  createdAt: string;
  sentAt: string | null;
  nextAttemptAt: string | null;
}

export type MessageCounts = Partial<Record<"queued" | "sent" | "failed" | "skipped" | "total", number>>;

export interface MessageLog {
  messages: MessageItem[];
  counts: MessageCounts;
  workspace: MessageCounts;
  whatsapp: "configured" | "not_configured";
}

export interface ConsoleSummary {
  workspace: { name: string; role: string; planKey: string };
  counts: { students: number; activeBatches: number; newStudentsThisMonth: number };
  money: {
    openInvoices: number;
    duesTotal: number;
    overdueCount: number;
    collectedThisMonth: number;
    pendingClaims: number;
    pendingClaimsAmount: number;
  };
  attendance: { marked: number; present: number; late: number; absent: number; presentPct: number | null };
  messages: { queued: number; failed: number; sentLast7Days: number; skipped: number };
  tests: { thisMonth: number; averagePct: number | null };
  series: { day: string; collected: number; attendancePct: number | null }[];
  absences: { id: number; name: string; nickname: string | null; absences: number; marked: number }[];
}

const KEY = ["coaching", "extras"] as const;

export function useTests(batchId: number | null) {
  return useQuery({
    queryKey: [...KEY, "tests", batchId],
    queryFn: async () => {
      const qs = batchId ? `?batchId=${batchId}` : "";
      return (await coachingFetch<{ tests: TestItem[] }>(`/tests${qs}`)).tests;
    },
    placeholderData: keepPreviousData,
  });
}

export function useTest(id: number | null) {
  return useQuery({
    queryKey: [...KEY, "test", id],
    enabled: !!id,
    queryFn: async () => coachingFetch<TestDetail>(`/tests/${id}`),
  });
}

export function useCreateTest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { batchId: number; topicId?: number | null; title: string; testDate: string; maxMarks: number }) =>
      (await coachingFetch<{ test: TestItem }>("/tests", { method: "POST", body: JSON.stringify(input) })).test,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteTest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => coachingFetch<{ ok: true }>(`/tests/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useSaveMarks(testId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      marks: { studentId: number; marks: number | null; note?: string; fileUrl?: string | null; fileName?: string | null }[],
    ) =>
      coachingFetch<{ saved: number }>(`/tests/${testId}/marks`, { method: "POST", body: JSON.stringify({ marks }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useAttachResultFile(testId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { studentId: number; fileUrl: string; fileName: string }) =>
      coachingFetch<{ ok: true }>(`/tests/${testId}/results/${input.studentId}/file`, {
        method: "POST",
        body: JSON.stringify({ fileUrl: input.fileUrl, fileName: input.fileName }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useStudentProgress(studentId: number | null) {
  return useQuery({
    queryKey: [...KEY, "progress", studentId],
    enabled: !!studentId,
    queryFn: () => coachingFetch<StudentProgress>(`/students/${studentId}/progress`),
  });
}

export function useMessages(params: { status: string; q: string }) {
  return useQuery({
    queryKey: [...KEY, "messages", params.status, params.q],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params.status && params.status !== "all") qs.set("status", params.status);
      if (params.q.trim()) qs.set("q", params.q.trim());
      return coachingFetch<MessageLog>(`/messages${qs.toString() ? `?${qs}` : ""}`);
    },
    placeholderData: keepPreviousData,
  });
}

export function useRetryMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => coachingFetch<{ ok: true }>(`/messages/${id}/retry`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useRunMessageSweep() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      coachingFetch<{ sent: number; failed: number }>("/messages/run", { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useConsoleSummary(days = 14, enabled = true) {
  return useQuery({
    queryKey: [...KEY, "console", days],
    enabled,
    // Validate before handing the body to render: a 2xx that is not the documented
    // summary (empty body, gateway page, `{"error":...}`) used to crash the Okass
    // shell on `summary.money.*` and show the generic "Reference ..." page.
    queryFn: async () => {
      const body = await coachingFetch<unknown>(`/console/summary?days=${days}`);
      if (!isOkassConsoleSummary(body)) throw new Error("Console summary response was malformed");
      return body as unknown as ConsoleSummary;
    },
  });
}

/** Invoice PDF as a blob URL the browser can open or download. */
export async function invoicePdfUrl(invoiceId: number): Promise<string> {
  const token = localStorage.getItem("ayzen_token") ?? sessionStorage.getItem("ayzen_token") ?? "";
  const r = await fetch(`${getApiBase()}/api/coaching/invoices/${invoiceId}/pdf`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error("Could not build the invoice PDF");
  return URL.createObjectURL(await r.blob());
}

export async function gatewayLink(invoiceId: number): Promise<string> {
  const r = await coachingFetch<{ url: string }>(`/invoices/${invoiceId}/gateway-link`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  return r.url;
}
