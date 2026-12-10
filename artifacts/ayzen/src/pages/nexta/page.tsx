import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import "./nexta.css";

/**
 * Nexta — module #10 of the AYZEN monolith (people ops).
 *
 * One page component serves every /nexta/* route: the sidebar is the module
 * nav, the panel on the right is chosen from the pathname. Each view reads the
 * module's own API (/api/nexta/*) and every refusal (role, stage, approval
 * order) comes back from the server, which reads @ayzen/nexta-core — the SPA
 * never re-implements a rule that decides money or permission.
 */

type NavEntry = { href: string; label: string; perm: string | null };

const FALLBACK_NAV: NavEntry[] = [
  { href: "/nexta", label: "Dashboard", perm: null },
  { href: "/nexta/people", label: "People", perm: "user:read" },
  { href: "/nexta/pipeline", label: "Pipeline", perm: "lead:read" },
  { href: "/nexta/tasks", label: "Tasks", perm: "task:read" },
  { href: "/nexta/pow", label: "Proof of work", perm: "pow:read" },
  { href: "/nexta/approvals", label: "Approvals", perm: "approval:read" },
  { href: "/nexta/salary", label: "Salary", perm: "salary:read" },
  { href: "/nexta/settings", label: "Settings", perm: "settings:read" },
];

type Me = {
  workspace: { id: number; name: string; module: string; order: number };
  person: { id: number; name: string; role: string; pool: string | null } | null;
  role: string;
  portal: string | null;
  landing: string;
  nav: NavEntry[];
  limits: { maxInternsPerManager: number; dailyMsgTarget: number; defaultTargetPoints: number };
};

type Person = { id: number; name: string; role: string; pool: string | null; status: string; managerId: number | null; email: string | null; joinedDay: string | null };
type Lead = { id: number; name: string; company: string | null; status: string; plan: string | null; ownerId: number; day: string; phone: string | null };
type Task = { id: number; title: string; kind: string; status: string; target: number; done: number; assigneeId: number | null; dueDay: string | null };
type PowLog = { id: number; personId: number; kind: string; units: number; note: string | null; status: string; day: string };
type Approval = { id: number; kind: string; title: string; summary: string | null; status: string; currentStep: number; chain: string[]; requesterId: number };
type SalaryRow = { person: { id: number; name: string; role: string }; salary: { base: number; points: number; bonus: number; total: number; metTarget?: boolean } };

function useApi<T>(path: string | null): { data: T | null; error: string | null; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    setError(null);
    fetch(path, { credentials: "include" })
      .then(async (r) => {
        const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
        if (!r.ok) throw new Error(typeof body.error === "string" ? body.error : `request failed (${r.status})`);
        if (alive) setData(body as T);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : "request failed");
      });
    return () => {
      alive = false;
    };
  }, [path, tick]);
  return { data, error, reload };
}

async function send(path: string, body: unknown, method: "POST" | "PATCH" = "POST"): Promise<void> {
  const r = await fetch(path, {
    method,
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error ?? `request failed (${r.status})`);
  }
}

const STAGES: Array<{ key: string; label: string }> = [
  { key: "new", label: "New" },
  { key: "messaged", label: "Messaged" },
  { key: "replied", label: "Replied" },
  { key: "convinced", label: "Convinced" },
  { key: "sold", label: "Sold" },
  { key: "no_reply", label: "Dropped" },
];

export default function NextaPage() {
  const [location, setLocation] = useLocation();
  const path = location.replace(/\/$/, "") || "/nexta";
  const { data: me, error: meError } = useApi<Me>("/api/nexta/me");
  const nav = me?.nav?.length ? me.nav : FALLBACK_NAV;
  const current = nav.find((n) => path === n.href || path.startsWith(`${n.href}/`)) ?? nav[0];
  const initials = (me?.person?.name ?? "NX")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="nx">
      <aside className="nx-side">
        <div className="nx-brand">
          <div className="nx-mark">NX</div>
          <div>
            <small>AYZEN module 10</small>
            <strong>Nexta</strong>
          </div>
        </div>
        <div className="nx-nav-group">People ops</div>
        {nav.map((item) => (
          <a
            key={item.href}
            className="nx-nav-item"
            data-active={path === item.href || path.startsWith(`${item.href}/`) ? "true" : undefined}
            href={item.href}
            onClick={(e) => {
              e.preventDefault();
              setLocation(item.href);
            }}
          >
            <span>{item.label}</span>
            {path === item.href ? <i className="nx-dot" /> : null}
          </a>
        ))}
        <div className="nx-side-foot">
          {me?.person ? `${me.person.name} · ${me.person.role}` : me?.role ?? "—"}
          {me?.portal ? ` · ${me.portal}` : ""}
        </div>
      </aside>

      <div className="nx-main">
        <header className="nx-top">
          <h1>{current?.label ?? "Nexta"}</h1>
          <span className="nx-crumb">{me?.workspace ? `${me.workspace.name} / nexta` : "nexta"}</span>
          <div className="nx-top-right">
            <span className="nx-chip" data-tone="ok">
              module 10
            </span>
            <span className="nx-chip">{me?.role ?? "loading"}</span>
            <span className="nx-avatar">{initials}</span>
          </div>
        </header>
        <div className="nx-body">
          {meError ? <div className="nx-err">could not load Nexta: {meError}</div> : null}
          {path === "/nexta/people" ? <PeopleView /> : null}
          {path === "/nexta/pipeline" ? <PipelineView /> : null}
          {path === "/nexta/tasks" ? <TasksView /> : null}
          {path === "/nexta/pow" ? <PowView /> : null}
          {path === "/nexta/approvals" ? <ApprovalsView /> : null}
          {path === "/nexta/salary" ? <SalaryView /> : null}
          {path === "/nexta/settings" ? <SettingsView limits={me?.limits} /> : null}
          {!["people", "pipeline", "tasks", "pow", "approvals", "salary", "settings"].includes(path.split("/")[2] ?? "") ? <DashboardView me={me} /> : null}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, unit, foot }: { label: string; value: string | number; unit?: string; foot?: ReactNode }) {
  return (
    <div className="nx-card">
      <h2>{label}</h2>
      <div className="nx-kpi">
        {value}
        {unit ? <small>{unit}</small> : null}
      </div>
      {foot ? <div className="nx-sub" style={{ marginTop: 6 }}>{foot}</div> : null}
    </div>
  );
}

function DashboardView({ me }: { me: Me | null }) {
  const { data, error } = useApi<{ people: number; leads: number; sold: number; daily: Array<{ day: string; leads: number; sold: number }> }>("/api/nexta/analytics");
  const { data: approvals } = useApi<{ approvals: Approval[]; pending: number }>("/api/nexta/approvals");
  const conversion = data && data.leads ? Math.round((data.sold / data.leads) * 100) : 0;
  const days = data?.daily ?? [];
  const peak = Math.max(1, ...days.map((d) => d.leads));

  return (
    <>
      {error ? <div className="nx-err">could not load analytics: {error}</div> : null}
      <div className="nx-grid" data-cols="4">
        <Kpi label="People" value={data?.people ?? "—"} foot={`${me?.limits.maxInternsPerManager ?? 5} interns max per manager`} />
        <Kpi label="Leads logged" value={data?.leads ?? "—"} foot={days[0] ? `today ${days[0].leads} · ${days[0].sold} sold` : "no leads yet"} />
        <Kpi label="Sold" value={data?.sold ?? "—"} foot={<span className="nx-up">{conversion}% conversion</span>} />
        <Kpi label="Approvals waiting" value={approvals?.pending ?? "—"} foot="multi-step chains, ordered" />
      </div>

      <div className="nx-grid" data-cols="2">
        <div className="nx-card">
          <header>
            <h2>Last 14 days</h2>
            <span className="nx-sub">leads / sold</span>
          </header>
          {days.length === 0 ? (
            <div className="nx-empty">nothing logged yet — the pipeline writes here the moment a lead is added</div>
          ) : (
            <table className="nx-table">
              <thead>
                <tr>
                  <th>day</th>
                  <th>leads</th>
                  <th>sold</th>
                  <th>volume</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.day}>
                    <td>{d.day}</td>
                    <td>{d.leads}</td>
                    <td>{d.sold}</td>
                    <td style={{ width: "45%" }}>
                      <div className="nx-bar">
                        <i style={{ width: `${Math.round((d.leads / peak) * 100)}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="nx-card">
          <header>
            <h2>Approval queue</h2>
            <span className="nx-sub">{approvals?.pending ?? 0} pending</span>
          </header>
          {(approvals?.approvals ?? []).filter((a) => a.status === "pending").slice(0, 6).map((a) => (
            <div key={a.id} className="nx-approval" style={{ marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <strong style={{ fontSize: 13 }}>{a.title}</strong>
                <span className="nx-chip" data-tone="warn">
                  step {a.currentStep}/{a.chain.length}
                </span>
              </div>
              <div className="nx-sub">{a.kind.replace("_", " ")}</div>
            </div>
          ))}
          {!approvals?.pending ? <div className="nx-empty">nothing waiting on a signature</div> : null}
        </div>
      </div>
    </>
  );
}

function PeopleView() {
  const { data, error, reload } = useApi<{ people: Person[]; count: number }>("/api/nexta/people");
  const { data: tree } = useApi<{ roots: Array<{ id: number; name: string; role: string; children: unknown[] }>; depth: number; total: number }>("/api/nexta/hierarchy");
  const [form, setForm] = useState({ name: "", email: "", role: "intern", pool: "marketing" });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setFormError(null);
    try {
      await send("/api/nexta/people", { name: form.name, email: form.email || undefined, role: form.role, pool: form.pool });
      setForm({ name: "", email: "", role: "intern", pool: "marketing" });
      reload();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "could not add");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {error ? <div className="nx-err">{error}</div> : null}
      <div className="nx-grid" data-cols="2">
        <div className="nx-card">
          <header>
            <h2>Add a person</h2>
            <span className="nx-sub">manager limit enforced server-side</span>
          </header>
          <div className="nx-form">
            <label className="nx-field">
              name
              <input className="nx-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Rafiul Hasan" />
            </label>
            <label className="nx-field">
              email
              <input className="nx-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="rafiul@ayzen.tech" />
            </label>
            <label className="nx-field">
              role
              <select className="nx-select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {["ceo", "pa", "cto", "president", "co_president", "cfo", "cmo", "cro", "cio", "ht", "hr", "manager", "cm", "intern", "it_intern"].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <label className="nx-field">
              pool
              <select className="nx-select" value={form.pool} onChange={(e) => setForm({ ...form, pool: e.target.value })}>
                {["marketing", "community", "support", "it"].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="nx-actions">
            <button className="nx-btn" disabled={busy || form.name.trim().length < 2} onClick={create}>
              {busy ? "adding…" : "add person"}
            </button>
          </div>
          {formError ? <div className="nx-err" style={{ marginTop: 10 }}>{formError}</div> : null}
        </div>

        <div className="nx-card">
          <header>
            <h2>Hierarchy</h2>
            <span className="nx-sub">{tree ? `${tree.total} people · depth ${tree.depth}` : "…"}</span>
          </header>
          {tree && tree.roots.length ? (
            <div className="nx-tree">
              {tree.roots.map((r) => (
                <div key={r.id} className="nx-tree-row">
                  <strong>{r.name}</strong>
                  <span className="nx-role">{r.role}</span>
                  <span className="nx-sub" style={{ marginLeft: "auto" }}>
                    {r.children.length} direct
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="nx-empty">no one in the tree yet</div>
          )}
        </div>
      </div>

      <div className="nx-card">
        <header>
          <h2>Directory</h2>
          <span className="nx-sub">{data?.count ?? 0} people</span>
        </header>
        <table className="nx-table">
          <thead>
            <tr>
              <th>name</th>
              <th>role</th>
              <th>pool</th>
              <th>status</th>
              <th>joined</th>
            </tr>
          </thead>
          <tbody>
            {(data?.people ?? []).map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.role}</td>
                <td>{p.pool ?? "—"}</td>
                <td>{p.status}</td>
                <td>{p.joinedDay ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data?.people?.length ? <div className="nx-empty">nobody here yet</div> : null}
      </div>
    </>
  );
}

function PipelineView() {
  const { data, error, reload } = useApi<{ leads: Lead[]; pipeline: { total: number; dots: number; sold: number; byStatus: Record<string, number>; conversionPct: number } }>("/api/nexta/leads");
  const { data: people } = useApi<{ people: Person[] }>("/api/nexta/people");
  const [form, setForm] = useState({ name: "", company: "", phone: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const names = useMemo(() => new Map((people?.people ?? []).map((p) => [p.id, p.name])), [people]);

  async function add() {
    setMsg(null);
    try {
      await send("/api/nexta/leads", { name: form.name, company: form.company || undefined, phone: form.phone || undefined });
      setForm({ name: "", company: "", phone: "" });
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "could not add");
    }
  }

  async function move(lead: Lead, status: string, plan?: "1m" | "6m") {
    setMsg(null);
    try {
      await send(`/api/nexta/leads/${lead.id}/status`, { status, plan });
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "move refused");
    }
  }

  return (
    <>
      {error ? <div className="nx-err">{error}</div> : null}
      <div className="nx-grid" data-cols="4">
        <Kpi label="Leads" value={data?.pipeline.total ?? "—"} />
        <Kpi label="Dots" value={data?.pipeline.dots ?? "—"} foot="net score of the stage you reached" />
        <Kpi label="Sold" value={data?.pipeline.sold ?? "—"} />
        <Kpi label="Conversion" value={`${data?.pipeline.conversionPct ?? 0}%`} />
      </div>

      <div className="nx-card">
        <header>
          <h2>Stage board</h2>
          <span className="nx-sub">a lead never skips a stage</span>
        </header>
        <div className="nx-stages">
          {STAGES.map((s) => (
            <div className="nx-stage" key={s.key}>
              <span className="nx-role">{s.label}</span>
              <b>{data?.pipeline.byStatus[s.key] ?? 0}</b>
            </div>
          ))}
        </div>
      </div>

      <div className="nx-card">
        <header>
          <h2>New lead</h2>
          <span className="nx-sub">messages sent today count toward the intern target</span>
        </header>
        <div className="nx-form">
          <label className="nx-field">
            name
            <input className="nx-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="nx-field">
            company
            <input className="nx-input" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
          </label>
          <label className="nx-field">
            phone
            <input className="nx-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
        </div>
        <div className="nx-actions">
          <button className="nx-btn" disabled={form.name.trim().length < 1} onClick={add}>
            log lead
          </button>
        </div>
        {msg ? <div className="nx-err" style={{ marginTop: 10 }}>{msg}</div> : null}
      </div>

      <div className="nx-card">
        <header>
          <h2>Pipeline</h2>
          <span className="nx-sub">{data?.leads.length ?? 0} shown</span>
        </header>
        <table className="nx-table">
          <thead>
            <tr>
              <th>lead</th>
              <th>owner</th>
              <th>stage</th>
              <th>plan</th>
              <th>day</th>
              <th>move</th>
            </tr>
          </thead>
          <tbody>
            {(data?.leads ?? []).map((l) => (
              <tr key={l.id}>
                <td>
                  {l.name}
                  {l.company ? <span className="nx-sub"> · {l.company}</span> : null}
                </td>
                <td>{names.get(l.ownerId) ?? `#${l.ownerId}`}</td>
                <td>{l.status}</td>
                <td>{l.plan ?? "—"}</td>
                <td>{l.day}</td>
                <td>
                  <select
                    className="nx-select"
                    value={l.status}
                    onChange={(e) => {
                      const next = e.target.value;
                      void move(l, next, next === "sold" ? "6m" : undefined);
                    }}
                  >
                    {STAGES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data?.leads?.length ? <div className="nx-empty">the board is empty — log the first lead above</div> : null}
      </div>
    </>
  );
}

function TasksView() {
  const { data, error, reload } = useApi<{ tasks: Task[]; open: number }>("/api/nexta/tasks");
  const [form, setForm] = useState({ title: "", target: 1, kind: "outreach" });
  const [msg, setMsg] = useState<string | null>(null);

  async function add() {
    try {
      await send("/api/nexta/tasks", { title: form.title, target: form.target, kind: form.kind });
      setForm({ title: "", target: 1, kind: "outreach" });
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "could not assign");
    }
  }

  async function move(t: Task, status: string) {
    setMsg(null);
    try {
      await send(`/api/nexta/tasks/${t.id}/move`, { status, done: status === "approved" ? t.target : t.done });
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "move refused");
    }
  }

  return (
    <>
      {error ? <div className="nx-err">{error}</div> : null}
      <div className="nx-grid" data-cols="3">
        <Kpi label="Open tasks" value={data?.open ?? "—"} />
        <Kpi label="Waiting review" value={(data?.tasks ?? []).filter((t) => t.status === "submitted").length} />
        <Kpi label="Approved" value={(data?.tasks ?? []).filter((t) => t.status === "approved").length} />
      </div>
      <div className="nx-card">
        <header>
          <h2>Assign a task</h2>
          <span className="nx-sub">assignee claims, reviewer approves</span>
        </header>
        <div className="nx-form">
          <label className="nx-field">
            title
            <input className="nx-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>
          <label className="nx-field">
            target
            <input className="nx-input" type="number" min={1} value={form.target} onChange={(e) => setForm({ ...form, target: Number(e.target.value) })} />
          </label>
        </div>
        <div className="nx-actions">
          <button className="nx-btn" disabled={form.title.trim().length < 2} onClick={add}>
            assign
          </button>
        </div>
        {msg ? <div className="nx-err" style={{ marginTop: 10 }}>{msg}</div> : null}
      </div>
      <div className="nx-card">
        <header>
          <h2>Board</h2>
          <span className="nx-sub">{data?.tasks.length ?? 0} tasks</span>
        </header>
        <table className="nx-table">
          <thead>
            <tr>
              <th>task</th>
              <th>kind</th>
              <th>progress</th>
              <th>status</th>
              <th>action</th>
            </tr>
          </thead>
          <tbody>
            {(data?.tasks ?? []).map((t) => (
              <tr key={t.id}>
                <td>{t.title}</td>
                <td>{t.kind}</td>
                <td style={{ width: "22%" }}>
                  <div className="nx-bar" data-tone={t.done >= t.target ? undefined : "warn"}>
                    <i style={{ width: `${Math.min(100, Math.round((t.done / Math.max(1, t.target)) * 100))}%` }} />
                  </div>
                  <span className="nx-sub">
                    {t.done}/{t.target}
                  </span>
                </td>
                <td>{t.status}</td>
                <td>
                  {t.status === "open" ? (
                    <button className="nx-btn" data-variant="ghost" onClick={() => move(t, "claimed")}>
                      claim
                    </button>
                  ) : t.status === "claimed" ? (
                    <button className="nx-btn" data-variant="ghost" onClick={() => move(t, "submitted")}>
                      submit
                    </button>
                  ) : t.status === "submitted" ? (
                    <button className="nx-btn" onClick={() => move(t, "approved")}>
                      approve
                    </button>
                  ) : (
                    <span className="nx-sub">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data?.tasks?.length ? <div className="nx-empty">no tasks assigned yet</div> : null}
      </div>
    </>
  );
}

function PowView() {
  const { data, error, reload } = useApi<{ day: string; logs: PowLog[]; progress: Array<{ person: { id: number; name: string; role: string }; items: Array<{ kind: string; expected: number; actual: number; ok: boolean }> }> }>("/api/nexta/pow");
  const [personId, setPersonId] = useState<number | "">("");
  const [kind, setKind] = useState("outreach");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function log() {
    setMsg(null);
    try {
      await send("/api/nexta/pow", { personId, kind, units: 1, note });
      setNote("");
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "could not log");
    }
  }

  return (
    <>
      {error ? <div className="nx-err">{error}</div> : null}
      <div className="nx-card">
        <header>
          <h2>Log proof of work</h2>
          <span className="nx-sub">{data?.day ?? ""}</span>
        </header>
        <div className="nx-form">
          <label className="nx-field">
            person
            <select className="nx-select" value={personId} onChange={(e) => setPersonId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">choose…</option>
              {(data?.progress ?? []).map((p) => (
                <option key={p.person.id} value={p.person.id}>
                  {p.person.name} ({p.person.role})
                </option>
              ))}
            </select>
          </label>
          <label className="nx-field">
            kind
            <select className="nx-select" value={kind} onChange={(e) => setKind(e.target.value)}>
              {["outreach", "engagement", "post", "proof", "support", "fix"].map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label className="nx-field" style={{ gridColumn: "1 / -1" }}>
            what did you do
            <input className="nx-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="30 DMs to restaurants in Dhanmondi, 4 replies" />
          </label>
        </div>
        <div className="nx-actions">
          <button className="nx-btn" disabled={!personId || note.trim().length < 8} onClick={log}>
            log
          </button>
        </div>
        {msg ? <div className="nx-err" style={{ marginTop: 10 }}>{msg}</div> : null}
      </div>

      <div className="nx-card">
        <header>
          <h2>Today against expectation</h2>
          <span className="nx-sub">counted only after a reviewer accepts</span>
        </header>
        {(data?.progress ?? []).length === 0 ? <div className="nx-empty">nobody with a daily expectation yet</div> : null}
        {(data?.progress ?? []).map((p) => (
          <div key={p.person.id} style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 4 }}>
              <span>
                {p.person.name} <span className="nx-role">{p.person.role}</span>
              </span>
              <span className="nx-sub">
                {p.items.filter((i) => i.ok).length}/{p.items.length} targets met
              </span>
            </div>
            {p.items.map((i) => (
              <div key={i.kind} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, color: "#8797b2", marginBottom: 3 }}>
                <span style={{ width: 90 }}>{i.kind}</span>
                <div className="nx-bar" style={{ flex: 1 }} data-tone={i.ok ? undefined : "warn"}>
                  <i style={{ width: `${Math.min(100, Math.round((i.actual / Math.max(1, i.expected)) * 100))}%` }} />
                </div>
                <span>
                  {i.actual}/{i.expected}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="nx-card">
        <header>
          <h2>Log</h2>
          <span className="nx-sub">{data?.logs.length ?? 0} entries today</span>
        </header>
        <table className="nx-table">
          <thead>
            <tr>
              <th>person</th>
              <th>kind</th>
              <th>note</th>
              <th>status</th>
            </tr>
          </thead>
          <tbody>
            {(data?.logs ?? []).map((l) => (
              <tr key={l.id}>
                <td>#{l.personId}</td>
                <td>{l.kind}</td>
                <td>{l.note}</td>
                <td>{l.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data?.logs?.length ? <div className="nx-empty">no proof logged today</div> : null}
      </div>
    </>
  );
}

function ApprovalsView() {
  const { data, error, reload } = useApi<{ approvals: Approval[]; pending: number }>("/api/nexta/approvals");
  const [form, setForm] = useState({ kind: "campaign", title: "", summary: "" });
  const [msg, setMsg] = useState<string | null>(null);

  async function request() {
    try {
      await send("/api/nexta/approvals", form);
      setForm({ kind: "campaign", title: "", summary: "" });
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "could not request");
    }
  }

  async function decide(a: Approval, decision: "approved" | "rejected") {
    setMsg(null);
    try {
      await send(`/api/nexta/approvals/${a.id}/decide`, { decision });
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "decision refused");
    }
  }

  return (
    <>
      {error ? <div className="nx-err">{error}</div> : null}
      <div className="nx-card">
        <header>
          <h2>Ask for approval</h2>
          <span className="nx-sub">chain order is fixed per kind</span>
        </header>
        <div className="nx-form">
          <label className="nx-field">
            kind
            <select className="nx-select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {["campaign", "finance", "community_health", "custom"].map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label className="nx-field">
            title
            <input className="nx-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>
          <label className="nx-field" style={{ gridColumn: "1 / -1" }}>
            summary
            <input className="nx-input" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
          </label>
        </div>
        <div className="nx-actions">
          <button className="nx-btn" disabled={form.title.trim().length < 3} onClick={request}>
            request
          </button>
        </div>
        {msg ? <div className="nx-err" style={{ marginTop: 10 }}>{msg}</div> : null}
      </div>

      <div className="nx-grid" data-cols="2">
        {(data?.approvals ?? []).map((a) => (
          <div className="nx-approval" key={a.id}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <strong style={{ fontSize: 13 }}>{a.title}</strong>
              <span className="nx-chip" data-tone={a.status === "pending" ? "warn" : "ok"}>
                {a.status}
              </span>
            </div>
            <div className="nx-sub">{a.summary || a.kind}</div>
            <div className="nx-chain">
              {a.chain.map((role, i) => (
                <span key={`${a.id}-${role}-${i}`} data-state={i + 1 < a.currentStep ? "done" : i + 1 === a.currentStep && a.status === "pending" ? "now" : undefined}>
                  {i > 0 ? "→ " : ""}
                  {role}
                </span>
              ))}
            </div>
            {a.status === "pending" ? (
              <div className="nx-actions">
                <button className="nx-btn" onClick={() => decide(a, "approved")}>
                  approve
                </button>
                <button className="nx-btn" data-variant="danger" onClick={() => decide(a, "rejected")}>
                  reject
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
      {!data?.approvals?.length ? <div className="nx-card"><div className="nx-empty">no approvals yet</div></div> : null}
    </>
  );
}

function SalaryView() {
  const { data, error } = useApi<{ month: string; rows: SalaryRow[]; rules: unknown[] }>("/api/nexta/salary");
  return (
    <>
      {error ? <div className="nx-err">{error}</div> : null}
      <div className="nx-grid" data-cols="3">
        <Kpi label="Month" value={data?.month ?? "—"} />
        <Kpi label="People on payroll" value={data?.rows.length ?? "—"} />
        <Kpi label="Rules set" value={data?.rules.length ?? 0} foot="defaults apply where a rule is missing" />
      </div>
      <div className="nx-card">
        <header>
          <h2>Run</h2>
          <span className="nx-sub">points decide the bonus, never the role</span>
        </header>
        <table className="nx-table">
          <thead>
            <tr>
              <th>person</th>
              <th>role</th>
              <th>base</th>
              <th>points</th>
              <th>bonus</th>
              <th>total</th>
            </tr>
          </thead>
          <tbody>
            {(data?.rows ?? []).map((r) => (
              <tr key={r.person.id}>
                <td>{r.person.name}</td>
                <td>{r.person.role}</td>
                <td>৳{r.salary.base}</td>
                <td>{r.salary.points}</td>
                <td>৳{r.salary.bonus}</td>
                <td>
                  <strong>৳{r.salary.total}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data?.rows?.length ? <div className="nx-empty">no interns on payroll yet</div> : null}
      </div>
    </>
  );
}

function SettingsView({ limits }: { limits?: Me["limits"] }) {
  const { data, error, reload } = useApi<{ settings: { defaultTargetPoints: number; dailyMsgTarget: number; maxInternsPerManager: number; timezone: string; powReviewRequired: boolean } | null }>("/api/nexta/settings");
  const [form, setForm] = useState<{ defaultTargetPoints: number; dailyMsgTarget: number; maxInternsPerManager: number; timezone: string; powReviewRequired: boolean } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const s = form ?? data?.settings ?? null;

  async function save() {
    if (!s) return;
    setMsg(null);
    try {
      await send("/api/nexta/settings", s, "PATCH");
      reload();
      setMsg("saved");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "could not save");
    }
  }

  return (
    <>
      {error ? <div className="nx-err">{error}</div> : null}
      <div className="nx-card">
        <header>
          <h2>Workspace settings</h2>
          <span className="nx-sub">{limits ? `hard ceiling: ${limits.maxInternsPerManager} interns per manager` : ""}</span>
        </header>
        {s ? (
          <>
            <div className="nx-form">
              <label className="nx-field">
                default target points
                <input className="nx-input" type="number" value={s.defaultTargetPoints} onChange={(e) => setForm({ ...s, defaultTargetPoints: Number(e.target.value) })} />
              </label>
              <label className="nx-field">
                daily message target
                <input className="nx-input" type="number" value={s.dailyMsgTarget} onChange={(e) => setForm({ ...s, dailyMsgTarget: Number(e.target.value) })} />
              </label>
              <label className="nx-field">
                interns per manager
                <input className="nx-input" type="number" value={s.maxInternsPerManager} onChange={(e) => setForm({ ...s, maxInternsPerManager: Number(e.target.value) })} />
              </label>
              <label className="nx-field">
                timezone
                <input className="nx-input" value={s.timezone} onChange={(e) => setForm({ ...s, timezone: e.target.value })} />
              </label>
            </div>
            <div className="nx-actions">
              <button className="nx-btn" onClick={save}>
                save
              </button>
            </div>
          </>
        ) : (
          <div className="nx-empty">no settings row yet — it is created with the workspace</div>
        )}
        {msg ? <div className="nx-sub" style={{ marginTop: 10 }}>{msg}</div> : null}
      </div>
    </>
  );
}
