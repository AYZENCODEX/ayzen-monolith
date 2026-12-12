// Stand-in for lib/auth-utils.ts: only what middlewares/auth.ts and the route files import at load time.
export function getTokenFromReq(req) {
  const h = req.headers?.authorization ?? req.headers?.Authorization;
  if (typeof h === "string" && /^Bearer\s+\S+/i.test(h)) return h.replace(/^Bearer\s+/i, "").trim();
  return req.cookies?.ayzen_token ?? null;
}
export const getUserFromToken = async () => null;
