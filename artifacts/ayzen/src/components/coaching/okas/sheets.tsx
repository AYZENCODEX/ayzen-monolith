import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Check, Plus, Repeat, Search, X } from "lucide-react";
import { useBatches } from "@/lib/coaching-api";
import { useEnrollExisting, useMigrateApply, useMigratePreview, useStudentSearch } from "@/lib/okas-api";
import { Av } from "@/components/coaching/okas/ui";

/** Bottom sheet on phones, centred card on desktop. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="okas-bs" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="okas-bs-scrim" aria-label="Close" onClick={onClose} />
      <div className="okas-bs-panel">
        <div className="okas-bs-head">
          <span className="okas-bs-grab" aria-hidden />
          <b>{title}</b>
          <button type="button" className="okas-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="okas-bs-body">{children}</div>
      </div>
    </div>
  );
}

/** Move one or more students into another batch (leaves only `fromBatchId` when given). */
export function MigrateSheet({ studentIds, fromBatchId, onClose, onDone }: { studentIds: number[]; fromBatchId: number | null; onClose: () => void; onDone?: () => void }) {
  const batches = useBatches("active");
  const [target, setTarget] = useState(0);
  const preview = useMigratePreview();
  const apply = useMigrateApply();
  const options = (batches.data ?? []).filter((b) => b.id !== fromBatchId);

  useEffect(() => {
    apply.reset();
    if (target) preview.mutate({ studentIds, targetBatchId: target, fromBatchId });
    else preview.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const p = preview.data;
  const dup = p?.blocked.filter((b) => b.res.verdict.reason === "already_enrolled").length ?? 0;
  const err = (apply.error ?? preview.error) as Error | null;

  if (apply.isSuccess) {
    return (
      <Sheet title="Students moved" onClose={() => { onDone?.(); onClose(); }}>
        <p className="okas-bs-ok"><Check size={16} /> {apply.data.moved} student{apply.data.moved === 1 ? "" : "s"} moved.</p>
        <button type="button" className="okas-btn" data-variant="primary" data-block="true" onClick={() => { onDone?.(); onClose(); }}>Done</button>
      </Sheet>
    );
  }

  return (
    <Sheet title={`Move ${studentIds.length} student${studentIds.length === 1 ? "" : "s"} to another batch`} onClose={onClose}>
      <label className="okas-field">
        <span>Move to</span>
        <select value={target} onChange={(e) => setTarget(Number(e.target.value))}>
          <option value={0}>Choose a batch…</option>
          {options.map((b) => (
            <option key={b.id} value={b.id}>{b.name} ({b.enrolled}/{b.capacity})</option>
          ))}
        </select>
      </label>

      {preview.isPending && <p className="okas-hint">Checking…</p>}
      {p && (
        <div className="okas-bs-note" data-tone={p.ok ? "good" : "warn"}>
          {p.ok && <>All {studentIds.length} can move to <b>{p.target?.name}</b>.</>}
          {!p.ok && (
            <>
              {dup > 0 && <div>{dup} already in {p.target?.name}.</div>}
              {p.overflow > 0 && <div>{p.target?.name} has room for {p.target ? p.target.capacity - p.target.active : 0} more; {p.overflow} too many selected.</div>}
            </>
          )}
        </div>
      )}
      {err && <p role="alert" className="okas-err">{err.message}</p>}

      <button
        type="button" className="okas-btn" data-variant="primary" data-block="true"
        disabled={!p?.ok || apply.isPending}
        onClick={() => apply.mutate({ studentIds, targetBatchId: target, fromBatchId })}
      >
        <Repeat size={14} /> {apply.isPending ? "Moving…" : "Move students"}
      </button>
    </Sheet>
  );
}

/** Enroll a student that already exists in the workspace. */
export function EnrollSheet({ batchId, onClose }: { batchId: number; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const list = useStudentSearch(term, true);
  const enroll = useEnrollExisting();
  const rows = (list.data?.students ?? []).filter((s) => !s.batches.some((b) => b.batchId === batchId));

  return (
    <Sheet title="Enroll an existing student" onClose={onClose}>
      <form className="okas-search" role="search" onSubmit={(e) => e.preventDefault()}>
        <Search size={14} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or guardian phone" aria-label="Search students" />
      </form>
      {list.isLoading && <p className="okas-hint">Loading…</p>}
      {list.data && rows.length === 0 && <p className="okas-hint">No matching student outside this batch.</p>}
      <div className="okas-bs-list">
        {rows.map((s) => (
          <div key={s.id} className="okas-bs-row">
            <Av name={s.fullName} id={s.id} size="sm" />
            <span className="okas-bs-id">
              <b>{s.fullName}</b>
              <em>{[s.schoolCollege, s.guardianPhone].filter(Boolean).join(" · ") || (s.batches.length ? s.batches.map((b) => b.batchName).join(", ") : "Not in any batch")}</em>
            </span>
            <button type="button" className="okas-btn" data-size="sm" disabled={enroll.isPending} onClick={() => enroll.mutate({ studentId: s.id, batchId })}>Enroll</button>
          </div>
        ))}
      </div>
      {enroll.isError && <p role="alert" className="okas-err">{(enroll.error as Error).message}</p>}
      {enroll.isSuccess && <p className="okas-bs-ok"><Check size={15} /> Enrolled.</p>}
      <Link href={`/coaching/students/new?batchId=${batchId}`} className="okas-btn" data-block="true"><Plus size={14} /> Add a new student instead</Link>
    </Sheet>
  );
}

