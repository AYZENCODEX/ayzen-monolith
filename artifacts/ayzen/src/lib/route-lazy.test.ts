import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = resolve(here, "..");
const appPath = join(srcRoot, "App.tsx");
const app = readFileSync(appPath, "utf8");

/** Everything `App.tsx` pulls in synchronously is in the first chunk. */
function eagerPageImports(source: string): string[] {
  const out: string[] = [];
  const re = /^import\s+(\w+)\s+from\s+"(@\/pages\/[^"]+)";/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) out.push(m[2]);
  return out;
}

function lazyPageImports(source: string): string[] {
  const out: string[] = [];
  const re = /lazy\(\(\)\s*=>\s*import\("@(\/pages\/[^"]+)"\)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) out.push(m[1]);
  return out;
}

test("token and receipt screens are not part of the first-load chunk", () => {
  const eager = eagerPageImports(app);
  const heavyPrefixes = [
    "@/pages/receipt/",
    "@/pages/finance/",
    "@/pages/sylo/",
    "@/pages/emergency-access/",
    "@/pages/oidc-",
    "@/pages/clerk-callback",
    "@/pages/status",
  ];
  const offenders = eager.filter((m) => heavyPrefixes.some((p) => m.startsWith(p)));
  assert.deepEqual(offenders, [], `eager first-load imports: ${offenders.join(", ")}`);
});

test("every lazy page is reachable through a Suspense boundary", () => {
  const lazyModules = lazyPageImports(app);
  assert.ok(lazyModules.length >= 10, `expected >=10 lazy pages, saw ${lazyModules.length}`);
  // const X = lazy(...) -> the component name, then "<Suspense ...><X" in a route.
  const re = /const\s+(\w+)\s*=\s*lazy\(\(\)\s*=>\s*import\("@\/pages\/[^"]+"\)\);/g;
  let m: RegExpExecArray | null;
  const missing: string[] = [];
  while ((m = re.exec(app))) {
    const name = m[1];
    const at = app.indexOf(`<${name}`);
    let wrapped = at > 0 && app.slice(Math.max(0, at - 240), at).includes("<Suspense");
    if (!wrapped && at > 0) {
      // Also fine: rendered only from a component that is itself behind a lazy
      // boundary (e.g. OkasAdminHostPageImpl -> lazy(OkasAdminHostPage)).
      const fnStart = app.lastIndexOf("function ", at);
      const fnName = fnStart > 0 ? app.slice(fnStart + 9).split("(")[0].trim() : "";
      const fnEnd = fnStart > 0 ? app.indexOf("\n}", at) : -1;
      const insideFn = fnName && fnEnd > at;
      const fnIsLazy = insideFn && new RegExp(`lazy\\(async \\(\\) => \\(\\{ default: ${fnName}`).test(app);
      const fnInSuspense = insideFn && app.slice(Math.max(0, fnEnd - 200), fnEnd + 400).includes("<Suspense");
      wrapped = Boolean(insideFn && (fnIsLazy || fnInSuspense));
    }
    if (!wrapped) missing.push(name);
  }
  assert.deepEqual(missing, [], `lazy pages without Suspense: ${missing.join(", ")}`);
});

test("no eager page module drags recharts into the initial chunk", () => {
  const offenders: string[] = [];
  for (const mod of eagerPageImports(app)) {
    const rel = mod.replace("@/", "").replace(/^/, "");
    const candidates = [
      join(srcRoot, `${rel}.tsx`),
      join(srcRoot, `${rel}.ts`),
      join(srcRoot, rel, "index.tsx"),
    ];
    for (const file of candidates) {
      if (!existsSync(file)) continue;
      if (/from\s+["']recharts["']/.test(readFileSync(file, "utf8"))) offenders.push(mod);
      break;
    }
  }
  assert.deepEqual(offenders, [], `recharts reachable eagerly via: ${offenders.join(", ")}`);
});

test("the long tail of app routes is already code-split", () => {
  const config = readFileSync(join(srcRoot, "lib/route-config.tsx"), "utf8");
  const lazyCount = (config.match(/lazy\(/g) ?? []).length;
  assert.ok(lazyCount >= 200, `route-config lazy entries dropped to ${lazyCount}`);
});
