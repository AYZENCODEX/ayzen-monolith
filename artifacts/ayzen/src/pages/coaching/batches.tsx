import { useState } from "react";
import { Link } from "wouter";
import { can, formatSchedule, seatsLeft, type BatchStatus } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { Empty, ErrorNote, Loading, PageHead, Pill, Seg } from "@/components/coaching/okas/ui";
import { useBatches, useSetBatchArchived, type Batch } from "@/lib/coaching-api";

const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;
const summary = (type: string, values: string[]) => (type === "mixed" ? (values.length ? `Mixed: ${values.join(", ")}` : "Mixed") : values.join(", "));

function BatchCard({ b, canManage, canEnroll }: { b: Batch; canManage: boolean; canEnroll: boolean }) {
  const setArchived = useSetBatchArchived();
  const archived = b.status === "archived";
  const seats = seatsLeft(b.capacity, b.enrolled);

  function toggle() {
    const msg = archived ? `Unarchive "${b.name}"?` : `Archive "${b.name}"? Its data is kept and you can unarchive it later.`;
    if (window.confirm(msg)) setArchived.mutate({ id: b.id, archive: !archived });
  }

  return (
    <div className="okas-card" style={archived ? { opacity: 0.66 } : undefined}>
      <div className="okas-card-head">
        <div style={{ minWidth: 0 }}>
          <div className="okas-card-title">{b.name}</div>
          <div className="okas-card-sub">{b.subject} · {b.classLevel}</div>
        </div>
        <Pill tone={archived ? "muted" : seats.full ? "warn" : "good"}>
          {archived ? "Archived" : seats.full ? "Full" : `${seats.left} seats`}
        </Pill>
      </div>
      <div className="okas-card-body" style={{ paddingTop: 0 }}>
        <div className="okas-rowline"><span className="okas-rowline-k">Fee</span><span className="okas-rowline-v">{taka(b.monthlyFee)}/mo</span></div>
        <div className="okas-rowline"><span className="okas-rowline-k">Schedule</span><span className="okas-rowline-v">{formatSchedule(b)}</span></div>
        <div className="okas-rowline"><span className="okas-rowline-k">Enrolled</span><span className="okas-rowline-v">{b.enrolled} / {b.capacity}</span></div>
        {b.location && <div className="okas-rowline"><span className="okas-rowline-k">Location</span><span className="okas-rowline-v">{b.location}</span></div>}
        <div className="okas-rowline"><span className="okas-rowline-k">School/college</span><span className="okas-rowline-v" style={{ textAlign: "right" }}>{summary(b.institutionType, b.institutionNames)}</span></div>
        <div className="okas-rowline"><span className="okas-rowline-k">Curriculum</span><span className="okas-rowline-v" style={{ textAlign: "right" }}>{summary(b.curriculumType, b.curriculumValues)}</span></div>

        {(canManage || canEnroll) && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, paddingTop: 12 }}>
            {!archived && canEnroll && !seats.full && (
              <Link className="okas-btn" data-size="sm" href={`/coaching/students/new?batchId=${b.id}`}>Enroll</Link>
            )}
            <Link className="okas-btn" data-size="sm" href={`/coaching/batches/syllabus/${b.id}`}>Syllabus</Link>
            <Link className="okas-btn" data-size="sm" href={`/coaching/batches/progress/${b.id}`}>Progress</Link>
            {!archived && canManage && <Link className="okas-btn" data-size="sm" href={`/coaching/batches/edit/${b.id}`}>Edit</Link>}
            {canManage && (
              <button className="okas-btn" data-size="sm" data-variant="ghost" onClick={toggle} disabled={setArchived.isPending}>
                {archived ? "Unarchive" : "Archive"}
              </button>
            )}
          </div>
        )}
        {setArchived.isError && <p role="alert" className="okas-err" style={{ marginTop: 8 }}>{(setArchived.error as Error).message}</p>}
      </div>
    </div>
  );
}

export default function BatchDashboard() {
  const [status, setStatus] = useState<BatchStatus>("active");
  const me = useCoachingMe().data;
  const canManage = !!me && "role" in me && can(me.role, "batches.manage");
  const canEnroll = !!me && "role" in me && can(me.role, "students.enroll");
  const { data, isLoading, isError, refetch } = useBatches(status);

  return (
    <>
      <PageHead
        eyebrow="Coaching"
        title="Batches"
        sub="Every batch is a class with its own days, fee and capacity."
        actions={canManage ? <Link href="/coaching/batches/new" className="okas-btn" data-variant="primary">Create batch</Link> : undefined}
      />
      <Seg
        options={[{ key: "active" as const, label: "Active" }, { key: "archived" as const, label: "Archived" }]}
        value={status}
        onChange={(v) => setStatus(v as BatchStatus)}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 14 }}>
        {isLoading && <Loading rows={3} />}
        {isError && <ErrorNote onRetry={() => refetch()}>Could not load batches.</ErrorNote>}
        {data && data.length === 0 && (
          <Empty
            title={status === "active" ? "No active batches yet" : "No archived batches"}
            action={status === "active" && canManage ? <Link className="okas-btn" data-variant="primary" href="/coaching/batches/new">Create your first batch</Link> : undefined}
          >
            {status === "active" ? "Create a batch to start enrolling students and billing monthly fees." : "Archived batches keep their history and can be brought back any time."}
          </Empty>
        )}
        {data && data.length > 0 && (
          <>
            <p className="okas-hint">{data.length} {data.length === 1 ? "batch" : "batches"}</p>
            <div className="okas-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))" }}>
              {data.map((b) => <BatchCard key={b.id} b={b} canManage={canManage} canEnroll={canEnroll} />)}
            </div>
          </>
        )}
      </div>
    </>
  );
}
