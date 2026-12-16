// Stand-in: two registered public (PKCE-only) clients. Anything else is invalid_client.
export async function authenticateOidcTokenClient(clientId) {
  if (clientId === "okass-android" || clientId === "sylo") return { ok: true, client: { clientId } };
  return { ok: false, error: "invalid_client" };
}
export function hashClientSecret(s) { return `hash:${s}`; }
