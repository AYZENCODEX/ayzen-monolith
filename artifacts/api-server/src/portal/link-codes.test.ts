/**
 * link-codes.test.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Unit tests for the pure redeem-code rules. No DB, no Express, no network.
 *
 * Covers: code shape, normalization, hashing, pepper resolution, TTL clamping,
 * the redemption decision for invalid / used / expired / revoked / already
 * linked, state reporting, and the attempt throttle.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  AttemptThrottle,
  LINK_CODE_ALPHABET,
  LINK_CODE_DEFAULT_TTL_MINUTES,
  LINK_CODE_LENGTH,
  LINK_CODE_MAX_TTL_MINUTES,
  LINK_CODE_MIN_TTL_MINUTES,
  clampTtlMinutes,
  describeLinkCodeState,
  evaluateRedemption,
  formatLinkCode,
  generateLinkCode,
  hashLinkCode,
  hashesEqual,
  normalizeLinkCode,
  resolveLinkCodePepper,
  type LinkCodeRow,
} from "./link-codes";

const PEPPER = "test-pepper-please-rotate";
const NOW = new Date("2026-01-01T12:00:00.000Z");

function row(overrides: Partial<LinkCodeRow> = {}): LinkCodeRow {
  return {
    id: 1,
    workspaceId: 1,
    studentId: 10,
    expiresAt: new Date(NOW.getTime() + 60_000),
    consumedAt: null,
    revokedAt: null,
    ...overrides,
  };
}

test("generated codes are 16 symbols from the unambiguous alphabet", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i += 1) {
    const code = generateLinkCode();
    assert.equal(code.length, LINK_CODE_LENGTH);
    for (const ch of code) assert.ok(LINK_CODE_ALPHABET.includes(ch), `bad symbol ${ch}`);
    assert.ok(!/[ILOU]/.test(code), "ambiguous symbols must never appear");
    assert.ok(!seen.has(code), "codes must not repeat");
    seen.add(code);
  }
});

test("generation keeps all 80 bits of entropy available", () => {
  // A weak generator would collapse the alphabet. Sample positions across the
  // string and require the full alphabet to show up.
  const symbols = new Set<string>();
  for (let i = 0; i < 2000; i += 1) for (const ch of generateLinkCode()) symbols.add(ch);
  assert.equal(symbols.size, LINK_CODE_ALPHABET.length);
});

test("generation is driven by the injected CSPRNG, not Math.random", () => {
  const zero = generateLinkCode((n) => Buffer.alloc(n, 0));
  assert.equal(zero, "0".repeat(LINK_CODE_LENGTH));
  const bytes = Buffer.from(Array.from({ length: LINK_CODE_LENGTH }, (_, i) => i + 1));
  const expected = Array.from(bytes).map((b) => LINK_CODE_ALPHABET[b % 32]).join("");
  assert.equal(generateLinkCode(() => bytes), expected);
});

test("generation refuses a short random buffer instead of padding it", () => {
  assert.throws(() => generateLinkCode(() => Buffer.alloc(4)), /insufficient_random_bytes/);
});

test("normalize accepts pasted formatting and rejects malformed input", () => {
  const compact = "ABCD1234EFGH5678";
  assert.equal(normalizeLinkCode(compact), compact);
  assert.equal(normalizeLinkCode("abcd-1234-efgh-5678"), compact);
  assert.equal(normalizeLinkCode("  abcd 1234 efgh 5678 "), compact);
  assert.equal(normalizeLinkCode("ABCD-1234-EFGH-567"), null, "too short");
  assert.equal(normalizeLinkCode("ABCD-1234-EFGH-56789"), null, "too long");
  assert.equal(normalizeLinkCode("ABCD1234EFGH567I"), null, "I is not in the alphabet");
  assert.equal(normalizeLinkCode("ABCD1234EFGH567O"), null, "O is not in the alphabet");
  assert.equal(normalizeLinkCode("ABCD1234EFGH567U"), null, "U is not in the alphabet");
  assert.equal(normalizeLinkCode("ABCD1234EFGH5678!"), null, "punctuation");
  assert.equal(normalizeLinkCode(""), null);
  assert.equal(normalizeLinkCode(null), null);
  assert.equal(normalizeLinkCode(undefined), null);
  assert.equal(normalizeLinkCode(1234567890123456), null);
  assert.equal(normalizeLinkCode({ code: compact }), null);
});

test("a code survives a display round trip", () => {
  const compact = generateLinkCode();
  assert.equal(normalizeLinkCode(formatLinkCode(compact)), compact);
  assert.match(formatLinkCode(compact), /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
});

test("hashing is deterministic per pepper and never returns the code", () => {
  const compact = "ABCD1234EFGH5678";
  const a = hashLinkCode(compact, PEPPER);
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, hashLinkCode(compact, PEPPER));
  assert.notEqual(a, hashLinkCode(compact, "different-pepper-here"));
  assert.notEqual(a, hashLinkCode("ABCD1234EFGH5679", PEPPER));
  assert.ok(!a.includes(compact));
  assert.ok(hashesEqual(a, hashLinkCode(compact, PEPPER)));
  assert.equal(hashesEqual(a, hashLinkCode(compact, "different-pepper-here")), false);
  assert.equal(hashesEqual(a, "short"), false);
});

test("hashing refuses an empty pepper rather than falling back", () => {
  assert.throws(() => hashLinkCode("ABCD1234EFGH5678", ""), /link_code_pepper_missing/);
});

test("pepper resolution prefers LINK_CODE_PEPPER and falls back to JWT_SECRET", () => {
  assert.equal(resolveLinkCodePepper({ LINK_CODE_PEPPER: "a".repeat(32), JWT_SECRET: "b".repeat(32) } as NodeJS.ProcessEnv), "a".repeat(32));
  assert.equal(resolveLinkCodePepper({ JWT_SECRET: "b".repeat(32) } as NodeJS.ProcessEnv), "b".repeat(32));
  assert.equal(resolveLinkCodePepper({ LINK_CODE_PEPPER: "short", JWT_SECRET: "b".repeat(32) } as NodeJS.ProcessEnv), "b".repeat(32));
  assert.equal(resolveLinkCodePepper({} as NodeJS.ProcessEnv), null);
  assert.equal(resolveLinkCodePepper({ LINK_CODE_PEPPER: "   ", JWT_SECRET: "  " } as NodeJS.ProcessEnv), null);
});

test("ttl is clamped into the allowed window", () => {
  assert.equal(clampTtlMinutes(undefined), LINK_CODE_DEFAULT_TTL_MINUTES);
  assert.equal(clampTtlMinutes("nonsense"), LINK_CODE_DEFAULT_TTL_MINUTES);
  assert.equal(clampTtlMinutes(60), 60);
  assert.equal(clampTtlMinutes(0), LINK_CODE_MIN_TTL_MINUTES);
  assert.equal(clampTtlMinutes(-500), LINK_CODE_MIN_TTL_MINUTES);
  assert.equal(clampTtlMinutes(999999), LINK_CODE_MAX_TTL_MINUTES);
  assert.equal(clampTtlMinutes("45"), 45);
});

test("a live code for an unlinked student is accepted", () => {
  assert.deepEqual(evaluateRedemption(row(), NOW, false), { ok: true });
});

test("an unknown code is invalid and reveals nothing", () => {
  assert.deepEqual(evaluateRedemption(null, NOW, false), { ok: false, reason: "code_invalid" });
});

test("a used code is rejected (single use)", () => {
  assert.deepEqual(evaluateRedemption(row({ consumedAt: NOW }), NOW, false), { ok: false, reason: "code_used" });
});

test("an expired code is rejected, including exactly at expiry", () => {
  assert.deepEqual(
    evaluateRedemption(row({ expiresAt: new Date(NOW.getTime() - 1) }), NOW, false),
    { ok: false, reason: "code_expired" },
  );
  assert.deepEqual(evaluateRedemption(row({ expiresAt: NOW }), NOW, false), { ok: false, reason: "code_expired" });
  assert.deepEqual(
    evaluateRedemption(row({ expiresAt: new Date(NOW.getTime() + 1) }), NOW, false),
    { ok: true },
  );
});

test("a revoked code is rejected even while unexpired and unused", () => {
  assert.deepEqual(
    evaluateRedemption(row({ revokedAt: new Date(NOW.getTime() - 5_000) }), NOW, false),
    { ok: false, reason: "code_revoked" },
  );
});

test("a code can never re-bind a student that already has an account", () => {
  assert.deepEqual(evaluateRedemption(row(), NOW, true), { ok: false, reason: "student_already_linked" });
  // ...and the terminal state wins over the already-linked check, so the caller
  // learns the code's own state, never who is on the other side of it.
  assert.deepEqual(
    evaluateRedemption(row({ consumedAt: NOW }), NOW, true),
    { ok: false, reason: "code_used" },
  );
});

test("revocation beats use and expiry in the reported reason", () => {
  assert.deepEqual(
    evaluateRedemption(
      row({ revokedAt: NOW, consumedAt: NOW, expiresAt: new Date(NOW.getTime() - 1) }),
      NOW,
      true,
    ),
    { ok: false, reason: "code_revoked" },
  );
});

test("state reporting distinguishes active, used, revoked and expired", () => {
  assert.equal(describeLinkCodeState(row(), NOW), "active");
  assert.equal(describeLinkCodeState(row({ consumedAt: NOW }), NOW), "used");
  assert.equal(describeLinkCodeState(row({ revokedAt: NOW }), NOW), "revoked");
  assert.equal(describeLinkCodeState(row({ expiresAt: new Date(NOW.getTime() - 1) }), NOW), "expired");
  assert.equal(describeLinkCodeState(row({ consumedAt: NOW, revokedAt: NOW }), NOW), "revoked");
});

test("throttle blocks after the configured number of failures and reports the wait", () => {
  let clock = 1_000_000;
  const throttle = new AttemptThrottle({ maxFailures: 3, windowMs: 60_000, now: () => clock });
  const key = "7:1.2.3.4";

  assert.deepEqual(throttle.check(key), { blocked: false, retryAfterMs: 0, remaining: 3 });
  throttle.recordFailure(key);
  assert.equal(throttle.check(key).remaining, 2);
  throttle.recordFailure(key);
  throttle.recordFailure(key);

  const blocked = throttle.check(key);
  assert.equal(blocked.blocked, true);
  assert.equal(blocked.remaining, 0);
  assert.equal(blocked.retryAfterMs, 60_000);

  clock += 30_000;
  assert.equal(throttle.check(key).blocked, true);
  assert.equal(throttle.check(key).retryAfterMs, 30_000);

  clock += 30_001;
  assert.equal(throttle.check(key).blocked, false, "window must slide open by itself");
});

test("throttle keys are independent and success clears only its own key", () => {
  let clock = 0;
  const throttle = new AttemptThrottle({ maxFailures: 2, windowMs: 10_000, now: () => clock });
  throttle.recordFailure("a");
  throttle.recordFailure("b");
  throttle.recordFailure("b");
  assert.equal(throttle.check("a").blocked, false);
  assert.equal(throttle.check("b").blocked, true);

  throttle.recordSuccess("a");
  assert.equal(throttle.size, 1);
  assert.equal(throttle.check("a").remaining, 2);

  throttle.reset();
  assert.equal(throttle.size, 0);
  assert.equal(throttle.check("b").blocked, false);
});
