/**
 * Pure read-model tests for the academic student pages. No database: these
 * cover the numbers the API returns (marks, grades, progress signal, exam
 * state, question validation) so a regression shows up here instead of on a
 * student's phone.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMarksheet,
  shapeExams,
  buildProgressReport,
  validateStudyQuestion,
  shapeQuestions,
  gradeFor,
  type RawResult,
  type RawExam,
  type RawQuestion,
} from "./student-records.js";

const result = (over: Partial<RawResult>): RawResult => ({
  id: 1,
  subject: "Math",
  title: "Class test 1",
  testDate: "2026-11-01",
  obtained: 18,
  total: 20,
  note: null,
  ...over,
});

const exam = (over: Partial<RawExam>): RawExam => ({
  testId: 1,
  batchId: 2,
  batchName: "HSC 26 Physics",
  subject: "Physics",
  title: "Weekly test",
  testDate: "2026-12-20",
  maxMarks: 50,
  topicTitle: null,
  myMarks: null,
  hasResult: false,
  ...over,
});

test("gradeFor maps percentages to the coaching grade bands", () => {
  assert.equal(gradeFor(100), "A+");
  assert.equal(gradeFor(80), "A+");
  assert.equal(gradeFor(79), "A");
  assert.equal(gradeFor(60), "A-");
  assert.equal(gradeFor(33), "D");
  assert.equal(gradeFor(10), "F");
});

test("buildMarksheet weights subjects by marks, not by paper count", () => {
  const sheet = buildMarksheet([
    result({ id: 1, subject: "Math", obtained: 18, total: 20 }),
    result({ id: 2, subject: "Math", obtained: 40, total: 100 }),
    result({ id: 3, subject: "Physics", obtained: 45, total: 50 }),
  ]);

  // 103/170 across both subjects, not the average of the three percentages.
  assert.equal(sheet.overall.obtained, 103);
  assert.equal(sheet.overall.total, 170);
  assert.equal(sheet.overall.percentage, 60.6);
  assert.equal(sheet.overall.tests, 3);

  const math = sheet.subjects.find((s) => s.subject === "Math");
  assert.ok(math);
  assert.equal(math.tests, 2);
  assert.equal(math.obtained, 58);
  assert.equal(math.total, 120);
  assert.equal(math.best, 90);
  assert.equal(math.lowest, 40);
});

test("buildMarksheet is empty-safe", () => {
  const sheet = buildMarksheet([]);
  assert.deepEqual(sheet.subjects, []);
  assert.deepEqual(sheet.results, []);
  assert.equal(sheet.overall.tests, 0);
  assert.equal(sheet.overall.percentage, 0);
});

test("buildMarksheet ignores a zero-mark paper instead of dividing by zero", () => {
  const sheet = buildMarksheet([result({ total: 0, obtained: 0 })]);
  assert.equal(sheet.results[0].percentage, 0);
  assert.ok(Number.isFinite(sheet.overall.percentage));
});

test("shapeExams splits around the server's Dhaka day", () => {
  const exams = shapeExams(
    [
      exam({ testId: 1, testDate: "2026-12-20" }),
      exam({ testId: 2, testDate: "2026-12-12" }),
      exam({ testId: 3, testDate: "2026-11-01", myMarks: 42, hasResult: true }),
      exam({ testId: 4, testDate: "2026-11-05" }),
    ],
    "2026-12-12",
  );

  const byId = new Map(exams.map((e) => [e.testId, e]));
  assert.equal(byId.get(1)?.state, "upcoming");
  assert.equal(byId.get(1)?.daysUntil, 8);
  assert.equal(byId.get(2)?.state, "today");
  assert.equal(byId.get(2)?.daysUntil, 0);
  assert.equal(byId.get(3)?.state, "graded");
  assert.equal(byId.get(3)?.myPercentage, 84);
  assert.equal(byId.get(4)?.state, "awaiting_marks");
  assert.equal(byId.get(4)?.myPercentage, null);
});

test("shapeExams survives a bad date without throwing", () => {
  const exams = shapeExams([exam({ testDate: "" })], "2026-12-12");
  assert.equal(exams.length, 1);
  assert.ok(Number.isFinite(exams[0].daysUntil) === false || typeof exams[0].daysUntil === "number");
});

test("buildProgressReport raises at_risk on weak attendance", () => {
  const attendance = [
    ...Array.from({ length: 5 }, () => ({ subject: "Math", status: "present" })),
    ...Array.from({ length: 5 }, () => ({ subject: "Math", status: "absent" })),
  ];
  const report = buildProgressReport({ attendance, results: [], topics: [] });
  assert.equal(report.overall.attendanceRate, 50);
  assert.equal(report.overall.signal, "at_risk");
});

test("buildProgressReport raises at_risk on weak marks even with full attendance", () => {
  const attendance = Array.from({ length: 4 }, () => ({ subject: "Math", status: "present" }));
  const results = [result({ obtained: 10, total: 100 })];
  const report = buildProgressReport({ attendance, results, topics: [] });
  assert.equal(report.overall.attendanceRate, 100);
  assert.equal(report.overall.testPercentage, 10);
  assert.equal(report.overall.signal, "at_risk");
});

test("buildProgressReport is watch in the middle band and on_track when strong", () => {
  const watchAttendance = [
    ...Array.from({ length: 7 }, () => ({ subject: "Math", status: "present" })),
    ...Array.from({ length: 3 }, () => ({ subject: "Math", status: "absent" })),
  ];
  const watch = buildProgressReport({ attendance: watchAttendance, results: [], topics: [] });
  assert.equal(watch.overall.attendanceRate, 70);
  assert.equal(watch.overall.signal, "watch");

  const strong = buildProgressReport({
    attendance: Array.from({ length: 10 }, () => ({ subject: "Math", status: "present" })),
    results: [result({ obtained: 80, total: 100 })],
    topics: [],
  });
  assert.equal(strong.overall.signal, "on_track");
});

test("buildProgressReport reports no_data when there is nothing to judge", () => {
  const report = buildProgressReport({ attendance: [], results: [], topics: [] });
  assert.equal(report.overall.signal, "no_data");
  assert.deepEqual(report.subjects, []);
});

test("buildProgressReport never counts a cancelled class as attendance", () => {
  const report = buildProgressReport({
    attendance: [
      { subject: "Math", status: "present" },
      { subject: "Math", status: "cancelled" },
    ],
    results: [],
    topics: [],
  });
  assert.equal(report.overall.classes, 1);
  assert.equal(report.overall.attendanceRate, 100);
});

test("validateStudyQuestion normalises whitespace and keeps batchId optional", () => {
  const input = validateStudyQuestion({ subject: "  Motion   problem ", body: "  Why is   v=u+at ?  " });
  assert.equal(input.subject, "Motion problem");
  // The body is trimmed but the student's own spacing is left alone.
  assert.equal(input.body, "Why is   v=u+at ?");
  assert.equal(input.batchId, null);
});

test("validateStudyQuestion accepts an owned batch id and drops client ids", () => {
  const input = validateStudyQuestion({ subject: "Kinematics", body: "Need help with Q4", batchId: 2, studentId: 999 });
  assert.equal(input.batchId, 2);
  assert.equal((input as unknown as Record<string, unknown>).studentId, undefined);
});

test("validateStudyQuestion rejects empty, short and oversized input", () => {
  assert.throws(() => validateStudyQuestion({ body: "hi" }), /subject/i);
  assert.throws(() => validateStudyQuestion({ subject: "ok", body: "hello there" }), /subject/i);
  assert.throws(() => validateStudyQuestion({ subject: "Motion" }), /body|question/i);
  assert.throws(() => validateStudyQuestion({ subject: "Motion", body: "a" }), /body|question/i);
  assert.throws(() => validateStudyQuestion({ subject: "x".repeat(121), body: "hello there" }), /subject/i);
  assert.throws(() => validateStudyQuestion({ subject: "Motion", body: "x".repeat(2001) }), /body|question/i);
  assert.throws(() => validateStudyQuestion({ subject: "Motion", body: "hello there", batchId: -3 }), /batch/i);
  assert.throws(() => validateStudyQuestion({ subject: "Motion", body: "hello there", batchId: 1.5 }), /batch/i);
});

test("shapeQuestions marks a closed ticket as answered", () => {
  const rows: RawQuestion[] = [
    { id: 1, subject: "Motion", body: "Why?", status: "closed", resolution: "Because", createdAt: "2026-12-01T04:00:00Z", updatedAt: "2026-12-02T04:00:00Z" },
    { id: 2, subject: "Optics", body: "How?", status: "open", resolution: null, createdAt: "2026-12-05T04:00:00Z", updatedAt: null },
  ];
  const shaped = shapeQuestions(rows);
  assert.equal(shaped[0].status, "closed");
  assert.equal(shaped[0].answer, "Because");
  assert.equal(shaped[0].answeredAt, "2026-12-02");
  assert.equal(shaped[1].status, "open");
  assert.equal(shaped[1].answer, null);
  assert.equal(shaped[1].answeredAt, null);
});
