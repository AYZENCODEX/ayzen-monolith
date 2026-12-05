import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ClipboardCheck, MoreVertical, Plus, Search, UserRound, Users } from "lucide-react";
import { can, formatSchedule, seatsLeft } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill, Seg } from "@/components/coaching/okas/ui";
import { StudentQuickView } from "@/components/coaching/okas/quick-view";
import { useBatch } from "@/lib/coaching-api";
import { coachingFetch } from "@/lib/coaching-api";
import { useQuery } from "@tanstack/react-query";

interface RosterRow {
  enrollmentId: number; studentId: number; name: string; studentCode: string | null;
  phone: string | null; status: string; enrolledAt: string; joinedAt: string | null;
  absenceRate: number; dueBdt: number; testAveragePct: number;
}

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;

function useRoster(batchId: number) {
  return useQuery({
    queryKey: ["coaching", "batches", batchId, "roster"],
    queryFn: async () => {
      const r = await coachingFetch<{ students: RosterRow[]; capacity: number; enrolled: number }>(`/batches/${batchId}/roster`);
      return r;
    },
  });
}

/** One batch: a compact roster. Row click = quick view, chevron = full 360 page. */
export default function BatchDetail({ id }: { id: number }) {
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const canEnroll = !!role && can(role, "students.enroll");
  const batch = useBatch(id);
  const roster = useRoster(id);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "due" | "absent">("all");
  const [openId, setOpenId] = useState<number | null>(null);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (roster.data?.students ?? []).filter((s) => {
      if (filter === "due" && s.dueBdt <= 0) return false;
      if (filter === "absent" && s.absenceRate < 12) return false;
      if (!term) return true;
      return [s.name, s.studentCode ?? "", s.phone ?? ""].join(" ").toLowerCase().includes(term);
    });
  }, [roster.data, q, filter]);

  const seats = batch.data ? seatsLeft(batch.data.capacity, batch.data.enrolled) : null;
  const seatsN = seats ? seats.left : null;

  return (
    <>
      <PageHead
        eyebrow={<Link href="/coaching/batches">Batches</Link>}
        title={batch.data?.name ?? "Batch"}
        sub={batch.data ? `${batch.data.subject} · ${batch.data.classLevel} · ${formatSchedule(batch.data)}` : undefined}
        actions={
          <>
            <Link href={`/coaching/presence/batch/${id}`} className="okas-btn"><ClipboardCheck size={14} /> Attendance</Link>
            <Link href={`/coaching/batches/syllabus/${id}`} className="okas-btn">Syllabus</Link>
            {canEnroll && (
              <Link href={`/coaching/students/new?batchId=${id}`} className="okas-btn" data-variant="primary"><Plus size={14} /> Enroll student</Link>
            )}
          </>
        }
      />

      <div className="okas-kpis">
        <div className="okas-kpi"><div className="okas-kpi-k"><Users size={13} /> Enrolled</div><div className="okas-kpi-v">{batch.data?.enrolled ?? roster.data?.enrolled ?? "—"}</div><div className="okas-kpi-h">of {batch.data?.capacity ?? roster.data?.capacity ?? "—"} seats</div></div>
        <div className="okas-kpi"><div className="okas-kpi-k">Fee</div><div className="okas-kpi-v">{batch.data ? taka(batch.data.monthlyFee) : "—"}</div><div className="okas-kpi-h">per month</div></div>
        <div className="okas-kpi"><div className="okas-kpi-k">Seats left</div><div className="okas-kpi-v">{seatsN ?? "—"}</div><div className="okas-kpi-h">{seats?.full ? "batch is full" : "open for enrollment"}</div></div>
      </div>

      <div className="okas-toolbar">
        <form className="okas-search" role="search" onSubmit={(e) => e.preventDefault()} style={{ flex: 1, maxWidth: 380 }}>
          <Search size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search enrolled students" aria-label="Search enrolled students" />
        </form>
        <Seg
          options={[{ key: "all" as const, label: "All" }, { key: "due" as const, label: "Due" }, { key: "absent" as const, label: "Absent" }]}
          value={filter}
          onChange={(v) => setFilter(v as typeof filter)}
        />
      </div>

      {roster.isLoading && <Loading rows={4} />}
      {roster.isError && <ErrorNote onRetry={() => roster.refetch()}>Could not load the roster.</ErrorNote>}
      {roster.data && rows.length === 0 && (
        <Empty
          title={roster.data.students.length === 0 ? "No students in this batch yet" : "No student matches this filter"}
          action={canEnroll && roster.data.students.length === 0 ? <Link href={`/coaching/students/new?batchId=${id}`} className="okas-btn" data-variant="primary">Enroll the first student</Link> : undefined}
        >
          {roster.data.students.length === 0 ? "Enroll a student to start attendance, fees and tests for this batch." : "Filter change koro."}
        </Empty>
      )}

      {rows.length > 0 && (
        <div className="okas-roster">
          <div className="okas-roster-head">
            <span>Student</span><span>Absence</span><span>Due</span><span>Tests</span><span />
          </div>
          {rows.map((s) => (
            <div key={s.enrollmentId} className="okas-roster-row">
              <button type="button" className="okas-roster-id" onClick={() => setOpenId(s.studentId)}>
                <Av name={s.name} id={s.studentId} size="sm" />
                <span style={{ minWidth: 0, textAlign: "left" }}>
                  <b>{s.name}</b>
                  <em>{s.studentCode ?? s.phone ?? "no code"}</em>
                </span>
              </button>
              <span className="okas-roster-cell" data-tone={s.absenceRate >= 25 ? "danger" : s.absenceRate >= 12 ? "warn" : "good"}>{s.absenceRate}%</span>
              <span className="okas-roster-cell" data-tone={s.dueBdt > 0 ? "danger" : "good"}>{s.dueBdt > 0 ? taka(s.dueBdt) : "clear"}</span>
              <span className="okas-roster-cell">{s.testAveragePct ? `${s.testAveragePct}%` : "—"}</span>
              <Link href={`/coaching/students/360/${s.studentId}`} className="okas-icon-btn" aria-label={`Full details for ${s.name}`}>
                <MoreVertical size={15} />
              </Link>
            </div>
          ))}
        </div>
      )}
      {roster.data && rows.length > 0 && <p className="okas-hint"><UserRound size={12} /> Row tap = quick view · 3-dot = full details</p>}

      {openId != null && <StudentQuickView id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}
