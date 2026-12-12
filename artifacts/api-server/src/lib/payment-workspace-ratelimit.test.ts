/**
 * Rate-limit wiring tests for money / tenant mutation routes.
 *
 * These exist because the payment and workspace surfaces were the one place
 * the app's own limiter convention had not reached: `auth`, every `oidc-*`
 * route and every `vault-*` route already carried a limiter, while
 * subscriptions, coaching payments and workspace creation did not. Those
 * routes move money and create tenant boundaries, so an unlimited caller
 * could grind invoice state or spam workspace rows.
 *
 * Deliberately NOT limited, asserted here so the choice stays visible:
 *  - `POST /subscription/check` is a status poll, not a mutation.
 *  - `routes/coaching-billing.ts` handlers are called by an external billing
 *    flow with no session middleware on the route, so a per-IP cap there
 *    could throttle a legitimate provider burst. Left alone on purpose.
 *
 * Run: node --test --import tsx src/lib/payment-workspace-ratelimit.test.ts
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const routesDir = join(here, "..", "routes");

function source(file: string): string {
  return readFileSync(join(routesDir, file), "utf8");
}

/** The single source line that declares a route, so we assert on that line only. */
function routeLine(file: string, needle: string): string {
  const line = source(file)
    .split("\n")
    .find((l) => l.includes(needle));
  assert.ok(line, `${file}: route ${needle} not found`);
  return line!;
}

const LIMITED: Array<[file: string, needle: string]> = [
  ["subscriptions.ts", 'router.post("/subscription/upgrade"'],
  ["subscriptions.ts", 'router.post("/subscription/manual-upgrade"'],
  ["subscriptions.ts", 'router.post("/admin/subscriptions/:userId/approve"'],
  ["subscriptions.ts", 'router.post("/admin/subscriptions/:userId/reject"'],
  ["coaching-payments.ts", 'router.post("/coaching/payments/generate"'],
  ["coaching-payments.ts", 'router.post("/coaching/invoices"'],
  ["coaching-payments.ts", 'router.put("/coaching/payments/settings"'],
  ["coaching-payments.ts", 'router.post("/coaching/invoices/:id/claim"'],
  ["coaching-payments.ts", 'router.post("/coaching/invoices/:id/mark-paid"'],
  ["coaching-payments.ts", 'router.post("/coaching/invoices/:id/void"'],
  ["coaching-payments.ts", 'router.post("/coaching/payments/:id/confirm"'],
  ["coaching-payments.ts", 'router.post("/coaching/payments/:id/reject"'],
  ["workspaces.ts", 'router.post("/workspaces"'],
];

test("every money / tenant mutation route carries sensitiveWriteLimiter", () => {
  for (const [file, needle] of LIMITED) {
    const line = routeLine(file, needle);
    assert.ok(
      line.includes("sensitiveWriteLimiter"),
      `${file}: ${needle} is missing sensitiveWriteLimiter -> ${line.trim()}`,
    );
  }
});

test("the limiter sits on the route, not inside the handler parameter list", () => {
  for (const [file, needle] of LIMITED) {
    const line = routeLine(file, needle);
    // Guards the exact mistake this suite was written after: a limiter spliced
    // into `(req, res)` produces a handler that receives the middleware as its
    // response object.
    assert.ok(
      !/\(\s*req\s*,\s*sensitiveWriteLimiter/.test(line),
      `${file}: ${needle} has sensitiveWriteLimiter inside the handler params -> ${line.trim()}`,
    );
    const arrowIdx = line.indexOf("=>");
    assert.ok(arrowIdx !== -1, `${file}: ${needle} has no handler arrow`);
    assert.ok(
      line.indexOf("sensitiveWriteLimiter") < arrowIdx,
      `${file}: ${needle} limiter must be passed before the handler arrow`,
    );
  }
});

test("each limited file imports sensitiveWriteLimiter exactly once", () => {
  for (const file of new Set(LIMITED.map(([f]) => f))) {
    const hits = source(file)
      .split("\n")
      .filter((l) => l.includes("import") && l.includes("sensitiveWriteLimiter"));
    assert.equal(hits.length, 1, `${file}: expected exactly one limiter import, got ${hits.length}`);
  }
});

test("subscription status poll is not throttled as a mutation", () => {
  const line = routeLine("subscriptions.ts", 'router.post("/subscription/check"');
  assert.ok(
    !line.includes("sensitiveWriteLimiter"),
    `POST /subscription/check is a poll and must stay unthrottled by the write limiter -> ${line.trim()}`,
  );
});

test("external billing hooks in coaching-billing.ts are left unthrottled on purpose", () => {
  const src = source("coaching-billing.ts");
  assert.ok(!src.includes("sensitiveWriteLimiter"), "coaching-billing.ts must not gain a per-IP write cap");
});

test("auth middleware still precedes the limiter on every limited route", () => {
  for (const [file, needle] of LIMITED) {
    const line = routeLine(file, needle);
    const authIdx = Math.min(
      ...[line.indexOf("requireAuth"), line.indexOf("requireAdmin"), line.indexOf("requireSessionAuth")].filter(
        (i) => i !== -1,
      ),
    );
    assert.ok(authIdx !== -1, `${file}: ${needle} lost its auth middleware`);
    assert.ok(authIdx < line.indexOf("sensitiveWriteLimiter"), `${file}: ${needle} must authenticate before limiting`);
  }
});
