/**
 * portal/student-records.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure read-model shaping for the academic pages of the standalone student app
 * (`/student`): exam routine, marksheet, progress report.
 *
 * No SQL and no express in here on purpose. The repo hands in rows that are
 * already scoped to the caller's own student id, and these functions decide
 * what the student sees and how it is graded. That keeps every percentage,
 * grade band and "days until" figure unit-testable without a database, and it
 * keeps the numbers identical everywhere they appear (marksheet, progress
 * report, home).
 *
 * Nothing in this file may take an id: identity is resolved upstream from the
 * session (see student-app.ts rule 1).
 */

// ── Grading ──────────────────────────────────────────────────────────────────

/** Bangladesh secondary/coaching convention, so a mark reads the same as the
 *  paper report the student already gets from the office. */
const GRADE_BANDS: { min: number; grade: string }[] = [
  { min: 80, grade: "A+" },
  { min: 70, grade: "A" },
  { min: 60, grade: "A-" },
  { min: 50, grade: "B" },
  { min: 40, grade: "C" },
  { min: 33, grade: "D" },
];

export function gradeFor(percentage: number): string {
  if (!Number.isFinite(percentage)) return "-";
  for (const band of GRADE_BANDS) {
    if (percentage >= band.min) return band.grade;
  }
  return "F";
}

export function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

function pct(obtained: number, total: number): number {
  if (!Number.isFinite(obtained) || !Number.isFinite(total) || total <= 0) return 0;
  return round1((obtained / total) * 100);
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00.000Z`);
  const to = Date.parse(`${toIso}T00:00:00.000Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

function isoDay(value: string | null | undefined): string {
  return String(value ?? "").slice(0, 10);
}

// ── Marksheet ────────────────────────────────────────────────────────────────

export interface RawResult {
  id: number;
  subject: string;
  title: string;
  testDate: string;
  obtained: number;
  total: number;
  note: string | null;
}

export interface ResultRow extends RawResult {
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
  overall: {
    tests: number;
    obtained: number;
    total: number;
    percentage: number;
    grade: string;
  };
  subjects: SubjectSheet[];
  results: ResultRow[];
}

/**
 * Marksheet = the student's own graded papers, grouped by subject, newest first.
 * A subject sheet weights by marks obtained/total (not the mean of percentages)
 * so a 100-mark paper counts more than a 20-mark class test.
 */
export function buildMarksheet(raw: RawResult[]): Marksheet {
  const results: ResultRow[] = raw
    .map((row) => {
      const obtained = Number(row.obtained);
      const total = Number(row.total);
      const percentage = pct(obtained, total);
      return {
        id: Number(row.id),
        subject: String(row.subject ?? "").trim() || "General",
        title: String(row.title ?? ""),
        testDate: isoDay(row.testDate),
        obtained: round1(obtained),
        total: round1(total),
        note: row.note ?? null,
        percentage,
        grade: gradeFor(percentage),
      };
    })
    .sort((a, b) => (a.testDate === b.testDate ? b.id - a.id : a.testDate < b.testDate ? 1 : -1));

  const bySubject = new Map<string, ResultRow[]>();
  for (const row of results) {
    const bucket = bySubject.get(row.subject) ?? [];
    bucket.push(row);
    bySubject.set(row.subject, bucket);
  }

  const subjects: SubjectSheet[] = [...bySubject.entries()]
    .map(([subject, rows]) => {
      const obtained = round1(rows.reduce((sum, r) => sum + r.obtained, 0));
      const total = round1(rows.reduce((sum, r) => sum + r.total, 0));
      const percentages = rows.map((r) => r.percentage);
      const percentage = pct(obtained, total);
      return {
        subject,
        tests: rows.length,
        obtained,
        total,
        percentage,
        grade: gradeFor(percentage),
        best: percentages.length ? Math.max(...percentages) : 0,
        lowest: percentages.length ? Math.min(...percentages) : 0,
        lastTestDate: rows.reduce((latest, r) => (r.testDate > latest ? r.testDate : latest), ""),
      };
    })
    .sort((a, b) => b.percentage - a.percentage);

  const obtained = round1(results.reduce((sum, r) => sum + r.obtained, 0));
  const total = round1(results.reduce((sum, r) => sum + r.total, 0));
  const percentage = pct(obtained, total);

  return {
    overall: {
      tests: results.length,
      obtained,
      total,
      percentage,
      grade: gradeFor(percentage),
    },
    subjects,
    results,
  };
}

// ── Exam routine ─────────────────────────────────────────────────────────────

export interface RawExam {
  testId: number;
  batchId: number;
  batchName: string;
  subject: string;
  title: string;
  testDate: string;
  maxMarks: number;
  topicTitle: string | null;
  /** null when the paper is not graded yet (or the student was absent). */
  myMarks: number | null;
  /** A row exists in coaching_test_results for this student. */
  hasResult: boolean;
}

export type ExamState = "upcoming" | "today" | "graded" | "absent" | "awaiting_marks";

export interface ExamItem extends RawExam {
  daysUntil: number;
  state: ExamState;
  myPercentage: number | null;
}

/**
 * Exam routine = every paper scheduled for a batch the student is enrolled in.
 * `todayIso` is passed in (Dhaka calendar day) instead of read from the clock so
 * the result is deterministic in tests.
 */
export function shapeExams(raw: RawExam[], todayIso: string): ExamItem[] {
  return raw
    .map((row) => {
      const testDate = isoDay(row.testDate);
      const daysUntil = daysBetween(todayIso, testDate);
      const maxMarks = Number(row.maxMarks) || 0;
      const myMarks = row.myMarks === null || row.myMarks === undefined ? null : Number(row.myMarks);
      let state: ExamState;
      if (daysUntil > 0) state = "upcoming";
      else if (daysUntil === 0) state = "today";
      else if (myMarks !== null) state = "graded";
      else if (row.hasResult) state = "absent";
      else state = "awaiting_marks";
      return {
        testId: Number(row.testId),
        batchId: Number(row.batchId),
        batchName: String(row.batchName ?? ""),
        subject: String(row.subject ?? "").trim() || "General",
        title: String(row.title ?? ""),
        testDate,
        maxMarks,
        topicTitle: row.topicTitle ?? null,
        myMarks,
        hasResult: Boolean(row.hasResult),
        daysUntil,
        state,
        myPercentage: myMarks === null ? null : pct(myMarks, maxMarks),
      };
    })
    .sort((a, b) => (a.testDate === b.testDate ? a.testId - b.testId : a.testDate < b.testDate ? -1 : 1));
}

// ── Progress report ──────────────────────────────────────────────────────────

export interface RawAttendanceMark {
  subject: string | null;
  status: string;
}

export interface RawTopicProgress {
  subject: string | null;
  status: string;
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
  overall: {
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
  };
  subjects: SubjectProgress[];
  strongest: string | null;
  needsAttention: string | null;
}

/**
 * A single "how am I doing" roll-up. Attendance, marks and syllabus coverage are
 * the three things the office already tracks per batch, so the report is a
 * join of the student's own rows, not a new stored score.
 *
 * Signal rule (deliberately blunt, and shown to the student with the numbers):
 *   at_risk   → attendance < 60% or test average < 33%
 *   watch     → attendance < 75% or test average < 50%
 *   on_track  → everything above those lines
 */
function signalFor(attendanceRate: number | null, testPercentage: number | null): ProgressSignal {
  if (attendanceRate === null && testPercentage === null) return "no_data";
  const attendance = attendanceRate ?? 100;
  const tests = testPercentage ?? 100;
  if (attendance < 60 || tests < 33) return "at_risk";
  if (attendance < 75 || tests < 50) return "watch";
  return "on_track";
}

export function buildProgressReport(input: {
  attendance: RawAttendanceMark[];
  results: RawResult[];
  topics: RawTopicProgress[];
}): ProgressReport {
  const subjectKeys = new Set<string>();
  for (const mark of input.attendance) subjectKeys.add(String(mark.subject ?? "").trim() || "General");
  for (const row of input.results) subjectKeys.add(String(row.subject ?? "").trim() || "General");
  for (const topic of input.topics) subjectKeys.add(String(topic.subject ?? "").trim() || "General");

  const subjects: SubjectProgress[] = [...subjectKeys].map((subject) => {
    const marks = input.attendance.filter((m) => (String(m.subject ?? "").trim() || "General") === subject);
    const present = marks.filter((m) => m.status === "present").length;
    const late = marks.filter((m) => m.status === "late").length;
    const absent = marks.filter((m) => m.status === "absent").length;
    // A cancelled class is not a class the student missed, so it is left out of
    // the denominator entirely.
    const classes = marks.filter((m) => m.status !== "cancelled").length;
    const attendanceRate = classes === 0 ? 0 : round1(((present + late) / classes) * 100);

    const rows = input.results.filter((r) => (String(r.subject ?? "").trim() || "General") === subject);
    const obtained = rows.reduce((sum, r) => sum + Number(r.obtained), 0);
    const total = rows.reduce((sum, r) => sum + Number(r.total), 0);
    const testPercentage = rows.length === 0 || total <= 0 ? null : pct(obtained, total);

    const topicRows = input.topics.filter((t) => (String(t.subject ?? "").trim() || "General") === subject);
    const topicsDone = topicRows.filter((t) => t.status === "done").length;
    const syllabusPercentage = topicRows.length === 0 ? 0 : round1((topicsDone / topicRows.length) * 100);

    return {
      subject,
      classes,
      present,
      absent,
      late,
      attendanceRate,
      tests: rows.length,
      testPercentage,
      topics: topicRows.length,
      topicsDone,
      syllabusPercentage,
      signal: signalFor(classes === 0 ? null : attendanceRate, testPercentage),
    };
  });

  // A subject with no attendance and no marks is not a signal, it is an empty
  // row: keep it out of strongest/needsAttention so the headline is honest.
  const scored = subjects.filter((s) => s.classes > 0 || s.tests > 0);
  const ranked = [...scored].sort((a, b) => {
    const aScore = (a.testPercentage ?? 0) * 0.6 + a.attendanceRate * 0.4;
    const bScore = (b.testPercentage ?? 0) * 0.6 + b.attendanceRate * 0.4;
    return bScore - aScore;
  });

  // Cancelled classes are not classes the student missed: leave them out of the
  // headline denominator too, otherwise a called-off class looks like a gap.
  const counted = input.attendance.filter((m) => m.status !== "cancelled");
  const totalClasses = counted.length;
  const present = counted.filter((m) => m.status === "present").length;
  const late = counted.filter((m) => m.status === "late").length;
  const absent = counted.filter((m) => m.status === "absent").length;
  const attendanceRate = totalClasses === 0 ? 0 : round1(((present + late) / totalClasses) * 100);

  const obtained = input.results.reduce((sum, r) => sum + Number(r.obtained), 0);
  const total = input.results.reduce((sum, r) => sum + Number(r.total), 0);
  const testPercentage = input.results.length === 0 || total <= 0 ? null : pct(obtained, total);

  const topicsDone = input.topics.filter((t) => t.status === "done").length;

  return {
    overall: {
      classes: totalClasses,
      present,
      absent,
      late,
      attendanceRate,
      tests: input.results.length,
      testPercentage,
      topics: input.topics.length,
      topicsDone,
      syllabusPercentage: input.topics.length === 0 ? 0 : round1((topicsDone / input.topics.length) * 100),
      signal: signalFor(totalClasses === 0 ? null : attendanceRate, testPercentage),
    },
    subjects: subjects.sort((a, b) => a.subject.localeCompare(b.subject)),
    strongest: ranked.length > 0 ? ranked[0].subject : null,
    needsAttention: ranked.length > 1 ? ranked[ranked.length - 1].subject : null,
  };
}

// ── Study questions ("ask teacher") ──────────────────────────────────────────

export interface StudyQuestionInput {
  subject: string;
  body: string;
  batchId: number | null;
}

export const QUESTION_SUBJECT_MIN = 3;
export const QUESTION_SUBJECT_MAX = 120;
export const QUESTION_BODY_MIN = 5;
export const QUESTION_BODY_MAX = 2000;

/**
 * Pure validator. Throws a plain Error with a `code` so the route can turn it
 * into the same JSON envelope as the other student-app validators without this
 * module importing StudentAppError (which would drag express in).
 */
export function validateStudyQuestion(body: unknown): StudyQuestionInput {
  const input = (body ?? {}) as Record<string, unknown>;
  const subject = typeof input.subject === "string" ? input.subject.trim().replace(/\s+/g, " ") : "";
  const text = typeof input.body === "string" ? input.body.trim() : "";
  const batchRaw = input.batchId;
  let batchId: number | null = null;
  if (batchRaw !== undefined && batchRaw !== null && batchRaw !== "") {
    const parsed = typeof batchRaw === "number" ? batchRaw : Number.parseInt(String(batchRaw), 10);
    if (!Number.isInteger(parsed) || parsed <= 0) throw coded("invalid_batch", 400);
    batchId = parsed;
  }
  if (subject.length < QUESTION_SUBJECT_MIN) throw coded("subject_required", 400);
  if (subject.length > QUESTION_SUBJECT_MAX) throw coded("subject_too_long", 400);
  if (text.length < QUESTION_BODY_MIN) throw coded("question_required", 400);
  if (text.length > QUESTION_BODY_MAX) throw coded("question_too_long", 400);
  return { subject, body: text, batchId };
}

export interface StudyQuestionRow {
  id: number;
  subject: string;
  body: string;
  status: "open" | "pending" | "closed";
  answer: string | null;
  askedAt: string;
  answeredAt: string | null;
}

export interface RawQuestion {
  id: number;
  subject: string;
  body: string;
  status: string;
  resolution: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export function shapeQuestions(raw: RawQuestion[]): StudyQuestionRow[] {
  return raw.map((row) => {
    const status = row.status === "closed" ? "closed" : row.status === "pending" ? "pending" : "open";
    return {
      id: Number(row.id),
      subject: String(row.subject ?? ""),
      body: String(row.body ?? ""),
      status,
      answer: row.resolution && row.resolution.trim() !== "" ? row.resolution : null,
      askedAt: isoDay(row.createdAt),
      answeredAt: status === "closed" ? isoDay(row.updatedAt ?? row.createdAt) : null,
    };
  });
}

function coded(code: string, status: number): Error {
  const error = new Error(code) as Error & { code: string; status: number };
  error.code = code;
  error.status = status;
  return error;
}
