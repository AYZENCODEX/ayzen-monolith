/**
 * HTTP-level tests for lib/api-response-hardening.ts.
 *
 * These run a real Express app on a real socket and read the real response
 * headers, because the property under test is a header on the wire, not a
 * function's return value. Only `express` + this module are involved.
 *
 * What is being locked down:
 *   - every JSON answer under /api carries a document-blocking CSP and nosniff,
 *     so a JSON body can never be coerced into running as a document;
 *   - /api/portal/* JSON is never stored by a shared cache (student attendance,
 *     marks, fees, private notes);
 *   - the scoping is deliberately narrow: a non-/api path and a non-JSON
 *     (`res.send(string)`) answer are NOT given the JSON CSP. That is the
 *     "only where safe" half of the mount — the same process serves the SPA
 *     shell, so a global CSP would break the app.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";

import { API_JSON_CSP, PORTAL_NO_STORE, apiJsonHardening, isPortalPath, portalNoStore } from "./api-response-hardening";

let server: Server;
let base = "";

before(async () => {
  const app = express();

  // Mirrors app.ts: hardening is mounted on /api only, in front of the router.
  app.use("/api", apiJsonHardening, portalNoStore);

  app.get("/api/plain", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/portal/student/attendance", (_req, res) => {
    res.json({ attendance: [] });
  });

  app.get("/api/portal/student/notes", (_req, res) => {
    // A route that sets its own Cache-Control must keep it.
    res.setHeader("Cache-Control", "private, max-age=30");
    res.json({ notes: [] });
  });

  app.get("/api/own-csp", (_req, res) => {
    // A route that sets its own CSP must keep it.
    res.setHeader("Content-Security-Policy", "default-src 'self'");
    res.json({ ok: true });
  });

  app.get("/api/html", (_req, res) => {
    res.type("html").send("<!doctype html><title>spa shell</title>");
  });

  // Outside the /api mount on purpose.
  app.get("/healthz", (_req, res) => {
    res.json({ status: "ok" });
  });

  server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test("a plain /api JSON response carries the document-blocking CSP and nosniff", async () => {
  const res = await fetch(`${base}/api/plain`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-security-policy"), API_JSON_CSP);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
});

test("the JSON CSP forbids scripts, subresources, framing and form posts", () => {
  // Written as explicit assertions so a "helpful" relaxation (adding 'self',
  // dropping frame-ancestors) fails the test rather than shipping.
  assert.match(API_JSON_CSP, /default-src 'none'/);
  assert.match(API_JSON_CSP, /frame-ancestors 'none'/);
  assert.match(API_JSON_CSP, /form-action 'none'/);
  assert.match(API_JSON_CSP, /base-uri 'none'/);
  assert.doesNotMatch(API_JSON_CSP, /'self'|unsafe-inline|unsafe-eval/);
});

test("/api/portal JSON is not cacheable by a shared cache", async () => {
  const res = await fetch(`${base}/api/portal/student/attendance`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), PORTAL_NO_STORE);
  assert.equal(res.headers.get("pragma"), "no-cache");
  assert.equal(res.headers.get("content-security-policy"), API_JSON_CSP);
});

test("a portal route that sets its own Cache-Control keeps it", async () => {
  const res = await fetch(`${base}/api/portal/student/notes`);
  assert.equal(res.headers.get("cache-control"), "private, max-age=30");
});

test("a route that sets its own CSP is not overridden", async () => {
  const res = await fetch(`${base}/api/own-csp`);
  assert.equal(res.headers.get("content-security-policy"), "default-src 'self'");
});

test("a non-JSON (HTML) answer under /api is left alone", async () => {
  // The SPA shell is served by the same process; a document-wide CSP here
  // would break it. Proves the hardening is scoped to JSON, not to /api.
  const res = await fetch(`${base}/api/html`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-security-policy"), null);
});

test("paths outside the /api mount get no JSON CSP from this middleware", async () => {
  const res = await fetch(`${base}/healthz`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-security-policy"), null);
});

test("isPortalPath matches the portal namespace and nothing wider", () => {
  assert.equal(isPortalPath("/portal"), true);
  assert.equal(isPortalPath("/portal/student/attendance"), true);
  assert.equal(isPortalPath("/portal/student/attendance?x=1"), true);
  // Prefix lookalikes must not be treated as portal data.
  assert.equal(isPortalPath("/portalish"), false);
  assert.equal(isPortalPath("/api/portal/student"), false);
  assert.equal(isPortalPath("/finance/entries"), false);
  assert.equal(isPortalPath(""), false);
});
