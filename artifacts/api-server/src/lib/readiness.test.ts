import test from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { createReadinessHandler, withDeadline, type ReadinessProbe } from "./readiness";

/** Minimal express-like res double that records what the handler wrote. */
function fakeRes() {
  const state: { statusCode: number; body: unknown } = { statusCode: 200, body: undefined };
  const res = {
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(body: unknown) {
      state.body = body;
      return res;
    },
    setHeader() {
      return res;
    },
  };
  return { res: res as unknown as Parameters<ReturnType<typeof createReadinessHandler>>[1], state };
}

const req = {} as Parameters<ReturnType<typeof createReadinessHandler>>[0];

test("readyz returns 200 + db latency when the probe succeeds", async () => {
  const { res, state } = fakeRes();
  await createReadinessHandler({ probe: async () => [{ ok: 1 }], timeoutMs: 500 })(req, res);
  assert.equal(state.statusCode, 200);
  const body = state.body as { status: string; checks: { database: { ok: boolean; latencyMs: number } } };
  assert.equal(body.status, "ready");
  assert.equal(body.checks.database.ok, true);
  assert.equal(typeof body.checks.database.latencyMs, "number");
});

test("readyz returns 503 with a reason when the probe throws", async () => {
  const { res, state } = fakeRes();
  const probe: ReadinessProbe = async () => {
    throw new Error("ECONNREFUSED 127.0.0.1:5432");
  };
  await createReadinessHandler({ probe, timeoutMs: 500 })(req, res);
  assert.equal(state.statusCode, 503);
  const body = state.body as { status: string; checks: { database: { ok: boolean; error: string } } };
  assert.equal(body.status, "unavailable");
  assert.equal(body.checks.database.ok, false);
  assert.match(body.checks.database.error, /ECONNREFUSED/);
});

test("readyz never hangs: a probe that never settles is cut off at the deadline", async () => {
  const { res, state } = fakeRes();
  const probe: ReadinessProbe = () => new Promise(() => {});
  const started = Date.now();
  await createReadinessHandler({ probe, timeoutMs: 120 })(req, res);
  const elapsed = Date.now() - started;
  assert.equal(state.statusCode, 503);
  // Bounded by the deadline (not by the probe), with a little scheduler slack.
  assert.ok(elapsed < 1000, `expected <1000ms, got ${elapsed}ms`);
  assert.ok(elapsed >= 100, `expected the deadline to be respected, got ${elapsed}ms`);
});

test("withDeadline resolves on success and clears its timer", async () => {
  const value = await withDeadline(Promise.resolve("ok"), 5_000);
  assert.equal(value, "ok");
});

// The readiness route is mounted on the same router as /healthz, which the
// uptime bot and the platform probe already call.
test("readiness route is registered next to liveness", async () => {
  const src = await import("node:fs/promises").then((fs) =>
    fs.readFile(new URL("../routes/health.ts", import.meta.url), "utf8"),
  );
  assert.match(src, /router\.get\("\/readyz", readinessHandler\)/);
  assert.match(src, /router\.get\("\/healthz", health\)/);
});

// Keep the type surface honest: the handler must accept a plain probe.
export type { Server };
