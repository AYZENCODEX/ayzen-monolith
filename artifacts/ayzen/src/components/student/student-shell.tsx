/**
 * Shell for the standalone student app at `/student`.
 *
 * Deliberately separate from components/coaching/coaching-shell.tsx: that shell
 * is the staff console (workspace switcher, batch rail, admin nav). A student
 * gets five tabs and nothing else, so there is no staff affordance to hide and
 * no nav item a student could click into.
 *
 * The role gate lives on the SERVER (`assertStudentSurfaceRole` in
 * portal/student-app.ts answers 403 for staff roles). This shell only renders
 * the two server refusals it can receive:
 *   - NO_STUDENT_RECORD: the account exists but is not linked to a student.
 *   - STAFF_ACCOUNT_NOT_STUDENT: an admin/teacher opened /student.
 */

import { type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Bell, CalendarDays, CreditCard, Home, LayoutGrid, BookOpen, LogOut, ShieldAlert } from "lucide-react";
import { OkassMark } from "@/components/coaching/okas/logo";
import { useOverview, useInbox, StudentApiError } from "@/lib/student-app-api";
import { Loading } from "@/components/coaching/okas/ui";
import "@/styles/okas.css";
import "@/styles/student-app.css";

const TABS = [
  { href: "/student", label: "Home", icon: Home, match: (p: string) => p === "/student" },
  { href: "/student/schedule", label: "Schedule", icon: CalendarDays, match: (p: string) => p.startsWith("/student/schedule") || p.startsWith("/student/classes") },
  { href: "/student/learn", label: "Learn", icon: BookOpen, match: (p: string) => p.startsWith("/student/learn") },
  { href: "/student/fees", label: "Fees", icon: CreditCard, match: (p: string) => p.startsWith("/student/fees") },
  { href: "/student/more", label: "More", icon: LayoutGrid, match: (p: string) => !["/student", "/student/schedule", "/student/learn", "/student/fees"].includes(p) && !p.startsWith("/student/classes") },
];

function Gate({ code }: { code: string }) {
  const staff = code === "STAFF_ACCOUNT_NOT_STUDENT" || code === "ROLE_UNRESOLVED";
  return (
    <div className="okas student-app">
      <div className="student-app-frame">
        <div className="student-app-main" style={{ justifyContent: "center", paddingBottom: 16 }}>
          <div className="student-profile-head" style={{ flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
            <span className="student-avatar" style={{ background: staff ? "var(--ok-warn)" : "var(--ok-accent)" }}>
              <ShieldAlert size={20} />
            </span>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>
                {staff ? "This is the student app" : "Account not linked yet"}
              </div>
              <p style={{ fontSize: 13, color: "var(--ok-text-2)", marginTop: 6, lineHeight: 1.5 }}>
                {staff
                  ? "Staff accounts use the Okass console. Open /coaching for the admin and teacher screens."
                  : "Your login works, but no student record is attached to it. Ask your coaching office to link this account, then reload."}
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, width: "100%" }}>
              {staff ? (
                <Link href="/coaching" className="student-btn-light" style={{ background: "var(--ok-accent)", color: "#fff", textDecoration: "none" }}>
                  Open Okass console
                </Link>
              ) : (
                <button
                  type="button"
                  className="student-btn-light"
                  style={{ background: "var(--ok-accent)", color: "#fff" }}
                  onClick={() => window.location.reload()}
                >
                  Reload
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
  const overview = useOverview();
  const inbox = useInbox();
  const err = overview.error as StudentApiError | null;
  const gateCode = err && (err.code === "NO_STUDENT_RECORD" || err.code === "STAFF_ACCOUNT_NOT_STUDENT" || err.code === "ROLE_UNRESOLVED")
    ? err.code
    : null;

  if (gateCode) return <Gate code={gateCode} />;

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
    <div className="okas student-app">
      <div className="student-app-frame">
        <header className="student-top">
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
