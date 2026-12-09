# Okass — Coaching Workspace (21-page premium demo)

A complete, self-contained React + Vite front end for the Okass coaching and class-management product (Bangladesh). Fictional demo data only.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build into dist/
npm run preview  # serve dist/ on http://localhost:4173
```

Built and smoke-tested with Vite 5 + React 18 + React Router 6. Every route below renders without console errors and is reachable from the sidebar (or from the portal / invite links).

## Design system

Seven shades, nothing else. Tints and neutrals are derived from these.

| token | hex | role |
|---|---|---|
| ink | `#0C1B16` | primary text, dark panels |
| forest | `#14513F` | brand surfaces, key buttons |
| emerald | `#2E8B6B` | active state, positive data |
| mint | `#E3F0E9` | soft fills, selected rows |
| sand | `#B98A56` | secondary accent, pending badges |
| cream | `#F7F5EF` | page background |
| white | `#FFFFFF` | cards |

Type: Inter for UI, Sora for display headings. Status colours are the only exception (`--danger`, `--warn`), used for overdue and absence states.

## Pages (24 routes, 21 admin/portal screens + 3 access screens)

Admin / coaching workspace (grouped left rail, collapsed groups expand with a chevron):

1. `/` Console — KPIs, collection trend, today's classes, decisions queue, quick actions
2. `/batches` Batches — batch cards with 3-dot menu (edit, duplicate, archive, share), seats/fees/attendance bars
3. `/batches/:id` Batch detail — header facts, tabs, roster, schedule, fee state
4. `/students` Students — list, filters, search, bulk actions
5. `/students/:id` Student detail — quick view plus full profile, attendance heatmap, fee ledger, guardian info
6. `/enrollment` Enrollment — 3-step flow (student, batch, fee) with review step
7. `/attendance` Attendance — default all-present roster, mark absent only, weekly heatmap, pre-absences
8. `/schedules` Schedules — weekly grid, room conflicts, backup class swaps
9. `/inbox` Inbox — threads, compose, unread badges
10. `/tests` Test progress — score trends, per-test breakdown, batch comparison
11. `/notes` Notes — class notes library, upload, share to batch
12. `/syllabus` Syllabus — chapter tracker per batch, completion states
13. `/payments` Payments — ledger, method donut, due this week, reminders
14. `/requests` Requests — pre-absence and backup-class requests, approve/decline
15. `/payment-methods` Payment methods — bKash/Nagad/bank/cash setup, default method
16. `/revenue` Revenue — revenue vs cost, mix donut, monthly ledger
17. `/plans` Plans — Lite / Go / Go+ / Go Premium / XP / XP+ / Hexa / Hexa+ (BDT flat, no multipliers)
18. `/admin` Admin portal — team roles, permissions, invites
19. `/security` Security — active sessions, device revoke, 2FA
20. `/developer` Developer key — API keys, scopes, rotation
21. `/connectors` Connector — bKash merchant, SMS, Google Calendar, webhook status

Student-facing and access:

22. `/portal` Student portal — attendance, fee status, syllabus progress, notices, backup class accept
23. `/invite` Invite-link signup — batch-locked one-use link, details form, OTP step
24. `/login` Sign in — split marketing/auth layout, trust points

## Structure

```
src/
  main.jsx          entry, router, stylesheet order
  App.jsx           route table
  shell.jsx         sidebar (grouped, collapsible), topbar, layout
  ui.jsx            PageHead, Card, Badge, Tabs, Modal, Field, Switch, toast
  charts.jsx        revenue chart, donut, line chart, heatmap, track list
  icons.jsx         inline SVG icon set
  styles.css        tokens, layout, sidebar, base components
  pages.css         page-level surfaces
  pages2.css        supplementary surfaces (portal, invite, login, stepper, switches)
  pages/            one file per route
  data*.js          fictional demo data
```

## Previews

`screens/` holds full-page captures of every route at 1440px wide, 2x scale. `screens/view/` holds 1440x900 viewport captures. Mobile drawer and portal were also checked at 390x844.

Regenerate previews (needs Playwright chromium):

```bash
node node_modules/vite/bin/vite.js build
python3 serve.py 4180 &
python3 smoke.py     # route smoke test + full-page screenshots
python3 gallery.py   # viewport screenshots
```

## Scope

Front-end demo only. No backend, no auth, no network calls; all data is fictional and labelled as such in the data files. Nothing is deployed.
