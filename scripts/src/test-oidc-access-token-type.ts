/**
 * scripts/src/test-oidc-access-token-type.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * OKASS Android — Phase 1A (finding F1): token-type separation.
 *
 * An OIDC ID token, a back-channel logout token and an access token are all
 * RS256 JWTs signed with the same active key and the same `iss`, and all carry
 * `sub`/`aud`/`iat`/`exp`. Before this change `verifyOidcAccessToken()` accepted
 * any of them, and `getUserFromToken()` (lib/auth-utils.ts) turned the result
 * into a full user session. The fix: access tokens carry the JOSE header
 * `typ: "at+jwt"` (RFC 9068) and the verifier requires it after the signature
 * check.
 *
 * DB-free, like test-oidc-userinfo.ts: only lib/jwt-keys.ts (dev-fallback
 * keypair) and lib/oidc-discovery.ts (env issuer) are touched.
 *
 * NOT covered (needs a database): `getUserFromToken()` end to end and the
 * Express middleware chain. The shared verifier is the single choke point for
 * those callers (auth-utils, oidc-userinfo, oidc-scope-enforcement,
 * oidc-token-introspection, oidc-token-revocation, module-auth).
 *
 * Run: npx tsx scripts/src/test-oidc-access-token-type.ts
 *  or: node --test --import tsx scripts/src/test-oidc-access-token-type.ts
 */
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import { getActiveKeypair } from "../../artifacts/api-server/src/lib/jwt-keys";
import { resolveIssuer } from "../../artifacts/api-server/src/lib/oidc-discovery";
import { ACCESS_TOKEN_JWT_TYP, issueOidcAccessToken } from "../../artifacts/api-server/src/lib/oidc-access-token";
import { verifyOidcAccessToken } from "../../artifacts/api-server/src/lib/oidc-access-token-verification";
import { issueOidcIdToken, verifyIdTokenHint } from "../../artifacts/api-server/src/lib/oidc-id-token";
import { requireOidcScope, type RequestWithOidcToken } from "../../artifacts/api-server/src/lib/oidc-scope-enforcement";

const NOW_S = () => Math.floor(Date.now() / 1000);

/** Same claim shape as `buildLogoutTokenClaims()` (lib/oidc-logout-propagation.ts), signed the way `issueOidcLogoutToken()` signs it. Built by hand to keep this test free of that file's cron/db/email imports. */
function logoutShapedToken(): string {
  const { privateKey, kid } = getActiveKeypair();
  const iat = NOW_S();
  return jwt.sign(
    {
      iss: resolveIssuer(),
      sub: "42",
      aud: "okass-android",
      iat,
      exp: iat + 120,
      jti: "00000000-0000-4000-8000-000000000000",
      events: { "http://schemas.openid.net/event/backchannel-logout": {} },
    },
    privateKey,
    { algorithm: "RS256", keyid: kid, noTimestamp: true },
  );
}

/** A token with the claims of a genuine access token, signed with the real key, but with a caller-chosen JOSE `typ` (undefined = leave jsonwebtoken's default "JWT"). */
function accessShapedToken(typ: string | undefined, overrides: { expiresIn?: number } = {}): string {
  const { privateKey, kid } = getActiveKeypair();
  return jwt.sign({ sub: "42", scope: "openid profile" }, privateKey, {
    algorithm: "RS256",
    keyid: kid,
    ...(typ !== undefined ? { header: { alg: "RS256", typ, kid } } : {}),
    issuer: resolveIssuer(),
    audience: "okass-android",
    expiresIn: overrides.expiresIn ?? 3600,
  });
}

console.log("issueOidcAccessToken() / verifyOidcAccessToken() — token type (Phase 1A, F1)");

test("an issued access token carries JOSE typ 'at+jwt' and still verifies", () => {
  const issued = issueOidcAccessToken({ userId: 42, clientId: "okass-android", scopes: ["openid", "profile"] });
  const header = (jwt.decode(issued.accessToken, { complete: true }) as { header: { typ?: string; alg?: string; kid?: string } }).header;
  assert.equal(header.typ, ACCESS_TOKEN_JWT_TYP);
  assert.equal(header.typ, "at+jwt");
  assert.equal(header.alg, "RS256");
  assert.equal(header.kid, getActiveKeypair().kid);
  const result = verifyOidcAccessToken(issued.accessToken);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.token.userId, 42);
    assert.equal(result.token.clientId, "okass-android");
    assert.deepEqual(result.token.scopes, ["openid", "profile"]);
  }
});

test("F1: a genuine ID token is NOT accepted as an access token", () => {
  const idToken = issueOidcIdToken({ userId: 42, clientId: "okass-android", nonce: null });
  const result = verifyOidcAccessToken(idToken);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "wrong_token_type");
});

test("F1: an ID token carrying a nonce is NOT accepted either", () => {
  const idToken = issueOidcIdToken({ userId: 42, clientId: "okass-android", nonce: "n-0S6_WzA2Mj" });
  const result = verifyOidcAccessToken(idToken);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "wrong_token_type");
});

test("F1b: a back-channel logout token (sent to third-party relying parties) is NOT accepted as an access token", () => {
  const result = verifyOidcAccessToken(logoutShapedToken());
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "wrong_token_type");
});

test("a token with access-token claims but no typ override (the pre-fix issuer output) is rejected", () => {
  const result = verifyOidcAccessToken(accessShapedToken(undefined));
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "wrong_token_type");
});

test("explicit typ 'JWT' is rejected", () => {
  const result = verifyOidcAccessToken(accessShapedToken("JWT"));
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "wrong_token_type");
});

test("typ 'logout+jwt' / 'id_token' are rejected", () => {
  for (const typ of ["logout+jwt", "id_token", "at+jwt+x", ""]) {
    const result = verifyOidcAccessToken(accessShapedToken(typ));
    assert.equal(result.ok, false, `typ ${JSON.stringify(typ)} must be rejected`);
  }
});

test("RFC 9068 forms 'application/at+jwt' and case variants are accepted", () => {
  for (const typ of ["application/at+jwt", "AT+JWT", "At+Jwt", "application/AT+JWT"]) {
    const result = verifyOidcAccessToken(accessShapedToken(typ));
    assert.equal(result.ok, true, `typ ${JSON.stringify(typ)} must be accepted`);
  }
});

test("typ cannot be forged: 'at+jwt' signed by a different key is still invalid_signature", () => {
  const attacker = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const { kid } = getActiveKeypair();
  const forged = jwt.sign({ sub: "1", scope: "openid" }, attacker.privateKey, {
    algorithm: "RS256",
    keyid: kid,
    header: { alg: "RS256", typ: "at+jwt", kid },
    issuer: resolveIssuer(),
    audience: "okass-android",
    expiresIn: 3600,
  });
  const result = verifyOidcAccessToken(forged);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "invalid_signature");
});

test("failure ordering is preserved: an expired token reports 'expired' (not wrong_token_type), with or without typ", () => {
  for (const typ of ["at+jwt", undefined]) {
    const result = verifyOidcAccessToken(accessShapedToken(typ, { expiresIn: -60 }));
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "expired");
  }
});

test("a token with the wrong issuer is still rejected, whatever its typ", () => {
  const { privateKey, kid } = getActiveKeypair();
  const token = jwt.sign({ sub: "1", scope: "openid" }, privateKey, {
    algorithm: "RS256",
    keyid: kid,
    header: { alg: "RS256", typ: "at+jwt", kid },
    issuer: "https://not-ayzen.example.com",
    audience: "okass-android",
    expiresIn: 3600,
  });
  const result = verifyOidcAccessToken(token);
  assert.equal(result.ok, false);
});

test("regression guard: id_token_hint verification (RP-initiated logout) still accepts a genuine ID token", () => {
  const idToken = issueOidcIdToken({ userId: 42, clientId: "okass-android", nonce: null });
  assert.deepEqual(verifyIdTokenHint(idToken), { sub: "42", aud: "okass-android" });
});

console.log("\nrequireOidcScope() — Bearer gate rejects non-access tokens (Phase 1A, F1)");

/** Minimal Express doubles, same shape as test-oidc-scope-enforcement.ts. `requireOidcScope()` is async (Phase 10b), so callers must await it. */
function fakeReq(authorization: string): RequestWithOidcToken {
  return { headers: { authorization } } as unknown as RequestWithOidcToken;
}
function fakeRes() {
  const state: { statusCode?: number; body?: unknown } = {};
  const res = {
    setHeader() { return res; },
    status(code: number) { state.statusCode = code; return res; },
    json(body: unknown) { state.body = body; return res; },
  };
  return { res: res as never, state };
}

test("a Bearer ID token is answered 401 invalid_token and next() is never called", async () => {
  const idToken = issueOidcIdToken({ userId: 42, clientId: "okass-android", nonce: null });
  const { res, state } = fakeRes();
  let nextCalled = false;
  await requireOidcScope("profile")(fakeReq(`Bearer ${idToken}`), res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(state.statusCode, 401);
  assert.deepEqual(state.body, { error: "invalid_token" });
});

test("a Bearer back-channel logout token is answered 401 invalid_token and next() is never called", async () => {
  const { res, state } = fakeRes();
  let nextCalled = false;
  await requireOidcScope("profile")(fakeReq(`Bearer ${logoutShapedToken()}`), res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(state.statusCode, 401);
  assert.deepEqual(state.body, { error: "invalid_token" });
});
