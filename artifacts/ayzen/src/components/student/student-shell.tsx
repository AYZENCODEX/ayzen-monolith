/**
 * Shell for the standalone student app at `/student`.
 *
 * Deliberately separate from components/coaching/coaching-shell.tsx: that shell
 * is the staff console (workspace switcher, batch rail, admin nav). A student
 * gets five tabs and nothing else, so there is no staff affordance to hide and
 * no nav item a student could click into.
 *
 * The role gate lives on the SERVER (`assertStudentSurfaceRole` in
 * portal/student-app.ts answers 403 for staff roles). This shell renders the
 * four states `GET /api/portal/student/overview` can actually produce:
 *   - NO_STUDENT_RECORD: the account exists but is not linked to a student.
 *   - STAFF_ACCOUNT_NOT_STUDENT / ROLE_UNRESOLVED: a staff or roleless login.
 *   - NO_TOKEN: no/expired session, so we say so and point at sign-in instead
 *     of painting an empty dashboard that looks like "you have no data".
 *   - anything else (5xx, network): a real error panel with a retry.
 */

import { type ReactNode, useState } from "react";
import { Link, useLocation } from "wouter";
import { Bell, CalendarDays, CreditCard, Home, LayoutGrid, BookOpen, LogOut, ShieldAlert, RefreshCw, WifiOff, CalendarCheck2, CalendarClock, ClipboardCheck, ClipboardList, Inbox, Menu, PanelLeftClose, PanelLeftOpen, MessageCircleQuestion, TrendingUp, UserRound, Users, X } from "lucide-react";
import { OkassMark } from "@/components/coaching/okas/logo";
import { useOverview, useInbox, StudentApiError } from "@/lib/student-app-api";
import { Loading } from "@/components/coaching/okas/ui";
import "@/styles/okas.css";
import "@/styles/student-app.css";
import "@/styles/student-rail.css";

const TABS = [
  { href: "/student", label: "Home", icon: Home, match: (p: string) => p === "/student" },
  { href: "/student/schedule", label: "Schedule", icon: CalendarDays, match: (p: string) => p.startsWith("/student/schedule") || p.startsWith("/student/classes") },
  { href: "/student/learn", label: "Learn", icon: BookOpen, match: (p: string) => p.startsWith("/student/learn") },
  { href: "/student/fees", label: "Fees", icon: CreditCard, match: (p: string) => p.startsWith("/student/fees") },
  { href: "/student/more", label: "More", icon: LayoutGrid, match: (p: string) => !["/student", "/student/schedule", "/student/learn", "/student/fees"].includes(p) && !p.startsWith("/student/classes") },
];

/**
 * Desktop rail / mobile drawer contents. Same five destinations as TABS plus the
 * academic pages that have no tab of their own, grouped the way a student thinks
 * about them. Nothing staff-facing is reachable from here.
 */
const NAV_GROUPS: { label: string; items: { href: string; label: string; icon: typeof Home }[] }[] = [
  {
    label: "Main",
    items: [
      { href: "/student", label: "Home", icon: Home },
      { href: "/student/schedule", label: "Schedule", icon: CalendarDays },
      { href: "/student/learn", label: "Learn", icon: BookOpen },
      { href: "/student/fees", label: "Fees", icon: CreditCard },
    ],
  },
  {
    label: "Academics",
    items: [
      { href: "/student/exams", label: "Exam routine", icon: CalendarClock },
      { href: "/student/marksheet", label: "Marksheet", icon: ClipboardList },
      { href: "/student/progress", label: "Progress report", icon: TrendingUp },
      { href: "/student/tests", label: "Test results", icon: ClipboardCheck },
      { href: "/student/attendance", label: "Attendance", icon: CalendarCheck2 },
    ],
  },
  {
    label: "Support",
    items: [
      { href: "/student/faculty", label: "Faculty", icon: Users },
      { href: "/student/ask-teacher", label: "Ask teacher", icon: MessageCircleQuestion },
      { href: "/student/requests", label: "Requests", icon: ClipboardList },
      { href: "/student/inbox", label: "Inbox", icon: Inbox },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/student/profile", label: "Profile", icon: UserRound },
      { href: "/student/more", label: "More", icon: LayoutGrid },
    ],
  },
];

const RAIL_KEY = "okass.student.rail.collapsed";

function isActive(path: string, href: string): boolean {
  if (href === "/student") return path === "/student";
  if (href === "/student/more") {
    return !["/student", "/student/schedule", "/student/learn", "/student/fees"].includes(path) && !path.startsWith("/student/classes");
  }
  return path === href || path.startsWith(`${href}/`);
}

type GateKind = "staff" | "unlinked" | "signed_out" | "error";

const GATE_COPY: Record<GateKind, { title: string; body: string; tone: string }> = {
  staff: {
    title: "This is the student app",
    tone: "var(--ok-warn)",
    body: "Staff accounts use the Okass console. Open /coaching for the admin and teacher screens.",
  },
  unlinked: {
    title: "Account not linked yet",
    tone: "var(--ok-accent)",
    body: "Your login works, but no student record is attached to it. Ask your coaching office to link this account, then reload.",
  },
  signed_out: {
    title: "Sign in to continue",
    tone: "var(--ok-accent)",
    body: "This student app reads only your own records, so it needs a signed-in session. Sign in with the account your coaching gave you.",
  },
  error: {
    title: "Could not load your records",
    tone: "var(--ok-warn)",
    body: "The Okass API did not answer just now. Your data is safe; this is only the app failing to read it. Try again in a moment.",
  },
};

function Gate({ kind, detail, onRetry }: { kind: GateKind; detail?: string; onRetry?: () => void }) {
  const copy = GATE_COPY[kind];
  const staff = kind === "staff";
  return (
    <div className="okas student-app">
      <div className="student-app-frame">
        <div className="student-app-main" style={{ justifyContent: "center", paddingBottom: 16 }}>
          <div className="student-profile-head" style={{ flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
            <span className="student-avatar" style={{ background: copy.tone }}>
              {kind === "error" ? <WifiOff size={20} /> : kind === "signed_out" ? <LogOut size={20} /> : <ShieldAlert size={20} />}
            </span>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>{copy.title}</div>
              <p style={{ fontSize: 13, color: "var(--ok-text-2)", marginTop: 6, lineHeight: 1.5 }}>{copy.body}</p>
              {detail && kind === "error" && (
                <p style={{ fontSize: 11, color: "var(--ok-muted)", marginTop: 4 }}>{detail}</p>
              )}
            </div>
            <div style={{ display: "flex", gap: 8, width: "100%" }}>
              {staff && (
                <Link href="/coaching" className="student-btn-light" style={{ background: "var(--ok-accent)", color: "#fff", textDecoration: "none" }}>
                  Open Okass console
                </Link>
              )}
              {kind === "signed_out" && (
                <Link href="/login" className="student-btn-light" style={{ background: "var(--ok-accent)", color: "#fff", textDecoration: "none" }}>
                  Sign in
                </Link>
              )}
              {(kind === "error" || kind === "unlinked") && (
                <button
                  type="button"
                  className="student-btn-light"
                  style={{ background: "var(--ok-accent)", color: "#fff", display: "inline-flex", alignItems: "center", gap: 6 }}
                  onClick={onRetry ?? (() => window.location.reload())}
                >
                  <RefreshCw size={14} /> {kind === "error" ? "Try again" : "Reload"}
                </button>
              )}
              <Link href="/login" className="student-btn-ghost" style={{ borderColor: "var(--ok-line-2)", color: "var(--ok-text-2)", textDecoration: "none" }}>
                <LogOut size={14} /> Sign out
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StudentShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(RAIL_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [drawer, setDrawer] = useState(false);
  const overview = useOverview();
  const inbox = useInbox();
  const err = overview.error as StudentApiError | null;

  if (err) {
    const kind: GateKind =
      err.code === "STAFF_ACCOUNT_NOT_STUDENT" || err.code === "ROLE_UNRESOLVED"
        ? "staff"
        : err.code === "NO_STUDENT_RECORD"
          ? "unlinked"
          : err.code === "NO_TOKEN"
            ? "signed_out"
            : "error";
    return <Gate kind={kind} detail={err.status ? `${err.code} (HTTP ${err.status})` : err.code} onRetry={() => void overview.refetch()} />;
  }

  const name = overview.data?.profile.fullName ?? "";
  const code = overview.data?.profile.studentCode ?? "";
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  const unread = inbox.data?.items?.length ?? 0;

  return (
    <div className="okas student-app" data-rail={collapsed ? "collapsed" : "expanded"} data-drawer={drawer ? "open" : "closed"}>
      <aside className="student-rail" aria-label="Student sections">
        <div className="student-rail-head">
          <OkassMark size={20} />
          <span className="student-rail-label" style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "-0.01em" }}>
            Okass student
          </span>
          <button
            type="button"
            className="student-icon-btn student-rail-close"
            aria-label="Close menu"
            onClick={() => setDrawer(false)}
          >
            <X size={16} />
          </button>
        </div>

        <nav className="student-rail-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="student-rail-group">
              <div className="student-rail-group-label student-rail-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(location.replace(/\/+$/, "") || "/student", item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="student-rail-item"
                    data-active={active ? "1" : "0"}
                    aria-current={active ? "page" : undefined}
                    title={item.label}
                    onClick={() => setDrawer(false)}
                  >
                    <Icon size={16} />
                    <span className="student-rail-label">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <button
          type="button"
          className="student-rail-collapse"
          onClick={() => {
            const next = !collapsed;
            setCollapsed(next);
            try {
              window.localStorage.setItem(RAIL_KEY, next ? "1" : "0");
            } catch {
              /* private mode: collapse still works for this session */
            }
          }}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          <span className="student-rail-label">{collapsed ? "" : "Collapse"}</span>
        </button>
      </aside>

      <button
        type="button"
        className="student-rail-backdrop"
        aria-label="Close menu"
        tabIndex={-1}
        onClick={() => setDrawer(false)}
      />

      <div className="student-app-frame">
        <header className="student-top">
          <button
            type="button"
            className="student-icon-btn student-rail-burger"
            aria-label="Open menu"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <Menu size={16} />
          </button>
          <span className="student-avatar" style={{ width: 32, height: 32, borderRadius: 10, fontSize: 11 }} aria-hidden="true">
            {initials || "OK"}
          </span>
          <div className="student-top-brand">
            <div style={{ minWidth: 0 }}>
              <div className="student-top-name">{name || "Student"}</div>
              <div className="student-top-sub">{code || "Okass student"}</div>
            </div>
          </div>
          <Link href="/student/inbox" className="student-icon-btn" data-dot={unread > 0 ? "1" : undefined} aria-label="Inbox">
            <Bell size={16} />
          </Link>
        </header>

        <main className="student-app-main">
          {overview.isLoading ? <Loading rows={4} /> : children}
        </main>

        <nav className="student-tabs" aria-label="Student app">
          {TABS.map((tab) => {
            const active = tab.match(location);
            const Icon = tab.icon;
            return (
              <Link key={tab.href} href={tab.href} className="student-tab" data-active={active ? "1" : "0"} aria-current={active ? "page" : undefined}>
                <Icon />
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

export function StudentPageHead({
  eyebrow,
  title,
  sub,
  back,
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
  back?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
      {back && (
        <Link href={back} className="student-icon-btn" aria-label="Back">
          <span style={{ fontSize: 15, lineHeight: 1 }}>‹</span>
        </Link>
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        {eyebrow && <div className="student-label">{eyebrow}</div>}
        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", margin: "2px 0 0", color: "var(--ok-text)" }}>{title}</h1>
        {sub && <div style={{ fontSize: 12.5, color: "var(--ok-muted)", marginTop: 3 }}>{sub}</div>}
      </div>
      <OkassMark size={22} />
    </div>
  );
}
