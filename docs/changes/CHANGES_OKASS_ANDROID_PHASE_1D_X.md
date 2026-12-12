# OKASS Android — Phase 1D-X

- F7: OIDC access tokens are accepted on /api/coaching/* only for allow-listed clients (`COACHING_OIDC_CLIENT_IDS`, default `okass-android`); others get 403 CLIENT_NOT_ALLOWED.
- F10: changing a plan price or student limit needs a platform administrator (403 PLATFORM_ADMIN_ONLY for an owner).
- F4: `GET /api/coaching/guardians/link/:id`; the guardian list returns `linkId`.

Deploy notes: set COACHING_OIDC_CLIENT_IDS if more than one OIDC client should use the coaching API; the web plan-adjust control is hidden for owners.
Run: `pnpm --filter @workspace/api-server test:coaching-gates` (22 tests). API typecheck and DB suites are BLOCKED here.
