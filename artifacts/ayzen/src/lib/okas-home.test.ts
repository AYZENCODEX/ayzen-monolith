import test from "node:test";
import assert from "node:assert/strict";
import { OKAS_HOME_PATH, okasHomePath, okasSsoReturnPath } from "./okas-home.ts";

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

test("SSO return path stays on this site", () => {
  assert.equal(okasSsoReturnPath("/teacher/batches?tab=1"), "/teacher/batches?tab=1");
  for (const bad of [null, "", "teacher", "//evil.example", "/\\evil.example", "https://evil.example"]) {
    assert.equal(okasSsoReturnPath(bad), OKAS_HOME_PATH);
  }
});
