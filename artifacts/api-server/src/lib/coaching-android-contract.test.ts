import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
// @ts-expect-error — plain .mjs test support, no type declarations
import { loadRoutes, invoke, harness } from "./test-support/coaching-harness/runner.mjs";
// @ts-expect-error — plain .mjs test support, no type declarations
import { responseKeys } from "./test-support/coaching-harness/source-shapes.mjs";
import { EXPECTED } from "./test-support/coaching-route-table.ts";
// @ts-expect-error — resolved by the harness loader to packages/coaching-core/src/index.mjs (real code)
import * as core from "@ayzen/coaching-core";

/**
 * OKASS Android Phase 1D-Y — the versioned API contract (docs/contracts/okass-android-api.v1.json) matches the route code.
 *
 *  1. Every contract endpoint is a real route, and its public path follows the mount rules.
 *  2. Every response key the route's `res.json({...})` literals can send is in the contract, and the contract names nothing
 *     the code does not send (so a renamed or removed field fails here). Mutation routes that return the result of a helper
 *     are pinned by the keys of the object their handler returns.
 *  3. For endpoints that answer on an empty workspace the harness really calls the route and checks keys AND value types.
 *  4. The enums in the contract equal the core's exports; the error envelope and every error code the contract lists is
 *     something the code can really send.
 * Depth: top-level keys, enums, errors, date/money conventions. Nested objects are pinned screen by screen in Phases 5-12.
 * NOT proven: values for non-empty data (needs real rows), or that Postgres produces these types for real queries.
 */
const here = dirname(fileURLToPath(import.meta.url));
const routesDir = resolve(here, "../routes");
const contract = JSON.parse(readFileSync(resolve(here, "../../../../docs/contracts/okass-android-api.v1.json"), "utf8"));
const OWNER = "tok-owner";

const publicPath = (local: string) => (local === "/console/summary" ? "/api/coaching/console/summary" : `/api${local}`);
const typeOf = (v: unknown) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);

test("contract header: version, scope, conventions", () => {
  assert.equal(contract.contract, "okass-android-api");
  assert.match(contract.version, /^1\.\d+\.\d+$/);
  assert.equal(contract.basePath, "/api");
  for (const k of ["dates", "money", "ids", "nullable", "pagination", "unknownFields"]) assert.ok(contract.conventions[k], `convention ${k}`);
  assert.equal(contract.endpoints.length, 37);
  assert.equal(new Set(contract.endpoints.map((e: any) => e.id)).size, 37, "endpoint ids are unique");
});

test("every contract endpoint is a real, authenticated, permission-gated route with the right public path", () => {
  const table = new Map(EXPECTED.map((e) => [`${e[1]} ${e[2]}`, e]));
  for (const ep of contract.endpoints) {
    const row = table.get(`${ep.method} ${ep.localPath}`);
    assert.ok(row, `${ep.id}: not a coaching route`);
    assert.equal(row![0], ep.routeFile, ep.id);
    // Permission gated, or (only the price list and `/coaching/me`) auth-only. Never a public webhook.
    assert.ok(typeof row![3] === "string" && row![3] !== "public", `${ep.id}: must be authenticated`);
    if (row![3] === "auth-only") assert.ok(["/coaching/plans", "/coaching/me"].includes(ep.localPath), `${ep.id}: only the price list and the identity route may be auth-only`);
    assert.equal(ep.path, publicPath(ep.localPath), ep.id);
    assert.equal(ep.id, `${ep.method} ${ep.path}`);
  }
});

test("response keys: the contract and the route's JSON literals agree (renames and removals fail here)", () => {
  for (const ep of contract.endpoints) {
    const contractKeys = Object.keys(ep.response.keys).sort();
    if (ep.method === "GET" || ep.id.endsWith("/payments/generate")) {
      const src = responseKeys(routesDir, ep.routeFile, ep.method, ep.localPath).success as string[];
      if (ep.response.extraKeysPossible) {
        for (const k of src) assert.ok(contractKeys.includes(k), `${ep.id}: code sends "${k}", contract does not list it`);
      } else {
        assert.deepEqual(contractKeys, src, `${ep.id}: contract and route disagree`);
      }
    } else {
      // Mutations return the object a helper builds; pin each key in the handler's own source text.
      const handler = routeSource(ep.routeFile, ep.method, ep.localPath);
      for (const k of contractKeys) assert.match(handler, new RegExp(`\\b${k}\\b`), `${ep.id}: "${k}" no longer appears in the handler`);
    }
  }
});

function routeSource(file: string, method: string, path: string): string {
  const src = readFileSync(resolve(routesDir, `${file}.ts`), "utf8");
  const start = src.indexOf(`router.${method.toLowerCase()}("${path}"`);
  assert.notEqual(start, -1, `${method} ${path}`);
  const next = src.indexOf("\nrouter.", start + 10);
  return src.slice(start, next === -1 ? src.length : next);
}

test("empty-workspace responses: HTTP 200, exactly the contract keys, and the contract's value types", async () => {
  const h = harness();
  h.tokens.clear(); h.memberships.clear(); h.tableRows.clear();
  h.tokens.set(OWNER, { userId: 1, role: "user", authType: "session" });
  h.memberships.set(1, { workspaceId: 1, name: "OKASS", planKey: "pro", status: "active", role: "owner" });
  const files = [...new Set(contract.endpoints.map((e: any) => e.routeFile))] as string[];
  const routes = new Map<string, any>();
  for (const f of files) for (const r of await loadRoutes(f)) routes.set(`${r.method} ${r.path}`, r);
  let checked = 0;
  for (const ep of contract.endpoints) {
    if (!ep.response.verifiedBy.includes("runtime-empty-data")) continue;
    const out = await invoke(routes.get(`${ep.method} ${ep.localPath}`), { token: OWNER, params: { id: "1", date: "2026-12-12" } });
    assert.equal(out.status, 200, ep.id);
    assert.deepEqual(Object.keys(out.body).sort(), Object.keys(ep.response.keys).sort(), `${ep.id}: runtime keys`);
    for (const [k, t] of Object.entries<string>(ep.response.keys)) {
      if (t === "any") continue;
      assert.equal(typeOf(out.body[k]), t, `${ep.id}.${k}`);
    }
    checked++;
  }
  assert.ok(checked >= 18, `only ${checked} endpoints were checked at runtime`);
});

test("enums in the contract equal the core's (a changed status list fails here)", () => {
  const map: Record<string, unknown> = {
    invoice: core.INVOICE_STATUSES, payment: core.PAYMENT_STATUSES, paymentMethod: core.PAYMENT_METHODS, attendance: core.ATTENDANCE_STATUSES,
    enrollment: core.ENROLLMENT_STATUSES, batch: core.BATCH_STATUSES, absenceRequest: core.ABSENCE_REQUEST_STATUSES,
    backupClass: core.BACKUP_CLASS_STATUSES, message: core.MESSAGE_STATUSES, weekDays: core.WEEK_DAYS, role: core.ROLES,
  };
  assert.deepEqual(Object.keys(contract.enums).sort(), Object.keys(map).sort());
  for (const [k, v] of Object.entries(map)) assert.deepEqual(contract.enums[k], [...(v as string[])], `enum ${k}`);
});

test("error envelope: every listed code is one the code really sends, and the live gates answer in exactly that shape", async () => {
  const sources = EXPECTED.map((e) => e[0]).filter((f, i, a) => a.indexOf(f) === i).map((f) => readFileSync(resolve(routesDir, `${f}.ts`), "utf8"));
  const lib = ["../lib/coaching-access.ts", "../middlewares/auth.ts"].map((p) => readFileSync(resolve(here, p), "utf8")).join("\n");
  const everything = sources.join("\n") + lib;
  for (const c of contract.errors.cases) if (c.code) assert.ok(everything.includes(`"${c.code}"`), `error code ${c.code} is not sent anywhere`);
  // Live: no token, forbidden, no workspace, client not allowed.
  const h = harness();
  h.tokens.clear(); h.memberships.clear();
  h.tokens.set("t-assistant", { userId: 2, role: "user", authType: "session" });
  h.memberships.set(2, { workspaceId: 1, name: "W", planKey: "pro", status: "active", role: "assistant" });
  h.tokens.set("t-stranger", { userId: 3, role: "user", authType: "session" });
  h.tokens.set("t-sylo", { userId: 4, role: "user", authType: "oidc", oidcClientId: "sylo", scopes: ["openid"] });
  const claim = (harness().routes as any[]).find((r) => r.file === "coaching-payments" && r.method === "POST" && r.path === "/coaching/invoices/:id/claim");
  assert.ok(claim, "claim route is registered (the shape test above loads every contract route file first)");
  const shapes = [
    [await invoke(claim, {}), 401, "NO_TOKEN"],
    [await invoke(claim, { token: "t-assistant", params: { id: "1" } }), 403, "FORBIDDEN"],
    [await invoke(claim, { token: "t-sylo", params: { id: "1" } }), 403, "CLIENT_NOT_ALLOWED"],
  ] as const;
  for (const [o, status, code] of shapes) {
    assert.equal(o.status, status);
    assert.equal(o.body.code, code);
    assert.equal(typeof o.body.error, "string");
    assert.ok(Object.keys(o.body).every((k) => ["error", "code", "solution"].includes(k)), `unexpected keys ${Object.keys(o.body)}`);
  }
  const stranger = await invoke(claim, { token: "t-stranger", params: { id: "1" } });
  assert.equal(stranger.status, 404);
  assert.equal(stranger.body.needsSetup, true);
  assert.equal(typeof stranger.body.error, "string");
});

test("contract file is canonical JSON (re-serialising it changes nothing)", () => {
  const raw = readFileSync(resolve(here, "../../../../docs/contracts/okass-android-api.v1.json"), "utf8");
  assert.equal(JSON.stringify(JSON.parse(raw), null, 2) + "\n", raw, "re-serialising the contract must not change it");
});
