// pages/coaching/admin-console.tsx - the Okass owner console at /admin.
//
// Visual layer: the approved v4 demo (flat green/charcoal, cream canvas, Academic
// tree). Data layer: unchanged. Every screen reads a real coaching endpoint through
// the existing hooks; nothing here fabricates a student, a batch or a number. Empty
// and failed requests say so instead of rendering a table that looks like "no data".
import { useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowLeft, Layers, Presentation } from "lucide-react";
import { AdminShell } from "@/components/coaching/okas/admin-shell";
import {
  Av,
  Btn,
  Chip,
  DueTag,
  Empty,
  ErrorNote,
  KV,
  Loading,
  Meter,
  PageHead,
  Panel,
  SearchField,
  Seg,
  Select,
  Stat,
  StatusTag,
  Tag,
  fmtBdt,
  fmtInt,
  fmtPct,
  initials,
  prettyPhone,
  shortDate,
} from "@/components/coaching/okas/admin-ui";
import { useBatches } from "@/lib/coaching-api";
import { useStudent, useStudents } from "@/lib/coaching-students-api";
import {
  useAdminOverview,
  useGuardianDetail,
  useGuardianDirectory,
  useOkasDashboard,
  useRoster,
  useStudent360,
  useTeacherStudents,
  useTeachers,
} from "@/lib/okas-api";
import { resolveOkasAdminView, type OkasAdminView } from "@/lib/okas-admin-nav";
import {
  AdminAccountsPage, AdminAnnouncementsPage, AdminAttendancePage, AdminAuditPage,
  AdminExamsPage, AdminExpensesPage, AdminFeesPage, AdminGuardianHierarchyPage,
  AdminOrdersPage, AdminPaymentsPage, AdminPerformancePage, AdminPlansPage,
  AdminRequestsPage, AdminRevenuePage, AdminRolesPage, AdminSettingsPage, AdminSmsPage,
  AdminStudentHierarchyPage, AdminSubscriptionsPage,
} from "@/pages/coaching/admin-pages";
import AdminPortal from "./admin-portal";

/* ============================ list pages ============================ */

function BatchListPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"active" | "archived">("active");
  const batches = useOkasDashboard(status);

  const rows = useMemo(() => {
    const all = batches.data?.batches ?? [];
    const term = q.trim().toLowerCase();
    if (!term) return all;
    return all.filter((b) =>
      [b.name, b.subject, b.classLevel, b.teacherName].some((v) => (v ?? "").toLowerCase().includes(term)),
    );
  }, [batches.data, q]);

  const totalStudents = rows.reduce((n, b) => n + b.studentCount, 0);
  const totalDue = rows.reduce((n, b) => n + b.dueBdt, 0);

  return (
    <>
      <PageHead
        title="Batch list"
        chips={[{ text: status === "active" ? "Active" : "Archived", tone: status === "active" ? "mint" : "tan" }]}
        sub="Every batch in this workspace, with its teacher, roster size and outstanding fees."
      />
      <div className="oax-stats">
        <Stat label="Batches" value={fmtInt(rows.length)} hint={status === "active" ? "running now" : "archived"} />
        <Stat label="Students enrolled" value={fmtInt(totalStudents)} hint="across these batches" />
        <Stat label="Fees outstanding" unit="BDT" value={fmtInt(totalDue)} hint="unpaid invoices" />
        <Stat
          label="Average batch size"
          value={rows.length ? fmtInt(Math.round(totalStudents / rows.length)) : "0"}
          hint="students per batch"
        />
      </div>
      <Panel
        title="Batches"
        sub={`${rows.length} shown`}
        actions={
          <>
            <Seg
              value={status}
              onChange={(v) => setStatus(v as "active" | "archived")}
              options={[
                { value: "active", label: "Active" },
                { value: "archived", label: "Archived" },
              ]}
            />
            <SearchField value={q} onChange={setQ} placeholder="Search batch, subject, teacher…" />
          </>
        }
      >
        {batches.isLoading ? <Loading rows={5} /> : null}
        {batches.error ? <ErrorNote error={batches.error} onRetry={() => batches.refetch()} /> : null}
        {batches.data && rows.length === 0 ? (
          <Empty title={q ? "No batch matches that search" : "No batches yet"}>
            {q ? "Try a shorter term." : "Create a batch in the teacher console first; it shows up here immediately."}
          </Empty>
        ) : null}
        {rows.length > 0 ? (
          <table className="oax-table">
            <thead>
              <tr>
                <th>Batch</th>
                <th>Teacher</th>
                <th>Schedule</th>
                <th className="oax-num">Students</th>
                <th className="oax-num">Monthly fee</th>
                <th className="oax-num">Due</th>
                <th>Next session</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className="oax-click" onClick={() => { window.location.href = `/admin/batches/${b.id}`; }}>
                  <td>
                    <div className="oax-cell-t">{b.name}</div>
                    <div className="oax-cell-s">
                      {[b.subject, b.classLevel].filter(Boolean).join(" · ") || "—"}
                    </div>
                  </td>
                  <td>{b.teacherName ?? <span className="oax-muted-cell">unassigned</span>}</td>
                  <td>
                    <div className="oax-cell-t">{b.classDays.join(", ") || "—"}</div>
                    <div className="oax-cell-s">{b.startTime && b.endTime ? `${b.startTime} – ${b.endTime}` : "—"}</div>
                  </td>
                  <td className="oax-num">
                    {fmtInt(b.studentCount)}
                    <span className="oax-cell-s"> / {fmtInt(b.capacity)}</span>
                  </td>
                  <td className="oax-num">{fmtBdt(b.monthlyFee)}</td>
                  <td className="oax-num">
                    <DueTag bdt={b.dueBdt} />
                  </td>
                  <td>{b.nextSessionDate ? shortDate(b.nextSessionDate) : <span className="oax-muted-cell">not scheduled</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Panel>
    </>
  );
}

function BatchDetailPage({ id }: { id: number }) {
  const batches = useBatches("active");
  const roster = useRoster(id);
  const [tab, setTab] = useState<"students" | "fees" | "attendance">("students");

  const batch = batches.data?.find((b) => b.id === id) ?? null;
  const data = roster.data;
  const students = data?.students ?? [];
  const due = students.reduce((n, s) => n + s.dueBdt, 0);
  const dueStudents = students.filter((s) => s.dueBdt > 0).length;
  const avgAbsence = students.length ? students.reduce((n, s) => n + s.absenceRatePct, 0) / students.length : 0;

  return (
    <AdminShell
      view={{ kind: "batch", id }}
      title={batch?.name ?? `Batch ${id}`}
      sub={batch ? `Showing only the students in ${batch.name}` : undefined}
      recordLabel={batch ? `${batch.name} · students` : `Batch ${id}`}
    >
      <PageHead
        title={batch?.name ?? `Batch ${id}`}
        chips={batch ? [{ text: batch.status, tone: batch.status === "active" ? "mint" : "tan" }] : []}
        sub={
          batch
            ? [batch.subject, batch.classLevel, `${batch.classDays.join(", ")} ${batch.startTime}–${batch.endTime}`, batch.location]
                .filter(Boolean)
                .join(" · ")
            : "Loading batch…"
        }
        actions={
          <Link href="/admin/batches" className="oax-btn" data-v="ghost">
            <ArrowLeft size={13} /> Batch list
          </Link>
        }
      />

      {batches.error || roster.error ? (
        <ErrorNote error={batches.error ?? roster.error} onRetry={() => { void batches.refetch(); void roster.refetch(); }} />
      ) : null}

      <div className="oax-stats">
        <Stat label="Students" value={fmtInt(batch?.enrolled ?? students.length)} hint={batch ? `capacity ${fmtInt(batch.capacity)}` : undefined} />
        <Stat label="Monthly fee" unit="BDT" value={fmtInt(batch?.monthlyFee ?? 0)} hint="per student" />
        <Stat label="Due in this batch" unit="BDT" value={fmtInt(due)} hint={`${dueStudents} student${dueStudents === 1 ? "" : "s"}`} />
        <Stat label="Avg absence" value={fmtPct(avgAbsence, 1)} hint="across the roster" />
      </div>

      <Panel
        title="Roster"
        sub={`${students.length} enrolled`}
        actions={
          <Seg
            value={tab}
            onChange={(v) => setTab(v as typeof tab)}
            options={[
              { value: "students", label: "Students" },
              { value: "fees", label: "Fees" },
              { value: "attendance", label: "Attendance" },
            ]}
          />
        }
      >
        {roster.isLoading ? <Loading rows={6} /> : null}
        {data && students.length === 0 ? <Empty title="No students in this batch yet">Enrol a student from the teacher console and the row appears here.</Empty> : null}
        {students.length > 0 ? (
          <table className="oax-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Guardian</th>
                <th>Joined</th>
                {tab === "fees" ? <th className="oax-num">Fee</th> : null}
                {tab === "attendance" ? <th>Absence</th> : null}
                {tab !== "attendance" ? <th className="oax-num">Due</th> : null}
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.enrollmentId} className="oax-click" onClick={() => { window.location.href = `/admin/students/${s.studentId}`; }}>
                  <td>
                    <div className="oax-who-cell">
                      <Av name={s.fullName} id={s.studentId} />
                      <span>
                        <span className="oax-cell-t">{s.fullName}</span>
                        <span className="oax-cell-s">{s.nickname ?? `#${s.studentId}`}</span>
                      </span>
                    </div>
                  </td>
                  <td>
                    {s.guardians.length ? (
                      <>
                        <div className="oax-cell-t">{s.guardians[0].name ?? "—"}</div>
                        <div className="oax-cell-s">{prettyPhone(s.guardians[0].phone)}</div>
                      </>
                    ) : (
                      <span className="oax-muted-cell">none</span>
                    )}
                  </td>
                  <td>{s.joinedAt ? shortDate(s.joinedAt) : "—"}</td>
                  {tab === "fees" ? <td className="oax-num">{fmtBdt(s.feeOverride)}</td> : null}
                  {tab === "attendance" ? (
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Meter pct={s.absenceRatePct} tone={s.absenceRatePct >= 25 ? "red" : undefined} />
                        <span className="oax-num">{fmtPct(s.absenceRatePct, 1)}</span>
                      </div>
                    </td>
                  ) : null}
                  {tab !== "attendance" ? (
                    <td className="oax-num">
                      <DueTag bdt={s.dueBdt} />
                    </td>
                  ) : null}
                  <td>
                    <StatusTag status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Panel>
    </AdminShell>
  );
}

function TeacherListPage() {
  const teachers = useTeachers();
  const batches = useOkasDashboard("active");
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const all = teachers.data?.teachers ?? [];
    const term = q.trim().toLowerCase();
    if (!term) return all;
    return all.filter((t) =>
      [t.fullName, t.subjects, t.phone, t.email].some((v) => (v ?? "").toLowerCase().includes(term)),
    );
  }, [teachers.data, q]);

  const byTeacher = useMemo(() => {
    const map = new Map<string, { batches: number; students: number }>();
    for (const b of batches.data?.batches ?? []) {
      const key = (b.teacherName ?? "").trim().toLowerCase();
      if (!key) continue;
      const cur = map.get(key) ?? { batches: 0, students: 0 };
      cur.batches += 1;
      cur.students += b.studentCount;
      map.set(key, cur);
    }
    return map;
  }, [batches.data]);

  return (
    <AdminShell view={{ kind: "teacher-list" }} title="Teacher list" sub="Teachers in this workspace and the batches each one runs.">
      <PageHead
        title="Teacher list"
        chips={[{ text: `${rows.length} teachers` }]}
        sub="Staff records, assigned batches and monthly payroll."
      />
      <div className="oax-stats">
        <Stat label="Teachers" value={fmtInt(rows.length)} hint="on the roster" />
        <Stat label="Active" value={fmtInt(rows.filter((t) => t.status === "active").length)} hint="currently teaching" />
        <Stat label="Monthly payroll" unit="BDT" value={fmtInt(teachers.data?.payroll ?? 0)} hint="sum of monthly pay" />
        <Stat label="Unassigned" value={fmtInt(rows.filter((t) => t.batches.length === 0).length)} hint="no batch yet" />
      </div>
      <Panel
        title="Teachers"
        sub={`${rows.length} shown`}
        actions={<SearchField value={q} onChange={setQ} placeholder="Search teacher, subject…" />}
      >
        {teachers.isLoading ? <Loading rows={4} /> : null}
        {teachers.error ? <ErrorNote error={teachers.error} onRetry={() => teachers.refetch()} /> : null}
        {teachers.data && rows.length === 0 ? <Empty title={q ? "No teacher matches that search" : "No teachers yet"}>Add a teacher in the teacher console; it appears here.</Empty> : null}
        {rows.length > 0 ? (
          <table className="oax-table">
            <thead>
              <tr>
                <th>Teacher</th>
                <th>Subjects</th>
                <th>Batches</th>
                <th className="oax-num">Students</th>
                <th className="oax-num">Monthly pay</th>
                <th>Joined</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const agg = byTeacher.get(t.fullName.trim().toLowerCase());
                return (
                  <tr key={t.id} className="oax-click" onClick={() => { window.location.href = `/admin/teachers/${t.id}`; }}>
                    <td>
                      <div className="oax-who-cell">
                        <Av name={t.fullName} id={t.id} />
                        <span>
                          <span className="oax-cell-t">{t.fullName}</span>
                          <span className="oax-cell-s">{t.phone ? prettyPhone(t.phone) : t.email ?? `#${t.id}`}</span>
                        </span>
                      </div>
                    </td>
                    <td>{t.subjects ?? <span className="oax-muted-cell">—</span>}</td>
                    <td>
                      {t.batches.length ? (
                        <span className="oax-tagset">
                          {t.batches.slice(0, 2).map((b) => (
                            <Tag key={b.id}>{b.name}</Tag>
                          ))}
                          {t.batches.length > 2 ? <Tag tone="soft">+{t.batches.length - 2}</Tag> : null}
                        </span>
                      ) : (
                        <span className="oax-muted-cell">none</span>
                      )}
                    </td>
                    <td className="oax-num">{fmtInt(agg?.students ?? 0)}</td>
                    <td className="oax-num">{fmtBdt(t.monthlyPay)}</td>
                    <td>{t.joinedOn ? shortDate(t.joinedOn) : "—"}</td>
                    <td>
                      <StatusTag status={t.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
      </Panel>
    </AdminShell>
  );
}

function TeacherDetailPage({ id }: { id: number }) {
  const detail = useTeacherStudents(id);
  const [tab, setTab] = useState<"students" | "batches">("students");
  const d = detail.data;
  const students = d?.students ?? [];

  return (
    <AdminShell
      view={{ kind: "teacher", id }}
      title={d?.teacher.fullName ?? `Teacher ${id}`}
      sub={d ? `Showing only the students taught by ${d.teacher.fullName}` : undefined}
      recordLabel={d ? `${d.teacher.fullName} · students` : `Teacher ${id}`}
    >
      <PageHead
        title={d?.teacher.fullName ?? `Teacher ${id}`}
        chips={d ? [{ text: d.teacher.status, tone: d.teacher.status === "active" ? "mint" : "tan" }] : []}
        sub={d ? [d.teacher.subjects, d.teacher.phone ? prettyPhone(d.teacher.phone) : null].filter(Boolean).join(" · ") : "Loading teacher…"}
        actions={
          <Link href="/admin/teachers" className="oax-btn" data-v="ghost">
            <ArrowLeft size={13} /> Teacher list
          </Link>
        }
      />
      {detail.error ? <ErrorNote error={detail.error} onRetry={() => detail.refetch()} /> : null}
      {detail.isLoading ? <Loading rows={4} /> : null}
      {d ? (
        <>
          <div className="oax-stats">
            <Stat label="Batches" value={fmtInt(d.totals.batches)} hint="assigned" />
            <Stat label="Students" value={fmtInt(d.totals.students)} hint="across those batches" />
            <Stat label="Fees due" unit="BDT" value={fmtInt(d.totals.dueBdt)} hint={`${d.totals.dueStudents} student${d.totals.dueStudents === 1 ? "" : "s"}`} />
            <Stat label="At risk" value={fmtInt(d.totals.atRisk)} hint="low attendance or marks" />
          </div>
          <Panel
            title={tab === "students" ? "Students" : "Batches"}
            sub={tab === "students" ? `${students.length} taught` : `${d.batches.length} assigned`}
            actions={
              <Seg
                value={tab}
                onChange={(v) => setTab(v as typeof tab)}
                options={[
                  { value: "students", label: "Students" },
                  { value: "batches", label: "Batches" },
                ]}
              />
            }
          >
            {tab === "students" ? (
              students.length === 0 ? (
                <Empty title="No students yet">This teacher has no batch roster yet, so there is nothing to list.</Empty>
              ) : (
                <table className="oax-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Batches</th>
                      <th>Absence</th>
                      <th>Test avg</th>
                      <th className="oax-num">Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((s) => (
                      <tr key={s.studentId} className="oax-click" onClick={() => { window.location.href = `/admin/students/${s.studentId}`; }}>
                        <td>
                          <div className="oax-who-cell">
                            <Av name={s.fullName} id={s.studentId} />
                            <span>
                              <span className="oax-cell-t">{s.fullName}</span>
                              <span className="oax-cell-s">{s.schoolCollege ?? `#${s.studentId}`}</span>
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className="oax-tagset">
                            {s.batches.map((b) => (
                              <Tag key={b.id}>{b.name}</Tag>
                            ))}
                          </span>
                        </td>
                        <td>{fmtPct(s.absenceRatePct, 1)}</td>
                        <td>{fmtPct(s.testPct, 0)}</td>
                        <td className="oax-num">
                          <DueTag bdt={s.dueBdt} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : d.batches.length === 0 ? (
              <Empty title="No batches assigned">Assign a batch in the teacher console to see its students here.</Empty>
            ) : (
              <table className="oax-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Subject</th>
                    <th className="oax-num">Students</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.batches.map((b) => (
                    <tr key={b.id} className="oax-click" onClick={() => { window.location.href = `/admin/batches/${b.id}`; }}>
                      <td>
                        <div className="oax-cell-t">{b.name}</div>
                        <div className="oax-cell-s">{b.classLevel ?? "—"}</div>
                      </td>
                      <td>{b.subject ?? "—"}</td>
                      <td className="oax-num">
                        {fmtInt(b.studentCount)} <span className="oax-cell-s">/ {fmtInt(b.capacity)}</span>
                      </td>
                      <td>
                        <StatusTag status={b.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </>
      ) : null}
    </AdminShell>
  );
}

const PAGE_SIZE = 25;

function StudentRows({
  enrolled,
  title,
  sub,
  view,
}: {
  enrolled: "active" | "any";
  title: string;
  sub: string;
  view: OkasAdminView;
}) {
  const search = useSearch();
  const initialQ = useMemo(() => new URLSearchParams(search).get("q") ?? "", [search]);
  const [q, setQ] = useState(initialQ);
  const [batchId, setBatchId] = useState<string>("");
  const [offset, setOffset] = useState(0);
  const batches = useOkasDashboard("active");
  const list = useStudents({ search: q.trim(), batchId: batchId ? Number(batchId) : null, enrolled, offset, limit: PAGE_SIZE });

  const rows = list.data?.students ?? [];
  const total = list.data?.total ?? 0;
  const due = rows.reduce((n, s) => n + s.dueBdt, 0);
  const overdue = rows.reduce((n, s) => n + s.overdueBdt, 0);

  const batchOptions = [{ value: "", label: "All batches" }, ...(batches.data?.batches ?? []).map((b) => ({ value: String(b.id), label: b.name }))];

  return (
    <AdminShell view={view} title={title} sub={sub}>
      <PageHead
        title={title}
        chips={[{ text: `${fmtInt(total)} students` }]}
        sub={sub}
        actions={
          <Link href="/admin/guardians" className="oax-btn" data-v="ghost">
            Guardians
          </Link>
        }
      />
      <div className="oax-stats">
        <Stat label="Students" value={fmtInt(total)} hint={enrolled === "active" ? "enrolled right now" : "all records"} />
        <Stat label="Fees due (page)" unit="BDT" value={fmtInt(due)} hint="unpaid on this page" />
        <Stat label="Overdue (page)" unit="BDT" value={fmtInt(overdue)} hint="past the due date" />
        <Stat label="Page" value={`${Math.floor(offset / PAGE_SIZE) + 1}`} hint={`${PAGE_SIZE} per page`} />
      </div>
      <Panel
        title={title}
        sub={`${rows.length} of ${fmtInt(total)} shown`}
        actions={
          <>
            <SearchField value={q} onChange={(v) => { setQ(v); setOffset(0); }} placeholder="Search name, school, guardian phone…" />
            <Select value={batchId} onChange={(v) => { setBatchId(v); setOffset(0); }} options={batchOptions} label="Batch" />
          </>
        }
        footer={
          total > PAGE_SIZE ? (
            <>
              <span className="oax-muted-cell">
                {fmtInt(Math.min(offset + 1, total))}–{fmtInt(Math.min(offset + rows.length, total))} of {fmtInt(total)}
              </span>
              <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
                <Btn disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))} variant="ghost">
                  Previous
                </Btn>
                <Btn disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)} variant="ghost">
                  Next
                </Btn>
              </span>
            </>
          ) : (
            <span className="oax-muted-cell">{fmtInt(total)} records</span>
          )
        }
      >
        {list.isLoading ? <Loading rows={6} /> : null}
        {list.error ? <ErrorNote error={list.error} onRetry={() => list.refetch()} /> : null}
        {list.data && rows.length === 0 ? (
          <Empty title={q ? "No student matches that search" : "No students here yet"}>
            {q ? "Try the guardian phone number or a shorter name." : "Students appear as soon as they are enrolled."}
          </Empty>
        ) : null}
        {rows.length > 0 ? (
          <table className="oax-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Batches</th>
                <th>Guardian</th>
                <th className="oax-num">Due</th>
                <th className="oax-num">Overdue</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="oax-click" onClick={() => { window.location.href = `/admin/students/${s.id}`; }}>
                  <td>
                    <div className="oax-who-cell">
                      <Av name={s.fullName} id={s.id} />
                      <span>
                        <span className="oax-cell-t">{s.fullName}</span>
                        <span className="oax-cell-s">{s.schoolCollege ?? `#${s.id}`}</span>
                      </span>
                    </div>
                  </td>
                  <td>
                    {s.batches.length ? (
                      <span className="oax-tagset">
                        {s.batches.slice(0, 2).map((b) => (
                          <Tag key={b.enrollmentId}>{b.batchName}</Tag>
                        ))}
                        {s.batches.length > 2 ? <Tag tone="soft">+{s.batches.length - 2}</Tag> : null}
                      </span>
                    ) : (
                      <span className="oax-muted-cell">no batch</span>
                    )}
                  </td>
                  <td>{s.guardianPhone ? prettyPhone(s.guardianPhone) : <span className="oax-muted-cell">none</span>}</td>
                  <td className="oax-num">
                    <DueTag bdt={s.dueBdt} />
                  </td>
                  <td className="oax-num">{s.overdueBdt ? fmtBdt(s.overdueBdt) : "—"}</td>
                  <td className="oax-num">
                    <Link href={`/admin/students/${s.id}`} className="oax-btn" data-v="ghost" data-size="sm" onClick={(e) => e.stopPropagation()}>
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Panel>
    </AdminShell>
  );
}

function GuardianListPage() {
  const dir = useGuardianDirectory();
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const all = dir.data?.guardians ?? [];
    const term = q.trim().toLowerCase();
    if (!term) return all;
    return all.filter(
      (g) =>
        (g.name ?? "").toLowerCase().includes(term) ||
        g.phone.includes(term) ||
        g.students.some((s) => s.fullName.toLowerCase().includes(term)),
    );
  }, [dir.data, q]);

  return (
    <AdminShell view={{ kind: "guardian-list" }} title="Guardian list" sub="Every guardian phone number on file, with the students it pays for.">
      <PageHead
        title="Guardian list"
        chips={[{ text: `${fmtInt(dir.data?.totals.guardians ?? 0)} guardians` }]}
        sub="Households, WhatsApp opt-in state and outstanding fees."
      />
      <div className="oax-stats">
        <Stat label="Guardians" value={fmtInt(dir.data?.totals.guardians ?? 0)} hint="distinct phone numbers" />
        <Stat label="With fees due" value={fmtInt(dir.data?.totals.withDue ?? 0)} hint="at least one unpaid invoice" />
        <Stat label="WhatsApp off" value={fmtInt(dir.data?.totals.whatsappOff ?? 0)} hint="no reminder reach" />
        <Stat label="Students without guardian" value={fmtInt(dir.data?.totals.withoutGuardian ?? 0)} hint="no phone on file" />
      </div>
      <Panel
        title="Guardians"
        sub={`${rows.length} shown`}
        actions={<SearchField value={q} onChange={setQ} placeholder="Search guardian, student, phone…" />}
      >
        {dir.isLoading ? <Loading rows={5} /> : null}
        {dir.error ? <ErrorNote error={dir.error} onRetry={() => dir.refetch()} /> : null}
        {dir.data && rows.length === 0 ? <Empty title={q ? "No guardian matches that search" : "No guardians yet"}>Guardians appear once a student has a guardian phone.</Empty> : null}
        {rows.length > 0 ? (
          <table className="oax-table">
            <thead>
              <tr>
                <th>Guardian</th>
                <th>Students</th>
                <th>WhatsApp</th>
                <th className="oax-num">Due</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((g) => (
                <tr key={g.phone} className="oax-click" onClick={() => { window.location.href = `/admin/guardians/${encodeURIComponent(g.phone)}`; }}>
                  <td>
                    <div className="oax-who-cell">
                      <Av name={g.name ?? g.phone} id={g.phone} />
                      <span>
                        <span className="oax-cell-t">{g.name ?? "Unnamed guardian"}</span>
                        <span className="oax-cell-s">
                          {prettyPhone(g.phone)}
                          {g.relation ? ` · ${g.relation}` : ""}
                        </span>
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="oax-tagset">
                      {g.students.map((s) => (
                        <Tag key={s.id}>{s.fullName}</Tag>
                      ))}
                    </span>
                  </td>
                  <td>{g.whatsappOptIn ? <Tag tone="mint">opt-in</Tag> : <span className="oax-muted-cell">off</span>}</td>
                  <td className="oax-num">
                    <DueTag bdt={g.dueBdt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Panel>
    </AdminShell>
  );
}

function StudentDetailPage({ id }: { id: number }) {
  const detail = useStudent(id);
  const full = useStudent360(id);
  const [tab, setTab] = useState<"overview" | "enrollments" | "guardians" | "money">("overview");
  const s = detail.data?.student;
  const f = full.data;

  return (
    <AdminShell
      view={{ kind: "student", id }}
      title={s?.fullName ?? `Student ${id}`}
      sub={s ? `Student record for ${s.fullName}` : undefined}
      recordLabel={s?.fullName ?? `Student ${id}`}
    >
      <PageHead
        title={s?.fullName ?? `Student ${id}`}
        chips={[{ text: `#${id}`, tone: "tan" }, ...(s?.curriculum ? [{ text: s.curriculum }] : [])]}
        sub={[s?.nickname, s?.schoolCollege].filter(Boolean).join(" · ") || "Loading student…"}
        actions={
          <Link href="/admin/students" className="oax-btn" data-v="ghost">
            <ArrowLeft size={13} /> Student list
          </Link>
        }
      />
      {detail.error ? <ErrorNote error={detail.error} onRetry={() => detail.refetch()} /> : null}
      {detail.isLoading ? <Loading rows={4} /> : null}
      {detail.data ? (
        <>
          <div className="oax-stats">
            <Stat label="Batches" value={fmtInt(detail.data.enrollments.filter((e) => e.status === "active").length)} hint="active enrolments" />
            <Stat label="Fees due" unit="BDT" value={fmtInt(f?.payment.dueBdt ?? 0)} hint={f?.payment.state === "paid" ? "settled" : "unpaid"} />
            <Stat label="Absence" value={fmtPct(f?.metrics.absenceRatePct, 1)} hint={`${fmtInt(f?.metrics.sessions ?? 0)} sessions`} />
            <Stat label="Test average" value={fmtPct(f?.metrics.testPerformancePct, 0)} hint={`${fmtInt(f?.metrics.testsCounted ?? 0)} tests`} />
          </div>
          <Panel
            title="Student"
            actions={
              <Seg
                value={tab}
                onChange={(v) => setTab(v as typeof tab)}
                options={[
                  { value: "overview", label: "Overview" },
                  { value: "enrollments", label: "Batches" },
                  { value: "guardians", label: "Guardians" },
                  { value: "money", label: "Money" },
                ]}
              />
            }
          >
            {tab === "overview" ? (
              <div className="oax-card-bd">
                <KV
                  rows={[
                    { k: "Full name", v: s?.fullName ?? "—" },
                    { k: "Nickname", v: s?.nickname ?? "—" },
                    { k: "School / college", v: s?.schoolCollege ?? "—" },
                    { k: "Curriculum", v: s?.curriculum ?? "—" },
                    { k: "Father", v: s?.fatherName ?? "—" },
                    { k: "Mother", v: s?.motherName ?? "—" },
                    { k: "Address", v: s?.address ?? "—" },
                    { k: "Residential address", v: s?.residentialAddress ?? "—" },
                  ]}
                />
              </div>
            ) : null}
            {tab === "enrollments" ? (
              detail.data.enrollments.length === 0 ? (
                <Empty title="No enrolments">This student has never been enrolled in a batch.</Empty>
              ) : (
                <table className="oax-table">
                  <thead>
                    <tr>
                      <th>Batch</th>
                      <th>Joined</th>
                      <th>Left</th>
                      <th className="oax-num">Fee</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.enrollments.map((e) => (
                      <tr key={e.id} className="oax-click" onClick={() => { window.location.href = `/admin/batches/${e.batchId}`; }}>
                        <td>
                          <div className="oax-cell-t">{e.batchName}</div>
                          <div className="oax-cell-s">{e.batchStatus}</div>
                        </td>
                        <td>{e.joinedAt ? shortDate(e.joinedAt) : "—"}</td>
                        <td>{e.leftAt ? shortDate(e.leftAt) : "—"}</td>
                        <td className="oax-num">{fmtBdt(e.feeOverride ?? e.monthlyFee)}</td>
                        <td>
                          <StatusTag status={e.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : null}
            {tab === "guardians" ? (
              detail.data.guardians.length === 0 ? (
                <Empty title="No guardian on file">Add a guardian phone in the teacher console.</Empty>
              ) : (
                <table className="oax-table">
                  <thead>
                    <tr>
                      <th>Guardian</th>
                      <th>Relation</th>
                      <th>WhatsApp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.guardians.map((g) => (
                      <tr key={g.id} className="oax-click" onClick={() => { window.location.href = `/admin/guardians/${encodeURIComponent(g.phone)}`; }}>
                        <td>
                          <div className="oax-cell-t">{g.name ?? "Unnamed guardian"}</div>
                          <div className="oax-cell-s">{prettyPhone(g.phone)}</div>
                        </td>
                        <td>{g.relation}</td>
                        <td>{g.whatsappOptIn ? <Tag tone="mint">opt-in</Tag> : <span className="oax-muted-cell">off</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : null}
            {tab === "money" ? (
              f ? (
                <table className="oax-table">
                  <thead>
                    <tr>
                      <th>Period</th>
                      <th>Batch</th>
                      <th className="oax-num">Amount</th>
                      <th>Due</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {f.invoices.length === 0 ? (
                      <tr>
                        <td colSpan={5}>
                          <span className="oax-muted-cell">No invoice for this student yet.</span>
                        </td>
                      </tr>
                    ) : (
                      f.invoices.map((i) => (
                        <tr key={i.id}>
                          <td>{i.period}</td>
                          <td>#{i.batchId}</td>
                          <td className="oax-num">{fmtBdt(i.amount)}</td>
                          <td>{i.dueAt ? shortDate(i.dueAt) : "—"}</td>
                          <td>
                            <StatusTag status={i.status} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                <Loading rows={3} />
              )
            ) : null}
          </Panel>
        </>
      ) : null}
    </AdminShell>
  );
}

function GuardianDetailPage({ phone }: { phone: string }) {
  const detail = useGuardianDetail(phone);
  const [tab, setTab] = useState<"students" | "payments">("students");
  const g = detail.data?.guardian;

  return (
    <AdminShell
      view={{ kind: "guardian", phone }}
      title={g?.name ?? "Guardian"}
      sub={g ? `Students linked to ${prettyPhone(g.phone)}` : undefined}
      recordLabel={g?.name ?? prettyPhone(phone)}
    >
      <PageHead
        title={g?.name ?? "Guardian"}
        chips={[{ text: g?.relation ?? "guardian", tone: "tan" }, ...(g?.whatsappOptIn ? [{ text: "WhatsApp opt-in" }] : [])]}
        sub={g ? prettyPhone(g.phone) : "Loading guardian…"}
        actions={
          <Link href="/admin/guardians" className="oax-btn" data-v="ghost">
            <ArrowLeft size={13} /> Guardian list
          </Link>
        }
      />
      {detail.error ? <ErrorNote error={detail.error} onRetry={() => detail.refetch()} /> : null}
      {detail.isLoading ? <Loading rows={4} /> : null}
      {detail.data ? (
        <>
          <div className="oax-stats">
            <Stat label="Linked students" value={fmtInt(detail.data.totals.students)} hint="under this phone" />
            <Stat label="Fees due" unit="BDT" value={fmtInt(detail.data.totals.dueBdt)} hint={`${detail.data.totals.dueStudents} student${detail.data.totals.dueStudents === 1 ? "" : "s"}`} />
            <Stat label="Avg absence" value={fmtPct(detail.data.totals.avgAbsencePct, 1)} hint="across linked students" />
            <Stat label="At risk" value={fmtInt(detail.data.totals.atRisk)} hint="low attendance or marks" />
          </div>
          <Panel
            title={tab === "students" ? "Linked students" : "Payments"}
            sub={tab === "students" ? `${detail.data.students.length} linked` : `${detail.data.payments.length} claimed`}
            actions={
              <Seg
                value={tab}
                onChange={(v) => setTab(v as typeof tab)}
                options={[
                  { value: "students", label: "Students" },
                  { value: "payments", label: "Payments" },
                ]}
              />
            }
          >
            {tab === "students" ? (
              detail.data.students.length === 0 ? (
                <Empty title="No linked students">This phone is not attached to a student record.</Empty>
              ) : (
                <table className="oax-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Batches</th>
                      <th>Relation</th>
                      <th>Absence</th>
                      <th className="oax-num">Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.students.map((s) => (
                      <tr key={s.studentId} className="oax-click" onClick={() => { window.location.href = `/admin/students/${s.studentId}`; }}>
                        <td>
                          <div className="oax-who-cell">
                            <Av name={s.fullName} id={s.studentId} />
                            <span>
                              <span className="oax-cell-t">{s.fullName}</span>
                              <span className="oax-cell-s">{s.schoolCollege ?? `#${s.studentId}`}</span>
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className="oax-tagset">
                            {s.batches.map((b) => (
                              <Tag key={b.id}>{b.name}</Tag>
                            ))}
                          </span>
                        </td>
                        <td>{s.relation}</td>
                        <td>{fmtPct(s.absenceRatePct, 1)}</td>
                        <td className="oax-num">
                          <DueTag bdt={s.dueBdt} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : detail.data.payments.length === 0 ? (
              <Empty title="No payments claimed">When this guardian sends a payment confirmation it shows up here.</Empty>
            ) : (
              <table className="oax-table">
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Student</th>
                    <th>Method</th>
                    <th className="oax-num">Amount</th>
                    <th>Claimed</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.data.payments.map((p) => (
                    <tr key={p.id}>
                      <td>{p.period}</td>
                      <td>#{p.studentId}</td>
                      <td>{p.method}</td>
                      <td className="oax-num">{fmtBdt(p.amount)}</td>
                      <td>{shortDate(p.claimedAt)}</td>
                      <td>
                        <StatusTag status={p.verifiedAt ? "verified" : p.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </>
      ) : null}
    </AdminShell>
  );
}

/* ============================ dispatcher ============================ */

function OverviewPage() {
  const overview = useAdminOverview(30);
  const dashboard = useOkasDashboard("active");
  const batches = dashboard.data?.batches ?? [];

  if (overview.isLoading) {
    return (
      <AdminShell view={{ kind: "overview" }} title="Overview">
        <Loading rows={5} />
      </AdminShell>
    );
  }
  if (overview.error) {
    return (
      <AdminShell view={{ kind: "overview" }} title="Overview">
        <ErrorNote error={overview.error} onRetry={() => overview.refetch()} />
      </AdminShell>
    );
  }
  const o = overview.data!;
  const absencePending = o.requests.absence.find((r) => r.status === "pending")?.n ?? 0;
  const backupPending = o.requests.backup.find((r) => r.status === "pending")?.n ?? 0;

  return (
    <AdminShell view={{ kind: "overview" }} title="Overview" sub="Last 30 days of this workspace, live from the coaching API.">
      <PageHead
        title="Overview"
        chips={[{ text: o.plan?.name ?? "no plan", tone: "tan" }]}
        sub={`${shortDate(o.window.from)} → ${shortDate(o.window.to)} · all amounts in BDT`}
        actions={
          <Link href="/admin/batches" className="oax-btn" data-v="primary">
            Batch list
          </Link>
        }
      />
      <div className="oax-stats">
        <Stat label="Students" value={fmtInt(o.students)} hint="on file" />
        <Stat label="Active enrolments" value={fmtInt(o.activeEnrollments)} hint="batch seats taken" />
        <Stat label="Collected" unit="BDT" value={fmtInt(o.payments.collectedBdt)} hint="in the window" />
        <Stat label="Outstanding" unit="BDT" value={fmtInt(o.payments.outstandingBdt)} hint={o.revenueNote} />
      </div>

      <div className="oax-split">
        <Panel title="Batches" sub={`${batches.length} active`} actions={<Link href="/admin/batches" className="oax-btn" data-v="ghost" data-size="sm">All batches</Link>}>
          {batches.length === 0 ? (
            <Empty title="No active batches">Create one in the teacher console.</Empty>
          ) : (
            <table className="oax-table">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th className="oax-num">Students</th>
                  <th className="oax-num">Due</th>
                </tr>
              </thead>
              <tbody>
                {batches.slice(0, 6).map((b) => (
                  <tr key={b.id} className="oax-click" onClick={() => { window.location.href = `/admin/batches/${b.id}`; }}>
                    <td>
                      <div className="oax-cell-t">{b.name}</div>
                      <div className="oax-cell-s">{b.teacherName ?? "unassigned"}</div>
                    </td>
                    <td className="oax-num">{fmtInt(b.studentCount)}</td>
                    <td className="oax-num">
                      <DueTag bdt={b.dueBdt} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Needs you" sub="requests waiting on the owner">
          <div className="oax-list">
            <Link href="/admin/students" className="oax-listrow">
              <Presentation size={14} />
              <span>Absence requests pending</span>
              <b>{fmtInt(absencePending)}</b>
            </Link>
            <Link href="/admin/students" className="oax-listrow">
              <Layers size={14} />
              <span>Backup class requests pending</span>
              <b>{fmtInt(backupPending)}</b>
            </Link>
            <Link href="/admin/money" className="oax-listrow">
              <span>Invoices by status</span>
              <b>{o.payments.byStatus.reduce((n, r) => n + r.n, 0)}</b>
            </Link>
            <Link href="/admin/support" className="oax-listrow">
              <span>Support for open</span>
              <b>{o.support.reduce((n, r) => n + (r.status === "open" ? r.n : 0), 0)}</b>
            </Link>
          </div>
          <div className="oax-card-ft">
            <span className="oax-muted-cell">Plan {o.plan?.name ?? "none"} · {o.plan?.studentLimit ? `${o.plan.studentLimit} student limit` : "no limit set"}</span>
          </div>
        </Panel>
      </div>

      <Panel title="Costs" sub="last 30 days" actions={<Link href="/admin/money" className="oax-btn" data-v="ghost" data-size="sm">Money</Link>}>
        <div className="oax-card-bd">
          <div className="oax-kpis">
            <div>
              <div className="oax-stat-label">Costs</div>
              <div className="oax-stat-value">{fmtInt(o.costs.totalBdt)}<small>BDT</small></div>
            </div>
            <div>
              <div className="oax-stat-label">Collected</div>
              <div className="oax-stat-value">{fmtInt(o.costs.collectedInWindowBdt)}<small>BDT</small></div>
            </div>
            <div>
              <div className="oax-stat-label">Net</div>
              <div className="oax-stat-value">{fmtInt(o.costs.netBdt)}<small>BDT</small></div>
            </div>
          </div>
          {o.costs.byCategory.length ? (
            <table className="oax-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th className="oax-num">Entries</th>
                  <th className="oax-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {o.costs.byCategory.map((c) => (
                  <tr key={c.category}>
                    <td>{c.category}</td>
                    <td className="oax-num">{fmtInt(c.n)}</td>
                    <td className="oax-num">{fmtBdt(c.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="No costs logged">Log a cost under Money to see it here.</Empty>
          )}
        </div>
      </Panel>
    </AdminShell>
  );
}

function MoneyPage() {
  return (
    <AdminShell view={{ kind: "money" }} title="Money" sub="Invoices, payments and costs for this workspace.">
      <AdminPortal initialTab="money" />
    </AdminShell>
  );
}

function SupportPage() {
  return (
    <AdminShell view={{ kind: "support" }} title="Support" sub="Tickets you opened with Okass support.">
      <AdminPortal initialTab="support" />
    </AdminShell>
  );
}

function UnknownPage() {
  return (
    <AdminShell view={{ kind: "unknown" }} title="Not found">
      <Empty title="Ei page nei" action={<Link href="/admin" className="oax-btn" data-v="primary">Back to overview</Link>}>
        The URL does not match any admin page, so nothing was rendered.
      </Empty>
    </AdminShell>
  );
}

export default function AdminConsole() {
  const [location] = useLocation();
  const view = resolveOkasAdminView(location);

  switch (view.kind) {
    case "overview":
      return <OverviewPage />;
    case "batch-list":
      return (
        <AdminShell view={view} title="Batch list" sub="Active and archived batches with roster size and dues.">
          <BatchListPage />
        </AdminShell>
      );
    case "batch":
      return <BatchDetailPage id={view.id} />;
    case "teacher-list":
      return <TeacherListPage />;
    case "teacher":
      return <TeacherDetailPage id={view.id} />;
    case "individual":
      return (
        <StudentRows
          enrolled="any"
          title="Individual"
          sub="Flat list of every student record, regardless of batch."
          view={view}
        />
      );
    case "student-list":
      return (
        <StudentRows
          enrolled="active"
          title="Student list"
          sub="Everyone enrolled right now, with batch, guardian and dues."
          view={view}
        />
      );
    case "student":
      return <StudentDetailPage id={view.id} />;
    case "guardian-list":
      return <GuardianListPage />;
    case "guardian":
      return <GuardianDetailPage phone={view.phone} />;
    case "money":
      return <MoneyPage />;
    case "support":
      return <SupportPage />;
    // Operations screens (demo pages 02-11, 21-29). Each one reads a live workspace-scoped
    // endpoint and owns its own empty/error state.
    case "accounts":
      return <AdminAccountsPage />;
    case "subscriptions":
      return <AdminSubscriptionsPage />;
    case "orders":
      return <AdminOrdersPage />;
    case "revenue":
      return <AdminRevenuePage />;
    case "expenses":
      return <AdminExpensesPage />;
    case "hierarchy-students":
      return <AdminStudentHierarchyPage />;
    case "hierarchy-guardians":
      return <AdminGuardianHierarchyPage />;
    case "performance":
      return <AdminPerformancePage />;
    case "attendance":
      return <AdminAttendancePage />;
    case "exams":
      return <AdminExamsPage />;
    case "fees":
      return <AdminFeesPage />;
    case "payments":
      return <AdminPaymentsPage />;
    case "plans":
      return <AdminPlansPage />;
    case "requests":
      return <AdminRequestsPage />;
    case "announcements":
      return <AdminAnnouncementsPage />;
    case "sms":
      return <AdminSmsPage />;
    case "settings":
      return <AdminSettingsPage />;
    case "audit":
      return <AdminAuditPage />;
    case "roles":
      return <AdminRolesPage />;
    default:
      return <UnknownPage />;
  }
}
