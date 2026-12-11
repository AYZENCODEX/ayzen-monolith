import { useMemo, useState } from "react";
import { StudentPageHead } from "@/components/student/student-shell";
import { useNotes, useOverview, useSyllabus, prettyDay } from "@/lib/student-app-api";
import { Search } from "lucide-react";
import { BarRow, Empty } from "@/components/coaching/okas/ui";

const STATUS_LABEL: Record<string, string> = {
  completed: "Done",
  in_progress: "In progress",
  not_started: "Not started",
};

export default function StudentLearnPage() {
  const overview = useOverview();
  const syllabus = useSyllabus();
  const notes = useNotes();

  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState<string>("all");

  const allSubjects = useMemo(() => {
    const rows = syllabus.data?.syllabus ?? [];
    const map = new Map<string, typeof rows>();
    for (const row of rows) {
      const bucket = map.get(row.subject) ?? [];
      bucket.push(row);
      map.set(row.subject, bucket);
    }
    return [...map.entries()];
  }, [syllabus.data]);

  /** Class filters and the search box both run on the data we already hold,
   *  so typing never fires a request and never shows a stale chapter. */
  const subjects = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return allSubjects
      .filter(([name]) => subject === "all" || name === subject)
      .map(([name, rows]) => {
        const kept = needle
          ? rows.filter((row) => `${row.chapter} ${row.subject}`.toLowerCase().includes(needle))
          : rows;
        return [name, kept] as const;
      })
      .filter(([, rows]) => rows.length > 0);
  }, [allSubjects, query, subject]);

  const progress = overview.data?.syllabus;

  return (
    <>
      <StudentPageHead eyebrow="Learn" title="Coursework" sub="Syllabus progress and notes from your teacher" />

      {progress && (
        <section className="student-list" style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
            <span className="student-label">Overall completion</span>
            <span style={{ fontSize: 18, fontWeight: 700 }}>{progress.overallCompletion}%</span>
          </div>
          <BarRow pct={progress.overallCompletion} />
          <div style={{ display: "flex", gap: 16, marginTop: 10, fontSize: 11.5, color: "var(--ok-text-2)" }}>
            <span>{progress.completed} complete</span>
            <span>{progress.inProgress} in progress</span>
            <span>{progress.notStarted} to start</span>
          </div>
        </section>
      )}

      <section>
        <div className="student-label" style={{ marginBottom: 7 }}>
          Syllabus
        </div>
        {allSubjects.length > 0 && (
          <>
            <label className="okas-search" style={{ marginBottom: 8 }}>
              <Search size={14} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search chapters"
                aria-label="Search chapters"
              />
            </label>
            <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 8, marginBottom: 2 }}>
              {[["all", "All"] as const, ...allSubjects.map(([name]) => [name, name] as const)].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="okas-pill"
                  data-tone={subject === value ? "good" : "muted"}
                  style={{ flex: "none", cursor: "pointer", border: subject === value ? "1px solid var(--ok-accent-line)" : "1px solid var(--ok-line)" }}
                  onClick={() => setSubject(value)}
                  aria-pressed={subject === value}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
        {syllabus.isLoading ? (
          <div className="student-list" style={{ padding: 14, fontSize: 12.5, color: "var(--ok-muted)" }}>Loading syllabus...</div>
        ) : allSubjects.length === 0 ? (
          <Empty title="No topics yet">Your batch syllabus appears here once the office adds topics.</Empty>
        ) : subjects.length === 0 ? (
          <Empty title="Nothing matches">No chapter matches that search. Try a shorter word or pick All.</Empty>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {subjects.map(([subject, rows]) => {
              const pct = Math.round(rows.reduce((sum, r) => sum + r.completionPct, 0) / Math.max(1, rows.length));
              return (
                <div key={subject} className="student-list">
                  <div style={{ padding: "12px 14px 8px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 650 }}>{subject}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, width: 110 }}>
                      <BarRow pct={pct} />
                    </div>
                  </div>
                  {rows.map((row) => (
                    <div key={row.id} className="student-row" style={{ paddingTop: 9, paddingBottom: 9 }}>
                      <span className="student-row-main">
                        <span className="student-row-title">{row.chapter}</span>
                      </span>
                      <span className="student-row-right">
                        <span className="okas-pill" data-tone={row.status === "completed" ? "good" : row.status === "in_progress" ? "warn" : "muted"}>
                          {STATUS_LABEL[row.status] ?? row.status}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <div className="student-label" style={{ marginBottom: 7 }}>
          Notes from your teacher
        </div>
        <div className="student-list">
          {notes.isLoading ? (
            <div style={{ padding: 14, fontSize: 12.5, color: "var(--ok-muted)" }}>Loading notes...</div>
          ) : (notes.data?.notes.length ?? 0) === 0 ? (
            <div style={{ padding: 14 }}>
              <Empty title="No notes yet">Only notes your teacher publishes to you appear here.</Empty>
            </div>
          ) : (
            notes.data?.notes.map((note) => (
              <article key={note.id} style={{ padding: "12px 14px", borderBottom: "1px solid var(--ok-line)" }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 650 }}>{note.title}</div>
                  <div style={{ fontSize: 10.5, color: "var(--ok-muted)", flex: "none" }}>{prettyDay(note.publishedAt)}</div>
                </div>
                {note.subject && <div style={{ fontSize: 11, color: "var(--ok-muted)", marginTop: 2 }}>{note.subject}</div>}
                <p style={{ fontSize: 12.5, lineHeight: 1.55, color: "var(--ok-text-2)", marginTop: 6, whiteSpace: "pre-wrap" }}>{note.body}</p>
              </article>
            ))
          )}
        </div>
      </section>
    </>
  );
}
