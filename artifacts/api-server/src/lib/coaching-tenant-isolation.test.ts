/**
 * Regression coverage for the Okass tenant-isolation fixes from the security audit.
 *
 * These are source/structure assertions on purpose, the same posture as
 * coaching-okas-ten-fixes.test.ts and attachment-disposition-wiring.test.ts: the behaviour lives in
 * SQL strings that only run against a live Postgres with two seeded workspaces, so without these a
 * refactor could quietly drop a `workspace_id` predicate and no test would go red.
 *
 * Each test names the exact hole it locks:
 *
 *   #1 POST /coaching/tests/:id/results/:studentId/file
 *      test id and student id came from the URL and were never checked against the caller's
 *      workspace, and the INSERT ... ON CONFLICT (test_id, student_id) DO UPDATE overwrote whatever
 *      row already held that pair. A teacher in workspace A could therefore attach a file to
 *      workspace B's paper, or replace workspace B's stored answer script.
 *
 *   #2 PATCH /coaching/tests/:id
 *      `topicId` from the body went straight into the UPDATE. The create path validates it belongs
 *      to the batch; the edit path did not, so a test could point at another tenant's syllabus topic.
 *
 *   #3 POST /coaching/tests/:id/marks
 *      the roster query filtered on `batch_id` and status only, so marks could be written against an
 *      enrollment row that belongs to a different workspace.
 *
 *   #4 GET /coaching/tests/:id
 *      the roster and the LEFT JOINed results were not workspace-scoped, so a student moved between
 *      workspaces surfaced the previous tenant's marks, notes and answer-script links.
 *
 *   #5 POST /coaching/messages/run
 *      called a global sweep: one workspace's click queued and drained every tenant's pending
 *      WhatsApp traffic (their guardians, their monthly message cap).
 *
 *   #6 POST /coaching/broadcast
 *      fans out up to 500 guardian messages per call and had no write-rate limiter.
 *
 *   #7 POST /coaching/privacy/consents
 *      mirrored the consent onto coaching_guardians by id alone, with no workspace predicate.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => readFileSync(join(here, "..", rel), "utf8");

/** The handler body of `router.<verb>(path` up to the next route registration. */
function handler(file: string, verb: "get" | "post" | "patch" | "delete", path: string): string {
  const text = src(file);
  const start = text.indexOf(`router.${verb}("${path}"`);
  assert.ok(start > 0, `${verb.toUpperCase()} ${path} is still registered in ${file}`);
  const rest = text.slice(start + 10);
  const next = rest.search(/router\.(get|post|patch|put|delete)\(/);
  return next === -1 ? rest : rest.slice(0, next);
}

const tests = "routes/coaching-tests.ts";

test("#1 attaching a result file requires the test in my workspace and the student on its roster", () => {
  const body = handler(tests, "post", "/tests/:id/results/:studentId/file");

  // the test id from the URL must be resolved inside the caller's workspace
  assert.match(
    body,
    /SELECT id, batch_id FROM coaching_tests WHERE id = \$\{id\}::int AND workspace_id = \$\{m\.workspaceId\}::int/,
    "the paper must be looked up by (id, workspaceId)",
  );
  assert.match(body, /if \(!test\)/, "a foreign or missing test must 404 instead of writing");
  assert.match(body, /code: "NOT_ON_ROSTER"/, "a student outside the roster must be rejected");

  // the roster itself must be scoped on both the enrollment and the student row
  assert.match(body, /e\.workspace_id = \$\{m\.workspaceId\}::int AND s\.workspace_id = \$\{m\.workspaceId\}::int/);

  // the upsert may only touch a row this workspace owns, and a lost race must not throw on .id
  assert.match(body, /ON CONFLICT \(test_id, student_id\) DO UPDATE[\s\S]*?WHERE coaching_test_results\.workspace_id = \$\{m\.workspaceId\}::int/);
  assert.match(body, /if \(up\.rows\.length === 0\)/);

  // the gate has to run before the write, otherwise it protects nothing
  assert.ok(
    body.indexOf("if (!onRoster)") < body.indexOf("INSERT INTO coaching_test_results"),
    "the roster check must run before the insert",
  );
});

test("#2 editing a test rejects a topic id that is not in that test's batch", () => {
  const body = handler(tests, "patch", "/tests/:id");

  assert.match(
    body,
    /SELECT id FROM coaching_batch_topics\s*\n\s*WHERE id = \$\{v\.topicId\}::int AND batch_id = \$\{Number\(row\.batch_id\)\}::int AND workspace_id = \$\{m\.workspaceId\}::int/,
    "topicId from the body must be proven to sit in this test's batch and workspace",
  );
  assert.match(body, /code: "BAD_TOPIC"/);
  assert.ok(
    body.indexOf('code: "BAD_TOPIC"') < body.indexOf("UPDATE coaching_tests"),
    "the topic check must run before the update",
  );
});

test("#3 entering marks only accepts students enrolled in my workspace", () => {
  const body = handler(tests, "post", "/tests/:id/marks");

  assert.match(body, /FROM coaching_enrollments e\s*\n\s*JOIN coaching_students s ON s\.id = e\.student_id\s*\n\s*WHERE e\.workspace_id = \$\{m\.workspaceId\}::int AND s\.workspace_id = \$\{m\.workspaceId\}::int/,
    "the marks roster must filter enrollment and student by workspace");
});

test("#4 reading one test keeps the roster and its results inside my workspace", () => {
  const body = handler(tests, "get", "/tests/:id");

  assert.match(body, /LEFT JOIN coaching_test_results r ON r\.test_id = \$\{id\}::int AND r\.student_id = s\.id\s*\n\s*AND r\.workspace_id = \$\{m\.workspaceId\}::int/,
    "results from another workspace must not be joined onto my roster");
  assert.match(body, /WHERE e\.workspace_id = \$\{m\.workspaceId\}::int AND s\.workspace_id = \$\{m\.workspaceId\}::int/,
    "the roster query must be workspace-scoped");
});

test("#5 a manual message sweep only touches the caller's workspace", () => {
  const route = handler("routes/coaching-messages.ts", "post", "/messages/run");
  assert.match(route, /runMessageSweep\(m\.workspaceId\)/, "the route must pass its own workspace into the sweep");

  const lib = src("lib/coaching-messaging.ts");
  assert.match(lib, /export async function queueInvoiceMessages\(workspaceId\?: number/);
  assert.match(lib, /export async function queueAlertMessages\(workspaceId\?: number/);
  assert.match(lib, /export async function drainMessages\(workspaceId\?: number/);
  assert.match(lib, /export async function runMessageSweep\(workspaceId\?: number/);

  // every leg of the sweep must be able to narrow by workspace
  assert.match(lib, /AND i\.workspace_id = \$\{workspaceId\}::int/);
  assert.match(lib, /AND a\.workspace_id = \$\{workspaceId\}::int/);
  assert.match(lib, /AND workspace_id = \$\{workspaceId\}::int/);
  assert.match(lib, /queueInvoiceMessages\(workspaceId\)/);
  assert.match(lib, /drainMessages\(workspaceId\)/);

  // the background cron stays global: no argument means "every workspace"
  const cron = src("lib/coaching-message-cron.ts");
  assert.match(cron, /runMessageSweep\(\)/, "the scheduled sweep must still cover all workspaces");
});

test("#6 broadcast fan-out carries the sensitive-write rate limiter", () => {
  const file = "routes/coaching-finance-comms.ts";
  assert.match(src(file), /import \{ sensitiveWriteLimiter \} from "\.\.\/middlewares\/security";/);
  const body = handler(file, "post", "/coaching/broadcast");
  assert.match(body.split("\n")[0], /sensitiveWriteLimiter/, "the limiter must sit on the route, not only be imported");
});

test("#7 the consent mirror only updates a guardian of my own workspace", () => {
  const body = handler("routes/coaching-privacy.ts", "post", "/coaching/privacy/consents");
  assert.match(
    body,
    /\.where\(and\(eq\(coachingGuardiansTable\.id, guardianId\), eq\(coachingGuardiansTable\.workspaceId, m\.workspaceId\)\)\)/,
    "the guardians update must be scoped by workspace, not by id alone",
  );
});
