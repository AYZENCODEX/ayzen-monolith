// coaching-admin-console.test.ts - guards the /admin read-model routes.
//
// These routes feed the Okass admin console pages (accounts/approvals, hierarchy, tests,
// settings, roles, audit). They are all owner-facing and read tenant data, so every one of
// them must (a) require a signed-in user, (b) go through requireCoachingPermission so a
// teacher can never read them, and (c) scope its SQL to the caller's workspace. The test
// asserts that on the source instead of standing up Postgres, so it runs in the normal
// unit suite without a database.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = readFileSync(join(__dirname, "..", "routes", "coaching-admin-console.ts"), "utf8");

const ROUTES = [
  "/coaching/admin/accounts",
  "/coaching/admin/hierarchy",
  "/coaching/admin/tests",
  "/coaching/admin/settings",
  "/coaching/admin/roles",
  "/coaching/admin/activity",
];

function handlerFor(path: string): string {
  const at = SRC.indexOf(`router.get("${path}"`);
  expect(at, `${path} is not registered`).toBeGreaterThan(-1);
  const end = SRC.indexOf("\n});", at);
  expect(end, `${path} has no handler body`).toBeGreaterThan(at);
  return SRC.slice(at, end);
}

describe("admin console read models", () => {
  it("registers every page's endpoint exactly once", () => {
    for (const path of ROUTES) {
      const count = SRC.split(`"${path}"`).length - 1;
      expect(count, `${path} registered ${count} times`).toBe(1);
    }
  });

  it("requires a session and an admin-grade permission on every route", () => {
    for (const path of ROUTES) {
      const body = handlerFor(path);
      expect(body, `${path} must mount requireAuth`).toMatch(/requireAuth/);
      expect(body, `${path} must gate on a permission`).toMatch(/requireCoachingPermission\(\s*req,\s*res,\s*[^)]*"[a-z.]+"/);
      expect(body, `${path} must bail when the gate fails`).toMatch(/if \(!m\) return;/);
    }
  });

  it("never trusts a client-supplied workspace id", () => {
    // Any workspace predicate must come from the membership (`m.workspaceId`); a body/query
    // supplied workspace would let an owner read another institute's rows.
    expect(SRC).not.toMatch(/req\.(body|query)\.workspace_?[iI]d/);
    // Every workspace predicate has to be bound to the caller's membership, directly or through
    // the local alias declared from it.
    expect(SRC).toMatch(/const ws = m\.workspaceId|workspaceId = m\.workspaceId/);
    const scoped = SRC.match(/m\.workspaceId/g) ?? [];
    expect(scoped.length).toBeGreaterThanOrEqual(6);
    // ...and no query may take a workspace from a request value.
    expect(SRC).not.toMatch(/workspace_id\s*=\s*\$\{req\./);
  });

  it("fails closed on a missing workspace instead of returning an empty payload", () => {
    const needsSetup = SRC.match(/if \(!m\) return;/g) ?? [];
    expect(needsSetup.length).toBe(ROUTES.length);
  });

  it("bounds the audit feed limit", () => {
    expect(SRC).toMatch(/Math\.min\(Math\.max\(Math\.trunc\(raw\), 1\), 200\)/);
  });

  it("declares the security signals it does not record", () => {
    // Session/device tracking and failed sign-ins are not persisted per workspace yet; the
    // audit page must say so rather than imply a clean security record.
    expect(SRC).toMatch(/gaps: \["failed_sign_ins", "session_devices"\]/);
  });
});
