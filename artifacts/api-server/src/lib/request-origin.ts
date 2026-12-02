/**
 * lib/request-origin.ts — who/where a request came from, for the activity log.
 *
 * An AsyncLocalStorage store filled once per request (device parsed from User-Agent, location from the
 * platform's geo headers — Vercel / Cloudflare — falling back to the IP). The activity-log repository
 * reads it so none of the ~25 logVaultActivity call sites need a new argument.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { NextFunction, Request, Response } from "express";

export interface RequestOrigin { device: string | null; location: string | null; ip: string | null }
const storage = new AsyncLocalStorage<RequestOrigin>();

export function currentRequestOrigin(): RequestOrigin {
  return storage.getStore() ?? { device: null, location: null, ip: null };
}

/** Pure: "Chrome on Windows" style label. Exported for tests. */
export function describeDevice(ua: string | undefined): string | null {
  if (!ua) return null;
  const os = /Windows/i.test(ua) ? "Windows" : /Android/i.test(ua) ? "Android" : /iPhone|iPad|iOS/i.test(ua) ? "iOS"
    : /Mac OS X|Macintosh/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : null;
  const br = /Edg\//i.test(ua) ? "Edge" : /OPR\/|Opera/i.test(ua) ? "Opera" : /Firefox\//i.test(ua) ? "Firefox"
    : /Chrome\//i.test(ua) ? "Chrome" : /Safari\//i.test(ua) ? "Safari" : null;
  if (!os && !br) return ua.slice(0, 60);
  return [br, os].filter(Boolean).join(" on ");
}

const hdr = (req: Request, name: string): string | undefined => {
  const v = req.headers[name];
  const s = Array.isArray(v) ? v[0] : v;
  if (!s) return undefined;
  try { return decodeURIComponent(s); } catch { return s; }
};

/** Pure: "City, Region, Country" from geo headers, else null. Exported for tests. */
export function describeLocation(h: { city?: string; region?: string; country?: string }): string | null {
  const parts = [h.city, h.region, h.country].filter((p): p is string => !!p && p !== "XX");
  return parts.length ? parts.join(", ") : null;
}

export function requestOriginContext(req: Request, _res: Response, next: NextFunction): void {
  const origin: RequestOrigin = {
    device: describeDevice(hdr(req, "user-agent")),
    location: describeLocation({
      city: hdr(req, "x-vercel-ip-city") ?? hdr(req, "cf-ipcity"),
      region: hdr(req, "x-vercel-ip-country-region") ?? hdr(req, "cf-region"),
      country: hdr(req, "x-vercel-ip-country") ?? hdr(req, "cf-ipcountry"),
    }),
    ip: typeof req.ip === "string" ? req.ip.replace(/^::ffff:/, "") : null,
  };
  storage.run(origin, () => next());
}
