// pages/coaching/admin-console.tsx - the Okass owner console at /admin.
//
// One dispatcher + the six specced screens. Every screen reads a real coaching
// endpoint through the existing hooks (lib/coaching-*.ts, lib/okas-api.ts); nothing
// here fabricates a student, a batch or a number. When the API has no rows the page
// says so, when a request is in flight it shows a loading state, and when a request
// fails it shows the error instead of an empty table that looks like "no students".
//
// API isolation: the four data adapters at the top of this file are the only place
// that knows endpoint shapes. Swapping a hook for a different transport later means
// touching those adapters and nothing else.
import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { AdminShell } from "@/components/coaching/okas/admin-shell";
import { Av, Empty, ErrorNote, Loading, PageHead, prettyPhone } from "@/components/coaching/okas/ui";
import { useBatches } from "@/lib/coaching-api";
import { useStudent, useStudents } from "@/lib/coaching-students-api";
import {
  useGuardianDetail,
  useGuardianDirectory,
  useRoster,
  useTeacherStudents,
  useTeachers,
} from "@/lib/okas-api";
import { resolveOkasAdminView } from "@/lib/okas-admin-nav";
import type { OkasAdminTab } from "@/lib/okas-admin";
import AdminPortal from "./admin-portal";

/* ---------- palette + shared row styles (flat, no gradients) ---------- */
const C = {
  ink: "#0C1F19",
  body: "#3C4A43",
  mute: "#6E8C80",
  line: "#E4E2DA",
  green: "#14513F",
  greenSoft: "#EAF1EC",
  card: "#FFFFFF",
  warn: "#8A4B12",
  danger: "#8C2F2F",
};

const cardStyle: React.CSSProperties = {
  background: C.card,
  border: `1px solid ${C.line}`,
  borderRadius: 12,
  overflow: "hidden",
};

const thStyle: React.CSSProperties = {
  textAlign: "left",
  fontSize: 10,
  letterSpacing: ".08em",
  textTransform: "uppercase",
  color: C.mute,
  fontWeight: 600,
  padding: "10px 14px",
  borderBottom: `1px solid ${C.line}`,
  background: "#FBFBF8",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "11px 14px",
  borderBottom: `1px solid ${C.line}`,
  fontSize: 12.5,
  color: C.body,
  verticalAlign: "middle",
};

const rowStyle: React.CSSProperties = { display: "grid", alignItems: "center", gap: 12 };

function Bdt({ v }: { v: number | null | undefined }) {
  if (v == null) return <span style={{ color: C.mute }}>—</span>;
  return <span style={{ fontVariantNumeric: "tabular-nums" }}>৳{v.toLocaleString("en-IN")}</span>;
}

function Tag({ children, tone = "soft" }: { children: React.ReactNode; tone?: "soft" | "warn" | "danger" | "green" }) {
  const map = {
    soft: { bg: "#F2F4F1", fg: C.body, bd: C.line },
    green: { bg: C.greenSoft, fg: C.green, bd: "#CFE0D5" },
    warn: { bg: "#FBF1E6", fg: C.warn, bd: "#EEDCC6" },
    danger: { bg: "#FBEDED", fg: C.danger, bd: "#EFD2D2" },
  }[tone];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        background: map.bg,
        color: map.fg,
        border: `1px solid ${map.bd}`,
        borderRadius: 999,
        padding: "2px 8px",
        fontSize: 10.5,
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

function Kpi({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div style={{ ...cardStyle, padding: "12px 14px" }}>
      <div style={{ fontSize: 10, letterSpacing: ".08em", textTransform: "uppercase", color: C.mute, fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 650, color: C.ink, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {hint ? <div style={{ fontSize: 10.5, color: C.mute, marginTop: 2 }}>{hint}</div> : null}
    </div>
  );
}

function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href}>
      <a style={{ fontSize: 11, color: C.green, fontWeight: 600, textDecoration: "none" }}>‹ {children}</a>
    </Link>
  );
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        width: "100%",
        maxWidth: 320,
        padding: "9px 12px",
        borderRadius: 9,
        border: `1px solid ${C.line}`,
        background: "#fff",
        fontSize: 12.5,
        color: C.ink,
        outline: "none",
      }}
    />
  );
}

/* ---------- adapters: the only place that knows an endpoint's row shape ---------- */

type BatchLite = {
  id: number;
  name: string;
  subject?: string | null;
  classLevel?: string | null;
  capacity?: number;
  enrolled?: number;
  status?: string;
};

function useBatchRows() {
  const q = useBatches("active");
  const rows = useMemo(() => ((q.data ?? []) as unknown as BatchLite[]), [q.data]);
  return { ...q, rows };
}

type GuardianLite = {
  phone: string;
  name?: string | null;
  relation?: string | null;
  students?: number;
  studentCount?: number;
  dueBdt?: number;
  whatsappOptIn?: boolean;
};

function useGuardianRows() {
  const q = useGuardianDirectory();
  const rows = useMemo(() => {
    const payload = q.data as unknown as { guardians?: GuardianLite[]; rows?: GuardianLite[] } | undefined;
    return payload?.guardians ?? payload?.rows ?? [];
  }, [q.data]);
  return { ...q, rows };
}

/* ---------- pages ---------- */

export function BatchListPage() {
  const { rows, isLoading, error } = useBatchRows();
  const [search, setSearch] = useState("");
  const shown = rows.filter((b) => !search.trim() || b.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <AdminShell view={{ kind: "batch-list" }} title="Batches" sub="Every active batch in this workspace. Open one to see only its students.">
      <PageHead
        title="Batch list"
        actions={<SearchBox value={search} onChange={setSearch} placeholder="Search batch name" />}
      />
      {isLoading ? <Loading /> : null}
      {error ? <ErrorNote error={error} /> : null}
      {!isLoading && !error && rows.length === 0 ? (
        <Empty title="No active batches yet">Create a batch in the coaching console and it will appear here with its roster.</Empty>
      ) : null}
      {!isLoading && !error && rows.length > 0 ? (
        <div style={cardStyle}>
          <div style={{ ...rowStyle, gridTemplateColumns: "1.6fr .9fr .7fr .7fr 90px", ...thStyle }}>
            <span>Batch</span>
            <span>Subject / level</span>
            <span>Students</span>
            <span>Capacity</span>
            <span />
          </div>
          {shown.map((b) => (
            <div key={b.id} style={{ ...rowStyle, gridTemplateColumns: "1.6fr .9fr .7fr .7fr 90px", ...tdStyle }}>
              <span style={{ fontWeight: 600, color: C.ink }}>{b.name}</span>
              <span>{[b.subject, b.classLevel].filter(Boolean).join(" · ") || <span style={{ color: C.mute }}>—</span>}</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{b.enrolled ?? "—"}</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{b.capacity ?? "—"}</span>
              <Link href={`/admin/batches/${b.id}`}>
                <a style={{ fontSize: 11.5, fontWeight: 600, color: C.green, textDecoration: "none" }}>Open →</a>
              </Link>
            </div>
          ))}
          {shown.length === 0 ? <div style={{ padding: "16px 14px", fontSize: 12, color: C.mute }}>No batch matches “{search}”.</div> : null}
        </div>
      ) : null}
    </AdminShell>
  );
}

export function BatchDetailPage({ id }: { id: number }) {
  const { data, isLoading, error } = useRoster(id);
  const students = data?.students ?? [];

  return (
    <AdminShell
      view={{ kind: "batch", id }}
      title={data?.batch.name ?? `Batch #${id}`}
      sub="Roster for this batch only"
      recordLabel={data?.batch.name ?? `Batch #${id}`}
    >
      <div style={{ marginBottom: 10 }}>
        <BackLink href="/admin/batches">Batch list</BackLink>
      </div>
      <PageHead
        title={data?.batch.name ?? `Batch #${id}`}
      />
      {isLoading ? <Loading /> : null}
      {error ? <ErrorNote error={error} /> : null}
      {!isLoading && !error && students.length === 0 ? (
        <Empty title="No students in this batch">Enrol a student into this batch from the coaching console and the roster will show up here.</Empty>
      ) : null}
      {!isLoading && !error && students.length > 0 ? (
        <div style={cardStyle}>
          <div style={{ ...rowStyle, gridTemplateColumns: "1.5fr .8fr .6fr .6fr .7fr", ...thStyle }}>
            <span>Student</span>
            <span>Joined</span>
            <span>Absence</span>
            <span>Due</span>
            <span>Guardian</span>
          </div>
          {students.map((s) => (
            <div key={s.enrollmentId} style={{ ...rowStyle, gridTemplateColumns: "1.5fr .8fr .6fr .6fr .7fr", ...tdStyle }}>
              <Link href={`/admin/students/${s.studentId}`}>
                <a style={{ color: C.ink, fontWeight: 600, textDecoration: "none" }}>{s.fullName}</a>
              </Link>
              <span>{s.joinedAt ? s.joinedAt.slice(0, 10) : <span style={{ color: C.mute }}>—</span>}</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{s.absenceRatePct}%</span>
              <span>{s.dueBdt > 0 ? <Tag tone="warn"><Bdt v={s.dueBdt} /></Tag> : <Tag tone="green">clear</Tag>}</span>
              <span style={{ fontSize: 11.5 }}>
                {s.guardians.length === 0 ? <span style={{ color: C.mute }}>none linked</span> : (
                  <Link href={`/admin/guardians/${encodeURIComponent(s.guardians[0].phone)}`}>
                    <a style={{ color: C.green, textDecoration: "none" }}>{s.guardians[0].name || prettyPhone(s.guardians[0].phone)}</a>
                  </Link>
                )}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </AdminShell>
  );
}

export function TeacherListPage() {
  const { data, isLoading, error } = useTeachers();
  const teachers = data?.teachers ?? [];
  const [search, setSearch] = useState("");
  const shown = teachers.filter((t) => !search.trim() || t.fullName.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <AdminShell view={{ kind: "teacher-list" }} title="Teachers" sub="Open a teacher to see only the students in that teacher's batches.">
      <PageHead
        title="Teacher list"
        actions={<SearchBox value={search} onChange={setSearch} placeholder="Search teacher name" />}
      />
      {isLoading ? <Loading /> : null}
      {error ? <ErrorNote error={error} /> : null}
      {!isLoading && !error && teachers.length === 0 ? (
        <Empty title="No teachers yet">Add a teacher in the coaching console; their batches and students will show up here.</Empty>
      ) : null}
      {!isLoading && !error && teachers.length > 0 ? (
        <div style={cardStyle}>
          <div style={{ ...rowStyle, gridTemplateColumns: "1.5fr 1fr 1fr .7fr 80px", ...thStyle }}>
            <span>Teacher</span>
            <span>Phone</span>
            <span>Batches</span>
            <span>Status</span>
            <span />
          </div>
          {shown.map((t) => (
            <div key={t.id} style={{ ...rowStyle, gridTemplateColumns: "1.5fr 1fr 1fr .7fr 80px", ...tdStyle }}>
              <span style={{ fontWeight: 600, color: C.ink }}>{t.fullName}</span>
              <span>{t.phone ? prettyPhone(t.phone) : <span style={{ color: C.mute }}>—</span>}</span>
              <span>{t.batches.length === 0 ? <span style={{ color: C.mute }}>unassigned</span> : t.batches.map((b) => b.name).join(", ")}</span>
              <span>{t.status === "active" ? <Tag tone="green">active</Tag> : <Tag>inactive</Tag>}</span>
              <Link href={`/admin/teachers/${t.id}`}>
                <a style={{ fontSize: 11.5, fontWeight: 600, color: C.green, textDecoration: "none" }}>Open →</a>
              </Link>
            </div>
          ))}
          {shown.length === 0 ? <div style={{ padding: "16px 14px", fontSize: 12, color: C.mute }}>No teacher matches “{search}”.</div> : null}
        </div>
      ) : null}
    </AdminShell>
  );
}

export function TeacherDetailPage({ id }: { id: number }) {
  const { data, isLoading, error } = useTeacherStudents(id);
  const teacher = data?.teacher;
  const students = data?.students ?? [];

  return (
    <AdminShell
      view={{ kind: "teacher", id }}
      title={teacher?.fullName ?? `Teacher #${id}`}
      sub="Students across this teacher's batches"
      recordLabel={teacher?.fullName ?? `Teacher #${id}`}
    >
      <div style={{ marginBottom: 10 }}>
        <BackLink href="/admin/teachers">Teacher list</BackLink>
      </div>
      <PageHead
        title={teacher?.fullName ?? `Teacher #${id}`}
      />
      {isLoading ? <Loading /> : null}
      {error ? <ErrorNote error={error} /> : null}
      {data ? (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10, marginBottom: 14 }}>
            <Kpi label="Students" value={students.length} />
            <Kpi label="Batches" value={data.batches.length} />
            <Kpi label="Outstanding" value={<Bdt v={data.totals.dueBdt} />} hint={`${data.totals.dueStudents} students`} />
            <Kpi label="Avg absence" value={`${data.totals.avgAbsencePct}%`} />
            <Kpi label="At risk" value={data.totals.atRisk} />
          </div>
          {data.batches.length > 0 ? (
            <div style={{ ...cardStyle, marginBottom: 14 }}>
              <div style={{ ...rowStyle, gridTemplateColumns: "1.5fr 1fr .6fr .7fr", ...thStyle }}>
                <span>Batch</span>
                <span>Subject</span>
                <span>Students</span>
                <span />
              </div>
              {data.batches.map((b) => (
                <div key={b.id} style={{ ...rowStyle, gridTemplateColumns: "1.5fr 1fr .6fr .7fr", ...tdStyle }}>
                  <span style={{ fontWeight: 600, color: C.ink }}>{b.name}</span>
                  <span>{b.subject || <span style={{ color: C.mute }}>—</span>}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{b.studentCount}</span>
                  <Link href={`/admin/batches/${b.id}`}>
                    <a style={{ fontSize: 11.5, fontWeight: 600, color: C.green, textDecoration: "none" }}>Roster →</a>
                  </Link>
                </div>
              ))}
            </div>
          ) : null}
          {students.length === 0 ? (
            <Empty title="No students yet">This teacher has no batches with enrolled students, so there is nothing to list.</Empty>
          ) : (
            <div style={cardStyle}>
              <div style={{ ...rowStyle, gridTemplateColumns: "1.5fr 1fr .6fr .6fr .6fr", ...thStyle }}>
                <span>Student</span>
                <span>Batch</span>
                <span>Absence</span>
                <span>Due</span>
                <span>Test avg</span>
              </div>
              {students.map((s) => (
                <div key={s.studentId} style={{ ...rowStyle, gridTemplateColumns: "1.5fr 1fr .6fr .6fr .6fr", ...tdStyle }}>
                  <Link href={`/admin/students/${s.studentId}`}>
                    <a style={{ color: C.ink, fontWeight: 600, textDecoration: "none" }}>{s.fullName}</a>
                  </Link>
                  <span>{s.batches.map((b) => b.name).join(", ") || <span style={{ color: C.mute }}>—</span>}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{s.absenceRatePct}%</span>
                  <span>{s.dueBdt > 0 ? <Tag tone="warn"><Bdt v={s.dueBdt} /></Tag> : <Tag tone="green">clear</Tag>}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{s.testPct == null ? "—" : `${s.testPct}%`}</span>
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </AdminShell>
  );
}

export function IndividualPage() {
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const { data, isLoading, error } = useStudents({ enrolled: "active", limit, offset, search: search.trim() || undefined } as never);
  const students = data?.students ?? [];
  const total = data?.total ?? 0;

  return (
    <AdminShell view={{ kind: "individual" }} title="Individual" sub="One flat list of every student, regardless of batch or teacher.">
      <PageHead
        title="All students"
        actions={<SearchBox value={search} onChange={(v) => { setSearch(v); setOffset(0); }} placeholder="Search name, school or phone" />}
      />
      {isLoading ? <Loading /> : null}
      {error ? <ErrorNote error={error} /> : null}
      {!isLoading && !error && students.length === 0 ? (
        <Empty
          title={search.trim() ? "No student matches that search" : "No students yet"}
        >
          {search.trim() ? "Try a different name, school or guardian phone." : "Students appear here as soon as they are enrolled in any batch."}
        </Empty>
      ) : null}
      {!isLoading && !error && students.length > 0 ? (
        <>
          <div style={cardStyle}>
            <div style={{ ...rowStyle, gridTemplateColumns: "1.4fr 1fr 1fr .7fr .7fr", ...thStyle }}>
              <span>Student</span>
              <span>Batches</span>
              <span>Guardian phone</span>
              <span>Due</span>
              <span>Overdue</span>
            </div>
            {students.map((s) => (
              <div key={s.id} style={{ ...rowStyle, gridTemplateColumns: "1.4fr 1fr 1fr .7fr .7fr", ...tdStyle }}>
                <Link href={`/admin/students/${s.id}`}>
                  <a style={{ color: C.ink, fontWeight: 600, textDecoration: "none" }}>{s.fullName}</a>
                </Link>
                <span>{s.batches.length === 0 ? <span style={{ color: C.mute }}>none</span> : s.batches.map((b) => b.batchName).join(", ")}</span>
                <span>
                  {s.guardianPhone ? (
                    <Link href={`/admin/guardians/${encodeURIComponent(s.guardianPhone)}`}>
                      <a style={{ color: C.green, textDecoration: "none" }}>{prettyPhone(s.guardianPhone)}</a>
                    </Link>
                  ) : (
                    <span style={{ color: C.mute }}>—</span>
                  )}
                </span>
                <span><Bdt v={s.dueBdt} /></span>
                <span>{s.overdueBdt > 0 ? <Tag tone="danger"><Bdt v={s.overdueBdt} /></Tag> : <span style={{ color: C.mute }}>—</span>}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
            <button
              onClick={() => setOffset(Math.max(0, offset - limit))}
              disabled={offset === 0}
              style={{ padding: "7px 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 11.5, fontWeight: 600, color: offset === 0 ? C.mute : C.ink, cursor: offset === 0 ? "default" : "pointer" }}
            >
              ‹ Previous
            </button>
            <span style={{ fontSize: 11.5, color: C.mute }}>
              {offset + 1}–{offset + students.length} of {total}
            </span>
            <button
              onClick={() => setOffset(offset + limit)}
              disabled={offset + students.length >= total}
              style={{ padding: "7px 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 11.5, fontWeight: 600, color: offset + students.length >= total ? C.mute : C.ink, cursor: offset + students.length >= total ? "default" : "pointer" }}
            >
              Next ›
            </button>
          </div>
        </>
      ) : null}
    </AdminShell>
  );
}

export function StudentListPage() {
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 25;
  const { data, isLoading, error } = useStudents({ enrolled: "active", limit, offset, search: search.trim() || undefined } as never);
  const students = data?.students ?? [];
  const total = data?.total ?? 0;

  return (
    <AdminShell view={{ kind: "student-list" }} title="Students" sub="Search the roster and open a student record.">
      <PageHead
        title="Student list"
        actions={<SearchBox value={search} onChange={(v) => { setSearch(v); setOffset(0); }} placeholder="Search student" />}
      />
      {isLoading ? <Loading /> : null}
      {error ? <ErrorNote error={error} /> : null}
      {!isLoading && !error && students.length === 0 ? (
        <Empty
          title={search.trim() ? "No student matches that search" : "No students yet"}
        >
          {search.trim() ? "Try a different spelling, or search by guardian phone." : "Enrol a student to see their record here."}
        </Empty>
      ) : null}
      {!isLoading && !error && students.length > 0 ? (
        <>
          <div style={cardStyle}>
            <div style={{ ...rowStyle, gridTemplateColumns: "1.4fr 1.2fr 1fr .7fr", ...thStyle }}>
              <span>Student</span>
              <span>School</span>
              <span>Batches</span>
              <span>Due</span>
            </div>
            {students.map((s) => (
              <div key={s.id} style={{ ...rowStyle, gridTemplateColumns: "1.4fr 1.2fr 1fr .7fr", ...tdStyle }}>
                <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <Av name={s.fullName} id={s.id} size="sm" />
                  <Link href={`/admin/students/${s.id}`}>
                    <a style={{ color: C.ink, fontWeight: 600, textDecoration: "none" }}>{s.fullName}</a>
                  </Link>
                  {s.nickname ? <span style={{ fontSize: 11, color: C.mute }}>“{s.nickname}”</span> : null}
                </span>
                <span>{s.schoolCollege || <span style={{ color: C.mute }}>—</span>}</span>
                <span>{s.batches.map((b) => b.batchName).join(", ") || <span style={{ color: C.mute }}>none</span>}</span>
                <span>{s.dueBdt > 0 ? <Tag tone="warn"><Bdt v={s.dueBdt} /></Tag> : <Tag tone="green">clear</Tag>}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
            <button
              onClick={() => setOffset(Math.max(0, offset - limit))}
              disabled={offset === 0}
              style={{ padding: "7px 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 11.5, fontWeight: 600, color: offset === 0 ? C.mute : C.ink, cursor: offset === 0 ? "default" : "pointer" }}
            >
              ‹ Previous
            </button>
            <span style={{ fontSize: 11.5, color: C.mute }}>
              {offset + 1}–{offset + students.length} of {total}
            </span>
            <button
              onClick={() => setOffset(offset + limit)}
              disabled={offset + students.length >= total}
              style={{ padding: "7px 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 11.5, fontWeight: 600, color: offset + students.length >= total ? C.mute : C.ink, cursor: offset + students.length >= total ? "default" : "pointer" }}
            >
              Next ›
            </button>
          </div>
        </>
      ) : null}
    </AdminShell>
  );
}

export function StudentDetailPage({ id }: { id: number }) {
  const { data, isLoading, error } = useStudent(id);
  const student = data?.student;

  return (
    <AdminShell
      view={{ kind: "student", id }}
      title={student?.fullName ?? `Student #${id}`}
      sub="Full student record"
      recordLabel={student?.fullName ?? `Student #${id}`}
    >
      <div style={{ marginBottom: 10 }}>
        <BackLink href="/admin/students">Student list</BackLink>
      </div>
      <PageHead
        title={student?.fullName ?? `Student #${id}`}
      />
      {isLoading ? <Loading /> : null}
      {error ? <ErrorNote error={error} /> : null}
      {data ? (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)", gap: 14 }}>
          <div style={{ display: "grid", gap: 14 }}>
            <div style={{ ...cardStyle, padding: "14px 16px" }}>
              <div style={{ fontSize: 10, letterSpacing: ".08em", textTransform: "uppercase", color: C.mute, fontWeight: 600, marginBottom: 10 }}>
                Enrolments
              </div>
              {data.enrollments.length === 0 ? (
                <div style={{ fontSize: 12, color: C.mute }}>Not enrolled in any batch.</div>
              ) : (
                <div style={{ display: "grid", gap: 8 }}>
                  {data.enrollments.map((e) => (
                    <div key={e.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, paddingBottom: 8, borderBottom: `1px solid ${C.line}` }}>
                      <span>
                        <Link href={`/admin/batches/${e.batchId}`}>
                          <a style={{ color: C.ink, fontWeight: 600, fontSize: 12.5, textDecoration: "none" }}>{e.batchName}</a>
                        </Link>
                        <span style={{ fontSize: 11, color: C.mute, marginLeft: 8 }}>
                          joined {e.joinedAt ? e.joinedAt.slice(0, 10) : "—"}
                        </span>
                      </span>
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Bdt v={e.monthlyFee} />
                        {e.status === "active" ? <Tag tone="green">active</Tag> : <Tag>{e.status}</Tag>}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div style={{ ...cardStyle, padding: "14px 16px" }}>
              <div style={{ fontSize: 10, letterSpacing: ".08em", textTransform: "uppercase", color: C.mute, fontWeight: 600, marginBottom: 10 }}>
                Household
              </div>
              <div style={{ display: "grid", gap: 6, fontSize: 12.5, color: C.body }}>
                <div>Father: {student?.fatherName || <span style={{ color: C.mute }}>—</span>}</div>
                <div>Mother: {student?.motherName || <span style={{ color: C.mute }}>—</span>}</div>
                <div>Address: {student?.address || <span style={{ color: C.mute }}>—</span>}</div>
                <div>Residential: {student?.residentialAddress || <span style={{ color: C.mute }}>—</span>}</div>
              </div>
            </div>
          </div>
          <div style={{ ...cardStyle, padding: "14px 16px" }}>
            <div style={{ fontSize: 10, letterSpacing: ".08em", textTransform: "uppercase", color: C.mute, fontWeight: 600, marginBottom: 10 }}>
              Guardians
            </div>
            {data.guardians.length === 0 ? (
              <div style={{ fontSize: 12, color: C.mute }}>No guardian linked yet.</div>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {data.guardians.map((g) => (
                  <div key={g.id} style={{ paddingBottom: 9, borderBottom: `1px solid ${C.line}` }}>
                    <Link href={`/admin/guardians/${encodeURIComponent(g.phone)}`}>
                      <a style={{ color: C.ink, fontWeight: 600, fontSize: 12.5, textDecoration: "none" }}>{g.name || prettyPhone(g.phone)}</a>
                    </Link>
                    <div style={{ fontSize: 11, color: C.mute, marginTop: 2 }}>
                      {g.relation} · {prettyPhone(g.phone)} {g.whatsappOptIn ? "· WhatsApp on" : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </AdminShell>
  );
}

export function GuardianListPage() {
  const { rows, isLoading, error } = useGuardianRows();
  const [search, setSearch] = useState("");
  const shown = rows.filter((g) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (g.name ?? "").toLowerCase().includes(q) || g.phone.includes(q);
  });

  return (
    <AdminShell view={{ kind: "guardian-list" }} title="Guardians" sub="Open a guardian to see the students linked to that number.">
      <PageHead
        title="Guardian list"
        actions={<SearchBox value={search} onChange={setSearch} placeholder="Search name or phone" />}
      />
      {isLoading ? <Loading /> : null}
      {error ? <ErrorNote error={error} /> : null}
      {!isLoading && !error && rows.length === 0 ? (
        <Empty title="No guardians yet">A guardian record is created when a student is enrolled with a guardian phone.</Empty>
      ) : null}
      {!isLoading && !error && rows.length > 0 ? (
        <div style={cardStyle}>
          <div style={{ ...rowStyle, gridTemplateColumns: "1.4fr 1fr .7fr .7fr 80px", ...thStyle }}>
            <span>Guardian</span>
            <span>Phone</span>
            <span>Students</span>
            <span>Due</span>
            <span />
          </div>
          {shown.map((g) => (
            <div key={g.phone} style={{ ...rowStyle, gridTemplateColumns: "1.4fr 1fr .7fr .7fr 80px", ...tdStyle }}>
              <span style={{ fontWeight: 600, color: C.ink }}>
                {g.name || <span style={{ color: C.mute }}>unnamed</span>}
                {g.relation ? <span style={{ fontSize: 11, color: C.mute, marginLeft: 6 }}>{g.relation}</span> : null}
              </span>
              <span>{prettyPhone(g.phone)}</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{g.students ?? g.studentCount ?? "—"}</span>
              <span>{g.dueBdt != null && g.dueBdt > 0 ? <Tag tone="warn"><Bdt v={g.dueBdt} /></Tag> : <span style={{ color: C.mute }}>—</span>}</span>
              <Link href={`/admin/guardians/${encodeURIComponent(g.phone)}`}>
                <a style={{ fontSize: 11.5, fontWeight: 600, color: C.green, textDecoration: "none" }}>Open →</a>
              </Link>
            </div>
          ))}
          {shown.length === 0 ? <div style={{ padding: "16px 14px", fontSize: 12, color: C.mute }}>No guardian matches “{search}”.</div> : null}
        </div>
      ) : null}
    </AdminShell>
  );
}

export function GuardianDetailPage({ phone }: { phone: string }) {
  const { data, isLoading, error } = useGuardianDetail(phone);
  const guardian = data?.guardian;
  const students = data?.students ?? [];

  return (
    <AdminShell
      view={{ kind: "guardian", phone }}
      title={guardian?.name || prettyPhone(phone)}
      sub="Linked students"
      recordLabel={guardian?.name || prettyPhone(phone)}
    >
      <div style={{ marginBottom: 10 }}>
        <BackLink href="/admin/guardians">Guardian list</BackLink>
      </div>
      <PageHead
        title={guardian?.name || prettyPhone(phone)}
      />
      {isLoading ? <Loading /> : null}
      {error ? <ErrorNote error={error} /> : null}
      {data ? (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10, marginBottom: 14 }}>
            <Kpi label="Linked students" value={students.length} />
            <Kpi label="Outstanding" value={<Bdt v={data.totals.dueBdt} />} hint={`${data.totals.dueStudents} students`} />
            <Kpi label="Avg absence" value={`${data.totals.avgAbsencePct}%`} />
            <Kpi label="Payments" value={data.payments.length} />
          </div>
          {students.length === 0 ? (
            <Empty title="No students linked">This number is not linked to a student record yet.</Empty>
          ) : (
            <div style={cardStyle}>
              <div style={{ ...rowStyle, gridTemplateColumns: "1.4fr .7fr 1fr .7fr .7fr", ...thStyle }}>
                <span>Student</span>
                <span>Relation</span>
                <span>Batches</span>
                <span>Absence</span>
                <span>Due</span>
              </div>
              {students.map((s) => (
                <div key={s.studentId} style={{ ...rowStyle, gridTemplateColumns: "1.4fr .7fr 1fr .7fr .7fr", ...tdStyle }}>
                  <Link href={`/admin/students/${s.studentId}`}>
                    <a style={{ color: C.ink, fontWeight: 600, textDecoration: "none" }}>{s.fullName}</a>
                  </Link>
                  <span>{s.relation || <span style={{ color: C.mute }}>—</span>}</span>
                  <span>{s.batches.map((b) => b.name).join(", ") || <span style={{ color: C.mute }}>—</span>}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{s.absenceRatePct}%</span>
                  <span>{s.dueBdt > 0 ? <Tag tone="warn"><Bdt v={s.dueBdt} /></Tag> : <Tag tone="green">clear</Tag>}</span>
                </div>
              ))}
            </div>
          )}
          {data.payments.length > 0 ? (
            <div style={{ ...cardStyle, marginTop: 14 }}>
              <div style={{ ...rowStyle, gridTemplateColumns: "1fr .8fr .8fr .8fr", ...thStyle }}>
                <span>Period</span>
                <span>Amount</span>
                <span>Method</span>
                <span>Status</span>
              </div>
              {data.payments.slice(0, 10).map((p) => (
                <div key={p.id} style={{ ...rowStyle, gridTemplateColumns: "1fr .8fr .8fr .8fr", ...tdStyle }}>
                  <span>{p.period}</span>
                  <span><Bdt v={p.amount} /></span>
                  <span>{p.method}</span>
                  <span>{p.status === "verified" ? <Tag tone="green">verified</Tag> : <Tag tone="warn">{p.status}</Tag>}</span>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </AdminShell>
  );
}

/* ---------- dispatcher: one /admin URL in, one specced screen out ---------- */

export default function OkasAdminPortal({ tab }: { tab?: OkasAdminTab } = {}) {
  const [location] = useLocation();
  const view = useMemo(() => resolveOkasAdminView(location), [location]);

  switch (view.kind) {
    case "batch-list":
      return <BatchListPage />;
    case "batch":
      return <BatchDetailPage id={view.id} />;
    case "teacher-list":
      return <TeacherListPage />;
    case "teacher":
      return <TeacherDetailPage id={view.id} />;
    case "individual":
      return <IndividualPage />;
    case "student-list":
      return <StudentListPage />;
    case "student":
      return <StudentDetailPage id={view.id} />;
    case "guardian-list":
      return <GuardianListPage />;
    case "guardian":
      return <GuardianDetailPage phone={view.phone} />;
    case "money":
      // The pre-split money tab. Its UI already lives in AdminPortal; the admin rail
      // stays around it so /admin/money does not lose the sidebar.
      return (
        <AdminShell view={view} title="Money" sub="Revenue, costs and the payment queue.">
          <AdminPortal initialTab="money" />
        </AdminShell>
      );
    case "support":
      return (
        <AdminShell view={view} title="Support" sub="Tickets raised from inside the product.">
          <AdminPortal initialTab="support" />
        </AdminShell>
      );
    default:
      // overview (and /admin/dashboard, the old Okass link)
      return (
        <AdminShell view={{ kind: "overview" }} title="Overview" sub="The workspace at a glance: students, money and the request queue.">
          <AdminPortal initialTab="overview" />
        </AdminShell>
      );
  }
}
