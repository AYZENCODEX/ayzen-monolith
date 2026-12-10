# Nexta: live wiring status and remaining full-app requirements

This document records exactly how much of the Nexta design (the 50-page
`nexta-frontend-designs` bundle) the monolith module renders against live
`/api/nexta/*` data today, and what is still missing. It exists so the next
increment is a known list of requirements instead of a guess.

Nothing in this file is implemented yet unless the table says **wired**. The
module deliberately registers only views it can actually render: a nav entry
whose path has no view is dropped by `artifacts/ayzen/src/pages/nexta/views.ts`
(`visibleNav`), so the sidebar never points at a dead route.

## Where Nexta stands after this PR

| Layer | Current state |
| --- | --- |
| Backend routes | 21 handlers in `artifacts/api-server/src/routes/nexta.ts` |
| Database | 8 tables in `lib/db/src/schema/nexta.ts` (`nexta_workspaces`, `nexta_people`, `nexta_leads`, `nexta_tasks`, `nexta_pow_logs`, `nexta_approvals`, `nexta_salary_rules`, `nexta_settings`), migration `migrations/148_nexta_module.sql` |
| Shared rules | `packages/nexta-core` (roles, portals, nav, task transitions, approval chains, salary math), consumed by both the router and the SPA |
| Frontend | one page (`artifacts/ayzen/src/pages/nexta/page.tsx`) + route registry (`views.ts`), 11 views bound to live endpoints |
| Reference app in the design bundle | 42 client pages, 28 route modules, 129 endpoints, 24 tables |

The 21 endpoints cover: `me`, `people` (list/create), `hierarchy`, `leads`
(list/create/status), `tasks` (list/create/move), `pow` (list/create/review),
`approvals` (list/create/decide), `salary` (list/rules), `analytics`, `settings`
(get/patch).

## Views wired today (11)

`/nexta` overview, `/nexta/people`, `/nexta/hierarchy`, `/nexta/leads`
(also serves the legacy `/nexta/pipeline`), `/nexta/tasks`, `/nexta/reports`,
`/nexta/pow`, `/nexta/approvals`, `/nexta/salary`, `/nexta/analytics`,
`/nexta/settings`.

`/nexta/hierarchy`, `/nexta/leads`, `/nexta/reports` and `/nexta/analytics` were
the four dead sidebar links after PR #64; they are routed now and each one reads
a real endpoint.

## Remaining requirements, by design page

Status legend: **wired** (live data, no further work), **partial** (an existing
view covers part of the page), **missing** (no view, and in most cases no
endpoint or table behind it).

### Auth and system pages

| Design page | Status | Needs |
| --- | --- | --- |
| 01 login | out of module scope | monolith `/login`, module auth already separate |
| 02 change password | missing | `POST /api/nexta/me/password`; monolith auth owns credentials, so this must delegate rather than store a second password |
| 03 403, 04 404 | missing | module-level error surfaces; currently the SPA router falls back to the overview |

### Intern portal

| Design page | Status | Needs |
| --- | --- | --- |
| 05 dashboard | partial (overview) | per-role dashboard blocks endpoint `GET /api/nexta/dashboard` |
| 06 users (my manager/team) | partial (hierarchy) | `GET /api/nexta/teams` |
| 07 tasks | wired | `GET/POST /api/nexta/tasks`, `POST /api/nexta/tasks/:id/move` |
| 08 reports | partial (reports view) | `daily_reports` table + `GET/POST /api/nexta/reports`, `POST /api/nexta/reports/:id/review` |
| 09 salary | partial (salary view) | `salary_entries` table (per-person computed rows are in memory today) |
| 10 profile | missing | `GET/PATCH /api/nexta/me/profile`, `profiles` table |
| 11 notifications | wired (inbox bell) | a full page still needs `GET /api/nexta/notifications?page=` paging |

### Manager portal

| Design page | Status | Needs |
| --- | --- | --- |
| 12 dashboard | partial (overview) | `GET /api/nexta/dashboard` |
| 13 interns | wired (people) | — |
| 14 hierarchy | wired | `GET /api/nexta/hierarchy` |
| 15 lead pool | wired (leads) | — |
| 16 lead import | missing | `lead_batches` + `lead_activities` tables, `POST /api/nexta/leads/import`, parse preview |
| 17 sales | missing | `sales` table + `GET/POST /api/nexta/sales` |
| 18 tasks | wired | — |
| 19 reports | partial | report review endpoint above |
| 20 notifications | wired (same inbox) | notifications endpoint above |

### HR portal

| Design page | Status | Needs |
| --- | --- | --- |
| 21 dashboard | partial | `GET /api/nexta/dashboard` |
| 22 people | wired | — |
| 23 hierarchy | wired | — |
| 24 seasons | missing | `seasons` + `sessions` tables, `GET/POST /api/nexta/seasons` |
| 25 reports | partial | report review endpoint |
| 26 red dots | missing | `dots` derived from `pow_logs`/`tasks`; needs an explicit `GET /api/nexta/dots` contract |
| 27 tasks | wired | — |
| 28 salary | partial (salary view) | `salary_entries`, payroll approval hand-off |

### Admin portal

| Design page | Status | Needs |
| --- | --- | --- |
| 29 dashboard | partial (overview) | `GET /api/nexta/dashboard` |
| 30 analytics | wired | `GET /api/nexta/analytics` |
| 31 approvals | wired | `GET/POST /api/nexta/approvals`, `POST /api/nexta/approvals/:id/decide` |
| 32 users | wired (people) | invite/disable endpoints on top of `POST /api/nexta/people` |
| 33 teams | missing | `teams` table + `GET/POST /api/nexta/teams` |
| 34 hierarchy | wired | — |
| 35 votes | missing | `votes` + `vote_ballots` tables, `GET/POST /api/nexta/votes`, ballot casting |
| 36 payroll | missing | `payroll_runs` + `salary_requirements` tables, `POST /api/nexta/payroll/run` |
| 37 green cases | missing | `cases` + `case_reviews` tables, `GET/POST /api/nexta/cases` |
| 38 proof of work | wired | — |
| 39 seasons | missing | seasons endpoints above |
| 40 settings | wired | `GET/PATCH /api/nexta/settings` |
| 41 notifications | wired (same inbox) | notifications endpoint above |

### Community manager and IT portals

| Design page | Status | Needs |
| --- | --- | --- |
| 42 CM dashboard | missing | `GET /api/nexta/dashboard` with a `cm` portal variant |
| 43 CM proof of work | partial (pow) | CM review queue filter |
| 44 CM community health | missing | aggregate endpoint over `tasks`, `daily_reports`, `pow_logs` |
| 45 CM team | missing | `teams` endpoint |
| 46-50 IT dashboard / interns / tasks / reports / pow | partial | IT is a portal over the same people/tasks/pow endpoints; needs the portal role in `nexta-core` and nav |

## Cross-cutting requirements

1. **Exports and uploads.** The reference app has `export.ts` and `uploads.ts`
   modules (CSV export of leads, salary and reports; avatar and attachment
   upload). Neither exists in the monolith module. Uploads must go through the
   monolith's existing storage layer, not a second bucket.
2. **Audit log.** `audit_log` and `approval_steps` are reference tables. The
   monolith has an approvals chain in `nexta_approvals.chain` (JSON) but no
   per-step audit rows.
3. **Notifications.** Done in this PR: `nexta_notifications` table, migration
   149, `GET /api/nexta/notifications` plus mark-read, and an inbox bell in the
   module top bar. Still missing: a full-page inbox with paging, and an
   email/push fan-out job (inbox rows are in-app only today).
4. **Per-role dashboards.** 8 of the 50 pages are role dashboards that differ
   only in the blocks they show. One `GET /api/nexta/dashboard` returning a
   `blocks[]` payload keyed by portal covers all of them.
5. **Payroll run.** Salary today is computed on read. A payroll run needs a
   persisted `payroll_runs` row and an approval step, otherwise the salary page
   can never show a closed period.
6. **Schema naming.** New module tables must keep the `nexta_` prefix so the
   module-isolation check (`pnpm check:module-isolation`) stays green.

## Suggested order of work

1. `GET /api/nexta/dashboard` with portal-keyed blocks (unblocks 8 pages).
2. `daily_reports` + report submission/review (unblocks 3 pages, and is what
   "reports" nav currently shows only in summary form).
3. `profiles` + `GET/PATCH /api/nexta/me/profile` (unblocks profile and
   change-password).
4. `teams`, then `sales`/`lead_batches` (manager flows).
5. `seasons`, `votes`, `cases`, `payroll_runs` (admin flows, each needs its own
   migration and approval wiring).
7. Exports and uploads last, on top of the monolith storage layer.

Each step is one migration + one route module + one view, and each view must
register in `views.ts` so the nav entry stops being hidden only when the page
can really render.
