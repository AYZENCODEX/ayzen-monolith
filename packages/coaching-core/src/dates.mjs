// Small shared date helper (Phase 3B / 4A). Pure: ISO "YYYY-MM-DD" in, number out.

/** Whole days from `fromIso` to `toIso` (positive when `toIso` is later). Both must be valid ISO dates. */
export function daysBetween(fromIso, toIso) {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}
