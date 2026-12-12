// components/coaching/okas/admin-shell.tsx - chrome for the Okass owner console (/admin).
//
// Visual layer ported from the approved v4 demo: charcoal-green sidebar with the
// Academic tree (Batch / Teacher / Individual / Student / Guardian), a cream canvas,
// a breadcrumb + scope line topbar, and a page footer. Structure and behaviour are
// unchanged from the previous shell: same /api/coaching/me gate, same permission
// filtering, same localStorage-persisted open groups, same mobile drawer, and a
// detail record nests under its list row exactly as the demo shows it.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  Bell,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Monitor,
  Presentation,
  Search,
  UserRound,
  UsersRound,
  Wallet,
  X,
} from "lucide-react";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { useAdminOverview, useGuardianDirectory, useOkasDashboard, useTeachers } from "@/lib/okas-api";
import {
  OKAS_ADMIN_NAV,
  okasAdminActiveGroup,
  okasAdminActiveItem,
  okasAdminActiveItemLabel,
  okasAdminActiveSection,
  okasAdminListPath,
  okasAdminRecordRef,
  okasAdminViewPath,
  type OkasAdminNavSection,
  type OkasAdminView,
} from "@/lib/okas-admin-nav";
import { OkassMark } from "@/components/coaching/okas/logo";
import { Av, fmtInt, initials } from "@/components/coaching/okas/admin-ui";
import "@/styles/okas-admin.css";

const OPEN_KEY = "okas.admin.nav.open";
/** Sidebar collapsed state (demo page 31). Persisted so the choice survives a reload. */
const COLLAPSE_KEY = "okas.admin.nav.collapsed";

export type AdminShellProps = {
  view: OkasAdminView;
  /** Document <title> suffix and the fallback crumb for a record we could not load. */
  title: string;
  /** One line under the page/search chrome describing the scope of the data. */
  sub?: string;
  /** Human label of the open record, e.g. "Batch 12 · HSC Physics". */
  recordLabel?: string;
  children: ReactNode;
};

const GROUP_ICONS: Record<string, ReactNode> = {
  batch: <Layers size={14} />,
  teacher: <Presentation size={14} />,
  individual: <UserRound size={14} />,
  student: <GraduationCap size={14} />,
  guardian: <UsersRound size={14} />,
  overview: <LayoutDashboard size={14} />,
  money: <Wallet size={14} />,
  support: <LifeBuoy size={14} />,
};

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function readOpen(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(OPEN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

/**
 * Sidebar counts are the demo's badge numbers, filled from the same endpoints the
 * pages read. A count is only shown when its query has actually answered - never a
 * placeholder zero - so a slow or failed endpoint cannot look like an empty workspace.
 */
function useNavCounts() {
  const batches = useOkasDashboard("active");
  const teachers = useTeachers();
  const guardians = useGuardianDirectory();
  const overview = useAdminOverview(30);

  return useMemo(() => {
    const counts: Record<string, number> = {};
    if (batches.data) counts["batch-list"] = batches.data.batches.length;
    if (teachers.data) counts["teacher-list"] = teachers.data.teachers.length;
    if (guardians.data) counts["guardian-list"] = guardians.data.totals.guardians;
    if (overview.data) {
      counts["student-list"] = overview.data.students;
      counts["individual"] = overview.data.students;
      counts["support"] = overview.data.support.reduce((n, s) => n + (s.status === "open" ? s.n : 0), 0);
    }
    return counts;
  }, [batches.data, teachers.data, guardians.data, overview.data]);
}

/** Plan usage card in the sidebar footer. Students used vs the plan's limit. */
function PlanCard({ used, limit, planName }: { used: number; limit: number | null; planName: string | null }) {
  const pct = limit && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="oax-plan">
      <div className="oax-plan-hd">
        <span>Plan</span>
        <b>{planName ?? "workspace"}</b>
      </div>
      <div className="oax-plan-bar">
        <i style={{ width: `${limit ? pct : 0}%` }} />
      </div>
      <div className="oax-plan-note">
        {limit ? `${fmtInt(used)} of ${fmtInt(limit)} students · ${pct}%` : `${fmtInt(used)} students · no plan limit set`}
      </div>
    </div>
  );
}

function NavTree({
  sections,
  view,
  counts,
  open,
  toggle,
  onNavigate,
  recordLabel,
}: {
  sections: readonly OkasAdminNavSection[];
  view: OkasAdminView;
  counts: Record<string, number>;
  open: Record<string, boolean>;
  toggle: (key: string) => void;
  onNavigate?: () => void;
  recordLabel?: string;
}) {
  const activeItem = okasAdminActiveItem(view);
  const activeGroup = okasAdminActiveGroup(view);
  const activeSection = okasAdminActiveSection(view);
  const recordRef = okasAdminRecordRef(view);
  const listPath = okasAdminListPath(view);

  return (
    <nav className="oax-nav" aria-label="Admin">
      {sections.map((section) => (
        <div className="oax-nav-sec" key={section.key}>
          <div className="oax-nav-label">{section.label}</div>
          {section.entries.map((entry) => {
            if (entry.kind === "item") {
              const isActive = activeItem === entry.key;
              return (
                <Link
                  key={entry.key}
                  href={entry.path}
                  className="oax-row"
                  data-active={isActive}
                  data-depth="1"
                  aria-current={isActive ? "page" : undefined}
                  onClick={onNavigate}
                >
                  {GROUP_ICONS[entry.key] ?? <LayoutDashboard size={14} />}
                  <span className="oax-row-t">{entry.label}</span>
                  {counts[entry.key] != null ? <span className="oax-count">{fmtInt(counts[entry.key])}</span> : null}
                </Link>
              );
            }

            const groupOpen = open[entry.key] ?? activeGroup === entry.key;
            const groupActive = activeGroup === entry.key;
            const childActive = entry.items.some((i) => i.key === activeItem);
            return (
              <div key={entry.key}>
                <button
                  type="button"
                  className="oax-row"
                  data-depth="1"
                  data-open={groupOpen}
                  data-active={false}
                  aria-expanded={groupOpen}
                  onClick={() => toggle(entry.key)}
                  style={childActive ? { color: "#fff" } : undefined}
                >
                  {GROUP_ICONS[entry.key] ?? <LayoutDashboard size={14} />}
                  <span className="oax-row-t">{entry.label}</span>
                  {entry.items[0] && counts[entry.items[0].key] != null ? (
                    <span className="oax-count" style={{ marginLeft: "auto" }}>
                      {fmtInt(counts[entry.items[0].key])}
                    </span>
                  ) : null}
                  <ChevronDown className="oax-chev" size={12} data-open={groupOpen} style={{ marginLeft: entry.items[0] && counts[entry.items[0].key] != null ? 4 : "auto" }} />
                </button>
                {groupOpen
                  ? entry.items.map((item) => {
                      const isActive = activeItem === item.key;
                      return (
                        <div key={item.key}>
                          <Link
                            href={item.path}
                            className="oax-row"
                            data-depth="2"
                            data-active={isActive}
                            aria-current={isActive ? "page" : undefined}
                            onClick={onNavigate}
                          >
                            <span className="oax-row-t">{item.label}</span>
                          </Link>
                          {/* The demo nests the open record under its list row. */}
                          {isActive && recordRef ? (
                            <Link
                              href={okasAdminViewPath(view)}
                              className="oax-row"
                              data-depth="3"
                              data-active
                              onClick={onNavigate}
                              title={listPath ?? undefined}
                            >
                              <span className="oax-row-t">{recordLabel ?? `#${recordRef}`}</span>
                            </Link>
                          ) : null}
                        </div>
                      );
                    })
                  : null}
              </div>
            );
          })}
          {section.key === "academic" && activeSection === "academic" ? <span hidden /> : null}
        </div>
      ))}
    </nav>
  );
}

export function AdminShell({ view, title, sub, recordLabel, children }: AdminShellProps) {
  const me = useCoachingMe();
  const [, navigate] = useLocation();
  const counts = useNavCounts();
  const overview = useAdminOverview(30);
  const [open, setOpen] = useState<Record<string, boolean>>(() => (typeof localStorage === "undefined" ? {} : readOpen()));
  const [collapsed, setCollapsed] = useState<boolean>(() => (typeof localStorage === "undefined" ? false : readCollapsed()));
  const toggleCollapsed = () => {
    setCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        /* private mode: the sidebar still collapses for this session */
      }
      return next;
    });
  };
  const [drawer, setDrawer] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    document.title = `${title} · Okass admin`;
  }, [title]);

  useEffect(() => {
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(open));
    } catch {
      /* private mode: open state just does not persist */
    }
  }, [open]);

  // A detail view always reveals the group it lives in, even if the user closed it.
  useEffect(() => {
    const g = okasAdminActiveGroup(view);
    if (g) setOpen((prev) => (prev[g] ? prev : { ...prev, [g]: true }));
  }, [view]);

  useEffect(() => {
    setDrawer(false);
  }, [view]);

  const toggle = (key: string) =>
    setOpen((prev) => ({ ...prev, [key]: !(prev[key] ?? okasAdminActiveGroup(view) === key) }));

  const sections = useMemo(
    () =>
      OKAS_ADMIN_NAV.map((s) => ({
        ...s,
        entries: s.entries.filter((e) => (e.kind === "item" ? true : e.items.length > 0)),
      })),
    [],
  );

  if (me.isLoading) {
    return (
      <div className="oax oax-gate">
        <div className="oax-gate-card" aria-busy="true">
          <div className="oax-skel" style={{ height: 16, width: "45%", marginBottom: 10 }} />
          <div className="oax-skel" style={{ height: 12, width: "80%", marginBottom: 7 }} />
          <div className="oax-skel" style={{ height: 12, width: "62%" }} />
        </div>
      </div>
    );
  }

  if (me.error) {
    return (
      <div className="oax oax-gate">
        <div className="oax-gate-card">
          <div className="oax-gate-t">Workspace load hoyni</div>
          <div className="oax-gate-s">API theke workspace asheni. Connection check kore abar try koro.</div>
          <button type="button" className="oax-btn" data-v="primary" onClick={() => me.refetch()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  const data = me.data;
  if (!data || "needsSetup" in data) {
    return (
      <div className="oax oax-gate">
        <div className="oax-gate-card">
          <div className="oax-gate-t">Workspace setup baki</div>
          <div className="oax-gate-s">Ei account er kono coaching workspace nei. Setup korte /coaching e jao.</div>
          <Link href="/coaching" className="oax-btn" data-v="primary">
            Open coaching console
          </Link>
        </div>
      </div>
    );
  }

  const allowed = (perm: string) => {
    try {
      return can(data.role, perm as never);
    } catch {
      return true;
    }
  };
  const permitted = sections
    .map((s) => ({
      ...s,
      entries: s.entries.filter((e) => (e.kind === "item" ? allowed(e.permission) : e.items.some((i) => allowed(i.permission)))),
    }))
    .filter((s) => s.entries.length > 0);

  const ws = data.workspace;
  const owner = overview.data?.owner ?? null;
  const ownerName = owner?.username || owner?.email || ws.name;
  const plan = overview.data?.plan ?? null;
  const usedStudents = overview.data?.students ?? 0;
  const openTickets = counts["support"] ?? 0;

  const crumbSection = OKAS_ADMIN_NAV.find((s) => s.key === okasAdminActiveSection(view))?.label ?? "Admin";
  const crumbItem = okasAdminActiveItemLabel(view);
  const listPath = okasAdminListPath(view);
  const isRecord = Boolean(okasAdminRecordRef(view));

  const navProps = { sections: permitted, view, counts, open, toggle, recordLabel };

  return (
    <div className="oax">
      <div className="oax-shell" data-collapsed={collapsed ? "true" : undefined}>
        <aside className="oax-side" data-collapsed={collapsed ? "true" : undefined}>
          <div className="oax-brand">
            <OkassMark size={26} />
            <div>
              <div className="oax-brand-name">
                Okass <span className="oax-brand-pro">PRO</span>
              </div>
              <div className="oax-brand-sub">
                <i /> owner console
              </div>
            </div>
            <button
              type="button"
              className="oax-collapse"
              onClick={toggleCollapsed}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
            >
              {collapsed ? <ChevronsRight size={13} /> : <ChevronsLeft size={13} />}
            </button>
          </div>

          <Link href="/admin" className="oax-ws" title="Workspace overview">
            <span className="oax-ws-tile">{initials(ws.name)}</span>
            <span style={{ minWidth: 0 }}>
              <span className="oax-ws-name">{ws.name}</span>
              <span className="oax-ws-meta">{plan?.name ?? ws.planKey} · {ws.status}</span>
            </span>
            <ChevronDown size={12} />
          </Link>

          <NavTree {...navProps} />

          <div className="oax-side-foot">
            <PlanCard used={usedStudents} limit={plan?.studentLimit ?? null} planName={plan?.name ?? null} />
            <div className="oax-who">
              <Av name={ownerName} id={ws.id} size="lg" />
              <div style={{ minWidth: 0 }}>
                <div className="oax-who-name" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {ownerName}
                </div>
                <div className="oax-who-role">{data.role.replace(/_/g, " ")}</div>
              </div>
              <Link href="/coaching" className="oax-ibtn" title="Teacher console" style={{ marginLeft: "auto", width: 27, height: 27, background: "rgba(255,255,255,.06)", borderColor: "rgba(255,255,255,.1)", color: "#dbe7e0" }}>
                <LogOut size={12} />
              </Link>
            </div>
          </div>
        </aside>

        <div className="oax-main">
          <div className="oax-mobile-head">
            <button type="button" className="oax-ibtn" onClick={() => setDrawer(true)} aria-label="Open menu">
              <Menu size={16} />
            </button>
            <span style={{ display: "flex", alignItems: "center", gap: 7, fontWeight: 700, fontSize: 13 }}>
              <OkassMark size={20} /> {title}
            </span>
            <Link href="/admin/support" className="oax-ibtn" style={{ marginLeft: "auto" }} aria-label="Support">
              <Bell size={15} />
            </Link>
          </div>

          <header className="oax-top">
            <div className="oax-crumb">
              <Link href="/admin">Admin</Link>
              <span className="oax-crumb-sep">/</span>
              <span>{crumbSection}</span>
              {crumbItem ? (
                <>
                  <span className="oax-crumb-sep">/</span>
                  {isRecord && listPath ? (
                    <Link href={listPath}>{crumbItem}</Link>
                  ) : (
                    <span className="oax-crumb-here">{crumbItem}</span>
                  )}
                </>
              ) : null}
              {isRecord && recordLabel ? (
                <>
                  <span className="oax-crumb-sep">/</span>
                  <span className="oax-crumb-here">{recordLabel}</span>
                </>
              ) : null}
            </div>
            {sub ? <span className="oax-scope">{sub}</span> : null}

            <div className="oax-top-right">
              <form
                className="oax-search"
                onSubmit={(e) => {
                  e.preventDefault();
                  const term = q.trim();
                  navigate(term ? `/admin/students?q=${encodeURIComponent(term)}` : "/admin/students");
                }}
              >
                <Search size={13} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search students, batches, guardians…" aria-label="Search" />
                <span className="oax-kbd">⌘K</span>
              </form>
              <Link href="/admin/support" className="oax-ibtn" title="Support tickets">
                <Bell size={15} />
                {openTickets > 0 ? <span className="oax-ibtn-dot">{openTickets > 9 ? "9+" : openTickets}</span> : null}
              </Link>
              <Link href="/coaching" className="oax-me" title="Teacher console">
                <Av name={ownerName} id={ws.id} />
                <div>
                  <div className="oax-me-name">{ownerName}</div>
                  <div className="oax-me-role">{ws.name}</div>
                </div>
                <ChevronDown size={12} style={{ color: "var(--oax-mute)" }} />
              </Link>
            </div>
          </header>

          <main className="oax-content">{children}</main>
          <div className="oax-foot">
            <span>
              Okass Owner Console · <b>live workspace data</b> · amounts in BDT · Asia/Dhaka
            </span>
            <span>{`v4 hierarchy · ${todayLabel()}`}</span>
          </div>
        </div>
      </div>

      {drawer ? (
        <>
          <button type="button" className="oax-scrim" aria-label="Close menu" onClick={() => setDrawer(false)} />
          <div className="oax-drawer" role="dialog" aria-modal="true">
            <div className="oax-drawer-head">
              <OkassMark size={22} />
              <span style={{ fontWeight: 700, color: "#fff", fontSize: 14 }}>Okass</span>
              <button type="button" className="oax-ibtn" onClick={() => setDrawer(false)} aria-label="Close">
                <X size={15} />
              </button>
            </div>
            <NavTree {...navProps} onNavigate={() => setDrawer(false)} />
            <div className="oax-side-foot">
              <PlanCard used={usedStudents} limit={plan?.studentLimit ?? null} planName={plan?.name ?? null} />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function todayLabel(): string {
  return new Date().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });
}

/** Bottom nav for phones - the four Academic lists plus the portal. */
export function AdminMobileNav({ active }: { active: string | null }) {
  const items = [
    { key: "batch-list", label: "Batches", path: "/admin/batches", icon: <Layers size={16} /> },
    { key: "teacher-list", label: "Teachers", path: "/admin/teachers", icon: <Presentation size={16} /> },
    { key: "student-list", label: "Students", path: "/admin/students", icon: <GraduationCap size={16} /> },
    { key: "guardian-list", label: "Guardians", path: "/admin/guardians", icon: <UsersRound size={16} /> },
    { key: "overview", label: "Portal", path: "/admin", icon: <Monitor size={16} /> },
  ];
  return (
    <nav className="oax-bottomnav" aria-label="Admin sections">
      {items.map((i) => (
        <Link key={i.key} href={i.path} data-active={active === i.key}>
          {i.icon}
          <span>{i.label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Small shared money cell so every table renders BDT the same way. */
export function Money({ bdt }: { bdt: number | null | undefined }) {
  const v = bdt ?? 0;
  return <span className="oax-num">{v ? `${fmtInt(v)}` : "—"}</span>;
}
