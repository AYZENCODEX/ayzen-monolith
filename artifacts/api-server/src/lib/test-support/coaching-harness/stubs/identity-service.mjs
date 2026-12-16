import { state } from "./state.mjs";
// Stand-in for lib/identity-service.ts: the bearer token IS the lookup key. No JWT, no database.
export async function authenticateAccessToken(token) {
  return state().tokens.get(token) ?? null;
}
