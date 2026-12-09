# Okass 21-page demo: placement note

This folder is a **design reference**, not part of any shipped build.

- It is a standalone React 18 + Vite 5 app with fictional demo data (`src/data*.js`). It has its own `package.json` and `package-lock.json` and is **not** a member of the pnpm workspace (`pnpm-workspace.yaml` globs are `artifacts/*`, `apps/*`, `lib/*`, `lib/integrations/*`, `packages/*`, `services/*`, `scripts`), so root `pnpm install`, `build:modules` and the Render/Vercel builds are unaffected.
- `dist/` is gitignored at the repo root, so no build output is committed.
- The live Okas product lives in `artifacts/ayzen/src/pages/coaching/*` and `artifacts/ayzen/src/components/coaching/okas/*`, served as module `okas` (`deploy/modules/okas/vercel.json`), backed by real API + Postgres migrations `migrations/138_okas_module.sql` and `142`-`147`.
- Sibling precedent: `design/sylo-redesign/`.

## Run locally

```bash
cd design/okass-21-pages
npm install
npm run dev      # http://localhost:5173
npm run build    # vite build -> dist/
```

## Screens

`screens/` holds full-page 2x captures (2160px wide) plus two mobile captures; `screens/view/` holds 1440x900 viewport captures of the same routes.
