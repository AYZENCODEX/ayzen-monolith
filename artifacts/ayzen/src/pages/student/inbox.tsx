import { StudentPageHead } from "@/components/student/student-shell";
import { useInbox, prettyDay } from "@/lib/student-app-api";
import { Empty } from "@/components/coaching/okas/ui";

export default function StudentInboxPage() {
  const inbox = useInbox();
  const items = inbox.data?.items ?? [];

  return (
    <>
      <StudentPageHead eyebrow="Inbox" title="Updates" sub="Notes, results and fee reminders in one place" back="/student/more" />

      {inbox.isLoading ? (
        <div className="student-list" style={{ padding: 14, fontSize: 12.5, color: "var(--ok-muted)" }}>Loading inbox...</div>
      ) : items.length === 0 ? (
        <Empty title="Nothing new">Your teacher and the office reach you here.</Empty>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {items.map((item) => (
            <section key={item.id} className="student-list" style={{ padding: 14 }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 650 }}>{item.title}</div>
                <div style={{ fontSize: 10.5, color: "var(--ok-muted)", flex: "none" }}>{prettyDay(item.at)}</div>
              </div>
              <p style={{ fontSize: 12.5, lineHeight: 1.55, color: "var(--ok-text-2)", marginTop: 6, whiteSpace: "pre-wrap" }}>{item.body}</p>
              <div style={{ marginTop: 8 }}>
                <span className="okas-pill" data-tone={item.kind === "fees" ? "warn" : item.kind === "result" ? "good" : "muted"}>
                  {item.kind}
                </span>
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
