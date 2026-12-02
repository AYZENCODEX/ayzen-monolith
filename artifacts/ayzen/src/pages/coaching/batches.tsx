import { useState } from "react";
import { Link } from "wouter";
import { can, formatSchedule, seatsLeft, type BatchStatus } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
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
    <li className={`space-y-2 rounded-lg border p-4 ${archived ? "opacity-70" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{b.name}</h2>
          <p className="text-sm text-muted-foreground">{b.subject} · {b.classLevel}</p>
        </div>
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs">{taka(b.monthlyFee)}/mo</span>
      </div>
      <p className="text-sm">{formatSchedule(b)}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <dt>Enrolled</dt>
        <dd>{b.enrolled} / {b.capacity}{seats.full ? <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs">Full</span> : <span className="ml-2 text-xs">({seats.left} left)</span>}</dd>
        {b.location && (<><dt>Location</dt><dd>{b.location}</dd></>)}
        <dt>School/college</dt><dd>{summary(b.institutionType, b.institutionNames)}</dd>
        <dt>Curriculum</dt><dd>{summary(b.curriculumType, b.curriculumValues)}</dd>
      </dl>
      {(canManage || canEnroll) && (
        <div className="flex gap-2 pt-1">
          {!archived && canEnroll && !seats.full && (
            <Link href={`/coaching/students/new?batchId=${b.id}`} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted">Enroll</Link>
          )}
          <Link href={`/coaching/batches/syllabus/${b.id}`} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted">Syllabus</Link>
          {!archived && canManage && <Link href={`/coaching/batches/edit/${b.id}`} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted">Edit</Link>}
          {canManage && <button onClick={toggle} disabled={setArchived.isPending} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50">
            {archived ? "Unarchive" : "Archive"}
          </button>}
        </div>
      )}
      {setArchived.isError && <p role="alert" className="text-xs text-red-500">{(setArchived.error as Error).message}</p>}
    </li>
  );
}

export default function BatchDashboard() {
  const [status, setStatus] = useState<BatchStatus>("active");
  const me = useCoachingMe().data;
  const canManage = !!me && "role" in me && can(me.role, "batches.manage");
  const canEnroll = !!me && "role" in me && can(me.role, "students.enroll");
  const { data, isLoading, isError, refetch } = useBatches(status);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div role="tablist" className="inline-flex overflow-hidden rounded-md border text-sm">
          {(["active", "archived"] as const).map((s) => (
            <button key={s} role="tab" aria-selected={status === s} onClick={() => setStatus(s)}
              className={`px-3 py-1.5 capitalize ${status === s ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{s}</button>
          ))}
        </div>
        {canManage && <Link href="/coaching/batches/new" className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">Create batch</Link>}
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading batches...</p>}
      {isError && (
        <p className="text-sm text-red-500">Could not load batches. <button className="underline" onClick={() => refetch()}>Retry</button></p>
      )}
      {data && data.length === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {status === "active" ? "No active batches yet." : "No archived batches."}
          {status === "active" && canManage && <> <Link href="/coaching/batches/new" className="underline">Create your first batch</Link>.</>}
        </div>
      )}
      {data && data.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground">{data.length} {data.length === 1 ? "batch" : "batches"}</p>
          <ul className="grid gap-3 sm:grid-cols-2">{data.map((b) => <BatchCard key={b.id} b={b} canManage={canManage} canEnroll={canEnroll} />)}</ul>
        </>
      )}
    </div>
  );
}
