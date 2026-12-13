import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  averagePct,
  gradeOf,
  improvementOf,
  parseMarks,
  percentOf,
  validateTestInput,
} from "@ayzen/coaching-core";
import { testResultDedupeKey, todayInDhaka } from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { notifyStudent } from "../lib/coaching-messaging";

/**
 * Phase 6 — tests, marks, result files and topic mastery.
 *
 * A test belongs to one batch and optionally to one syllabus topic. Marks are entered for the whole paper at once; a
 * blank mark means "did not sit it". Every entered mark refreshes that student's mastery for the topic, which is the
 * number the parent-facing progress view reads.
 */
const router = Router();

/** "Today" is the teacher's day in Dhaka. The UTC date lags by 6 hours: from 00:00 to 06:00 in Dhaka it said yesterday, so today's test was rejected as "in the future". */
function todayIso(): string {
  return todayInDhaka();
}

async function refreshMastery(workspaceId: number, studentId: number, topicId: number | null): Promise<void> {
  if (!topicId) return;
  const agg = await db.execute(sql`
    SELECT count(*)::int AS n, round(avg((r.marks / t.max_marks) * 100))::int AS pct
    FROM coaching_test_results r
    JOIN coaching_tests t ON t.id = r.test_id
    WHERE r.workspace_id = ${workspaceId}::int AND r.student_id = ${studentId}::int
      AND t.topic_id = ${topicId}::int AND r.marks IS NOT NULL
  `);
  const row = agg.rows[0] as { n: number; pct: number | null } | undefined;
  if (!row || !row.n) {
    await db.execute(sql`
      DELETE FROM coaching_topic_mastery
      WHERE workspace_id = ${workspaceId}::int AND student_id = ${studentId}::int AND topic_id = ${topicId}::int
    `);
    return;
  }
  const pct = Math.max(0, Math.min(100, Number(row.pct ?? 0)));
  await db.execute(sql`
    INSERT INTO coaching_topic_mastery (workspace_id, student_id, topic_id, mastery_pct, sample_count, source, measured_at)
    VALUES (${workspaceId}::int, ${studentId}::int, ${topicId}::int, ${pct}::int, ${Number(row.n)}::int, 'tests', now())
    ON CONFLICT (student_id, topic_id) DO UPDATE
      SET mastery_pct = EXCLUDED.mastery_pct, sample_count = EXCLUDED.sample_count,
          source = EXCLUDED.source, measured_at = now()
  `);
}

/** GET /coaching/tests — the batch's papers, newest first, with entry progress. */
router.get("/tests", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "students.view");
  if (!m) return;

  const batchId = Number(req.query.batchId);
  const conds = [sql`t.workspace_id = ${m.workspaceId}::int`];
  if (Number.isInteger(batchId) && batchId > 0) conds.push(sql`t.batch_id = ${batchId}::int`);

  const rows = await db.execute(sql`
    SELECT t.id, t.batch_id, t.topic_id, t.title, t.test_date, t.max_marks,
           b.name AS batch_title,
           bt.title AS topic_title,
           (SELECT count(*) FROM coaching_test_results r WHERE r.test_id = t.id AND r.marks IS NOT NULL)::int AS entered,
           (SELECT count(*) FROM coaching_enrollments e WHERE e.batch_id = t.batch_id AND e.status = 'active')::int AS roster,
           (SELECT round(avg((r.marks / t.max_marks) * 100))::int FROM coaching_test_results r
             WHERE r.test_id = t.id AND r.marks IS NOT NULL) AS avg_pct
    FROM coaching_tests t
    JOIN coaching_batches b ON b.id = t.batch_id
    LEFT JOIN coaching_batch_topics bt ON bt.id = t.topic_id
    WHERE ${sql.join(conds, sql` AND `)}
    ORDER BY t.test_date DESC, t.id DESC
    LIMIT 200
  `);

  return res.json({
    tests: (rows.rows as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      batchId: r.batch_id,
      batchTitle: r.batch_title,
      topicId: r.topic_id,
      topicTitle: r.topic_title,
      title: r.title,
      testDate: r.test_date,
      maxMarks: r.max_marks,
      entered: r.entered,
      roster: r.roster,
      averagePct: r.avg_pct,
      averageGrade: r.avg_pct === null ? null : gradeOf(Number(r.avg_pct)),
    })),
  });
});

/** GET /coaching/tests/:id — one paper plus its marks sheet. */
router.get("/tests/:id", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "students.view");
  if (!m) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid test id" });

  const t = await db.execute(sql`
    SELECT t.id, t.batch_id, t.topic_id, t.title, t.test_date, t.max_marks, b.name AS batch_title, bt.title AS topic_title
    FROM coaching_tests t
    JOIN coaching_batches b ON b.id = t.batch_id
    LEFT JOIN coaching_batch_topics bt ON bt.id = t.topic_id
    WHERE t.id = ${id}::int AND t.workspace_id = ${m.workspaceId}::int
  `);
  const test = t.rows[0] as Record<string, unknown> | undefined;
  if (!test) return res.status(404).json({ error: "Test not found" });

  const roster = await db.execute(sql`
    SELECT s.id, s.full_name, s.nickname, r.marks, r.note, r.file_url, r.file_name, r.id AS result_id
    FROM coaching_enrollments e
    JOIN coaching_students s ON s.id = e.student_id
    LEFT JOIN coaching_test_results r ON r.test_id = ${id}::int AND r.student_id = s.id
      AND r.workspace_id = ${m.workspaceId}::int
    WHERE e.workspace_id = ${m.workspaceId}::int AND s.workspace_id = ${m.workspaceId}::int
      AND e.batch_id = ${Number(test.batch_id)}::int AND e.status = 'active'
    ORDER BY s.full_name ASC
  `);

  const maxMarks = Number(test.max_marks);
  return res.json({
    test: {
      id: test.id,
      batchId: test.batch_id,
      batchTitle: test.batch_title,
      topicId: test.topic_id,
      topicTitle: test.topic_title,
      title: test.title,
      testDate: test.test_date,
      maxMarks,
    },
    students: (roster.rows as Array<Record<string, unknown>>).map((r) => {
      const marks = r.marks === null || r.marks === undefined ? null : Number(r.marks);
      const pct = marks === null ? null : percentOf(marks, maxMarks);
      return {
        id: r.id,
        name: r.full_name,
        nickname: r.nickname,
        marks,
        note: r.note ?? "",
        fileUrl: r.file_url ?? null,
        fileName: r.file_name ?? null,
        pct,
        grade: pct === null ? null : gradeOf(pct),
      };
    }),
  });
});

/** POST /coaching/tests — create the paper. */
router.post("/tests", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "tests.enter", { write: true });
  if (!m) return;

  const check = validateTestInput(req.body, todayIso());
  if (!check.ok) return res.status(400).json({ error: "Check the form", errors: check.errors });
  const v = check.value as { title: string; testDate: string; maxMarks: number; batchId: number | null; topicId: number | null };

  if (!v.batchId) return res.status(400).json({ error: "Pick a batch", errors: { batchId: "Batch is required" } });

  const batch = await db.execute(sql`
    SELECT id FROM coaching_batches WHERE id = ${v.batchId}::int AND workspace_id = ${m.workspaceId}::int
  `);
  if (batch.rows.length === 0) return res.status(404).json({ error: "Batch not found" });

  if (v.topicId) {
    const topic = await db.execute(sql`
      SELECT id FROM coaching_batch_topics WHERE id = ${v.topicId}::int AND batch_id = ${v.batchId}::int
    `);
    if (topic.rows.length === 0) return res.status(400).json({ error: "That topic is not in this batch" });
  }

  const ins = await db.execute(sql`
    INSERT INTO coaching_tests (workspace_id, batch_id, topic_id, title, test_date, max_marks, created_by)
    VALUES (${m.workspaceId}::int, ${v.batchId}::int, ${v.topicId}::int, ${v.title}, ${v.testDate}, ${v.maxMarks}::int, ${m.userId}::int)
    RETURNING id
  `);
  const id = (ins.rows[0] as { id: number }).id;
  return res.status(201).json({ ok: true, id });
});

/** PATCH /coaching/tests/:id — fix a title, date or full marks (not the marks already entered). */
router.patch("/tests/:id", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "tests.enter", { write: true });
  if (!m) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid test id" });

  const existing = await db.execute(sql`
    SELECT id, batch_id, topic_id, title, test_date, max_marks FROM coaching_tests
    WHERE id = ${id}::int AND workspace_id = ${m.workspaceId}::int
  `);
  const row = existing.rows[0] as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: "Test not found" });

  const check = validateTestInput(
    {
      title: req.body?.title ?? row.title,
      testDate: req.body?.testDate ?? row.test_date,
      maxMarks: req.body?.maxMarks ?? row.max_marks,
      batchId: row.batch_id,
      topicId: req.body?.topicId === undefined ? row.topic_id : req.body.topicId,
    },
    todayIso(),
  );
  if (!check.ok) return res.status(400).json({ error: "Check the form", errors: check.errors });
  const v = check.value as { title: string; testDate: string; maxMarks: number; topicId: number | null };

  // A topic id from the body is a cross-tenant reference unless it is proven to sit in this test's
  // batch: the create path validates it, the edit path used to trust it.
  if (v.topicId !== null) {
    const tp = await db.execute(sql`
      SELECT id FROM coaching_batch_topics
      WHERE id = ${v.topicId}::int AND batch_id = ${Number(row.batch_id)}::int AND workspace_id = ${m.workspaceId}::int
    `);
    if (tp.rows.length === 0) return res.status(400).json({ error: "Topic is not in this batch", code: "BAD_TOPIC" });
  }

  await db.execute(sql`
    UPDATE coaching_tests
    SET title = ${v.title}, test_date = ${v.testDate}, max_marks = ${v.maxMarks}::int,
        topic_id = ${v.topicId}::int, updated_at = now()
    WHERE id = ${id}::int AND workspace_id = ${m.workspaceId}::int
  `);
  return res.json({ ok: true, id });
});

/** DELETE /coaching/tests/:id — removes the paper and its marks. */
router.delete("/tests/:id", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "settings.manage", { write: true });
  if (!m) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid test id" });

  const del = await db.execute(sql`
    DELETE FROM coaching_tests WHERE id = ${id}::int AND workspace_id = ${m.workspaceId}::int RETURNING id
  `);
  if (del.rows.length === 0) return res.status(404).json({ error: "Test not found" });
  return res.json({ ok: true, id });
});

/** POST /coaching/tests/:id/marks — enter the whole sheet at once: [{ studentId, marks, note, fileUrl, fileName }]. */
router.post("/tests/:id/marks", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "tests.enter", { write: true });
  if (!m) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid test id" });

  const t = await db.execute(sql`
    SELECT id, batch_id, topic_id, title, test_date, max_marks FROM coaching_tests
    WHERE id = ${id}::int AND workspace_id = ${m.workspaceId}::int
  `);
  const test = t.rows[0] as
    | { id: number; batch_id: number; topic_id: number | null; title: string; test_date: string; max_marks: number }
    | undefined;
  if (!test) return res.status(404).json({ error: "Test not found" });

  const entries = Array.isArray(req.body?.marks) ? (req.body.marks as Array<Record<string, unknown>>) : null;
  if (!entries) return res.status(400).json({ error: "Send marks: [{ studentId, marks }]" });

  const roster = await db.execute(sql`
    SELECT e.student_id, s.full_name FROM coaching_enrollments e
    JOIN coaching_students s ON s.id = e.student_id
    WHERE e.workspace_id = ${m.workspaceId}::int AND s.workspace_id = ${m.workspaceId}::int
      AND e.batch_id = ${test.batch_id}::int AND e.status = 'active'
  `);
  const names = new Map<number, string>();
  for (const r of roster.rows as Array<{ student_id: number; full_name: string }>) {
    names.set(Number(r.student_id), r.full_name);
  }
  const allowed = new Set(names.keys());

  const errors: Record<string, string> = {};
  const parsed: Array<{ studentId: number; marks: number | null; note: string | null; fileUrl: string | null; fileName: string | null }> = [];

  for (const entry of entries) {
    const studentId = Number(entry.studentId);
    if (!Number.isInteger(studentId) || !allowed.has(studentId)) {
      errors[String(entry.studentId ?? "")] = "Student is not active in this batch";
      continue;
    }
    const marks = parseMarks(entry.marks, test.max_marks);
    if (!marks.ok) {
      errors[String(studentId)] = marks.error;
      continue;
    }
    const fileUrl = typeof entry.fileUrl === "string" && entry.fileUrl.trim() ? entry.fileUrl.trim().slice(0, 500) : null;
    parsed.push({
      studentId,
      marks: marks.value,
      note: typeof entry.note === "string" && entry.note.trim() ? entry.note.trim().slice(0, 300) : null,
      fileUrl,
      fileName: fileUrl && typeof entry.fileName === "string" ? entry.fileName.trim().slice(0, 160) : fileUrl ? "result" : null,
    });
  }

  if (Object.keys(errors).length) return res.status(400).json({ error: "Some marks are invalid", errors });

  const saved: Array<{ id: number; studentId: number; marks: number | null }> = [];
  for (const p of parsed) {
    const up = await db.execute(sql`
      INSERT INTO coaching_test_results (workspace_id, test_id, student_id, marks, note, file_url, file_name, entered_by)
      VALUES (${m.workspaceId}::int, ${test.id}::int, ${p.studentId}::int, ${p.marks}::numeric, ${p.note}, ${p.fileUrl}, ${p.fileName}, ${m.userId}::int)
      ON CONFLICT (test_id, student_id) DO UPDATE
        SET marks = EXCLUDED.marks, note = EXCLUDED.note, file_url = EXCLUDED.file_url,
            file_name = EXCLUDED.file_name, entered_by = EXCLUDED.entered_by, updated_at = now()
      RETURNING id
    `);
    const resultId = (up.rows[0] as { id: number }).id;
    saved.push({ id: resultId, studentId: p.studentId, marks: p.marks });
    await refreshMastery(m.workspaceId, p.studentId, test.topic_id);

    if (p.marks !== null) {
      await notifyStudent({
        workspaceId: m.workspaceId,
        studentId: p.studentId,
        template: "test_result",
        dedupeKey: `${testResultDedupeKey(resultId)}`,
        ctx: {
          student: names.get(p.studentId) ?? "",
          test: test.title,
          marks: p.marks,
          total: test.max_marks,
          grade: (() => {
            if (p.marks == null) return null;
            const pc = percentOf(p.marks, Number(test.max_marks));
            return pc == null ? null : gradeOf(pc);
          })(),
          date: test.test_date,
        },
      });
    }
  }

  return res.json({ ok: true, saved: saved.length, results: saved });
});

/**
 * POST /coaching/tests/:id/results/:studentId/file — attach a scanned answer script.
 * The client uploads the file and sends us the resulting link; we only record it against the result row.
 */
router.post("/tests/:id/results/:studentId/file", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "tests.enter", { write: true });
  if (!m) return;
  const id = Number(req.params.id);
  const studentId = Number(req.params.studentId);
  if (!Number.isInteger(id) || !Number.isInteger(studentId)) return res.status(400).json({ error: "Invalid ids" });

  const fileUrl = typeof req.body?.fileUrl === "string" ? req.body.fileUrl.trim() : "";
  if (!fileUrl || !/^https?:\/\//i.test(fileUrl)) {
    return res.status(400).json({ error: "Send the uploaded file link as fileUrl" });
  }
  const fileName = typeof req.body?.fileName === "string" && req.body.fileName.trim()
    ? req.body.fileName.trim().slice(0, 160)
    : "result";

  // Tenant gate: the test must belong to the caller's workspace and the student must be on this
  // test's batch roster. Without both, the INSERT ... ON CONFLICT below could land a row in another
  // workspace (arbitrary test_id) or overwrite another tenant's result row for the same pair.
  const t = await db.execute(sql`
    SELECT id, batch_id FROM coaching_tests WHERE id = ${id}::int AND workspace_id = ${m.workspaceId}::int
  `);
  const test = t.rows[0] as { id: number; batch_id: number } | undefined;
  if (!test) return res.status(404).json({ error: "Test not found" });

  const roster = await db.execute(sql`
    SELECT e.student_id FROM coaching_enrollments e
    JOIN coaching_students s ON s.id = e.student_id
    WHERE e.workspace_id = ${m.workspaceId}::int AND s.workspace_id = ${m.workspaceId}::int
      AND e.batch_id = ${test.batch_id}::int AND e.status = 'active'
  `);
  const onRoster = (roster.rows as Array<{ student_id: number }>).some((r) => Number(r.student_id) === studentId);
  if (!onRoster) return res.status(400).json({ error: "Student is not active in this batch", code: "NOT_ON_ROSTER" });

  const up = await db.execute(sql`
    INSERT INTO coaching_test_results (workspace_id, test_id, student_id, marks, file_url, file_name, entered_by)
    VALUES (${m.workspaceId}::int, ${test.id}::int, ${studentId}::int, NULL, ${fileUrl}, ${fileName}, ${m.userId}::int)
    ON CONFLICT (test_id, student_id) DO UPDATE
      SET file_url = EXCLUDED.file_url, file_name = EXCLUDED.file_name, updated_at = now()
      WHERE coaching_test_results.workspace_id = ${m.workspaceId}::int
    RETURNING id
  `);
  if (up.rows.length === 0) return res.status(409).json({ error: "Result belongs to another workspace", code: "RESULT_CONFLICT" });
  return res.json({ ok: true, id: (up.rows[0] as { id: number }).id, fileUrl, fileName });
});

/** GET /coaching/students/:id/progress — the parent-facing progress card: series, trend, mastery, grades. */
router.get("/students/:id/progress", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "students.view");
  if (!m) return;
  const studentId = Number(req.params.id);
  if (!Number.isInteger(studentId)) return res.status(400).json({ error: "Invalid student id" });

  const student = await db.execute(sql`
    SELECT id, full_name, nickname FROM coaching_students
    WHERE id = ${studentId}::int AND workspace_id = ${m.workspaceId}::int
  `);
  const s = student.rows[0] as { id: number; full_name: string; nickname: string | null } | undefined;
  if (!s) return res.status(404).json({ error: "Student not found" });

  const series = await db.execute(sql`
    SELECT t.id AS test_id, t.title, t.test_date, t.max_marks, r.marks, r.note, r.file_url, r.file_name,
           bt.title AS topic_title
    FROM coaching_test_results r
    JOIN coaching_tests t ON t.id = r.test_id
    LEFT JOIN coaching_batch_topics bt ON bt.id = t.topic_id
    WHERE r.student_id = ${studentId}::int AND r.workspace_id = ${m.workspaceId}::int AND r.marks IS NOT NULL
    ORDER BY t.test_date ASC, t.id ASC
    LIMIT 100
  `);
  const points = (series.rows as Array<Record<string, unknown>>).map((r) => {
    const pct = percentOf(Number(r.marks), Number(r.max_marks));
    return {
      testId: r.test_id,
      title: r.title,
      date: r.test_date,
      marks: Number(r.marks),
      maxMarks: Number(r.max_marks),
      pct,
      grade: pct == null ? null : gradeOf(pct),
      topic: r.topic_title ?? null,
      note: r.note ?? "",
      fileUrl: r.file_url ?? null,
      fileName: r.file_name ?? null,
    };
  });

  const mastery = await db.execute(sql`
    SELECT tm.topic_id, tm.mastery_pct, tm.sample_count, bt.title AS topic_title
    FROM coaching_topic_mastery tm
    JOIN coaching_batch_topics bt ON bt.id = tm.topic_id
    WHERE tm.student_id = ${studentId}::int AND tm.workspace_id = ${m.workspaceId}::int
    ORDER BY tm.mastery_pct ASC
  `);

  const pcts = points.map((p) => p.pct).filter((v): v is number => v != null);
  const avg = pcts.length ? averagePct(pcts) : 0;
  return res.json({
    student: { id: s.id, name: s.full_name, nickname: s.nickname },
    points,
    summary: {
      tests: points.length,
      averagePct: avg,
      averageGrade: avg === null ? null : gradeOf(avg),
      bestPct: pcts.length ? Math.max(...pcts) : null,
      lastPct: pcts.length ? pcts[pcts.length - 1] : null,
      improvement: (() => { const t = improvementOf(pcts); return t ? t.pct : null; })(),
    },
    mastery: (mastery.rows as Array<Record<string, unknown>>).map((r) => ({
      topicId: r.topic_id,
      topic: r.topic_title,
      masteryPct: r.mastery_pct,
      samples: r.sample_count,
    })),
  });
});

export default router;
