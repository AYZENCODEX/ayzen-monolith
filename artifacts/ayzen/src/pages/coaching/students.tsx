import { useEffect, useState } from "react";
import { Link } from "wouter";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { useBatches } from "@/lib/coaching-api";
import { useStudents } from "@/lib/coaching-students-api";

const PAGE = 25;

export default function StudentList() {
  const me = useCoachingMe().data;
  const canEnroll = !!me && "role" in me && can(me.role, "students.enroll");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [batchId, setBatchId] = useState<number | null>(null);
  const [enrolled, setEnrolled] = useState<"active" | "any">("active");
  const [offset, setOffset] = useState(0);
  const batches = useBatches("all");
  const { data, isLoading, isError, refetch } = useStudents({ search, batchId, enrolled, offset, limit: PAGE });

  // debounce typing; reset to the first page whenever a filter changes
  useEffect(() => {
    const t = setTimeout(() => { setSearch(input.trim()); setOffset(0); }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const total = data?.total ?? 0;
  const inputCls = "rounded-md border bg-background px-3 py-2 text-sm";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search students" className={`${inputCls} min-w-0 flex-1`} placeholder="Search name, nickname or phone"
          value={input} onChange={(e) => setInput(e.target.value)} />
        <select aria-label="Filter by batch" className={inputCls} value={batchId ?? ""}
          onChange={(e) => { setBatchId(e.target.value ? Number(e.target.value) : null); setOffset(0); }}>
          <option value="">All batches</option>
          {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}{b.status === "archived" ? " (archived)" : ""}</option>)}
        </select>
        {canEnroll && <Link href="/coaching/students/new" className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">Enroll student</Link>}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={enrolled === "active"} disabled={batchId !== null}
          onChange={(e) => { setEnrolled(e.target.checked ? "active" : "any"); setOffset(0); }} />
        Currently enrolled only
      </label>

      {isLoading && <p className="text-sm text-muted-foreground">Loading students...</p>}
      {isError && <p className="text-sm text-red-500">Could not load students. <button className="underline" onClick={() => refetch()}>Retry</button></p>}
      {data && total === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {search || batchId ? "No students match these filters." : "No students yet."}
          {!search && !batchId && canEnroll && <> <Link href="/coaching/students/new" className="underline">Enroll your first student</Link>.</>}
        </div>
      )}
      {data && total > 0 && (
        <>
          <p className="text-xs text-muted-foreground">{total} {total === 1 ? "student" : "students"}</p>
          <ul className="divide-y rounded-lg border">
            {data.students.map((s) => (
              <li key={s.id}>
                <Link href={`/coaching/students/view/${s.id}`} className="block space-y-1 px-4 py-3 hover:bg-muted">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">{s.fullName}{s.nickname && <span className="font-normal text-muted-foreground"> ({s.nickname})</span>}</span>
                    <span className="text-xs text-muted-foreground">{s.guardianPhone}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {s.schoolCollege && <>{s.schoolCollege} · </>}
                    {s.batches.length ? s.batches.map((b) => b.batchName).join(", ") : "Not in any batch"}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between text-sm">
            <button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))} className="rounded-md border px-3 py-1.5 disabled:opacity-40">Previous</button>
            <span className="text-xs text-muted-foreground">{offset + 1}–{Math.min(offset + PAGE, total)} of {total}</span>
            <button disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)} className="rounded-md border px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        </>
      )}
    </div>
  );
}
