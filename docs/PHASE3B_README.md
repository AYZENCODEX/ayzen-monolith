# Coaching app: Phase 3B (Presence report)

Apply on top of Phase 0-3A. **3B scope:** the "Absent / Late + Performance" page: who is absent, who is repeatedly late, per-student performance.
No migration and no new table: it reads the 3A attendance marks.

## New
- `packages/coaching-core/src/dates.mjs`, `presence-report.mjs` + `test/presence-report.test.mjs`
- `artifacts/api-server/src/routes/coaching-presence-report.ts`
- `artifacts/ayzen/src/lib/coaching-presence-report-api.ts`, `pages/coaching/presence-report.tsx`

## REPLACES
`packages/coaching-core/src/index.mjs`, `index.d.ts`, `artifacts/ayzen/src/pages/coaching/page.tsx` (these also carry the 4A exports / pages).

## Wiring
`api-routes-index.phase4a.append.txt` (the report router is in it). The route `/coaching/presence/report` already exists in `route-config`.

## What works (Presence > Absent / Late + Performance, `/coaching/presence/report`)
- Filters: batch (all or one) and range: last 7 / 30 / 90 days, or a custom range (max 92 days, not in the future). Default: last 30 days, all batches.
- Summary: attendance %, classes with attendance, absent marks, late marks.
- **Absent & late:** one card per class day and batch, newest first: who was absent, who was late and for how many minutes. Names open the student.
- **Needs attention:** a student appears when late 3+ times, absent 3+ times, or attended under 75% of at least 4 marked classes. Each shows why.
- **All students:** attendance % bar, present / absent / late counts, average minutes late. Students needing attention come first.

## Rules worth knowing
- Attendance % counts **late as attended** (the student came).
- Only classes where attendance was taken count; cancelled classes are ignored. A student with no mark on a class is neither present nor absent there.
- Thresholds live in `REPORT_LIMITS` (`packages/coaching-core/src/presence-report.mjs`).
- Lists are capped (1,000 absent / late marks, 500 students); the page says when something was cut.

## API
`GET /api/coaching/presence/report?batchId=&from=YYYY-MM-DD&to=YYYY-MM-DD` — needs `presence.view` (owner and assistant).

## Not verified
Same as 3A: no Postgres, `pnpm install` or browser here. Click-through: take attendance with absent and late students on a few days, open the report, switch batch and range, open a student from the list, try a 120-day custom range (should show a message).
