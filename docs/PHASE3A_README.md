# Coaching app: Phase 3A (daily attendance + guardian alert queue)

Apply on top of Phase 0-1B and Phase 2. Copy this zip into the repo root (same paths).
**3A scope:** take attendance (present / absent / late + minutes) and queue guardian alerts.
**3B (next):** Presence report page: who is absent, who is repeatedly late, per-student performance.

## New
- `migrations/136_coaching_attendance.sql` — `coaching_attendance`, `coaching_alert_queue`
- `lib/db/src/schema/coaching-attendance.ts`
- `packages/coaching-core/src/attendance.mjs` + `test/attendance.test.mjs`
- `artifacts/api-server/src/lib/coaching-batch-lock.ts`, `routes/coaching-presence.ts`
- `artifacts/ayzen/src/lib/coaching-presence-api.ts`, `pages/coaching/presence-today.tsx`, `pages/coaching/attendance-sheet.tsx`

## REPLACES (Phase 2 / 1B versions)
- `packages/coaching-core/src/index.mjs`, `index.d.ts` (export attendance)
- `artifacts/ayzen/src/pages/coaching/page.tsx` (wires Today + attendance sheet; keeps Phase 1-2 screens)
- `artifacts/api-server/src/routes/coaching-syllabus.ts` (only change: uses the shared `withBatch` from `coaching-batch-lock.ts`; behaviour unchanged)

## Edits to existing files (snippets in `wiring/*.phase3a.append.txt`)
1. `lib/db/src/schema/index.ts` -> add `db-schema-index.phase3a.append.txt`.
2. `artifacts/api-server/src/lib/schema-migrations.ts` -> paste `schema-migrations.phase3a.append.txt` inside `MIGRATIONS` after the 135 entries.
3. `artifacts/api-server/src/routes/index.ts` -> add `api-routes-index.phase3a.append.txt`.
4. `artifacts/ayzen/src/lib/route-config.tsx` -> add the `/coaching/presence/batch/:id` route.
5. `pnpm install`, `pnpm typecheck`, `pnpm --filter @ayzen/coaching-core test` (41 tests should pass).

## What works
- **Presence > Today** (`/coaching/presence`): every active batch, classes today first; "12 of 20 marked · 2 absent · 1 late"; "Take attendance".
- **Attendance sheet** (`/coaching/presence/batch/:id`): one row per student with Present / Absent / Late. Late shows minutes with quick chips (5 / 10 / 15 / 30). "Mark everyone else present" is the one-click path: tap the few absent / late students, then that button, then Save. Only changed marks are sent. A date picker covers today and the last 30 days (corrections / missed days).
- **Roster:** students enrolled on that date (joined on/before it, and still active or left on/after it). A student who already has a mark never disappears from the sheet.
- **Guardian alert queue:** marking absent / late adds a `pending` row; changing it to present (or absent <-> late) cancels the old pending one; flipping back re-opens it. Alerts already `sent` are never recalled. 3A only fills the queue; Phase 5 sends (resolves the guardian phone, checks `whatsapp_opt_in`, writes `message_log`).
- **Permissions:** owner and assistant can both take attendance (`presence.mark`) and view (`presence.view`). Archived batch = read-only. Cancelled class = attendance blocked (undo the cancellation on the syllabus page).
- Attendance does not change a class's taught/held status (that stays on the syllabus page). Saving attendance for a date with no class row creates a `planned` row in `coaching_class_sessions`, so Phase 2's "Class taught" works on the same row.

## API
| Method + path | Purpose |
|---|---|
| `GET /api/coaching/batches/:id/attendance?date=` | roster + marks + summary (default today) |
| `PUT /api/coaching/batches/:id/attendance/:date` | `{ records: [{ studentId, status, minutesLate? }] }`, atomic |
| `GET /api/coaching/presence/today` | Today page: per-batch counts + pending alert count |

## Not verified
Same as before: only the `coaching-core` tests ran (41 pass). New TS/TSX were parse-checked only; no Postgres, `pnpm install` or browser here. The upserts (`ON CONFLICT (session_id, student_id)`) rely on the unique index from migration 136, so run the migration before testing. Click-through: take attendance with a late student, save, change them to present (alert should become cancelled), try a cancelled class (should be blocked), pick a past date.
