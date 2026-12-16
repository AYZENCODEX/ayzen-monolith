// Stand-in for the JWT signer: a readable, deterministic "token" so tests can see what it was issued for.
export function issueOidcAccessToken({ userId, clientId, scopes }) {
  return { accessToken: `at:${userId}:${clientId}:${scopes.join("+")}`, tokenType: "Bearer", expiresIn: 3600, scope: scopes.join(" ") };
}
export const ACCESS_TOKEN_JWT_TYP = "at+jwt";
