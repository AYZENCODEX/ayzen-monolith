import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";

/**
 * Phase 7 — the console: one round trip that feeds the charts.
 *
 * Everything is an aggregate over the caller's workspace. Numbers are returned as-is (no fake zeroes for "no data"):
 * a null means "nothing recorded yet" and the UI renders a dash.
 */
const router = Router();

/** GET /coaching/console/summary?days=14 */
router.get("/console/summary", requireAuth, async (req, res) => {
  const m = await requireCoachingPermission(req, res, "console.view");
  if (!m) return;

  const days = Math.max(7, Math.min(60, Number(req.query.days) || 14));
  const ws = m.workspaceId;

  const [head, money, msgs, tests, attendance, series, absences] = await Promise.all([
    db.execute(sql`
      SELECT
        (SELECT count(*) FROM coaching_students WHERE workspace_id = ${ws}::int)::int AS students,
        (SELECT count(*) FROM coaching_batches WHERE workspace_id = ${ws}::int AND status = 'active')::int AS batches,
        (SELECT count(*) FROM coaching_students WHERE workspace_id = ${ws}::int
           AND created_at >= date_trunc('month', now()))::int AS new_students
    `),
    db.execute(sql`
      SELECT
        (SELECT count(*) FROM coaching_invoices WHERE workspace_id = ${ws}::int AND status <> 'void' AND status <> 'paid')::int AS open_invoices,
        (SELECT coalesce(sum(amount), 0) FROM coaching_invoices
           WHERE workspace_id = ${ws}::int AND status <> 'void' AND status <> 'paid')::int AS dues_total,
        (SELECT count(*) FROM coaching_invoices
           WHERE workspace_id = ${ws}::int AND status <> 'void' AND status <> 'paid' AND due_at < current_date)::int AS overdue_count,
        (SELECT coalesce(sum(amount), 0) FROM coaching_payments
           WHERE workspace_id = ${ws}::int AND status = 'verified'
             AND verified_at >= date_trunc('month', now()))::int AS collected_month,
        (SELECT coalesce(sum(amount), 0) FROM coaching_payments
           WHERE workspace_id = ${ws}::int AND status = 'claimed')::int AS pending_claims_amount,
        (SELECT count(*) FROM coaching_payments WHERE workspace_id = ${ws}::int AND status = 'claimed')::int AS pending_claims
    `),
    db.execute(sql`
      SELECT
        count(*) FILTER (WHERE status = 'queued')::int AS queued,
        count(*) FILTER (WHERE status = 'failed')::int AS failed,
        count(*) FILTER (WHERE status = 'sent' AND sent_at >= now() - interval '7 days')::int AS sent_7d,
        count(*) FILTER (WHERE status = 'skipped')::int AS skipped
      FROM coaching_messages WHERE workspace_id = ${ws}::int
    `),
    db.execute(sql`
      SELECT count(DISTINCT t.id)::int AS tests_month,
             round(avg((r.marks / t.max_marks) * 100))::int AS avg_pct
      FROM coaching_tests t
      LEFT JOIN coaching_test_results r ON r.test_id = t.id AND r.marks IS NOT NULL
      WHERE t.workspace_id = ${ws}::int AND t.test_date >= to_char(date_trunc('month', current_date), 'YYYY-MM-DD')
    `),
    db.execute(sql`
      SELECT
        count(*) FILTER (WHERE a.status = 'present')::int AS present,
        count(*) FILTER (WHERE a.status = 'late')::int AS late,
        count(*) FILTER (WHERE a.status = 'absent')::int AS absent,
        count(*)::int AS marked
      FROM coaching_attendance a
      JOIN coaching_class_sessions s ON s.id = a.session_id
      WHERE s.workspace_id = ${ws}::int
        AND s.session_date = (SELECT max(session_date) FROM coaching_class_sessions WHERE workspace_id = ${ws}::int)
    `),
    db.execute(sql`
      WITH days AS (
        SELECT generate_series(current_date - ${days - 1}::int, current_date, interval '1 day')::date AS d
      )
      SELECT d::text AS day,
        (SELECT coalesce(sum(p.amount), 0) FROM coaching_payments p
          WHERE p.workspace_id = ${ws}::int AND p.status = 'verified' AND p.verified_at::date = d)::int AS collected,
        (SELECT count(*) FROM coaching_attendance a JOIN coaching_class_sessions s ON s.id = a.session_id
          WHERE s.workspace_id = ${ws}::int AND s.session_date = d AND a.status IN ('present', 'late'))::int AS present,
        (SELECT count(*) FROM coaching_attendance a JOIN coaching_class_sessions s ON s.id = a.session_id
          WHERE s.workspace_id = ${ws}::int AND s.session_date = d)::int AS marked
      FROM days ORDER BY d ASC
    `),
    db.execute(sql`
      SELECT s.id, s.full_name, s.nickname,
             count(*) FILTER (WHERE a.status = 'absent')::int AS absences,
             count(*)::int AS marked
      FROM coaching_attendance a
      JOIN coaching_students s ON s.id = a.student_id
      JOIN coaching_class_sessions cs ON cs.id = a.session_id
      WHERE cs.workspace_id = ${ws}::int AND cs.session_date >= current_date - 30
      GROUP BY s.id, s.full_name, s.nickname
      HAVING count(*) FILTER (WHERE a.status = 'absent') > 0
      ORDER BY absences DESC, s.full_name ASC
      LIMIT 6
    `),
  ]);

  const h = head.rows[0] as { students: number; batches: number; new_students: number };
  const mo = money.rows[0] as Record<string, number>;
  const ms = msgs.rows[0] as Record<string, number>;
  const te = tests.rows[0] as { tests_month: number; avg_pct: number | null };
  const at = attendance.rows[0] as { present: number; late: number; absent: number; marked: number };

  return res.json({
    workspace: { name: m.name, role: m.role, planKey: m.planKey },
    counts: {
      students: h.students,
      activeBatches: h.batches,
      newStudentsThisMonth: h.new_students,
    },
    money: {
      openInvoices: mo.open_invoices,
      duesTotal: mo.dues_total,
      overdueCount: mo.overdue_count,
      collectedThisMonth: mo.collected_month,
      pendingClaims: mo.pending_claims,
      pendingClaimsAmount: mo.pending_claims_amount,
    },
    attendance: {
      marked: at.marked,
      present: at.present,
      late: at.late,
      absent: at.absent,
      presentPct: at.marked ? Math.round(((at.present + at.late) / at.marked) * 100) : null,
    },
    messages: {
      queued: ms.queued,
      failed: ms.failed,
      sentLast7Days: ms.sent_7d,
      skipped: ms.skipped,
    },
    tests: {
      thisMonth: te.tests_month,
      averagePct: te.avg_pct,
    },
    series: (series.rows as Array<{ day: string; collected: number; present: number; marked: number }>).map((r) => ({
      day: r.day,
      collected: r.collected,
      attendancePct: r.marked ? Math.round((r.present / r.marked) * 100) : null,
    })),
    absences: (absences.rows as Array<{ id: number; full_name: string; nickname: string | null; absences: number; marked: number }>).map(
      (r) => ({ id: r.id, name: r.full_name, nickname: r.nickname, absences: r.absences, marked: r.marked }),
    ),
  });
});

export default router;
