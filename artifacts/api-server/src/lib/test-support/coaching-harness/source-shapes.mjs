// Test-only: read the top-level keys of every `res.json({ ... })` object literal a route handler contains.
import { readFileSync } from "node:fs";
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
const cache = new Map();

function handlersOf(file, routesDir) {
  if (cache.has(file)) return cache.get(file);
  const src = strip(readFileSync(`${routesDir}/${file}.ts`, "utf8"));
  const re = /(?:^|\n)[ \t]*router\.(get|post|put|patch|delete)\(\s*"([^"]+)"/g;
  const hs = [];
  for (let m = re.exec(src); m; m = re.exec(src)) hs.push({ i: m.index, key: `${m[1].toUpperCase()} ${m[2]}` });
  const out = new Map();
  hs.forEach((h, k) => out.set(h.key, src.slice(h.i, hs[k + 1] ? hs[k + 1].i : src.length)));
  cache.set(file, out);
  return out;
}

/** Sorted union of the top-level keys of all `json({ ... })` literals in the handler, split into success-looking and error-looking. */
export function responseKeys(routesDir, file, method, path) {
  const seg = handlersOf(file, routesDir).get(`${method} ${path}`);
  if (!seg) throw new Error(`no handler source for ${file} ${method} ${path}`);
  const sets = [];
  for (let j = seg.indexOf("json({"); j !== -1; j = seg.indexOf("json({", j + 1)) {
    let d = 0, e = j + 5; const start = e;
    for (; e < seg.length; e++) { if (seg[e] === "{") d++; else if (seg[e] === "}") { d--; if (d === 0) break; } }
    const keys = []; let depth = 0, cur = "";
    for (const c of seg.slice(start + 1, e) + ",") {
      if ("([{".includes(c)) depth++; else if (")]}".includes(c)) depth--;
      if (c === "," && depth === 0) { const t = cur.trim(); const mm = !t.startsWith("...") && /^(\w+)\s*(:|$)/.exec(t); if (mm) keys.push(mm[1]); cur = ""; } else cur += c;
    }
    sets.push(keys);
  }
  const isError = (k) => k.length > 0 && k.every((x) => ["error", "code", "errors", "needsSetup", "solution"].includes(x));
  const success = [...new Set(sets.filter((k) => !isError(k)).flat())].sort();
  return { success, hasErrorShape: sets.some(isError) };
}
