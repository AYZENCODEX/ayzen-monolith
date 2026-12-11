/**
 * Runs okas-regressions.db.test.ts against an isolated throwaway schema on a real Postgres, after replaying the
 * production MIGRATIONS array into it exactly the way index.ts does at boot (same per-statement try/catch, so a
 * legacy ALTER that only applies to an upgraded prod database does not abort the stand-up).
 *
 * Guarded like the other *.db.test.ts files: it refuses to touch anything unless DATABASE_URL_TARGET=replit-test.
 */
import pg from "pg";
import { spawnSync } from "node:child_process";
import { MIGRATIONS } from "./schema-migrations.ts";

if (process.env.DATABASE_URL_TARGET !== "replit-test") {
  console.log("skip: set DATABASE_URL_TARGET=replit-test to run db tests");
  process.exit(0);
}
const base = process.env.DATABASE_URL;
if (!base) {
  console.error("DATABASE_URL is required");
  process.exit(2);
}

const schema = `okas_reg_${Math.random().toString(36).slice(2, 10)}`;
const client = new pg.Client({ connectionString: base });
await client.connect();
await client.query(`CREATE SCHEMA "${schema}"`);
await client.query(`SET search_path TO "${schema}"`);

// `users` belongs to the db package, not to this array; stand a minimal one up so FK-bearing tables can be created.
await client.query(`CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, email TEXT)`);

const failures = [];
for (const q of MIGRATIONS) {
  try {
    await client.query(q);
  } catch (e) {
    failures.push({ head: String(q).replace(/\s+/g, " ").slice(0, 90), message: e.message });
  }
}
await client.end();

const catalogFailures = failures.filter((f) => /coaching_plan_tiers|platform_data_migrations/.test(f.head));
console.log(`# schema ${schema}: ${MIGRATIONS.length - failures.length}/${MIGRATIONS.length} statements applied`);
for (const f of failures) console.log(`#   skipped (${f.message}): ${f.head}`);

if (catalogFailures.length) {
  console.error(`FAIL: plan catalog statements errored:\n${catalogFailures.map((f) => `  ${f.message} :: ${f.head}`).join("\n")}`);
  process.exit(1);
}

const url = new URL(base);
url.searchParams.set("options", `-csearch_path=${schema}`);
const res = spawnSync(process.execPath, ["--test", "--import", "tsx", "src/lib/okas-regressions.db.test.ts"], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: url.toString(), OKAS_REG_SCHEMA: schema },
});
process.exit(res.status ?? 1);
