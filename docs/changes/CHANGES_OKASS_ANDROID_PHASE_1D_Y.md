# OKASS Android — Phase 1D-Y

- F3: `grant_type=refresh_token` on POST /oidc/token with rotation and reuse detection; discovery advertises it.
- F5: audit entries for payments, invoices, students, enrollments and batches (ids only).
- docs/contracts/okass-android-api.v1.json: versioned contract for the Android v1 endpoints, tested against the route code.
- Fix: tests route used the UTC date as "today" (rejected today's test between 00:00 and 06:00 Dhaka time).

Deploy notes: clients that parse /.well-known/openid-configuration will now see refresh_token in grant_types_supported.
Run: `pnpm --filter @workspace/api-server test:coaching-gates` (46 tests). Typecheck and DB suites are BLOCKED here.
