/**
 * lib/session-mint.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * The one place that turns "this credential was just verified" into a login
 * token that is also a real, revocable account session.
 *
 * Moved verbatim out of routes/auth.ts so a non-auth route (the student invite
 * signup, which verifies an invite secret + a fresh password instead of an
 * OTP) can issue the exact same session shape instead of growing a second,
 * parallel token mint. Behaviour is unchanged for every existing caller: one
 * user_sessions row plus a JWT carrying sid/scopes/roles/stepUpAt.
 */

import type { Request } from "express";
import { createSession } from "./sessions";
import { signAuthToken } from "./jwt";
import { getClientIp } from "./login-security";
// Enforcement Roadmap Track H, Phase H14: resolves the real RBAC-derived
// `scopes`/`roles` a freshly-authenticated user's token should carry — see
// that file's header for why a resolution failure degrades to no scopes
// rather than failing the login itself.
import { resolveSessionScopes } from "./policy/rbac/session-scopes";

export async function mintSessionToken(user: { id: number; role: string }, req: Request): Promise<string> {
  const ip = getClientIp(req);
  const userAgent = (req.headers["user-agent"] as string) || null;
  const { jti } = await createSession({ userId: user.id, ip, userAgent });
  // Phase H14: every call to mintSessionToken is a genuine fresh-credential
  // event (password/OTP/OAuth/invite-password verified immediately above in
  // every caller) — so this is exactly where `stepUpAt` gets set to "now", and
  // where the user's current RBAC grants get resolved into the token's
  // `scopes`/`roles` claims.
  const { scopes, roles } = await resolveSessionScopes(user.id, user.role);
  return signAuthToken(user.id, user.role, { sid: jti, scopes, roles, stepUpAt: new Date().toISOString() });
}
