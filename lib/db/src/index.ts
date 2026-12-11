import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { selectDatabaseUrl } from "@ayzen/config";
import * as schema from "./schema";
import { appPoolTuning } from "./pool-tuning";

const { Pool } = pg;

const databaseUrl = selectDatabaseUrl();
if (!databaseUrl) {
  throw new Error(
    'APP_DATABASE_URL must be set for app runtime. For Replit test runs, set DATABASE_URL_TARGET="replit-test".',
  );
}

// Exported (not just used internally for `pool` below) so callers that need
// their own dedicated, non-pooled connection — e.g. the DR Evidence
// Collector's isolated-schema restore (lib/dr-test-db.ts), which needs a
// single session-sticky connection for `SET search_path`, not a pool — can
// open one with the exact same DATABASE_URL/SSL/pooler-port handling
// instead of re-deriving it.
export function buildPoolConfig(): pg.PoolConfig {
  let connectionString = selectDatabaseUrl()!;
  let needsSsl = false;

  try {
    const url = new URL(connectionString);
    const isSupabase = /supabase\.co$|pooler\.supabase\.com$/.test(url.hostname);

    if (isSupabase) {
      needsSsl = true;
      // Supabase's transaction pooler (port 6543) does not support prepared
      // statements, which Drizzle relies on. Force the session pooler (5432).
      if (url.port === "6543") {
        url.port = "5432";
        connectionString = url.toString();
      }
    }
  } catch {
    // If DATABASE_URL isn't a valid URL, fall back to using it as-is.
  }

  const config: pg.PoolConfig = { connectionString };
  if (needsSsl) {
    config.ssl = { rejectUnauthorized: false };
  }
  return config;
}

export { appPoolTuning, intFromEnv, type PoolTuning } from "./pool-tuning";

export const pool = new Pool({ ...buildPoolConfig(), ...appPoolTuning() });

/**
 * pg emits `error` on the pool when an IDLE client's socket dies (network
 * blip, DB restart, pgbouncer timeout). An EventEmitter with no `error`
 * listener rethrows, which kills the whole Node process — the classic
 * "everything works, then the API vanishes during a database failover" crash.
 * Keeping a listener turns that into a logged, recoverable event: the broken
 * client is evicted and the next request opens a fresh one.
 */
let idleClientErrors = 0;
export function getIdleClientErrorCount(): number {
  return idleClientErrors;
}
pool.on("error", (err: Error) => {
  idleClientErrors += 1;
  console.error("[db] idle client error (connection evicted, pool stays up):", err?.message ?? err);
});

export const db = drizzle(pool, { schema });

export * from "./schema";
