import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { Check, Repeat, Users } from "lucide-react";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { ErrorNote, Loading, PageHead } from "@/components/coaching/okas/ui";
import { MigrateSheet } from "@/components/coaching/okas/sheets";
import { useBatches } from "@/lib/coaching-api";
import { useMergeApply, useMergePreview, useRoster } from "@/lib/okas-api";

/**
 * Merge batches or migrate students.
 * Merge: pick a target and the batches to fold into it; a preview shows exactly who moves
 * before the confirm button unlocks. Migrate: pick a batch, tick students, choose where they go.
 */
export default function BatchMerge() {
  const [location] = useLocation();
  const params = new URLSearchParams(location.split("?")[1] ?? "");
  const [mode, setMode] = useState<"merge" | "migrate">(params.get("mode") === "migrate" ? "migrate" : "merge");
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const batches = useBatches("active");

  if (batches.isLoading) return <Loading rows={3} />;
  if (batches.isError) return <ErrorNote onRetry={() => batches.refetch()}>Could not load batches.</ErrorNote>;
  const canMerge = !!role && can(role, "batches.merge");
  const canMigrate = !!role && can(role, "students.migrate");
  if (!canMerge && !canMigrate) return <ErrorNote>You do not have permission to merge batches or migrate students.</ErrorNote>;

  return (
    <>
      <PageHead
        eyebrow={<Link href="/coaching/batches">← Batches</Link>}
        title={mode === "merge" ? "Merge batches" : "Migrate students"}
        sub={mode === "merge" ? "Fold other batches into one. Students already in the target are not duplicated." : "Move chosen students out of one batch into another."}
      />
      <div className="okas-tabs" role="tablist">
        {canMerge && <button type="button" role="tab" aria-selected={mode === "merge"} data-active={mode === "merge"} onClick={() => setMode("merge")}><Users size={13} /> Merge batches</button>}
        {canMigrate && <button type="button" role="tab" aria-selected={mode === "migrate"} data-active={mode === "migrate"} onClick={() => setMode("migrate")}><Repeat size={13} /> Migrate students</button>}
      </div>
      {mode === "merge" && canMerge && <MergePanel list={batches.data ?? []} initialTarget={Number(params.get("target")) || 0} initialSources={(params.get("sources") ?? "").split(",").map(Number).filter(Boolean)} />}
      {mode === "migrate" && canMigrate && <MigratePanel list={batches.data ?? []} initialFrom={Number(params.get("from")) || 0} />}
    </>
  );
}

type B = { id: number; name: string; enrolled: number; capacity: number };

function MergePanel({ list, initialTarget, initialSources }: { list: B[]; initialTarget: number; initialSources: number[] }) {
  const [target, setTarget] = useState(initialTarget);
  const [sources, setSources] = useState<number[]>(initialSources);
  const [archive, setArchive] = useState(true);
  const preview = useMergePreview();
  const apply = useMergeApply();
  const key = `${target}:${sources.join(",")}`;

  useEffect(() => {
    apply.reset();
    const src = sources.filter((s) => s !== target);
    if (target && src.length) preview.mutate({ targetBatchId: target, sourceBatchIds: src });
    else preview.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const p = preview.data;
  const toggle = (id: number) => setSources((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  if (apply.isSuccess) {
    return (
      <section className="okas-card"><div className="okas-card-body">
        <p className="okas-sheet-ok"><Check size={16} /> Merged. {apply.data.moved} moved, {apply.data.duplicatesRetired} duplicate{apply.data.duplicatesRetired === 1 ? "" : "s"} retired{apply.data.archived.length ? `, ${apply.data.archived.length} batch${apply.data.archived.length === 1 ? "" : "es"} archived` : ""}.</p>
        <Link href={`/coaching/batches/view/${target}`} className="okas-btn" data-variant="primary">Open merged batch</Link>
      </div></section>
    );
  }

  return (
    <div className="okas-stack">
      <section className="okas-card">
        <div className="okas-card-head"><div className="okas-card-title">1. Keep this batch</div></div>
        <div className="okas-card-body">
          <label className="okas-field">
            <select value={target} onChange={(e) => { const v = Number(e.target.value); setTarget(v); setSources((c) => c.filter((x) => x !== v)); }}>
              <option value={0}>Choose the target batch…</option>
              {list.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.enrolled}/{b.capacity})</option>)}
            </select>
          </label>
        </div>
      </section>
      <section className="okas-card">
        <div className="okas-card-head"><div className="okas-card-title">2. Fold these into it</div></div>
        <div className="okas-card-body">
          {list.filter((b) => b.id !== target).map((b) => (
            <label key={b.id} className="okas-check">
              <input type="checkbox" checked={sources.includes(b.id)} onChange={() => toggle(b.id)} />
              <span><b>{b.name}</b> <em>{b.enrolled} student{b.enrolled === 1 ? "" : "s"}</em></span>
            </label>
          ))}
          {list.length < 2 && <p className="okas-hint">You need at least two active batches.</p>}
        </div>
      </section>

      {preview.isPending && <p className="okas-hint">Checking…</p>}
      {p && (
        <section className="okas-card" data-tone={p.plan.ok ? "good" : "warn"}>
          <div className="okas-card-head"><div className="okas-card-title">3. Preview</div></div>
          <div className="okas-card-body">
            <div className="okas-rowline"><span className="okas-rowline-k">Students who move</span><span className="okas-rowline-v">{p.plan.moves.length}</span></div>
            <div className="okas-rowline"><span className="okas-rowline-k">Already in {p.target.name}</span><span className="okas-rowline-v">{p.plan.alreadyEnrolled.length}</span></div>
            <div className="okas-rowline"><span className="okas-rowline-k">Seats left in target</span><span className="okas-rowline-v">{p.plan.seatsLeft ?? "no limit"}</span></div>
            {p.plan.moves.length > 0 && (
              <p className="okas-hint">{p.plan.moves.slice(0, 8).map((m) => p.nameByStudentId[String(m.studentId)] ?? `#${m.studentId}`).join(", ")}{p.plan.moves.length > 8 ? ` and ${p.plan.moves.length - 8} more` : ""}</p>
            )}
            {!p.plan.ok && <p role="alert" className="okas-err">{p.target.name} would be {p.plan.overflow} over capacity. Raise its capacity or fold fewer batches.</p>}
            <label className="okas-check"><input type="checkbox" checked={archive} onChange={(e) => setArchive(e.target.checked)} /><span>Archive the source batches once they are empty</span></label>
          </div>
        </section>
      )}
      {(preview.error || apply.error) && <p role="alert" className="okas-err">{((apply.error ?? preview.error) as Error).message}</p>}
      <button
        type="button" className="okas-btn" data-variant="primary" data-block="true"
        disabled={!p?.plan.ok || apply.isPending}
        onClick={() => { if (window.confirm(`Merge ${sources.length} batch${sources.length === 1 ? "" : "es"} into ${p?.target.name}?`)) apply.mutate({ targetBatchId: target, sourceBatchIds: sources.filter((s) => s !== target), archiveSources: archive }); }}
      >
        {apply.isPending ? "Merging…" : "Merge batches"}
      </button>
    </div>
  );
}

function MigratePanel({ list, initialFrom }: { list: B[]; initialFrom: number }) {
  const [from, setFrom] = useState(initialFrom);
  const [picked, setPicked] = useState<number[]>([]);
  const [open, setOpen] = useState(false);
  const roster = useRoster(from);
  useEffect(() => setPicked([]), [from]);
  const students = from ? roster.data?.students ?? [] : [];
  return (
    <div className="okas-stack">
      <section className="okas-card">
        <div className="okas-card-head"><div className="okas-card-title">1. Move students out of</div></div>
        <div className="okas-card-body">
          <label className="okas-field">
            <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>
              <option value={0}>Choose a batch…</option>
              {list.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.enrolled}/{b.capacity})</option>)}
            </select>
          </label>
        </div>
      </section>
      {from > 0 && (
        <section className="okas-card">
          <div className="okas-card-head"><div className="okas-card-title">2. Choose students</div>
            {students.length > 0 && <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" onClick={() => setPicked(picked.length === students.length ? [] : students.map((s) => s.studentId))}>{picked.length === students.length ? "Clear" : "Select all"}</button>}
          </div>
          <div className="okas-card-body">
            {roster.isLoading && <Loading rows={3} />}
            {roster.data && students.length === 0 && <p className="okas-hint">No students in this batch.</p>}
            {students.map((s) => (
              <label key={s.studentId} className="okas-check">
                <input type="checkbox" checked={picked.includes(s.studentId)} onChange={() => setPicked((c) => (c.includes(s.studentId) ? c.filter((x) => x !== s.studentId) : [...c, s.studentId]))} />
                <span><b>{s.fullName}</b></span>
              </label>
            ))}
          </div>
        </section>
      )}
      <button type="button" className="okas-btn" data-variant="primary" data-block="true" disabled={picked.length === 0} onClick={() => setOpen(true)}>
        <Repeat size={14} /> Choose destination for {picked.length} student{picked.length === 1 ? "" : "s"}
      </button>
      {open && <MigrateSheet studentIds={picked} fromBatchId={from} onClose={() => setOpen(false)} onDone={() => { setPicked([]); void roster.refetch(); }} />}
    </div>
  );
}
