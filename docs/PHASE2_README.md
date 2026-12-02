# Coaching app: Phase 2 (syllabus, topics, daily target, Batch Progress)

Apply on top of the Phase 0 + 1A + 1B zip (`coaching-full-phase0-1b`). Copy this zip into the repo root (same paths).
Files marked **REPLACES** overwrite the Phase 1B version; everything else is new.

## New
- `migrations/135_coaching_syllabus.sql` — `coaching_batch_topics`, `coaching_class_sessions`
- `lib/db/src/schema/coaching-syllabus.ts`
- `packages/coaching-core/src/syllabus.mjs` + `test/syllabus.test.mjs` (pure rules: topic validation, bulk paste parser, class dates, progress vs schedule)
- `artifacts/api-server/src/lib/coaching-syllabus.ts`, `routes/coaching-syllabus.ts`
- `artifacts/ayzen/src/lib/coaching-syllabus-api.ts`, `components/coaching/syllabus-parts.tsx`
- `pages/coaching/batch-progress.tsx` (Batch Progress), `pages/coaching/batch-syllabus.tsx` (per-batch syllabus + today's class)

## REPLACES
- `packages/coaching-core/src/index.mjs` and `index.d.ts` (now export the syllabus module)
- `artifacts/ayzen/src/pages/coaching/page.tsx` (wires Batch Progress + Syllabus)
- `artifacts/ayzen/src/pages/coaching/batches.tsx` (adds a "Syllabus" button on each batch card)

## Edits to existing files (snippets in `wiring/*.phase2.append.txt`)
1. `lib/db/src/schema/index.ts` -> add `wiring/db-schema-index.phase2.append.txt` (1 line).
2. `artifacts/api-server/src/lib/schema-migrations.ts` -> paste `wiring/schema-migrations.phase2.append.txt` inside `MIGRATIONS`, after the 134 entries.
3. `artifacts/api-server/src/routes/index.ts` -> add `wiring/api-routes-index.phase2.append.txt` (1 import, 1 `router.use`).
4. `artifacts/ayzen/src/lib/route-config.tsx` -> add the one `/coaching/batches/syllabus/:id` route (`wiring/route-config.phase2.append.txt`).
5. `pnpm install`, `pnpm typecheck`, `pnpm --filter @ayzen/coaching-core test` (34 tests should pass).

## What it does
- **Syllabus per batch:** add topics one by one or paste a list (`Vectors | 3` = 3 planned classes), reorder (up/down), edit, mark done / reopen, delete. A topic that was already taught cannot be deleted.
- **Daily target:** for today or a later date pick the topic you plan to cover. After class: "Class taught" (topic, optional "topic finished", note) or "Cancel class". "Undo" puts a class back to planned.
- **Progress %:** weighted by planned classes. A done topic counts fully; otherwise classes actually taught (capped at planned).
- **Schedule comparison:** a topic starts on its planned start date, or on the first class day after the previous topic ends. The thin line on the bar is where the plan says you should be today; the badge says "N classes ahead / behind" (±5% band = on track). Topics with no date and nothing before them are "unscheduled" and left out of the pace comparison.
- **Batch Progress page** (`/coaching/batches/progress`): one card per active batch: % taught, plan %, topics done, classes left, next topic, today's class status.
- **Permissions:** viewing needs `batches.view` (owner + assistant). All changes need `syllabus.manage` (owner only, via the owner wildcard). Archived batches are read-only here.

## API
| Method + path | Purpose |
|---|---|
| `GET /api/coaching/batches/:id/syllabus` | topics, progress, today, recent/upcoming sessions (one call) |
| `GET /api/coaching/syllabus/overview` | Batch Progress page data |
| `POST /batches/:id/topics` · `/topics/bulk` · `/topics/reorder` | add, paste-add, reorder |
| `PATCH` / `DELETE /batches/:id/topics/:topicId` | edit / delete |
| `PUT /batches/:id/sessions/:date/target` | set today's (or a future) target |
| `POST /batches/:id/sessions/:date/held` · `/cancel` · `/reopen` | record, cancel, undo |

## Decisions worth knowing
- Dates are Bangladesh time (UTC+6). A class can be recorded for today or up to 120 days back; targets up to 60 days ahead.
- `class_sessions` is the table Phase 3 attendance will use (`session_id`), one row per batch per date.
- Topic limits: 200 per batch, 1-60 planned classes, bulk paste up to 100 lines, all-or-nothing (one bad line rejects the paste and names the line).
- Cancelled classes do not move the plan: if you cancel a class you really are one class behind, and the badge says so. Move a topic's planned start date to re-plan.
- Undo edge case: if you manually mark a topic done and the same topic was also finished in a class that you then undo, the topic goes back to in progress.
- Roadmap's `topic_mastery` (quiz/manual) is not in this phase: it is fed by tests in Phase 6 and shown in Phase 7.

## Not verified
Same as before: only the `coaching-core` tests were run (34 pass). New TS/TSX files were parse-checked only. No Postgres, no `pnpm install`, no browser here, so the SQL, the drizzle queries, the routes and the screens are untested on a real install. Expect small typecheck fixes. First things to click through: paste a syllabus, set a planned start date, mark today's class taught, undo it, reorder, delete a topic that was taught (should be refused).
