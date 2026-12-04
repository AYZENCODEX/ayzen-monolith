import { useEffect, useMemo, useState } from "react";
import { Link, useSearch } from "wouter";
import { ArrowUpRight, Download, MessageSquare, Phone, Plus, Users } from "lucide-react";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { useBatches } from "@/lib/coaching-api";
import { useStudents } from "@/lib/coaching-students-api";
import { exportStudents } from "@/lib/coaching-export";
import { waHref } from "@/lib/coaching-wa";
import { Av, Card, Empty, ErrorNote, Loading, PageHead, Pill, Seg, Stat, initials } from "@/components/coaching/okas/ui";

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
  const activeBatches = (batches.data ?? []).filter((b) => b.status === "active");

  async function onExport() {
    setExporting(true); setExported(null);
    try {
      const n = await exportStudents({ search, batchId, enrolled });
      setExported(n);
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHead
        eyebrow="People"
        title="Students"
        sub={total ? `${total} ${total === 1 ? "student" : "students"}${search ? ` matching “${search}”` : ""} · ${activeBatches.length} active batches` : "search by name, nickname or guardian phone"}
        actions={
          <>
            <button type="button" className="okas-btn" onClick={onExport} disabled={exporting}>
              <Download /> {exporting ? "Exporting…" : "Export CSV"}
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

      <div className="okas-grid" data-cols="3">
        <Stat label="Students in view" value={String(total)} tone="accent" icon={<Users />} hint={<span>{enrolled === "active" ? "currently enrolled" : "including dropped"}</span>} />
        <Stat
          label="Filter"
          value={batchId ? (batches.data ?? []).find((b) => b.id === batchId)?.name ?? "—" : "All batches"}
          hint={<span>{batchId ? "batch filter on" : "no batch filter"}</span>}
        />
        <Stat label="Page" value={`${total ? offset + 1 : 0}–${Math.min(offset + PAGE, total)}`} hint={<span>of {total} students</span>} />
      </div>

      <Card
        title="Directory"
        sub="every student with guardian contact and batches"
        right={
          <div className="okas-toolbar">
            <div className="okas-search">
              <input
                aria-label="Search students"
                placeholder="Name, nickname or guardian phone"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
            </div>
            <select
              aria-label="Filter by batch"
              className="okas-input"
              value={batchId ?? ""}
              onChange={(e) => { setBatchId(e.target.value ? Number(e.target.value) : null); setOffset(0); }}
              style={{ width: 168, height: 32 }}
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
          </div>
        }
      >
        {isLoading ? (
          <Loading rows={6} />
        ) : isError ? (
          <ErrorNote onRetry={() => void refetch()}>Could not load students.</ErrorNote>
        ) : total === 0 ? (
          <Empty
            title={search || batchId ? "No students match these filters" : "No students yet"}
            action={
              canEnroll ? (
                <Link href="/coaching/students/new" className="okas-btn" data-size="sm" data-variant="primary">
                  <Plus /> {search || batchId ? "Enroll student" : "Enroll your first student"}
                </Link>
              ) : undefined
            }
          >
            {search || batchId ? "Try a shorter search or clear the batch filter." : "Add a student with a guardian phone to start collections."}
          </Empty>
        ) : (
          <>
            <div className="okas-table-wrap" data-busy={isFetching ? "true" : undefined}>
              <table className="okas-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>School / college</th>
                    <th>Batches</th>
                    <th>Guardian</th>
                    <th className="okas-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data!.students.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link href={`/coaching/students/view/${s.id}`} className="okas-person">
                          <Av name={s.fullName} id={s.id} size="sm" />
                          <span>
                            <span className="okas-name">{s.fullName}</span>
                            <span className="okas-meta">
                              {initials(s.fullName)} · #{s.id}{s.nickname ? ` · ${s.nickname}` : ""}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="okas-dim">{s.schoolCollege || <span style={{ opacity: 0.5 }}>—</span>}</td>
                      <td>
                        {s.batches.length === 0 ? (
                          <Pill>no batch</Pill>
                        ) : (
                          <div className="okas-chips">
                            {s.batches.slice(0, 2).map((b) => <Pill key={b.enrollmentId} tone="info">{b.batchName}</Pill>)}
                            {s.batches.length > 2 && <Pill>+{s.batches.length - 2}</Pill>}
                          </div>
                        )}
                      </td>
                      <td>
                        {s.guardianPhone ? (
                          <div className="okas-inline">
                            <a href={`tel:${s.guardianPhone}`} className="okas-dim okas-num">{s.guardianPhone}</a>
                            <a href={waHref(s.guardianPhone)} target="_blank" rel="noreferrer" className="okas-icon-btn" data-size="sm" aria-label={`WhatsApp ${s.fullName}'s guardian`}>
                              <MessageSquare />
                            </a>
                          </div>
                        ) : (
                          <span className="okas-dim" style={{ opacity: 0.5 }}>no phone</span>
                        )}
                      </td>
                      <td className="okas-right">
                        <div className="okas-inline" style={{ justifyContent: "flex-end" }}>
                          {s.guardianPhone && (
                            <a href={`tel:${s.guardianPhone}`} className="okas-icon-btn" data-size="sm" aria-label="Call guardian"><Phone /></a>
                          )}
                          <Link href={`/coaching/students/view/${s.id}`} className="okas-btn" data-size="sm">
                            Open <ArrowUpRight size={12} />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="okas-pager">
              <button type="button" className="okas-btn" data-size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</button>
              <span className="okas-meta">{offset + 1}–{Math.min(offset + PAGE, total)} of {total}</span>
              <button type="button" className="okas-btn" data-size="sm" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</button>
            </div>
          </>
        )}
      </Card>
    </>
  );
}
