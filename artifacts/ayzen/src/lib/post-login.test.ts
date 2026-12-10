import assert from "node:assert/strict";
import test from "node:test";
import {
  ADMIN_HOME, defeatsModuleScope, isAdminAreaPath, isPlatformAdminRole,
  resolveDeniedPath, resolvePostLoginPath,
} from "./post-login";

test("admin and dev both land on /admin/dashboard, never /coaching or /dashboard", () => {
  for (const role of ["admin", "dev"]) {
    assert.equal(resolvePostLoginPath(role), "/admin/dashboard");
    assert.notEqual(resolvePostLoginPath(role), "/coaching");
    assert.notEqual(resolvePostLoginPath(role), "/dashboard");
  }
});

test("normal accounts never land in the admin area", () => {
  for (const role of ["user", "moderator", "team_leader", "student", "teacher", "guardian", "owner", "assistant", undefined, null, ""]) {
    assert.ok(!resolvePostLoginPath(role).startsWith("/admin"), `${role} must not land on /admin`);
  }
  assert.equal(resolvePostLoginPath("user"), "/dashboard");
});

test("isAdminAreaPath matches /admin and children only", () => {
  assert.equal(isAdminAreaPath("/admin"), true);
  assert.equal(isAdminAreaPath("/admin/dashboard"), true);
  assert.equal(isAdminAreaPath("/admin/users?page=2"), true);
  assert.equal(isAdminAreaPath("/administer"), false);
  assert.equal(isAdminAreaPath("/coaching"), false);
  assert.equal(isAdminAreaPath(undefined), false);
});

test("platform admin area defeats the module subdomain scope guard", () => {
  // The exact reported bug: admin on the Okass module host.
  assert.equal(defeatsModuleScope("/admin/dashboard", "admin"), true);
  assert.equal(defeatsModuleScope("/admin/users", "dev"), true);
  // A normal user never gets the exemption — the scope guard still applies.
  assert.equal(defeatsModuleScope("/admin/dashboard", "user"), false);
  // Admin pages the exemption doesn't cover (module paths) keep normal scoping.
  assert.equal(defeatsModuleScope("/coaching/students", "admin"), false);
});

test("denied page sends normal users home, admins back to the admin area", () => {
  assert.equal(resolveDeniedPath("user"), "/home");
  assert.equal(resolveDeniedPath("student"), "/home");
  assert.equal(resolveDeniedPath("moderator"), "/dashboard");
  assert.equal(resolveDeniedPath("team_leader"), "/teams");
  assert.equal(resolveDeniedPath("admin"), ADMIN_HOME);
});

test("isPlatformAdminRole is strict equality, not prefix/substring", () => {
  assert.equal(isPlatformAdminRole("admin"), true);
  assert.equal(isPlatformAdminRole("dev"), true);
  assert.equal(isPlatformAdminRole("administrator"), false);
  assert.equal(isPlatformAdminRole("superadmin"), false);
  assert.equal(isPlatformAdminRole("ADMIN"), false);
});
