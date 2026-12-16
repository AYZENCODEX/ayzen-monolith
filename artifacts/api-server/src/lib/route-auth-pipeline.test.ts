import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

/**
 * OKASS Android Phase 1B (F2) — structural regressions for how /api routes are authenticated.
 *
 * Background: routes/new-engines.ts and routes/acie.ts used to call a pathless `router.use(requireAuth)`. Both are
 * mounted with no prefix, so Express ran it for EVERY request that reached them. Two effects:
 *   1. 29 coaching routes (console, subscription, bills, messages, privacy, tests, notes, invoice PDF) were
 *      authenticated only by that side effect, with no `requireAuth` of their own.
 *   2. Public routes mounted later (webhooks, share links, OAuth callback) answered 401 to anonymous callers.
 *
 * These tests read source (no Express / Postgres needed) so a later refactor cannot quietly bring either back.
 */
const here = dirname(fileURLToPath(import.meta.url));
const api = resolve(here, "..");
const read = (p: string) => readFileSync(resolve(api, p), "utf8");
/** Source with comments removed, so prose that mentions `router.use(requireAuth)` is not mistaken for code. */
const readCode = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");

const AUTHENTICATORS = /\b(requireAuth|requireDev|requireAdmin|requireRoles|requireSessionAuth|requireMcpApiKey)\b/;

type Route = { file: string; variable: string; method: string; path: string; head: string };

/** Every `<var>.<verb>("path", ...args, handler)` in a file, with the arguments that come before the handler. */
function routesOf(file: string): Route[] {
  const src = readCode(`routes/${file}.ts`);
  const re = /(?:^|\n)[ \t]*(\w+)\.(get|post|put|patch|delete|all)\(\s*(?:"([^"]+)"|`([^`]+)`)\s*,/g;
  const found: Array<{ idx: number; end: number; variable: string; method: string; path: string }> = [];
  for (let m = re.exec(src); m; m = re.exec(src)) {
    found.push({ idx: m.index, end: re.lastIndex, variable: m[1]!, method: m[2]!.toUpperCase(), path: (m[3] ?? m[4])! });
  }
  return found.map((r, i) => {
    const seg = src.slice(r.end, i + 1 < found.length ? found[i + 1]!.idx : src.length);
    // Guards sit before the handler. The handler is the first `async` function; a handler that is not async ends at its `=>`.
    const asyncAt = seg.search(/\basync\b/);
    const arrowAt = seg.search(/=>/);
    const cut = asyncAt !== -1 ? asyncAt : arrowAt !== -1 ? arrowAt : 300;
    return { file, variable: r.variable, method: r.method, path: r.path, head: seg.slice(0, cut) };
  });
}

/** Router files mounted after `router.use(newEnginesRouter)` in routes/index.ts (the only ones the leak reached). */
function filesMountedAfterLeakPoint(): string[] {
  const lines = read("routes/index.ts").split("\n");
  const imports = new Map<string, string>();
  for (const l of lines) {
    const def = /^import\s+(\w+)(?:\s*,\s*\{([^}]*)\})?\s+from\s+"\.\/([^"]+)"/.exec(l);
    if (def) {
      imports.set(def[1]!, def[3]!);
      for (const n of (def[2] ?? "").split(",")) if (n.trim()) imports.set(n.trim().split(" as ").pop()!.trim(), def[3]!);
    }
    const named = /^import\s+\{([^}]*)\}\s+from\s+"\.\/([^"]+)"/.exec(l);
    if (named) for (const n of named[1]!.split(",")) if (n.trim()) imports.set(n.trim().split(" as ").pop()!.trim(), named[2]!);
  }
  const start = lines.findIndex((l) => l.includes("router.use(newEnginesRouter)"));
  assert.ok(start >= 0, "routes/index.ts must still mount newEnginesRouter");
  const files = new Set<string>();
  for (const l of lines.slice(start)) {
    const m = /^\s*router\.use\((?:"[^"]*",\s*)?(\w+)/.exec(l);
    const f = m ? imports.get(m[1]!) : undefined;
    if (f && existsSync(resolve(api, `routes/${f}.ts`))) files.add(f);
  }
  return [...files].sort();
}

test("no router applies an authenticator without a path (it would authenticate every later router)", () => {
  const files = filesMountedAfterLeakPoint();
  assert.ok(files.length > 40, `expected to scan many routers, got ${files.length}`);
  const pathless = /\.use\(\s*(?:requireAuth|requireDev|requireAdmin|requireSessionAuth|requireRoles\([^)]*\))\s*\)/;
  for (const f of files) {
    assert.doesNotMatch(readCode(`routes/${f}.ts`), pathless, `${f}.ts has a pathless router.use(<authenticator>)`);
  }
});

test("new-engines and acie scope their auth to their own prefix and every route sits under it", () => {
  for (const [file, prefix] of [["new-engines", "/new-engines"], ["acie", "/acie"]] as const) {
    assert.match(readCode(`routes/${file}.ts`), new RegExp(`router\\.use\\("${prefix}", requireAuth\\)`));
    const routes = routesOf(file).filter((r) => r.variable === "router");
    assert.ok(routes.length >= 7, `${file}: expected routes, got ${routes.length}`);
    for (const r of routes) assert.ok(r.path === prefix || r.path.startsWith(`${prefix}/`), `${file}: ${r.method} ${r.path} is outside ${prefix}`);
  }
});

const COACHING_FILES = [
  "coaching-console", "coaching-gateway", "coaching-billing", "coaching-messages", "coaching-privacy", "coaching-tests", "coaching-notes",
] as const;

test("all 29 formerly implicit coaching routes carry their own requireAuth, before the permission check", () => {
  let total = 0;
  for (const file of COACHING_FILES) {
    const src = read(`routes/${file}.ts`);
    assert.match(src, /import \{ requireAuth \} from "\.\.\/middlewares\/auth";/, `${file}: requireAuth import`);
    for (const r of routesOf(file).filter((x) => x.variable === "router")) {
      total += 1;
      assert.match(r.head, /\brequireAuth\b/, `${file}: ${r.method} ${r.path} has no requireAuth`);
    }
  }
  assert.equal(total, 29);
});

test("the public coaching webhook routers stay unauthenticated and signature-checked", () => {
  const gateway = read("routes/coaching-gateway.ts");
  const messages = read("routes/coaching-messages.ts");
  for (const r of routesOf("coaching-gateway").filter((x) => x.variable === "coachingGatewayWebhookRouter")) assert.doesNotMatch(r.head, AUTHENTICATORS);
  for (const r of routesOf("coaching-messages").filter((x) => x.variable === "coachingWhatsappWebhookRouter")) assert.doesNotMatch(r.head, AUTHENTICATORS);
  assert.match(gateway, /verifySignature\(cfg\.webhookSecret, raw, header\)/);
  assert.match(messages, /verifyWhatsappSignature\(raw, signature\)/);
});

/**
 * Routes mounted after the old leak point that have NO authenticator of their own. Each is public on purpose
 * (webhook / token link / OAuth callback / catalogue). Adding a route here is a security decision: say why in review.
 */
const REVIEWED_PUBLIC_ROUTES = [
  "clerk-webhook:POST ${CLERK_WEBHOOK_PREFIX}/:module", // Svix signature; 404 when no secret
  "coaching-gateway:POST /gateway", // HMAC; 503 when unconfigured
  "coaching-messages:GET /whatsapp", // Meta verify-token handshake; 503 when unset
  "coaching-messages:POST /whatsapp", // HMAC; false (401) when no app secret
  "emergency-access:GET /emergency-access/view/:token",
  "emergency-access:POST /emergency-access/confirm/:token",
  "finance-invoices:GET /finance/invoices/public/:token",
  "finance-invoices:GET /finance/invoices/public/:token/pdf",
  "finance-invoices:GET /finance/payment-agreements/public/:token",
  "finance-invoices:GET /finance/payment-agreements/public/:token/evidence-pdf",
  "finance:GET /finance/receipt/:token",
  "finance:GET /finance/receipt/:token/pdf",
  "finance:POST /finance/ai/sms-webhook/:token",
  "mcp:DELETE /mcp", // 405 only; POST /mcp has requireMcpApiKey
  "mcp:GET /mcp", // 405 only
  "resend-webhook:POST /webhooks/resend/inbound", // Svix signature, BUT accepts unsigned when no secret is set (finding F9)
  "shared:GET /shared/apps", // routing metadata only, documented as public
  "student-invite:GET /portal/invites/:token", // rate-limited, token-bound, no student data
  "student-invite:POST /portal/invites/:token/claim", // rate-limited, token-bound
  "vault-backup-cloud:GET /vault/backup/cloud/:provider/callback", // signed OAuth state carries the user
].sort();

test("the set of routes with no authenticator after the old leak point is exactly the reviewed public list", () => {
  const actual: string[] = [];
  for (const file of filesMountedAfterLeakPoint()) {
    const src = readCode(`routes/${file}.ts`);
    const scoped = [...src.matchAll(/\.use\(\s*"([^"]+)"\s*,\s*(?:requireAuth|requireDev|requireAdmin|requireSessionAuth)/g)].map((m) => m[1]!);
    for (const r of routesOf(file)) {
      if (AUTHENTICATORS.test(r.head)) continue;
      if (scoped.some((p) => r.path === p || r.path.startsWith(`${p}/`))) continue;
      actual.push(`${file}:${r.method} ${r.path}`);
    }
  }
  assert.deepEqual([...new Set(actual)].sort(), REVIEWED_PUBLIC_ROUTES);
});

test("no reviewed public route relies on someone else having set req.user, and the api-keys catalogue stays guarded", () => {
  // Guards the other direction: the guards of a reviewed public route must not read the caller.
  for (const entry of REVIEWED_PUBLIC_ROUTES) {
    const at = entry.indexOf(":");
    const file = entry.slice(0, at);
    const [method, ...p] = entry.slice(at + 1).split(" ");
    const route = routesOf(file).find((r) => r.method === method && r.path === p.join(" "));
    assert.ok(route, `${entry} not found`);
    assert.doesNotMatch(route.head, /getRequestUser|req\.user|requireCoachingPermission/, `${entry} reads the caller in its guards`);
  }
  // The one public-looking catalogue that was NOT meant to be anonymous keeps its guard.
  assert.match(routesOf("api-keys").find((r) => r.path === "/api-keys/scopes")!.head, /\brequireAuth\b/);
});
