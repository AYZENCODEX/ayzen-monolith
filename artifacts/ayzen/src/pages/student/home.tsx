import { Link } from "wouter";
import { CalendarClock, MapPin, ChevronRight, Wallet, BookOpen, CheckCircle2, Bell } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import {
  useOverview, useSchedule, useInbox, money, prettyDay, prettyTime, todayIso, minutesUntil, relativeMinutes,
} from "@/lib/student-app-api";
import { Empty } from "@/components/coaching/okas/ui";

export default function StudentHomePage() {
  const today = todayIso();
  const overview = useOverview();
  const schedule = useSchedule(today, today);
  const inbox = useInbox();

  const profile = overview.data?.profile;
  const attendance = overview.data?.attendance;
  const dues = overview.data?.dues;
  const classes = schedule.data?.classes ?? [];
  const next = classes
    .filter((c) => (minutesUntil(c.sessionDate, c.startTime) ?? -1) >= -30)
    .sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? ""))[0];
  const firstName = (profile?.fullName ?? "there").split(/\s+/)[0];
  const notices = (inbox.data?.items ?? []).slice(0, 3);

  return (
    <>
      <StudentPageHead eyebrow={prettyDay(today, { weekday: true })} title={`Hello, ${firstName}`} sub={profile?.batchName ?? undefined} />

      {next ? (
        <section className="student-hero">
          <div className="student-hero-top">
            <span>Up next</span>
            <span className="student-hero-pill">{relativeMinutes(minutesUntil(next.sessionDate, next.startTime) ?? 0)}</span>
          </div>
          <div>
            <div className="student-hero-title">{next.subject}</div>
            <div className="student-hero-sub">{next.topicTitle || next.batchName}</div>
          </div>
          <div className="student-hero-meta">
            <span>
              <CalendarClock size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
              {prettyTime(next.startTime)}
              {next.endTime ? ` - ${prettyTime(next.endTime)}` : ""}
            </span>
            {next.location && (
              <span>
                <MapPin size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                {next.location}
              </span>
            )}
          </div>
          <div className="student-hero-actions">
            <Link href={`/student/classes/${next.sessionId}`} className="student-btn-light" style={{ textDecoration: "none" }}>
              Class details <ChevronRight size={14} />
            </Link>
            <Link href="/student/schedule" className="student-btn-ghost" style={{ textDecoration: "none" }}>
              Full schedule
            </Link>
          </div>
        </section>
      ) : (
        <section className="student-hero" data-empty="1">
          <div className="student-hero-top" style={{ color: "var(--ok-muted)" }}>
            <span>Today</span>
          </div>
          <div className="student-hero-title" style={{ fontSize: 16, color: "var(--ok-text)" }}>
            No class left today
          </div>
          <div className="student-hero-sub">
            {classes.length > 0 ? `${classes.length} class${classes.length > 1 ? "es" : ""} already done. ` : ""}
            Check the week ahead.
          </div>
          <div className="student-hero-actions">
            <Link href="/student/schedule" className="student-btn-light" style={{ background: "var(--ok-accent)", color: "#fff", textDecoration: "none" }}>
              Open schedule
            </Link>
          </div>
        </section>
      )}

      <div className="student-kpis">
        <div className="student-kpi">
          <span className="student-kpi-k">Attendance</span>
          <span className="student-kpi-v">{attendance ? `${attendance.attendanceRate}%` : "--"}</span>
          <span className="student-kpi-h">{attendance ? `${attendance.present + attendance.late}/${attendance.totalClasses} classes` : "no data yet"}</span>
        </div>
        <div className="student-kpi">
          <span className="student-kpi-k">Avg marks</span>
          <span className="student-kpi-v">{overview.data ? `${overview.data.tests.averagePercentage}%` : "--"}</span>
          <span className="student-kpi-h">{overview.data?.tests.count ?? 0} tests</span>
        </div>
        <div className="student-kpi">
          <span className="student-kpi-k">Syllabus</span>
          <span className="student-kpi-v">{overview.data ? `${overview.data.syllabus.overallCompletion}%` : "--"}</span>
          <span className="student-kpi-h">{overview.data ? `${overview.data.syllabus.completed}/${overview.data.syllabus.chapters} chapters` : "no topics yet"}</span>
        </div>
      </div>

      {dues && dues.outstanding > 0 && (
        <Link href="/student/fees" className="student-fee" style={{ textDecoration: "none" }}>
          <span className="student-fee-icon">
            <Wallet size={18} />
          </span>
          <div className="student-fee-main">
            <div className="student-label" style={{ color: "#8A5F22" }}>
              {dues.overdue > 0 ? "Overdue" : "Fees due"}
            </div>
            <div className="student-fee-amount">{money(dues.outstanding, dues.currency)}</div>
          </div>
          <ChevronRight size={16} style={{ color: "#8A5F22" }} />
        </Link>
      )}

      <section>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 7 }}>
          <span className="student-label">Today&apos;s classes</span>
          <Link href="/student/schedule" style={{ fontSize: 11.5, color: "var(--ok-accent)", textDecoration: "none" }}>
            See all
          </Link>
        </div>
        <div className="student-list">
          {classes.length === 0 ? (
            <div style={{ padding: 14 }}>
              <Empty title="Nothing scheduled today">Your next class will show up here.</Empty>
            </div>
          ) : (
            classes.map((cls) => (
              <Link key={cls.sessionId} href={`/student/classes/${cls.sessionId}`} className="student-row">
                <span className="student-row-time">{prettyTime(cls.startTime) || "--"}</span>
                <span className="student-row-main">
                  <span className="student-row-title">{cls.subject}</span>
                  <span className="student-row-sub">{cls.topicTitle || cls.location || cls.batchName}</span>
                </span>
                <span className="student-row-right">
                  {cls.myAttendance ? (
                    <span className="okas-pill" data-tone={cls.myAttendance === "absent" ? "danger" : "accent"}>
                      {cls.myAttendance}
                    </span>
                  ) : (
                    <ChevronRight size={15} style={{ color: "var(--ok-muted-2)" }} />
                  )}
                </span>
              </Link>
            ))
          )}
        </div>
      </section>

      <section>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 7 }}>
          <span className="student-label">Notices</span>
          <Link href="/student/inbox" style={{ fontSize: 11.5, color: "var(--ok-accent)", textDecoration: "none" }}>
            Inbox
          </Link>
        </div>
        <div className="student-list">
          {notices.length === 0 ? (
            <div style={{ padding: 14 }}>
              <Empty title="Inbox is clear">Teacher notes and updates land here.</Empty>
            </div>
          ) : (
            notices.map((item) => (
              <Link key={item.id} href="/student/inbox" className="student-row">
                <span
                  style={{ width: 30, height: 30, borderRadius: 9, background: "var(--ok-accent-dim)", color: "var(--ok-accent)", display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}
                >
                  {item.kind === "notice" ? <Bell size={15} /> : item.kind === "fees" ? <Wallet size={15} /> : item.kind === "result" ? <CheckCircle2 size={15} /> : <BookOpen size={15} />}
                </span>
                <span className="student-row-main">
                  <span className="student-row-title">{item.title}</span>
                  <span className="student-row-sub">{item.body}</span>
                </span>
                <span className="student-row-right">
                  <span style={{ fontSize: 10.5, color: "var(--ok-muted)" }}>{prettyDay(item.at)}</span>
                </span>
              </Link>
            ))
          )}
        </div>
      </section>
    </>
  );
}
