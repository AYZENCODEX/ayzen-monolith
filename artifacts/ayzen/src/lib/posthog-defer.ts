/**
 * Analytics boot scheduling, kept separate from `lib/posthog.ts` on purpose:
 * this module must not import posthog-js, otherwise importing it from the entry
 * would drag the ~110 KB gzip analytics bundle back onto the critical path.
 *
 * `lib/posthog.ts` is loaded through the lazy `load()` below, in an idle slot
 * after the first render.
 */

export interface PosthogIdleEnv {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => unknown;
  setTimeout?: (cb: () => void, ms: number) => unknown;
}

export type PosthogModuleLoader = () => Promise<{ initPosthog: () => void }>;

let scheduled = false;

/**
 * Loads and starts analytics *after* the first paint.
 *
 * posthog-js is ~110 KB gzip. Importing it inside the pre-render
 * `Promise.all([import("./App"), import("./lib/posthog"), ...])` made the
 * analytics bundle part of the render-blocking set: nothing painted until that
 * chunk had downloaded, even though no number on screen depends on it.
 *
 * Returns true when a (single) schedule was registered, false if one already was.
 */
export function schedulePosthogInit(
  load: PosthogModuleLoader,
  env: PosthogIdleEnv = globalThis as PosthogIdleEnv,
  idleTimeoutMs = 2000,
): boolean {
  if (scheduled) return false;
  scheduled = true;
  const run = () => {
    void load()
      .then((mod) => mod.initPosthog())
      .catch(() => {
        // Analytics must never break the app: offline, a content blocker, or a
        // stubbed request all end up here.
      });
  };
  if (typeof env.requestIdleCallback === "function") {
    env.requestIdleCallback(run, { timeout: idleTimeoutMs });
    return true;
  }
  const late = env.setTimeout ?? ((cb: () => void, ms: number) => setTimeout(cb, ms));
  late(run, Math.min(idleTimeoutMs, 1200));
  return true;
}

/** Test seam: lets a unit test drive the guard from a clean slate. */
export function resetPosthogScheduleForTests(): void {
  scheduled = false;
}
