import assert from "node:assert/strict";
import test from "node:test";
import { resetPosthogScheduleForTests, schedulePosthogInit } from "./posthog-defer";

test("defers the analytics import behind requestIdleCallback", () => {
  resetPosthogScheduleForTests();
  let idle: (() => void) | null = null;
  let loaded = 0;
  const ok = schedulePosthogInit(
    async () => ({ initPosthog: () => { loaded += 1; } }),
    { requestIdleCallback: (cb) => { idle = cb; return 1; } },
  );
  assert.equal(ok, true);
  assert.equal(loaded, 0, "must not load analytics before idle");
  idle!();
  return new Promise((r) => setTimeout(r, 0)).then(() => assert.equal(loaded, 1));
});

test("falls back to a timer when requestIdleCallback is missing", () => {
  resetPosthogScheduleForTests();
  let scheduled: (() => void) | null = null;
  let ms = -1;
  const ok = schedulePosthogInit(
    async () => ({ initPosthog: () => {} }),
    { setTimeout: (cb, delay) => { scheduled = cb; ms = delay; return 1; } },
  );
  assert.equal(ok, true);
  assert.ok(ms > 0 && ms <= 2000);
  scheduled!();
});

test("schedules once and never rejects", async () => {
  resetPosthogScheduleForTests();
  let calls = 0;
  const env = { requestIdleCallback: (cb: () => void) => { calls += 1; cb(); return 1; } };
  assert.equal(schedulePosthogInit(async () => ({ initPosthog: () => {} }), env), true);
  assert.equal(schedulePosthogInit(async () => ({ initPosthog: () => {} }), env), false);
  assert.equal(calls, 1);
  await schedulePosthogInit(async () => { throw new Error("blocked"); }, env);
});
