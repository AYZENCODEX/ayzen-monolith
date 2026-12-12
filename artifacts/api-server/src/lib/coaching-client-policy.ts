/**
 * OKASS Android Phase 1D (F7, F10) — who may call the coaching API.
 *
 * F7: an OIDC access token is minted for ONE client (`aud` → `AuthUser.oidcClientId`). Any approved OIDC client
 * (for example another AYZEN product) could present its token to /api/coaching/*, where only the web session, an API
 * key or the OKASS Android client were meant to be accepted. Coaching routes therefore accept an OIDC token only when its
 * client id is on an allow-list. Web sessions, API keys and legacy tokens are not affected.
 *
 * Allow-list: env COACHING_OIDC_CLIENT_IDS (comma separated). Unset or empty means `okass-android` only.
 *
 * F10: changing a workspace's plan price or student limit is a platform-admin action, not an owner action.
 */
export const DEFAULT_COACHING_OIDC_CLIENT_IDS: readonly string[] = ["okass-android"];

export function coachingOidcClientIds(env: Record<string, string | undefined> = process.env): ReadonlySet<string> {
  const raw = (env.COACHING_OIDC_CLIENT_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(raw.length ? raw : DEFAULT_COACHING_OIDC_CLIENT_IDS);
}

/** True when this caller may use /api/coaching/*. Only OIDC access tokens are restricted. */
export function isCoachingClientAllowed(
  user: { authType?: string; oidcClientId?: string },
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (user.authType !== "oidc") return true;
  const id = user.oidcClientId;
  return typeof id === "string" && id.length > 0 && coachingOidcClientIds(env).has(id);
}

/** The platform (site-wide) administrator, as opposed to a workspace owner. */
export function isPlatformAdmin(user: { role?: string } | null | undefined): boolean {
  return user?.role === "admin";
}
