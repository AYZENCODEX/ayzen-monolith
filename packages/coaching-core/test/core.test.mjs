import test from "node:test";
import assert from "node:assert/strict";
import { priceForStudents, canEnroll, nearLimit, PLANS } from "../src/plans.mjs";
import { can } from "../src/roles.mjs";
import { navForRole, NAV } from "../src/nav.mjs";

test("pricing tiers match decided prices", () => {
  assert.equal(priceForStudents(0).totalBdt, 800);
  assert.equal(priceForStudents(50).totalBdt, 800);
  assert.equal(priceForStudents(51).totalBdt, 1500);
  assert.equal(priceForStudents(100).totalBdt, 1500);
  assert.equal(priceForStudents(200).totalBdt, 3000);
  assert.equal(priceForStudents(300).totalBdt, 4500);
});

test("above 300: 20 tk per extra student", () => {
  const p = priceForStudents(310);
  assert.equal(p.extraStudents, 10);
  assert.equal(p.extraBdt, 200);
  assert.equal(p.totalBdt, 4700);
});

test("pricing rejects bad input", () => {
  assert.throws(() => priceForStudents(-1), RangeError);
  assert.throws(() => priceForStudents(1.5), RangeError);
});

test("enroll limits", () => {
  assert.equal(canEnroll("starter", 49).allowed, true);
  assert.equal(canEnroll("starter", 50).allowed, false);
  assert.deepEqual(canEnroll("pro", 300), { allowed: true, billedAsExtra: true });
  assert.throws(() => canEnroll("nope", 1), RangeError);
});

test("90% warning", () => {
  assert.equal(nearLimit("starter", 44), false);
  assert.equal(nearLimit("starter", 45), true);
  assert.equal(PLANS.length, 4);
});

test("roles and nav", () => {
  assert.equal(can("owner", "payments.verify"), true);
  assert.equal(can("assistant", "payments.verify"), false);
  const ownerKeys = navForRole("owner").map((i) => i.key);
  assert.deepEqual(ownerKeys, NAV.map((i) => i.key));
  const asst = navForRole("assistant");
  assert.ok(asst.find((i) => i.key === "presence"));
  assert.equal(asst.find((i) => i.key === "subscription"), undefined);
  assert.equal(asst.find((i) => i.key === "settings"), undefined);
  assert.equal(navForRole("stranger").length, 0);
});
