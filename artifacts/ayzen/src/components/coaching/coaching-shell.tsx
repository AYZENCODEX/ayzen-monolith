import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell, BookOpen, Building2, CalendarDays, ChevronDown, ClipboardCheck, CreditCard, FileText,
  GraduationCap, KeyRound, LayoutDashboard, Menu, MessageSquare, MoreHorizontal, Plug, ReceiptText,
  Search, Settings, ShieldCheck, Smartphone, Sparkles, TrendingUp, Users, Wallet, X,
} from "lucide-react";
import { can, type NavItem } from "@ayzen/coaching-core";
import { getApiBase } from "@/lib/api-base";
import { boundedFetch } from "@/lib/coaching-http";
import { useConsoleSummary } from "@/lib/coaching-extras-api";
import { isOkassMe, summaryCounts } from "@/lib/okass-payload";
import { Av } from "@/components/coaching/okas/ui";
import { OkassMark } from "@/components/coaching/okas/logo";
import "@/styles/okas.css";

interface MeResponse {
  workspace: { id: number; name: string; planKey: string; status: string };
  role: string;
  nav: NavItem[];
}

function token(): string {
  return localStorage.getItem("ayzen_token") ?? sessionStorage.getItem("ayzen_token") ?? "";
}

async function api(path: string, init?: RequestInit) {
  // Bounded like coachingFetch: /me gates the whole shell, so a stalled request
  // used to mean a permanent "Loading workspace…" screen.
  return boundedFetch(`${getApiBase()}/api/coaching${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}`, ...(init?.headers ?? {}) },
  });
}

export function useCoachingMe() {
  return useQuery<MeResponse | { needsSetup: true }>({
    queryKey: ["coaching", "me"],
    queryFn: async () => {
      const r = await api("/me");
      if (r.status === 404) return { needsSetup: true as const };
      if (!r.ok) throw new Error("Failed to load workspace");
      // A 2xx body that is not a workspace (empty body, gateway page, a stale
      // `{"error":...}`) used to reach the shell and throw on `data.workspace.name`,
      // which killed every Okass route with the generic "Reference ..." page.
      // Fail here instead so the shell shows its own retry card.
      const body: unknown = await r.json().catch(() => null);
      if (!isOkassMe(body)) throw new Error("Workspace response was malformed");
      return body as MeResponse;
    },
  });
}

function SetupWorkspace() {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();

  async function submit() {
    setBusy(true); setError(null);
    const r = await api("/workspace", { method: "POST", body: JSON.stringify({ name }) });
    setBusy(false);
    if (!r.ok) { setError("Name dite hobe (max 120 char)."); return; }
    await qc.invalidateQueries({ queryKey: ["coaching", "me"] });
  }

  return (
    <div className="okas" style={{ display: "grid", placeItems: "center", minHeight: "100vh", padding: 20 }}>
      <div className="okas-card" style={{ width: "100%", maxWidth: 380, padding: 20 }}>
        <div style={{ marginBottom: 12 }}><OkassMark size={40} /></div>
        <h1 className="okas-h1" style={{ fontSize: 20 }}>Coaching setup</h1>
        <p className="okas-sub" style={{ marginBottom: 14 }}>Tomar coaching/centre er naam dao.</p>
        <input className="okas-input" style={{ width: "100%", height: 36 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rahim Sir's Academy" />
        {error && <div className="okas-error" style={{ marginTop: 10 }}>{error}</div>}
        <button disabled={busy || !name.trim()} onClick={submit} className="okas-btn" data-variant="primary" data-block="true" data-size="lg" style={{ marginTop: 12 }}>
          {busy ? "Creating..." : "Create workspace"}
        </button>
      </div>
    </div>
  );
}

/* ---------- sidebar model ----------
   The sidebar follows the PR #59 demo tree exactly: Console; Batch > Dashboard,
   Attendance, Schedules, Inbox; Academics > Test Progress, Notes; Finance > Payments,
   Request, Payment Method, Revenue; Subscriptions; Settings > Security, Developer Key,
   Connector. Every entry still routes to a real page and is permission gated, so a
   teacher role simply sees fewer rows. Screens the demo does not list (student list,
   guardians, admin portal, plans, ...) stay reachable under a collapsed "More" group
   so no existing route loses its entry point. */

interface FlatItem { key: string; label: string; path: string; permission: string }

type SpecLeaf = { key: string; label: string; path: string; permission: string; icon: ReactNode };
type SpecEntry =
  | { kind: "item"; key: string; label: string; path: string; permission: string; icon: ReactNode }
  | { kind: "group"; key: string; label: string; icon: ReactNode; children: SpecLeaf[] };

const SIDEBAR: SpecEntry[] = [
  { kind: "item", key: "console", label: "Console", path: "/coaching/console", permission: "console.view", icon: <LayoutDashboard /> },
  {
    kind: "group", key: "batch", label: "Batch", icon: <BookOpen />,
    children: [
      { key: "batch-dashboard", label: "Dashboard", path: "/coaching/batches", permission: "batches.view", icon: <BookOpen /> },
      { key: "attendance", label: "Attendance", path: "/coaching/presence", permission: "presence.mark", icon: <ClipboardCheck /> },
      { key: "schedules", label: "Schedules", path: "/coaching/calendar", permission: "batches.view", icon: <CalendarDays /> },
      { key: "inbox", label: "Inbox", path: "/coaching/inbox", permission: "requests.view", icon: <MessageSquare /> },
    ],
  },
  {
    kind: "group", key: "academics", label: "Academics", icon: <GraduationCap />,
    children: [
      { key: "test-progress", label: "Test Progress", path: "/coaching/tests", permission: "students.view", icon: <TrendingUp /> },
      { key: "notes", label: "Notes", path: "/coaching/notes", permission: "notes.manage", icon: <Sparkles /> },
    ],
  },
  {
    kind: "group", key: "finance", label: "Finance", icon: <Wallet />,
    children: [
      { key: "payments", label: "Payments", path: "/coaching/payments", permission: "payments.view", icon: <Wallet /> },
      { key: "payment-request", label: "Request", path: "/coaching/payments/verify", permission: "payments.verify", icon: <ClipboardCheck /> },
      { key: "payment-method", label: "Payment Method", path: "/coaching/payments/method", permission: "payments.view", icon: <CreditCard /> },
      { key: "revenue", label: "Revenue", path: "/coaching/payments/revenue", permission: "payments.view", icon: <TrendingUp /> },
    ],
  },
  { kind: "item", key: "subscriptions", label: "Subscriptions", path: "/coaching/subscription", permission: "subscription.manage", icon: <ReceiptText /> },
  {
    kind: "group", key: "settings", label: "Settings", icon: <Settings />,
    children: [
      { key: "security", label: "Security", path: "/coaching/security", permission: "settings.manage", icon: <ShieldCheck /> },
      { key: "developer", label: "Developer Key", path: "/coaching/developer", permission: "settings.manage", icon: <KeyRound /> },
      { key: "connector", label: "Connector", path: "/coaching/connectors", permission: "settings.manage", icon: <Plug /> },
    ],
  },
];

/** Everything the spec does not list, so old routes keep an entry point. */
const MORE: FlatItem[] = [
  { key: "students", label: "Students", path: "/coaching/students", permission: "students.view" },
  { key: "students-enroll", label: "Enroll student", path: "/coaching/students/new", permission: "students.enroll" },
  { key: "students-progress", label: "Student progress", path: "/coaching/students/progress", permission: "students.view" },
  { key: "guardians", label: "Guardians", path: "/coaching/guardians", permission: "guardian.view" },
  { key: "messages", label: "Message log", path: "/coaching/messages", permission: "guardian.view" },
  { key: "teachers", label: "Teachers", path: "/coaching/teachers", permission: "admin.view" },
  { key: "admin", label: "Admin portal", path: "/coaching/admin", permission: "admin.view" },
  { key: "requests", label: "Absence & backup", path: "/coaching/requests", permission: "requests.view" },
  { key: "tests-entry", label: "Tests & marks", path: "/coaching/students/tests", permission: "tests.enter" },
  { key: "tests-results", label: "Test results", path: "/coaching/tests/results", permission: "students.view" },
  { key: "batch-progress", label: "Batch progress", path: "/coaching/batches/progress", permission: "batches.view" },
  { key: "presence-report", label: "Absent & late", path: "/coaching/presence/report", permission: "presence.view" },
  { key: "due-list", label: "Fee alerts", path: "/coaching/payments/due", permission: "payments.view" },
  { key: "take-payment", label: "Take payment", path: "/coaching/payments/record", permission: "payments.view" },
  { key: "invoices", label: "Invoices", path: "/coaching/payments/invoices", permission: "payments.view" },
  { key: "payments-history", label: "Payment history", path: "/coaching/payments/history", permission: "payments.view" },
  { key: "discounts", label: "Discounts", path: "/coaching/payments/discounts", permission: "payments.view" },
  { key: "expenses", label: "Expenses", path: "/coaching/payments/expenses", permission: "payments.view" },
  { key: "plans", label: "Plans", path: "/coaching/plans", permission: "console.view" },
  { key: "workspace-settings", label: "Workspace settings", path: "/coaching/settings", permission: "settings.manage" },
  { key: "privacy", label: "Privacy & data", path: "/coaching/privacy", permission: "settings.manage" },
  { key: "mobile", label: "Mobile register", path: "/coaching/m/attendance", permission: "presence.mark" },
];

const MORE_ICON: Record<string, ReactNode> = {
  "/coaching/students": <Users />,
  "/coaching/students/new": <Users />,
  "/coaching/students/progress": <TrendingUp />,
  "/coaching/students/tests": <GraduationCap />,
  "/coaching/guardians": <ShieldCheck />,
  "/coaching/messages": <MessageSquare />,
  "/coaching/teachers": <GraduationCap />,
  "/coaching/admin": <Building2 />,
  "/coaching/requests": <ClipboardCheck />,
  "/coaching/tests/results": <FileText />,
  "/coaching/batches/progress": <TrendingUp />,
  "/coaching/presence/report": <FileText />,
  "/coaching/payments/due": <CreditCard />,
  "/coaching/payments/record": <CreditCard />,
  "/coaching/payments/invoices": <ReceiptText />,
  "/coaching/payments/history": <FileText />,
  "/coaching/payments/discounts": <ReceiptText />,
  "/coaching/payments/expenses": <Wallet />,
  "/coaching/plans": <BookOpen />,
  "/coaching/settings": <Settings />,
  "/coaching/privacy": <ShieldCheck />,
  "/coaching/m/attendance": <Smartphone />,
};

const HIDDEN = new Set(["/coaching/batches/new", "/coaching/students/new"]);

/** Detail routes that should keep their parent row lit. */
const LIT_BY_PREFIX: [string, string[]][] = [
  ["/coaching/batches", ["/coaching/batches/view/", "/coaching/batches/edit/", "/coaching/batches/syllabus/", "/coaching/batches/merge", "/coaching/batches/progress"]],
  ["/coaching/students", ["/coaching/students/view/", "/coaching/students/edit/", "/coaching/students/360/"]],
  ["/coaching/teachers", ["/coaching/teachers/"]],
  ["/coaching/tests", ["/coaching/tests/results"]],
  ["/coaching/presence", ["/coaching/presence/batch/", "/coaching/presence/report"]],
  ["/coaching/inbox", ["/coaching/inbox/"]],
  ["/coaching/messages", ["/coaching/messages/templates", "/coaching/messages/broadcast"]],
];

function isActive(location: string, path: string): boolean {
  if (location === path) return true;
  const prefixes = LIT_BY_PREFIX.find(([base]) => base === path)?.[1] ?? [];
  return prefixes.some((p) => location.startsWith(p));
}

function NavRow({
  item, active, badge, onNavigate, depth,
}: {
  item: SpecLeaf | FlatItem; active: boolean; badge?: { count: number; tone?: "warn" | "danger" };
  onNavigate?: () => void; depth: 1 | 2;
}) {
  const icon = "icon" in item ? item.icon : MORE_ICON[item.path] ?? <LayoutDashboard />;
  return (
    <Link href={item.path} onClick={onNavigate} className="okas-nav-item" data-depth={String(depth)} data-active={active}>
      {icon}
      <span>{item.label}</span>
      {badge && badge.count > 0 && <span className="okas-badge" data-tone={badge.tone}>{badge.count > 99 ? "99+" : badge.count}</span>}
    </Link>
  );
}

function NavList({
  role, badges, onNavigate,
}: {
  role: string; badges: Record<string, { count: number; tone?: "warn" | "danger" }>; onNavigate?: () => void;
}) {
  const [location] = useLocation();
  const [opened, setOpened] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("okas.nav.open");
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
    } catch {
      return [];
    }
  });

  function toggle(key: string) {
    setOpened((prev) => {
      const next = prev.includes(key) ? prev.filter((g) => g !== key) : [...prev, key];
      try {
        localStorage.setItem("okas.nav.open", JSON.stringify(next));
      } catch {
        /* private mode: just do not persist */
      }
      return next;
    });
  }

  const allowed = (permission: string) => can(role, permission);
  const more = MORE.filter((m) => !HIDDEN.has(m.path) && allowed(m.permission));
  const moreActive = more.some((m) => isActive(location, m.path));
  const moreOpen = moreActive || opened.includes("more");
  const moreCount = more.reduce((n, m) => n + (badges[m.path]?.count ?? 0), 0);

  return (
    <nav className="okas-nav" aria-label="Okass modules">
      {SIDEBAR.map((entry) => {
        if (entry.kind === "item") {
          if (!allowed(entry.permission)) return null;
          return (
            <div className="okas-nav-group" key={entry.key}>
              <NavRow item={entry} active={isActive(location, entry.path)} badge={badges[entry.path]} onNavigate={onNavigate} depth={1} />
            </div>
          );
        }
        const kids = entry.children.filter((c) => allowed(c.permission));
        if (!kids.length) return null;
        const hasActive = kids.some((c) => isActive(location, c.path));
        const open = hasActive || opened.includes(entry.key);
        const count = kids.reduce((n, c) => n + (badges[c.path]?.count ?? 0), 0);
        const tone = kids.map((c) => badges[c.path]).find((b) => b && b.count > 0)?.tone;
        return (
          <div className="okas-nav-group" key={entry.key} data-open={open}>
            <button type="button" className="okas-nav-label" aria-expanded={open} onClick={() => toggle(entry.key)}>
              {entry.icon}
              <span>{entry.label}</span>
              {!open && count > 0 && <span className="okas-badge" data-tone={tone}>{count > 99 ? "99+" : count}</span>}
              <ChevronDown className="okas-nav-chev" data-open={open} />
            </button>
            {open && (
              <div className="okas-nav-section">
                {kids.map((leaf) => (
                  <NavRow key={leaf.key} item={leaf} active={isActive(location, leaf.path)} badge={badges[leaf.path]} onNavigate={onNavigate} depth={2} />
                ))}
              </div>
            )}
          </div>
        );
      })}

      {more.length > 0 && (
        <div className="okas-nav-group" data-open={moreOpen}>
          <button type="button" className="okas-nav-label" aria-expanded={moreOpen} onClick={() => toggle("more")}>
            <MoreHorizontal />
            <span>More</span>
            {!moreOpen && moreCount > 0 && <span className="okas-badge" data-tone="warn">{moreCount > 99 ? "99+" : moreCount}</span>}
            <ChevronDown className="okas-nav-chev" data-open={moreOpen} />
          </button>
          {moreOpen && (
            <div className="okas-nav-section">
              {more.map((item) => (
                <NavRow key={item.key} item={item} active={isActive(location, item.path)} badge={badges[item.path]} onNavigate={onNavigate} depth={2} />
              ))}
            </div>
          )}
        </div>
      )}
    </nav>
  );
}

function Brand() {
  return (
    <div className="okas-brand">
      <OkassMark size={30} />
      <div>
        <div className="okas-brand-name">okass</div>
        <div className="okas-brand-sub">Coaching console</div>
      </div>
    </div>
  );
}

function crumbFor(location: string): [string, string] {
  for (const entry of SIDEBAR) {
    if (entry.kind === "item") {
      if (isActive(location, entry.path)) return ["Console", entry.label];
      continue;
    }
    const child = entry.children.find((c) => isActive(location, c.path));
    if (child) return [entry.label, child.label];
  }
  const extra = MORE.find((m) => isActive(location, m.path));
  if (extra) return ["More", extra.label];
  return ["Okass", "Workspace"];
}

const MOBILE_TABS = [
  { label: "Console", path: "/coaching/console", icon: <LayoutDashboard /> },
  { label: "Batches", path: "/coaching/batches", icon: <BookOpen /> },
  { label: "Register", path: "/coaching/m/attendance", icon: <ClipboardCheck /> },
  { label: "Fees", path: "/coaching/payments", icon: <Wallet /> },
];

export function CoachingShell({ title, children }: { title: string; children?: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const [q, setQ] = useState("");
  const [location, navigate] = useLocation();
  const { data, isLoading, isError } = useCoachingMe();

  const ready = !isLoading && !!data && !("needsSetup" in data);
  const { data: summary } = useConsoleSummary(14, ready);

  const badges = useMemo<Record<string, { count: number; tone?: "warn" | "danger" }>>(() => {
    // Never read `summary.money.x` directly: a partial summary used to throw here
    // and take the whole shell down with it.
    const a = summaryCounts(summary);
    return {
      "/coaching/payments/due": { count: a.overdue, tone: "danger" },
      "/coaching/payments/verify": { count: a.pendingClaims, tone: "warn" },
      "/coaching/payments": { count: a.pendingClaims, tone: "warn" },
      "/coaching/inbox": { count: a.overdue + a.pendingClaims, tone: a.overdue > 0 ? "danger" : "warn" },
      "/coaching/messages": { count: a.failedMessages, tone: "danger" },
    };
  }, [summary]);

  if (isLoading) {
    return (
      <div className="okas" style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--ok-muted)", fontSize: 13 }}>
          <span className="okas-skel" style={{ width: 26, height: 26, borderRadius: 9 }} />
          Loading workspace…
        </div>
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="okas" style={{ display: "grid", placeItems: "center", minHeight: "100vh", padding: 20 }}>
        <div className="okas-card" style={{ maxWidth: 360 }}>
          <div className="okas-card-title">Workspace load kora jai nai</div>
          <div className="okas-sub" style={{ marginBottom: 12 }}>Abar try koro — session expire hote pare.</div>
          <button className="okas-btn" data-variant="primary" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
  if ("needsSetup" in data) return <SetupWorkspace />;

  const [groupLabel, pageLabel] = crumbFor(location);
  const headline = pageLabel === "Workspace" ? title : pageLabel;
  const role = data.role;
  const today = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
  const month = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Asia/Dhaka" });
  const alerts = summaryCounts(summary).total;
  const initials = (data.workspace?.name ?? "OK").slice(0, 2).toUpperCase();

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    navigate(`/coaching/students?q=${encodeURIComponent(term)}`);
  }

  return (
    <div className="okas">
      <div className="okas-shell">
        <aside className="okas-sidebar">
          <Brand />
          <button type="button" className="okas-switcher">
            <span
              style={{
                width: 22, height: 22, borderRadius: 7, background: "var(--ok-forest)", display: "grid",
                placeItems: "center", fontSize: 9, fontWeight: 800, color: "#FFFFFF", flex: "0 0 auto",
              }}
            >
              {initials}
            </span>
            <span style={{ minWidth: 0 }}>
              <span className="okas-switcher-name" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{data.workspace.name}</span>
              <span className="okas-switcher-meta" style={{ display: "block" }}>{data.workspace.planKey} plan</span>
            </span>
            <ChevronDown className="okas-switcher-chev" size={14} />
          </button>

          <NavList role={role} badges={badges} />

          <div className="okas-sidebar-foot">
            <div className="okas-user">
              <Av name={data.workspace.name} id={data.workspace.id} size="sm" />
              <div style={{ minWidth: 0 }}>
                <div className="okas-user-name">{role}</div>
                <div className="okas-user-role">{data.workspace.name}</div>
              </div>
            </div>
          </div>
        </aside>

        <div className="okas-main">
          <header className="okas-topbar">
            <div className="okas-crumbs">
              <span>{groupLabel}</span>
              <span className="okas-crumbs-sep">/</span>
              <b>{headline}</b>
            </div>
            <div className="okas-topbar-right">
              <form className="okas-search" onSubmit={submitSearch} role="search">
                <Search size={13} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search students, phone, batch" aria-label="Search students" />
                <span className="okas-kbd">↵</span>
              </form>
              <span className="okas-term">{today}</span>
              <span className="okas-term okas-hide-sm">{month}</span>
              <Link href="/coaching/inbox" className="okas-icon-btn" aria-label="Inbox">
                <Bell />
                {alerts > 0 && <i className="okas-dot" />}
              </Link>
              <Link href="/coaching/settings" className="okas-icon-btn" aria-label="Workspace settings">
                <Settings />
              </Link>
            </div>
          </header>

          <div className="okas-mobile-head">
            <button type="button" className="okas-icon-btn" aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)}>
              <Menu />
            </button>
            <OkassMark size={26} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "-0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{headline}</div>
              <div style={{ fontSize: 10, color: "var(--ok-muted)" }}>{data.workspace.name}</div>
            </div>
          </div>

          <main className="okas-content">{children}</main>
        </div>
      </div>

      <nav className="okas-bottomnav" aria-label="Primary">
        {MOBILE_TABS.filter((t) => t.path !== "/coaching/m/attendance" || can(role, "presence.mark")).map((t) => (
          <Link key={t.path} href={t.path} data-active={isActive(location, t.path)}>
            {t.icon}
            <span>{t.label}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setDrawer(true)} data-active={drawer} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, background: "none", border: 0, fontSize: 9.5, fontWeight: 600, color: "var(--ok-muted)", padding: "5px 0" }}>
          <Menu />
          <span>More</span>
        </button>
      </nav>

      {drawer && (
        <>
          <button type="button" className="okas-drawer-scrim" aria-label="Close menu" onClick={() => setDrawer(false)} />
          <aside className="okas-drawer">
            <div className="okas-drawer-head">
              <Brand />
              <button type="button" className="okas-icon-btn" style={{ marginLeft: "auto" }} aria-label="Close" onClick={() => setDrawer(false)}>
                <X />
              </button>
            </div>
            <div className="okas-drawer-body">
              <NavList role={role} badges={badges} onNavigate={() => setDrawer(false)} />
            </div>
            <div className="okas-drawer-foot">
              <Link href="/coaching/settings" className="okas-btn" data-block="true" onClick={() => setDrawer(false)}>
                <Settings /> Workspace settings
              </Link>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
