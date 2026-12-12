/**
 * OKASS Android Phase 1C-X — TEST-ONLY ESM loader hooks (never imported by product code).
 *
 * Purpose: load the REAL coaching route files, the REAL `requireAuth`/`getRequestUser`, the REAL
 * `requireCoachingPermission` and the REAL `can()` from @ayzen/coaching-core, with only the I/O edges replaced:
 *   - `express`            -> a recording Router (no HTTP server)
 *   - `drizzle-orm`, `@workspace/db` -> inert stubs; `db` counts every call and answers the membership lookup from a table
 *   - identity-service / auth-utils  -> token -> user table (no JWT, no database)
 *   - any other bare package that is not installed -> an inert stub
 * It exists because Express, drizzle and PostgreSQL are not installable in the Phase 1 sandbox, and so that the
 * gate tests do not depend on a database being reachable. What it proves and does NOT prove is written in
 * docs/OKASS_ANDROID_PROGRESS.md ("Phase 1C-X").
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve as pathResolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = pathResolve(here, "../../.."); // artifacts/api-server/src
const repoRoot = pathResolve(srcRoot, "../../.."); // monorepo root
const STUB = "okass-harness-stub:";

// Specifiers that are ALWAYS stubbed, even when the real package is installed (so a test never opens a socket).
const FORCE = new Set(["express", "drizzle-orm", "@workspace/db"]);
const isForced = (s) => FORCE.has(s) || s.startsWith("drizzle-orm/");

// Modules whose resolved path ends with one of these are replaced by a harness module.
const REPLACE_BY_SUFFIX = [
  ["/src/lib/identity-service.ts", "identity-service.mjs"],
  ["/src/lib/auth-utils.ts", "auth-utils.mjs"],
  // OIDC token endpoint tests (1D-Y): everything with keys, a database or a log sink is replaced; the refresh-token store,
  // the request parser and the route handler under test are the REAL files.
  ["/src/lib/oidc-token-client-auth.ts", "oidc-token-client-auth.mjs"],
  ["/src/lib/oidc-access-token.ts", "oidc-access-token.mjs"],
  ["/src/lib/oidc-id-token.ts", "oidc-id-token.mjs"],
  ["/src/lib/oidc-login-attempts.ts", "oidc-login-attempts.mjs"],
  ["/src/lib/logger.ts", "logger.mjs"],
];
// Heavy policy / telemetry wiring that middlewares/auth.ts imports for requireAdmin/requireRoles only.
const GENERIC_BY_PREFIX = ["/src/lib/policy/", "/src/lib/policy-decision-events.ts"];

let importedNames; // specifier -> Set<name>, scanned once from the source tree
function scanImports() {
  if (importedNames) return importedNames;
  importedNames = new Map();
  const walk = (d) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      const st = statSync(p);
      if (st.isDirectory()) { if (e !== "node_modules") walk(p); continue; }
      if (!/\.(ts|mjs)$/.test(e)) continue;
      const src = readFileSync(p, "utf8");
      const re = /import\s+(?:type\s+)?(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s*"([^"]+)"/g;
      for (let m = re.exec(src); m; m = re.exec(src)) {
        const set = importedNames.get(m[3]) ?? new Set();
        for (const n of (m[2] ?? "").split(",")) {
          const name = n.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0].trim();
          if (name) set.add(name);
        }
        importedNames.set(m[3], set);
      }
    }
  };
  walk(srcRoot);
  return importedNames;
}

function stubSource(specifier) {
  const names = [...(scanImports().get(specifier) ?? [])].filter((n) => /^[A-Za-z_$][\w$]*$/.test(n) && n !== "default");
  const base = pathToFileURL(join(here, "stubs", "any.mjs")).href;
  let out = `import { any } from ${JSON.stringify(base)};\nexport default any(${JSON.stringify(specifier)});\n`;
  if (specifier === "express") {
    out = `export { default, Router } from ${JSON.stringify(pathToFileURL(join(here, "stubs", "express.mjs")).href)};\n`;
    return out;
  }
  if (specifier === "@workspace/db") {
    const dbUrl = JSON.stringify(pathToFileURL(join(here, "stubs", "workspace-db.mjs")).href);
    out += `import { db, table, pool } from ${dbUrl};\nexport { db, pool };\n`;
    for (const n of names.filter((x) => x !== "db" && x !== "pool")) {
      out += /Table$/.test(n) ? `export const ${n} = table(${JSON.stringify(n)});\n` : `export const ${n} = any(${JSON.stringify(`${specifier}#${n}`)});\n`;
    }
    return out;
  }
  if (specifier === "drizzle-orm" || specifier.startsWith("drizzle-orm/")) {
    const dUrl = JSON.stringify(pathToFileURL(join(here, "stubs", "drizzle.mjs")).href);
    const known = new Set(["eq","ne","gt","gte","lt","lte","and","or","not","inArray","notInArray","isNull","isNotNull","like","ilike","between","exists","asc","desc","count","sum","max","min","avg","sql"]);
    out += `export { ${[...known].join(", ")} } from ${dUrl};\n`;
    for (const n of names.filter((x) => !known.has(x))) out += `export const ${n} = any(${JSON.stringify(`${specifier}#${n}`)});\n`;
    return out;
  }
  for (const n of names) out += `export const ${n} = any(${JSON.stringify(`${specifier}#${n}`)});\n`;
  return out;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "@ayzen/coaching-core") {
    return { url: pathToFileURL(join(repoRoot, "packages/coaching-core/src/index.mjs")).href, shortCircuit: true };
  }
  if (isForced(specifier)) return { url: STUB + specifier, shortCircuit: true };
  let r;
  try {
    r = await nextResolve(specifier, context);
  } catch (e) {
    const bare = !specifier.startsWith(".") && !specifier.startsWith("/") && !specifier.startsWith("node:") && !specifier.startsWith("file:");
    if (bare && e && (e.code === "ERR_MODULE_NOT_FOUND" || e.code === "ERR_PACKAGE_PATH_NOT_EXPORTED")) {
      return { url: STUB + specifier, shortCircuit: true };
    }
    throw e;
  }
  const path = r.url.startsWith("file:") ? fileURLToPath(r.url).replaceAll("\\", "/") : "";
  for (const [suffix, file] of REPLACE_BY_SUFFIX) {
    if (path.endsWith(suffix)) return { url: pathToFileURL(join(here, "stubs", file)).href, shortCircuit: true };
  }
  if (GENERIC_BY_PREFIX.some((p) => path.includes(p))) return { url: STUB + "generic:" + path, shortCircuit: true };
  return r;
}

export async function load(url, context, nextLoad) {
  if (url.startsWith(STUB)) {
    const spec = url.slice(STUB.length);
    let source;
    if (spec.startsWith("generic:")) {
      // Names imported FROM this file by anyone: scan imports whose specifier ends with the file's stem.
      const segs = spec.slice("generic:".length).replace(/\.ts$/, "").split("/").filter((x) => x && x !== "index");
      const key = segs[segs.length - 1];
      const names = new Set();
      for (const [s, set] of scanImports()) {
        if (!s.startsWith(".")) continue;
        if (s.split("/").filter((x) => x && x !== "index").pop() === key) for (const n of set) names.add(n);
      }
      const base = pathToFileURL(join(here, "stubs", "any.mjs")).href;
      source = `import { any } from ${JSON.stringify(base)};\nexport default any(${JSON.stringify(spec)});\n` +
        [...names].filter((n) => /^[A-Za-z_$][\w$]*$/.test(n)).map((n) => `export const ${n} = any(${JSON.stringify(spec + "#" + n)});`).join("\n");
    } else {
      source = stubSource(spec);
    }
    return { format: "module", source, shortCircuit: true };
  }
  return nextLoad(url, context);
}
