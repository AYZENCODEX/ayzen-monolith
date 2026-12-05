/**
 * link-code-security.test.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Two kinds of coverage the pure unit tests cannot give:
 *
 * 1. A source audit of the route, the service and the migration. These assert
 *    the properties that only exist in SQL/Express wiring: requireAuth on every
 *    route, the workspace + permission gate on the staff side, the exact
 *    single-statement redeem (row lock + portal_user_id IS NULL + consumed_at
 *    flip), no plaintext code persisted, no code in an audit row or log line,
 *    and no raw code in server-readable client storage.
 * 2. A concurrency model: the same redemption decision the SQL enforces, driven
 *    through N simultaneous attempts, proving exactly one winner per code and
 *    exactly one winner per student.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { evaluateRedemption, type LinkCodeRow } from "./link-codes";

const read = (rel: string): string =>
  readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");

const ROUTE = read("../routes/student-link.ts");
const SERVICE = read("./link-code-service.ts");
const MIGRATION = read("../../../../migrations/143_okass_student_link_codes.sql");
const CLIENT_API = read("../../../ayzen/src/lib/student-link-api.ts");
const STUDENT_PORTAL_PAGE = read("../../../ayzen/src/pages/user/student-portal.tsx");

// ── 1. Route wiring ──────────────────────────────────────────────────────────

test("every student-link route requires authentication", () => {
  const registrations = ROUTE.match(/router\.(get|post|delete|put)\([^\n]*/g) ?? [];
  assert.ok(registrations.length >= 4, "expected the student and staff routes to be registered");
  for (const line of registrations) {
    assert.match(line, /requireAuth/, `route without requireAuth: ${line}`);
  }
});

test("redeem identity comes from the token, never from the request body", () => {
  assert.match(ROUTE, /const userId = getRequestUserId\(req\)/);
  assert.doesNotMatch(ROUTE, /body[^\n]*\bstudentId\b/, "a client must not name the student it links to");
  assert.doesNotMatch(ROUTE, /body[^\n]*\buserId\b/);
  assert.doesNotMatch(ROUTE, /query[^\n]*\bstudentId\b/);
  // The only body field redeem reads is the code itself.
  assert.match(ROUTE, /rawCode: \(req\.body as \{ code\?: unknown \} \| undefined\)\?\.code/);
});

test("staff routes are gated by permission and scoped to the caller's workspace", () => {
  assert.match(ROUTE, /requireCoachingPermission\(req, res, "students\.enroll", \{ write \}\)/);
  // Mutations pass write:true, the list read passes write:false.
  assert.match(ROUTE, /requireStaff\(req, res, true\)/);
  assert.match(ROUTE, /requireStaff\(req, res, false\)/);
  assert.match(ROUTE, /workspaceId: m\.workspaceId/);
});

test("a 401 short circuits before any lookup", () => {
  const redeemStart = ROUTE.indexOf('"/portal/student/redeem"');
  const body = ROUTE.slice(redeemStart, redeemStart + 900);
  assert.ok(body.indexOf("status(401)") < body.indexOf("redeemLinkCode("), "auth check must precede the service call");
});

test("redeem is rate limited twice: window plus failure throttle", () => {
  assert.match(ROUTE, /rateLimit\(\{/);
  assert.match(ROUTE, /new AttemptThrottle\(/);
  assert.match(ROUTE, /redeemLimiter/);
  assert.match(ROUTE, /skipSuccessfulRequests: true/);
  assert.match(ROUTE, /keyGenerator:[\s\S]{0,200}userId/);
  assert.match(ROUTE, /redeemThrottle\.check\(key\)/);
  assert.match(ROUTE, /redeemThrottle\.recordFailure\(key\)/);
  assert.match(ROUTE, /redeemThrottle\.recordSuccess\(key\)/);
  assert.match(ROUTE, /status\(429\)/);
});

test("the one-time code response is not cacheable", () => {
  assert.match(ROUTE, /res\.setHeader\("Cache-Control", "no-store"\)/);
});

test("the route never logs a code or a hash", () => {
  const logLines = ROUTE.match(/console\.[a-z]+\([^\n]*/g) ?? [];
  for (const line of logLines) {
    assert.doesNotMatch(line, /\bcode\b|compact|codeHash|rawCode/i, `log line leaks a code: ${line}`);
  }
  assert.doesNotMatch(ROUTE, /code_hash/);
});

test("link-status discloses nothing before redemption", () => {
  const start = ROUTE.indexOf('"/portal/student/link-status"');
  const body = ROUTE.slice(start, start + 700);
  assert.match(body, /findStudentForUser\(userId\)/);
  // Only the caller's own identity fields, and all null while unlinked.
  assert.match(body, /linked: !!identity/);
  assert.match(body, /studentCode: identity\?\.studentCode \?\? null/);
  assert.match(body, /fullName: identity\?\.fullName \?\? null/);
  assert.doesNotMatch(body, /req\.params|req\.query/);
});

// ── 2. Service: the SQL is the guarantee ─────────────────────────────────────

test("redeem is a single atomic statement with row lock and both guards", () => {
  const start = SERVICE.indexOf("async function redeemLinkCode");
  const body = SERVICE.slice(start);
  const sqlStart = body.indexOf("WITH picked AS");
  const sqlEnd = body.indexOf("`)", sqlStart);
  const statement = body.slice(sqlStart, sqlEnd);

  assert.match(statement, /FOR UPDATE/, "the code row must be locked");
  assert.match(statement, /portal_user_id IS NULL/, "an already linked student must not be re-bound");
  assert.match(statement, /consumed_at IS NULL/, "a consumed code must not be reusable");
  assert.match(statement, /revoked_at IS NULL/);
  assert.match(statement, /expires_at > NOW()/, "expiry is enforced in SQL, not only in JS");
  // The bind happens before the claim, and the claim is what the response needs.
  assert.ok(statement.indexOf("UPDATE coaching_students") < statement.indexOf("consumed_at = NOW()"));
  assert.match(statement, /portal_user_id = \$\{args\.userId\}/);
  assert.match(statement, /consumed_by_user_id = \$\{args\.userId\}/);
  // One statement = one transaction: no separate "check then update" window.
  assert.equal((statement.match(/UPDATE coaching_students/g) ?? []).length, 1);
});

test("the bound student always comes from the code row, never from input", () => {
  const start = SERVICE.indexOf("async function redeemLinkCode");
  const body = SERVICE.slice(start, start + 3000);
  assert.match(body, /studentId: hit\.student_id/);
  assert.match(body, /workspaceId: hit\.workspace_id/);
  assert.doesNotMatch(body, /args\.(studentId|workspaceId)/, "redeem takes no target from the caller");
});

test("creation is workspace scoped and revokes the previous live code", () => {
  assert.match(SERVICE, /WHERE id = \$\{args\.studentId\} AND workspace_id = \$\{args\.workspaceId\}\s+FOR UPDATE/);
  assert.match(SERVICE, /if \(student\.portal_user_id != null\) throw new LinkCodeError\("student_already_linked"\)/);
  assert.match(SERVICE, /SET revoked_at = NOW\(\), revoked_by_user_id/);
  assert.match(SERVICE, /AND consumed_at IS NULL\s+AND revoked_at IS NULL\s+RETURNING id/);
});

test("only a hash is written and only the create response carries a raw code", () => {
  const insertStart = SERVICE.indexOf("INSERT INTO coaching_student_link_codes");
  const insert = SERVICE.slice(insertStart, insertStart + 400);
  assert.match(insert, /code_hash/);
  assert.match(insert, /\$\{codeHash\}/);
  assert.doesNotMatch(insert, /\$\{compact\}|\$\{args\.rawCode\}/, "raw code must never reach the database");
  assert.match(SERVICE, /code: formatLinkCode\(compact\)/, "the reveal is the create return value");
  // List/read paths select explicit metadata columns only.
  const select = SERVICE.slice(SERVICE.indexOf("SELECT id, student_id, created_at"), SERVICE.indexOf("SELECT id, student_id, created_at") + 200);
  assert.doesNotMatch(select, /code_hash/);
});

test("rejections carry no student data, audit rows carry ids only", () => {
  // Every LinkCodeError message is a fixed sentence about the code, not a record.
  const messages = SERVICE.slice(SERVICE.indexOf("const MESSAGE"), SERVICE.indexOf("};", SERVICE.indexOf("const MESSAGE")));
  assert.doesNotMatch(messages, /name|guardian|phone|batch|studentCode/i);
  const metaBlocks = SERVICE.match(/meta: \{[^}]*\}/g) ?? [];
  assert.ok(metaBlocks.length >= 4);
  for (const block of metaBlocks) {
    assert.doesNotMatch(block, /\bcode:|\bcodeHash|compact|rawCode/, `audit meta leaks a code: ${block}`);
  }
  assert.match(SERVICE, /"portal\.link_code\.regenerate" : "portal\.link_code\.create"/);
  assert.match(SERVICE, /action: "portal\.link_code\.redeem"/);
  assert.match(SERVICE, /action: "portal\.link_code\.redeem_failed"/);
  assert.match(SERVICE, /action: "portal\.link_code\.revoke"/);
});

test("the service never logs a code or a hash", () => {
  assert.doesNotMatch(SERVICE, /console\.(log|info|debug|warn)\(/);
  const errorLines = SERVICE.match(/console\.error\([^\n]*/g) ?? [];
  for (const line of errorLines) assert.doesNotMatch(line, /compact|codeHash|rawCode/);
});

test("revoke only ever affects an unused, unrevoked code", () => {
  const start = SERVICE.indexOf("async function revokeLinkCode");
  const body = SERVICE.slice(start, start + 1200);
  assert.match(body, /AND consumed_at IS NULL\s+AND revoked_at IS NULL/);
  assert.match(body, /WHERE id = \$\{args\.codeId\}\s+AND student_id = \$\{args\.studentId\}\s+AND workspace_id = \$\{args\.workspaceId\}/);
});

// ── 3. Migration ─────────────────────────────────────────────────────────────

test("the migration stores a hash, allows one live code per student, and adds no plaintext column", () => {
  assert.match(MIGRATION, /code_hash TEXT NOT NULL/);
  assert.doesNotMatch(MIGRATION, /^\s*code\s+TEXT/m, "no plaintext code column");
  assert.match(MIGRATION, /UNIQUE \(code_hash\)/);
  assert.match(MIGRATION, /CREATE UNIQUE INDEX[\s\S]{0,160}ON coaching_student_link_codes \(student_id\)[\s\S]{0,80}WHERE consumed_at IS NULL AND revoked_at IS NULL/);
  assert.match(MIGRATION, /CREATE TABLE IF NOT EXISTS/);
  assert.match(MIGRATION, /REFERENCES coaching_students\(id\) ON DELETE CASCADE/);
  assert.match(MIGRATION, /workspace_id INTEGER NOT NULL/);
});

// ── 4. Client storage ────────────────────────────────────────────────────────

test("the browser client never persists a code or puts it in a URL", () => {
  assert.doesNotMatch(CLIENT_API, /localStorage\.setItem/);
  assert.doesNotMatch(CLIENT_API, /sessionStorage\.setItem/);
  assert.doesNotMatch(CLIENT_API, /\?code=|&code=/);
  assert.doesNotMatch(CLIENT_API, /document\.cookie/);
  assert.match(CLIENT_API, /body: JSON\.stringify\(\{ code \}\)/);
});

test("the student link form hands off to the invite route and offers no student picker", () => {
  // The portal used to accept a typed code; it now only opens the one-time
  // invite link, so the token is the only thing on the wire and the student
  // never picks which record to bind. The typed-code API stays for compat.
  const start = STUDENT_PORTAL_PAGE.indexOf("function LinkStudentCard");
  const body = STUDENT_PORTAL_PAGE.slice(start, start + 2600);
  assert.match(body, /window\.location\.assign\(`\/student-invite\/\$\{match\[1\]\}`\)/);
  assert.doesNotMatch(body, /redeemStudentLinkCode/);
  assert.doesNotMatch(body, /studentId/);
  assert.match(STUDENT_PORTAL_PAGE, /error\.code === "NO_STUDENT_RECORD"/, "an unlinked account must land on the link form");
});

// ── 5. Concurrency model ─────────────────────────────────────────────────────
//
// This mirrors the SQL contract: serialise the decision, re-read state inside
// the critical section, then apply the same guard order the statement uses.

interface StudentState {
  portalUserId: number | null;
}

interface CodeState extends LinkCodeRow {
  codeHash: string;
}

class Store {
  codes = new Map<string, CodeState>();
  students = new Map<number, StudentState>();
  private tail: Promise<unknown> = Promise.resolve();

  /** Single transaction at a time, exactly like the row lock in the SQL. */
  private critical<T>(fn: () => T): Promise<T> {
    const run = this.tail.then(fn);
    this.tail = run.catch(() => undefined);
    return run;
  }

  addCode(hash: string, row: Partial<LinkCodeRow> = {}): CodeState {
    const code: CodeState = {
      id: row.id ?? this.codes.size + 1,
      workspaceId: row.workspaceId ?? 1,
      studentId: row.studentId ?? 10,
      expiresAt: row.expiresAt ?? new Date(Date.now() + 60_000),
      consumedAt: row.consumedAt ?? null,
      revokedAt: row.revokedAt ?? null,
      codeHash: hash,
    };
    this.codes.set(hash, code);
    this.students.set(code.studentId, this.students.get(code.studentId) ?? { portalUserId: null });
    return code;
  }

  redeem(hash: string, userId: number, now = new Date()): Promise<string> {
    return this.critical(() => {
      const code = this.codes.get(hash) ?? null;
      const student = code ? this.students.get(code.studentId) : undefined;
      const decision = evaluateRedemption(code, now, student?.portalUserId != null);
      if (!decision.ok) return decision.reason;
      if (this.students.get((code as CodeState).studentId)!.portalUserId !== null) return "student_already_linked";
      this.students.set((code as CodeState).studentId, { portalUserId: userId });
      (code as CodeState).consumedAt = now;
      return "ok";
    });
  }
}

test("concurrent redemption of one code has exactly one winner", async () => {
  const store = new Store();
  store.addCode("hash-a", { id: 1, studentId: 10 });

  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => store.redeem("hash-a", 100 + i)));
  assert.equal(results.filter((r) => r === "ok").length, 1, "one code, one binding");
  assert.equal(results.filter((r) => r === "code_used").length, 7);
  assert.ok(store.students.get(10)!.portalUserId !== null);
  assert.ok(store.codes.get("hash-a")!.consumedAt !== null);
});

test("two live codes racing for one student bind at most one account", async () => {
  const store = new Store();
  store.addCode("hash-a", { id: 1, studentId: 10 });
  store.addCode("hash-b", { id: 2, studentId: 10 });

  const results = await Promise.all([store.redeem("hash-a", 200), store.redeem("hash-b", 201)]);
  assert.equal(results.filter((r) => r === "ok").length, 1);
  assert.equal(results.filter((r) => r === "student_already_linked").length, 1);
  const winner = store.students.get(10)!.portalUserId;
  assert.ok(winner === 200 || winner === 201);
});

test("a code minted for one student never binds another student's record", async () => {
  const store = new Store();
  store.addCode("hash-a", { id: 9, studentId: 77 });
  store.addCode("hash-b", { id: 10, studentId: 78 });

  // Two users redeem two codes in parallel: each lands on the student its own
  // code was minted for, and neither can reach the other's record.
  assert.deepEqual(await Promise.all([store.redeem("hash-a", 500), store.redeem("hash-b", 501)]), ["ok", "ok"]);
  assert.equal(store.students.get(77)!.portalUserId, 500);
  assert.equal(store.students.get(78)!.portalUserId, 501);
});
