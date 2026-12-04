import test from "node:test";
import assert from "node:assert/strict";
import {
  LAPSE_GRACE_DAYS, MESSAGE_CAP_FLOOR, isLapsed, monthlyMessageCap,
} from "../../packages/coaching-core/src/plans.mjs";

test("monthly message allowance follows the plan per-student rate with a floor", () => {
  assert.equal(monthlyMessageCap(0), MESSAGE_CAP_FLOOR);
  assert.equal(monthlyMessageCap(5), MESSAGE_CAP_FLOOR);
  assert.equal(monthlyMessageCap(20), 160);
  assert.equal(monthlyMessageCap(120), 960);
});

test("subscription lapse waits out the grace window and never fires without a period", () => {
  assert.equal(isLapsed(null), false);
  assert.equal(isLapsed(undefined), false);
  const periodEnd = "2026-11-01";
  const inside = new Date("2026-11-05T10:00:00Z");
  const outside = new Date(`2026-11-${String(1 + LAPSE_GRACE_DAYS + 1).padStart(2, "0")}T10:00:00Z`);
  assert.equal(isLapsed(periodEnd, inside), false);
  assert.equal(isLapsed(periodEnd, outside), true);
});
