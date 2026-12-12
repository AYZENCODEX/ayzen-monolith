import test from "node:test";
import assert from "node:assert/strict";
import { okasHomePath } from "./okas-home.ts";

test("platform admin and dev land on /admin", () => {
  for (const role of ["admin", "dev"]) {
    assert.equal(okasHomePath({ role, isMember: true, isStudent: true }), "/admin");
  }
});

test("coaching members land on /teacher", () => {
  assert.equal(okasHomePath({ role: "user", isMember: true, isStudent: false }), "/teacher");
});

test("a linked student without a workspace lands on /student", () => {
  assert.equal(okasHomePath({ role: "user", isMember: false, isStudent: true }), "/student");
});

test("a brand new account lands on /teacher for setup", () => {
  assert.equal(okasHomePath({ role: "user", isMember: false, isStudent: false }), "/teacher");
});
