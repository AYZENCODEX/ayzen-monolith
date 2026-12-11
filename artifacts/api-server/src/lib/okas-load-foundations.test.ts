import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { appPoolTuning, intFromEnv } from "../../../../lib/db/src/pool-tuning.ts";

/**
 * The shared pool is the single choke point for every Okas request. These
 * assertions pin the load/crash behaviour that used to be implicit pg defaults
 * (wait forever, unbounded statements) so a future refactor cannot silently
 * drop them.
 */

const poolIndexUrl = new URL("../../../../lib/db/src/index.ts", import.meta.url);

test("appPoolTuning sets bounded, env-overridable limits", () => {
  assert.deepEqual(appPoolTuning({}), {
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    query_timeout: 30_000,
    statement_timeout: 30_000,
  });

  const tuned = appPoolTuning({
    DB_POOL_MAX: "25",
    DB_POOL_CONNECT_TIMEOUT_MS: "3000",
    DB_QUERY_TIMEOUT_MS: "12000",
  } as unknown as NodeJS.ProcessEnv);
  assert.equal(tuned.max, 25);
  assert.equal(tuned.connectionTimeoutMillis, 3_000);
  assert.equal(tuned.query_timeout, 12_000);
});

test("a garbage env value falls back instead of crashing boot, and 0 is clamped up", () => {
  assert.equal(intFromEnv("DB_POOL_MAX", 10, 1, 100, { DB_POOL_MAX: "not-a-number" } as unknown as NodeJS.ProcessEnv), 10);
  // 0 must never reach pg: it means "wait forever".
  assert.equal(appPoolTuning({ DB_QUERY_TIMEOUT_MS: "0" } as unknown as NodeJS.ProcessEnv).query_timeout, 1_000);
  assert.equal(appPoolTuning({ DB_POOL_MAX: "5000" } as unknown as NodeJS.ProcessEnv).max, 100);
});

test("pool construction wires the tuning and keeps an error listener", async () => {
  const src = await readFile(poolIndexUrl, "utf8");
  assert.match(src, /new Pool\(\{ \.\.\.buildPoolConfig\(\), \.\.\.appPoolTuning\(\) \}\)/, "pool must be built with the bounds");
  // Without a listener, one dead idle socket is an uncaught 'error' event and
  // the process exits; this is the crash the listener prevents.
  assert.match(src, /pool\.on\("error"/, "pool needs an 'error' listener");
});

test("the console hot path has a supporting index in BOTH the migration file and boot migrations", async () => {
  const [bootSrc, migrationSql] = await Promise.all([
    readFile(new URL("../lib/schema-migrations.ts", import.meta.url), "utf8"),
    readFile(new URL("../../../../migrations/152_okas_load_foundations.sql", import.meta.url), "utf8"),
  ]);
  const stmt = "coaching_class_sessions(workspace_id, session_date)";
  assert.ok(bootSrc.includes(stmt), "boot migrations must create the index");
  assert.ok(migrationSql.includes(stmt), "the numbered migration must create the index");
  assert.match(migrationSql, /CREATE INDEX IF NOT EXISTS coaching_class_sessions_workspace_date_idx/);
});
