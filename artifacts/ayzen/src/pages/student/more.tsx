import { Link } from "wouter";
import { CalendarCheck2, ClipboardList, Inbox, UserRound, ClipboardCheck, Wallet, BookOpen, CalendarClock, TrendingUp, Users, MessageCircleQuestion } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import { useOverview, useRequests, useInbox, money } from "@/lib/student-app-api";

export default function StudentMorePage() {
  const overview = useOverview();
  const requests = useRequests();
  const inbox = useInbox();
  const pending = (requests.data?.requests ?? []).filter((r) => r.status === "pending").length;
  const unread = inbox.data?.items?.length ?? 0;
  const dues = overview.data?.dues;

  const items = [
    { href: "/student/exams", label: "Exam routine", icon: CalendarClock, hint: overview.data ? "Scheduled papers" : "" },
    { href: "/student/marksheet", label: "Marksheet", icon: ClipboardCheck, hint: overview.data ? `${overview.data.tests.count} papers` : "" },
    { href: "/student/progress", label: "Progress report", icon: TrendingUp, hint: overview.data ? `${overview.data.attendance.attendanceRate}% attendance` : "" },
    { href: "/student/attendance", label: "Attendance", icon: CalendarCheck2, hint: overview.data ? `${overview.data.attendance.attendanceRate}%` : "" },
    { href: "/student/tests", label: "Test results", icon: ClipboardCheck, hint: overview.data ? `${overview.data.tests.count} tests` : "" },
    { href: "/student/faculty", label: "Faculty", icon: Users, hint: "Your teachers" },
    { href: "/student/ask-teacher", label: "Ask teacher", icon: MessageCircleQuestion, hint: "Send a question" },
    { href: "/student/requests", label: "Requests", icon: ClipboardList, hint: pending > 0 ? `${pending} pending` : "None pending" },
    { href: "/student/inbox", label: "Inbox", icon: Inbox, hint: unread > 0 ? `${unread} items` : "Clear" },
    { href: "/student/learn", label: "Coursework", icon: BookOpen, hint: overview.data ? `${overview.data.syllabus.overallCompletion}%` : "" },
    { href: "/student/fees", label: "Fees", icon: Wallet, hint: dues ? money(dues.outstanding, dues.currency) : "" },
    { href: "/student/profile", label: "Profile", icon: UserRound, hint: overview.data?.profile.studentCode ?? "" },
  ];

  return (
    <>
      <StudentPageHead eyebrow="More" title="Everything else" sub={overview.data?.profile.batchName ?? undefined} />

      <div className="student-more-grid">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className="student-more-item">
              <Icon />
              <span style={{ minWidth: 0 }}>
                <b>{item.label}</b>
                {item.hint && <span style={{ display: "block", fontSize: 10.5, color: "var(--ok-muted)", marginTop: 1 }}>{item.hint}</span>}
              </span>
            </Link>
          );
        })}
      </div>
    </>
  );
}
