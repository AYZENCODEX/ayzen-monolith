/**
 * admin-route-guards.test.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Regression fence for the admin API surface.
 *
 * The UI hiding `/admin` behind a route guard is NOT the security boundary —
 * the server is. Every `router.<verb>("/…admin…")` handler must prove, in its
 * own file, that it authorizes the caller:
 *
 *   1. a strong guard middleware in front of it — `requireAdmin`,
 *      `requireDev`, `requirePermission`, `requireRoles`, `requirePolicy`
 *      (also when imported as an alias, e.g. `const admin = requireAdmin`), or
 *   2. an explicit inline platform-role check in the handler body
 *      (`role !== "admin"`, `role === "admin"`, …) or a coaching permission
 *      gate (`requireCoachingPermission(..., "admin.view")`).
 *
 * Anything else fails here, so a new unguarded `/admin` route can never ship
 * silently. Static analysis on purpose: importing every route file would pull
 * in the whole DB layer.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const ROUTES_DIR = new URL("../routes/", import.meta.url).pathname;

const STRONG_GUARDS = [
  "requireAdmin", "requireDev", "requireRoles", "requirePermission",
  "requirePolicy", "requireOwnership", "requireStaff", "requireOperator",
];

const ADMIN_ROUTE = /router\.(get|post|patch|put|delete)\(\s*"(\/[^"]*admin[^"]*)"([^;]*?)\)/gs;

function routeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...routeFiles(full));
    else if (entry.endsWith(".ts") && !entry.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

/** `const admin = requireAdmin` / `const guard = requirePermission(...)` aliases. */
function guardAliases(source: string): string[] {
  const names = new Set<string>();
  const re = new RegExp(`(?:const|let|var)\\s+(\\w+)\\s*(?::[^=]+)?=\\s*(${STRONG_GUARDS.join("|")})\\b`, "g");
  for (const m of source.matchAll(re)) names.add(m[1]);
  return [...names];
}

function hasStrongGuard(segment: string, aliases: string[]): boolean {
  if (STRONG_GUARDS.some((g) => segment.includes(g))) return true;
  return aliases.some((a) => new RegExp(`\\b${a}\\b`).test(segment));
}

function hasInlineAuthorization(body: string): boolean {
  if (/require(?:Coaching|Module|Workspace)?Permission\(/.test(body)) return true;
  if (/role\s*[!=]==?\s*"admin"/.test(body)) return true;
  if (/is(?:Platform)?Admin\b/.test(body)) return true;
  return false;
}

test("every /admin API route authorizes the caller server-side", () => {
  const offenders: string[] = [];
  let checked = 0;

  for (const file of routeFiles(ROUTES_DIR)) {
    const source = readFileSync(file, "utf8");
    const aliases = guardAliases(source);
    for (const match of source.matchAll(ADMIN_ROUTE)) {
      checked += 1;
      const [, verb, path, chain] = match;
      // The chain runs from the path to the closing `)` of the argument list.
      const bodyEnd = source.indexOf("\nrouter.", match.index ?? 0);
      const body = source.slice(match.index ?? 0, bodyEnd > 0 ? bodyEnd : source.length);
      const guarded = hasStrongGuard(chain, aliases) || hasStrongGuard(body, aliases) || hasInlineAuthorization(body);
      if (!guarded) {
        offenders.push(`${file.split("/src/")[1]} ${verb.toUpperCase()} ${path}`);
      }
    }
  }

  assert.equal(offenders.length, 0, `unguarded admin routes:\n${offenders.join("\n")}`);
  assert.ok(checked > 200, `expected the admin surface to be scanned, saw ${checked} routes`);
});
