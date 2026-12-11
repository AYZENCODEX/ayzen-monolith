/**
 * Pool sizing + request bounds for the shared application pool.
 *
 * Kept dependency-free (no pg, no env reads at import time) so the tuning is
 * unit-testable without a database or a DATABASE_URL.
 *
 * Why this exists (load/crash foundations):
 *  - pg waits FOREVER for a free client when `connectionTimeoutMillis` is 0,
 *    so a slow burst turns into requests that never resolve and a UI that
 *    spins until the browser gives up.
 *  - pg's `statement_timeout`/`query_timeout` default to 0 (unbounded), so one
 *    pathological query holds a client for the life of the process.
 *  - `max` was left implicit; making it explicit caps how many Postgres
 *    backends one instance can ever open.
 *
 * Deliberately NOT part of `buildPoolConfig()`: that builder is also used by
 * long-lived maintenance callers (DR restore, backfills) that must be allowed
 * to run slow statements.
 */

export interface PoolTuning {
  max: number;
  connectionTimeoutMillis: number;
  idleTimeoutMillis: number;
  query_timeout: number;
  statement_timeout: number;
}

/**
 * Read a positive integer from the environment, clamped to a sane range. A
 * missing or unparseable value falls back instead of throwing, so a typo in a
 * deploy env var cannot stop the API from booting.
 */
export function intFromEnv(name: string, fallback: number, min: number, max: number, env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.trunc(n), min), max);
}

export function appPoolTuning(env: NodeJS.ProcessEnv = process.env): PoolTuning {
  return {
    max: intFromEnv("DB_POOL_MAX", 10, 1, 100, env),
    connectionTimeoutMillis: intFromEnv("DB_POOL_CONNECT_TIMEOUT_MS", 5_000, 250, 120_000, env),
    idleTimeoutMillis: intFromEnv("DB_POOL_IDLE_TIMEOUT_MS", 30_000, 1_000, 600_000, env),
    query_timeout: intFromEnv("DB_QUERY_TIMEOUT_MS", 30_000, 1_000, 600_000, env),
    statement_timeout: intFromEnv("DB_STATEMENT_TIMEOUT_MS", 30_000, 1_000, 600_000, env),
  };
}
