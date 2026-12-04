import { Link } from "wouter";
import { ChevronRight, Clock, Users } from "lucide-react";
import { formatTime12 } from "@ayzen/coaching-core";
import { useBatches } from "@/lib/coaching-api";
import { Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

/** Phone-first register: big rows for the batches teaching today, one tap into the attendance sheet. */
export default function MobileRegister() {
  const { data, isLoading, isError, refetch } = useBatches("active");
  const today = new Date();
  const key = DAY_KEYS[today.getDay()];
  const todays = (data ?? [])
    .filter((b) => b.classDays.some((d) => String(d).slice(0, 3).toLowerCase() === key))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const rest = (data ?? []).filter((b) => !todays.includes(b)).sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <>
      <PageHead eyebrow="Mobile" title="Attendance register" sub={today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} />
      <div className="okas-mreg">
        {isLoading ? <Loading rows={4} /> : isError ? (
          <ErrorNote onRetry={() => void refetch()}>Could not load batches.</ErrorNote>
        ) : todays.length === 0 && rest.length === 0 ? (
          <Empty title="No active batches" action={<Link href="/coaching/batches/new" className="okas-btn" data-variant="primary">Create a batch</Link>}>
            Create a batch with class days to start marking attendance.
          </Empty>
        ) : (
          <>
            <div className="okas-eyebrow" style={{ marginTop: 4 }}>Today · {todays.length} {todays.length === 1 ? "class" : "classes"}</div>
            {todays.length === 0 && <div className="okas-note">No class scheduled today. You can still open any batch below.</div>}
            {todays.map((b) => (
              <Link key={b.id} href={`/coaching/presence/batch/${b.id}`} className="okas-mreg-row" style={{ textDecoration: "none" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 650 }}>{b.name}</div>
                  <div className="okas-meta" style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 2 }}>
                    <span style={{ display: "inline-flex", gap: 3, alignItems: "center" }}><Clock size={11} /> {formatTime12(b.startTime)}</span>
                    <span style={{ display: "inline-flex", gap: 3, alignItems: "center" }}><Users size={11} /> {b.enrolled}</span>
                  </div>
                </div>
                <span className="okas-mreg-actions"><ChevronRight size={15} /></span>
              </Link>
            ))}
            {rest.length > 0 && (
              <>
                <div className="okas-eyebrow" style={{ marginTop: 10 }}>Other batches</div>
                {rest.slice(0, 12).map((b) => (
                  <Link key={b.id} href={`/coaching/presence/batch/${b.id}`} className="okas-mreg-row" style={{ textDecoration: "none", opacity: 0.85 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{b.name}</div>
                      <div className="okas-meta">{formatTime12(b.startTime)} · {b.classDays.join(", ")}</div>
                    </div>
                    <span className="okas-mreg-actions"><Pill>open</Pill></span>
                  </Link>
                ))}
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
