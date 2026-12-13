// pages/coaching/admin-pages.tsx - the operations screens of the Okass admin console.
//
// One component per console view the nav already lists (demo pages 02-11 and 21-29): accounts
// and approvals, subscriptions/verification, order history, revenue and net profit, expenses,
// the two hierarchy trees, performance/tests, attendance analytics, exams, fees and invoices,
// payments, plans, request approvals, announcements, SMS, settings, audit and roles.
//
// Every panel reads ONE live workspace-scoped endpoint through coaching-admin-api and renders
// what came back. There is no sample data and no "plausible" fallback: an empty payload says so
// and a failed read shows the error with a retry, because an admin console that invents a number
// is worse than one that admits it has none.
import { type ReactNode } from "react";
import { useLocation } from "wouter";
import { AdminShell } from "@/components/coaching/okas/admin-shell";
import { Empty, ErrorNote, Loading, Panel, Stat, Tag, fmtBdt, fmtInt, shortDateTime } from "@/components/coaching/okas/admin-ui";
import { useAdminRead } from "@/lib/coaching-admin-api";
import { resolveOkasAdminView } from "@/lib/okas-admin-nav";

type Rec = Record<string, unknown>;

/* ------------------------------- helpers ------------------------------- */

function isRec(v: unknown): v is Rec {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function title(k: string): string {
  return k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function cell(v: unknown): string {
  if (v == null || v === "") return "—";
  if (typeof v === "number") return Number.isInteger(v) ? fmtInt(v) : String(Math.round(v * 100) / 100);
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v === "string") return /^\d{4}-\d{2}-\d{2}T/.test(v) ? shortDateTime(v) : v;
  if (Array.isArray(v)) return String(v.length);
  return JSON.stringify(v);
}

function looksMoney(k: string): boolean {
  return /bdt|amount|revenue|profit|cost|total|price|due|paid|balance|expense|fee/i.test(k);
}

function value(k: string, v: unknown): ReactNode {
  return typeof v === "number" && looksMoney(k) ? fmtBdt(v) : cell(v);
}

/** Scalar fields of a payload, for the metric strip. */
function scalars(d: unknown): [string, unknown][] {
  if (!isRec(d)) return [];
  return Object.entries(d).filter(([k, v]) => {
    if (typeof v === "number") return true;
    return typeof v === "string" && v.length <= 32 && !/^\d{4}-\d{2}-\d{2}T/.test(v);
  });
}

/** Array fields of a payload: each becomes a table keyed by the returned fields. */
function tables(d: unknown): [string, Rec[]][] {
  if (Array.isArray(d)) return d.length > 0 && isRec(d[0]) ? [["rows", d as Rec[]]] : [];
  if (!isRec(d)) return [];
  const out: [string, Rec[]][] = [];
  for (const [k, v] of Object.entries(d)) {
    if (Array.isArray(v) && v.length > 0 && isRec(v[0])) out.push([k, v as Rec[]]);
    else if (Array.isArray(v) && v.length > 0 && isRec((v as unknown[])[0]) === false) out.push([k, v as unknown as Rec[]]);
  }
  return out;
}

const TH: React.CSSProperties = {
  textAlign: "left", fontSize: 10.5, letterSpacing: "0.06em", textTransform: "uppercase",
  color: "var(--oax-muted, #6b7280)", fontWeight: 600, padding: "8px 10px",
  borderBottom: "1px solid var(--oax-line, #e5e7eb)", whiteSpace: "nowrap",
};
const TD: React.CSSProperties = {
  padding: "9px 10px", fontSize: 12.5, borderBottom: "1px solid var(--oax-line, #eef0f2)",
  whiteSpace: "nowrap", color: "var(--oax-ink, #111827)",
};

function Rows({ rows, max = 40 }: { rows: Rec[]; max?: number }) {
  // Columns are the union of the keys the API actually returned, so an endpoint that gains a
  // field shows it without a frontend change and a missing field is never invented.
  const cols = Array.from(new Set(rows.slice(0, 25).flatMap((r) => (isRec(r) ? Object.keys(r) : [])))).slice(0, 8);
  if (cols.length === 0) return <div style={{ fontSize: 12.5, color: "var(--oax-muted, #6b7280)" }}>{rows.map(cell).join(" · ")}</div>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>{cols.map((c) => <th key={c} style={TH}>{title(c)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.slice(0, max).map((r, i) => (
            <tr key={String((r as Rec).id ?? i)}>
              {cols.map((c) => <td key={c} style={TD}>{value(c, (r as Rec)[c])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > max ? (
        <div style={{ fontSize: 11.5, color: "var(--oax-muted, #6b7280)", paddingTop: 8 }}>
          Newest {max} of {fmtInt(rows.length)} rows.
        </div>
      ) : null}
    </div>
  );
}

function Snapshot({ data }: { data: unknown }) {
  const s = scalars(data);
  if (s.length === 0) return null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginBottom: 14 }}>
      {s.slice(0, 8).map(([k, v]) => (
        <div key={k} style={{ border: "1px solid var(--oax-line, #e5e7eb)", borderRadius: 10, padding: "10px 12px", background: "var(--oax-card, #fff)" }}>
          <div style={{ fontSize: 10.5, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--oax-muted, #6b7280)" }}>{title(k)}</div>
          <div style={{ fontSize: 17, fontWeight: 600, color: "var(--oax-ink, #111827)", marginTop: 2 }}>{value(k, v)}</div>
        </div>
      ))}
    </div>
  );
}

/** One live read, as a metric strip plus every table the payload contains. */
function Source({ title: heading, path, empty }: { title: string; path: string; empty: string }) {
  const q = useAdminRead<unknown>(path);
  return (
    <Panel title={heading} sub={`GET /api/coaching${path}`}>
      {q.isPending ? <Loading rows={4} /> : null}
      {q.isError ? (
        <ErrorNote error={q.error} onRetry={() => void q.refetch()}>
          This page could not read {path}. Nothing is shown in its place.
        </ErrorNote>
      ) : null}
      {q.data !== undefined ? <Snapshot data={q.data} /> : null}
      {q.data !== undefined && tables(q.data).length === 0 ? <Empty title="Nothing recorded yet">{empty}</Empty> : null}
      {q.data !== undefined
        ? tables(q.data).map(([k, rows], i) => (
            <div key={`${k}-${i}`} style={{ marginTop: i === 0 ? 0 : 16 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
                <b style={{ fontSize: 12.5, color: "var(--oax-ink, #111827)" }}>{title(k)}</b>
                <span style={{ fontSize: 11.5, color: "var(--oax-muted, #6b7280)" }}>{fmtInt(rows.length)}</span>
              </div>
              <Rows rows={rows} />
            </div>
          ))
        : null}
    </Panel>
  );
}

/** Page frame: resolves the current view so the sidebar row stays lit. */
function Page({ title: heading, sub, children }: { title: string; sub: string; children: ReactNode }) {
  const [location] = useLocation();
  const view = resolveOkasAdminView(location);
  return (
    <AdminShell view={view} title={heading} sub={sub}>
      {children}
    </AdminShell>
  );
}

/* ------------------------------- pages ------------------------------- */

export function AdminAccountsPage() {
  return (
    <Page title="Users & approvals" sub="Everyone who can open this workspace, and the queue waiting on a decision.">
      <Source title="Members" path="/admin/accounts" empty="No second login exists yet: until someone joins the workspace, only you hold a role." />
    </Page>
  );
}

export function AdminSubscriptionsPage() {
  return (
    <Page title="Subscriptions & verification" sub="Plan, billed capacity, message balance and what Okass sees for this workspace.">
      <Source title="Subscription" path="/subscription" empty="No subscription row for this workspace yet." />
    </Page>
  );
}

export function AdminOrdersPage() {
  return (
    <Page title="Order history" sub="Every invoice Okass raised for this workspace, newest first.">
      <Source title="Bills" path="/subscription" empty="No Okass bill has been raised for this workspace yet." />
    </Page>
  );
}

export function AdminRevenuePage() {
  return (
    <Page title="Revenue & net profit" sub="Collected fees against recorded costs for the window Okass reports on.">
      <Source title="Collected" path="/payments/revenue" empty="No payment collected in this window yet." />
      <Source title="Recorded costs" path="/expenses" empty="No cost recorded yet, so net profit is not known yet." />
    </Page>
  );
}

export function AdminExpensesPage() {
  return (
    <Page title="Expenses" sub="Costs you recorded against this workspace.">
      <Source title="Expenses" path="/expenses" empty="No expense recorded yet." />
    </Page>
  );
}

export function AdminStudentHierarchyPage() {
  return (
    <Page title="Student hierarchy" sub="Students grouped under the batch and teacher they belong to.">
      <Source title="Batch tree" path="/admin/hierarchy?kind=student" empty="No batch or student in this workspace yet." />
    </Page>
  );
}

export function AdminGuardianHierarchyPage() {
  return (
    <Page title="Guardian hierarchy" sub="Guardians grouped by the students they are linked to.">
      <Source title="Guardian tree" path="/admin/hierarchy?kind=guardian" empty="No guardian linked to a student yet." />
    </Page>
  );
}

export function AdminPerformancePage() {
  return (
    <Page title="Performance & tests" sub="Marks entered, averages per paper and who is falling behind.">
      <Source title="Papers" path="/admin/tests" empty="No test has been scheduled or marked yet." />
    </Page>
  );
}

export function AdminAttendancePage() {
  return (
    <Page title="Attendance analytics" sub="Present and absent marks over the reported window, with the consecutive-absence watchlist.">
      <Source title="Attendance" path="/presence/report" empty="No class session has been marked in this window." />
    </Page>
  );
}

export function AdminExamsPage() {
  return (
    <Page title="Exams & results" sub="Exams by batch with entry progress and averages, and the attendance around them.">
      <Source title="Exams" path="/admin/tests" empty="No exam recorded yet." />
      <Source title="Attendance context" path="/presence/report" empty="No class session has been marked in this window." />
    </Page>
  );
}

export function AdminFeesPage() {
  return (
    <Page title="Fees & invoices" sub="Invoices raised, what is still due and what is already settled.">
      <Source title="Invoices" path="/invoices" empty="No invoice raised yet." />
      <Source title="Due" path="/payments/due" empty="Nothing is due right now." />
    </Page>
  );
}

export function AdminPaymentsPage() {
  return (
    <Page title="Payments" sub="Every recorded payment, plus the claims still waiting on a confirmation.">
      <Source title="Payments" path="/payments/history" empty="No payment recorded yet." />
      <Source title="Awaiting confirmation" path="/payments/claims" empty="No payment claim is waiting." />
    </Page>
  );
}

export function AdminPlansPage() {
  return (
    <Page title="Subscription plans" sub="The plans this workspace can move to, read with the workspace's own billable student count.">
      <Source title="Plans" path="/subscription" empty="No plan is published for this workspace yet." />
    </Page>
  );
}

export function AdminRequestsPage() {
  return (
    <Page title="Request approvals" sub="Pre-absence and backup-class requests waiting on a decision.">
      <Source title="Pre-absence" path="/absence-requests" empty="No pre-absence request from a teacher yet." />
      <Source title="Backup class" path="/backup-requests" empty="No backup-class request from a teacher yet." />
    </Page>
  );
}

export function AdminAnnouncementsPage() {
  return (
    <Page title="Announcements" sub="Broadcast templates and the outbox they feed.">
      <Source title="Templates" path="/message-templates" empty="No template saved yet." />
      <Source title="Outbox" path="/messages" empty="No message queued from this workspace yet." />
    </Page>
  );
}

export function AdminSmsPage() {
  return (
    <Page title="SMS messaging" sub="Outbound messages, their state and what is left on the plan.">
      <Source title="Outbox" path="/messages" empty="No message queued from this workspace yet." />
      <Source title="Message balance" path="/subscription" empty="No subscription row, so no message balance to show." />
    </Page>
  );
}

export function AdminSettingsPage() {
  return (
    <Page title="Settings & operations" sub="Institute identity, plan limits and the switches Okass reads for this workspace.">
      <Source title="Workspace" path="/admin/settings" empty="This workspace has not filled its settings yet." />
    </Page>
  );
}

export function AdminAuditPage() {
  const q = useAdminRead<{
    events?: Rec[]; actors?: Rec[]; totals?: Rec; gaps?: string[];
  }>("/admin/activity?limit=80");
  return (
    <Page title="Audit & security" sub="Who changed what in this workspace, and who can sign in.">
      <Panel title="Audit trail" sub="GET /api/coaching/admin/activity?limit=80">
        {q.isPending ? <Loading rows={5} /> : null}
        {q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()}>The audit feed could not be read. Nothing is shown in its place.</ErrorNote> : null}
        {q.data ? <Snapshot data={q.data.totals} /> : null}
        {q.data && (q.data.events ?? []).length === 0 ? (
          <Empty title="No audit event">Nothing has been changed in this workspace yet, so the trail is empty.</Empty>
        ) : null}
        {q.data && (q.data.events ?? []).length > 0 ? <Rows rows={q.data.events ?? []} /> : null}
        {(q.data?.gaps ?? []).length > 0 ? (
          <div style={{ marginTop: 12, fontSize: 11.5, lineHeight: 1.5, color: "var(--oax-muted, #6b7280)" }}>
            Okass does not record these yet, so this page cannot show them: {(q.data?.gaps ?? []).map((g) => g.replace(/_/g, " ")).join(", ")}.
          </div>
        ) : null}
      </Panel>
      <Panel title="Who can sign in">
        {q.isPending ? <Loading rows={3} /> : null}
        {q.data && (q.data.actors ?? []).length === 0 ? <Empty title="Nobody holds a role yet" /> : null}
        {q.data && (q.data.actors ?? []).length > 0 ? <Rows rows={q.data.actors ?? []} /> : null}
      </Panel>
    </Page>
  );
}

export function AdminRolesPage() {
  const q = useAdminRead<{
    roles?: { key: string; label: string; permissions: string[]; memberCount: number }[];
    ownerOnly?: string[];
  }>("/admin/roles");
  const ownerOnly = q.data?.ownerOnly ?? [];
  return (
    <Page title="Roles & permissions" sub="The permission matrix the API enforces, read from coaching-core.">
      <Panel title="Roles" sub="GET /api/coaching/admin/roles">
        {q.isPending ? <Loading rows={3} /> : null}
        {q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()}>The role matrix could not be read.</ErrorNote> : null}
        {q.data && (q.data.roles ?? []).length === 0 ? <Empty title="No role defined">No role is defined for this workspace yet.</Empty> : null}
        {(q.data?.roles ?? []).map((r) => (
          <div key={r.key} style={{ paddingTop: 12, marginTop: 12, borderTop: "1px solid var(--oax-line, #eef0f2)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <b style={{ fontSize: 13, color: "var(--oax-ink, #111827)" }}>{r.label}</b>
              <Tag tone="soft">{fmtInt(r.memberCount)} member{r.memberCount === 1 ? "" : "s"}</Tag>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {r.key === "owner" ? <Tag tone="mint">every permission</Tag> : null}
              {r.permissions.map((p) => (
                <Tag key={p} tone={ownerOnly.includes(p) ? "tan" : "soft"}>{p}</Tag>
              ))}
            </div>
          </div>
        ))}
        {ownerOnly.length > 0 ? (
          <div style={{ marginTop: 14, fontSize: 11.5, color: "var(--oax-muted, #6b7280)" }}>
            Owner-only by design and never granted to a teacher: {ownerOnly.join(", ")}.
          </div>
        ) : null}
      </Panel>
    </Page>
  );
}
