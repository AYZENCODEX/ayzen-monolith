/**
 * Regression tests for the parameterised project list filters.
 *
 * The property under test is "the caller's string is a bound parameter, never SQL text".
 * `GET /projects?type=...` needs no auth, so this is the input an attacker controls. If someone
 * later "simplifies" these back into `sql.raw(...)` template strings, these tests fail.
 *
 * Run: node --test --import tsx src/projects/infrastructure/sql/project-list-filters.test.ts
 */

import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { SQL } from "drizzle-orm";

import { buildProjectListTextConditions } from "./project-list-filters";

const PAYLOAD = "x' OR 1=1 --";

/**
 * Drizzle keeps a SQL object as an ordered list of chunks: literal text lives in StringChunk
 * chunks, and interpolated values are kept as separate chunk values that the dialect turns into
 * `$1` placeholders at build time. So: the payload must appear as a standalone chunk value and
 * must NOT appear inside any literal SQL text chunk.
 */
function inspect(fragment: SQL): { text: string; bound: unknown[] } {
  const chunks = (fragment as unknown as { queryChunks: unknown[] }).queryChunks;
  let text = "";
  const bound: unknown[] = [];
  for (const chunk of chunks) {
    const value = (chunk as { value?: unknown })?.value;
    if (Array.isArray(value)) {
      text += value.join("");
    } else if (value !== undefined) {
      bound.push(value);
    } else if (chunk !== null && typeof chunk === "object" && (chunk as SQL).queryChunks) {
      const nested = inspect(chunk as SQL);
      text += nested.text;
      bound.push(...nested.bound);
    } else {
      bound.push(chunk);
    }
  }
  return { text, bound };
}

test("a quote-breakout payload stays a bound parameter, never SQL text", () => {
  const fragments = buildProjectListTextConditions({
    type: PAYLOAD,
    exchangeSubType: PAYLOAD,
    accountCategory: PAYLOAD,
  });
  assert.equal(fragments.length, 3);

  for (const fragment of fragments) {
    const { text, bound } = inspect(fragment);
    assert.equal(text.includes(PAYLOAD), false, `payload leaked into SQL text: ${text}`);
    assert.equal(text.includes("OR 1=1"), false, `payload leaked into SQL text: ${text}`);
    assert.ok(
      bound.some((v) => v === PAYLOAD),
      `payload must be bound as a parameter, bound=${JSON.stringify(bound)}`,
    );
  }
});

test("a backslash payload is not reinterpreted either", () => {
  const { text, bound } = inspect(buildProjectListTextConditions({ type: "a\\' OR '1'='1" })[0]);
  assert.equal(text.includes("OR '1'='1"), false);
  assert.deepEqual(bound, ["a\\' OR '1'='1"]);
});

test("column names in the generated text are the fixed identifiers, not caller input", () => {
  const { text } = inspect(buildProjectListTextConditions({ type: "crypto" })[0]);
  assert.equal(text.trim(), "project_type =");
});

test("the 'all' sentinel is skipped exactly like before", () => {
  assert.equal(buildProjectListTextConditions({ type: "all" }).length, 0);
  assert.equal(buildProjectListTextConditions({ accountCategory: "all" }).length, 0);
});

test("an empty or missing value adds no condition", () => {
  assert.equal(buildProjectListTextConditions({}).length, 0);
  assert.equal(buildProjectListTextConditions({ type: "", exchangeSubType: "", accountCategory: "" }).length, 0);
  assert.equal(buildProjectListTextConditions({ type: null, exchangeSubType: undefined }).length, 0);
});

test("account_category still matches its shared 'both' bucket", () => {
  const { text, bound } = inspect(buildProjectListTextConditions({ accountCategory: "demo" })[0]);
  assert.ok(text.includes("account_category = "));
  assert.ok(text.includes("OR account_category = 'both'"), "the 'both' bucket must survive the rewrite");
  assert.deepEqual(bound, ["demo"]);
});

test("exchangeSubType alone does not also filter on type", () => {
  const fragments = buildProjectListTextConditions({ exchangeSubType: "spot" });
  assert.equal(fragments.length, 1);
  assert.equal(inspect(fragments[0]).text.trim(), "exchange_sub_type =");
});
