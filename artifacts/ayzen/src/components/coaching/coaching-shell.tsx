import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell, BookOpen, CalendarDays, ChevronDown, ClipboardCheck, CreditCard, FileText, GraduationCap,
  LayoutDashboard, Menu, MessageSquare, ReceiptText, Search, Settings, ShieldCheck, Smartphone,
  Sparkles, TrendingUp, Users, Wallet, X,
} from "lucide-react";
import type { NavItem } from "@ayzen/coaching-core";
import { getApiBase } from "@/lib/api-base";
import { useConsoleSummary } from "@/lib/coaching-extras-api";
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
  return fetch(`${getApiBase()}/api/coaching${path}`, {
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
      return r.json();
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

/* ---------- nav model ---------- */

interface FlatItem { key: string; label: string; path: string; permission: string }

/** Sidebar tree: group > section > page. Anything unlisted lands in Growth > More. */
const TREE: Record<string, [string, string]> = {
  "/coaching/console": ["Home", "Overview"],
  "/coaching/calendar": ["Home", "Overview"],
  "/coaching/inbox": ["Home", "Overview"],
  "/coaching/batches": ["Academics", "Batches"],
  "/coaching/batches/progress": ["Academics", "Batches"],
  "/coaching/presence": ["Academics", "Attendance"],
  "/coaching/presence/report": ["Academics", "Attendance"],
  "/coaching/students/tests": ["Academics", "Tests"],
  "/coaching/students": ["People", "Students"],
  "/coaching/students/progress": ["People", "Students"],
  "/coaching/guardians": ["People", "Guardians"],
  "/coaching/messages": ["People", "Guardians"],
  "/coaching/teachers": ["People", "Teachers"],
  "/coaching/payments": ["Finance", "Collect"],
  "/coaching/payments/record": ["Finance", "Collect"],
  "/coaching/payments/due": ["Finance", "Collect"],
  "/coaching/payments/verify": ["Finance", "Collect"],
  "/coaching/payments/invoices": ["Finance", "Records"],
  "/coaching/payments/history": ["Finance", "Records"],
  "/coaching/payments/revenue": ["Finance", "Reports"],
  "/coaching/payments/expenses": ["Finance", "Reports"],
  "/coaching/payments/discounts": ["Finance", "Records"],
  "/coaching/subscription": ["Workspace", "Plan"],
  "/coaching/plans": ["Workspace", "Plan"],
  "/coaching/settings": ["Workspace", "Settings"],
  "/coaching/privacy": ["Workspace", "Settings"],
  "/coaching/notes": ["Workspace", "Settings"],
  "/coaching/admin": ["Workspace", "Admin"],
};

const GROUP_ICON: Record<string, ReactNode> = {
  Home: <LayoutDashboard />,
  Academics: <BookOpen />,
  People: <Users />,
  Finance: <Wallet />,
  Workspace: <Settings />,
};

const ICON_OF: Record<string, ReactNode> = {
  "/coaching/console": <LayoutDashboard />,
  "/coaching/presence": <ClipboardCheck />,
  "/coaching/calendar": <CalendarDays />,
  "/coaching/batches": <BookOpen />,
  "/coaching/batches/progress": <TrendingUp />,
  "/coaching/presence/report": <FileText />,
  "/coaching/students": <Users />,
  "/coaching/students/tests": <GraduationCap />,
  "/coaching/students/progress": <TrendingUp />,
  "/coaching/guardians": <ShieldCheck />,
  "/coaching/notes": <Sparkles />,
  "/coaching/payments": <Wallet />,
  "/coaching/payments/due": <CreditCard />,
  "/coaching/payments/verify": <ShieldCheck />,
  "/coaching/payments/invoices": <ReceiptText />,
  "/coaching/batches/payment": <Wallet />,
  "/coaching/subscription": <CreditCard />,
  "/coaching/messages": <MessageSquare />,
  "/coaching/settings": <Settings />,
  "/coaching/requests": <ClipboardCheck />,
  "/coaching/inbox": <ClipboardCheck />,
  "/coaching/plans": <BookOpen />,
  "/coaching/payments/record": <CreditCard />,
  "/coaching/admin": <ShieldCheck />,
  "/coaching/teachers": <GraduationCap />,
  "/coaching/payments/history": <FileText />,
  "/coaching/payments/revenue": <TrendingUp />,
  "/coaching/payments/discounts": <ReceiptText />,
  "/coaching/payments/expenses": <Wallet />,
};

/** Human labels tuned for the console (server labels are long-form menu names). */
const LABEL_OF: Record<string, string> = {
  "/coaching/presence": "Today",
  "/coaching/presence/report": "Absent & late",
  "/coaching/payments": "Overview",
  "/coaching/payments/due": "Alerts",
  "/coaching/payments/verify": "Requests",
  "/coaching/students/tests": "Tests & marks",
  "/coaching/students/progress": "Progress",
  "/coaching/subscription": "Subscription",
  "/coaching/messages": "Message log",
  "/coaching/requests": "Absence & backup",
  "/coaching/inbox": "Inbox",
  "/coaching/plans": "Plans",
  "/coaching/admin": "Admin",
  "/coaching/teachers": "Teachers",
  "/coaching/payments/record": "Receive",
  "/coaching/payments/history": "History",
  "/coaching/payments/revenue": "Revenue",
  "/coaching/students": "Student list",
};

/** Pages that exist in the client but not in the server nav list (added this cycle). */
const CLIENT_EXTRAS: FlatItem[] = [
  { key: "calendar", label: "Class calendar", path: "/coaching/calendar", permission: "batches.view" },
  { key: "inbox", label: "Inbox", path: "/coaching/inbox", permission: "requests.view" },
  { key: "admin", label: "Admin", path: "/coaching/admin", permission: "admin.view" },
  { key: "teachers", label: "Teachers", path: "/coaching/teachers", permission: "admin.view" },
  { key: "pay-discounts", label: "Discounts", path: "/coaching/payments/discounts", permission: "payments.view" },
  { key: "pay-expenses", label: "Expenses", path: "/coaching/payments/expenses", permission: "payments.view" },
  { key: "payments-record", label: "Take payment", path: "/coaching/payments/record", permission: "payments.view" },
];

/** Routes that only act as a create form; they live behind page CTAs, not the sidebar. */
const HIDDEN = new Set(["/coaching/batches/new", "/coaching/students/new"]);

const GROUP_ORDER = ["Home", "Academics", "People", "Finance", "Workspace"];

function flatten(nav: NavItem[]): FlatItem[] {
  const out: FlatItem[] = [];
  const walk = (items: NavItem[], inherited: string) => {
    for (const item of items) {
      const permission = item.permission ?? inherited;
      if (item.children?.length) walk(item.children, permission);
      else if (item.path) out.push({ key: item.key, label: item.label, path: item.path, permission });
    }
  };
  walk(nav, "students.view");
  return out;
}

type NavSection = { section: string; items: FlatItem[] };
type NavGroup = { group: string; items: FlatItem[]; sections: NavSection[] };

function useGroupedNav(nav: NavItem[]): NavGroup[] {
  return useMemo(() => {
    const flat = flatten(nav);
    const seen = new Set(flat.map((i) => i.path));
    for (const extra of CLIENT_EXTRAS) {
      if (seen.has(extra.path)) continue;
      // Only surface the calendar to roles that can already see batches.
      if (flat.some((i) => i.path === "/coaching/batches")) flat.push(extra);
    }
    const groups = new Map<string, Map<string, FlatItem[]>>();
    for (const item of flat) {
      if (HIDDEN.has(item.path)) continue;
      const [group, section] = TREE[item.path] ?? ["Workspace", "More"];
      const sections = groups.get(group) ?? new Map<string, FlatItem[]>();
      const list = sections.get(section) ?? [];
      list.push({ ...item, label: LABEL_OF[item.path] ?? item.label });
      sections.set(section, list);
      groups.set(group, sections);
    }
    return GROUP_ORDER.filter((g) => groups.has(g)).map((g) => {
      const sections = [...groups.get(g)!.entries()].map(([section, items]) => ({ section, items }));
      return { group: g, sections, items: sections.flatMap((x) => x.items) };
    });
  }, [nav]);
}

const MOBILE_TABS = [
  { label: "Console", path: "/coaching/console", icon: <LayoutDashboard /> },
  { label: "Students", path: "/coaching/students", icon: <Users /> },
  { label: "Register", path: "/coaching/m/attendance", icon: <ClipboardCheck /> },
  { label: "Fees", path: "/coaching/payments", icon: <Wallet /> },
];

function isActive(location: string, path: string): boolean {
  if (location === path) return true;
  // "/coaching/students" should stay lit on a student detail page, but not steal "/coaching/students/tests".
  if (path === "/coaching/messages") return location.startsWith("/coaching/messages");
  if (path === "/coaching/students/tests") return location === path || location.startsWith("/coaching/tests");
  if (path === "/coaching/teachers") return location.startsWith("/coaching/teachers/");
  if (path === "/coaching/inbox") return location.startsWith("/coaching/inbox");
  if (path === "/coaching/students") return location.startsWith("/coaching/students/view") || location.startsWith("/coaching/students/new");
  if (path === "/coaching/batches") return location.startsWith("/coaching/batches/") && !HIDDEN.has("/coaching/batches") && !location.startsWith("/coaching/batches/progress") && !location.startsWith("/coaching/batches/new");
  return false;
}

function NavList({ groups, badges, onNavigate }: { groups: NavGroup[]; badges: Record<string, { count: number; tone?: "warn" | "danger" }>; onNavigate?: () => void }) {
  const [location] = useLocation();
  // Three levels: group > section > page. Every group and section collapses; the one
  // holding the current page opens itself, and what the user opened is remembered.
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
  const count = (items: FlatItem[]) => items.reduce((n, i) => n + (badges[i.path]?.count ?? 0), 0);
  const tone = (items: FlatItem[]) => items.map((i) => badges[i.path]).find((b) => b && b.count > 0)?.tone;
  return (
    <nav className="okas-nav">
      {groups.map(({ group, items, sections }) => {
        const hasActive = items.some((i) => isActive(location, i.path));
        const open = hasActive || opened.includes(group);
        const alert = count(items);
        return (
          <div className="okas-nav-group" key={group} data-open={open}>
            <button type="button" className="okas-nav-label" aria-expanded={open} onClick={() => toggle(group)}>
              {GROUP_ICON[group]}<span>{group}</span>
              {!open && alert > 0 && <span className="okas-badge" data-tone={tone(items)}>{alert > 99 ? "99+" : alert}</span>}
              <ChevronDown className="okas-nav-chev" size={13} data-open={open} />
            </button>
            {open && sections.map(({ section, items: pages }) => {
              const sKey = `${group}/${section}`;
              const single = sections.length === 1 && pages.length === 1;
              const sOpen = single || pages.some((i) => isActive(location, i.path)) || opened.includes(sKey);
              const sAlert = count(pages);
              return (
                <div className="okas-nav-section" key={sKey}>
                  {!single && (
                    <button type="button" className="okas-nav-sub" aria-expanded={sOpen} onClick={() => toggle(sKey)}>
                      <ChevronDown className="okas-nav-chev" size={11} data-open={sOpen} />
                      <span>{section}</span>
                      {!sOpen && sAlert > 0 && <span className="okas-badge" data-tone={tone(pages)}>{sAlert > 99 ? "99+" : sAlert}</span>}
                    </button>
                  )}
                  {sOpen && pages.map((item) => {
                    const badge = badges[item.path];
                    return (
                      <Link key={item.key} href={item.path} onClick={onNavigate} className="okas-nav-item" data-depth={single ? "1" : "2"} data-active={isActive(location, item.path)}>
                        {ICON_OF[item.path] ?? <LayoutDashboard />}
                        <span>{item.label}</span>
                        {badge && badge.count > 0 && <span className="okas-badge" data-tone={badge.tone}>{badge.count > 99 ? "99+" : badge.count}</span>}
                      </Link>
                    );
                  })}
                </div>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <div className="okas-brand">
      <OkassMark size={32} />
      <div>
        <div className="okas-brand-name" style={{ textTransform: "none", letterSpacing: "-0.02em", fontSize: 17, fontWeight: 700 }}>okass</div>
        <div className="okas-brand-sub">Coaching console</div>
      </div>
    </div>
  );
}

export function CoachingShell({ title, children }: { title: string; children?: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const [q, setQ] = useState("");
  const [location, navigate] = useLocation();
  const { data, isLoading, isError } = useCoachingMe();

  const canConsole = !isLoading && !!data && !("needsSetup" in data);
  const { data: summary } = useConsoleSummary(14, canConsole);

  const groups = useGroupedNav(data && !("needsSetup" in data) ? data.nav : []);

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

  const activeItem = groups.flatMap((g) => g.items).find((i) => i.path === location);
  const pageLabel = activeItem?.label ?? title;
  const groupLabel = groups.find((g) => g.items.some((i) => i.path === location))?.group ?? "Workspace";
  const today = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
  const month = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Asia/Dhaka" });

  const badges: Record<string, { count: number; tone?: "warn" | "danger" }> = {
    "/coaching/payments/due": { count: summary?.money.overdueCount ?? 0, tone: "danger" },
    "/coaching/payments/verify": { count: summary?.money.pendingClaims ?? 0, tone: "warn" },
    "/coaching/inbox": { count: (summary?.money.overdueCount ?? 0) + (summary?.money.pendingClaims ?? 0), tone: (summary?.money.overdueCount ?? 0) > 0 ? "danger" : "warn" },
    "/coaching/messages": { count: summary?.messages.failed ?? 0, tone: "danger" },
    "/coaching/presence": { count: 0 },
  };
  const alerts = (summary?.money.pendingClaims ?? 0) + (summary?.messages.failed ?? 0) + (summary?.money.overdueCount ?? 0);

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
            <span style={{ width: 20, height: 20, borderRadius: 6, background: "linear-gradient(150deg,#2fe3c4,#128474)", display: "grid", placeItems: "center", fontSize: 9, fontWeight: 800, color: "#04231e", flex: "0 0 auto" }}>
              {data.workspace.name.slice(0, 2).toUpperCase()}
            </span>
            <span style={{ minWidth: 0 }}>
              <span className="okas-switcher-name" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{data.workspace.name}</span>
              <span className="okas-switcher-meta" style={{ display: "block" }}>{data.role} · {data.workspace.planKey}</span>
            </span>
            <ChevronDown className="okas-switcher-chev" size={14} />
          </button>

          <NavList groups={groups} badges={badges} />

          <div className="okas-sidebar-foot">
            <Link href="/coaching/settings" className="okas-nav-item" data-active={location === "/coaching/settings"}>
              <Settings />
              <span>Settings</span>
            </Link>
            <div className="okas-user">
              <Av name={data.workspace.name} id={data.workspace.id} size="sm" />
              <div style={{ minWidth: 0 }}>
                <div className="okas-user-name">{data.role}</div>
                <div className="okas-user-role">{data.workspace.planKey} plan</div>
              </div>
            </div>
          </div>
        </aside>

        <div className="okas-main">
          <header className="okas-topbar">
            <div className="okas-crumbs">
              <span>{groupLabel}</span>
              <span className="okas-crumbs-sep">/</span>
              <b>{pageLabel}</b>
            </div>
            <div className="okas-topbar-right">
              <form className="okas-search" onSubmit={submitSearch} role="search">
                <Search size={13} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search students, phone, batch" aria-label="Search students" />
                <span className="okas-kbd">↵</span>
              </form>
              <span className="okas-term">{month}</span>
              <span className="okas-term">{today}</span>
              <Link href="/coaching/messages" className="okas-icon-btn" aria-label="Message log">
                <Bell />
                {alerts > 0 && <i className="okas-dot" />}
              </Link>
              <Link href="/coaching/settings" className="okas-icon-btn" aria-label="Settings">
                <Settings />
              </Link>
            </div>
          </header>

          <div className="okas-mobile-head">
            <button type="button" className="okas-icon-btn" aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)}>
              <Menu />
            </button>
            <OkassMark size={28} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "-0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pageLabel}</div>
              <div style={{ fontSize: 10, color: "var(--ok-muted)" }}>{data.workspace.name}</div>
            </div>
          </div>

          <main className="okas-content">{children}</main>
        </div>
      </div>

      <nav className="okas-bottomnav" aria-label="Primary">
        {MOBILE_TABS.filter((t) => t.path !== "/coaching/m/attendance" || groups.some((g) => g.items.some((i) => i.path === "/coaching/presence"))).map((t) => (
          <Link key={t.path} href={t.path} data-active={location === t.path || (t.path === "/coaching/students" && location.startsWith("/coaching/students/"))}>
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
          <aside className="okas-drawer" style={{ width: "min(86vw, 320px)" }}>
            <div className="okas-drawer-head">
              <Brand />
              <button type="button" className="okas-icon-btn" style={{ marginLeft: "auto" }} aria-label="Close" onClick={() => setDrawer(false)}>
                <X />
              </button>
            </div>
            <div className="okas-drawer-body">
              <NavList groups={groups} badges={badges} onNavigate={() => setDrawer(false)} />
              <Link href="/coaching/m/attendance" className="okas-nav-item" onClick={() => setDrawer(false)}>
                <Smartphone />
                <span>Mobile register</span>
              </Link>
            </div>
            <div className="okas-drawer-foot">
              <Link href="/coaching/settings" className="okas-btn" data-block="true" onClick={() => setDrawer(false)}>
                <Settings /> Settings
              </Link>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
