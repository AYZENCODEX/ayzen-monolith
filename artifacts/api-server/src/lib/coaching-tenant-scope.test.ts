import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
// @ts-expect-error — plain .mjs test support, no type declarations
import { loadRoutes, invoke, harness } from "./test-support/coaching-harness/runner.mjs";

/**
 * OKASS Android Phase 1C-Y — cross-workspace (IDOR) checks for every coaching route, without a database.
 *
 * Method: the real route code runs as the OWNER of workspace 1, handed ids that do not exist in that workspace (999) and
 * decoy "workspaceId" values that name another tenant (424242) in the body, query, params and headers. The harness
 * records every query the handler issues (table, WHERE tree, inserted values, raw SQL text + bound values). Then:
 *   - every query on a tenant table (a table whose schema has a `workspaceId` column, read from lib/db/src/schema) must
 *     be constrained to workspace 1 (a `workspaceId = 1` condition, `workspace_id` + 1 in raw SQL, or inserted
 *     workspaceId = 1);
 *   - the decoy tenant id must never appear in any query;
 *   - no coaching route writes a table that has no workspace column (plan catalog, plans), apart from the reviewed one.
 *
 * What this proves: for the queries a handler issues BEFORE it stops (validation, "not found" for the foreign id, ...),
 * the tenant filter is present and comes from the server-resolved membership. What it does NOT prove: queries a handler
 * only reaches after reading a real row (the stub returns no rows), the semantics of the SQL, constraints/FKs, or that
 * Postgres returns nothing for a foreign id. Those need the DB-backed cases in docs/OKASS_ANDROID_PROGRESS.md (BLOCKED).
 */
const here = dirname(fileURLToPath(import.meta.url));
const schemaDir = resolve(here, "../../../../lib/db/src/schema");
const WS = 1; // the caller's workspace (from membership)
const DECOY = 424242; // another tenant's id, supplied by the "client"
const MISSING = 999; // an id that does not belong to workspace 1
const today = new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10); // "today" in Dhaka (UTC+6, no DST), as the app computes it

const FILES = ["coaching-batches", "coaching-billing", "coaching-console", "coaching-finance-comms", "coaching-gateway", "coaching-messages", "coaching-notes", "coaching-ops", "coaching-payments", "coaching-presence-report", "coaching-presence", "coaching-privacy", "coaching-students", "coaching-syllabus", "coaching-tests", "coaching"];

/** Tables with a `workspaceId` column, read from the Drizzle schema (so a new table is covered automatically). */
function tenantTables(): Map<string, boolean> {
  const out = new Map<string, boolean>();
  for (const f of readdirSync(schemaDir).filter((x) => x.startsWith("coaching"))) {
    const s = readFileSync(resolve(schemaDir, f), "utf8");
    const re = /export const (\w+)\s*=\s*pgTable\(\s*"([^"]+)"\s*,\s*\{([\s\S]*?)\n\}\s*[,)]/g;
    for (let m = re.exec(s); m; m = re.exec(s)) out.set(m[1]!, /\bworkspaceId\s*:/.test(m[3]!));
  }
  return out;
}

const BODY: Record<string, unknown> = {
  studentId: MISSING, batchId: MISSING, fromBatchId: MISSING, toBatchId: MISSING, enrollmentId: MISSING, teacherId: MISSING, guardianId: MISSING,
  kind: "percent", value: 10, category: "rent", amount: 100, name: "Physics A", body: "hello", title: "Quiz", subject: "Physics",
  fullName: "A B", phone: "01712345678", email: "a@b.co", guardianName: "G", guardianPhone: "01712345678", reason: "r", note: "n",
  date: today, period: "2026-01", invoiceDueDay: 5, dueAt: "2026-01-05", audience: "batch", teacherIds: [MISSING], batchIds: [MISSING],
  records: [{ studentId: MISSING, status: "present" }], marks: [{ studentId: MISSING, score: 5 }], orderedIds: [MISSING, MISSING + 1],
  subjects: "math", monthlyPay: 100, capacity: 30, monthlyFee: 500, maxMarks: 100, text: "t", method: "cash", spentOn: today,
  status: "active", priceBdt: 1000, studentLimit: 10,
};
/** Route-specific bodies where the validators insist on a particular shape (error messages in the explore run told us). */
const OVERRIDES: Record<string, Record<string, unknown>> = {
  "POST /coaching/batches": { subject: "Physics", classLevel: "Class 9", classDays: ["sat", "mon"], startTime: "16:00", endTime: "17:30", institutionType: "specific", institutionNames: ["X School"], curriculumType: "specific", curriculumValues: ["Physics"], name: "Physics A", capacity: 30, monthlyFee: 500 },
  "POST /coaching/admin/orders": { planKey: "pro", amount: 100 },
  "POST /coaching/students/:id/migrate": { targetBatchId: MISSING },
  "POST /coaching/batches/merge/preview": { targetBatchId: MISSING, sourceBatchIds: [MISSING + 1] },
  "POST /coaching/batches/merge": { targetBatchId: MISSING, sourceBatchIds: [MISSING + 1], confirm: true },
  "PUT /coaching/batches/:id/attendance/:date": { records: [{ studentId: MISSING, status: "present" }] },
  "POST /coaching/privacy/consents": { guardianId: MISSING, status: "opted_in" },
  "POST /coaching/privacy/requests": { studentId: MISSING, kind: "export" },
  "PATCH /coaching/enrollments/:id": { status: "dropped" },
  "POST /coaching/batches/:id/topics/reorder": { orderedIds: [MISSING, MISSING + 1] },
  "POST /tests": { testDate: today, title: "Quiz", batchId: MISSING, maxMarks: 100, name: "Quiz" },
  "POST /tests/:id/results/:studentId/file": { fileUrl: "https://example.com/a.pdf" },
  "POST /coaching/admin/support": { subject: "need help", body: "please look" },
  "PATCH /coaching/admin/support/:id": { action: "close" },
  "PATCH /coaching/admin/orders/:id": { status: "paid" },
};

/** Routes whose handler cannot reach a tenant query with this harness, with the reason. Pinned: the list may not grow silently. */
const NOT_EXERCISED: Record<string, string> = {
  "POST /invoices/:id/gateway-link": "returns 503 GATEWAY_NOT_CONFIGURED before any query (provider config is checked first)",
  "POST /messages/run": "returns 503 WHATSAPP_NOT_CONFIGURED before any query (provider config is checked first)",
  "PUT /coaching/plans/tiers/:key": "first query reads the global plan catalog (no workspace column) and 404s for an unknown key; the write is scoped (see test below)",
  "GET /coaching/me": "reads only the membership row (userId); no tenant table",
  "POST /coaching/workspace": "membership-only when the caller already has a workspace; the creation path is tested separately",
};

function walk(n: any, f: (x: any) => void): void {
  if (!n || typeof n !== "object") return;
  f(n);
  if (Array.isArray(n)) n.forEach((x) => walk(x, f));
  else for (const v of Object.values(n)) walk(v, f);
}
const isCol = (x: any, name: string) => x && x.__col === true && x.name === name;

/** Does this query constrain tenant `ws`? */
function constrainsTo(q: any, ws: number): boolean {
  let ok = false;
  const look = (root: any) => walk(root, (x) => {
    if (x.__op === "eq" || x.__op === "inArray") {
      const [a, b] = x.args;
      const val = isCol(a, "workspaceId") ? b : isCol(b, "workspaceId") ? a : undefined;
      if (val === ws || (Array.isArray(val) && val.includes(ws))) ok = true;
    }
    if (x.__sql === true) {
      const text = (x.strings as string[]).join("?");
      const vals = x.values as unknown[];
      if (/workspace_id/i.test(text) && vals.some((v) => v === ws)) ok = true;
      // The workspace row itself is keyed by id: `FROM coaching_workspaces w ... WHERE w.id = <ws>`.
      if (/coaching_workspaces\s+\w+[\s\S]*\bWHERE\s+\w+\.id\s*=\s*$/i.test(text.split("?").slice(0, 1).join("")) && vals.some((v) => v === ws)) ok = true;
    }
  });
  look(q.where); (q.on as any[]).forEach(look); if (q.sql) look(q.sql);
  if (q.kind === "insert") {
    const rows = Array.isArray(q.values) ? q.values : [q.values];
    ok = rows.length > 0 && rows.every((v: any) => v && v.workspaceId === ws);
  }
  return ok;
}
const mentions = (q: any, needle: number): boolean => JSON.stringify([q.where, q.on, q.values, q.set, q.sql], (_k, v) => (typeof v === "function" ? undefined : v)).includes(String(needle));
const rawTouchesTenant = (q: any) => q.kind === "execute" && (q.sql?.strings ?? []).some((s: string) => /\bcoaching_\w+/i.test(s)) ;

let routes: any[] = [];
const tenant = tenantTables();
const OWNER = { token: "tok-owner", userId: 101 };
const STRANGER = { token: "tok-stranger", userId: 104 };
function seed() {
  const h = harness();
  h.tokens.clear(); h.memberships.clear();
  h.tokens.set(OWNER.token, { userId: OWNER.userId, role: "user", authType: "session" });
  h.tokens.set(STRANGER.token, { userId: STRANGER.userId, role: "user", authType: "session" });
  h.memberships.set(OWNER.userId, { workspaceId: WS, name: "OKASS", planKey: "pro", status: "active", role: "owner" });
}

test("schema scan finds the tenant tables (guards against the regex silently matching nothing)", () => {
  assert.ok(tenant.size >= 25, `scanned ${tenant.size} coaching tables`);
  for (const t of ["coachingBatchesTable", "coachingStudentsTable", "coachingInvoicesTable", "coachingPaymentsTable", "coachingEnrollmentsTable", "coachingGuardiansTable", "coachingAttendanceTable", "coachingMessagesTable", "coachingNotesTable"]) {
    assert.equal(tenant.get(t), true, `${t} must be a tenant table`);
  }
  for (const t of ["coachingPlansTable", "coachingPlanTiersTable", "coachingWorkspacesTable"]) assert.equal(tenant.get(t), false, `${t} is global`);
});

test("owner of workspace 1 with foreign ids and a decoy tenant: every tenant query is scoped to workspace 1, none names the decoy", async () => {
  seed();
  routes = [];
  for (const f of FILES) routes.push(...(await loadRoutes(f)));
  const h = harness();
  const violations: string[] = [];
  const exercised: string[] = [];
  const notExercised: string[] = [];
  for (const r of routes) {
    if (r.path === "/gateway" || r.path === "/whatsapp") continue; // signature-authenticated webhooks, no caller tenant
    const k = `${r.method} ${r.path}`;
    const out = await invoke(r, {
      token: OWNER.token,
      params: { id: String(MISSING), studentId: String(MISSING), topicId: String(MISSING), phone: "01712345678", date: today, key: "pro", workspaceId: String(DECOY) },
      query: { workspaceId: DECOY, workspace_id: DECOY, batchId: MISSING, studentId: MISSING },
      body: { ...BODY, ...(OVERRIDES[k] ?? {}), workspaceId: DECOY, workspace_id: DECOY },
      headers: { "x-workspace-id": String(DECOY) },
    });
    const qs = (h.dbQueries as any[]).slice(1); // [0] is the membership lookup by userId
    let touched = 0;
    for (const q of qs) {
      assert.equal(mentions(q, DECOY), false, `${k}: a query used the client-supplied tenant id ${DECOY}`);
      const tenantTable = (q.tables as string[]).some((t) => tenant.get(t) === true);
      const globalTable = (q.tables as string[]).some((t) => tenant.get(t) === false);
      if (globalTable && (q.kind === "insert" || q.kind === "update" || q.kind === "delete") && !(q.tables as string[]).some((t) => tenant.get(t) === true)) {
        violations.push(`${k}: writes global table ${q.tables.join(",")}`);
      }
      if (tenantTable || rawTouchesTenant(q)) {
        touched++;
        if (!constrainsTo(q, WS)) violations.push(`${k}: ${q.kind} ${q.tables.join(",") || "(raw sql)"} is not constrained to workspace ${WS}`);
      }
    }
    (touched > 0 ? exercised : notExercised).push(k);
    void out;
  }
  assert.deepEqual(violations, [], `tenant scoping violations:\n${violations.join("\n")}`);
  assert.deepEqual(notExercised.sort(), Object.keys(NOT_EXERCISED).sort(), "the set of routes this test cannot exercise changed: justify or fix");
  assert.ok(exercised.length >= 90, `exercised ${exercised.length} routes`);
});

test("every route that takes an :id for a tenant row issues an id-AND-workspace condition (a foreign id cannot match)", async () => {
  seed();
  const h = harness();
  const missing: string[] = [];
  let idRoutes = 0;
  for (const r of routes) {
    if (!/:(id|studentId|topicId)\b/.test(r.path)) continue;
    const k = `${r.method} ${r.path}`;
    idRoutes++;
    await invoke(r, {
      token: OWNER.token,
      params: { id: String(MISSING), studentId: String(MISSING), topicId: String(MISSING), date: today, phone: "01712345678", key: "pro" },
      body: { ...BODY, ...(OVERRIDES[k] ?? {}) },
    });
    for (const q of (h.dbQueries as any[]).slice(1)) {
      const hasId = mentions(q, MISSING);
      const tenantQ = (q.tables as string[]).some((t) => tenant.get(t) === true) || rawTouchesTenant(q);
      if (hasId && tenantQ && !constrainsTo(q, WS)) missing.push(`${k}: ${q.kind} ${q.tables.join(",") || "(raw)"}`);
    }
  }
  assert.ok(idRoutes >= 50, `expected many :id routes, saw ${idRoutes}`);
  assert.deepEqual(missing, [], `queries that match a foreign id without a workspace condition:\n${missing.join("\n")}`);
});

test("workspace creation: the owner of a new workspace is the authenticated caller, never a client-supplied user", async () => {
  seed();
  const h = harness();
  const route = routes.find((r) => r.method === "POST" && r.path === "/coaching/workspace");
  assert.ok(route);
  await invoke(route, { token: STRANGER.token, body: { name: "My Institute", ownerUserId: DECOY, userId: DECOY, role: "owner", workspaceId: DECOY } });
  const inserts = (h.dbQueries as any[]).filter((q) => q.kind === "insert");
  assert.ok(inserts.length >= 1, "creation path must insert a workspace");
  const ws = inserts.find((q) => q.tables.includes("coachingWorkspacesTable"));
  assert.ok(ws, "expected an insert into coachingWorkspacesTable");
  assert.equal(ws.values.ownerUserId, STRANGER.userId);
  assert.equal(mentions(ws, DECOY), false);
});

test("plan override write is scoped to the caller's workspace (the tier it reads is the shared catalog)", async () => {
  seed();
  const h = harness();
  const route = routes.find((r) => r.method === "PUT" && r.path === "/coaching/plans/tiers/:key");
  assert.ok(route);
  await invoke(route, { token: OWNER.token, params: { key: "pro" }, body: { priceBdt: 1000, studentLimit: 10, workspaceId: DECOY } });
  const writes = (h.dbQueries as any[]).filter((q) => q.kind === "insert" || q.kind === "delete" || q.kind === "update");
  // The stub returns no tier row, so the handler stops at 404 before writing; the write path is source-checked instead.
  assert.equal(writes.length, 0);
  const src = readFileSync(resolve(here, "../routes/coaching-ops.ts"), "utf8");
  const block = src.slice(src.indexOf('router.put("/coaching/plans/tiers/:key"'), src.indexOf('router.put("/coaching/plans/tiers/:key"') + 2600);
  assert.match(block, /\.delete\(PO\)\.where\(and\(eq\(PO\.workspaceId, m\.workspaceId\)/);
  assert.match(block, /\.values\(\{ workspaceId: m\.workspaceId, planKey: key/);
});
