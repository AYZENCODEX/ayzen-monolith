/**
 * teacher-portal-tenant-scope.test.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Source audit for the legacy teacher/office routes on `/portal/teacher/*`.
 *
 * The defect these lock down: those four routes sat behind `requireAdmin` — a
 * *platform* role check with no tenant in it — and the service helpers they
 * called matched rows on the bare student id:
 *
 *   - `listStudentsForTeacher()` had no WHERE clause at all, so one call
 *     returned the first 500 students across every coaching centre;
 *   - `studentExists(id)` answered for any workspace's student;
 *   - `createTeacherNote()` inserted a note (default visibility flipped to
 *     'student' on request) onto any workspace's student;
 *   - `linkStudentToUser(id, userId)` matched on `id` alone, so a caller could
 *     rebind, or revoke, another centre's portal account.
 *
 * None of that is expressible as a unit test without a database, so — like
 * link-code-security.test.ts — this asserts the properties that only exist in
 * the SQL text and the Express wiring.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const read = (rel: string): string =>
  readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");

const ROUTE = read("../routes/student-portal.ts");
const SERVICE = read("./portal-service.ts");

const routeBlock = (path: string): string => {
  const start = ROUTE.indexOf(`router.${path.includes("DELETE") ? "delete" : "get"}`);
  return ROUTE;
};

/** Every `/portal/teacher/...` registration line, in source order. */
const teacherRoutes = (): string[] =>
  (ROUTE.match(/router\.(?:get|post|delete|put)\("\/portal\/teacher\/[^\n]*/g) ?? []);

/** The handler body that follows a given registration until the next one. */
const handlerBody = (registration: string): string => {
  const start = ROUTE.indexOf(registration);
  assert.ok(start >= 0, `registration not found: ${registration}`);
  const next = ROUTE.indexOf('router.', start + registration.length);
  return ROUTE.slice(start, next === -1 ? ROUTE.length : next);
};

// ── 1. Auth + tenant gate on every teacher route ─────────────────────────────

test("every /portal/teacher route is authenticated", () => {
  const routes = teacherRoutes();
  assert.equal(routes.length, 4, "expected the four teacher/office routes");
  for (const line of routes) {
    assert.match(line, /requireAuth/, `route without requireAuth: ${line}`);
  }
});

/** Source with comments stripped: the old gate is still *described* in the
 *  file's threat-model block, and only the executable code matters here. */
const ROUTE_CODE = ROUTE.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("the platform admin role is no longer the gate on tenant routes", () => {
  // `requireAdmin` is a PDP/admin-role check: it proves "an AYZEN admin", not
  // "a member of this coaching workspace". It must not guard the teacher routes
  // and must not even be imported here, or the old bypass can creep back.
  assert.doesNotMatch(ROUTE_CODE, /requireAdmin/);
});

test("every /portal/teacher route resolves the caller's own workspace", () => {
  for (const line of teacherRoutes()) {
    const body = handlerBody(line);
    assert.match(
      body,
      /requireCoachingPermission\(req, res, "/,
      `route does not resolve a coaching workspace: ${line}`,
    );
    assert.match(body, /m\.workspaceId/, `route never passes a workspace: ${line}`);
  }
});

test("the routes demand a real coaching permission, writes guarded as writes", () => {
  assert.match(
    handlerBody('router.get("/portal/teacher/students", requireAuth'),
    /requireCoachingPermission\(req, res, "students\.view"\)/,
  );
  assert.match(
    handlerBody('router.post("/portal/teacher/students/:studentId/notes", requireAuth'),
    /requireCoachingPermission\(req, res, "notes\.manage", \{ write: true \}\)/,
  );
  for (const line of teacherRoutes().filter((r) => !r.includes('"/portal/teacher/students",'))) {
    if (line.includes(":studentId/link")) {
      assert.match(
        handlerBody(line),
        /requireCoachingPermission\(req, res, "students\.enroll", \{ write: true \}\)/,
        `link route not gated as a write on students.enroll: ${line}`,
      );
    }
  }
});

// ── 2. The workspace reaches every statement ─────────────────────────────────

test("listStudentsForTeacher requires a workspace and filters on it", () => {
  assert.match(SERVICE, /export async function listStudentsForTeacher\(workspaceId: number/);
  const start = SERVICE.indexOf("export async function listStudentsForTeacher(");
  const body = SERVICE.slice(start, SERVICE.indexOf("export async function", start + 10));
  assert.match(body, /WHERE s\.workspace_id = \$\{workspaceId\}/, "student list is not workspace-scoped");
  assert.match(body, /e\.workspace_id = \$\{workspaceId\}/, "enrollment join is not workspace-scoped");
  assert.match(body, /b\.workspace_id = \$\{workspaceId\}/, "batch join is not workspace-scoped");
});

test("studentExists cannot answer for a foreign student", () => {
  assert.match(SERVICE, /export async function studentExists\(\s*studentId: number,\s*workspaceId: number,?\s*\)/);
  const start = SERVICE.indexOf("export async function studentExists(");
  const body = SERVICE.slice(start, SERVICE.indexOf("export async function", start + 10));
  assert.match(body, /WHERE id = \$\{studentId\} AND workspace_id = \$\{workspaceId\}/);
});

test("createTeacherNote inserts only for a student inside the workspace", () => {
  const start = SERVICE.indexOf("export async function createTeacherNote(");
  const body = SERVICE.slice(start, SERVICE.indexOf("/**", start));
  assert.match(body, /workspaceId: number/);
  assert.match(
    body,
    /FROM coaching_students s\s+WHERE s\.id = \$\{input\.studentId\} AND s\.workspace_id = \$\{input\.workspaceId\}/,
    "note insert is not constrained to the caller's workspace",
  );
});

test("linkStudentToUser cannot rebind or revoke a foreign student", () => {
  const start = SERVICE.indexOf("export async function linkStudentToUser(");
  const body = SERVICE.slice(start, SERVICE.indexOf("export async function", start + 10));
  assert.match(body, /workspaceId: number/);
  assert.match(
    body,
    /WHERE id = \$\{studentId\} AND workspace_id = \$\{workspaceId\}/,
    "portal rebinding still matches the bare student id",
  );
});

// ── 3. The routes pass the resolved workspace, and leave an audit trail ──────

test("no teacher route calls a service helper without its workspace", () => {
  for (const helper of ["listStudentsForTeacher(", "studentExists(", "linkStudentToUser("]) {
    let idx = ROUTE.indexOf(helper);
    while (idx !== -1) {
      const call = ROUTE.slice(idx, idx + 120);
      assert.match(
        call,
        /m\.workspaceId/,
        `${helper} called without the caller's workspace: ${call.split("\n")[0]}`,
      );
      idx = ROUTE.indexOf(helper, idx + helper.length);
    }
  }
});

test("every teacher-side mutation writes an audit row", () => {
  const mutations = teacherRoutes().filter((r) => !r.includes("router.get("));
  assert.equal(mutations.length, 3, "expected note + link + unlink");
  for (const line of mutations) {
    const body = handlerBody(line);
    assert.match(body, /await writeAudit\(\{/, `mutation with no audit row: ${line}`);
    assert.match(body, /workspaceId: m\.workspaceId/, `audit row without workspace: ${line}`);
    assert.match(body, /actorUserId: m\.userId/, `audit row without actor: ${line}`);
  }
});
