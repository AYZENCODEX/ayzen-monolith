import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error — plain .mjs test support, no type declarations
import { harness } from "./test-support/coaching-harness/runner.mjs";

/**
 * OKASS Android Phase 1D-Y (F3) — the refresh-token grant on POST /oidc/token.
 *
 * Real: routes/oidc-token.ts (the handler), lib/oidc-refresh-tokens.ts (persist / rotate / revoke), lib/oidc-token-request.ts.
 * Replaced by the harness: PostgreSQL (an in-memory emulation of the oidc_refresh_tokens statements below), client lookup
 * (two public clients), the JWT signer (a readable fake) and the logger (captured).
 * NOT proven here: real SQL semantics, true concurrent redemption (the atomic UPDATE ... RETURNING is what makes it safe),
 * JWT contents. Those need PostgreSQL (BLOCKED, see docs).
 */
type Row = { id: number; token_hash: string; client_id: string; user_id: number; scopes: string; expires_at: Date; revoked_at: Date | null; created_at: Date };
let rows: Row[] = [];
let clock = new Date("2026-12-12T10:00:00Z");
let failInsert = false;
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const out = (r: Row) => ({ id: r.id, client_id: r.client_id, user_id: r.user_id, scopes: JSON.parse(r.scopes), expires_at: r.expires_at, revoked_at: r.revoked_at, created_at: r.created_at });

function installFakePool() {
  harness().poolQuery = async (sql: string, p: any[]) => {
    const q = norm(sql);
    if (q.startsWith("INSERT INTO oidc_refresh_tokens")) {
      if (failInsert) throw new Error("insert failed");
      rows.push({ id: rows.length + 1, token_hash: p[0], client_id: p[1], user_id: p[2], scopes: p[3], expires_at: p[4], revoked_at: null, created_at: clock });
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith("UPDATE oidc_refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND client_id = $2 AND revoked_at IS NULL AND expires_at > NOW() RETURNING")) {
      const r = rows.find((x) => x.token_hash === p[0] && x.client_id === p[1] && x.revoked_at === null && x.expires_at > clock);
      if (!r) return { rows: [], rowCount: 0 };
      r.revoked_at = clock;
      return { rows: [out(r)], rowCount: 1 };
    }
    if (q.startsWith("SELECT id, client_id, user_id, scopes, expires_at, revoked_at, created_at FROM oidc_refresh_tokens WHERE token_hash = $1")) {
      const r = rows.find((x) => x.token_hash === p[0]);
      return { rows: r ? [out(r)] : [], rowCount: r ? 1 : 0 };
    }
    if (q === "UPDATE oidc_refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL") {
      const r = rows.find((x) => x.token_hash === p[0] && x.revoked_at === null);
      if (r) r.revoked_at = clock;
      return { rows: [], rowCount: r ? 1 : 0 };
    }
    if (q === "UPDATE oidc_refresh_tokens SET revoked_at = NOW() WHERE client_id = $1 AND user_id = $2 AND revoked_at IS NULL") {
      let n = 0;
      for (const r of rows) if (r.client_id === p[0] && r.user_id === p[1] && r.revoked_at === null) { r.revoked_at = clock; n++; }
      return { rows: [], rowCount: n };
    }
    throw new Error(`unexpected SQL in refresh-grant test: ${q.slice(0, 120)}`);
  };
}

async function modules() {
  const store = await import("./oidc-refresh-tokens.ts");
  const route = await import("../routes/oidc-token.ts");
  return { store, tokenHandler: route.tokenHandler as (req: any, res: any) => Promise<void> };
}
async function post(tokenHandler: (req: any, res: any) => Promise<void>, body: Record<string, string>) {
  let status = 0, json: any;
  const res: any = { status(c: number) { status = c; return this; }, json(b: unknown) { json = b; return this; } };
  await tokenHandler({ body }, res);
  return { status, json };
}
const base = { grant_type: "refresh_token", client_id: "okass-android" };
const live = () => rows.filter((r) => r.revoked_at === null);

async function seed(raw = "rt-initial", clientId = "okass-android", userId = 7, scopes = ["openid", "profile", "email"]) {
  const { store } = await modules();
  assert.equal(await store.persistRefreshToken(raw, { clientId, userId, scopes }, clock), true);
}
function reset() { rows = []; clock = new Date("2026-12-12T10:00:00Z"); failInsert = false; harness().logs = []; installFakePool(); }

test("discovery advertises the refresh_token grant", async () => {
  const { buildOidcDiscoveryMetadata } = await import("./oidc-discovery.ts");
  assert.deepEqual(buildOidcDiscoveryMetadata("https://ayzen.tech").grant_types_supported, ["authorization_code", "refresh_token"]);
});

test("redeeming a refresh token returns a new access token and a NEW refresh token; the old one is consumed", async () => {
  reset(); await seed();
  const { tokenHandler } = await modules();
  const r = await post(tokenHandler, { ...base, refresh_token: "rt-initial" });
  assert.equal(r.status, 200);
  assert.equal(r.json.token_type, "Bearer");
  assert.equal(r.json.access_token, "at:7:okass-android:openid+profile+email");
  assert.ok(typeof r.json.refresh_token === "string" && r.json.refresh_token !== "rt-initial");
  assert.equal(rows.length, 2);
  assert.equal(live().length, 1, "exactly one live refresh token after rotation");
  assert.equal(r.json.id_token, undefined);
  // The new token works, the chain continues.
  const r2 = await post(tokenHandler, { ...base, refresh_token: r.json.refresh_token });
  assert.equal(r2.status, 200);
  assert.equal(live().length, 1);
});

test("reuse of a consumed refresh token is refused AND revokes every live token of that client and user (theft response)", async () => {
  reset(); await seed();
  const { tokenHandler } = await modules();
  const first = await post(tokenHandler, { ...base, refresh_token: "rt-initial" });
  const replay = await post(tokenHandler, { ...base, refresh_token: "rt-initial" });
  assert.equal(replay.status, 400);
  assert.deepEqual(replay.json, { error: "invalid_grant" });
  assert.equal(live().length, 0, "the replay killed the freshly issued token too");
  const next = await post(tokenHandler, { ...base, refresh_token: first.json.refresh_token });
  assert.deepEqual(next.json, { error: "invalid_grant" });
  assert.ok(harness().logs.some((l: any) => l.args.includes("oidc.refresh.reuse_detected")));
});

test("the cascade only touches the same client and user (other people and other clients keep their sessions)", async () => {
  reset(); await seed("rt-a", "okass-android", 7); await seed("rt-other-user", "okass-android", 8); await seed("rt-other-client", "sylo", 7);
  const { tokenHandler } = await modules();
  await post(tokenHandler, { ...base, refresh_token: "rt-a" });
  await post(tokenHandler, { ...base, refresh_token: "rt-a" }); // replay
  const survivors = live().map((r) => `${r.client_id}:${r.user_id}`).sort();
  assert.deepEqual(survivors, ["okass-android:8", "sylo:7"]);
});

test("a token presented by a different client is refused and NOT consumed", async () => {
  reset(); await seed();
  const { tokenHandler } = await modules();
  const wrong = await post(tokenHandler, { grant_type: "refresh_token", client_id: "sylo", refresh_token: "rt-initial" });
  assert.deepEqual(wrong.json, { error: "invalid_grant" });
  assert.equal(live().length, 1, "a stranger's attempt must not burn the owner's token");
  const right = await post(tokenHandler, { ...base, refresh_token: "rt-initial" });
  assert.equal(right.status, 200);
  // A DIFFERENT client replaying the now-consumed token must not trigger the theft response against the owner's client.
  const cross = await post(tokenHandler, { grant_type: "refresh_token", client_id: "sylo", refresh_token: "rt-initial" });
  assert.deepEqual(cross.json, { error: "invalid_grant" });
  assert.equal(live().length, 1, "the owner's current token survives another client's replay");
});

test("expired, unknown and missing refresh tokens", async () => {
  reset(); await seed();
  const { tokenHandler } = await modules();
  assert.deepEqual((await post(tokenHandler, { ...base, refresh_token: "never-issued" })).json, { error: "invalid_grant" });
  assert.deepEqual((await post(tokenHandler, base)).json, { error: "invalid_request" });
  clock = new Date("2027-02-01T00:00:00Z"); // 30 days is over
  const expired = await post(tokenHandler, { ...base, refresh_token: "rt-initial" });
  assert.deepEqual(expired.json, { error: "invalid_grant" });
});

test("an unregistered client cannot use the refresh grant", async () => {
  reset(); await seed();
  const { tokenHandler } = await modules();
  const r = await post(tokenHandler, { grant_type: "refresh_token", client_id: "someone-else", refresh_token: "rt-initial" });
  assert.deepEqual(r.json, { error: "invalid_client" });
  assert.equal(live().length, 1);
});

test("scope may narrow but never widen", async () => {
  reset(); await seed();
  const { tokenHandler } = await modules();
  const wide = await post(tokenHandler, { ...base, refresh_token: "rt-initial", scope: "openid admin" });
  assert.deepEqual(wide.json, { error: "invalid_scope" });
  reset(); await seed();
  const narrow = await post(tokenHandler, { ...base, refresh_token: "rt-initial", scope: "openid" });
  assert.equal(narrow.status, 200);
  assert.equal(narrow.json.scope, "openid");
  assert.equal(narrow.json.access_token, "at:7:okass-android:openid");
  assert.equal(rows.at(-1)!.scopes, JSON.stringify(["openid", "profile", "email"]), "the rotated token keeps the originally granted scopes");
});

test("if the new refresh token cannot be stored, the response degrades to access-token-only (never a token that was not saved)", async () => {
  reset(); await seed();
  const { tokenHandler } = await modules();
  failInsert = true;
  const r = await post(tokenHandler, { ...base, refresh_token: "rt-initial" });
  assert.equal(r.status, 200);
  assert.equal(r.json.refresh_token, undefined);
});

test("secrets stay out of the logs; other grant types are still refused", async () => {
  reset(); await seed("rt-secret-value");
  const { tokenHandler } = await modules();
  await post(tokenHandler, { ...base, refresh_token: "rt-secret-value" });
  await post(tokenHandler, { ...base, refresh_token: "rt-secret-value" });
  assert.equal(JSON.stringify(harness().logs).includes("rt-secret-value"), false);
  const pw = await post(tokenHandler, { grant_type: "password", client_id: "okass-android" });
  assert.deepEqual(pw.json, { error: "unsupported_grant_type" });
});

test("redeeming is a single atomic claim: the SQL consumes with revoked_at IS NULL and the expiry in the WHERE clause", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("./oidc-refresh-tokens.ts", import.meta.url), "utf8");
  const i = src.indexOf("export async function rotateRefreshToken");
  const fn = src.slice(i, i + 1800).replace(/\s+/g, " ");
  assert.match(fn, /UPDATE oidc_refresh_tokens SET revoked_at = NOW\(\) WHERE token_hash = \$1 AND client_id = \$2 AND revoked_at IS NULL AND expires_at > NOW\(\) RETURNING/);
});

test("logout: POST /oidc/revoke with the refresh token ends the session, and the token can no longer be redeemed", async () => {
  reset(); await seed("rt-logout");
  const { tokenHandler } = await modules();
  const { revokeHandler } = await import("../routes/oidc-revoke.ts");
  let status = 0;
  const res: any = { status(c: number) { status = c; return this; }, json() { return this; }, send() { return this; }, end() { return this; }, set() { return this; }, setHeader() { return this; } };
  await revokeHandler({ body: { client_id: "okass-android", token: "rt-logout", token_type_hint: "refresh_token" } } as any, res);
  assert.equal(status, 200);
  assert.equal(live().length, 0, "the refresh token is revoked");
  const after = await post(tokenHandler, { ...base, refresh_token: "rt-logout" });
  assert.deepEqual(after.json, { error: "invalid_grant" });
  // Another client cannot log the owner out (no oracle, nothing revoked).
  reset(); await seed("rt-mine");
  await revokeHandler({ body: { client_id: "sylo", token: "rt-mine", token_type_hint: "refresh_token" } } as any, res);
  assert.equal(live().length, 1);
});
