import type { Request, Response } from "express";

/**
 * Readiness vs liveness.
 *
 * `/healthz` is liveness: "this process is running". It must stay dependency
 * free, otherwise a database blip makes the platform kill and restart every
 * instance (which never fixes the database).
 *
 * `/readyz` is readiness: "this process can actually serve a request right
 * now". It runs one trivial query with a hard deadline, so a database outage
 * shows up as 503 + a named reason instead of every Okas page 500ing while the
 * probes stay green.
 */

export type ReadinessProbe = () => Promise<unknown>;

export interface ReadinessOptions {
  /** Hard ceiling on the probe. Must stay below any platform probe timeout. */
  timeoutMs?: number;
  /** Injected clock, for tests. */
  now?: () => number;
}

export interface ReadinessDeps {
  probe: ReadinessProbe;
  timeoutMs?: number;
  now?: () => number;
}

/** `new Promise` wrapper so a probe that never settles still produces an answer. */
export function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    // Deliberately NOT unref'd: the deadline must fire even if nothing else is
    // scheduled, otherwise a wedged probe can never produce a 503.
    const timer = setTimeout(() => reject(new Error(`readiness probe timed out after ${ms}ms`)), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/** The real probe: one round trip, no ORM, no retries, no business logic. */
export const dbReadinessProbe: ReadinessProbe = async () => {
  const { pool } = await import("@workspace/db");
  await pool.query("SELECT 1");
  return "ok";
};

/**
 * Build the handler with its dependency injected so the failure path is
 * testable without a database: a readiness check that has never been seen to
 * fail is not a readiness check.
 */
export function createReadinessHandler(deps: ReadinessDeps) {
  const timeoutMs = deps.timeoutMs ?? 2_000;
  const now = deps.now ?? (() => Date.now());

  return async function readinessHandler(_req: Request, res: Response): Promise<void> {
    const startedAt = now();
    try {
      const detail = await withDeadline(Promise.resolve(deps.probe()), timeoutMs);
      res.status(200).json({
        status: "ready",
        checks: { database: { ok: true, detail, latencyMs: now() - startedAt } },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(503).json({
        status: "unavailable",
        checks: { database: { ok: false, error: message, latencyMs: now() - startedAt } },
      });
    }
  };
}

export const readinessHandler = createReadinessHandler({ probe: dbReadinessProbe, timeoutMs: 2_000 });
