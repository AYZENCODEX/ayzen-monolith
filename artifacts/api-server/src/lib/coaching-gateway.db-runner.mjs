import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { buildPoolConfig } from "@workspace/db";
import { MIGRATIONS } from "./schema-migrations.ts";

/**
 * Runs the coaching gateway database regression in an isolated, throwaway schema so it never touches app data.
 * Only `coaching_*` table and index DDL is replayed from the migration catalogue; DML and backfills are skipped.
 */
if (process.env.DATABASE_URL_TARGET !== "replit-test") {
  throw new Error('Coaching gateway database tests require DATABASE_URL_TARGET="replit-test".');
}

const requiredTables = new Set([
  "coaching_plans",
  "coaching_workspaces",
  "coaching_members",
  "coaching_batches",
  "coaching_students",
  "coaching_guardians",
  "coaching_enrollments",
  "coaching_payment_settings",
  "coaching_invoices",
  "coaching_payments",
]);

const safeSchemaName = `coaching_gateway_test_${Date.now()}_${randomBytes(4).toString("hex")}`;
const { Client } = pg;
const client = new Client(buildPoolConfig());
let schemaCreated = false;
let testExitCode = 1;

function statementKind(statement) {
  const create = statement.match(/^CREATE TABLE IF NOT EXISTS (coaching_[a-z0-9_]+) \(/i);
  if (create && requiredTables.has(create[1])) return ["create", create[1]];

  const index = statement.match(/^CREATE (?:UNIQUE )?INDEX IF NOT EXISTS [a-z0-9_]+ ON (coaching_[a-z0-9_]+)\(/i);
  if (index && requiredTables.has(index[1])) return ["index", index[1]];
  return null;
}

try {
  await client.connect();
  await client.query(`CREATE SCHEMA "${safeSchemaName}"`);
  schemaCreated = true;
  await client.query(`SET search_path TO "${safeSchemaName}"`);

  const safeStatements = MIGRATIONS
    .map((statement) => ({ statement, kind: statementKind(statement) }))
    .filter((item) => item.kind);

  const createdTables = new Set(
    safeStatements.filter((item) => item.kind[0] === "create").map((item) => item.kind[1]),
  );
  const missingCreates = [...requiredTables].filter((table) => !createdTables.has(table));
  if (missingCreates.length > 0) {
    throw new Error(`Coaching test schema is missing source DDL for: ${missingCreates.join(", ")}`);
  }

  for (const phase of ["create", "index"]) {
    for (const item of safeStatements) {
      if (item.kind[0] === phase) await client.query(item.statement);
    }
  }

  // coaching_workspaces.plan_key references coaching_plans; the seed insert in the migration is DML, so plant the
  // one plan the fixtures use.
  await client.query(
    "INSERT INTO coaching_plans (key, student_limit, price_bdt, extra_student_price_bdt) VALUES ('starter', 50, 800, 20) ON CONFLICT (key) DO NOTHING",
  );

  const scopedUrl = new URL(buildPoolConfig().connectionString);
  scopedUrl.searchParams.set("options", `-c search_path=${safeSchemaName}`);
  const test = spawnSync(
    process.execPath,
    ["--test", "--import", "tsx", "src/lib/coaching-gateway.db.test.ts"],
    {
      cwd: new URL("../../", import.meta.url),
      env: {
        ...process.env,
        DATABASE_URL_TARGET: "replit-test",
        DATABASE_URL: scopedUrl.toString(),
      },
      stdio: "inherit",
    },
  );
  if (test.error) throw test.error;
  testExitCode = test.status ?? 1;
} catch (error) {
  console.error(`Coaching gateway test database setup failed: ${error instanceof Error ? error.message : String(error)}`);
  testExitCode = 1;
} finally {
  if (schemaCreated) {
    try {
      await client.query(`DROP SCHEMA "${safeSchemaName}" CASCADE`);
    } catch (error) {
      console.error(`Could not remove isolated coaching gateway schema "${safeSchemaName}".`);
      console.error(error instanceof Error ? error.message : String(error));
      testExitCode = 1;
    }
  }
  await client.end().catch(() => {});
}

process.exitCode = testExitCode;
