/**
 * api-response-hardening.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Response-level hardening that has to sit in front of the API router but does
 * NOT depend on helmet/express at runtime, so it can be unit-tested in
 * isolation (src/lib/api-response-hardening.test.ts).
 *
 * Two properties are enforced here:
 *
 *   1. JSON responses can never be rendered as a document.
 *      Every `res.json()` answer under `/api` carries
 *          Content-Security-Policy: default-src 'none'; base-uri 'none';
 *                                   form-action 'none'; frame-ancestors 'none'
 *          X-Content-Type-Options: nosniff
 *      The API also serves a SPA build, so a strict document-wide CSP cannot be
 *      turned on globally (see middlewares/security.ts — helmet CSP stays off
 *      for the HTML shell). Applying it to JSON only is the part that is safe:
 *      a JSON body is never a document, and if a browser is ever coaxed into
 *      treating one as a document (a mis-typed content type, an `<iframe>`
 *      pointed at an API URL, a `data:` style gadget) nothing in it can run,
 *      load a subresource, or post a form. `frame-ancestors 'none'` also stops
 *      any API response being framed.
 *
 *   2. Okass portal payloads are never cached by a shared cache.
 *      `/api/portal/*` answers contain a student's attendance, marks, fees and
 *      private notes. Route handlers that already set `Cache-Control` keep
 *      theirs; anything that forgot gets `no-store, private`.
 */

import type { NextFunction, Request, RequestHandler, Response } from "express";

export const API_JSON_CSP =
  "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export const PORTAL_NO_STORE = "no-store, private, max-age=0";

/** True for the Okass portal namespace (`/portal`, `/portal/...`). */
export function isPortalPath(path: string): boolean {
  const clean = path.split("?")[0] ?? "";
  return clean === "/portal" || clean.startsWith("/portal/");
}

/**
 * Adds the JSON-document CSP to every `res.json()` / `res.send(object)` answer.
 * `res.send(string)` is left alone: the API has a couple of HTML/text pages and
 * those are handled by helmet + their own headers.
 */
export const apiJsonHardening: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  const json = res.json.bind(res);
  res.json = ((body?: unknown) => {
    if (!res.getHeader("Content-Security-Policy")) {
      res.setHeader("Content-Security-Policy", API_JSON_CSP);
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    return json(body as never);
  }) as Response["json"];
  next();
};

/** `Cache-Control: no-store` for the portal namespace, unless a route set its own. */
export const portalNoStore: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  if (isPortalPath(req.path) && !res.getHeader("Cache-Control")) {
    res.setHeader("Cache-Control", PORTAL_NO_STORE);
    res.setHeader("Pragma", "no-cache");
  }
  next();
};
