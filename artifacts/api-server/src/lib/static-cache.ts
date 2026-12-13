/**
 * Cache-Control for the SPA's static files.
 *
 * Vite emits content-hashed files under /assets (index-<hash>.js, App-<hash>.css).
 * Those are immutable by construction, but express.static's default is
 * `public, max-age=0, must-revalidate`, so every repeat visit re-requested every
 * chunk (~395 files in this build) and paid a conditional round trip per file.
 * Hashed assets get a year + immutable; the shell (index.html) and anything
 * unhashed must stay revalidate-first so a deploy is picked up immediately.
 */
const HASHED = /[-.][A-Za-z0-9_-]{6,}\.[A-Za-z0-9]+$/;
const IMMUTABLE = /(^|\/)assets\//;

export function staticAssetCacheControl(filePath: string): string {
  const clean = filePath.split("?")[0];
  const base = clean.split("/").pop() ?? "";
  if (/\.html?$/i.test(base)) return "public, max-age=0, must-revalidate";
  if (IMMUTABLE.test(clean) || HASHED.test(base)) return "public, max-age=31536000, immutable";
  return "public, max-age=3600";
}
