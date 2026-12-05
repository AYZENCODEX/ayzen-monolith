/**
 * student-invites.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure rules for Okass student INVITE LINKS. No DB, no Express, so the whole
 * security model is unit-testable and a reviewer can read it in one file.
 *
 * The model (replaces the old typed redeem code):
 *   - A teacher generates an invite for ONE student record. The secret in the
 *     link is 256 bits of crypto.randomBytes rendered as base64url (43 chars).
 *     That is far too long to type, which is the point: it only ever travels
 *     inside a URL the teacher hands over, so it cannot be shoulder-surfed or
 *     brute forced by hand.
 *   - The database stores ONLY an HMAC-SHA256 of the token, keyed with a
 *     server-side pepper (LINK_CODE_PEPPER, else LINK_INVITE_PEPPER, else
 *     JWT_SECRET). The raw token exists in exactly one place: the HTTP response
 *     that created it. No log line, no plaintext column, no recoverable copy.
 *   - Single use: consumed_at is written inside the same SQL statement that
 *     binds the account, so two concurrent claims cannot both win.
 *   - Expiry, revocation, and "student already has a portal account" are all
 *     evaluated before anything is bound, so a leaked invite can never take
 *     over a live portal account or a different student's record.
 *   - Nothing here ever returns student data for an unclaimed invite. The
 *     preview answers only "is this secret still usable".
 *
 * Domain separation: the HMAC namespace below is distinct from every other
 * hash in the codebase (and from the retired v1 redeem-code namespace), so an
 * invite hash can never collide with another feature's digest.
 */

import { createHmac, randomBytes as nodeRandomBytes, timingSafeEqual } from "node:crypto";

/** 32 bytes = 256 bits of CSPRNG entropy per invite. */
export const INVITE_TOKEN_BYTES = 32;
/** base64url of 32 bytes without padding is always 43 characters. */
export const INVITE_TOKEN_LENGTH = 43;

/** Where the SPA mounts the signup page. Server returns the path, not an origin. */
export const INVITE_PATH_PREFIX = "/student-invite/";

export const INVITE_MIN_TTL_MINUTES = 5;
export const INVITE_MAX_TTL_MINUTES = 7 * 24 * 60;
export const INVITE_DEFAULT_TTL_MINUTES = 24 * 60;

export const INVITE_MIN_PASSWORD_LENGTH = 8;
export const INVITE_MAX_PASSWORD_LENGTH = 72;
export const INVITE_MAX_EMAIL_LENGTH = 320;

/** URL-safe base64url alphabet, fixed length, no padding. */
const TOKEN_SHAPE_RE = /^[A-Za-z0-9_-]{43}$/;

/** Domain separation. Never reuse this string for another digest. */
const HASH_NAMESPACE = "okass.student-invite.v2:";

export type RandomBytesFn = (size: number) => Buffer;

export interface InviteRow {
  id: number;
  workspaceId: number;
  studentId: number;
  expiresAt: Date;
  consumedAt: Date | null;
  revokedAt: Date | null;
  claimedEmail?: string | null;
}

export type InviteFailureReason =
  | "invite_invalid"
  | "invite_expired"
  | "invite_used"
  | "invite_revoked"
  | "student_already_linked";

export type InviteDecision = { ok: true } | { ok: false; reason: InviteFailureReason };

/** What a teacher sees about one invite. Never contains the token or its hash. */
export type InviteState = "active" | "used" | "revoked" | "expired";

/**
 * 256 bits of CSPRNG output, base64url. Math.random is never acceptable here:
 * a predictable token is an account takeover.
 */
export function generateInviteToken(random: RandomBytesFn = nodeRandomBytes): string {
  const bytes = random(INVITE_TOKEN_BYTES);
  if (!Buffer.isBuffer(bytes) || bytes.length < INVITE_TOKEN_BYTES) {
    throw new Error("insufficient_random_bytes");
  }
  const token = bytes.subarray(0, INVITE_TOKEN_BYTES).toString("base64url");
  if (token.length !== INVITE_TOKEN_LENGTH) throw new Error("invite_token_length");
  return token;
}

/**
 * Accept only a syntactically valid invite secret, and only one that decodes
 * back to exactly 32 bytes (so a truncated or padded token is rejected before
 * it ever reaches a hash lookup).
 */
export function normalizeInviteToken(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const token = raw.trim();
  if (!TOKEN_SHAPE_RE.test(token)) return null;
  let decoded: Buffer;
  try {
    decoded = Buffer.from(token, "base64url");
  } catch {
    return null;
  }
  if (decoded.length !== INVITE_TOKEN_BYTES) return null;
  // Reject non-canonical encodings (last-char aliases) so one secret has
  // exactly one valid spelling and therefore exactly one hash.
  if (decoded.toString("base64url") !== token) return null;
  return token;
}

/**
 * Deterministic one-way digest of a normalized token. `pepper` is a server
 * secret, never stored beside the hash, so a database dump alone does not let
 * an attacker test guesses offline without also stealing the pepper.
 */
export function hashInviteToken(token: string, pepper: string): string {
  if (!pepper) throw new Error("invite_pepper_missing");
  if (!token) throw new Error("invite_token_missing");
  return createHmac("sha256", pepper).update(HASH_NAMESPACE + token).digest("hex");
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
 * instead of silently hashing with a public constant. The env var names are
 * reused so no new secret has to be provisioned to ship this.
 */
export function resolveInvitePepper(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = (env.LINK_CODE_PEPPER ?? "").trim();
  if (explicit.length >= 16) return explicit;
  const dedicated = (env.LINK_INVITE_PEPPER ?? "").trim();
  if (dedicated.length >= 16) return dedicated;
  const fallback = (env.JWT_SECRET ?? "").trim();
  if (fallback.length >= 16) return fallback;
  return null;
}

/** Clamp a caller-supplied TTL into the allowed window. */
export function clampInviteTtlMinutes(raw: unknown): number {
  const n = Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n)) return INVITE_DEFAULT_TTL_MINUTES;
  return Math.min(Math.max(n, INVITE_MIN_TTL_MINUTES), INVITE_MAX_TTL_MINUTES);
}

/** The SPA path the invite secret lives in. Absolute origin is added client side. */
export function buildInvitePath(token: string): string {
  if (!normalizeInviteToken(token)) throw new Error("invite_token_invalid");
  return `${INVITE_PATH_PREFIX}${token}`;
}

/**
 * The single decision every claim makes. Kept pure so the same rules run in the
 * route, in the service, and in tests. `studentLinked` is the current state of
 * the target student record (true = already has a portal account).
 *
 * Order matters: the invite's own terminal state is reported first, so a caller
 * holding a dead link learns about the link and never about the student.
 */
export function evaluateInvite(row: InviteRow | null, now: Date, studentLinked: boolean): InviteDecision {
  if (!row) return { ok: false, reason: "invite_invalid" };
  if (row.revokedAt) return { ok: false, reason: "invite_revoked" };
  if (row.consumedAt) return { ok: false, reason: "invite_used" };
  if (row.expiresAt.getTime() <= now.getTime()) return { ok: false, reason: "invite_expired" };
  if (studentLinked) return { ok: false, reason: "student_already_linked" };
  return { ok: true };
}

export function describeInviteState(row: InviteRow, now: Date): InviteState {
  if (row.revokedAt) return "revoked";
  if (row.consumedAt) return "used";
  if (row.expiresAt.getTime() <= now.getTime()) return "expired";
  return "active";
}

/** Minimal, boring email check: shape only, real deliverability is proven by login later. */
export function normalizeInviteEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 6 || email.length > INVITE_MAX_EMAIL_LENGTH) return null;
  if (/\s/.test(email)) return null;
  if (!/^[^@]+@[^@.]+(\.[^@.]+)+$/.test(email)) return null;
  return email;
}

/** Returns a user-facing reason, or null when the password is acceptable. */
export function validateInvitePassword(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0) return "Password is required.";
  if (raw.length < INVITE_MIN_PASSWORD_LENGTH) {
    return `Use at least ${INVITE_MIN_PASSWORD_LENGTH} characters.`;
  }
  // bcrypt silently truncates past 72 bytes; refuse instead of accepting a
  // password that is not the one that will actually be checked.
  if (Buffer.byteLength(raw, "utf8") > INVITE_MAX_PASSWORD_LENGTH) {
    return "That password is too long.";
  }
  return null;
}

/**
 * A stable, non-guessable username derived from the student's email local part.
 * The invite never asks the student to invent one, and the derived value can
 * never impersonate a reserved or existing account: `salt` is required so two
 * students with the same local part do not collide, and the caller retries with
 * a fresh salt on a unique-violation.
 */
export function deriveStudentUsername(email: string, salt: string): string {
  const local = email.split("@")[0] ?? "";
  const base = local
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20) || "student";
  const suffix = salt.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6) || "000000";
  return `${base}_${suffix}`.slice(0, 30);
}

export interface ThrottleDecision {
  blocked: boolean;
  retryAfterMs: number;
  remaining: number;
}

/**
 * Fixed-window failure throttle. Keys are opaque strings the route builds from
 * the client ip (and the user id when the caller is signed in), so one client
 * cannot grind invite secrets. Success clears the key. In-memory by design: the
 * endpoints are also covered by express-rate-limit, and losing the map on
 * restart only resets a counter, it never grants access.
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
