/**
 * link-codes.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure rules for Okass student-link redeem codes. No DB, no Express, so every
 * rule here is unit-testable and a reviewer can read the whole security model
 * in one file.
 *
 * The model:
 *   - A code is 80 bits from crypto.randomBytes, rendered in Crockford-style
 *     base32 (no I/L/O/U, so a code read over the phone is unambiguous).
 *   - The database stores ONLY an HMAC-SHA256 of the normalized code keyed with
 *     a server-side pepper (LINK_CODE_PEPPER, falling back to JWT_SECRET). The
 *     raw code exists in exactly one place: the HTTP response that created it,
 *     once. No logs, no plaintext column, no recoverable copy.
 *   - A code is single use: consumed_at is written inside the same SQL statement
 *     that binds the account, so two concurrent redemptions cannot both win.
 *   - A code expires. A code can be revoked before use. A student record that
 *     already has a portal account can never be re-bound by a code, which is
 *     what stops a leaked code from taking over a live portal account.
 *
 * Nothing in here ever returns student data for an unredeemed code.
 */

import { createHmac, randomBytes as nodeRandomBytes, timingSafeEqual } from "node:crypto";

/** Crockford base32 minus I, L, O, U: 32 symbols, no visual ambiguity. */
export const LINK_CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const LINK_CODE_LENGTH = 16; // 16 * 5 = 80 bits
export const LINK_CODE_GROUP_SIZE = 4;

export const LINK_CODE_MIN_TTL_MINUTES = 5;
export const LINK_CODE_MAX_TTL_MINUTES = 7 * 24 * 60;
export const LINK_CODE_DEFAULT_TTL_MINUTES = 24 * 60;

/** Domain separation so this hash can never equal a hash used elsewhere. */
const HASH_NAMESPACE = "okass.student-link.v1:";

export type RandomBytesFn = (size: number) => Buffer;

export interface LinkCodeRow {
  id: number;
  workspaceId: number;
  studentId: number;
  expiresAt: Date;
  consumedAt: Date | null;
  revokedAt: Date | null;
}

export type RedeemFailureReason =
  | "code_invalid"
  | "code_expired"
  | "code_used"
  | "code_revoked"
  | "student_already_linked";

export type RedeemDecision =
  | { ok: true }
  | { ok: false; reason: RedeemFailureReason };

/** Uppercase, strip spaces and dashes, then accept only alphabet symbols. */
export function normalizeLinkCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const compact = raw.replace(/[\s-]+/g, "").toUpperCase();
  if (compact.length !== LINK_CODE_LENGTH) return null;
  for (const ch of compact) {
    if (!LINK_CODE_ALPHABET.includes(ch)) return null;
  }
  return compact;
}

/** ABCD1234EFGH5678 -> ABCD-1234-EFGH-5678 (display only). */
export function formatLinkCode(compact: string): string {
  const groups: string[] = [];
  for (let i = 0; i < compact.length; i += LINK_CODE_GROUP_SIZE) {
    groups.push(compact.slice(i, i + LINK_CODE_GROUP_SIZE));
  }
  return groups.join("-");
}

/**
 * 80 bits of CSPRNG output, rendered in the link-code alphabet. Math.random is
 * never acceptable here: a predictable code is an account takeover.
 */
export function generateLinkCode(random: RandomBytesFn = nodeRandomBytes): string {
  const bytes = random(LINK_CODE_LENGTH);
  if (!Buffer.isBuffer(bytes) || bytes.length < LINK_CODE_LENGTH) {
    throw new Error("insufficient_random_bytes");
  }
  let out = "";
  for (let i = 0; i < LINK_CODE_LENGTH; i += 1) {
    out += LINK_CODE_ALPHABET[bytes[i] % LINK_CODE_ALPHABET.length];
  }
  return out;
}

/**
 * Deterministic one-way digest of a normalized code. `pepper` is a server
 * secret, never stored beside the hash, so a database dump alone does not let
 * an attacker test guesses offline without also stealing the pepper.
 */
export function hashLinkCode(compact: string, pepper: string): string {
  if (!pepper) throw new Error("link_code_pepper_missing");
  return createHmac("sha256", pepper).update(HASH_NAMESPACE + compact).digest("hex");
}

/** Constant-time compare for callers that already hold a candidate hash. */
export function hashesEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * The pepper must be a real deployment secret. There is deliberately NO
 * hard-coded fallback: a missing secret makes the feature unavailable (503)
 * instead of silently hashing with a public constant.
 */
export function resolveLinkCodePepper(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = (env.LINK_CODE_PEPPER ?? "").trim();
  if (explicit.length >= 16) return explicit;
  const fallback = (env.JWT_SECRET ?? "").trim();
  if (fallback.length >= 16) return fallback;
  return null;
}

/** Clamp a caller-supplied TTL into the allowed window. */
export function clampTtlMinutes(raw: unknown): number {
  const n = Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n)) return LINK_CODE_DEFAULT_TTL_MINUTES;
  return Math.min(Math.max(n, LINK_CODE_MIN_TTL_MINUTES), LINK_CODE_MAX_TTL_MINUTES);
}

/**
 * The single decision every redemption makes. Kept pure so the same rules run
 * in the route, in tests, and in any future batch tool. `studentLinked` is the
 * current state of the target student record (true = already has an account).
 */
export function evaluateRedemption(
  row: LinkCodeRow | null,
  now: Date,
  studentLinked: boolean,
): RedeemDecision {
  if (!row) return { ok: false, reason: "code_invalid" };
  if (row.revokedAt) return { ok: false, reason: "code_revoked" };
  if (row.consumedAt) return { ok: false, reason: "code_used" };
  if (row.expiresAt.getTime() <= now.getTime()) return { ok: false, reason: "code_expired" };
  if (studentLinked) return { ok: false, reason: "student_already_linked" };
  return { ok: true };
}

/** What a teacher sees about a code. Never contains the code or its hash. */
export function describeLinkCodeState(row: LinkCodeRow, now: Date): "active" | "used" | "revoked" | "expired" {
  if (row.revokedAt) return "revoked";
  if (row.consumedAt) return "used";
  if (row.expiresAt.getTime() <= now.getTime()) return "expired";
  return "active";
}

export interface ThrottleDecision {
  blocked: boolean;
  retryAfterMs: number;
  remaining: number;
}

/**
 * Fixed-window failure throttle. Keys are opaque strings the route builds from
 * the authenticated user id plus the client ip, so one account behind one ip
 * cannot grind codes. Success clears the key. In-memory by design: the redeem
 * endpoint is also covered by express-rate-limit, and losing the map on restart
 * only resets a counter, it never grants access.
 */
export class AttemptThrottle {
  private readonly failures = new Map<string, number[]>();

  constructor(
    private readonly opts: { maxFailures?: number; windowMs?: number; now?: () => number } = {},
  ) {}

  private get maxFailures(): number {
    return this.opts.maxFailures ?? 5;
  }

  private get windowMs(): number {
    return this.opts.windowMs ?? 15 * 60 * 1000;
  }

  private now(): number {
    return this.opts.now ? this.opts.now() : Date.now();
  }

  private prune(key: string, cutoff: number): number[] {
    const kept = (this.failures.get(key) ?? []).filter((t) => t > cutoff);
    if (kept.length === 0) this.failures.delete(key);
    else this.failures.set(key, kept);
    return kept;
  }

  check(key: string): ThrottleDecision {
    const now = this.now();
    const recent = this.prune(key, now - this.windowMs);
    if (recent.length < this.maxFailures) {
      return { blocked: false, retryAfterMs: 0, remaining: this.maxFailures - recent.length };
    }
    const oldest = recent[0] ?? now;
    return {
      blocked: true,
      retryAfterMs: Math.max(0, oldest + this.windowMs - now),
      remaining: 0,
    };
  }

  recordFailure(key: string): void {
    const now = this.now();
    const recent = this.prune(key, now - this.windowMs);
    recent.push(now);
    this.failures.set(key, recent);
  }

  recordSuccess(key: string): void {
    this.failures.delete(key);
  }

  reset(): void {
    this.failures.clear();
  }

  get size(): number {
    return this.failures.size;
  }
}
