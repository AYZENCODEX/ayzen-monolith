// components/coaching/okas/admin-shell.tsx - the chrome for the Okass admin portal
// served under /admin on the Okass host.
//
// This is deliberately separate from CoachingShell: /coaching is the operator console
// and keeps its own tree, while /admin is the owner console with the specced
// Batch / Teacher / Individual / Student / Guardian hierarchy. Both read the same
// workspace session (`/api/coaching/me`) and the same permissions, so nothing here
// invents an identity or a second auth path.
//
// The sidebar is a real tree: each group is a button that expands/collapses its rows
// (state persisted per browser), the active group opens itself, and a detail page
// hangs a third-level record row under its list row, exactly like the approved demo.
// Mobile gets the same tree in a drawer plus a four-tab bottom bar.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  BookOpen,
  ChevronDown,
  CornerDownRight,
  GraduationCap,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  Menu,
  Search,
  ShieldCheck,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { Av } from "@/components/coaching/okas/ui";
import { OkassMark } from "@/components/coaching/okas/logo";
import {
  OKAS_ADMIN_NAV,
  okasAdminActiveGroup,
  okasAdminActiveItem,
  okasAdminActiveItemLabel,
  okasAdminActiveSection,
  okasAdminRecordRef,
  okasAdminViewPath,
  type OkasAdminNavEntry,
  type OkasAdminView,
} from "@/lib/okas-admin-nav";
import "@/styles/okas.css";

const OPEN_KEY = "okas.admin.nav.open";

function readOpen(): string[] {
  try {
    const raw = localStorage.getItem(OPEN_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === "string");
  } catch {
    return [];
  }
}

function groupIcon(key: string): ReactNode {
  switch (key) {
    case "batch":
      return <BookOpen />;
    case "teacher":
      return <GraduationCap />;
    case "student":
      return <Users />;
    case "guardian":
      return <ShieldCheck />;
    default:
      return <LayoutGrid />;
  }
}

function itemIcon(key: string): ReactNode {
  switch (key) {
    case "individual":
      return <UserRound />;
    case "overview":
      return <LayoutDashboard />;
    case "money":
      return <Wallet />;
    case "support":
      return <LifeBuoy />;
    default:
      return <LayoutGrid />;
  }
}

function Brand() {
  return (
    <div className="okas-brand">
      <OkassMark size={30} />
      <div style={{ minWidth: 0 }}>
        <div className="okas-brand-name">okass</div>
        <div className="okas-brand-sub">Admin console</div>
      </div>
    </div>
  );
}

/**
 * One row of the tree. `recordLabel` is the human name of the record currently open
 * (a batch name, a teacher name, ...), so the third-level row reads like the demo
 * instead of showing a bare id.
 */
function AdminNav({
  role,
  view,
  recordLabel,
  open,
  onToggle,
  onNavigate,
}: {
  role: string;
  view: OkasAdminView;
  recordLabel?: string;
  open: string[];
  onToggle: (key: string) => void;
  onNavigate?: () => void;
}) {
  const activeItem = okasAdminActiveItem(view);
  const recordRef = okasAdminRecordRef(view);

  return (
    <nav className="okas-nav" aria-label="Admin">
      {OKAS_ADMIN_NAV.map((section) => {
        const entries = section.entries.filter((entry) => {
          if (entry.kind === "item") return can(role, entry.permission);
          return entry.items.some((i) => can(role, i.permission));
        });
        if (entries.length === 0) return null;
        return (
          <div className="okas-nav-group" key={section.key}>
            <div className="okas-nav-label" aria-hidden="true">
              <span>{section.label}</span>
            </div>
            <div className="okas-nav-section">
              {entries.map((entry: OkasAdminNavEntry) => {
                if (entry.kind === "item") {
                  const active = activeItem === entry.key;
                  return (
                    <Link
                      key={entry.key}
                      href={entry.path}
                      className="okas-nav-item"
                      data-active={active}
                      aria-current={active ? "page" : undefined}
                      onClick={onNavigate}
                    >
                      {itemIcon(entry.key)}
                      <span>{entry.label}</span>
                    </Link>
                  );
                }
                const items = entry.items.filter((i) => can(role, i.permission));
                const isOpen = open.includes(entry.key);
                const holdsActive = activeItem != null && items.some((i) => i.key === activeItem);
                return (
                  <div key={entry.key} style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                    <button
                      type="button"
                      className="okas-nav-item"
                      data-open={isOpen}
                      aria-expanded={isOpen}
                      onClick={() => onToggle(entry.key)}
                      style={{ fontWeight: 550 }}
                    >
                      {groupIcon(entry.key)}
                      <span>{entry.label}</span>
                      <ChevronDown
                        className="okas-nav-chev"
                        data-open={isOpen}
                        size={13}
                        style={{ marginLeft: "auto" }}
                      />
                    </button>
                    {isOpen && (
                      <>
                        {items.map((item) => {
                          const active = activeItem === item.key;
                          return (
                            <Link
                              key={item.key}
                              href={item.path}
                              className="okas-nav-item"
                              data-depth="2"
                              data-active={active}
                              aria-current={active ? "page" : undefined}
                              onClick={onNavigate}
                            >
                              <span>{item.label}</span>
                            </Link>
                          );
                        })}
                        {holdsActive && recordRef && recordLabel && (
                          <Link
                            href={okasAdminViewPath(view)}
                            className="okas-nav-item"
                            data-depth="3"
                            data-active="true"
                            aria-current="page"
                            title={recordLabel}
                            onClick={onNavigate}
                          >
                            <CornerDownRight />
                            <span>{recordLabel}</span>
                          </Link>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

const MOBILE_TABS = [
  { label: "Batches", path: "/admin/batches", icon: <BookOpen /> },
  { label: "Teachers", path: "/admin/teachers", icon: <GraduationCap /> },
  { label: "Students", path: "/admin/students", icon: <Users /> },
  { label: "Guardians", path: "/admin/guardians", icon: <ShieldCheck /> },
];

function tabActive(location: string, path: string): boolean {
  const here = location.split("?")[0] ?? "";
  if (path === "/admin/students") {
    // The flat list lives under /admin/students/individual but is a student view.
    return here === "/admin/students" || here.startsWith("/admin/students/");
  }
  return here === path || here.startsWith(`${path}/`);
}

export function AdminShell({
  view,
  recordLabel,
  children,
}: {
  view: OkasAdminView;
  /** Page title / subtitle for the record row and the topbar crumbs. */
  title?: string;
  sub?: string;
  recordLabel?: string;
  children: ReactNode;
}) {
  const [drawer, setDrawer] = useState(false);
  const [q, setQ] = useState("");
  const [location, navigate] = useLocation();
  const { data, isLoading, isError, refetch } = useCoachingMe();

  const activeGroup = okasAdminActiveGroup(view);
  const [open, setOpen] = useState<string[]>(() => {
    const stored = readOpen();
    return activeGroup && !stored.includes(activeGroup) ? [...stored, activeGroup] : stored;
  });

  // Opening a different group (say Batch -> Teacher) must reveal it, otherwise the
  // active row is invisible on a cold load.
  useEffect(() => {
    if (!activeGroup) return;
    setOpen((prev) => (prev.includes(activeGroup) ? prev : [...prev, activeGroup]));
  }, [activeGroup]);

  useEffect(() => {
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(open));
    } catch {
      // Private mode / quota: the tree still works, it just will not remember.
    }
  }, [open]);

  const toggle = (key: string) =>
    setOpen((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const today = useMemo(
    () =>
      new Date().toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "Asia/Dhaka",
      }),
    [],
  );

  if (isLoading) {
    return (
      <div className="okas okas-admin-console" style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--ok-muted)", fontSize: 13 }}>
          <span className="okas-skel" style={{ width: 26, height: 26, borderRadius: 9 }} />
          Loading workspace…
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="okas okas-admin-console" style={{ display: "grid", placeItems: "center", minHeight: "100vh", padding: 20 }}>
        <div className="okas-card" style={{ maxWidth: 380 }}>
          <div className="okas-card-title">Admin portal load kora jai nai</div>
          <div className="okas-sub" style={{ marginBottom: 12 }}>
            Workspace session asheni. Abar try koro — session expire hote pare.
          </div>
          <div className="okas-inline">
            <button type="button" className="okas-btn" data-variant="primary" onClick={() => void refetch()}>
              Retry
            </button>
            <Link href="/coaching" className="okas-btn">
              Coaching console
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if ("needsSetup" in data) {
    return (
      <div className="okas okas-admin-console" style={{ display: "grid", placeItems: "center", minHeight: "100vh", padding: 20 }}>
        <div className="okas-card" style={{ maxWidth: 400 }}>
          <div style={{ marginBottom: 12 }}>
            <OkassMark size={40} />
          </div>
          <div className="okas-card-title">Workspace setup hoyni</div>
          <div className="okas-sub" style={{ marginBottom: 12 }}>
            Admin portal kholte age coaching workspace create korte hobe. Setup ta coaching console theke hoy.
          </div>
          <Link href="/coaching" className="okas-btn" data-variant="primary">
            Coaching setup-e jao
          </Link>
        </div>
      </div>
    );
  }

  const role = data.role;
  const allowed = can(role, "admin.view");
  const sectionKey = okasAdminActiveSection(view);
  const sectionLabel = OKAS_ADMIN_NAV.find((s) => s.key === sectionKey)?.label ?? "Admin";
  const itemLabel = okasAdminActiveItemLabel(view) ?? "Overview";
  const initials = (data.workspace?.name ?? "OK").slice(0, 2).toUpperCase();

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    navigate(`/admin/students?q=${encodeURIComponent(term)}`);
  }

  if (!allowed) {
    return (
      <div className="okas okas-admin-console" style={{ display: "grid", placeItems: "center", minHeight: "100vh", padding: 20 }}>
        <div className="okas-card" style={{ maxWidth: 400 }}>
          <div className="okas-card-title">Admin access nai</div>
          <div className="okas-sub" style={{ marginBottom: 12 }}>
            Ei workspace-e tomar role <b>{role}</b> — admin console khulte admin permission lagbe.
          </div>
          <Link href="/coaching" className="okas-btn" data-variant="primary">
            Coaching console
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="okas okas-admin-console">
      <div className="okas-shell">
        <aside className="okas-sidebar">
          <Brand />
          <button type="button" className="okas-switcher" onClick={() => navigate("/admin")}>
            <span
              style={{
                width: 22, height: 22, borderRadius: 7, background: "var(--ok-forest)", display: "grid",
                placeItems: "center", fontSize: 9, fontWeight: 800, color: "#FFFFFF", flex: "0 0 auto",
              }}
            >
              {initials}
            </span>
            <span style={{ minWidth: 0 }}>
              <span
                className="okas-switcher-name"
                style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {data.workspace.name}
              </span>
              <span className="okas-switcher-meta" style={{ display: "block" }}>
                {data.workspace.planKey} plan
              </span>
            </span>
            <ChevronDown className="okas-switcher-chev" size={14} />
          </button>

          <AdminNav role={role} view={view} recordLabel={recordLabel} open={open} onToggle={toggle} />

          <div className="okas-sidebar-foot">
            <Link href="/coaching" className="okas-nav-item" data-depth="2">
              <LayoutGrid />
              <span>Coaching console</span>
            </Link>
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
              <span>{sectionLabel}</span>
              <span className="okas-crumbs-sep">/</span>
              <span>{itemLabel}</span>
              {recordLabel && (
                <>
                  <span className="okas-crumbs-sep">/</span>
                  <b>{recordLabel}</b>
                </>
              )}
            </div>
            <div className="okas-topbar-right">
              <form className="okas-search" onSubmit={submitSearch} role="search">
                <Search size={13} />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search student, phone, batch"
                  aria-label="Search students"
                />
                <span className="okas-kbd">↵</span>
              </form>
              <span className="okas-term okas-hide-sm">{today}</span>
              <Link href="/coaching" className="okas-icon-btn" aria-label="Coaching console" title="Coaching console">
                <LayoutGrid />
              </Link>
            </div>
          </header>

          <div className="okas-mobile-head">
            <button
              type="button"
              className="okas-icon-btn"
              aria-label="Open menu"
              aria-expanded={drawer}
              onClick={() => setDrawer(true)}
            >
              <Menu />
            </button>
            <OkassMark size={26} />
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 12.5, fontWeight: 700, letterSpacing: "-0.01em",
                  whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                }}
              >
                {recordLabel ?? itemLabel}
              </div>
              <div style={{ fontSize: 10, color: "var(--ok-muted)" }}>{data.workspace.name}</div>
            </div>
          </div>

          <main className="okas-content">{children}</main>
        </div>
      </div>

      <nav className="okas-bottomnav" aria-label="Admin">
        {MOBILE_TABS.map((t) => (
          <Link key={t.path} href={t.path} data-active={tabActive(location, t.path)}>
            {t.icon}
            <span>{t.label}</span>
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setDrawer(true)}
          data-active={drawer}
          style={{
            flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3,
            background: "none", border: 0, fontSize: 9.5, fontWeight: 600,
            color: "var(--ok-muted)", padding: "5px 0",
          }}
        >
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
              <button
                type="button"
                className="okas-icon-btn"
                style={{ marginLeft: "auto" }}
                aria-label="Close"
                onClick={() => setDrawer(false)}
              >
                <X />
              </button>
            </div>
            <div className="okas-drawer-body">
              <AdminNav
                role={role}
                view={view}
                recordLabel={recordLabel}
                open={open}
                onToggle={toggle}
                onNavigate={() => setDrawer(false)}
              />
            </div>
            <div className="okas-drawer-foot">
              <Link href="/coaching" className="okas-btn" data-block="true" onClick={() => setDrawer(false)}>
                <LayoutGrid /> Coaching console
              </Link>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
