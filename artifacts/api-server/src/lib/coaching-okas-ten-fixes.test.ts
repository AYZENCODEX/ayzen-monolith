/**
 * Regression coverage for the tenant-scoping fixes made from the Okass-only audit list.
 *
 * Same posture as coaching-okas-fixes.test.ts: these are source/structure assertions because the
 * behaviour lives in drizzle/SQL strings and a behavioural test would need a live database with
 * two seeded workspaces. Each assertion names the exact hole it locks:
 *
 *   #1 student migrate route -> the student id came from the URL and was never checked against the
 *      caller's workspace, so a foreign student could be enrolled into (and leaked through) this
 *      workspace's roster.
 *   #3 student inbox -> the feed queried `coaching_test_marks`, a table that does not exist, so the
 *      whole feed 500'd on the first UNION leg every single time.
 *   #6 loadMembership -> no ORDER BY on a query that can match several coaching_members rows, so the
 *      workspace/role the API acted as could change between requests.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => readFileSync(join(here, "..", rel), "utf8");

test("bug 1: the student migrate route resolves the student inside the caller's workspace", () => {
  const ops = src("routes/coaching-ops.ts");
  const start = ops.indexOf('router.post("/coaching/students/:id/migrate"');
  assert.ok(start > 0, "migrate route is still registered");
  // Handler body runs to the next route registration.
  const next = ops.indexOf("router.post(", start + 10);
  const body = ops.slice(start, next === -1 ? undefined : next);

  assert.match(
    body,
    /\.from\(S\)\s*\.where\(and\(eq\(S\.id, studentId\), eq\(S\.workspaceId, m\.workspaceId\)\)\)/,
    "student must be looked up by (id, workspaceId) before any enrollment write",
  );
  assert.match(body, /if \(!student\)/, "a missing/foreign student must short-circuit");
  // The check has to sit before the enrollment insert, otherwise it protects nothing.
  assert.ok(
    body.indexOf("if (!student)") < body.indexOf(".insert(E)"),
    "the workspace check must run before the enrollment insert",
  );
});

test("bug 3: the student inbox reads coaching_test_results, never the missing coaching_test_marks", () => {
  const app = src("portal/student-app.ts");
  assert.doesNotMatch(app, /coaching_test_marks/, "the nonexistent table must not be queried");
  assert.match(app, /FROM coaching_test_results m/, "feed joins the real results table");
});

test("bug 6: loadMembership picks a deterministic workspace when several memberships exist", () => {
  const access = src("lib/coaching-access.ts");
  const start = access.indexOf("export async function loadMembership");
  assert.ok(start > 0, "loadMembership still exists");
  const body = access.slice(start, access.indexOf("export async function requireCoachingPermission"));
  assert.match(
    body,
    /\.where\(eq\(coachingMembersTable\.userId, userId\)\)\s*[\s\S]*?\.orderBy\(/,
    "membership lookup must order before LIMIT 1",
  );
  assert.ok(body.indexOf(".orderBy(") < body.indexOf(".limit(1)"), "ORDER BY precedes LIMIT 1");
});
