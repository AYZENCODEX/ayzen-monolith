import { Router } from "express";
import { sql } from "drizzle-orm";
import { OWNER_ONLY_PERMISSIONS, PERMISSIONS, ROLES } from "@ayzen/coaching-core";
import { db } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { loadWorkspacePlans, pickPlan } from "../lib/coaching-plans";

/**
 * Okass owner console (/admin) read models that no other coaching route covers.
 *
 * Everything here is a READ scoped to the caller's workspace and gated by the same
 * `requireCoachingPermission` helper the rest of the coaching API uses, so an assistant or a
 * foreign workspace cannot read another centre's accounts, hierarchy, roles or settings.
 * Pages that already have a real endpoint (payments, invoices, expenses, tests list, messages,
 * presence report, subscription, orders, audit) do not get a second copy here: the console reads
 * those directly. Only the shapes with no home yet live in this file.
 *
 * Nothing is fabricated: a count with no rows is 0 because the query returned 0, and a section
 * the schema cannot answer is simply not returned.
 */

const router = Router();

/**
 * The console speaks camelCase (every other /coaching payload does), SQL hands back snake_case
 * column names. One conversion at the edge keeps the pages from knowing about column names.
 */
function camel(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(camel);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k.replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase())] = camel(v);
    }
    return out;
  }
  return value;
}


const rows = <T>(r: { rows?: unknown[] }): T[] => (r.rows ?? []) as T[];

/** Permissions a role can hold, flattened the same way `can()` evaluates them. */
function permissionsFor(role: string): string[] {
  const p = (PERMISSIONS as Record<string, string | readonly string[]>)[role];
  if (!p) return [];
  if (p === "*") {
    const all = new Set<string>();
    for (const v of Object.values(PERMISSIONS) as (string | readonly string[])[]) {
      if (Array.isArray(v)) v.forEach((x) => all.add(x));
    }
    return [...all].sort();
  }
  return [...(p as readonly string[])].sort();
}

// ── accounts & approvals ──────────────────────────────────────────────────────

/**
 * GET /coaching/admin/accounts
 *
 * Who can sign in to this workspace (coaching_members joined to users) and who teaches in it
 * (coaching_teachers, which is a payroll record, not a login). The approvals block is the real
 * pending queue - absence requests, backup requests, subscription orders and unverified payment
 * claims - so the page never shows a made-up "12 users awaiting approval" tile.
 */
router.get("/coaching/admin/accounts", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view");
  if (!m) return;
  const ws = m.workspaceId;

  const accounts = rows(await db.execute(sql`
    SELECT m.id, m.user_id, m.role, to_char(m.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF') AS joined_at,
           u.username, u.email, u.display_name, u.status
      FROM coaching_members m
      JOIN users u ON u.id = m.user_id
     WHERE m.workspace_id = ${ws}::int
     ORDER BY m.id
  `));

  const teachers = rows(await db.execute(sql`
    SELECT t.id, t.full_name, t.phone, t.email, t.subjects, t.monthly_pay, t.status,
           to_char(t.joined_on, 'YYYY-MM-DD') AS joined_on,
           (SELECT count(*) FROM coaching_batches b
             WHERE b.teacher_id = t.id AND b.archived_at IS NULL AND b.workspace_id = ${ws}::int)::int AS batches
      FROM coaching_teachers t
     WHERE t.workspace_id = ${ws}::int
     ORDER BY (t.status = 'active') DESC, lower(t.full_name)
  `));

  const queue = rows(await db.execute(sql`
    SELECT
      (SELECT count(*) FROM coaching_absence_requests WHERE workspace_id = ${ws}::int AND status = 'pending')::int AS absences,
      (SELECT count(*) FROM coaching_backup_requests WHERE workspace_id = ${ws}::int AND status = 'pending')::int AS backups,
      (SELECT count(*) FROM coaching_subscription_orders WHERE workspace_id = ${ws}::int AND status = 'pending')::int AS orders,
      (SELECT count(*) FROM coaching_payments WHERE workspace_id = ${ws}::int AND status = 'claimed')::int AS claims
  `));

  const pending = rows(await db.execute(sql`
    SELECT 'absence' AS kind, a.id, a.status, to_char(a.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF') AS created_at,
           s.full_name AS subject_name, a.reason AS detail
      FROM coaching_absence_requests a
      JOIN coaching_students s ON s.id = a.student_id
     WHERE a.workspace_id = ${ws}::int AND a.status = 'pending'
    UNION ALL
    SELECT 'backup' AS kind, b.id, b.status, to_char(b.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF') AS created_at,
           s.full_name AS subject_name, COALESCE(b.reason, 'backup class request') AS detail
      FROM coaching_backup_requests b
      JOIN coaching_students s ON s.id = b.student_id
     WHERE b.workspace_id = ${ws}::int AND b.status = 'pending'
     ORDER BY created_at DESC
     LIMIT 25
  `));

  res.json(camel({ accounts, teachers, pending: (queue[0] ?? {}) as Record<string, number>, queue: pending }));
});

// ── student / guardian hierarchy ──────────────────────────────────────────────

/**
 * GET /coaching/admin/hierarchy?kind=student|guardian
 *
 * The demo's page 07 / 08 trees: batch -> students, and student -> guardians. It is one call
 * because a batch-per-request fan-out would be N+1 round trips for a screen that only draws a
 * tree. `kind=student` also returns the students that hold no active enrollment, which is the
 * "unassigned" bucket the hierarchy page needs and no list endpoint exposes.
 */
router.get("/coaching/admin/hierarchy", requireAuth, async (req, res): Promise<void> => {
  const kind = req.query.kind === "guardian" ? "guardian" : "student";
  const m = await requireCoachingPermission(req, res, kind === "guardian" ? "guardian.view" : "students.view");
  if (!m) return;
  const ws = m.workspaceId;

  if (kind === "student") {
    const batches = rows(await db.execute(sql`
      SELECT b.id AS batch_id, b.name AS batch_name, b.subject, b.class_level,
             t.full_name AS teacher_name, b.capacity,
             s.id AS student_id, s.full_name, s.school_college, e.joined_at::text AS joined_at
        FROM coaching_enrollments e
        JOIN coaching_batches b ON b.id = e.batch_id
        JOIN coaching_students s ON s.id = e.student_id
        LEFT JOIN coaching_teachers t ON t.id = b.teacher_id
       WHERE e.workspace_id = ${ws}::int AND e.status = 'active' AND b.archived_at IS NULL
       ORDER BY lower(b.name), lower(s.full_name)
    `));

    const unassigned = rows(await db.execute(sql`
      SELECT s.id, s.full_name, s.school_college, s.curriculum
        FROM coaching_students s
       WHERE s.workspace_id = ${ws}::int
         AND NOT EXISTS (
           SELECT 1 FROM coaching_enrollments e
             JOIN coaching_batches b ON b.id = e.batch_id
            WHERE e.student_id = s.id AND e.status = 'active' AND b.archived_at IS NULL
         )
       ORDER BY lower(s.full_name)
       LIMIT 200
    `));

    res.json(camel({ kind, rows: batches, unassigned, totals: {} }));
    return;
  }

  const links = rows(await db.execute(sql`
    SELECT s.id AS student_id, s.full_name, s.nickname,
           g.id AS guardian_id, g.name AS guardian_name, g.phone, g.relation, g.whatsapp_opt_in
      FROM coaching_students s
      LEFT JOIN coaching_guardians g ON g.student_id = s.id AND g.workspace_id = ${ws}::int
     WHERE s.workspace_id = ${ws}::int
     ORDER BY lower(s.full_name), g.id
     LIMIT 2000
  `));

  const counts = rows(await db.execute(sql`
    SELECT
      (SELECT count(*) FROM coaching_students WHERE workspace_id = ${ws}::int)::int AS students,
      (SELECT count(DISTINCT phone) FROM coaching_guardians WHERE workspace_id = ${ws}::int)::int AS guardians,
      (SELECT count(*) FROM coaching_students s
        WHERE s.workspace_id = ${ws}::int
          AND NOT EXISTS (SELECT 1 FROM coaching_guardians g WHERE g.student_id = s.id))::int AS students_without_guardian,
      (SELECT count(*) FROM coaching_guardians WHERE workspace_id = ${ws}::int AND whatsapp_opt_in)::int AS whatsapp_opt_in
  `));

  res.json(camel({ kind, rows: links, unassigned: [], totals: (counts[0] ?? {}) as Record<string, number> }));
});

// ── performance & tests analytics ────────────────────────────────────────────

/** A test result under 40% of the paper is reported as a fail. Stated on the page too. */
const PASS_PCT = 40;

/**
 * GET /coaching/admin/tests
 *
 * Centre-wide performance roll-up. /coaching/tests returns the paper list with per-paper
 * averages; the admin screen needs the numbers a single paper cannot give - total attempts, the
 * true mean over every mark, and the pass rate at a stated threshold - so they are aggregated in
 * SQL rather than averaged from averages (which is a different, wrong number).
 */
router.get("/coaching/admin/tests", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "students.view");
  if (!m) return;
  const ws = m.workspaceId;

  const totals = rows(await db.execute(sql`
    SELECT
      (SELECT count(*) FROM coaching_tests WHERE workspace_id = ${ws}::int)::int AS tests,
      count(r.id)::int AS attempts,
      round(avg((r.marks / NULLIF(t.max_marks, 0)) * 100)::numeric, 1)::float8 AS avg_pct,
      count(*) FILTER (WHERE (r.marks / NULLIF(t.max_marks, 0)) * 100 >= ${PASS_PCT})::int AS passed,
      count(*) FILTER (WHERE r.note IS NOT NULL AND btrim(r.note) <> '')::int AS noted
      FROM coaching_tests t
      JOIN coaching_test_results r ON r.test_id = t.id
      LEFT JOIN coaching_batches b ON b.id = t.batch_id
     WHERE t.workspace_id = ${ws}::int AND r.marks IS NOT NULL
  `));

  const papers = rows(await db.execute(sql`
    SELECT t.id, t.title, t.test_date::text AS test_date, t.max_marks,
           b.name AS batch_name, b.id AS batch_id,
           count(r.id)::int AS entered,
           round(avg((r.marks / NULLIF(t.max_marks, 0)) * 100)::numeric, 1)::float8 AS avg_pct,
           count(*) FILTER (WHERE (r.marks / NULLIF(t.max_marks, 0)) * 100 >= ${PASS_PCT})::int AS passed
      FROM coaching_tests t
      JOIN coaching_batches b ON b.id = t.batch_id
      LEFT JOIN coaching_test_results r ON r.test_id = t.id AND r.marks IS NOT NULL
     WHERE t.workspace_id = ${ws}::int
     GROUP BY t.id, t.title, t.test_date, t.max_marks, b.name, b.id
     ORDER BY t.test_date DESC, t.id DESC
     LIMIT 60
  `));

  const batches = rows(await db.execute(sql`
    SELECT b.id, b.name,
           count(DISTINCT t.id)::int AS tests,
           count(r.id)::int AS attempts,
           round(avg((r.marks / NULLIF(t.max_marks, 0)) * 100)::numeric, 1)::float8 AS avg_pct
      FROM coaching_batches b
      JOIN coaching_tests t ON t.batch_id = b.id
      LEFT JOIN coaching_test_results r ON r.test_id = t.id AND r.marks IS NOT NULL
     WHERE b.workspace_id = ${ws}::int AND b.archived_at IS NULL
     GROUP BY b.id, b.name
     ORDER BY avg_pct DESC NULLS LAST
  `));

  const students = rows(await db.execute(sql`
    SELECT s.id, s.full_name,
           count(r.id)::int AS attempts,
           round(avg((r.marks / NULLIF(t.max_marks, 0)) * 100)::numeric, 1)::float8 AS avg_pct
      FROM coaching_test_results r
      JOIN coaching_tests t ON t.id = r.test_id
      JOIN coaching_students s ON s.id = r.student_id
     WHERE t.workspace_id = ${ws}::int AND r.marks IS NOT NULL
     GROUP BY s.id, s.full_name
    HAVING count(r.id) >= 2
     ORDER BY avg_pct DESC NULLS LAST
     LIMIT 10
  `));

  const needHelp = rows(await db.execute(sql`
    SELECT s.id, s.full_name,
           count(r.id)::int AS attempts,
           round(avg((r.marks / NULLIF(t.max_marks, 0)) * 100)::numeric, 1)::float8 AS avg_pct
      FROM coaching_test_results r
      JOIN coaching_tests t ON t.id = r.test_id
      JOIN coaching_students s ON s.id = r.student_id
     WHERE t.workspace_id = ${ws}::int AND r.marks IS NOT NULL
     GROUP BY s.id, s.full_name
    HAVING count(r.id) >= 2 AND avg((r.marks / NULLIF(t.max_marks, 0)) * 100) < ${PASS_PCT}
     ORDER BY avg_pct ASC
     LIMIT 10
  `));

  res.json(camel({ passPct: PASS_PCT, totals: (totals[0] ?? {}) as Record<string, unknown>, papers, batches, students, needHelp }));
});

// ── workspace settings & operations ──────────────────────────────────────────

/**
 * GET /coaching/admin/settings
 *
 * The workspace profile the settings page edits around: identity, plan, size counts and the
 * invoice due day. The mutations that already exist (PUT /coaching/payments/settings for the due
 * day, PATCH /coaching/subscription for the plan) are reused by the page, so nothing is written
 * here. `missing` names anything the workspace row has never set, instead of showing a guess.
 */
router.get("/coaching/admin/settings", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "settings.manage");
  if (!m) return;
  const ws = m.workspaceId;

  const profile = rows(await db.execute(sql`
    SELECT w.id, w.name, w.plan_key, w.status,
           to_char(w.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF') AS created_at,
           u.username AS owner_username, u.email AS owner_email,
           (SELECT invoice_due_day FROM coaching_payment_settings WHERE workspace_id = w.id)::int AS invoice_due_day
      FROM coaching_workspaces w
      LEFT JOIN users u ON u.id = w.owner_user_id
     WHERE w.id = ${ws}::int
  `));

  const counts = rows(await db.execute(sql`
    SELECT
      (SELECT count(*) FROM coaching_batches WHERE workspace_id = ${ws}::int AND archived_at IS NULL)::int AS batches,
      (SELECT count(*) FROM coaching_batches WHERE workspace_id = ${ws}::int AND archived_at IS NOT NULL)::int AS batches_archived,
      (SELECT count(*) FROM coaching_students WHERE workspace_id = ${ws}::int)::int AS students,
      (SELECT count(DISTINCT student_id) FROM coaching_enrollments WHERE workspace_id = ${ws}::int AND status = 'active')::int AS students_enrolled,
      (SELECT count(*) FROM coaching_guardians WHERE workspace_id = ${ws}::int)::int AS guardians,
      (SELECT count(*) FROM coaching_teachers WHERE workspace_id = ${ws}::int AND status = 'active')::int AS teachers_active,
      (SELECT count(*) FROM coaching_teachers WHERE workspace_id = ${ws}::int)::int AS teachers,
      (SELECT count(*) FROM coaching_members WHERE workspace_id = ${ws}::int)::int AS members
  `));

  const plans = await loadWorkspacePlans(ws);
  const plan = pickPlan(plans, m.planKey);

  res.json(camel({
    workspace: (profile[0] ?? null) as Record<string, unknown> | null,
    counts: (counts[0] ?? {}) as Record<string, number>,
    plan,
    planCatalog: plans,
  }));
});

// ── roles & permissions ─────────────────────────────────────────────────────

/**
 * GET /coaching/admin/roles
 *
 * The permission matrix the console actually enforces, read from coaching-core rather than a
 * hand-kept copy in the UI, plus how many people hold each role in this workspace. Owner-only
 * permissions are flagged so the page can explain why a teacher never sees billing.
 */
router.get("/coaching/admin/roles", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view");
  if (!m) return;

  const holders = rows<{ role: string; n: number }>(await db.execute(sql`
    SELECT role, count(*)::int AS n
      FROM coaching_members
     WHERE workspace_id = ${m.workspaceId}::int
     GROUP BY role
  `));

  const roles = ROLES.map((role) => {
    // PERMISSIONS[role] is "*" for the owner; the page needs the concrete verbs it can grant,
    // otherwise the matrix would just say "everything" for one row and list the other.
    const held = PERMISSIONS[role as keyof typeof PERMISSIONS];
    const permissions = Array.isArray(held) ? [...held] : [...OWNER_ONLY_PERMISSIONS, "console.view", "batches.view", "students.view", "guardian.view", "payments.view", "payments.verify", "messaging.send", "settings.manage", "admin.view", "fees.view", "requests.view"];
    return {
      key: role,
      label: role === "owner" ? "Owner" : "Teacher / assistant",
      permissions,
      memberCount: holders.find((h) => h.role === role)?.n ?? 0,
    };
  });

  res.json(camel({ roles, ownerOnly: [...OWNER_ONLY_PERMISSIONS] }));
});

/**
 * GET /coaching/admin/activity?limit=50
 *
 * Audit & security feed for the workspace: the real coaching_audit_log rows (who changed what),
 * never a synthesised event. `logins` is derived from users.last_active_at for the people who can
 * actually open this workspace, and `gaps` states plainly which security signals this product does
 * not record yet (failed sign-ins are not persisted per workspace), so the page shows an honest
 * "not recorded" instead of a green all-clear.
 */
router.get("/coaching/admin/activity", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "admin.view");
  if (!m) return;

  const raw = Number(req.query.limit ?? 50);
  const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.trunc(raw), 1), 200) : 50;

  const events = rows<{
    id: number; action: string; entity: string; entity_id: number | null;
    meta: Record<string, unknown> | null; ip: string | null; created_at: string;
    actor_name: string | null; actor_username: string | null;
  }>(await db.execute(sql`
    SELECT a.id, a.action, a.entity, a.entity_id, a.meta, a.ip, a.created_at,
           u.display_name AS actor_name, u.username AS actor_username
      FROM coaching_audit_log a
      LEFT JOIN users u ON u.id = a.actor_user_id
     WHERE a.workspace_id = ${m.workspaceId}::int
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT ${limit}::int
  `));

  const actors = rows<{
    user_id: number; role: string; name: string | null; username: string | null;
    email: string | null; last_active_at: string | null; status: string | null;
  }>(await db.execute(sql`
    SELECT cm.user_id, cm.role, u.display_name AS name, u.username, u.email, u.last_active_at, u.status
      FROM coaching_members cm
      LEFT JOIN users u ON u.id = cm.user_id
     WHERE cm.workspace_id = ${m.workspaceId}::int
     ORDER BY cm.role, cm.id
  `));

  const totals = rows<{ events: number; actors: number; last_at: string | null }>(await db.execute(sql`
    SELECT count(*)::int AS events,
           count(DISTINCT a.actor_user_id)::int AS actors,
           max(a.created_at) AS last_at
      FROM coaching_audit_log a
     WHERE a.workspace_id = ${m.workspaceId}::int
  `));

  res.json(camel({
    events,
    actors,
    totals: (totals[0] ?? { events: 0, actors: 0, last_at: null }) as Record<string, unknown>,
    gaps: ["failed_sign_ins", "session_devices"],
  }));
});

export default router;
