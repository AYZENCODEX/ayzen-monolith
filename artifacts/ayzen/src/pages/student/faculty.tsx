/**
 * Faculty: the teachers of the batches I am enrolled in, with the classes each
 * one takes. Only what a student needs to reach them - no staff record details.
 */
import { Link } from "wouter";
import { Mail, Phone, Users } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import { Card, Empty, Loading, ErrorNote, Pill, Av } from "@/components/coaching/okas/ui";
import { useFaculty, prettyTime } from "@/lib/student-app-api";

export default function StudentFacultyPage() {
  const faculty = useFaculty();
  const list = faculty.data?.faculty ?? [];

  return (
    <>
      <StudentPageHead
        eyebrow="Academics"
        title="Faculty"
        sub={list.length > 0 ? `${list.length} teacher${list.length === 1 ? "" : "s"} across your batches` : "Teachers of your batches"}
        back="/student/more"
      />

      {faculty.isLoading && <Loading rows={3} />}
      {faculty.error && <ErrorNote error={faculty.error} onRetry={() => void faculty.refetch()} />}

      {!faculty.isLoading && !faculty.error && list.length === 0 && (
        <Empty title="No teachers listed yet">
          Once you are enrolled in a batch, the teacher taking it appears here.
        </Empty>
      )}

      {list.map((member) => (
        <Card key={member.teacherId}>
          <div className="student-profile-head" style={{ alignItems: "flex-start" }}>
            <Av name={member.name} id={member.teacherId} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{member.name}</div>
              <div style={{ fontSize: 12, color: "var(--ok-muted)", marginTop: 2 }}>
                {member.subjects || member.batches.map((b) => b.subject).join(", ")}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                {member.phone && (
                  <a href={`tel:${member.phone}`} className="student-btn-ghost" style={{ textDecoration: "none" }}>
                    <Phone size={13} /> {member.phone}
                  </a>
                )}
                {member.email && (
                  <a href={`mailto:${member.email}`} className="student-btn-ghost" style={{ textDecoration: "none" }}>
                    <Mail size={13} /> {member.email}
                  </a>
                )}
                <Link href="/student/ask-teacher" className="student-btn-ghost" style={{ textDecoration: "none" }}>
                  Ask a question
                </Link>
              </div>
            </div>
          </div>

          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {member.batches.map((batch) => (
              <div key={batch.batchId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>{batch.name}</div>
                  <div style={{ fontSize: 11.5, color: "var(--ok-muted)" }}>
                    {batch.subject}
                    {batch.classDays.length > 0 ? ` · ${batch.classDays.join(", ")}` : ""}
                  </div>
                </div>
                <Pill tone="info">
                  {prettyTime(batch.startTime)}
                  {batch.endTime ? ` - ${prettyTime(batch.endTime)}` : ""}
                </Pill>
              </div>
            ))}
          </div>
        </Card>
      ))}

      {list.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "var(--ok-muted)", padding: "2px 2px 8px" }}>
          <Users size={12} />
          Only teachers of batches you are enrolled in are shown.
        </div>
      )}
    </>
  );
}
