# OKASS Android — API matrix (Phase 0)

Source-derived from the supplied ZIP on 2026-12-12. **No endpoint was called.** Every row has status **SOURCE** (read in code, not run). Anything not established is marked **UNVERIFIED**, including nested shapes written as a bare key name, `…` or `[]`.

## 1. URL composition

- `app.ts`: `app.use("/api", globalLimiter, moduleHostApiGuard, roleHostApiGate, apiKeyScopeGate, router)`.
- `routes/index.ts`: most coaching routers are mounted with no prefix and declare `/coaching/...` themselves. `coaching-gateway`, `-messages`, `-tests` and `-console` are mounted at `"/coaching"`.
- So the console summary is `/api/coaching/console/summary`, **not** `/api/console/summary` as the roadmap says.
- Production base host: UNVERIFIED (`.env.example` suggests `api.ayzen.tech`).

## 2. Auth column

- **E** = the route declares `requireAuth`.
- Formerly **I** (implicit): 29 routes had no `requireAuth` and relied on a pathless `router.use(requireAuth)` in `new-engines.ts` / `acie.ts` (finding F2). **Phase 1B gave all 29 their own `requireAuth` (now **E**) and scoped those two calls to `/new-engines` and `/acie`.** Every one of those 117 routes is now **E**; Phase 1D added one more (`/coaching/guardians/link/:id`), 118 in total.
- All routes except `/coaching/plans`, `/me`, `/workspace` then call `requireCoachingPermission`.
- "Who" comes from `packages/coaching-core/src/roles.mjs`. The Android app additionally admits only `role === "owner"`.

## 3. Conventions

| Topic | Finding |
|---|---|
| Auth header | `Authorization: Bearer <token>` (cookie fallback exists for web) |
| Errors | `{error, code?, solution?, errors?, needsSetup?}`; `code` is often absent. `errors` is a field map on validation failures |
| Auth errors | 401 `NO_TOKEN` / `INVALID_TOKEN`; 403 `FORBIDDEN`; 403 `WORKSPACE_PAUSED` on writes; 404 `needsSetup` when no workspace |
| Rate limits | global 600 / 15 min per IP (429 `RATE_LIMITED`) |
| Pagination | `limit`/`offset` + `total` on students, invoices, payment history. Guardians unbounded; due list capped at 2000, claims at 200 |
| Money | whole taka, integers |
| Business dates | `YYYY-MM-DD`, periods `YYYY-MM`. Most logic uses `todayInDhaka()` (UTC+6) |
| Timestamps | ISO-8601 strings in mapped DTOs; raw-SQL rows (history, etc.) UNVERIFIED format |
| Date caveat | console summary and revenue use SQL `current_date` / `now()`, i.e. the DB session time zone (UNVERIFIED), so they can differ from Dhaka near day/month boundaries |
| Idempotency keys | none. Protection is row locks, invoice state machine and unique indexes |

## 4. Core DTOs

- **Batch** (`coaching-batches.ts:14`): id, name, subject, classLevel, classDays, startTime, endTime, location, capacity, enrolled, monthlyFee, institutionType, institutionNames, plus further fields UNVERIFIED.
- **Student** (`coaching-students.ts:25`): id, fullName, nickname?, schoolCollege, curriculum, fatherName, motherName, address, residentialAddress, createdAt, updatedAt.
- **Guardian** (`coaching-students.ts:33`): id, name, phone, relation, whatsappOptIn, optedInAt?.
- **Invoice** (`coaching-payments.ts`, `invoiceDto`): id, number, period, batchId, batchName, studentId, fullName, nickname?, phone?, amount, dueAt, status (pending, claimed, paid, rejected, void), display, daysLate, paidAt?, claim?.
- **Console summary**: counts{students, activeBatches, newStudentsThisMonth}; money{openInvoices, duesTotal, overdueCount, collectedThisMonth, pendingClaims, pendingClaimsAmount}; attendance{marked, present, late, absent, presentPct?} (latest session date, **not** necessarily today); messages{queued, failed, sentLast7Days, skipped}; tests{thisMonth, averagePct?}; series[{day, collected, attendancePct?}]; absences[{id, name, nickname?, absences, marked}].

## 5. Coaching endpoints

### Workspace identity

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/plans` | E | membership optional | any signed-in user | — | {plans, overagePerStudentBdt} | `coaching.ts:12` |
| GET | `/api/coaching/me` | E | signed in | any signed-in user | — | {workspace:{id,name,planKey,status}, role, nav}; 404 {needsSetup:true} | `coaching.ts:20` |
| POST | `/api/coaching/workspace` | E | signed in | any signed-in user | body {name ≤120} | 201/200 {workspace:{id,name}, created} | `coaching.ts:35` |

### Console (dashboard)

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/console/summary` | E | console.view | owner + assistant | query days 7–60 (14) | {workspace, counts, money, attendance, messages, tests, series[], absences[]} — see §4 | `coaching-console.ts:16` |

### Batches

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/batches` | E | batches.view | owner + assistant | query status? | {batches: Batch[]} | `coaching-batches.ts:61` |
| GET | `/api/coaching/batches/:id` | E | batches.view | owner + assistant | — | {batch: Batch} | `coaching-batches.ts:76` |
| POST | `/api/coaching/batches` | E | batches.manage (write) | owner only | body {name, subject, classLevel, location?, classDays[], startTime HH:MM, endTime HH:MM, capacity, monthlyFee, institutionType, institutionNames[], curriculumType, curriculumValues[]} | 201 {batch: Batch} | `coaching-batches.ts:89` |
| PATCH | `/api/coaching/batches/:id` | E | batches.manage (write) | owner only | partial batch fields | {batch: Batch} | `coaching-batches.ts:111` |
| POST | `/api/coaching/batches/:id/archive` | E | batches.manage (write) | owner only | — | {batch: Batch}; 404; 409 duplicate name | `coaching-batches.ts:180` |
| POST | `/api/coaching/batches/:id/unarchive` | E | batches.manage (write) | owner only | — | {batch: Batch}; 404; 409 duplicate name | `coaching-batches.ts:181` |

### Students and enrollments

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/students` | E | students.view | owner + assistant | query search?, batchId?, enrolled=active\|any, limit ≤100 (50), offset | {total, limit, offset, students[]} (row includes dueBdt, overdueBdt) | `coaching-students.ts:53` |
| GET | `/api/coaching/students/:id` | E | students.view | owner + assistant | — | {student, guardians, enrollments} | `coaching-students.ts:116` |
| POST | `/api/coaching/students` | E | students.enroll (write) | owner + assistant | body {fullName, nickname, schoolCollege, curriculum, fatherName, motherName, address, residentialAddress, guardianName, guardianPhone, guardianRelation, batchId, feeOverride?} | 201 {student, enrollmentId} | `coaching-students.ts:143` |
| PATCH | `/api/coaching/students/:id` | E | students.enroll (write) | owner + assistant | body {fullName, nickname, schoolCollege, curriculum, fatherName, motherName, address, residentialAddress, guardianName, guardianPhone, guardianRelation} (full replace) | {student} | `coaching-students.ts:233` |
| POST | `/api/coaching/students/:id/enrollments` | E | students.enroll (write) | owner + assistant | body {batchId, feeOverride?} | 201 {enrollmentId} | `coaching-students.ts:267` |
| PATCH | `/api/coaching/enrollments/:id` | E | batches.manage (write) | owner only | body {feeOverride?, status?:"dropped"} | {enrollment:{id,status,feeOverride}} | `coaching-students.ts:295` |

### Attendance

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/batches/:id/attendance` | E | presence.view | owner + assistant | query date? | {batch, date, today, minDate, isClassDay, session, students, summary} | `coaching-presence.ts:59` |
| PUT | `/api/coaching/batches/:id/attendance/:date` | E | presence.mark (write) | owner + assistant | body {records:[{studentId,status,minutesLate}]} | {saved, unchanged}; 409 SESSION_CANCELLED | `coaching-presence.ts:105` |
| GET | `/api/coaching/presence/today` | E | presence.view | owner + assistant | — | {today, pendingAlerts, batches} | `coaching-presence.ts:175` |

### Presence report

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/presence/report` | E | presence.view | owner + assistant | query from?, to?, batchId? | {from, to, today, batchId, batches, summary, days, students, truncated} | `coaching-presence-report.ts:23` |

### Payments and invoices

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/payments/overview` | E | payments.view | owner only | query period=YYYY-MM | {today, period, currentPeriod, periods, dueDay, canGenerate, pendingClaims, totals, batches} | `coaching-payments.ts:104` |
| GET | `/api/coaching/payments/due` | E | payments.view | owner only | query scope, batchId?, q? | {today, scope, truncated, summary, invoices: Invoice[]} (cap 2000) | `coaching-payments.ts:139` |
| GET | `/api/coaching/invoices` | E | payments.view | owner only | query period, status, batchId?, q?, limit, offset | {today, period, total, limit, offset, summary, invoices: Invoice[]} | `coaching-payments.ts:168` |
| GET | `/api/coaching/payments/history` | E | payments.view | owner only | query status=all\|claimed\|verified\|rejected, method=all\|cash\|gateway, q, limit ≤100 (25), offset | {total, limit, offset, payments:[{id,method,amount,status,source,note,rejectReason,claimedAt,verifiedAt,invoiceId,period,studentId,fullName,batchName}]} | `coaching-payments.ts:214` |
| GET | `/api/coaching/payments/revenue` | E | payments.view | owner only | query months 1–24 (6) | {months, monthly:[{period,billed,collected}], methods:[{method,n,amount}], batches:[{id,name,collected,billed}]} | `coaching-payments.ts:242` |
| GET | `/api/coaching/payments/claims` | E | payments.verify | owner only | — | {today, claims:(Invoice+{paymentId,claimedAt,note,source})[]} (cap 200) | `coaching-payments.ts:283` |
| POST | `/api/coaching/payments/generate` | E | payments.verify (write) | owner only | body {period?: YYYY-MM, not future} | {period, created, …gaps} | `coaching-payments.ts:308` |
| POST | `/api/coaching/invoices` | E | payments.verify (write) | owner only | body {studentId,batchId,period?,amount,dueAt?} | {id}; 404; 409 duplicate | `coaching-payments.ts:320` |
| PUT | `/api/coaching/payments/settings` | E | payments.verify (write) | owner only | body {invoiceDueDay} | {dueDay} | `coaching-payments.ts:342` |
| POST | `/api/coaching/invoices/:id/claim` | E | payments.verify (write) | owner only | body {note?} | {invoice:{id,status,…}, paymentId} | `coaching-payments.ts:430` |
| POST | `/api/coaching/invoices/:id/mark-paid` | E | payments.verify (write) | owner only | body {note?} | {invoice:{id,status,amount,remaining}, paymentId, collected} | `coaching-payments.ts:448` |
| POST | `/api/coaching/invoices/:id/void` | E | payments.verify (write) | owner only | body {note?} | {invoice:{id,status}} | `coaching-payments.ts:469` |
| POST | `/api/coaching/payments/:id/confirm` | E | payments.verify (write) | owner only | — | {invoice:{id,status,amount,remaining}, paymentId}; 409 CLAIM_ALREADY_HANDLED | `coaching-payments.ts:530` |
| POST | `/api/coaching/payments/:id/reject` | E | payments.verify (write) | owner only | body {reason?} | {invoice, paymentId}; 409 | `coaching-payments.ts:535` |

### Invoice PDF and gateway

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/invoices/:id/pdf` | E | payments.view | owner only | — | binary PDF | `coaching-gateway.ts:64` |
| POST | `/api/coaching/invoices/:id/gateway-link` | E | payments.verify (write) | owner only | UNVERIFIED body | {url, ref, amount, provider} — paid provider, out of scope | `coaching-gateway.ts:112` |

### Operations: roster, guardians, teachers, requests, plans, owner admin

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/dashboard/batches` | E | batches.view | owner + assistant | query q | {today, batches} | `coaching-ops.ts:73` |
| GET | `/api/coaching/batches/:id/roster` | E | students.view | owner + assistant | — | {batch, students} | `coaching-ops.ts:144` |
| GET | `/api/coaching/students/:id/quick-view` | E | students.view | owner + assistant | — | {student, batches, metrics, payment, guardians} | `coaching-ops.ts:272` |
| GET | `/api/coaching/students/:id/full` | E | students.view | owner + assistant | query days | {student, batches, payments, progress, guardians, metrics, payment, invoices, tests, attendance} | `coaching-ops.ts:302` |
| POST | `/api/coaching/batches/merge/preview` | E | batches.merge | owner only | body {sourceBatchIds, targetBatchId} | {preview, target, sources, plan, nameByStudentId} | `coaching-ops.ts:380` |
| POST | `/api/coaching/batches/merge` | E | batches.merge (write) | owner only | body {archiveSources, confirm, sourceBatchIds, targetBatchId} | {merged, ...result} | `coaching-ops.ts:426` |
| POST | `/api/coaching/students/:id/migrate` | E | students.migrate (write) | owner only | query preview; body {fromBatchId, preview, targetBatchId} | {migrated, ...done} | `coaching-ops.ts:502` |
| GET | `/api/coaching/guardians` | E | guardian.view | owner + assistant | — (no pagination) | {guardians:[{linkId,phone,name,relation,whatsappOptIn,dueBdt,students[]}], withoutGuardian[], totals} (`linkId` added in 1D) | `coaching-ops.ts:589` |
| GET | `/api/coaching/guardians/:phone` | E | guardian.view | owner + assistant | — | {guardian, students, payments, totals} (phone in the path: web only, Android must not use it, F4) | `coaching-ops.ts` |
| GET | `/api/coaching/guardians/link/:id` | E | guardian.view | owner + assistant | `:id` = `linkId` from the list or `guardian.links[].id`; 400 invalid id, 404 not in this workspace | same as by-phone (**added in 1D, F4**) | `coaching-ops.ts` |
| GET | `/api/coaching/plans/tiers` | E | console.view | owner + assistant | — | {canAdjust (true only for a platform administrator), tiers} | `coaching-ops.ts:739` |
| PUT | `/api/coaching/plans/tiers/:key` | E | plans.manage (write) **and platform administrator** (403 `PLATFORM_ADMIN_ONLY` for an owner, **1D/F10**) | platform admin only; Android must not call | query status; body {priceBdt, studentLimit} | {override} | `coaching-ops.ts:784` |
| GET | `/api/coaching/absence-requests` | E | requests.view | owner + assistant | query studentId | {requests} | `coaching-ops.ts:839` |
| POST | `/api/coaching/absence-requests` | E | requests.create (write) | owner + assistant | body {batchId, fromDate, reason, studentId, toDate} | {request} | `coaching-ops.ts:864` |
| PATCH | `/api/coaching/absence-requests/:id` | E | requests.decide (write) | owner only | body {action, note} | {request} | `coaching-ops.ts:895` |
| GET | `/api/coaching/backup-requests` | E | requests.view | owner + assistant | — | {requests} | `coaching-ops.ts:919` |
| POST | `/api/coaching/backup-requests` | E | requests.create (write) | owner + assistant | body {batchId, missedDate, preferredDate, preferredTime, reason, studentId} | {request} | `coaching-ops.ts:939` |
| PATCH | `/api/coaching/backup-requests/:id` | E | requests.decide (write) | owner only | body {action, note, sessionId} | {request} | `coaching-ops.ts:971` |
| GET | `/api/coaching/admin/costs` | E | admin.view | owner only | query from, to | {costs, window} | `coaching-ops.ts:1046` |
| POST | `/api/coaching/admin/costs` | E | admin.view (write) | owner only | body {amount, category, incurredOn, note} | {id} | `coaching-ops.ts:1058` |
| DELETE | `/api/coaching/admin/costs/:id` | E | admin.view (write) | owner only | body {email, fullName, joinedOn, monthlyPay, note, phone, status, subjects} | {ok} | `coaching-ops.ts:1074` |
| GET | `/api/coaching/teachers` | E | admin.view | owner only | — | {teachers:[{id,fullName,phone,email,subjects,monthlyPay,joinedOn,status,note,batches[]}], payroll} | `coaching-ops.ts:1106` |
| POST | `/api/coaching/teachers` | E | admin.view (write) | owner only | body {fullName, phone?, email?, subjects?, monthlyPay?, joinedOn?, status?, note?} | 201 {id} | `coaching-ops.ts:1119` |
| PUT | `/api/coaching/teachers/:id` | E | admin.view (write) | owner only | same as create | {ok} | `coaching-ops.ts:1131` |
| DELETE | `/api/coaching/teachers/:id` | E | admin.view (write) | owner only | — | {ok} | `coaching-ops.ts:1147` |
| PUT | `/api/coaching/teachers/:id/batches` | E | admin.view (write) | owner only | body {batchIds[]} (replaces set) | {ok} | `coaching-ops.ts:1158` |
| GET | `/api/coaching/teachers/:id/students` | E | admin.view | owner only | — | {teacher, batches, students, totals} | `coaching-ops.ts:1176` |
| GET | `/api/coaching/admin/orders` | E | admin.view | owner only | — | {orders} | `coaching-ops.ts:1276` |
| POST | `/api/coaching/admin/orders` | E | subscription.manage (write) | owner only | body {amount, note, planKey, teacherId} | {id, duplicate} | `coaching-ops.ts:1287` |
| PATCH | `/api/coaching/admin/orders/:id` | E | billing.pay (write) | owner only | body {status} | {ok} | `coaching-ops.ts:1314` |
| GET | `/api/coaching/admin/overview` | E | admin.view | owner only | query from, to | {window, students, activeEnrollments, payments, attendance, requests, support, plan, costs, owner, revenueNote} | `coaching-ops.ts:1331` |
| GET | `/api/coaching/admin/support` | E | admin.view | owner only | query status | {tickets} | `coaching-ops.ts:1395` |
| POST | `/api/coaching/admin/support` | E | admin.view (write) | owner only | body {body, category, length, priority, subject} | {ticket} | `coaching-ops.ts:1409` |
| PATCH | `/api/coaching/admin/support/:id` | E | admin.support (write) | owner only | body {action, resolution} | {ticket} | `coaching-ops.ts:1425` |

### Discounts, expenses, templates, broadcast

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/discounts` | E | payments.view | owner only | — | {discounts} | `coaching-finance-comms.ts:19` |
| POST | `/api/coaching/discounts` | E | payments.verify (write) | owner only | UNVERIFIED | {id} | `coaching-finance-comms.ts:37` |
| POST | `/api/coaching/discounts/:id/active` | E | payments.verify (write) | owner only | UNVERIFIED | {ok} | `coaching-finance-comms.ts:61` |
| DELETE | `/api/coaching/discounts/:id` | E | payments.verify (write) | owner only | — | {ok} | `coaching-finance-comms.ts:71` |
| GET | `/api/coaching/expenses` | E | payments.view | owner only | query month | {month, total, payroll, byCategory, expenses} | `coaching-finance-comms.ts:82` |
| POST | `/api/coaching/expenses` | E | payments.verify (write) | owner only | UNVERIFIED | {id} | `coaching-finance-comms.ts:102` |
| DELETE | `/api/coaching/expenses/:id` | E | payments.verify (write) | owner only | — | {ok} | `coaching-finance-comms.ts:118` |
| GET | `/api/coaching/message-templates` | E | guardian.view | owner + assistant | — | {templates} | `coaching-finance-comms.ts:129` |
| POST | `/api/coaching/message-templates` | E | settings.manage (write) | owner only | body {length, trim} | {id} | `coaching-finance-comms.ts:136` |
| DELETE | `/api/coaching/message-templates/:id` | E | settings.manage (write) | owner only | — | {ok} | `coaching-finance-comms.ts:148` |
| POST | `/api/coaching/broadcast` | E | settings.manage (write) | owner only | body {length, replace, trim} | {recipients, queued, skipped} | `coaching-finance-comms.ts:160` |

### Subscription and bills

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/subscription` | E | subscription.manage | owner only | — | {plans, overagePerStudentBdt, planKey, plan, subscription, studentCount, quote, upgrade, nearLimit, canEnrollMore, lapsed, periodEnd, messages, bills} | `coaching-billing.ts:57` |
| POST | `/api/coaching/subscription` | E | subscription.manage (write) | owner only | body {planKey} | {subscription, changed, studentCount, quote} | `coaching-billing.ts:102` |
| GET | `/api/coaching/bills` | E | subscription.manage | owner only | — | {bills} | `coaching-billing.ts:159` |
| POST | `/api/coaching/bills/generate` | E | subscription.manage (write) | owner only | UNVERIFIED | {bill, created} | `coaching-billing.ts:169` |
| POST | `/api/coaching/bills/:id/pay` | E | subscription.manage (write) | owner only | body {note} | {bill} | `coaching-billing.ts:209` |

### Messaging

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/messages` | E | guardian.view | owner + assistant | query limit, q, status | {messages, counts, workspace, whatsapp} | `coaching-messages.ts:37` |
| POST | `/api/coaching/messages/:id/retry` | E | messaging.send (write) | owner only | UNVERIFIED | {ok, id} | `coaching-messages.ts:89` |
| POST | `/api/coaching/messages/run` | E | messaging.send (write) | owner only | UNVERIFIED | {ok, handled} | `coaching-messages.ts:107` |

### Privacy and audit

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/privacy/consents` | E | guardian.view | owner + assistant | — | {consents} | `coaching-privacy.ts:28` |
| POST | `/api/coaching/privacy/consents` | E | settings.manage (write) | owner only | body {guardianId, note, status} | {consent} | `coaching-privacy.ts:47` |
| GET | `/api/coaching/privacy/requests` | E | settings.manage | owner only | — | {requests} | `coaching-privacy.ts:88` |
| POST | `/api/coaching/privacy/requests` | E | settings.manage (write) | owner only | body {kind, note, studentId} | {request} | `coaching-privacy.ts:97` |
| POST | `/api/coaching/privacy/requests/:id/complete` | E | settings.manage (write) | owner only | body {note} | {request} | `coaching-privacy.ts:127` |
| GET | `/api/coaching/privacy/audit` | E | settings.manage | owner only | query limit | {entries} | `coaching-privacy.ts:157` |

### Tests (not in first-release roadmap)

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/tests` | E | students.view | owner + assistant | query batchId | {tests} | `coaching-tests.ts:58` |
| GET | `/api/coaching/tests/:id` | E | students.view | owner + assistant | — | {test, students} | `coaching-tests.ts:101` |
| POST | `/api/coaching/tests` | E | tests.enter (write) | owner + assistant | UNVERIFIED | {ok, id} | `coaching-tests.ts:157` |
| PATCH | `/api/coaching/tests/:id` | E | tests.enter (write) | owner + assistant | body {maxMarks, testDate, title, topicId} | {ok, id} | `coaching-tests.ts:189` |
| DELETE | `/api/coaching/tests/:id` | E | messaging.send (write) | owner only | — | {ok, id} | `coaching-tests.ts:225` |
| POST | `/api/coaching/tests/:id/marks` | E | tests.enter (write) | owner + assistant | body {marks} | {ok, saved, results} | `coaching-tests.ts:239` |
| POST | `/api/coaching/tests/:id/results/:studentId/file` | E | tests.enter (write) | owner + assistant | body {fileName, fileUrl} | {ok, id, fileUrl, fileName} | `coaching-tests.ts:337` |
| GET | `/api/coaching/students/:id/progress` | E | students.view | owner + assistant | — | {student, points, summary, mastery} | `coaching-tests.ts:363` |

### Notes (not in first-release roadmap)

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/notes` | E | notes.manage | owner + assistant | query batchId, q, studentId | {notes} | `coaching-notes.ts:32` |
| POST | `/api/coaching/notes` | E | notes.manage (write) | owner + assistant | body {batchId, body, pinned, studentId} | {note} | `coaching-notes.ts:53` |
| PATCH | `/api/coaching/notes/:id` | E | notes.manage (write) | owner + assistant | body {body, pinned} | {note} | `coaching-notes.ts:92` |
| DELETE | `/api/coaching/notes/:id` | E | notes.manage (write) | owner + assistant | — | {ok, id} | `coaching-notes.ts:129` |

### Syllabus (not in first-release roadmap)

| Method | Path | Auth | Permission | Who | Request | Success response | Evidence (`src/routes/`) |
|---|---|---|---|---|---|---|---|
| GET | `/api/coaching/batches/:id/syllabus` | E | batches.view | owner + assistant | — | {batch, topics, progress, today, sessions} | `coaching-syllabus.ts:64` |
| GET | `/api/coaching/syllabus/overview` | E | batches.view | owner + assistant | — | {today, batches} | `coaching-syllabus.ts:104` |
| POST | `/api/coaching/batches/:id/topics` | E | syllabus.manage (write) | owner only | UNVERIFIED | {topic} | `coaching-syllabus.ts:146` |
| POST | `/api/coaching/batches/:id/topics/bulk` | E | syllabus.manage (write) | owner only | body {defaultClasses, text} | {created} | `coaching-syllabus.ts:171` |
| POST | `/api/coaching/batches/:id/topics/reorder` | E | syllabus.manage (write) | owner only | UNVERIFIED | {ok} | `coaching-syllabus.ts:203` |
| PATCH | `/api/coaching/batches/:id/topics/:topicId` | E | syllabus.manage (write) | owner only | UNVERIFIED | {topic} | `coaching-syllabus.ts:230` |
| DELETE | `/api/coaching/batches/:id/topics/:topicId` | E | syllabus.manage (write) | owner only | — | {ok} | `coaching-syllabus.ts:259` |
| PUT | `/api/coaching/batches/:id/sessions/:date/target` | E | syllabus.manage (write) | owner only | body {note, topicId} | {session} | `coaching-syllabus.ts:319` |
| POST | `/api/coaching/batches/:id/sessions/:date/held` | E | syllabus.manage (write) | owner only | body {note, topicDone, topicId} | {session} | `coaching-syllabus.ts:354` |
| POST | `/api/coaching/batches/:id/sessions/:date/cancel` | E | syllabus.manage (write) | owner only | body {note} | {session} | `coaching-syllabus.ts:405` |
| POST | `/api/coaching/batches/:id/sessions/:date/reopen` | E | syllabus.manage (write) | owner only | UNVERIFIED | {session} | `coaching-syllabus.ts:436` |

## 6. Sign-in endpoints (bare origin, not under `/api`)

| Method | Path | Purpose | Notes | Evidence |
|---|---|---|---|---|
| GET | `/.well-known/openid-configuration` | discovery | public | `lib/oidc-discovery.ts` |
| GET | `/oidc/authorize` | code request | PKCE S256, state; login redirect; consent if not first-party | `routes/oidc-authorize.ts` |
| POST | `/oidc/token` | code → tokens | `authorization_code` only; public client (no secret) | `routes/oidc-token.ts` |
| POST | `/oidc/revoke` | revoke | request details UNVERIFIED | `routes/oidc-revoke.ts` |
| GET | `/oidc/logout` | RP-initiated logout | parameters UNVERIFIED | `routes/oidc-logout.ts` |
| POST | `/api/admin/oidc-clients` | register the Android client | `requireDev`; body {clientId, clientName, redirectUris[], postLogoutRedirectUris?, allowedScopes[]} | `routes/admin-oidc-clients.ts` |

Alternative first-party session flow (not selected): `POST /api/auth/login` → step-up → `POST /api/auth/login/step-up/verify` → `POST /api/auth/refresh` → `POST /api/auth/logout` (`routes/auth.ts`).

## 7. Public webhooks (not used by the app; reachable anonymously since Phase 1B)

`POST /api/webhooks/coaching/gateway` (HMAC, 503 if unconfigured), `GET|POST /api/webhooks/coaching/whatsapp` (verify token / HMAC, fail closed). Before 1B the pathless auth call was predicted to answer these with 401 to the provider; that is no longer the case. The other routes that became anonymously reachable are listed in the progress doc, "Phase 1B".

## 8. Web screen → endpoint map (`artifacts/ayzen/src/pages/coaching/`)

Paths are relative to `/api/coaching`. Extracted statically from imports of the web API clients, so it can over-list.

| Web screen | Endpoints |
|---|---|
| admin-portal | `/admin/costs` `/admin/costs/:id` `/admin/support` `/admin/support/:id` `/me` |
| admin | `/me` `/messages` `/payments` `/payments/due` `/payments/verify` `/students` |
| attendance-sheet | `/batches/:id/attendance/:id` `/me` |
| batch-create | `/batches` |
| batch-detail | `/batches/:id` `/batches/:id/roster` `/me` `/students/360/:id` `/students/new` |
| batch-edit | `/batches/:id` |
| batch-merge | `/batches` `/batches/:id/roster` `/batches/merge` `/batches/merge/preview` `/me` |
| batch-progress | `/syllabus/overview` |
| batch-syllabus | `/batches/:id/sessions/:id/cancel` `/batches/:id/sessions/:id/held` `/batches/:id/sessions/:id/reopen` `/batches/:id/sessions/:id/target` `/batches/:id/syllabus` `/batches/:id/topics` `/batches/:id/topics/:id` `/batches/:id/topics/bulk` `/batches/:id/topics/reorder` `/me` |
| batches | `/dashboard/batches` `/me` |
| calendar | `/batches` |
| connectors | `/console/summary` |
| console | `/batches` `/console/summary` `/presence/today` |
| developer-key | `/me` |
| discounts | `/batches` `/discounts` `/discounts/:id` `/discounts/:id/active` `/students` |
| due-list | `/batches` `/payments/due` `/payments/verify` |
| expenses | `/expenses` `/expenses/:id` |
| guardian-detail | `/guardians/:phone` |
| guardians | `/guardians` |
| inbox | `/console/summary` `/me` |
| invoices | `/batches` `/batches/:id/roster` `/invoices` `/payments/verify` |
| message-broadcast | `/batches` `/broadcast` `/message-templates` |
| message-log | `/messages/:id/retry` `/messages/run` |
| message-templates | `/message-templates` `/message-templates/:id` |
| mobile-attendance | `/batches` |
| notes | `/batches` `/notes` `/notes/:id` `/students` |
| payment-method | `/payments/settings` |
| payments-batch | `/payments/generate` `/payments/settings` |
| payments-history | `/payments/history` |
| payments-record | `/batches` `/invoices/:id/{claim,mark-paid,void}` `/payments/due` |
| payments-revenue | `/payments/revenue` |
| plan-tiers | `/plans/tiers` `/plans/tiers/:id` |
| presence-report | `/presence/report` |
| presence-today | `/presence/today` |
| privacy | `/privacy/audit` `/privacy/consents` `/privacy/requests` `/privacy/requests/:id/complete` `/students` |
| progress-report | `/batches` `/students` `/students/:id/progress` |
| requests | `/absence-requests` `/absence-requests/:id` `/backup-requests` `/backup-requests/:id` |
| security | `/me` `/privacy/audit` `/privacy/requests` |
| settings | `/me` `/payments/settings` |
| student-360 | `/me` `/students/:id/full` |
| student-detail | `/batches` `/enrollments/:id` `/me` `/students/:id` `/students/:id/enrollments` |
| student-edit | `/batches/new` `/students/:id` `/students/view/:id` |
| student-enroll | `/batches/new` `/me` `/students` `/students/view/:id` |
| students | `/batches` `/me` `/students` |
| subscription | `/bills/:id/pay` `/bills/generate` `/plans/tiers/:id` `/subscription` |
| teacher-detail | `/teachers` `/teachers/:id/students` |
| teachers | `/admin/orders` `/admin/orders/:id` `/dashboard/batches` `/teachers` `/teachers/:id` `/teachers/:id/batches` |
| test-entry | `/batches` `/tests` `/tests/:id` `/tests/:id/marks` |
| tests-results | `/batches` `/tests/:id` |
| tests-schedule | `/batches` |
| verify-requests | `/payments/:id/{confirm,reject}` `/payments/claims` |

## 6. Client allow-list (added in 1D, F7)

An OIDC access token is accepted on every `/api/coaching/*` route (except the two signature-authenticated webhooks) only if the client it was minted for is on `COACHING_OIDC_CLIENT_IDS` (comma separated; unset = `okass-android`). Otherwise: **403 `CLIENT_NOT_ALLOWED`**, before any query. Web sessions, API keys and legacy tokens are not affected. The check runs in `requireCoachingCaller` / `requireCoachingPermission` (`lib/coaching-access.ts`, policy in `lib/coaching-client-policy.ts`).

## 7. Token endpoint grants (1D-Y, F3)

`POST /oidc/token` (bare origin, form-encoded) supports `authorization_code` and, new, `refresh_token` (rotation: each use returns a new refresh token; reuse of a used token revokes that client's and user's refresh tokens). Logout: `POST /oidc/revoke` with the refresh token. Machine-readable contract of the Android endpoints: `docs/contracts/okass-android-api.v1.json`.
