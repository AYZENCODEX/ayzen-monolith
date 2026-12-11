/**
 * portal-authz.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure authorization + shaping rules for the Okass student portal.
 *
 * Nothing in here touches the database or Express, so it can be unit tested
 * with `node --test` anywhere. The route layer (routes/student-portal.ts) is
 * only allowed to hand rows to these functions with the student id it resolved
 * server-side from the authenticated session — never with an id that came from
 * the client.
 *
 * Two invariants live here:
 *   1. A student scope is exactly one student id. Any other id is a denial,
 *      not a "filter" (assertOwnStudentScope throws instead of returning []).
 *   2. A teacher note is private unless it was explicitly published to the
 *      student. Private notes are dropped *and* their body is never copied
 *      into the response shape, so a serialization bug cannot leak one.
 */

import { dueDateIso, isOverdue, todayInDhaka } from "@ayzen/coaching-core";

export type NoteVisibility = "private" | "student";

export interface TeacherNoteRecord {
  id: number;
  studentId: number;
  teacherUserId: number | null;
  subject: string | null;
  title: string;
  body: string;
  visibility: NoteVisibility;
  createdAt: string | Date;
}

/** Note shape that is safe to return to a student. No teacher user id, no
 *  private-note fields, no student id (the caller already knows it is them). */
export interface StudentVisibleNote {
  id: number;
  subject: string | null;
  title: string;
  body: string;
  author: string;
  publishedAt: string;
}

export class PortalAccessError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status = 403, message?: string) {
    super(message ?? code);
    this.name = "PortalAccessError";
    this.code = code;
    this.status = status;
  }
}

/**
 * The single scope check every student-facing read must pass. `resourceStudentId`
 * is whatever the data layer produced; if it is not the caller's own id we throw
 * (403) rather than silently returning an empty list, so a leaked row is loud in
 * logs and tests instead of invisible in the UI.
 */
export function assertOwnStudentScope(
  requestingStudentId: number,
  resourceStudentId: number,
): true {
  if (!Number.isInteger(requestingStudentId) || requestingStudentId <= 0) {
    throw new PortalAccessError("invalid_student_scope");
  }
  if (!Number.isInteger(resourceStudentId) || resourceStudentId !== requestingStudentId) {
    throw new PortalAccessError("cross_student_access_denied");
  }
  return true;
}

/** True only when a note row belongs to `studentId` AND was published to students. */
export function isNoteVisibleToStudent(note: TeacherNoteRecord, studentId: number): boolean {
  return note.studentId === studentId && note.visibility === "student";
}

/**
 * Projects teacher notes into the student-safe shape.
 *
 * - notes for another student are dropped (defence in depth: the SQL already
 *   filters by student_id)
 * - notes still marked `private` are dropped
 * - teacherUserId is never copied out; the student sees a generic author label
 * - timestamps are normalised to ISO strings so the response contract is stable
 */
export function toStudentVisibleNotes(
  notes: readonly TeacherNoteRecord[],
  studentId: number,
  authorLabel = "Your teacher",
): StudentVisibleNote[] {
  const out: StudentVisibleNote[] = [];
  for (const note of notes) {
    if (!isNoteVisibleToStudent(note, studentId)) continue;
    out.push({
      id: note.id,
      subject: note.subject ?? null,
      title: note.title,
      body: note.body,
      author: authorLabel,
      publishedAt: new Date(note.createdAt).toISOString(),
    });
  }
  return out.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export interface AttendanceRecord {
  id: number;
  studentId: number;
  classDate: string | Date;
  subject: string | null;
  status: AttendanceStatus;
  remarks: string | null;
}

export interface AttendanceSummary {
  totalClasses: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  /** present + late (a late student did attend) over all logged classes. */
  attendanceRate: number;
  /** Raw absent count, the number a guardian actually asks about. */
  absenceCount: number;
}

export function summarizeAttendance(rows: readonly AttendanceRecord[]): AttendanceSummary {
  const summary: AttendanceSummary = {
    totalClasses: rows.length,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    attendanceRate: 0,
    absenceCount: 0,
  };
  for (const row of rows) {
    if (row.status === "present") summary.present += 1;
    else if (row.status === "absent") summary.absent += 1;
    else if (row.status === "late") summary.late += 1;
    else if (row.status === "excused") summary.excused += 1;
  }
  summary.absenceCount = summary.absent;
  summary.attendanceRate =
    rows.length === 0
      ? 0
      : Math.round(((summary.present + summary.late) / rows.length) * 1000) / 10;
  return summary;
}

export interface TestRecord {
  id: number;
  studentId: number;
  subject: string | null;
  title: string;
  testDate: string | Date;
  marksObtained: number;
  marksTotal: number;
  teacherRemarks: string | null;
}

export interface TestWithPercentage extends Omit<TestRecord, "testDate"> {
  testDate: string;
  percentage: number;
}

/** Adds a per-test percentage, guarding against a zero total. */
export function shapeTests(rows: readonly TestRecord[]): TestWithPercentage[] {
  return rows.map((row) => ({
    id: row.id,
    studentId: row.studentId,
    subject: row.subject ?? null,
    title: row.title,
    testDate: new Date(row.testDate).toISOString().slice(0, 10),
    marksObtained: Number(row.marksObtained),
    marksTotal: Number(row.marksTotal),
    teacherRemarks: row.teacherRemarks ?? null,
    percentage:
      Number(row.marksTotal) > 0
        ? Math.round((Number(row.marksObtained) / Number(row.marksTotal)) * 1000) / 10
        : 0,
  }));
}

/** Marks-weighted average across tests (a 100-mark paper counts more than a 20). */
export function averageTestPercentage(rows: readonly TestRecord[]): number {
  let obtained = 0;
  let total = 0;
  for (const row of rows) {
    const t = Number(row.marksTotal);
    if (!Number.isFinite(t) || t <= 0) continue;
    obtained += Number(row.marksObtained);
    total += t;
  }
  if (total <= 0) return 0;
  return Math.round((obtained / total) * 1000) / 10;
}

export interface SyllabusRow {
  id: number;
  studentId: number;
  subject: string;
  chapter: string;
  status: "not_started" | "in_progress" | "completed";
  completionPct: number;
  updatedAt: string | Date;
}

export interface SyllabusSummary {
  chapters: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  overallCompletion: number;
}

export function summarizeSyllabus(rows: readonly SyllabusRow[]): SyllabusSummary {
  let completed = 0;
  let inProgress = 0;
  let notStarted = 0;
  let pctSum = 0;
  for (const row of rows) {
    if (row.status === "completed") completed += 1;
    else if (row.status === "in_progress") inProgress += 1;
    else notStarted += 1;
    const pct = Number(row.completionPct);
    pctSum += Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0;
  }
  return {
    chapters: rows.length,
    completed,
    inProgress,
    notStarted,
    overallCompletion: rows.length === 0 ? 0 : Math.round((pctSum / rows.length) * 10) / 10,
  };
}

export interface InvoiceRecord {
  id: number;
  invoiceNumber: string;
  issuedAt: string | Date;
  dueAt: string | Date;
  currency: string;
  total: number;
  amountPaid: number;
  status: "draft" | "unpaid" | "partial" | "paid" | "void";
  description: string | null;
}

export interface ShapedInvoice extends Omit<InvoiceRecord, "issuedAt" | "dueAt"> {
  issuedAt: string;
  dueAt: string;
  balance: number;
  overdue: boolean;
}

/** Balance is computed from the paid amount, never trusted from the row's
 *  status column alone (a stale status must not hide money still owed). */
export function shapeInvoice(invoice: InvoiceRecord, today: Date | string = new Date()): ShapedInvoice {
  const total = Number(invoice.total) || 0;
  const paid = Math.min(Number(invoice.amountPaid) || 0, total);
  const balance = Math.round((total - paid) * 100) / 100;
  // `due_at` is a DATE, not an instant. Comparing it as UTC midnight against the current clock made an invoice due
  // TODAY read as overdue for the whole Dhaka morning (00:00Z is already past). Compare calendar dates in the
  // business timezone instead: due today is due, and it turns overdue the next local day.
  const dueIso = dueDateIso(invoice.dueAt);
  const todayIso = dueDateIso(today instanceof Date ? todayInDhaka(today) : today);
  const overdue = balance > 0 && invoice.status !== "void" && invoice.status !== "draft" && isOverdue(dueIso, todayIso);
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    issuedAt: new Date(invoice.issuedAt).toISOString().slice(0, 10),
    dueAt: dueIso,
    currency: invoice.currency || "BDT",
    total,
    amountPaid: paid,
    status: invoice.status,
    description: invoice.description ?? null,
    balance,
    overdue,
  };
}

export interface DuesSummary {
  currency: string;
  outstanding: number;
  overdue: number;
  openInvoices: number;
}

/** Total still owed across invoices. Draft and void invoices are excluded,
 *  so an accountant's unfinished draft never shows up as a student's due. */
export function summarizeDues(invoices: readonly InvoiceRecord[], today = new Date()): DuesSummary {
  const shaped = invoices
    .filter((inv) => inv.status !== "draft" && inv.status !== "void")
    .map((inv) => shapeInvoice(inv, today));
  return {
    currency: shaped[0]?.currency ?? "BDT",
    outstanding: Math.round(shaped.reduce((sum, inv) => sum + Math.max(0, inv.balance), 0) * 100) / 100,
    overdue: Math.round(shaped.filter((inv) => inv.overdue).reduce((sum, inv) => sum + inv.balance, 0) * 100) / 100,
    openInvoices: shaped.filter((inv) => inv.balance > 0).length,
  };
}
