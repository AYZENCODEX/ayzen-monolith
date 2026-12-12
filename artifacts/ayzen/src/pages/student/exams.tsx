/**
 * Exam routine: every paper scheduled for a batch I am enrolled in.
 * Upcoming/past is split by the server against the Dhaka calendar day, so this
 * page never has to guess a timezone.
 */
import { useState } from "react";
import { CalendarClock, ClipboardCheck, GraduationCap } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import { Card, Stat, Pill, Empty, Loading, ErrorNote, Tabs } from "@/components/coaching/okas/ui";
import { useExamRoutine, prettyDay, type ExamItem } from "@/lib/student-app-api";

const STATE_LABEL: Record<ExamItem["state"], string> = {
  upcoming: "Upcoming",
  today: "Today",
  graded: "Graded",
  absent: "Absent",
  awaiting_marks: "Awaiting marks",
};

const STATE_TONE: Record<ExamItem["state"], "good" | "warn" | "danger" | "muted" | "info"> = {
  upcoming: "info",
  today: "warn",
  graded: "good",
  absent: "danger",
  awaiting_marks: "muted",
};

function ExamRow({ exam }: { exam: ExamItem }) {
  const graded = exam.state === "graded" || exam.state === "absent";
  return (
    <div className="student-row">
      <div className="student-row-time">{prettyDay(exam.testDate)}</div>
      <div className="student-row-main">
        <div className="student-row-title">{exam.title || exam.subject}</div>
        <div className="student-row-sub">
          {exam.subject} · {exam.batchName}
          {exam.topicTitle ? ` · ${exam.topicTitle}` : ""}
        </div>
      </div>
      <div className="student-row-right">
        {graded && exam.myMarks !== null ? (
          <b style={{ fontSize: 13 }}>
            {exam.myMarks}/{exam.maxMarks}
          </b>
        ) : (
          <Pill tone={STATE_TONE[exam.state]} dot>
            {STATE_LABEL[exam.state]}
          </Pill>
        )}
      </div>
    </div>
  );
}

export default function StudentExamsPage() {
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const exams = useExamRoutine();
  const upcoming = exams.data?.upcoming ?? [];
  const past = exams.data?.past ?? [];
  const next = upcoming[0] ?? null;
  const gradedCount = past.filter((e) => e.state === "graded").length;
  const rows = tab === "upcoming" ? upcoming : past;

  return (
    <>
      <StudentPageHead
        eyebrow="Academics"
        title="Exam routine"
        sub={exams.data ? `Papers for your batches · as of ${prettyDay(exams.data.today, { weekday: true })}` : "Papers for your batches"}
        back="/student/more"
      />

      <div className="student-kpis">
        <Stat label="Upcoming papers" value={upcoming.length} icon={<CalendarClock size={14} />} />
        <Stat
          label="Next paper"
          value={next ? prettyDay(next.testDate, { weekday: true }) : "-"}
          hint={next ? `${next.subject} · ${next.title}` : "Nothing scheduled"}
          tone={next && next.daysUntil <= 3 ? "warn" : undefined}
          icon={<GraduationCap size={14} />}
        />
        <Stat label="Graded" value={gradedCount} hint="Papers with marks published" icon={<ClipboardCheck size={14} />} />
      </div>

      <Tabs
        tabs={[
          { key: "upcoming", label: "Upcoming", count: upcoming.length },
          { key: "past", label: "Past", count: past.length },
        ]}
        value={tab}
            onChange={(v) => setTab(v === "past" ? "past" : "upcoming")}
      />

      {exams.isLoading && <Loading rows={4} />}
      {exams.error && <ErrorNote error={exams.error} onRetry={() => void exams.refetch()} />}

      {!exams.isLoading && !exams.error && (
        <Card
          title={tab === "upcoming" ? "Coming up" : "Already held"}
          sub={tab === "upcoming" ? "Papers you still have to sit" : "Newest first"}
          flush
        >
          {rows.length === 0 ? (
            <Empty title={tab === "upcoming" ? "No exam scheduled" : "No past papers"}>
              {tab === "upcoming"
                ? "When your coaching office schedules a test for your batch it shows up here."
                : "Papers appear here after they are held."}
            </Empty>
          ) : (
            <div className="student-list">
              {rows.map((exam) => (
                <ExamRow key={exam.testId} exam={exam} />
              ))}
            </div>
          )}
        </Card>
      )}
    </>
  );
}
