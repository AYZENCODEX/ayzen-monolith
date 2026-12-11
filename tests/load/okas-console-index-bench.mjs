/**
 * Before/after evidence for migrations/152_okas_load_foundations.sql.
 *
 * Replicates the Okas console summary statements (routes/coaching-console.ts:
 * latest-session head, today rollup, 14-day present/marked series, 30-day
 * absence rollup) on an in-process Postgres (PGlite, real PG planner) seeded
 * with 240k sessions / 1.44M attendance rows, runs EXPLAIN ANALYZE, creates the
 * new index and re-runs.
 *
 *   npm i --no-save @electric-sql/pglite && node tests/load/okas-console-index-bench.mjs
 *
 * Measured on that replica (synthetic uniform data, not prod):
 *   latest session date    32.21ms -> 0.06ms
 *   today rollup           28.50ms -> 0.34ms
 *   14-day series         428.50ms -> 1.74ms
 *   30-day absence rollup  40.04ms -> 5.50ms
 */
import { PGlite } from "@electric-sql/pglite";

const db = await new PGlite();
await db.exec(`
CREATE TABLE coaching_workspaces (id serial primary key, name text);
CREATE TABLE coaching_batches (id serial primary key, workspace_id int not null, name text);
CREATE TABLE coaching_class_sessions (
  id serial primary key,
  workspace_id int not null,
  batch_id int not null,
  session_date date not null,
  taught_topic_id int
);
CREATE INDEX coaching_class_sessions_batch_date_idx ON coaching_class_sessions(batch_id, session_date);
CREATE TABLE coaching_students (id serial primary key, workspace_id int not null, full_name text, nickname text);
CREATE TABLE coaching_attendance (
  id serial primary key,
  workspace_id int not null,
  session_id int not null,
  student_id int not null,
  status text not null
);
CREATE UNIQUE INDEX coaching_attendance_session_student_idx ON coaching_attendance(session_id, student_id);
CREATE INDEX coaching_attendance_workspace_student_idx ON coaching_attendance(workspace_id, student_id);
CREATE TABLE coaching_payments (id serial primary key, workspace_id int, invoice_id int, method text, amount int, status text, verified_at timestamp);
CREATE INDEX coaching_payments_ws_status_idx ON coaching_payments(workspace_id, status, verified_at);
`);

// ~200 workspaces x 20 batches x 60 sessions = 240k sessions; 1.4M attendance rows.
await db.exec(`
INSERT INTO coaching_workspaces (name) SELECT 'ws ' || g FROM generate_series(1,200) g;
INSERT INTO coaching_batches (workspace_id, name)
  SELECT w, 'batch ' || w || '-' || b FROM generate_series(1,200) w, generate_series(1,20) b;
INSERT INTO coaching_students (workspace_id, full_name, nickname)
  SELECT 1 + (g % 200), 'Student ' || g, 's' || g FROM generate_series(1,20000) g;
INSERT INTO coaching_class_sessions (workspace_id, batch_id, session_date)
  SELECT b.workspace_id, b.id, current_date - ((s * 3) % 730)
  FROM coaching_batches b, generate_series(1,60) s;
INSERT INTO coaching_attendance (workspace_id, session_id, student_id, status)
  SELECT s.workspace_id, s.id, 1 + ((s.id * 7 + k) % 20000),
         (ARRAY['present','present','late','absent'])[1 + ((s.id + k) % 4)]
  FROM coaching_class_sessions s, generate_series(1,6) k;
`);

const count = await db.query(`SELECT (SELECT count(*) FROM coaching_class_sessions) sessions, (SELECT count(*) FROM coaching_attendance) attendance`);
console.log("seeded:", JSON.stringify(count.rows[0]));
await db.exec("ANALYZE");

const ws = 42;
const days = 14;
const stmts = {
  "head: latest session date for workspace":
    `SELECT max(session_date) FROM coaching_class_sessions WHERE workspace_id = ${ws}`,
  "today rollup (marked/present on the latest date)":
    `SELECT count(*) FILTER (WHERE a.status = 'present') present, count(*) marked
       FROM coaching_attendance a JOIN coaching_class_sessions s ON s.id = a.session_id
      WHERE s.workspace_id = ${ws}
        AND s.session_date = (SELECT max(session_date) FROM coaching_class_sessions WHERE workspace_id = ${ws})`,
  [`series: ${days}-day present/marked per day`]:
    `WITH days AS (SELECT generate_series(current_date - ${days - 1}, current_date, interval '1 day')::date AS d)
     SELECT d::text,
       (SELECT count(*) FROM coaching_attendance a JOIN coaching_class_sessions s ON s.id = a.session_id
         WHERE s.workspace_id = ${ws} AND s.session_date = d AND a.status IN ('present','late'))::int present,
       (SELECT count(*) FROM coaching_attendance a JOIN coaching_class_sessions s ON s.id = a.session_id
         WHERE s.workspace_id = ${ws} AND s.session_date = d)::int marked
     FROM days ORDER BY d`,
  "30-day absence rollup":
    `SELECT s.id, s.full_name, count(*) FILTER (WHERE a.status='absent') absences, count(*) marked
       FROM coaching_attendance a
       JOIN coaching_students s ON s.id = a.student_id
       JOIN coaching_class_sessions cs ON cs.id = a.session_id
      WHERE cs.workspace_id = ${ws} AND cs.session_date >= current_date - 30
      GROUP BY s.id, s.full_name HAVING count(*) FILTER (WHERE a.status='absent') > 0
      ORDER BY absences DESC, s.full_name LIMIT 6`,
};

async function run(label) {
  const out = {};
  for (const [name, sql] of Object.entries(stmts)) {
    const plan = await db.query(`EXPLAIN (ANALYZE, FORMAT TEXT) ${sql}`);
    const lines = plan.rows.map((r) => Object.values(r)[0]);
    const exec = lines.find((l) => l.includes("Execution Time"));
    const scan = lines.find((l) => l.includes("Seq Scan") || l.includes("Index")) ?? "";
    out[name] = {
      executionTimeMs: exec ? Number(exec.replace(/[^0-9.]/g, "")) : null,
      plan: lines.slice(0, 6).join(" | ").replace(/  +/g, " "),
    };
  }
  console.log(`\n== ${label}`);
  for (const [k, v] of Object.entries(out)) console.log(`${v.executionTimeMs?.toFixed(2)} ms  ${k}\n    ${v.plan}`);
  return out;
}

// Warm cache so the comparison is about the index, not about disk reads.
const before = await run("BEFORE index (prod schema today)");

await db.exec(`CREATE INDEX IF NOT EXISTS coaching_class_sessions_workspace_date_idx ON coaching_class_sessions(workspace_id, session_date)`);
await db.exec("ANALYZE");
const after = await run("AFTER coaching_class_sessions(workspace_id, session_date)");

console.log("\n== summary");
for (const k of Object.keys(stmts)) {
  const b = before[k].executionTimeMs, a = after[k].executionTimeMs;
  const pct = b && a ? (((b - a) / b) * 100).toFixed(1) : "n/a";
  console.log(`${k}: ${b?.toFixed(2)}ms -> ${a?.toFixed(2)}ms (${pct}% faster)`);
}
await db.close();
