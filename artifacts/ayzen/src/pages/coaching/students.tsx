import { useEffect, useMemo, useState } from "react";
import { Link, useSearch } from "wouter";
import { ArrowUpRight, Download, MessageSquare, Plus } from "lucide-react";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { useBatches } from "@/lib/coaching-api";
import { useStudents } from "@/lib/coaching-students-api";
import { exportStudents } from "@/lib/coaching-export";
import { waHref } from "@/lib/coaching-wa";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill, Seg } from "@/components/coaching/okas/ui";

const PAGE = 25;

export default function StudentList() {
  const me = useCoachingMe().data;
  const canEnroll = !!me && "role" in me && can(me.role, "students.enroll");
  const urlSearch = useSearch();
  const initialQ = useMemo(() => new URLSearchParams(urlSearch).get("q") ?? "", [urlSearch]);

  const [input, setInput] = useState(initialQ);
  const [search, setSearch] = useState(initialQ);
  const [batchId, setBatchId] = useState<number | null>(null);
  const [enrolled, setEnrolled] = useState<"active" | "any">("active");
  const [offset, setOffset] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<number | null>(null);

  const batches = useBatches("all");
  const { data, isLoading, isError, refetch, isFetching } = useStudents({ search, batchId, enrolled, offset, limit: PAGE });

  useEffect(() => {
    if (initialQ) { setInput(initialQ); setSearch(initialQ); setOffset(0); }
  }, [initialQ]);

  // debounce typing; reset to the first page whenever a filter changes
  useEffect(() => {
    const t = setTimeout(() => { setSearch(input.trim()); setOffset(0); }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const total = data?.total ?? 0;

  async function onExport() {
    setExporting(true); setExported(null);
    try {
      const n = await exportStudents({ search, batchId, enrolled });
      setExported(n);
    } finally {
      setExporting(false);
    }
  }

  const rows = data?.students ?? [];
  const batchName = batchId ? (batches.data ?? []).find((b) => b.id === batchId)?.name : null;
  const filtered = !!(search || batchId);

  return (
    <>
      <PageHead
        eyebrow="People"
        title="Students"
        sub={total ? `${total} ${total === 1 ? "student" : "students"}${batchName ? ` in ${batchName}` : ""}${search ? ` matching “${search}”` : ""}` : "Search by name, nickname or guardian phone"}
        actions={
          <>
            <button type="button" className="okas-btn" onClick={onExport} disabled={exporting}>
              <Download /> {exporting ? "Exporting…" : "Export"}
            </button>
            {canEnroll && (
              <Link href="/coaching/students/new" className="okas-btn" data-variant="primary">
                <Plus /> Enroll student
              </Link>
            )}
          </>
        }
      />

      {exported != null && (
        <div className="okas-note" data-tone="good">
          <span>Exported {exported} row{exported === 1 ? "" : "s"} to CSV.</span>
        </div>
      )}

      <div className="okas-toolbar" style={{ marginBottom: 12 }}>
        <div className="okas-search" style={{ flex: 1, minWidth: 200 }}>
          <input
            aria-label="Search students"
            placeholder="Search name, nickname or guardian phone"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter by batch"
          className="okas-input"
          value={batchId ?? ""}
          onChange={(e) => { setBatchId(e.target.value ? Number(e.target.value) : null); setOffset(0); }}
          style={{ width: 176, height: 34 }}
        >
          <option value="">All batches</option>
          {(batches.data ?? []).map((b) => (
            <option key={b.id} value={b.id}>{b.name}{b.status === "archived" ? " (archived)" : ""}</option>
          ))}
        </select>
        <Seg
          options={[{ key: "active", label: "Enrolled" }, { key: "any", label: "Everyone" }]}
          value={enrolled}
          onChange={(v) => { setEnrolled(v as "active" | "any"); setOffset(0); }}
        />
        {filtered && (
          <button type="button" className="okas-btn" data-variant="ghost" data-size="sm" onClick={() => { setInput(""); setSearch(""); setBatchId(null); setOffset(0); }}>Clear</button>
        )}
      </div>

      {isLoading ? (
        <Loading rows={6} />
      ) : isError ? (
        <ErrorNote onRetry={() => void refetch()}>Could not load students.</ErrorNote>
      ) : total === 0 ? (
        <Empty
          title={filtered ? "No students match these filters" : "No students yet"}
          action={
            canEnroll ? (
              <Link href="/coaching/students/new" className="okas-btn" data-size="sm" data-variant="primary">
                <Plus /> {filtered ? "Enroll student" : "Enroll your first student"}
              </Link>
            ) : undefined
          }
        >
          {filtered ? "Try a shorter search or clear the batch filter." : "Add a student with a guardian phone to start collections."}
        </Empty>
      ) : (
        <div className="okas-card" data-flush="true" style={{ opacity: isFetching ? 0.7 : 1 }}>
          <div className="okas-slist-head" aria-hidden="true">
            <span>Student</span><span>Batches</span><span>Guardian</span><span>Fees</span><span />
          </div>
          {rows.map((s) => (
            <div className="okas-slist-row" key={s.id}>
              <Link href={`/coaching/students/view/${s.id}`} className="okas-person">
                <Av name={s.fullName} id={s.id} size="sm" />
                <span>
                  <span className="okas-name">{s.fullName}</span>
                  <span className="okas-meta">#{s.id}{s.nickname ? ` · ${s.nickname}` : ""}{s.schoolCollege ? ` · ${s.schoolCollege}` : ""}</span>
                </span>
              </Link>
              <div className="okas-chips" data-label="Batches">
                {s.batches.length === 0 ? <Pill>no batch</Pill> : (
                  <>
                    {s.batches.slice(0, 2).map((b) => <Pill key={b.enrollmentId} tone="info">{b.batchName}</Pill>)}
                    {s.batches.length > 2 && <Pill>+{s.batches.length - 2}</Pill>}
                  </>
                )}
              </div>
              <div className="okas-inline" data-label="Guardian">
                {s.guardianPhone ? (
                  <>
                    <a href={`tel:${s.guardianPhone}`} className="okas-dim okas-num">{s.guardianPhone}</a>
                    <a href={waHref(s.guardianPhone)} target="_blank" rel="noreferrer" className="okas-icon-btn" data-size="sm" aria-label={`WhatsApp ${s.fullName}'s guardian`}><MessageSquare /></a>
                  </>
                ) : <span className="okas-dim" style={{ opacity: 0.5 }}>no phone</span>}
              </div>
              <div data-label="Fees">
                {s.overdueBdt > 0 ? <Pill tone="danger" dot>৳{s.overdueBdt.toLocaleString("en-US")} overdue</Pill>
                  : s.dueBdt > 0 ? <Pill tone="warn">৳{s.dueBdt.toLocaleString("en-US")} due</Pill>
                  : <Pill tone="good">Clear</Pill>}
              </div>
              <div className="okas-inline" style={{ justifyContent: "flex-end" }}>
                <Link href={`/coaching/students/view/${s.id}`} className="okas-btn" data-size="sm">Open <ArrowUpRight size={12} /></Link>
              </div>
            </div>
          ))}
          <div className="okas-pager">
            <button type="button" className="okas-btn" data-size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</button>
            <span className="okas-meta">{offset + 1}–{Math.min(offset + PAGE, total)} of {total}</span>
            <button type="button" className="okas-btn" data-size="sm" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</button>
          </div>
        </div>
      )}
    </>
  );
}
