/**
 * Regressions for the two Okas data-layer findings:
 *
 *  1. migration 147 writes coaching_plan_tiers.basis = 'contact' for Okas Corpo while migration 145's CHECK only
 *     allows ('flat','ratio','per_student') — so 147 died on the constraint and blocked deploys.
 *  2. the api-server re-runs the whole MIGRATIONS array on every boot, and 147's catalog upsert used
 *     `ON CONFLICT DO UPDATE`, so every restart reset price_bdt / student_limit over whatever an admin had edited.
 *
 * Run with: npm run test:okas-regressions (needs DATABASE_URL_TARGET=replit-test and a real DATABASE_URL).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { MIGRATIONS } from "./schema-migrations";
import { assertNoteRefsOwnedByWorkspace } from "./coaching-note-refs";

if (process.env.DATABASE_URL_TARGET !== "replit-test") {
  test("db regressions (skipped: DATABASE_URL_TARGET is not replit-test)", { skip: true }, () => {});
} else {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

  async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
    const r = await pool.query(text, params);
    return r.rows as T[];
  }

  let seq = 1;
  /** Inserts a row filling every required column we were not given, so the test does not hardcode each table shape.
   * Numeric filler increments per column so unique columns (e.g. coaching_workspaces.owner) do not collide. */

  async function insertRow(table: string, values: Record<string, string | number | null>): Promise<number> {
    const cols = await q<{ column_name: string; data_type: string }>(
      `SELECT column_name, data_type FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = $1
          AND is_nullable = 'NO' AND column_default IS NULL
          AND is_identity = 'NO'`,
      [table],
    );
    const row: Record<string, string | number | null> = {};
    const raw = new Set<string>();
    for (const [k, v] of Object.entries(values)) {
      if (typeof v === "string" && v.startsWith("RAW:")) { raw.add(k); row[k] = v.slice(4); }
      else row[k] = v;
    }
    for (const c of cols) {
      if (row[c.column_name] !== undefined) continue;
      if (c.data_type === "ARRAY") { raw.add(c.column_name); row[c.column_name] = "'{}'"; continue; }
      row[c.column_name] = /int|numeric|real|double/.test(c.data_type) ? seq++ : "seed";
    }
    const keys = Object.keys(row);
    const params: (string | number | null)[] = [];
    let n = 0;
    const placeholders = keys.map((k) => (raw.has(k) ? row[k] : `$${++n}`)).join(", ");
    const rows = await q<{ id: number }>(
      `INSERT INTO ${table} (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${placeholders}) RETURNING id`,
      keys.filter((k) => !raw.has(k)).map((k) => row[k]),
    );
    return Number(rows[0].id);
  }

  test.after(async () => { await pool.end(); });

  test("147 applies: Okas Corpo exists with the 'contact' basis migration 145 rejected", async () => {
    const rows = await q<{ key: string; basis: string; price_bdt: number | null }>(
      `SELECT key, basis, price_bdt FROM coaching_plan_tiers WHERE key = 'corpo'`,
    );
    assert.equal(rows.length, 1, "corpo tier should exist after 147");
    assert.equal(rows[0].basis, "contact");
    assert.equal(rows[0].price_bdt, null);
    // The widened CHECK must still refuse a genuinely unknown basis.
    await assert.rejects(() =>
      q(`UPDATE coaching_plan_tiers SET basis = 'nonsense' WHERE key = 'corpo'`));
  });

  test("a second boot does not overwrite an admin-edited price or capacity", async () => {
    await q(`UPDATE coaching_plan_tiers SET price_bdt = 4321, student_limit = 77 WHERE key = 'go_premium'`);
    // This is exactly what index.ts does on every start: replay the array.
    for (const statement of MIGRATIONS) {
      if (!/coaching_plan_tiers/.test(String(statement))) continue;
      try {
        await pool.query(statement);
      } catch {
        // legacy upgrade-only ALTERs are allowed to be no-ops here, same as at boot
      }
    }
    const rows = await q<{ price_bdt: number | null; student_limit: number | null }>(
      `SELECT price_bdt, student_limit FROM coaching_plan_tiers WHERE key = 'go_premium'`,
    );
    assert.equal(Number(rows[0].price_bdt), 4321, "admin price must survive a boot-time seed replay");
    assert.equal(Number(rows[0].student_limit), 77, "admin capacity must survive a boot-time seed replay");
    const marker = await q(`SELECT key FROM platform_data_migrations WHERE key = '147_okas_plan_catalog_unify'`);
    assert.equal(marker.length, 1, "the one-time catalog correction should be recorded as applied");
  });

  test("note create refuses a batch/student that belongs to another workspace", async () => {
    const mine = await insertRow("coaching_workspaces", {});
    const theirs = await insertRow("coaching_workspaces", {});
    const batch = (workspace_id: number) => insertRow("coaching_batches", {
      workspace_id, start_time: "09:00", end_time: "10:00", class_days: "RAW:'{sat}'",
      capacity: 10, monthly_fee: 0, status: "active", curriculum_type: "specific", institution_type: "specific",
    });
    const student = (workspace_id: number) => insertRow("coaching_students", { workspace_id });
    const theirBatch = await batch(theirs);
    const theirStudent = await student(theirs);
    const myBatch = await batch(mine);
    const myStudent = await student(mine);

    assert.equal(await assertNoteRefsOwnedByWorkspace(mine, theirBatch, null), "batch");
    assert.equal(await assertNoteRefsOwnedByWorkspace(mine, null, theirStudent), "student");
    assert.equal(await assertNoteRefsOwnedByWorkspace(mine, myBatch, myStudent), null);
    assert.equal(await assertNoteRefsOwnedByWorkspace(mine, null, null), null);
  });
}
