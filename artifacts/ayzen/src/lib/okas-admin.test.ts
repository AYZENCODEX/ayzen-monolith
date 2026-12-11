// Regression tests for the Okass /admin split (lib/okas-admin.ts).
//
// The bug: signing in as an admin/dev on okass.ayzen.tech sent the browser to
// /admin/dashboard, which rendered the AYZEN platform admin inside the Okass
// domain. These tests pin both halves: Okass gets /admin on its own host, and
// every other host keeps the platform decision untouched.
import test from "node:test";
import assert from "node:assert/strict";
import {
  OKAS_ADMIN_HOME,
  isOkasAdminContext,
  isOkasAdminPath,
  isOkasHost,
  okasAdminCanonicalPath,
  okasAdminTabForPath,
  resolveOkasPostLoginPath,
} from "./okas-admin";

test("isOkasAdminPath matches /admin and its children only", () => {
  for (const p of ["/admin", "/admin/", "/admin/dashboard", "/admin/money", "/admin/users?tab=1"]) {
    assert.equal(isOkasAdminPath(p), true, p);
  }
  for (const p of ["/", "/administrator", "/adminfoo", "/coaching", "/coaching/admin", "/student/admin", ""]) {
    assert.equal(isOkasAdminPath(p), false, p);
  }
});

test("isOkasHost is true for the okas module only", () => {
  assert.equal(isOkasHost("okas"), true);
  for (const appId of [null, undefined, "", "sylo", "verve", "finance"]) {
    assert.equal(isOkasHost(appId), false, String(appId));
  }
});

test("isOkasAdminContext claims /admin on the Okass host and nowhere else", () => {
  assert.equal(isOkasAdminContext("okas", "/admin"), true);
  assert.equal(isOkasAdminContext("okas", "/admin/dashboard"), true);
  assert.equal(isOkasAdminContext("sylo", "/admin"), false);
  assert.equal(isOkasAdminContext(null, "/admin"), false);
  assert.equal(isOkasAdminContext("okas", "/coaching"), false);
});

test("admin/dev login on the Okass host lands on /admin, not the platform admin", () => {
  assert.equal(resolveOkasPostLoginPath("okas", "admin"), OKAS_ADMIN_HOME);
  assert.equal(resolveOkasPostLoginPath("okas", "dev"), OKAS_ADMIN_HOME);
  assert.equal(OKAS_ADMIN_HOME, "/admin");
  assert.notEqual(resolveOkasPostLoginPath("okas", "admin"), "/admin/dashboard");
});

test("non-admin roles and other hosts keep the existing platform decision", () => {
  for (const role of ["owner", "teacher", "assistant", "student", "guardian", "moderator", "team_leader", null, undefined]) {
    assert.equal(resolveOkasPostLoginPath("okas", role), null, String(role));
  }
  for (const appId of [null, undefined, "sylo", "verve"]) {
    assert.equal(resolveOkasPostLoginPath(appId, "admin"), null, String(appId));
  }
});

test("tabs and canonical paths", () => {
  assert.equal(okasAdminTabForPath("/admin"), "overview");
  assert.equal(okasAdminTabForPath("/admin/"), "overview");
  assert.equal(okasAdminTabForPath("/admin/dashboard"), "overview");
  assert.equal(okasAdminTabForPath("/admin/money"), "money");
  assert.equal(okasAdminTabForPath("/admin/support"), "support");
  assert.equal(okasAdminTabForPath("/admin/users"), "overview");
  assert.equal(okasAdminCanonicalPath("/admin"), "/admin");
  assert.equal(okasAdminCanonicalPath("/admin/"), "/admin");
  assert.equal(okasAdminCanonicalPath("/admin/dashboard"), "/admin");
  assert.equal(okasAdminCanonicalPath("/admin/money"), "/admin/money");
  assert.equal(okasAdminCanonicalPath("/admin/support"), "/admin/support");
  assert.equal(okasAdminCanonicalPath("/admin/users"), "/admin");
});
