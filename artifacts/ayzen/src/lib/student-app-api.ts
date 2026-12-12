/**
 * student-app-api.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Data layer for the standalone Okass student app at `/student`.
 *
 * Every call here is self-scoped: the request carries only the session token,
 * and the API resolves "who am I" from it. No function in this file takes a
 * student id — because the endpoints do not accept one either. Ids that do
 * appear (a class session, an invoice) are ids of *things*, and the server
 * answers 404 for one that is not yours.
 *
 * Reads use react-query so the shell, tab badges and pages share one cache.
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase } from "@/lib/api-base";

const BASE = getApiBase();

function token(): string {
  return localStorage.getItem("ayzen_token") ?? sessionStorage.getItem("ayzen_token") ?? "";
}

export class StudentApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message?: string) {
    super(message || code);
    this.name = "StudentApiError";
    this.status = status;
    this.code = code;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}/api/portal/student${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token()}`,
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: any = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  if (!res.ok) {
    const code = String(body?.code ?? body?.error ?? `HTTP_${res.status}`);
    throw new StudentApiError(
      res.status,
      code,
      body?.solution || humanError(code, res.status),
    );
  }
  return body as T;
}

/** Server codes are stable and machine-readable; this is only the UI wording. */
export function humanError(code: string, status?: number): string {
  const map: Record<string, string> = {
    NO_TOKEN: "Your session expired. Sign in again.",
    NO_STUDENT_RECORD: "This account is not linked to a student record yet. Ask the coaching office to link it.",
    STAFF_ACCOUNT_NOT_STUDENT: "Staff accounts use the Okass console, not the student app.",
    ROLE_UNRESOLVED: "This account has no role. Ask the office to fix it.",
    CLASS_NOT_FOUND: "That class is not on your schedule.",
    INVOICE_NOT_FOUND: "That invoice is not yours.",
    INVOICE_NOT_PAYABLE: "This invoice can no longer be paid from here.",
    INVOICE_ALREADY_SETTLED: "This invoice is already settled.",
    CLAIM_ALREADY_PENDING: "A payment for this invoice is already waiting for verification.",
    AMOUNT_EXCEEDS_BALANCE: "That amount is more than the balance on the invoice.",
    INVALID_REFERENCE: "Enter the TrxID / reference exactly as the SMS shows it.",
    DUPLICATE: "That reference has already been submitted.",
    NOT_PROVISIONED: "This feature is not enabled for your coaching centre yet.",
    PORTAL_UNAVAILABLE: "The portal is unavailable right now. Try again.",
  };
  return map[code] ?? `Request failed${status ? ` (${status})` : ""}.`;
}

// ─── Types (mirror portal-service.ts / student-app.ts) ──────────────────────

export interface StudentProfile {
  studentId: number;
  studentCode: string;
  fullName: string;
  guardianName: string | null;
  guardianPhone: string | null;
  batchName: string | null;
  programName: string;
  enrolledOn: string | null;
  isActive: boolean;
}

export interface AttendanceSummary {
  totalClasses: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  attendanceRate: number;
  absenceCount: number;
}

export interface AttendanceRecord {
  id: number;
  studentId: number;
  classDate: string;
  subject: string | null;
  status: "present" | "absent" | "late" | "excused";
  remarks: string | null;
}

export interface TestResult {
  id: number;
  studentId: number;
  subject: string | null;
  title: string;
  testDate: string;
  marksObtained: number;
  marksTotal: number;
  teacherRemarks: string | null;
  percentage: number;
}

export interface SyllabusRow {
  id: number;
  studentId: number;
  subject: string;
  chapter: string;
  status: "not_started" | "in_progress" | "completed";
  completionPct: number;
  updatedAt: string;
}

export interface StudentNote {
  id: number;
  subject: string | null;
  title: string;
  body: string;
  author: string;
  publishedAt: string;
}

export interface InvoicePayment {
  id: number;
  amount: number;
  paidAt: string;
  method: string | null;
  reference: string | null;
}

export interface Invoice {
  id: number;
  invoiceNumber: string;
  issuedAt: string;
  dueAt: string;
  currency: string;
  total: number;
  amountPaid: number;
  balance: number;
  overdue: boolean;
  status: "draft" | "unpaid" | "partial" | "paid" | "void";
  description: string | null;
  payments: InvoicePayment[];
}

export interface Overview {
  profile: StudentProfile;
  attendance: AttendanceSummary;
  tests: { averagePercentage: number; count: number; latest: TestResult | null };
  syllabus: {
    chapters: number;
    completed: number;
    inProgress: number;
    notStarted: number;
    overallCompletion: number;
  };
  dues: { currency: string; outstanding: number; overdue: number; openInvoices: number };
  notesCount: number;
}

export interface ScheduleItem {
  sessionId: number;
  batchId: number;
  batchName: string;
  subject: string;
  sessionDate: string;
  startTime: string | null;
  endTime: string | null;
  location: string | null;
  topicTitle: string | null;
  status: string;
  myAttendance: string | null;
}

export interface ClassDetail extends ScheduleItem {
  studentId: number;
  topicCompleted: boolean;
  note: string | null;
  attendanceNote: string | null;
}

export interface RequestRow {
  id: number;
  kind: "absence" | "backup";
  status: string;
  createdAt: string;
  fromDate: string | null;
  toDate: string | null;
  preferredDate: string | null;
  preferredTime: string | null;
  reason: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
}

export interface FeedItem {
  id: string;
  kind: "notice" | "class" | "fees" | "result";
  title: string;
  body: string;
  at: string;
  unread: boolean;
}

export type PaymentMethod = "bkash" | "nagad" | "bank" | "cash";

// ─── Reads ───────────────────────────────────────────────────────────────────

export function useOverview() {
  return useQuery<Overview>({
    queryKey: ["student-app", "overview"],
    queryFn: () => call<Overview>("/overview"),
  });
}

export function useSchedule(from: string, to: string) {
  return useQuery<{ from: string; to: string; classes: ScheduleItem[] }>({
    queryKey: ["student-app", "schedule", from, to],
    queryFn: () => call(`/schedule?from=${from}&to=${to}`),
  });
}

export function useClassDetail(sessionId: number | null) {
  return useQuery<ClassDetail>({
    queryKey: ["student-app", "class", sessionId],
    queryFn: () => call<ClassDetail>(`/classes/${sessionId}`),
    enabled: sessionId !== null && sessionId > 0,
  });
}

export function useAttendance(limit = 120) {
  return useQuery<{ records: AttendanceRecord[] }>({
    queryKey: ["student-app", "attendance", limit],
    queryFn: () => call(`/attendance?limit=${limit}`),
  });
}

export function useTests() {
  return useQuery<{ tests: TestResult[] }>({
    queryKey: ["student-app", "tests"],
    queryFn: () => call("/tests"),
  });
}

export function useSyllabus() {
  return useQuery<{ syllabus: SyllabusRow[] }>({
    queryKey: ["student-app", "syllabus"],
    queryFn: () => call("/syllabus"),
  });
}

export function useNotes() {
  return useQuery<{ notes: StudentNote[] }>({
    queryKey: ["student-app", "notes"],
    queryFn: () => call("/notes"),
  });
}

export function useInvoices() {
  return useQuery<{ invoices: Invoice[] }>({
    queryKey: ["student-app", "invoices"],
    queryFn: () => call("/invoices"),
  });
}

export function useRequests() {
  return useQuery<{ requests: RequestRow[] }>({
    queryKey: ["student-app", "requests"],
    queryFn: () => call("/requests"),
  });
}

export function useInbox() {
  return useQuery<{ items: FeedItem[] }>({
    queryKey: ["student-app", "inbox"],
    queryFn: () => call("/inbox"),
  });
}

// ─── Writes ──────────────────────────────────────────────────────────────────

export interface AbsencePayload {
  kind: "absence";
  batchId?: number | null;
  fromDate: string;
  toDate: string;
  reason: string;
}

export interface BackupPayload {
  kind: "backup";
  batchId?: number | null;
  missedDate: string;
  preferredDate: string;
  preferredTime?: string | null;
  reason: string;
}

export function useCreateRequest() {
  const qc = useQueryClient();
  return useMutation<RequestRow, StudentApiError, AbsencePayload | BackupPayload>({
    mutationFn: (payload) =>
      call<RequestRow>("/requests", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["student-app", "requests"] });
      void qc.invalidateQueries({ queryKey: ["student-app", "inbox"] });
    },
  });
}

export interface ClaimPayload {
  method: PaymentMethod;
  amount: number;
  reference?: string | null;
}

export function useClaimPayment(invoiceId: number) {
  const qc = useQueryClient();
  return useMutation<{ ok: true; claimId: number; status: string }, StudentApiError, ClaimPayload>({
    mutationFn: (payload) =>
      call(`/invoices/${invoiceId}/claim`, { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["student-app", "invoices"] });
      void qc.invalidateQueries({ queryKey: ["student-app", "overview"] });
      void qc.invalidateQueries({ queryKey: ["student-app", "inbox"] });
    },
  });
}

// ─── Academic pages: exam routine, marksheet, progress, faculty, questions ──

export type ExamState = "upcoming" | "today" | "graded" | "absent" | "awaiting_marks";

export interface ExamItem {
  testId: number;
  batchId: number;
  batchName: string;
  subject: string;
  title: string;
  testDate: string;
  maxMarks: number;
  topicTitle: string | null;
  myMarks: number | null;
  hasResult: boolean;
  daysUntil: number;
  state: ExamState;
  myPercentage: number | null;
}

export interface ExamRoutine {
  /** The Dhaka calendar day the server split upcoming/past against. */
  today: string;
  upcoming: ExamItem[];
  past: ExamItem[];
}

export interface MarksheetResult {
  id: number;
  subject: string;
  title: string;
  testDate: string;
  obtained: number;
  total: number;
  note: string | null;
  percentage: number;
  grade: string;
}

export interface SubjectSheet {
  subject: string;
  tests: number;
  obtained: number;
  total: number;
  percentage: number;
  grade: string;
  best: number;
  lowest: number;
  lastTestDate: string;
}

export interface Marksheet {
  overall: { tests: number; obtained: number; total: number; percentage: number; grade: string };
  subjects: SubjectSheet[];
  results: MarksheetResult[];
}

export type ProgressSignal = "on_track" | "watch" | "at_risk" | "no_data";

export interface SubjectProgress {
  subject: string;
  classes: number;
  present: number;
  absent: number;
  late: number;
  attendanceRate: number;
  tests: number;
  testPercentage: number | null;
  topics: number;
  topicsDone: number;
  syllabusPercentage: number;
  signal: ProgressSignal;
}

export interface ProgressReport {
  overall: Omit<SubjectProgress, "subject">;
  subjects: SubjectProgress[];
  strongest: string | null;
  needsAttention: string | null;
}

export interface FacultyBatch {
  batchId: number;
  name: string;
  subject: string;
  classDays: string[];
  startTime: string;
  endTime: string;
}

export interface FacultyMember {
  teacherId: number;
  name: string;
  subjects: string | null;
  phone: string | null;
  email: string | null;
  batches: FacultyBatch[];
}

export interface StudyQuestion {
  id: number;
  subject: string;
  body: string;
  status: "open" | "pending" | "closed";
  answer: string | null;
  askedAt: string;
  answeredAt: string | null;
}

export function useExamRoutine() {
  return useQuery<ExamRoutine>({
    queryKey: ["student-app", "exams"],
    queryFn: () => call("/exams"),
  });
}

export function useMarksheet() {
  return useQuery<Marksheet>({
    queryKey: ["student-app", "marksheet"],
    queryFn: () => call("/marksheet"),
  });
}

export function useProgressReport() {
  return useQuery<ProgressReport>({
    queryKey: ["student-app", "progress"],
    queryFn: () => call("/progress"),
  });
}

export function useFaculty() {
  return useQuery<{ faculty: FacultyMember[] }>({
    queryKey: ["student-app", "faculty"],
    queryFn: () => call("/faculty"),
  });
}

export function useQuestions() {
  return useQuery<{ questions: StudyQuestion[] }>({
    queryKey: ["student-app", "questions"],
    queryFn: () => call("/questions"),
  });
}

export interface StudyQuestionPayload {
  subject: string;
  body: string;
  batchId?: number | null;
}

export function useAskQuestion() {
  const qc = useQueryClient();
  return useMutation<StudyQuestion, StudentApiError, StudyQuestionPayload>({
    mutationFn: (payload) =>
      call<StudyQuestion>("/questions", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["student-app", "questions"] });
      void qc.invalidateQueries({ queryKey: ["student-app", "inbox"] });
    },
  });
}

// ─── Formatting helpers shared by the pages ──────────────────────────────────

export function money(amount: number, currency = "BDT"): string {
  const value = Number.isFinite(amount) ? amount : 0;
  const formatted = value.toLocaleString("en-US", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return currency === "BDT" ? `৳${formatted}` : `${currency} ${formatted}`;
}

/** "2026-12-10" -> "Thu, 10 Dec" (local, no timezone surprises). */
export function prettyDay(iso: string, opts?: { weekday?: boolean; year?: boolean }): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    weekday: opts?.weekday ? "short" : undefined,
    day: "2-digit",
    month: "short",
    year: opts?.year ? "numeric" : undefined,
  });
}

/** "16:00:00" -> "4:00 PM". Stored times are 24h strings from the console. */
export function prettyTime(value: string | null | undefined): string {
  if (!value) return "";
  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!match) return value;
  const h = Number(match[1]);
  const m = match[2];
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${m} ${suffix}`;
}

export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Minutes until a class today, negative once it started. Null when not today. */
export function minutesUntil(isoDate: string, startTime: string | null): number | null {
  if (!startTime || isoDate.slice(0, 10) !== todayIso()) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(startTime);
  if (!match) return null;
  const start = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  start.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return Math.round((start.getTime() - Date.now()) / 60_000);
}

export function relativeMinutes(minutes: number): string {
  if (minutes < 0) return "started";
  if (minutes === 0) return "starts now";
  if (minutes < 60) return `starts in ${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `starts in ${h}h` : `starts in ${h}h ${m}m`;
}
