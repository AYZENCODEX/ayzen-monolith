import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useStudents } from "@/lib/coaching-students-api";

/** Guardians — every student's guardian contact in one searchable list; WhatsApp opt-in lives on the student page. */
const PAGE = 25;

export default function Guardians() {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const { data, isLoading, isError, refetch } = useStudents({ search, batchId: null, enrolled: "active", offset, limit: PAGE });

  useEffect(() => {
    const t = setTimeout(() => { setSearch(input.trim()); setOffset(0); }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const total = data?.total ?? 0;
  return (
    <div className="space-y-4">
      <input aria-label="Search guardians" className="w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="Search by student, nickname or phone"
        value={input} onChange={(e) => setInput(e.target.value)} />
      {isLoading && <p className="text-sm text-muted-foreground" role="status">Loading guardians…</p>}
      {isError && <p className="text-sm text-destructive" role="alert">Could not load guardians. <button type="button" className="underline" onClick={() => void refetch()}>Retry</button></p>}
      {data && data.students.length === 0 && <p className="text-sm text-muted-foreground">No guardians found{search ? " for that search" : " yet — enroll a student with a guardian phone to see them here"}.</p>}
      {data && data.students.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-3 py-2">Student</th><th className="px-3 py-2">Guardian phone</th><th className="px-3 py-2">Batches</th><th className="px-3 py-2" /></tr>
            </thead>
            <tbody>
              {data.students.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="px-3 py-2 font-medium">{s.fullName}{s.nickname ? <span className="text-muted-foreground"> · {s.nickname}</span> : null}</td>
                  <td className="px-3 py-2">{s.guardianPhone ? <a className="underline-offset-2 hover:underline" href={`tel:${s.guardianPhone}`}>{s.guardianPhone}</a> : <span className="text-muted-foreground">No phone</span>}</td>
                  <td className="px-3 py-2 text-muted-foreground">{s.batches.map((b) => b.batchName).join(", ") || "—"}</td>
                  <td className="px-3 py-2 text-right"><Link href={`/coaching/students/view/${s.id}`} className="text-primary hover:underline">Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > PAGE && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{offset + 1}–{Math.min(offset + PAGE, total)} of {total}</span>
          <div className="flex gap-2">
            <button type="button" className="rounded-md border px-3 py-1.5 disabled:opacity-40" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</button>
            <button type="button" className="rounded-md border px-3 py-1.5 disabled:opacity-40" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
