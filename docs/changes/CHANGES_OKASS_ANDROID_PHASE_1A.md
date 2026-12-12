# OKASS Android — Phase 1A: access-token type separation (F1)

## Problem
An OIDC ID token and a back-channel logout token share the signing key, issuer and the claims `sub`/`aud`/`iss`/`iat`/`exp` with an access token, so `verifyOidcAccessToken()` accepted them and `getUserFromToken()` mapped them to a full user session.

## Change
- `lib/oidc-access-token.ts`: access tokens now carry JOSE header `typ: "at+jwt"` (RFC 9068). Exported `ACCESS_TOKEN_JWT_TYP`.
- `lib/oidc-access-token-verification.ts`: after signature, issuer and expiry verify, `typ` must be `at+jwt` or `application/at+jwt`; otherwise `reason: "wrong_token_type"`.
- `lib/auth-utils.ts`: comment only.
- `scripts/src/test-oidc-access-token-type.ts`: 14 tests (picked up by `oidc:test-suite`).

## Compatibility
Access tokens issued before deploy lack `typ` and are rejected; they expire within 60 minutes, so OIDC clients re-authenticate once. ID token and logout token issuance is unchanged, as is `id_token_hint` verification. No route, schema, migration or env change.

## Rollback
Revert the two `lib/` files; no data to undo.
