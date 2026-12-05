/**
 * link-code-service.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * DB half of the redeem-code student linking flow.
 *
 * Security properties enforced HERE (not in the UI):
 *   1. Creation is workspace-scoped: the student must belong to the caller's
 *      workspace, checked inside the same transaction that writes the code.
 *   2. Regeneration revokes every still-unused code for that student before the
 *      new row is written, so at most one live code exists per student.
 *   3. Redemption is ONE SQL statement: it locks the code row, flips
 *      coaching_students.portal_user_id only when it is still NULL, and marks
 *      the code consumed in the same statement. Two concurrent redemptions of
 *      the same code, or two codes racing for the same student, cannot both
 *      succeed (row lock + the unique index on portal_user_id).
 *   4. Reading, listing and revoking never return the hash, and the raw code is
 *      returned only by create (the one-time reveal).
 *   5. Audit rows carry ids and state only. A raw code or its hash is never
 *      written to the audit table or to any log line.
 */

import { db } from "@workspace/db";
import { sql, type SQL } from "drizzle-orm";
import { writeAudit } from "../lib/coaching-audit";
import {
  clampTtlMinutes,
  describeLinkCodeState,
  evaluateRedemption,
  generateLinkCode,
  hashLinkCode,
  formatLinkCode,
  normalizeLinkCode,
} from "./link-codes";

export type LinkCodeErrorCode =
  | "code_invalid"
  | "code_expired"
  | "code_used"
  | "code_revoked"
  | "student_already_linked"
  | "account_already_linked"
  | "student_not_found"
  | "code_not_found"
  | "code_create_conflict"
  | "link_codes_unavailable"
  | "link_code_pepper_missing";

const STATUS: Record<LinkCodeErrorCode, number> = {
  code_invalid: 400,
  code_expired: 400,
  code_used: 400,
  code_revoked: 400,
  student_already_linked: 409,
  account_already_linked: 409,
  student_not_found: 404,
  code_not_found: 404,
  code_create_conflict: 409,
  link_codes_unavailable: 503,
  link_code_pepper_missing: 503,
};

const MESSAGE: Record<LinkCodeErrorCode, string> = {
  code_invalid: "That code is not valid.",
  code_expired: "That code has expired. Ask your teacher for a new one.",
  code_used: "That code has already been used. Ask your teacher for a new one.",
  code_revoked: "That code was cancelled. Ask your teacher for a new one.",
  student_already_linked: "This student already has a portal account.",
  account_already_linked: "This account is already linked to a student.",
  student_not_found: "Student not found.",
  code_not_found: "Code not found.",
  code_create_conflict: "A code was created for this student a moment ago. Try again.",
  link_codes_unavailable: "Portal linking is not available yet.",
  link_code_pepper_missing: "Portal linking is not configured.",
};

export class LinkCodeError extends Error {
  constructor(
    public readonly code: LinkCodeErrorCode,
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

export interface CreatedLinkCode {
  id: number;
  studentId: number;
  /** Shown once, never stored, never logged. */
  code: string;
  expiresAt: string;
  ttlMinutes: number;
}

/**
 * Create (or regenerate) the live code for one student. Regenerate = calling
 * this again: the previous unused code is revoked in the same transaction.
 */
export async function createLinkCode(args: {
  workspaceId: number;
  studentId: number;
  actorUserId: number | null;
  ttlMinutes?: unknown;
  pepper: string;
  ip?: string | null;
}): Promise<CreatedLinkCode> {
  const ttlMinutes = clampTtlMinutes(args.ttlMinutes);
  const compact = generateLinkCode();
  const codeHash = hashLinkCode(compact, args.pepper);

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
      if (!student) throw new LinkCodeError("student_not_found");
      if (student.portal_user_id != null) throw new LinkCodeError("student_already_linked");

      const revoked = (await tx.execute(sql`
        UPDATE coaching_student_link_codes
           SET revoked_at = NOW(), revoked_by_user_id = ${args.actorUserId}
         WHERE student_id = ${args.studentId}
           AND workspace_id = ${args.workspaceId}
           AND consumed_at IS NULL
           AND revoked_at IS NULL
        RETURNING id
      `)) as unknown as { rows: { id: number }[] };
      revokedBefore = revoked.rows?.length ?? 0;

      const inserted = (await tx.execute(sql`
        INSERT INTO coaching_student_link_codes
          (workspace_id, student_id, code_hash, created_by_user_id, expires_at)
        VALUES
          (${args.workspaceId}, ${args.studentId}, ${codeHash}, ${args.actorUserId},
           NOW() + (${ttlMinutes}::int * INTERVAL '1 minute'))
        RETURNING id, expires_at
      `)) as unknown as { rows: { id: number; expires_at: Date }[] };
      created = inserted.rows?.[0] ?? null;
      if (!created) throw new LinkCodeError("code_create_conflict");
    });
  } catch (err) {
    if (err instanceof LinkCodeError) throw err;
    const code = pgCode(err);
    if (code === "23505") throw new LinkCodeError("code_create_conflict");
    if (code === "42P01") throw new LinkCodeError("link_codes_unavailable");
    throw err;
  }

  const row = created as unknown as { id: number; expires_at: Date };
  await writeAudit({
    workspaceId: args.workspaceId,
    actorUserId: args.actorUserId,
    action: revokedBefore > 0 ? "portal.link_code.regenerate" : "portal.link_code.create",
    entity: "coaching_student",
    entityId: args.studentId,
    meta: { codeId: row.id, ttlMinutes, revokedBefore },
    ip: args.ip ?? null,
  });

  return {
    id: row.id,
    studentId: args.studentId,
    code: formatLinkCode(compact),
    expiresAt: new Date(row.expires_at).toISOString(),
    ttlMinutes,
  };
}

export interface LinkCodeSummary {
  id: number;
  studentId: number;
  createdAt: string;
  expiresAt: string;
  consumedAt: string | null;
  revokedAt: string | null;
  state: "active" | "used" | "revoked" | "expired";
  createdByUserId: number | null;
}

/** Metadata only: no code, no hash. Safe to render in the console. */
export async function listLinkCodes(args: {
  workspaceId: number;
  studentId: number;
  limit?: number;
}): Promise<{ codes: LinkCodeSummary[]; portalUserId: number | null }> {
  try {
    const studentRows = await rows<{ portal_user_id: number | null }>(sql`
      SELECT portal_user_id FROM coaching_students
       WHERE id = ${args.studentId} AND workspace_id = ${args.workspaceId}
    `);
    const student = studentRows[0];
    if (!student) throw new LinkCodeError("student_not_found");

    const codes = await rows<{
      id: number;
      student_id: number;
      created_at: Date;
      expires_at: Date;
      consumed_at: Date | null;
      revoked_at: Date | null;
      created_by_user_id: number | null;
    }>(sql`
      SELECT id, student_id, created_at, expires_at, consumed_at, revoked_at, created_by_user_id
        FROM coaching_student_link_codes
       WHERE student_id = ${args.studentId} AND workspace_id = ${args.workspaceId}
       ORDER BY created_at DESC
       LIMIT ${Math.min(Math.max(args.limit ?? 10, 1), 50)}
    `);

    const now = new Date();
    return {
      portalUserId: student.portal_user_id,
      codes: codes.map((c) => ({
        id: c.id,
        studentId: c.student_id,
        createdAt: new Date(c.created_at).toISOString(),
        expiresAt: new Date(c.expires_at).toISOString(),
        consumedAt: c.consumed_at ? new Date(c.consumed_at).toISOString() : null,
        revokedAt: c.revoked_at ? new Date(c.revoked_at).toISOString() : null,
        state: describeLinkCodeState(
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
      })),
    };
  } catch (err) {
    if (err instanceof LinkCodeError) throw err;
    if (pgCode(err) === "42P01") throw new LinkCodeError("link_codes_unavailable");
    throw err;
  }
}

/** Revoke one unused code. Already used/revoked codes are reported, not undone. */
export async function revokeLinkCode(args: {
  workspaceId: number;
  studentId: number;
  codeId: number;
  actorUserId: number | null;
  ip?: string | null;
}): Promise<{ id: number; revoked: boolean }> {
  try {
    const updated = await rows<{ id: number }>(sql`
      UPDATE coaching_student_link_codes
         SET revoked_at = NOW(), revoked_by_user_id = ${args.actorUserId}
       WHERE id = ${args.codeId}
         AND student_id = ${args.studentId}
         AND workspace_id = ${args.workspaceId}
         AND consumed_at IS NULL
         AND revoked_at IS NULL
      RETURNING id
    `);
    const hit = updated[0];
    if (!hit) {
      const exists = await rows<{ id: number }>(sql`
        SELECT id FROM coaching_student_link_codes
         WHERE id = ${args.codeId} AND student_id = ${args.studentId} AND workspace_id = ${args.workspaceId}
      `);
      if (!exists[0]) throw new LinkCodeError("code_not_found");
      return { id: args.codeId, revoked: false };
    }
    await writeAudit({
      workspaceId: args.workspaceId,
      actorUserId: args.actorUserId,
      action: "portal.link_code.revoke",
      entity: "coaching_student",
      entityId: args.studentId,
      meta: { codeId: args.codeId },
      ip: args.ip ?? null,
    });
    return { id: args.codeId, revoked: true };
  } catch (err) {
    if (err instanceof LinkCodeError) throw err;
    if (pgCode(err) === "42P01") throw new LinkCodeError("link_codes_unavailable");
    throw err;
  }
}

function normalizeErrorMessage(reason: string): LinkCodeErrorCode {
  switch (reason) {
    case "code_expired":
    case "code_used":
    case "code_revoked":
    case "student_already_linked":
    case "code_invalid":
      return reason;
    default:
      return "code_invalid";
  }
}

export interface RedeemedLink {
  studentId: number;
  workspaceId: number;
  codeId: number;
}

/**
 * Redeem a code for the authenticated user.
 *
 * The binding is one statement. If any guard fails, NO row is written: the code
 * stays unconsumed and the student stays unlinked, so a failed attempt cannot
 * burn a good code or half-bind an account.
 */
export async function redeemLinkCode(args: {
  userId: number;
  rawCode: unknown;
  pepper: string;
  ip?: string | null;
}): Promise<RedeemedLink> {
  const compact = normalizeLinkCode(args.rawCode);
  if (!compact) throw new LinkCodeError("code_invalid");
  const codeHash = hashLinkCode(compact, args.pepper);

  let result: RedeemedLink | null = null;
  try {
    const out = await rows<{ student_id: number; workspace_id: number; code_id: number }>(sql`
      WITH picked AS (
        SELECT c.id AS code_id, c.student_id, c.workspace_id
          FROM coaching_student_link_codes c
         WHERE c.code_hash = ${codeHash}
           AND c.consumed_at IS NULL
           AND c.revoked_at IS NULL
           AND c.expires_at > NOW()
         FOR UPDATE
      ),
      bound AS (
        UPDATE coaching_students s
           SET portal_user_id = ${args.userId}, updated_at = NOW()
          FROM picked p
         WHERE s.id = p.student_id
           AND s.workspace_id = p.workspace_id
           AND s.portal_user_id IS NULL
        RETURNING s.id AS student_id, s.workspace_id, p.code_id
      ),
      claimed AS (
        UPDATE coaching_student_link_codes c
           SET consumed_at = NOW(), consumed_by_user_id = ${args.userId}
          FROM bound b
         WHERE c.id = b.code_id
           AND c.consumed_at IS NULL
        RETURNING c.id
      )
      SELECT b.student_id, b.workspace_id, b.code_id
        FROM bound b
        JOIN claimed c ON c.id = b.code_id
    `);
    const hit = out[0];
    if (hit) result = { studentId: hit.student_id, workspaceId: hit.workspace_id, codeId: hit.code_id };
  } catch (err) {
    const code = pgCode(err);
    if (code === "23505") throw new LinkCodeError("account_already_linked");
    if (code === "42P01") throw new LinkCodeError("link_codes_unavailable");
    throw err;
  }

  if (!result) {
    // Nothing was bound. Explain WHY without ever naming the student.
    const diagRows = await rows<{
      id: number;
      student_id: number;
      workspace_id: number;
      expires_at: Date;
      consumed_at: Date | null;
      revoked_at: Date | null;
      portal_user_id: number | null;
    }>(sql`
      SELECT c.id, c.student_id, c.workspace_id, c.expires_at, c.consumed_at, c.revoked_at, s.portal_user_id
        FROM coaching_student_link_codes c
        JOIN coaching_students s ON s.id = c.student_id
       WHERE c.code_hash = ${codeHash}
       LIMIT 1
    `);
    const diag = diagRows[0];
    const decision = evaluateRedemption(
      diag
        ? {
            id: diag.id,
            workspaceId: diag.workspace_id,
            studentId: diag.student_id,
            expiresAt: new Date(diag.expires_at),
            consumedAt: diag.consumed_at ? new Date(diag.consumed_at) : null,
            revokedAt: diag.revoked_at ? new Date(diag.revoked_at) : null,
          }
        : null,
      new Date(),
      diag ? diag.portal_user_id != null : false,
    );
    const reason = normalizeErrorMessage(decision.ok ? "code_invalid" : decision.reason);
    if (diag) {
      await rows(sql`
        UPDATE coaching_student_link_codes
           SET failed_attempts = failed_attempts + 1
         WHERE id = ${diag.id} AND failed_attempts < 1000
      `).catch(() => []);
      await writeAudit({
        workspaceId: diag.workspace_id,
        actorUserId: args.userId,
        action: "portal.link_code.redeem_failed",
        entity: "coaching_student",
        entityId: diag.student_id,
        meta: { codeId: diag.id, reason },
        ip: args.ip ?? null,
      });
    }
    throw new LinkCodeError(reason);
  }

  await writeAudit({
    workspaceId: result.workspaceId,
    actorUserId: args.userId,
    action: "portal.link_code.redeem",
    entity: "coaching_student",
    entityId: result.studentId,
    meta: { codeId: result.codeId },
    ip: args.ip ?? null,
  });
  return result;
}
