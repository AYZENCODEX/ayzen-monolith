import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error — plain .mjs test support, no type declarations
import { loadRoutes, invoke, harness } from "./test-support/coaching-harness/runner.mjs";
// @ts-expect-error — resolved by the harness loader to packages/coaching-core/src/index.mjs (real code)
import { can, PERMISSIONS } from "@ayzen/coaching-core";

/**
 * OKASS Android Phase 1C-X — authentication / wrong-role / owner gates for EVERY coaching route.
 *
 * What runs for real: the route files (routes/coaching*.ts), `requireAuth` + `getRequestUser` (middlewares/auth.ts),
 * `requireCoachingPermission` (lib/coaching-access.ts) and `can()` (@ayzen/coaching-core).
 * What is replaced (see test-support/coaching-harness/hooks.mjs): Express (a recording Router), drizzle/@workspace/db
 * (a call-counting stub that answers only the membership lookup), and token verification (a token -> user table).
 *
 * So these tests prove the GATE of each route: with no token / a bad token / no workspace / a teacher-assistant /
 * an owner, the right status comes back and — for every denial — NO query other than the membership lookup ran.
 * They do NOT prove the data layer (tenant filters in SQL: that is 1C-Y), real JWT validation, or the Express mount
 * order (1B pinned that structurally). Nothing here needs a database or network.
 *
 * The table below is the reviewed permission map. A new, removed or re-permissioned route fails this test until
 * the table is updated on purpose.
 */

import { EXPECTED, W as _W, PUBLIC, AUTH_ONLY, type Spec } from "./test-support/coaching-route-table.ts";
void _W;
const PLATFORM_ADMIN_ONLY_ROUTES = new Set(["coaching-ops PUT /coaching/plans/tiers/:key"]); // F10 (1D): owner holds plans.manage but is refused after the gate

const FILES = [...new Set(EXPECTED.map((e) => e[0]))];
const key = (file: string, method: string, path: string) => `${file} ${method} ${path}`;

const OWNER = { token: "tok-owner", userId: 101 };
const ASSISTANT = { token: "tok-assistant", userId: 102 };
const GLOBAL_ADMIN_ASSISTANT = { token: "tok-admin-assistant", userId: 103 }; // site-wide role "admin", but only an assistant here
const STRANGER = { token: "tok-stranger", userId: 104 }; // authenticated, no workspace
const PAUSED_OWNER = { token: "tok-paused-owner", userId: 105 };
const OIDC_ANDROID_OWNER = { token: "tok-oidc-android", userId: 106 }; // OIDC access token minted for okass-android
const OIDC_OTHER_OWNER = { token: "tok-oidc-sylo", userId: 107 }; // OIDC access token minted for another approved client
const PLATFORM_ADMIN_OWNER = { token: "tok-platform-admin", userId: 108 }; // site role "admin" who also owns a workspace

function seed() {
  const h = harness();
  h.tokens.clear(); h.memberships.clear(); h.tableRows.clear();
  h.tokens.set(OWNER.token, { userId: OWNER.userId, role: "user", authType: "session" });
  h.tokens.set(ASSISTANT.token, { userId: ASSISTANT.userId, role: "user", authType: "session" });
  h.tokens.set(GLOBAL_ADMIN_ASSISTANT.token, { userId: GLOBAL_ADMIN_ASSISTANT.userId, role: "admin", authType: "session" });
  h.tokens.set(STRANGER.token, { userId: STRANGER.userId, role: "user", authType: "session" });
  h.tokens.set(PAUSED_OWNER.token, { userId: PAUSED_OWNER.userId, role: "user", authType: "session" });
  h.tokens.set(OIDC_ANDROID_OWNER.token, { userId: OIDC_ANDROID_OWNER.userId, role: "user", authType: "oidc", oidcClientId: "okass-android", scopes: ["openid"] });
  h.tokens.set(OIDC_OTHER_OWNER.token, { userId: OIDC_OTHER_OWNER.userId, role: "user", authType: "oidc", oidcClientId: "sylo", scopes: ["openid"] });
  h.tokens.set(PLATFORM_ADMIN_OWNER.token, { userId: PLATFORM_ADMIN_OWNER.userId, role: "admin", authType: "session" });
  for (const u of [OIDC_ANDROID_OWNER, OIDC_OTHER_OWNER, PLATFORM_ADMIN_OWNER]) h.memberships.set(u.userId, { workspaceId: 1, name: "OKASS", planKey: "pro", status: "active", role: "owner" });
  h.memberships.set(OWNER.userId, { workspaceId: 1, name: "OKASS", planKey: "pro", status: "active", role: "owner" });
  h.memberships.set(ASSISTANT.userId, { workspaceId: 1, name: "OKASS", planKey: "pro", status: "active", role: "assistant" });
  h.memberships.set(GLOBAL_ADMIN_ASSISTANT.userId, { workspaceId: 1, name: "OKASS", planKey: "pro", status: "active", role: "assistant" });
  h.memberships.set(PAUSED_OWNER.userId, { workspaceId: 2, name: "Paused", planKey: "pro", status: "paused", role: "owner" });
}

type Loaded = { file: string; method: string; path: string; handlers: unknown[] };
let routes: Loaded[] = [];
const byKey = new Map<string, Loaded>();

test("every coaching route file loads and registers exactly the reviewed routes", async () => {
  seed();
  routes = [];
  for (const f of FILES) routes.push(...(await loadRoutes(f)));
  for (const r of routes) byKey.set(key(r.file, r.method, r.path), r);
  const actual = routes.map((r) => key(r.file, r.method, r.path)).sort();
  const expected = EXPECTED.map((e) => key(e[0], e[1], e[2])).sort();
  assert.equal(new Set(actual).size, actual.length, "duplicate route registration");
  assert.deepEqual(actual, expected, "coaching routes changed: review the permission, update EXPECTED on purpose");
  assert.equal(routes.length, 121);
});

const guarded = EXPECTED.filter((e) => e[3] !== PUBLIC && e[3] !== AUTH_ONLY);
const authOnly = EXPECTED.filter((e) => e[3] === AUTH_ONLY);
const pub = EXPECTED.filter((e) => e[3] === PUBLIC);

test("unauthenticated: no token and a bad token get 401 and never reach the database (every authenticated route)", async () => {
  seed();
  for (const [file, method, path] of [...guarded, ...authOnly]) {
    const r = byKey.get(key(file, method, path))!;
    const none = await invoke(r, {});
    assert.equal(none.status, 401, `${method} ${path}: no token`);
    assert.equal(none.body?.code, "NO_TOKEN", `${method} ${path}`);
    assert.deepEqual(none.dbCalls, [], `${method} ${path}: no token must not query`);
    const bad = await invoke(r, { token: "forged-or-expired" });
    assert.equal(bad.status, 401, `${method} ${path}: bad token`);
    assert.equal(bad.body?.code, "INVALID_TOKEN", `${method} ${path}`);
    assert.deepEqual(bad.dbCalls, [], `${method} ${path}: bad token must not query`);
  }
});

test("authenticated but no workspace: 404 needsSetup after exactly one membership lookup (permission-gated routes)", async () => {
  seed();
  for (const [file, method, path] of guarded) {
    const r = byKey.get(key(file, method, path))!;
    const out = await invoke(r, { token: STRANGER.token });
    assert.equal(out.status, 404, `${method} ${path}`);
    assert.equal(out.body?.needsSetup, true, `${method} ${path}`);
    assert.deepEqual(out.dbCalls, ["select"], `${method} ${path}: only the membership lookup may run`);
  }
});

test("wrong role: an assistant is denied exactly where can(assistant, permission) is false — 403 FORBIDDEN, one query, no data access", async () => {
  seed();
  let denied = 0, allowed = 0;
  for (const [file, method, path, perm] of guarded) {
    const r = byKey.get(key(file, method, path))!;
    const out = await invoke(r, { token: ASSISTANT.token, params: { id: "1", date: "2026-01-01", studentId: "1", topicId: "1", phone: "01700000000", key: "free" } });
    if (!can("assistant", perm as string)) {
      denied++;
      assert.equal(out.status, 403, `${method} ${path} (${perm}) must deny an assistant`);
      assert.equal(out.body?.code, "FORBIDDEN", `${method} ${path}`);
      assert.deepEqual(out.dbCalls, ["select"], `${method} ${path}: denied before any data access`);
    } else {
      allowed++;
      assert.notEqual(out.body?.code, "FORBIDDEN", `${method} ${path} (${perm}) should allow an assistant`);
      assert.notEqual(out.status, 401, `${method} ${path}`);
    }
  }
  assert.ok(denied > 60, `expected most routes to be owner-only, denied=${denied}`);
  assert.ok(allowed > 10, `expected the assistant-visible routes to pass, allowed=${allowed}`);
});

test("a site-wide admin account is NOT an OKASS owner: the workspace role decides (assistant membership still denied)", async () => {
  seed();
  for (const [file, method, path, perm] of guarded.filter((g) => !can("assistant", g[3] as string))) {
    const r = byKey.get(key(file, method, path))!;
    const out = await invoke(r, { token: GLOBAL_ADMIN_ASSISTANT.token, params: { id: "1" } });
    assert.equal(out.status, 403, `${method} ${path} (${perm})`);
    assert.deepEqual(out.dbCalls, ["select"]);
  }
});

test("owner: every permission-gated route passes the gate (never 401, never FORBIDDEN, never needsSetup)", async () => {
  seed();
  for (const [file, method, path, perm] of guarded) {
    if (PLATFORM_ADMIN_ONLY_ROUTES.has(key(file, method, path))) continue; // covered by the F10 test below
    const r = byKey.get(key(file, method, path))!;
    assert.equal(can("owner", perm as string), true, `owner must hold ${perm}`);
    const out = await invoke(r, { token: OWNER.token, params: { id: "1", date: "2026-01-01", studentId: "1", topicId: "1", phone: "01700000000", key: "free" } });
    assert.notEqual(out.status, 401, `${method} ${path}`);
    assert.notEqual(out.body?.code, "FORBIDDEN", `${method} ${path}`);
    assert.notEqual(out.body?.needsSetup, true, `${method} ${path}`);
    assert.notEqual(out.body?.code, "WORKSPACE_PAUSED", `${method} ${path}`);
    assert.ok(out.dbCalls.length >= 1, `${method} ${path}: the membership lookup must run`);
  }
});

test("paused workspace: owner reads pass the gate, every { write: true } route answers 403 WORKSPACE_PAUSED after one query", async () => {
  seed();
  for (const [file, method, path, perm, write] of guarded) {
    const r = byKey.get(key(file, method, path))!;
    const out = await invoke(r, { token: PAUSED_OWNER.token, params: { id: "1", date: "2026-01-01", studentId: "1", topicId: "1", phone: "01700000000", key: "free" } });
    if (write) {
      assert.equal(out.status, 403, `${method} ${path}`);
      assert.equal(out.body?.code, "WORKSPACE_PAUSED", `${method} ${path}`);
      assert.deepEqual(out.dbCalls, ["select"], `${method} ${path}: no mutation while paused`);
    } else {
      assert.notEqual(out.body?.code, "WORKSPACE_PAUSED", `${method} ${path} (${perm}) is a read`);
    }
  }
});

test("every non-GET route is a { write: true } route (a paused workspace cannot be mutated), except the reviewed exceptions", () => {
  const exceptions = new Set([
    "coaching-ops POST /coaching/batches/merge/preview", // preview only, no write (verified below)
    "coaching POST /coaching/workspace", // bootstrap: a paused workspace does not exist yet
  ]);
  for (const [file, method, path, perm, write] of EXPECTED) {
    if (method === "GET" || perm === PUBLIC) continue;
    if (exceptions.has(key(file, method, path))) continue;
    assert.equal(write, true, `${method} ${path} (${file}) mutates without the paused-workspace check`);
  }
});

test("public webhook routes never demand a user token (they authenticate by signature) and never read a workspace from the caller", async () => {
  seed();
  for (const [file, method, path] of pub) {
    const r = byKey.get(key(file, method, path))!;
    const out = await invoke(r, { headers: { "x-workspace-id": "1" }, body: { workspaceId: 1 } });
    assert.notEqual(out.body?.code, "NO_TOKEN", `${method} ${path} must stay reachable by its provider`);
    assert.ok(!out.dbCalls.includes("insert") && !out.dbCalls.includes("update") && !out.dbCalls.includes("delete"), `${method} ${path}: an unsigned request must not write`);
  }
});

test("the workspace comes from the server: client-supplied workspace ids are ignored", async () => {
  seed();
  // Owner of workspace 1 claims workspace 2 in every place a client could put it. Membership still resolves to workspace 1.
  const { requireCoachingPermission } = await import("./coaching-access.ts");
  const req: any = {
    user: { userId: OWNER.userId, role: "user" }, headers: { "x-workspace-id": "2" }, query: { workspaceId: "2", workspace_id: "2" },
    body: { workspaceId: 2, workspace_id: 2 }, params: { workspaceId: "2" },
  };
  const res: any = { status() { return this; }, json() { return this; } };
  harness().reset(); harness().currentUserId = OWNER.userId;
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  assert.equal(m?.workspaceId, 1, "membership must come from the authenticated user, never from the request");
  assert.equal(m?.role, "owner");
  assert.equal(m?.userId, OWNER.userId);
});

test("permission model: the assistant can only mutate through the reviewed list; money, plans, staff, privacy and messaging are owner-only", () => {
  const assistantMutations = new Set<string>();
  const ownerOnlyMutations = new Set<string>();
  for (const [, method, , perm] of guarded) {
    if (method === "GET") continue;
    (can("assistant", perm as string) ? assistantMutations : ownerOnlyMutations).add(perm as string);
  }
  assert.deepEqual([...assistantMutations].sort(), ["notes.manage", "presence.mark", "requests.create", "students.enroll", "tests.enter"]);
  for (const p of ["payments.verify", "subscription.manage", "billing.pay", "plans.manage", "settings.manage", "messaging.send", "admin.view", "admin.support", "batches.manage", "batches.merge", "students.migrate", "syllabus.manage", "requests.decide"]) {
    assert.ok(ownerOnlyMutations.has(p), `${p} is expected on an owner-only mutation`);
    assert.equal(can("assistant", p), false, `assistant must not hold ${p}`);
    assert.equal(can("owner", p), true, `owner must hold ${p}`);
    assert.equal(can("teacher", p), false);
    assert.equal(can("student", p), false);
  }
  // Every permission a route asks for is a name somebody reviewed (a typo would silently become "owner only").
  const used = new Set(guarded.map((g) => g[3] as string));
  const known = new Set([
    ...(PERMISSIONS.assistant as readonly string[]),
    "payments.view", "payments.verify", "batches.manage", "batches.merge", "students.migrate", "syllabus.manage",
    "settings.manage", "messaging.send", "requests.decide", "admin.view", "admin.support",
    "plans.manage", "subscription.manage", "billing.pay",
  ]);
  for (const p of used) assert.ok(known.has(p), `unreviewed permission name "${p}" used by a route`);
});

test("assistant-readable money: console.view reaches the console summary and plan tiers (finding F6, pinned so a change is deliberate)", () => {
  const readableByAssistant = guarded.filter((g) => g[1] === "GET" && can("assistant", g[3] as string)).map((g) => `${g[1]} ${g[2]}`);
  assert.ok(readableByAssistant.includes("GET /console/summary"));
  assert.ok(!readableByAssistant.some((r) => /payments|invoices|bills|subscription|expenses|discounts|admin/.test(r)), "assistant must not read finance routes");
});

const PARAMS = { id: "1", date: "2026-01-01", studentId: "1", topicId: "1", phone: "01700000000", key: "free" };

test("F7: an OIDC token minted for another client is refused on every authenticated coaching route, before any query", async () => {
  seed();
  for (const [file, method, path] of [...guarded, ...authOnly]) {
    const r = byKey.get(key(file, method, path))!;
    const out = await invoke(r, { token: OIDC_OTHER_OWNER.token, params: PARAMS });
    assert.equal(out.status, 403, `${method} ${path}`);
    assert.equal(out.body?.code, "CLIENT_NOT_ALLOWED", `${method} ${path}`);
    assert.deepEqual(out.dbCalls, [], `${method} ${path}: no query for a refused client`);
  }
});

test("F7: the okass-android OIDC client passes the client check on every route (the role checks still apply)", async () => {
  seed();
  for (const [file, method, path] of [...guarded, ...authOnly]) {
    const r = byKey.get(key(file, method, path))!;
    const out = await invoke(r, { token: OIDC_ANDROID_OWNER.token, params: PARAMS });
    assert.notEqual(out.body?.code, "CLIENT_NOT_ALLOWED", `${method} ${path}`);
    assert.notEqual(out.status, 401, `${method} ${path}`);
  }
});

test("F7: web sessions, API keys and legacy tokens are not restricted by the client allow-list", async () => {
  const { isCoachingClientAllowed, coachingOidcClientIds } = await import("./coaching-client-policy.ts");
  for (const authType of ["session", "apikey", "legacy", undefined]) assert.equal(isCoachingClientAllowed({ authType }, {}), true);
  assert.deepEqual([...coachingOidcClientIds({})], ["okass-android"]);
  assert.deepEqual([...coachingOidcClientIds({ COACHING_OIDC_CLIENT_IDS: "  " })], ["okass-android"]);
  assert.deepEqual([...coachingOidcClientIds({ COACHING_OIDC_CLIENT_IDS: "okass-android, okass-tablet" })], ["okass-android", "okass-tablet"]);
  assert.equal(isCoachingClientAllowed({ authType: "oidc", oidcClientId: "okass-android" }, {}), true);
  assert.equal(isCoachingClientAllowed({ authType: "oidc", oidcClientId: "sylo" }, {}), false);
  assert.equal(isCoachingClientAllowed({ authType: "oidc" }, {}), false, "an OIDC token with no client id is refused");
  assert.equal(isCoachingClientAllowed({ authType: "oidc", oidcClientId: "" }, {}), false);
  assert.equal(isCoachingClientAllowed({ authType: "oidc", oidcClientId: "sylo" }, { COACHING_OIDC_CLIENT_IDS: "okass-android,sylo" }), true);
});

test("F10: only a platform administrator can change a plan price or limit; the owner can read the tiers but not adjust them", async () => {
  seed();
  const put = byKey.get("coaching-ops PUT /coaching/plans/tiers/:key")!;
  const get = byKey.get("coaching-ops GET /coaching/plans/tiers")!;
  const body = { priceBdt: 0, studentLimit: 1 };
  const owner = await invoke(put, { token: OWNER.token, params: PARAMS, body });
  assert.equal(owner.status, 403);
  assert.equal(owner.body?.code, "PLATFORM_ADMIN_ONLY");
  assert.deepEqual(owner.dbCalls, ["select"], "refused after the membership lookup, before any write");
  const assistant = await invoke(put, { token: ASSISTANT.token, params: PARAMS, body });
  assert.equal(assistant.body?.code, "FORBIDDEN");
  const admin = await invoke(put, { token: PLATFORM_ADMIN_OWNER.token, params: PARAMS, body });
  assert.notEqual(admin.body?.code, "PLATFORM_ADMIN_ONLY");
  assert.notEqual(admin.body?.code, "FORBIDDEN");
  assert.ok(admin.dbCalls.length >= 2, "an administrator reaches the tier lookup");
  // The read model tells the app whether to show the edit control (needs a tier row, else the route serves the bare catalog).
  harness().tableRows.set("coachingPlanTiersTable", [{ key: "go", name: "Okas Go", sortOrder: 3, basis: "flat", priceBdt: 1250, priceLabel: "1.25K", studentLimit: 100, note: null }]);
  const readOwner = await invoke(get, { token: OWNER.token });
  const readAdmin = await invoke(get, { token: PLATFORM_ADMIN_OWNER.token });
  assert.equal(readOwner.body?.canAdjust, false);
  assert.equal(readAdmin.body?.canAdjust, true);
});

test("F4: a guardian page can be fetched by link id, scoped to the workspace, without a phone in the URL", async () => {
  seed();
  const route = byKey.get("coaching-ops GET /coaching/guardians/link/:id")!;
  assert.ok(!route.path.includes("phone"));
  const bad = await invoke(route, { token: OWNER.token, params: { id: "abc" } });
  assert.equal(bad.status, 400);
  const missing = await invoke(route, { token: OWNER.token, params: { id: "999" } });
  assert.equal(missing.status, 404, "an id outside the workspace (or unknown) is simply not found");
  const asst = await invoke(route, { token: ASSISTANT.token, params: { id: "1" } });
  assert.equal(asst.status === 403 ? asst.body?.code : "ok", can("assistant", "guardian.view") ? "ok" : "FORBIDDEN");
});

test("tests route: \"today\" is the Dhaka day, so a test dated today is accepted right after Dhaka midnight (UTC still on the previous day)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../routes/coaching-tests.ts", import.meta.url), "utf8");
  assert.match(src, /function todayIso\(\): string \{\s*return todayInDhaka\(\);/);
  assert.doesNotMatch(src, /new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/, "a UTC date must not be used as the app's today");
  const { todayInDhaka } = await import("@ayzen/coaching-core");
  assert.equal(todayInDhaka(new Date("2026-12-12T20:30:00Z")), "2026-12-13", "20:30 UTC is already 02:30 on the 13th in Dhaka");
});
