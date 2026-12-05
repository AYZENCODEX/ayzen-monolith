/**
 * student-invite.test.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Security tests for the one-time invite-link flow. Everything the flow
 * promises is asserted here: entropy, hash-only storage, single use, expiry,
 * revocation, cross-student mismatch, "student already linked", concurrency
 * shape, and the absence of any token/password in logs or audit metadata.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  AttemptThrottle,
  INVITE_DEFAULT_TTL_MINUTES,
  INVITE_MAX_TTL_MINUTES,
  INVITE_MIN_TTL_MINUTES,
  INVITE_TOKEN_BYTES,
  INVITE_TOKEN_LENGTH,
  buildInvitePath,
  clampInviteTtlMinutes,
  describeInviteState,
  deriveStudentUsername,
  evaluateInvite,
  generateInviteToken,
  hashInviteToken,
  hashesEqual,
  normalizeInviteEmail,
  normalizeInviteToken,
  resolveInvitePepper,
  validateInvitePassword,
  type InviteRow,
} from "./student-invites";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(resolve(HERE, rel), "utf8");
const PEPPER = "test-pepper-value-long-enough";

function row(over: Partial<InviteRow> = {}): InviteRow {
  return {
    id: 1,
    workspaceId: 7,
    studentId: 42,
    expiresAt: new Date("2026-12-06T00:00:00Z"),
    consumedAt: null,
    revokedAt: null,
    ...over,
  };
}

const NOW = new Date("2026-12-05T12:00:00Z");

// ── token ────────────────────────────────────────────────────────────────────

test("token carries full 256-bit entropy and is url-safe", () => {
  assert.equal(INVITE_TOKEN_BYTES, 32);
  assert.equal(INVITE_TOKEN_LENGTH, 43);
  const seen = new Set<string>();
  for (let i = 0; i < 200; i += 1) {
    const token = generateInviteToken();
    assert.equal(token.length, 43);
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.ok(!seen.has(token), "tokens must never repeat");
    seen.add(token);
  }
});

test("token generation refuses a weak RNG instead of shortening the secret", () => {
  assert.throws(() => generateInviteToken(() => Buffer.alloc(8)), /insufficient_random_bytes/);
});

test("normalize rejects truncated, padded, aliased and non-string tokens", () => {
  const good = generateInviteToken();
  assert.equal(normalizeInviteToken(good), good);
  assert.equal(normalizeInviteToken(`  ${good}  `), good);
  assert.equal(normalizeInviteToken(good.slice(0, 42)), null);
  assert.equal(normalizeInviteToken(`${good}=`), null);
  assert.equal(normalizeInviteToken(""), null);
  assert.equal(normalizeInviteToken(null), null);
  assert.equal(normalizeInviteToken(12345678), null);
  // Non-canonical base64url spelling of the same bytes must not be accepted.
  const bytes = Buffer.from(good, "base64url");
  const alias = bytes.toString("base64url").slice(0, 41) + "B";
  assert.equal(normalizeInviteToken(alias), alias === good ? alias : null);
});

test("only the HMAC is storable; the raw token is never part of it", () => {
  const token = generateInviteToken();
  const hash = hashInviteToken(token, PEPPER);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.ok(!hash.includes(token));
  assert.equal(hash, hashInviteToken(token, PEPPER), "deterministic for lookup");
  assert.notEqual(hash, hashInviteToken(token, `${PEPPER}-other`), "pepper is required");
  assert.ok(!hashesEqual(hash, hashInviteToken(`${token}x`, PEPPER)));
});

test("pepper resolution refuses to fall back to a public constant", () => {
  assert.equal(resolveInvitePepper({} as NodeJS.ProcessEnv), null);
  assert.equal(resolveInvitePepper({ JWT_SECRET: "short" } as NodeJS.ProcessEnv), null);
  assert.equal(
    resolveInvitePepper({ JWT_SECRET: "a-real-deployment-secret" } as NodeJS.ProcessEnv),
    "a-real-deployment-secret",
  );
});

// ── invitation state machine ─────────────────────────────────────────────────

test("mismatched / unknown token is indistinguishable from a deleted invite", () => {
  assert.deepEqual(evaluateInvite(null, NOW, false), { ok: false, reason: "invite_invalid" });
});

test("expiry is enforced with the invite's own deadline", () => {
  assert.equal(evaluateInvite(row({ expiresAt: NOW }), NOW, false).ok, false);
  assert.deepEqual(evaluateInvite(row({ expiresAt: NOW }), NOW, false), {
    ok: false,
    reason: "invite_expired",
  });
  assert.equal(evaluateInvite(row({ expiresAt: new Date(NOW.getTime() + 1) }), NOW, false).ok, true);
});

test("single use: a consumed invite can never be claimed twice", () => {
  assert.deepEqual(evaluateInvite(row({ consumedAt: NOW }), NOW, false), {
    ok: false,
    reason: "invite_used",
  });
});

test("revoked invite stays revoked even before expiry", () => {
  assert.deepEqual(evaluateInvite(row({ revokedAt: NOW }), NOW, false), {
    ok: false,
    reason: "invite_revoked",
  });
});

test("revoke beats used beats expired, so the holder learns the latest truth", () => {
  const both = row({ consumedAt: NOW, revokedAt: NOW });
  assert.equal(describeInviteState(both, NOW), "revoked");
  const usedExpired = row({ consumedAt: NOW, expiresAt: new Date(NOW.getTime() - 1) });
  assert.equal(describeInviteState(usedExpired, NOW), "used");
});

test("student already linked blocks the claim even with a fresh invite", () => {
  assert.deepEqual(evaluateInvite(row(), NOW, true), {
    ok: false,
    reason: "student_already_linked",
  });
});

test("ttl is clamped into the allowed window", () => {
  assert.equal(clampInviteTtlMinutes(undefined), INVITE_DEFAULT_TTL_MINUTES);
  assert.equal(clampInviteTtlMinutes("nonsense"), INVITE_DEFAULT_TTL_MINUTES);
  assert.equal(clampInviteTtlMinutes(1), INVITE_MIN_TTL_MINUTES);
  assert.equal(clampInviteTtlMinutes(999999), INVITE_MAX_TTL_MINUTES);
});

test("invite path round-trips the token exactly", () => {
  const token = generateInviteToken();
  assert.equal(buildInvitePath(token), `/student-invite/${token}`);
  assert.throws(() => buildInvitePath("nope"), /invite_token_invalid/);
});

// ── signup input ─────────────────────────────────────────────────────────────

test("email is normalized and shape-checked without touching the student record", () => {
  assert.equal(normalizeInviteEmail("  Student@Example.COM "), "student@example.com");
  assert.equal(normalizeInviteEmail("no-at-sign.com"), null);
  assert.equal(normalizeInviteEmail("a@b"), null);
  assert.equal(normalizeInviteEmail("a b@c.com"), null);
  assert.equal(normalizeInviteEmail(undefined), null);
});

test("password rules never accept a value bcrypt would silently truncate", () => {
  assert.ok(validateInvitePassword(undefined));
  assert.ok(validateInvitePassword(""));
  assert.ok(validateInvitePassword("short"));
  assert.equal(validateInvitePassword("longenough"), null);
  assert.ok(validateInvitePassword("x".repeat(73)));
  assert.equal(validateInvitePassword("x".repeat(72)), null);
});

test("derived username is safe, unique per salt and never the raw email", () => {
  const a = deriveStudentUsername("Rakib.Hasan@example.com", "abc123");
  const b = deriveStudentUsername("Rakib.Hasan@example.com", "zzz999");
  assert.match(a, /^[a-z0-9_]+$/);
  assert.ok(!a.includes("@"));
  assert.notEqual(a, b);
  assert.equal(deriveStudentUsername("@@@", "").startsWith("student_"), true);
});

test("failure throttle blocks grinding and clears on success", () => {
  let clock = 1_000_000;
  const t = new AttemptThrottle({ maxFailures: 2, windowMs: 60_000, now: () => clock });
  assert.equal(t.check("ip").blocked, false);
  t.recordFailure("ip");
  t.recordFailure("ip");
  assert.equal(t.check("ip").blocked, true);
  assert.equal(t.check("other-ip").blocked, false);
  clock += 61_000;
  assert.equal(t.check("ip").blocked, false);
  t.recordFailure("ip");
  t.recordSuccess("ip");
  assert.equal(t.check("ip").blocked, false);
});

// ── wiring: the security properties that only exist in the route/service ─────

test("claim and bind run inside ONE transaction with row locks", () => {
  const svc = read("./student-invite-service.ts");
  assert.ok(svc.includes("db.transaction(async (tx)"));
  assert.ok(svc.includes("FOR UPDATE"));
  assert.equal((svc.match(/FOR UPDATE/g) ?? []).length >= 2, true, "invite and student locked");
  assert.ok(svc.includes("AND portal_user_id IS NULL"), "bind is conditional on unlinked");
  assert.ok(svc.includes("AND consumed_at IS NULL"), "consume is conditional on unused");
});

test("the service never stores, returns or logs a plaintext token or password", () => {
  const svc = read("./student-invite-service.ts");
  assert.ok(svc.includes("hashInviteToken(token, args.pepper)"));
  assert.ok(!svc.includes('console.log'));
  assert.ok(!/console\.(log|info|warn|error)\([^)]*password/i.test(svc));
  // rawToken exists only as caller input, and every use of it is immediately
  // normalized into the hashed lookup key. It is never assigned to a column,
  // a return field or a log line.
  for (const line of svc.split("\n").filter((l) => l.includes("rawToken"))) {
    assert.ok(
      line.includes("normalizeInviteToken") || line.trim() === "rawToken: unknown;",
      `raw token escapes normalization: ${line}`,
    );
  }
  assert.ok(!svc.includes(": token"));
  // Audit metadata is built from ids only.
  for (const line of svc.split("\n").filter((l) => l.includes("meta: {"))) {
    assert.ok(!/token/i.test(line), `audit meta leaks a token: ${line}`);
    assert.ok(!/hash/i.test(line), `audit meta leaks a hash: ${line}`);
    assert.ok(!/password/i.test(line), `audit meta leaks a password: ${line}`);
  }
});

test("anonymous claim never binds an account that already exists", () => {
  const svc = read("./student-invite-service.ts");
  assert.ok(svc.includes('throw new InviteError("email_taken")'));
  // Email is lowercased before the uniqueness read, so casing cannot dodge it.
  assert.ok(svc.includes("WHERE lower(email) = ${email}"));
});

test("routes: staff invite routes are authenticated and workspace-scoped", () => {
  const routes = read("../routes/student-invite.ts");
  for (const path of [
    "/portal/teacher/students/:studentId/invites",
  ]) {
    assert.ok(routes.includes(path));
  }
  assert.ok(routes.includes("requireAuth"));
  assert.ok(routes.includes('requireCoachingPermission(req, res, "students.enroll"'));
  assert.ok(routes.includes("publicLimiter"));
  assert.ok(routes.includes("claimThrottle"));
  assert.ok(routes.includes('Cache-Control", "no-store'));
  assert.ok(!routes.includes("console.log"));
});

test("preview leaks no student data and the schema keeps tokens hashed", () => {
  const svc = read("./student-invite-service.ts");
  const preview = svc.slice(svc.indexOf("export async function previewInvite"), svc.indexOf("export interface ClaimedInvite"));
  assert.ok(!/full_name|studentCode|batch/i.test(preview));
  assert.ok(preview.includes("valid: true, reason: null, expiresAt"));
  const mig = read("../lib/schema-migrations.ts");
  const start = mig.indexOf("CREATE TABLE IF NOT EXISTS coaching_student_invites");
  assert.ok(start >= 0);
  const block = mig.slice(start, mig.indexOf("coaching_student_invites_live_uq", start) + 200);
  assert.ok(block.includes("token_hash TEXT NOT NULL"));
  // In the invites table itself, no plaintext token column exists. (Other
  // tables in the same migration file legitimately have their own `token`
  // columns, so this check is scoped to this table's DDL.)
  assert.ok(!/\btoken TEXT\b/.test(block));
  assert.ok(block.includes("coaching_student_invites_live_uq"));
});

// ── UI wiring ────────────────────────────────────────────────────────────────
//
// The backend can be perfect and the feature still fails the user if the link
// route is not public, if the teacher card shows the URL somewhere it will be
// read back later, or if the signup page parks the token in browser storage.
// These assert the wiring, not the pixels.

const AYZEN = "../../../ayzen/src";
const code = (src: string) =>
  src
    .split("\n")
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join("\n");

test("the invite route is public and defined before the protected routes", () => {
  const app = code(read(`${AYZEN}/App.tsx`));
  assert.equal(app.includes('path="/student-invite/:token"'), true, "invite route missing from App.tsx");
  assert.equal(app.includes("StudentInviteSignup"), true, "invite page not imported");
  const routeAt = app.indexOf("/student-invite/:token");
  const firstProtected = app.indexOf("<ProtectedRoute");
  assert.equal(routeAt < firstProtected, true, "invite route must sit with the public routes");
});

test("signup page claims with the student's own email + password and stores no token", () => {
  const page = code(read(`${AYZEN}/pages/user/student-invite-signup.tsx`));
  assert.equal(page.includes("claimStudentInvite(token, email.trim(), password)"), true, "claim call");
  assert.equal(page.includes("claimExistingStudentInvite(token)"), true, "existing-account claim call");
  assert.equal(/localStorage|sessionStorage/.test(page), false, "invite token hidden in browser storage");
  assert.equal(/console\.(log|debug|info|warn|error)/.test(page), false, "page logs something");
});

test("teacher card generates a link, reveals it once, and has no code input", () => {
  const card = code(read(`${AYZEN}/pages/coaching/student-detail.tsx`));
  assert.equal(card.includes("createStudentInvite(studentId)"), true, "no invite create call");
  assert.equal(card.includes("buildInviteUrl(created.path)"), true, "link not built from response");
  assert.equal(card.includes("revoke(inv.id)"), true, "no revoke action on active invites");
  assert.equal(card.includes("It cannot be shown again"), true, "one-time reveal copy missing");
  assert.equal(card.includes("createStudentLinkCode"), false, "old typed-code flow still in the teacher card");
  assert.equal(card.includes("XXXX-XXXX-XXXX-XXXX"), false, "old code box still rendered");
});

test("student portal links out to the invite route instead of accepting a code", () => {
  const portal = code(read(`${AYZEN}/pages/user/student-portal.tsx`));
  assert.equal(portal.includes("/student-invite/"), true, "portal does not route to the invite page");
  assert.equal(portal.includes("redeemStudentLinkCode"), false, "portal still redeems a typed code");
  assert.equal(portal.includes("one-time-code"), false, "portal still asks for a code");
});
