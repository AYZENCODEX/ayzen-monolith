/**
 * portal-service.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Read model for the Okass student portal.
 *
 * This reads the SAME coaching_* tables the Okass console writes (workspaces,
 * students, enrollments, class sessions, attendance, topics, tests, notes,
 * invoices, payments). The portal is a second view over that data, not a second
 * copy of it: a mark a teacher records in the console is the mark the student
 * sees here, with no sync step and no duplicated schema.
 *
 * Every function takes an explicit `studentId` that the route layer resolved
 * from the authenticated user (`coaching_students.portal_user_id`). There is no
 * code path that accepts a student id from the request, which is what makes the
 * portal least-privilege: the only way to read another student's rows is to
 * steal their session.
 *
 * Teacher notes are filtered in SQL *and* again in portal-authz, and the
 * student_notes query only ever selects student-visible rows.
 */

import { db } from "@workspace/db";
import { sql, type SQL } from "drizzle-orm";
import {
  type AttendanceRecord,
  type AttendanceSummary,
  type InvoiceRecord,
  type SyllabusRow,
  type TeacherNoteRecord,
  type TestRecord,
  averageTestPercentage,
  shapeInvoice,
  shapeTests,
  summarizeAttendance,
  summarizeDues,
  summarizeSyllabus,
  toStudentVisibleNotes,
} from "./portal-authz";

async function rows<T>(query: SQL): Promise<T[]> {
  const result = (await db.execute(query)) as unknown as { rows: T[] };
  return result.rows ?? [];
}

/** The console has no student code column; the portal shows a stable label
 *  derived from the primary key so a guardian can quote it on the phone. */
export function studentCodeFor(studentId: number): string {
  return `STU-${String(studentId).padStart(4, "0")}`;
}

export interface StudentIdentity {
  studentId: number;
  studentCode: string;
  fullName: string;
  guardianName: string | null;
  guardianPhone: string | null;
  batchName: string | null;
  programName: string | null;
  enrolledOn: string | null;
  isActive: boolean;
}

interface StudentRow {
  id: number;
  full_name: string;
  workspace_name: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  batch_names: string | null;
  enrolled_on: string | null;
  active_batches: string;
}

/**
 * Resolves the single student record linked to an AYZEN user id.
 * Returns null when the account is not a student (the route turns that into a
 * 403 "no_student_record", never into a broader admin view).
 */
export async function findStudentForUser(userId: number): Promise<StudentIdentity | null> {
  if (!Number.isInteger(userId) || userId <= 0) return null;
  const found = await rows<StudentRow>(sql`
    SELECT s.id,
           s.full_name,
           w.name AS workspace_name,
           (SELECT g.name FROM coaching_guardians g
             WHERE g.student_id = s.id
             ORDER BY CASE g.relation WHEN 'father' THEN 1 WHEN 'mother' THEN 2 ELSE 3 END, g.id
             LIMIT 1) AS guardian_name,
           (SELECT g.phone FROM coaching_guardians g
             WHERE g.student_id = s.id
             ORDER BY CASE g.relation WHEN 'father' THEN 1 WHEN 'mother' THEN 2 ELSE 3 END, g.id
             LIMIT 1) AS guardian_phone,
           (SELECT string_agg(DISTINCT b.name, ', ' ORDER BY b.name)
              FROM coaching_enrollments e
              JOIN coaching_batches b ON b.id = e.batch_id
             WHERE e.student_id = s.id AND e.status = 'active') AS batch_names,
           (SELECT MIN(e.joined_at)::text FROM coaching_enrollments e WHERE e.student_id = s.id) AS enrolled_on,
           (SELECT COUNT(*)::text FROM coaching_enrollments e
             WHERE e.student_id = s.id AND e.status = 'active') AS active_batches
      FROM coaching_students s
      JOIN coaching_workspaces w ON w.id = s.workspace_id
     WHERE s.portal_user_id = ${userId}
     LIMIT 2
  `);
  if (found.length !== 1) return null; // unlinked, or a data error we refuse to guess about
  const row = found[0];
  return {
    studentId: row.id,
    studentCode: studentCodeFor(row.id),
    fullName: row.full_name,
    guardianName: row.guardian_name,
    guardianPhone: row.guardian_phone,
    batchName: row.batch_names,
    programName: row.workspace_name,
    enrolledOn: row.enrolled_on ? String(row.enrolled_on).slice(0, 10) : null,
    isActive: Number(row.active_batches ?? 0) > 0,
  };
}

interface AttendanceDbRow {
  id: number;
  student_id: number;
  class_date: string;
  subject: string | null;
  status: AttendanceRecord["status"];
  minutes_late: number | null;
  note: string | null;
}

export async function listAttendance(studentId: number, limit = 200): Promise<AttendanceRecord[]> {
  const capped = Math.min(Math.max(limit, 1), 500);
  const data = await rows<AttendanceDbRow>(sql`
    SELECT a.id,
           a.student_id,
           cs.session_date::text AS class_date,
           b.subject,
           a.status,
           a.minutes_late,
           cs.note
      FROM coaching_attendance a
      JOIN coaching_class_sessions cs ON cs.id = a.session_id
      JOIN coaching_batches b ON b.id = cs.batch_id
     WHERE a.student_id = ${studentId}
       AND cs.status <> 'cancelled'
     ORDER BY cs.session_date DESC, a.id DESC
     LIMIT ${capped}
  `);
  return data.map((row) => ({
    id: row.id,
    studentId: row.student_id,
    classDate: String(row.class_date).slice(0, 10),
    subject: row.subject,
    status: row.status,
    remarks: row.minutes_late ? `${row.minutes_late} min late` : row.note,
  }));
}

interface TestDbRow {
  id: number;
  student_id: number;
  subject: string | null;
  title: string;
  test_date: string;
  marks_obtained: string | number;
  marks_total: string | number;
  teacher_remarks: string | null;
}

/** Only graded rows: an ungraded (marks IS NULL) result is not a 0. */
async function rawTests(studentId: number): Promise<TestRecord[]> {
  const data = await rows<TestDbRow>(sql`
    SELECT r.id,
           r.student_id,
           b.subject,
           t.title,
           t.test_date,
           r.marks AS marks_obtained,
           t.max_marks AS marks_total,
           r.note AS teacher_remarks
      FROM coaching_test_results r
      JOIN coaching_tests t ON t.id = r.test_id
      JOIN coaching_batches b ON b.id = t.batch_id
     WHERE r.student_id = ${studentId}
       AND r.marks IS NOT NULL
     ORDER BY t.test_date DESC, r.id DESC
  `);
  return data.map((row) => ({
    id: row.id,
    studentId: row.student_id,
    subject: row.subject,
    title: row.title,
    testDate: String(row.test_date).slice(0, 10),
    marksObtained: Number(row.marks_obtained),
    marksTotal: Number(row.marks_total),
    teacherRemarks: row.teacher_remarks,
  }));
}

export async function listTests(studentId: number) {
  const data = await rawTests(studentId);
  return shapeTests(data);
}

interface SyllabusDbRow {
  id: number;
  subject: string;
  chapter: string;
  status: "pending" | "in_progress" | "done";
  updated_at: string;
}

/**
 * Syllabus for the batches the student is currently enrolled in. The console
 * tracks topics per batch with a three-state status; the portal presents the
 * same rows, with a percentage derived from the status (done = 100, in progress
 * = half) because the console does not store a per-topic percentage.
 */
export async function listSyllabus(studentId: number): Promise<SyllabusRow[]> {
  const data = await rows<SyllabusDbRow>(sql`
    SELECT tp.id,
           b.subject,
           tp.title AS chapter,
           tp.status,
           tp.updated_at::text AS updated_at
      FROM coaching_batch_topics tp
      JOIN coaching_batches b ON b.id = tp.batch_id
      JOIN coaching_enrollments e
        ON e.batch_id = tp.batch_id
       AND e.student_id = ${studentId}
       AND e.status = 'active'
     ORDER BY b.subject ASC, tp.position ASC, tp.id ASC
  `);
  return data.map((row) => ({
    id: row.id,
    studentId,
    subject: row.subject,
    chapter: row.chapter,
    status:
      row.status === "done" ? "completed" : row.status === "in_progress" ? "in_progress" : "not_started",
    completionPct: row.status === "done" ? 100 : row.status === "in_progress" ? 50 : 0,
    updatedAt: row.updated_at,
  }));
}

interface NoteDbRow {
  id: number;
  student_id: number;
  teacher_user_id: number | null;
  subject: string | null;
  title: string | null;
  body: string;
  visibility: TeacherNoteRecord["visibility"];
  created_at: string;
}

/** A short heading for a note the teacher wrote without a title. */
function deriveNoteTitle(body: string): string {
  const firstLine = body.split(/\r?\n/, 1)[0]?.trim() ?? "";
  if (!firstLine) return "Note from your teacher";
  return firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;
}

/** Student-safe notes: published only, own student only, no teacher id. */
export async function listStudentNotes(studentId: number) {
  const data = await rows<NoteDbRow>(sql`
    SELECT id, student_id, author_user_id AS teacher_user_id, NULL::text AS subject,
           title, body, visibility, created_at::text AS created_at
      FROM coaching_notes
     WHERE student_id = ${studentId}
       AND visibility = 'student'
     ORDER BY created_at DESC
     LIMIT 100
  `);
  return toStudentVisibleNotes(
    data.map((row) => ({
      id: row.id,
      studentId: row.student_id,
      teacherUserId: row.teacher_user_id,
      subject: row.subject,
      title: row.title?.trim() || deriveNoteTitle(row.body),
      body: row.body,
      visibility: row.visibility,
      createdAt: row.created_at,
    })),
    studentId,
  );
}

interface InvoiceDbRow {
  id: number;
  student_id: number;
  period: string;
  batch_name: string | null;
  issued_at: string;
  due_at: string;
  total: string | number;
  amount_paid: string | number;
  status: "pending" | "claimed" | "paid" | "rejected" | "void";
  description: string | null;
}

interface PaymentDbRow {
  id: number;
  invoice_id: number;
  amount: string | number;
  paid_at: string;
  method: string | null;
  reference: string | null;
}

/** The console stores pending/claimed/rejected; the portal speaks the same
 *  money language a guardian does (unpaid / partial / paid / void). */
function portalInvoiceStatus(status: InvoiceDbRow["status"]): InvoiceRecord["status"] {
  if (status === "paid") return "paid";
  if (status === "void") return "void";
  return "unpaid";
}

async function rawInvoices(studentId: number): Promise<InvoiceRecord[]> {
  const data = await rows<InvoiceDbRow>(sql`
    SELECT i.id,
           i.student_id,
           i.period,
           b.name AS batch_name,
           i.created_at::text AS issued_at,
           i.due_at::text AS due_at,
           i.amount AS total,
           COALESCE((
             SELECT SUM(p.amount) FROM coaching_payments p
              WHERE p.invoice_id = i.id AND p.status = 'verified'
           ), 0) AS amount_paid,
           i.status,
           NULL::text AS description
      FROM coaching_invoices i
      LEFT JOIN coaching_batches b ON b.id = i.batch_id
     WHERE i.student_id = ${studentId}
     ORDER BY i.due_at DESC, i.id DESC
  `);
  return data.map((row) => ({
    id: row.id,
    // The console has no invoice number; this one is stable and readable.
    invoiceNumber: `INV-${row.period}-${String(row.id).padStart(4, "0")}`,
    issuedAt: String(row.issued_at).slice(0, 10),
    dueAt: String(row.due_at).slice(0, 10),
    currency: "BDT",
    total: Number(row.total),
    amountPaid: Number(row.amount_paid),
    status: portalInvoiceStatus(row.status),
    description: row.batch_name ? `${row.batch_name} · ${row.period}` : row.period,
  }));
}

export async function listInvoices(studentId: number) {
  const invoices = await rawInvoices(studentId);
  const payments = await rows<PaymentDbRow>(sql`
    SELECT p.id,
           p.invoice_id,
           p.amount,
           COALESCE(p.verified_at, p.claimed_at)::text AS paid_at,
           p.method,
           COALESCE(p.gateway_ref, p.note) AS reference
      FROM coaching_payments p
      JOIN coaching_invoices i ON i.id = p.invoice_id
     WHERE i.student_id = ${studentId}
       AND p.status = 'verified'
     ORDER BY COALESCE(p.verified_at, p.claimed_at) DESC, p.id DESC
  `);
  return invoices.map((invoice) => ({
    ...shapeInvoice(invoice),
    payments: payments
      .filter((p) => Number(p.invoice_id) === invoice.id)
      .map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        paidAt: String(p.paid_at).slice(0, 10),
        method: p.method,
        reference: p.reference,
      })),
  }));
}

export interface PortalOverview {
  profile: StudentIdentity;
  attendance: AttendanceSummary;
  tests: { averagePercentage: number; count: number; latest: ReturnType<typeof shapeTests>[number] | null };
  syllabus: ReturnType<typeof summarizeSyllabus>;
  dues: ReturnType<typeof summarizeDues>;
  notesCount: number;
}

/** One round trip for the portal's KPI strip. Each read is scoped by the same
 *  resolved student id, so a stale/other id cannot sneak into a sub-query. */
export async function buildOverview(identity: StudentIdentity): Promise<PortalOverview> {
  const [attendanceRows, testRows, syllabusRows, invoiceRows, noteCount] = await Promise.all([
    listAttendance(identity.studentId, 500),
    rawTests(identity.studentId),
    listSyllabus(identity.studentId),
    rawInvoices(identity.studentId),
    rows<{ count: string }>(sql`
      SELECT COUNT(*)::text AS count
        FROM coaching_notes
       WHERE student_id = ${identity.studentId}
         AND visibility = 'student'
    `),
  ]);

  const shaped = shapeTests(testRows);
  return {
    profile: identity,
    attendance: summarizeAttendance(attendanceRows),
    tests: {
      averagePercentage: averageTestPercentage(testRows),
      count: testRows.length,
      latest: shaped[0] ?? null,
    },
    syllabus: summarizeSyllabus(syllabusRows),
    dues: summarizeDues(invoiceRows),
    notesCount: Number(noteCount[0]?.count ?? 0),
  };
}

// ── Teacher / office side (only reachable behind the caller's coaching workspace) ──

export interface TeacherStudentRow {
  studentId: number;
  studentCode: string;
  fullName: string;
  batchName: string | null;
  portalLinked: boolean;
}

/** The office's linking list: every student in MY workspace, with whether they
 *  can already sign in to the portal. `workspaceId` is required (not optional,
 *  not defaulted) so there is no call shape that can ask for every tenant —
 *  before this the query had no WHERE at all and answered any caller with the
 *  first 500 students across every coaching centre. */
export async function listStudentsForTeacher(workspaceId: number, limit = 200): Promise<TeacherStudentRow[]> {
  const data = await rows<{
    id: number;
    full_name: string;
    batch_names: string | null;
    portal_user_id: number | null;
  }>(sql`
    SELECT s.id,
           s.full_name,
           (SELECT string_agg(DISTINCT b.name, ', ' ORDER BY b.name)
              FROM coaching_enrollments e
              JOIN coaching_batches b ON b.id = e.batch_id
             WHERE e.student_id = s.id AND e.status = 'active'
               AND e.workspace_id = ${workspaceId} AND b.workspace_id = ${workspaceId}) AS batch_names,
           s.portal_user_id
      FROM coaching_students s
     WHERE s.workspace_id = ${workspaceId}
     ORDER BY s.full_name ASC
     LIMIT ${Math.min(Math.max(limit, 1), 500)}
  `);
  return data.map((row) => ({
    studentId: row.id,
    studentCode: studentCodeFor(row.id),
    fullName: row.full_name,
    batchName: row.batch_names,
    portalLinked: row.portal_user_id !== null,
  }));
}

/** Does this student exist *inside my workspace*? Never answer for a bare id:
 *  the caller passes the workspace it resolved from its own session, so a
 *  foreign id is indistinguishable from a missing one. */
export async function studentExists(studentId: number, workspaceId: number): Promise<boolean> {
  const data = await rows<{ id: number }>(sql`
    SELECT id FROM coaching_students WHERE id = ${studentId} AND workspace_id = ${workspaceId} LIMIT 1
  `);
  return data.length === 1;
}

export async function createTeacherNote(input: {
  workspaceId: number;
  studentId: number;
  teacherUserId: number;
  subject: string | null;
  title: string;
  body: string;
  visibility: "private" | "student";
}): Promise<{ id: number; visibility: string }> {
  const data = await rows<{ id: number; visibility: string }>(sql`
    INSERT INTO coaching_notes (workspace_id, student_id, title, body, pinned, author_user_id, visibility)
    SELECT s.workspace_id, s.id, ${input.title}, ${input.body}, 'no', ${input.teacherUserId}, ${input.visibility}
      FROM coaching_students s
     WHERE s.id = ${input.studentId} AND s.workspace_id = ${input.workspaceId}
    RETURNING id, visibility
  `);
  return data[0];
}

/** Links an AYZEN account to a student record. The unique index on
 *  portal_user_id is what stops one account from owning two students; the
 *  workspace predicate is what stops a caller rebinding a student that belongs
 *  to another coaching centre (the old UPDATE matched on `id` alone). */
export async function linkStudentToUser(
  studentId: number,
  userId: number | null,
  workspaceId: number,
): Promise<{ studentId: number; portalUserId: number | null } | null> {
  const data = await rows<{ id: number; portal_user_id: number | null }>(sql`
    UPDATE coaching_students
       SET portal_user_id = ${userId},
           updated_at = NOW()
     WHERE id = ${studentId} AND workspace_id = ${workspaceId}
    RETURNING id, portal_user_id
  `);
  if (data.length !== 1) return null;
  return { studentId: data[0].id, portalUserId: data[0].portal_user_id };
}

export async function userExists(userId: number): Promise<boolean> {
  const data = await rows<{ id: number }>(sql`SELECT id FROM users WHERE id = ${userId} LIMIT 1`);
  return data.length === 1;
}
