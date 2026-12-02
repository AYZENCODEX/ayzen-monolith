import { useState } from "react";
import { Link } from "wouter";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { useBatches } from "@/lib/coaching-api";
import { useDropEnrollment, useEnrollExisting, useStudent } from "@/lib/coaching-students-api";

const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (<><dt className="text-muted-foreground">{label}</dt><dd>{value}</dd></>);
}

export default function StudentDetail({ id }: { id: number }) {
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : "";
  const { data, isLoading, isError } = useStudent(id);
  const batches = useBatches("active");
  const enrollExisting = useEnrollExisting(id);
  const drop = useDropEnrollment();
  const [pick, setPick] = useState("");

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading student...</p>;
  if (isError || !data) return <p className="text-sm text-red-500">Student not found. <Link href="/coaching/students" className="underline">Back to students</Link></p>;

  const { student: s, guardians, enrollments } = data;
  const activeBatchIds = new Set(enrollments.filter((e) => e.status === "active").map((e) => e.batchId));
  const options = (batches.data ?? []).filter((b) => !activeBatchIds.has(b.id));

  function onDrop(enrollmentId: number, name: string) {
    if (window.confirm(`Remove ${s.fullName} from ${name}? This frees the seat. Their history is kept.`)) drop.mutate(enrollmentId);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="space-y-2 rounded-lg border p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-lg font-semibold">{s.fullName}{s.nickname && <span className="font-normal text-muted-foreground"> ({s.nickname})</span>}</h2>
          {can(role, "students.enroll") && <Link href={`/coaching/students/edit/${s.id}`} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted">Edit</Link>}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <Row label="School/college" value={s.schoolCollege} />
          <Row label="Curriculum" value={s.curriculum} />
          <Row label="Father" value={s.fatherName} />
          <Row label="Mother" value={s.motherName} />
          <Row label="Address" value={s.address} />
          <Row label="Residential" value={s.residentialAddress} />
        </dl>
      </section>

      <section className="space-y-2 rounded-lg border p-4">
        <h3 className="font-medium">Guardian</h3>
        {guardians.map((g) => (
          <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>{g.name ?? "—"} <span className="text-muted-foreground">({g.relation})</span> · {g.phone}</span>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs">{g.whatsappOptIn ? "WhatsApp opted in" : "WhatsApp not opted in"}</span>
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded-lg border p-4">
        <h3 className="font-medium">Batches</h3>
        {enrollments.length === 0 && <p className="text-sm text-muted-foreground">Not enrolled in any batch.</p>}
        <ul className="divide-y">
          {enrollments.map((e) => (
            <li key={e.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 text-sm ${e.status === "dropped" ? "opacity-60" : ""}`}>
              <div>
                <div className="font-medium">{e.batchName}{e.status === "dropped" && " (left)"}</div>
                <div className="text-xs text-muted-foreground">
                  {taka(e.monthlyFee)}/mo{e.feeOverride !== null && " (custom)"} · joined {e.joinedAt}
                </div>
              </div>
              {e.status === "active" && can(role, "batches.manage") && (
                <button onClick={() => onDrop(e.id, e.batchName)} disabled={drop.isPending} className="rounded-md border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50">Remove</button>
              )}
            </li>
          ))}
        </ul>
        {drop.isError && <p role="alert" className="text-xs text-red-500">{(drop.error as Error).message}</p>}

        {can(role, "students.enroll") && options.length > 0 && (
          <div className="space-y-2 border-t pt-3">
            <div className="flex gap-2">
              <select aria-label="Enroll in another batch" className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm" value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">Enroll in another batch...</option>
                {options.map((b) => <option key={b.id} value={b.id} disabled={b.enrolled >= b.capacity}>{b.name} ({b.enrolled}/{b.capacity}){b.enrolled >= b.capacity ? " — full" : ""}</option>)}
              </select>
              <button disabled={!pick || enrollExisting.isPending}
                onClick={() => enrollExisting.mutate({ batchId: Number(pick), feeOverride: null }, { onSuccess: () => setPick("") })}
                className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">Enroll</button>
            </div>
            {enrollExisting.isError && <p role="alert" className="text-xs text-red-500">{(enrollExisting.error as Error).message}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
