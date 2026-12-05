/**
 * student-invite-service.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * DB half of the one-time INVITE LINK student linking flow (replaces the typed
 * redeem code that shipped first in this branch).
 *
 * Security properties enforced HERE, not in the UI:
 *   1. Creation is workspace-scoped: the student must belong to the caller's
 *      coaching workspace, checked while holding a row lock on that student.
 *      Regenerating revokes every still-live invite for the same student, so a
 *      student can never have two usable links.
 *   2. The database stores only an HMAC of the token (student-invites.ts). The
 *      raw token is returned exactly once, by createInvite, and is never
 *      written to a log line, an audit row or a second column.
 *   3. Claiming is ONE transaction: lock the invite, lock the student, create
 *      (or reuse, for an already-signed-in user) the account, bind
 *      coaching_students.portal_user_id while it is still NULL, and stamp
 *      consumed_at on the invite. A failure anywhere rolls the whole thing
 *      back, so a failed claim cannot burn a good invite, half-create an
 *      account, or leave a student bound to nobody.
 *   4. Two concurrent claims of the same invite: the second blocks on the row
 *      lock, re-reads consumed_at, and is rejected. Two invites racing for the
 *      same student: the second sees portal_user_id already set.
 *   5. Nothing about the student (id, name, code, batch, email) is returned
 *      before the binding succeeds. Preview answers only "is this secret still
 *      usable".
 *   6. Audit rows carry ids and state only — never the token, its hash, or the
 *      password.
 */

import { db } from "@workspace/db";
import { sql, type SQL } from "drizzle-orm";
import { writeAudit } from "../lib/coaching-audit";
import { hashPassword } from "../lib/password";
import {
  buildInvitePath,
  clampInviteTtlMinutes,
  deriveStudentUsername,
  describeInviteState,
  evaluateInvite,
  generateInviteToken,
  hashInviteToken,
  normalizeInviteEmail,
  normalizeInviteToken,
  validateInvitePassword,
  type InviteFailureReason,
  type InviteRow,
  type InviteState,
} from "./student-invites";

export type InviteErrorCode =
  | "invite_invalid"
  | "invite_expired"
  | "invite_used"
  | "invite_revoked"
  | "student_already_linked"
  | "account_already_linked"
  | "email_taken"
  | "email_invalid"
  | "password_invalid"
  | "student_not_found"
  | "invite_not_found"
  | "invite_create_conflict"
  | "invites_unavailable"
  | "invite_pepper_missing";

const STATUS: Record<InviteErrorCode, number> = {
  invite_invalid: 404,
  invite_expired: 410,
  invite_used: 410,
  invite_revoked: 410,
  student_already_linked: 409,
  account_already_linked: 409,
  email_taken: 409,
  email_invalid: 400,
  password_invalid: 400,
  student_not_found: 404,
  invite_not_found: 404,
  invite_create_conflict: 409,
  invites_unavailable: 503,
  invite_pepper_missing: 503,
};

/**
 * Messages are deliberately identical for every dead-link reason that could
 * otherwise be used to probe which student a token belonged to, except for the
 * few states the holder genuinely has to act on (expired / used / revoked).
 */
const MESSAGE: Record<InviteErrorCode, string> = {
  invite_invalid: "This invite link is not valid. Ask your teacher for a new one.",
  invite_expired: "This invite link has expired. Ask your teacher for a new one.",
  invite_used: "This invite link was already used. Ask your teacher for a new one.",
  invite_revoked: "This invite link was cancelled. Ask your teacher for a new one.",
  student_already_linked: "This student already has a portal account.",
  account_already_linked: "This account is already linked to a student.",
  email_taken: "An account with this email already exists. Sign in first, then open the link again.",
  email_invalid: "Enter a valid email address.",
  password_invalid: "Password is required.",
  student_not_found: "Student not found.",
  invite_not_found: "Invite not found.",
  invite_create_conflict: "An invite was created for this student a moment ago. Try again.",
  invites_unavailable: "Portal linking is not available yet.",
  invite_pepper_missing: "Portal linking is not configured.",
};

export class InviteError extends Error {
  constructor(
    public readonly code: InviteErrorCode,
    public readonly status: number = STATUS[code],
  ) {
    super(MESSAGE[code]);
  }
}

function pgCode(err: unknown): string | null {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code ?? e?.cause?.code ?? null;
}

async function rows<T>(query: SQL): Promise<T[]> {
  const result = (await db.execute(query)) as unknown as { rows: T[] };
  return result.rows ?? [];
}

function mapReason(reason: InviteFailureReason): InviteErrorCode {
  switch (reason) {
    case "invite_expired":
    case "invite_used":
    case "invite_revoked":
    case "student_already_linked":
      return reason;
    default:
      return "invite_invalid";
  }
}

export interface CreatedInvite {
  id: number;
  studentId: number;
  /** Shown once. Never stored, never logged, never returned again. */
  token: string;
  /** App-relative path the SPA turns into an absolute link. */
  path: string;
  expiresAt: string;
  ttlMinutes: number;
}

/**
 * Create (or regenerate) the live invite for one student. Calling this again
 * for the same student revokes the previous unused invite in the same
 * transaction.
 */
export async function createInvite(args: {
  workspaceId: number;
  studentId: number;
  actorUserId: number | null;
  ttlMinutes?: unknown;
  pepper: string;
  ip?: string | null;
}): Promise<CreatedInvite> {
  const ttlMinutes = clampInviteTtlMinutes(args.ttlMinutes);
  const token = generateInviteToken();
  const tokenHash = hashInviteToken(token, args.pepper);

  let created: { id: number; expires_at: Date } | null = null;
  let revokedBefore = 0;

  try {
    await db.transaction(async (tx) => {
      const locked = (await tx.execute(sql`
        SELECT id, portal_user_id
          FROM coaching_students
         WHERE id = ${args.studentId} AND workspace_id = ${args.workspaceId}
         FOR UPDATE
      `)) as unknown as { rows: { id: number; portal_user_id: number | null }[] };
      const student = locked.rows?.[0];
      if (!student) throw new InviteError("student_not_found");
      if (student.portal_user_id != null) throw new InviteError("student_already_linked");

      const revoked = (await tx.execute(sql`
        UPDATE coaching_student_invites
           SET revoked_at = NOW(), revoked_by_user_id = ${args.actorUserId}
         WHERE student_id = ${args.studentId}
           AND workspace_id = ${args.workspaceId}
           AND consumed_at IS NULL
           AND revoked_at IS NULL
        RETURNING id
      `)) as unknown as { rows: { id: number }[] };
      revokedBefore = revoked.rows?.length ?? 0;

      const inserted = (await tx.execute(sql`
        INSERT INTO coaching_student_invites
          (workspace_id, student_id, token_hash, created_by_user_id, expires_at)
        VALUES
          (${args.workspaceId}, ${args.studentId}, ${tokenHash}, ${args.actorUserId},
           NOW() + (${ttlMinutes}::int * INTERVAL '1 minute'))
        RETURNING id, expires_at
      `)) as unknown as { rows: { id: number; expires_at: Date }[] };
      created = inserted.rows?.[0] ?? null;
      if (!created) throw new InviteError("invite_create_conflict");
    });
  } catch (err) {
    if (err instanceof InviteError) throw err;
    const code = pgCode(err);
    if (code === "23505") throw new InviteError("invite_create_conflict");
    if (code === "42P01") throw new InviteError("invites_unavailable");
    throw err;
  }

  const row = created as unknown as { id: number; expires_at: Date };
  await writeAudit({
    workspaceId: args.workspaceId,
    actorUserId: args.actorUserId,
    action: revokedBefore > 0 ? "portal.student_invite.regenerate" : "portal.student_invite.create",
    entity: "coaching_student",
    entityId: args.studentId,
    meta: { inviteId: row.id, ttlMinutes, revokedBefore },
    ip: args.ip ?? null,
  });

  return {
    id: row.id,
    studentId: args.studentId,
    token,
    path: buildInvitePath(token),
    expiresAt: new Date(row.expires_at).toISOString(),
    ttlMinutes,
  };
}

export interface InviteSummary {
  id: number;
  studentId: number;
  createdAt: string;
  expiresAt: string;
  consumedAt: string | null;
  revokedAt: string | null;
  state: InviteState;
  createdByUserId: number | null;
  claimedEmail: string | null;
}

/** Metadata only: no token, no hash. Safe to render in the teacher console. */
export async function listInvites(args: {
  workspaceId: number;
  studentId: number;
  limit?: number;
}): Promise<{ invites: InviteSummary[]; portalUserId: number | null }> {
  try {
    const studentRows = await rows<{ portal_user_id: number | null }>(sql`
      SELECT portal_user_id FROM coaching_students
       WHERE id = ${args.studentId} AND workspace_id = ${args.workspaceId}
    `);
    const student = studentRows[0];
    if (!student) throw new InviteError("student_not_found");

    const invites = await rows<{
      id: number;
      student_id: number;
      created_at: Date;
      expires_at: Date;
      consumed_at: Date | null;
      revoked_at: Date | null;
      created_by_user_id: number | null;
      claimed_email: string | null;
    }>(sql`
      SELECT id, student_id, created_at, expires_at, consumed_at, revoked_at,
             created_by_user_id, claimed_email
        FROM coaching_student_invites
       WHERE student_id = ${args.studentId} AND workspace_id = ${args.workspaceId}
       ORDER BY created_at DESC
       LIMIT ${Math.min(Math.max(args.limit ?? 10, 1), 50)}
    `);

    const now = new Date();
    return {
      portalUserId: student.portal_user_id,
      invites: invites.map((c) => ({
        id: c.id,
        studentId: c.student_id,
        createdAt: new Date(c.created_at).toISOString(),
        expiresAt: new Date(c.expires_at).toISOString(),
        consumedAt: c.consumed_at ? new Date(c.consumed_at).toISOString() : null,
        revokedAt: c.revoked_at ? new Date(c.revoked_at).toISOString() : null,
        state: describeInviteState(
          {
            id: c.id,
            workspaceId: args.workspaceId,
            studentId: c.student_id,
            expiresAt: new Date(c.expires_at),
            consumedAt: c.consumed_at ? new Date(c.consumed_at) : null,
            revokedAt: c.revoked_at ? new Date(c.revoked_at) : null,
          },
          now,
        ),
        createdByUserId: c.created_by_user_id,
        // Only ever the email the student themselves chose at claim time.
        claimedEmail: c.consumed_at ? c.claimed_email : null,
      })),
    };
  } catch (err) {
    if (err instanceof InviteError) throw err;
    if (pgCode(err) === "42P01") throw new InviteError("invites_unavailable");
    throw err;
  }
}

/** Revoke one unused invite. Already used/revoked invites are reported, not undone. */
export async function revokeInvite(args: {
  workspaceId: number;
  studentId: number;
  inviteId: number;
  actorUserId: number | null;
  ip?: string | null;
}): Promise<{ id: number; revoked: boolean }> {
  try {
    const updated = await rows<{ id: number }>(sql`
      UPDATE coaching_student_invites
         SET revoked_at = NOW(), revoked_by_user_id = ${args.actorUserId}
       WHERE id = ${args.inviteId}
         AND student_id = ${args.studentId}
         AND workspace_id = ${args.workspaceId}
         AND consumed_at IS NULL
         AND revoked_at IS NULL
      RETURNING id
    `);
    const hit = updated[0];
    if (!hit) {
      const exists = await rows<{ id: number }>(sql`
        SELECT id FROM coaching_student_invites
         WHERE id = ${args.inviteId} AND student_id = ${args.studentId} AND workspace_id = ${args.workspaceId}
      `);
      if (!exists[0]) throw new InviteError("invite_not_found");
      return { id: args.inviteId, revoked: false };
    }
    await writeAudit({
      workspaceId: args.workspaceId,
      actorUserId: args.actorUserId,
      action: "portal.student_invite.revoke",
      entity: "coaching_student",
      entityId: args.studentId,
      meta: { inviteId: args.inviteId },
      ip: args.ip ?? null,
    });
    return { id: args.inviteId, revoked: true };
  } catch (err) {
    if (err instanceof InviteError) throw err;
    if (pgCode(err) === "42P01") throw new InviteError("invites_unavailable");
    throw err;
  }
}

export interface InvitePreview {
  valid: boolean;
  reason: InviteFailureReason | null;
  expiresAt: string | null;
}

/**
 * Public, pre-signup check. Answers only "can this secret still be claimed".
 * No student id, name, code, batch or email is ever included, so a stolen or
 * guessed link reveals nothing about who it belongs to.
 */
export async function previewInvite(args: {
  rawToken: unknown;
  pepper: string;
}): Promise<InvitePreview> {
  const token = normalizeInviteToken(args.rawToken);
  if (!token) return { valid: false, reason: "invite_invalid", expiresAt: null };
  const tokenHash = hashInviteToken(token, args.pepper);

  let found: InviteRow | null = null;
  let studentLinked = false;
  try {
    const out = await rows<{
      id: number;
      workspace_id: number;
      student_id: number;
      expires_at: Date;
      consumed_at: Date | null;
      revoked_at: Date | null;
      portal_user_id: number | null;
    }>(sql`
      SELECT i.id, i.workspace_id, i.student_id, i.expires_at, i.consumed_at, i.revoked_at,
             s.portal_user_id
        FROM coaching_student_invites i
        JOIN coaching_students s ON s.id = i.student_id
       WHERE i.token_hash = ${tokenHash}
       LIMIT 1
    `);
    const r = out[0];
    if (r) {
      found = {
        id: r.id,
        workspaceId: r.workspace_id,
        studentId: r.student_id,
        expiresAt: new Date(r.expires_at),
        consumedAt: r.consumed_at ? new Date(r.consumed_at) : null,
        revokedAt: r.revoked_at ? new Date(r.revoked_at) : null,
        claimedEmail: null,
      };
      studentLinked = r.portal_user_id != null;
    }
  } catch (err) {
    if (pgCode(err) === "42P01") return { valid: false, reason: "invite_invalid", expiresAt: null };
    throw err;
  }

  const decision = evaluateInvite(found, new Date(), studentLinked);
  if (decision.ok) {
    return { valid: true, reason: null, expiresAt: found ? found.expiresAt.toISOString() : null };
  }
  return { valid: false, reason: decision.reason, expiresAt: null };
}

export interface ClaimedInvite {
  inviteId: number;
  studentId: number;
  workspaceId: number;
  userId: number;
  created: boolean;
}

/**
 * Atomically claim an invite.
 *
 * Two entry shapes, both safe:
 *   - anonymous: email + password are supplied, a brand new account is created
 *     and immediately bound (existing email => 409, never a silent takeover).
 *   - signed in: `existingUserId` is the caller's own verified session, and the
 *     invite is bound to that account without re-typing a password.
 */
export async function claimInvite(args: {
  rawToken: unknown;
  pepper: string;
  email?: unknown;
  password?: unknown;
  existingUserId?: number | null;
  ip?: string | null;
}): Promise<ClaimedInvite> {
  const token = normalizeInviteToken(args.rawToken);
  if (!token) throw new InviteError("invite_invalid");
  const tokenHash = hashInviteToken(token, args.pepper);

  const signedIn = args.existingUserId != null;
  let email: string | null = null;
  let passwordHash: string | null = null;

  if (!signedIn) {
    email = normalizeInviteEmail(args.email);
    if (!email) throw new InviteError("email_invalid");
    const problem = validateInvitePassword(args.password);
    if (problem) throw new InviteError("password_invalid");
    // Hash OUTSIDE the transaction: bcrypt is ~100ms and must not hold row
    // locks. The plaintext never leaves this function.
    passwordHash = await hashPassword(String(args.password));
  }

  let result: ClaimedInvite | null = null;
  let failure: InviteError | null = null;

  try {
    await db.transaction(async (tx) => {
      const inviteRes = (await tx.execute(sql`
        SELECT id, workspace_id, student_id, expires_at, consumed_at, revoked_at
          FROM coaching_student_invites
         WHERE token_hash = ${tokenHash}
         FOR UPDATE
      `)) as unknown as {
        rows: {
          id: number;
          workspace_id: number;
          student_id: number;
          expires_at: Date;
          consumed_at: Date | null;
          revoked_at: Date | null;
        }[];
      };
      const invite = inviteRes.rows?.[0];
      if (!invite) throw new InviteError("invite_invalid");

      const studentRes = (await tx.execute(sql`
        SELECT id, portal_user_id
          FROM coaching_students
         WHERE id = ${invite.student_id} AND workspace_id = ${invite.workspace_id}
         FOR UPDATE
      `)) as unknown as { rows: { id: number; portal_user_id: number | null }[] };
      const student = studentRes.rows?.[0];
      if (!student) throw new InviteError("invite_invalid");

      const decision = evaluateInvite(
        {
          id: invite.id,
          workspaceId: invite.workspace_id,
          studentId: invite.student_id,
          expiresAt: new Date(invite.expires_at),
          consumedAt: invite.consumed_at ? new Date(invite.consumed_at) : null,
          revokedAt: invite.revoked_at ? new Date(invite.revoked_at) : null,
        },
        new Date(),
        student.portal_user_id != null,
      );
      if (!decision.ok) throw new InviteError(mapReason(decision.reason));

      let userId: number;
      let created = false;

      if (signedIn) {
        userId = args.existingUserId as number;
        // One portal account can hold at most one student record.
        const already = (await tx.execute(sql`
          SELECT id FROM coaching_students
           WHERE portal_user_id = ${userId}
             AND id <> ${student.id}
           LIMIT 1
        `)) as unknown as { rows: { id: number }[] };
        if ((already.rows?.length ?? 0) > 0) throw new InviteError("account_already_linked");
      } else {
        const taken = (await tx.execute(sql`
          SELECT id FROM users WHERE lower(email) = ${email} LIMIT 1
        `)) as unknown as { rows: { id: number }[] };
        if ((taken.rows?.length ?? 0) > 0) {
          // Never bind a pre-existing account from an anonymous claim: an
          // invite holder who also knows this end's shape would otherwise take
          // over an account they do not control. They must sign in first.
          throw new InviteError("email_taken");
        }

        let insertedUserId: number | null = null;
        for (let attempt = 0; attempt < 5 && insertedUserId == null; attempt += 1) {
          const username = deriveStudentUsername(
            email as string,
            `${student.id}${attempt}${generateInviteToken().slice(0, 4)}`,
          );
          try {
            const ins = (await tx.execute(sql`
              INSERT INTO users
                (username, email, password_hash, role, status, email_verified, two_fa_enabled)
              VALUES
                (${username}, ${email}, ${passwordHash}, 'user', 'active', true, false)
              RETURNING id
            `)) as unknown as { rows: { id: number }[] };
            insertedUserId = ins.rows?.[0]?.id ?? null;
          } catch (err) {
            if (pgCode(err) !== "23505") throw err;
          }
        }
        if (insertedUserId == null) throw new InviteError("invite_create_conflict");
        userId = insertedUserId;
        created = true;
      }

      const bound = (await tx.execute(sql`
        UPDATE coaching_students
           SET portal_user_id = ${userId}, updated_at = NOW()
         WHERE id = ${student.id}
           AND workspace_id = ${invite.workspace_id}
           AND portal_user_id IS NULL
        RETURNING id
      `)) as unknown as { rows: { id: number }[] };
      if (!bound.rows?.[0]) throw new InviteError("student_already_linked");

      const claimed = (await tx.execute(sql`
        UPDATE coaching_student_invites
           SET consumed_at = NOW(), consumed_by_user_id = ${userId}, claimed_email = ${email}
         WHERE id = ${invite.id}
           AND consumed_at IS NULL
           AND revoked_at IS NULL
        RETURNING id
      `)) as unknown as { rows: { id: number }[] };
      if (!claimed.rows?.[0]) throw new InviteError("invite_used");

      result = {
        inviteId: invite.id,
        studentId: student.id,
        workspaceId: invite.workspace_id,
        userId,
        created,
      };
    });
  } catch (err) {
    if (err instanceof InviteError) {
      failure = err;
    } else {
      const code = pgCode(err);
      if (code === "23505") failure = new InviteError("account_already_linked");
      else if (code === "42P01") failure = new InviteError("invites_unavailable");
      else throw err;
    }
  }

  if (failure || !result) {
    const err = failure ?? new InviteError("invite_invalid");
    // Reason is recorded with ids only; the token and password never appear.
    const inviteId = await rows<{ id: number; workspace_id: number; student_id: number }>(sql`
      SELECT id, workspace_id, student_id FROM coaching_student_invites
       WHERE token_hash = ${tokenHash} LIMIT 1
    `).catch(() => []);
    const row = inviteId[0];
    if (row) {
      await rows(sql`
        UPDATE coaching_student_invites
           SET failed_attempts = failed_attempts + 1
         WHERE id = ${row.id} AND failed_attempts < 1000
      `).catch(() => []);
      await writeAudit({
        workspaceId: row.workspace_id,
        actorUserId: args.existingUserId ?? null,
        action: "portal.student_invite.claim_failed",
        entity: "coaching_student",
        entityId: row.student_id,
        meta: { inviteId: row.id, reason: err.code },
        ip: args.ip ?? null,
      }).catch(() => undefined);
    }
    throw err;
  }

  const done = result as ClaimedInvite;
  await writeAudit({
    workspaceId: done.workspaceId,
    actorUserId: done.userId,
    action: "portal.student_invite.claim",
    entity: "coaching_student",
    entityId: done.studentId,
    meta: { inviteId: done.inviteId, createdAccount: done.created },
    ip: args.ip ?? null,
  });
  return done;
}
