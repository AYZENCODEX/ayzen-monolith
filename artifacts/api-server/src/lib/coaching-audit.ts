import type { Request } from "express";
import { db, coachingAuditLogTable } from "@workspace/db";

export interface AuditEntry {
  workspaceId: number;
  actorUserId?: number | null;
  action: string;
  entity: string;
  entityId?: number | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
}

/** Forwarded-for aware client ip, clipped so a hostile header cannot bloat the row. */
export function clientIp(req: Request): string | null {
  const fwd = req.headers["x-forwarded-for"];
  const first = Array.isArray(fwd) ? fwd[0] : typeof fwd === "string" ? fwd.split(",")[0] : req.ip;
  const ip = (first ?? "").trim();
  return ip ? ip.slice(0, 64) : null;
}

/**
 * Phase 9 (roadmap §5.4) — append-only trail of who changed student data.
 * Best effort by design: an audit write must never fail the business mutation it describes,
 * so a broken audit table degrades to a log line instead of a 500 for the teacher.
 */
export async function writeAudit(entry: AuditEntry): Promise<void> {
  try {
    await db.insert(coachingAuditLogTable).values({
      workspaceId: entry.workspaceId,
      actorUserId: entry.actorUserId ?? null,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      meta: entry.meta ?? {},
      ip: entry.ip ?? null,
    });
  } catch (err) {
    console.error("[coaching-audit] write failed", entry.action, err instanceof Error ? err.message : err);
  }
}
