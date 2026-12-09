import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";

/** Selected-entity pages (batch, student, teacher) are tabs of one frame, not sidebar items. */
export type FrameTab = { path: string; label: string; badge?: number; badgeTone?: "warn" | "danger" };

export function TabFrame({ label, tabs, children }: { label: string; tabs: FrameTab[]; children: ReactNode }) {
  const [location] = useLocation();
  const [bare] = location.split("?");
  return (
    <>
      <nav className="okas-steps" role="tablist" aria-label={label} style={{ marginBottom: 16 }}>
        {tabs.map((t) => {
          const [p] = t.path.split("?");
          const on = t.path.includes("?") ? location === t.path || (bare === p && !location.includes("?") && tabs.findIndex((x) => x.path.split("?")[0] === p) === tabs.indexOf(t)) : bare === p;
          return (
            <Link key={t.path} href={t.path} className="okas-step" role="tab" aria-selected={on} aria-current={on ? "page" : undefined}>
              {t.label}
              {!!t.badge && t.badge > 0 && <span className="okas-badge" data-tone={t.badgeTone}>{t.badge > 99 ? "99+" : t.badge}</span>}
            </Link>
          );
        })}
      </nav>
      {children}
    </>
  );
}

export function BatchFrame({ id, children }: { id: number; children: ReactNode }) {
  return (
    <TabFrame label="Batch sections" tabs={[
      { path: `/coaching/batches/view/${id}`, label: "Students" },
      { path: `/coaching/batches/syllabus/${id}`, label: "Syllabus" },
      { path: `/coaching/presence/batch/${id}`, label: "Attendance" },
      { path: `/coaching/batches/edit/${id}`, label: "Edit" },
    ]}>{children}</TabFrame>
  );
}

export function StudentFrame({ id, children }: { id: number; children: ReactNode }) {
  return (
    <TabFrame label="Student sections" tabs={[
      { path: `/coaching/students/360/${id}`, label: "Overview" },
      { path: `/coaching/students/view/${id}`, label: "Details" },
      { path: `/coaching/students/edit/${id}`, label: "Edit" },
    ]}>{children}</TabFrame>
  );
}

export function TeacherFrame({ id, children }: { id: number; children: ReactNode }) {
  return (
    <TabFrame label="Teacher sections" tabs={[
      { path: `/coaching/teachers/${id}`, label: "Students" },
      { path: `/coaching/teachers/${id}/info`, label: "Info" },
      { path: `/coaching/teachers/${id}/pay`, label: "Pay" },
    ]}>{children}</TabFrame>
  );
}

export function MessagesFrame({ children }: { children: ReactNode }) {
  return (
    <TabFrame label="Message sections" tabs={[
      { path: "/coaching/messages", label: "Log" },
      { path: "/coaching/messages/templates", label: "Templates" },
      { path: "/coaching/messages/broadcast", label: "Broadcast" },
    ]}>{children}</TabFrame>
  );
}

export function TestsFrame({ children }: { children: ReactNode }) {
  return (
    <TabFrame label="Test sections" tabs={[
      { path: "/coaching/students/tests", label: "Enter marks" },
      { path: "/coaching/tests", label: "Schedule" },
      { path: "/coaching/tests/results", label: "Results" },
    ]}>{children}</TabFrame>
  );
}
