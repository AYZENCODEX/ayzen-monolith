/**
 * portal-authz.test.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Authorization and data-visibility tests for the Okass student portal.
 *
 * These are pure unit tests (node --test, no DB), which is the point: the rules
 * that stop a student reading another student's data, or a teacher's private
 * notes, live in portal-authz.ts and are provable without a database.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PortalAccessError,
  assertOwnStudentScope,
  averageTestPercentage,
  isNoteVisibleToStudent,
  shapeInvoice,
  shapeTests,
  summarizeAttendance,
  summarizeDues,
  summarizeSyllabus,
  toStudentVisibleNotes,
  type AttendanceRecord,
  type InvoiceRecord,
  type TeacherNoteRecord,
  type TestRecord,
} from "./portal-authz";

// ── Fixtures ────────────────────────────────────────────────────────────────

const note = (over: Partial<TeacherNoteRecord>): TeacherNoteRecord => ({
  id: 1,
  studentId: 7,
  teacherUserId: 42,
  subject: "Math",
  title: "Weekly feedback",
  body: "Good progress on algebra.",
  visibility: "student",
  createdAt: "2026-11-20T10:00:00.000Z",
  ...over,
});

const attendance = (over: Partial<AttendanceRecord>): AttendanceRecord => ({
  id: 1,
  studentId: 7,
  classDate: "2026-11-20",
  subject: "Math",
  status: "present",
  remarks: null,
  ...over,
});

const test = (over: Partial<TestRecord>): TestRecord => ({
  id: 1,
  studentId: 7,
  subject: "Math",
  title: "Chapter 3 quiz",
  testDate: "2026-11-18",
  marksObtained: 18,
  marksTotal: 20,
  teacherRemarks: null,
  ...over,
});

const invoice = (over: Partial<InvoiceRecord>): InvoiceRecord => ({
  id: 1,
  invoiceNumber: "OK-2026-001",
  issuedAt: "2026-11-01",
  dueAt: "2026-11-15",
  currency: "BDT",
  total: 5000,
  amountPaid: 0,
  status: "unpaid",
  description: "Monthly coaching fee",
  ...over,
});

// ── Student scope ───────────────────────────────────────────────────────────

describe("assertOwnStudentScope", () => {
  it("accepts the caller's own student id", () => {
    assert.equal(assertOwnStudentScope(7, 7), true);
  });

  it("throws on another student's id instead of returning an empty result", () => {
    assert.throws(() => assertOwnStudentScope(7, 8), (err: unknown) => {
      assert.ok(err instanceof PortalAccessError);
      assert.equal(err.code, "cross_student_access_denied");
      assert.equal(err.status, 403);
      return true;
    });
  });

  it("throws on non-integer / non-positive ids", () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      assert.throws(() => assertOwnStudentScope(bad, bad), PortalAccessError);
    }
    assert.throws(() => assertOwnStudentScope(7, Number.NaN), PortalAccessError);
  });
});

// ── Teacher notes ───────────────────────────────────────────────────────────

describe("teacher note visibility", () => {
  it("publishes a note that is explicitly student-visible", () => {
    assert.equal(isNoteVisibleToStudent(note({}), 7), true);
  });

  it("hides a private note", () => {
    assert.equal(isNoteVisibleToStudent(note({ visibility: "private" }), 7), false);
  });

  it("hides another student's published note", () => {
    assert.equal(isNoteVisibleToStudent(note({ studentId: 8 }), 7), false);
  });

  it("drops private notes and other students' notes from the payload", () => {
    const rows = [
      note({ id: 1, visibility: "student" }),
      note({ id: 2, visibility: "private", title: "Teacher-only concern", body: "Parent meeting needed" }),
      note({ id: 3, studentId: 8, visibility: "student", title: "Other student", body: "not yours" }),
    ];
    const visible = toStudentVisibleNotes(rows, 7);
    assert.deepEqual(visible.map((n) => n.id), [1]);
    // The private body must not survive anywhere in the serialized payload.
    assert.equal(JSON.stringify(visible).includes("Parent meeting needed"), false);
    assert.equal(JSON.stringify(visible).includes("not yours"), false);
  });

  it("never exposes the teacher's user id", () => {
    const visible = toStudentVisibleNotes([note({})], 7);
    assert.equal("teacherUserId" in visible[0], false);
    assert.equal(JSON.stringify(visible).includes('"teacherUserId"'), false);
    assert.equal(visible[0].author, "Your teacher");
  });

  it("sorts newest first and normalises timestamps", () => {
    const visible = toStudentVisibleNotes(
      [
        note({ id: 1, createdAt: "2026-11-01T00:00:00.000Z" }),
        note({ id: 2, createdAt: "2026-11-20T00:00:00.000Z" }),
      ],
      7,
    );
    assert.deepEqual(visible.map((n) => n.id), [2, 1]);
    assert.equal(visible[0].publishedAt, "2026-11-20T00:00:00.000Z");
  });
});

// ── Attendance ──────────────────────────────────────────────────────────────

describe("summarizeAttendance", () => {
  it("counts each status and reports absences separately from the rate", () => {
    const summary = summarizeAttendance([
      attendance({ id: 1, status: "present" }),
      attendance({ id: 2, status: "present" }),
      attendance({ id: 3, status: "late" }),
      attendance({ id: 4, status: "absent" }),
      attendance({ id: 5, status: "excused" }),
    ]);
    assert.equal(summary.totalClasses, 5);
    assert.equal(summary.present, 2);
    assert.equal(summary.late, 1);
    assert.equal(summary.absent, 1);
    assert.equal(summary.excused, 1);
    assert.equal(summary.absenceCount, 1);
    assert.equal(summary.attendanceRate, 60); // (2 present + 1 late) / 5
  });

  it("returns a zero rate for an empty record instead of NaN", () => {
    const summary = summarizeAttendance([]);
    assert.equal(summary.attendanceRate, 0);
    assert.equal(summary.totalClasses, 0);
  });
});

// ── Tests ───────────────────────────────────────────────────────────────────

describe("test results", () => {
  it("adds a percentage per test and survives a zero total", () => {
    const shaped = shapeTests([test({ marksObtained: 18, marksTotal: 20 }), test({ id: 2, marksObtained: 0, marksTotal: 0 })]);
    assert.equal(shaped[0].percentage, 90);
    assert.equal(shaped[1].percentage, 0);
    assert.equal(Number.isNaN(shaped[1].percentage), false);
  });

  it("weights the average by marks, not by test count", () => {
    const avg = averageTestPercentage([
      test({ id: 1, marksObtained: 10, marksTotal: 10 }), // small paper, 100%
      test({ id: 2, marksObtained: 50, marksTotal: 100 }), // big paper, 50%
    ]);
    // (60/110) = 54.5, not the 75 an unweighted mean would give
    assert.equal(avg, 54.5);
  });

  it("returns 0 when there are no marks totals", () => {
    assert.equal(averageTestPercentage([]), 0);
    assert.equal(averageTestPercentage([test({ marksTotal: 0 })]), 0);
  });
});

// ── Syllabus ────────────────────────────────────────────────────────────────

describe("summarizeSyllabus", () => {
  it("counts statuses and averages completion", () => {
    const summary = summarizeSyllabus([
      { id: 1, studentId: 7, subject: "Math", chapter: "Ch 1", status: "completed", completionPct: 100, updatedAt: "2026-11-01" },
      { id: 2, studentId: 7, subject: "Math", chapter: "Ch 2", status: "in_progress", completionPct: 50, updatedAt: "2026-11-02" },
      { id: 3, studentId: 7, subject: "Math", chapter: "Ch 3", status: "not_started", completionPct: 0, updatedAt: "2026-11-03" },
    ]);
    assert.deepEqual(summary, {
      chapters: 3,
      completed: 1,
      inProgress: 1,
      notStarted: 1,
      overallCompletion: 50,
    });
  });
});

// ── Money ───────────────────────────────────────────────────────────────────

describe("invoices and dues", () => {
  const today = new Date("2026-12-05T00:00:00.000Z");

  it("computes balance from total minus paid, not from the status column", () => {
    // status says paid, but only 3000 of 5000 was actually paid
    const shaped = shapeInvoice(invoice({ status: "paid", amountPaid: 3000 }), today);
    assert.equal(shaped.balance, 2000);
  });

  it("flags an unpaid invoice past its due date as overdue", () => {
    const shaped = shapeInvoice(invoice({ dueAt: "2026-11-15" }), today);
    assert.equal(shaped.overdue, true);
  });

  it("does not flag an invoice as overdue on its due date, even early in the Dhaka morning", () => {
    // 09:00 in Dhaka on the 5th is 03:00Z: the due date's UTC midnight is already in the past, but the local
    // calendar date is still the due date, so the student is not late yet.
    const morning = new Date("2026-12-05T03:00:00.000Z");
    const dueToday = shapeInvoice(invoice({ dueAt: "2026-12-05" }), morning);
    assert.equal(dueToday.overdue, false);
    assert.equal(dueToday.dueAt, "2026-12-05");
    // ...and it turns overdue the next local day.
    const tomorrow = new Date("2026-12-06T03:00:00.000Z");
    assert.equal(shapeInvoice(invoice({ dueAt: "2026-12-05" }), tomorrow).overdue, true);
  });

  it("keeps a date-only due date on the same calendar day when the driver returns a Date", () => {
    const shaped = shapeInvoice(invoice({ dueAt: new Date("2026-12-05T00:00:00.000Z") }), today);
    assert.equal(shaped.dueAt, "2026-12-05");
  });

  it("accepts a today string from the caller", () => {
    const shaped = shapeInvoice(invoice({ dueAt: "2026-12-04" }), "2026-12-05");
    assert.equal(shaped.overdue, true);
    assert.equal(shapeInvoice(invoice({ dueAt: "2026-12-05" }), "2026-12-05").overdue, false);
  });

  it("does not flag a paid invoice as overdue", () => {
    const shaped = shapeInvoice(invoice({ amountPaid: 5000, status: "paid", dueAt: "2026-11-15" }), today);
    assert.equal(shaped.balance, 0);
    assert.equal(shaped.overdue, false);
  });

  it("excludes void and draft invoices from dues", () => {
    const dues = summarizeDues(
      [
        invoice({ id: 1, total: 5000, amountPaid: 2000, status: "partial" }),
        invoice({ id: 2, total: 9999, amountPaid: 0, status: "void" }),
        invoice({ id: 3, total: 8888, amountPaid: 0, status: "draft" }),
      ],
      today,
    );
    assert.equal(dues.outstanding, 3000);
    assert.equal(dues.openInvoices, 1);
    assert.equal(dues.currency, "BDT");
  });

  it("reports overdue money separately from total outstanding", () => {
    const dues = summarizeDues(
      [
        invoice({ id: 1, total: 4000, amountPaid: 0, dueAt: "2026-11-15" }), // overdue
        invoice({ id: 2, total: 1000, amountPaid: 0, dueAt: "2026-12-20" }), // not yet due
      ],
      today,
    );
    assert.equal(dues.outstanding, 5000);
    assert.equal(dues.overdue, 4000);
    assert.equal(dues.openInvoices, 2);
  });

  it("summarises a student with no invoices as zero, not NaN", () => {
    const dues = summarizeDues([], today);
    assert.equal(dues.outstanding, 0);
    assert.equal(dues.overdue, 0);
    assert.equal(dues.openInvoices, 0);
  });
});
