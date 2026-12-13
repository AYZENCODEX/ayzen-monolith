# OKASS Owner Android: sign-in setup (owner actions)

Part 3A signs in with the AYZEN OIDC server: Authorization Code + PKCE (S256), a public client, in the system browser. The app has no client secret. These steps need someone with admin access to the AYZEN server. Until they are done, a real sign-in cannot complete.

## 1. Confirm the issuer URL (prod)

The app reads `<issuer>/.well-known/openid-configuration`, so the issuer must be the URL the server reports as `issuer`. On the server that is `AYZEN_OIDC_ISSUER`, or `APP_URL` when it is unset.

- The prod build uses `https://api.ayzen.tech` (provisional) from `okass.prodIssuerUrl`.
- If the real issuer is another host, build with `-Pokass.prodIssuerUrl=https://<issuer>` or change the default in `okass-android/app/build.gradle.kts`.
- Staging and prod builds refuse to sign in if the server reports a different issuer than the one they were built for.

## 2. Register the client `okass-android`

`POST /api/admin/oidc-clients` (admin or dev access). The server creates it as a public, approved, first-party client.

```json
{
  "clientId": "okass-android",
  "clientName": "OKASS Owner (Android)",
  "redirectUris": [
    "tech.ayzen.okass:/oauth2redirect",
    "tech.ayzen.okass.dev:/oauth2redirect",
    "tech.ayzen.okass.staging:/oauth2redirect"
  ],
  "allowedScopes": ["openid", "profile", "email"]
}
```

- The redirect URIs must match the app **exactly**. Each build uses its application ID as the scheme (`tech.ayzen.okass` for prod, `.dev` and `.staging` suffixes for the others). Register only the ones you will use.
- These URIs and the application ID are provisional. If you change the application ID, the redirect URI changes with it.
- Custom schemes are accepted by this admin endpoint, but not by dynamic registration (`/oidc/register`).

## 3. Allow the client on the coaching API

`COACHING_OIDC_CLIENT_IDS` on the server must include `okass-android`. When it is unset or empty, `okass-android` is the only allowed client. Set it only if other clients also need `/api/coaching/*`.

## 4. Server deploy

Phase 1's changes must be deployed first: ID and logout tokens rejected as access tokens, the allow-list, and the `refresh_token` grant. The sign-in itself works without the refresh grant, but the app cannot stay signed in past one hour until Part 3B uses it.

## 5. Dev builds

- Run the server on port 3000. Set `AYZEN_OIDC_ISSUER=http://localhost:3000` or leave it to the default `APP_URL` for local development.
- Run `adb reverse tcp:3000 tcp:3000` so the emulator or phone reaches the server as `localhost`.
- The browser lands on the AYZEN web login page. The web app must be reachable from the device for that step.
- To use another port or host: `-Pokass.devIssuerUrl=http://localhost:5000`. Plain HTTP is accepted for `localhost` and `10.0.2.2` in dev builds only.

## What "done" looks like

A real owner account opens the app, taps **Sign in with AYZEN**, signs in in the browser, returns to the app, and sees the owner console placeholder. The app holds the tokens in memory only; nothing is stored until Part 3B.
