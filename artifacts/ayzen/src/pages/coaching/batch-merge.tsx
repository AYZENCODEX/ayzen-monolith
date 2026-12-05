import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { AlertTriangle, ArrowRight, Repeat, Users } from "lucide-react";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { useBatches } from "@/lib/coaching-api";
import { useMergeExecute, useMergePlan, useMigrateExecute, useMigratePlan } from "@/lib/okas-api";

/**
 * Merge two batches, or migrate students between two batches.
 *
 * Both actions are two-step: the API plans first (no rows touched, returns
 * blockers) and only an explicit confirm runs the write. The plan is required
 * before the confirm button unlocks, so a teacher never lands on a blind button.
 */
export default function BatchMerge() {
  const [location, navigate] = useLocation();
  const params = new URLSearchParams(location.split("?")[1] ?? "");
  const modeParam = params.get("mode") === "migrate" ? "migrate" : "merge";
  const [mode, setMode] = useState<"merge" | "migrate">(modeParam);

  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const batches = useBatches("active");

  const initialTarget = Number(params.get("target")) || 0;
  const initialSources = (params.get("sources") ?? "").split(",").map(Number).filter(Boolean);

  const [target, setTarget] = useState<number>(initialTarget || 0);
  const [sources, setSources] = useState<number[]>(initialSources);
  const [archiveSources, setArchiveSources] = useState(true);
  const [allowOverflow, setAllowOverflow] = useState(false);

  const mergePlan = useMergePlan();
  const mergeRun = useMergeExecute();
  const migratePlan = useMigratePlan();
  const migrateRun = useMigrateExecute();

  const plan = mode === "merge" ? mergePlan.data?.plan : migratePlan.data?.plan;
  const running = mode === "merge" ? mergeRun : migrateRun;
  const planning = mode === "merge" ? mergePlan : migratePlan;

  useEffect(() => { planning.reset(); running.reset(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mode, target, sources.join(","), archiveSources, allowOverflow]);

  const list = batches.data ?? [];
  const targetBatch = useMemo(() => list.find((b) => b.id === target), [list, target]);
  const sourceBatches = useMemo(() => list.filter((b) => sources.includes(b.id)), [list, sources]);

  const canPlan = target > 0 && (mode === "merge" ? sources.length > 0 : true);

  function toggleSource(id: number) {
    setSources((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  function planNow() {
    if (mode === "merge") mergePlan.mutate({ targetBatchId: target, sourceBatchIds: sources });
    else migratePlan.mutate({ studentIds: sources, targetBatchId: target });
  }

  function confirm() {
    if (mode === "merge") {
      mergeRun.mutate({ targetBatchId: target, sourceBatchIds: sources, archiveSources, allowCapacityOverflow: allowOverflow });
    } else {
      migrateRun.mutate({ studentIds: sources, targetBatchId: target, allowCapacityOverflow: allowOverflow });
    }
  }

  if (batches.isLoading) return <Loading rows={3} />;
  if (batches.isError) return <ErrorNote onRetry={() => batches.refetch()}>Batches load hoyni.</ErrorNote>;
  if (!role || (role !== "owner" && !role.startsWith("owner"))) {
    return <ErrorNote>Only the workspace owner can merge batches or migrate students.</ErrorNote>;
  }

  return (
    <>
      <PageHead
        eyebrow={<Link href="/coaching/batches">Batches</Link>}
        title={mode === "merge" ? "Merge batches" : "Migrate students"}
        sub={mode === "merge"
          ? "Move every student of the source batches into one target batch, then archive the empty ones."
          : "Move selected students into another batch. Nothing else about them changes."}
      />

      <div className="okas-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === "merge"} data-active={mode === "merge"} onClick={() => setMode("merge")}><Users size={13} /> Merge batches</button>
        <button type="button" role="tab" aria-selected={mode === "migrate"} data-active={mode === "migrate"} onClick={() => setMode("migrate")}><Repeat size={13} /> Migrate students</button>
      </div>

      <div className="okas-cols">
        <section className="okas-card">
          <div className="okas-card-head"><div className="okas-card-title">{mode === "merge" ? "Source batches" : "Student IDs"}</div></div>
          <div className="okas-card-body">
            {mode === "merge" ? (
              <>
                <p className="okas-hint">Je batch gula merge hobe.</p>
                {list.filter((b) => b.id !== target).map((b) => (
                  <label key={b.id} className="okas-check">
                    <input type="checkbox" checked={sources.includes(b.id)} onChange={() => toggleSource(b.id)} />
                    <span>
                      <b>{b.name}</b>
                      <em>{b.subject} · {b.enrolled}/{b.capacity} students</em>
                    </span>
                  </label>
                ))}
                {list.length === 0 && <p className="okas-hint">Kono active batch nei.</p>}
              </>
            ) : (
              <>
                <p className="okas-hint">Student id gulo comma diye dao (roster page theke copy kora jay).</p>
                <input
                  className="okas-input"
                  style={{ width: "100%" }}
                  value={sources.join(",")}
                  onChange={(e) => setSources(e.target.value.split(",").map((v) => Number(v.trim())).filter((n) => Number.isFinite(n) && n > 0))}
                  placeholder="e.g. 12, 15, 19"
                />
              </>
            )}
          </div>
        </section>

        <section className="okas-card">
          <div className="okas-card-head"><div className="okas-card-title">{mode === "merge" ? "Target batch" : "Move into"}</div></div>
          <div className="okas-card-body">
            <select className="okas-input" style={{ width: "100%" }} value={target || ""} onChange={(e) => setTarget(Number(e.target.value))}>
              <option value="">Choose a batch</option>
              {list.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.enrolled}/{b.capacity})</option>)}
            </select>
            {targetBatch && (
              <div className="okas-hint" style={{ marginTop: 8 }}>
                {targetBatch.enrolled}/{targetBatch.capacity} filled · {Math.max(0, targetBatch.capacity - targetBatch.enrolled)} seats free
                {sourceBatches.length > 0 && mode === "merge" ? ` · incoming ${sourceBatches.reduce((n, b) => n + b.enrolled, 0)}` : ""}
              </div>
            )}

            <label className="okas-check" style={{ marginTop: 12 }}>
              <input type="checkbox" checked={allowOverflow} onChange={(e) => setAllowOverflow(e.target.checked)} />
              <span><b>Allow over capacity</b><em>Off by default: the plan refuses when it would exceed the target capacity.</em></span>
            </label>
            {mode === "merge" && (
              <label className="okas-check">
                <input type="checkbox" checked={archiveSources} onChange={(e) => setArchiveSources(e.target.checked)} />
                <span><b>Archive empty sources</b><em>Recommendation: on. No batch is deleted, only archived.</em></span>
              </label>
            )}

            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button type="button" className="okas-btn" data-variant="primary" disabled={!canPlan || planning.isPending} onClick={planNow}>
                {planning.isPending ? "Planning…" : "Preview plan"}
              </button>
            </div>
            {planning.isError && <p role="alert" className="okas-err" style={{ marginTop: 10 }}>{(planning.error as Error).message}</p>}
          </div>
        </section>
      </div>

      {plan && (
        <section className="okas-card">
          <div className="okas-card-head">
            <div className="okas-card-title">Plan</div>
            <Pill tone={plan.ok ? "good" : "danger"}>{plan.ok ? `ready · ${plan.students.length} students` : "blocked"}</Pill>
          </div>
          <div className="okas-card-body">
            {plan.blockers.length > 0 && (
              <ul className="okas-list">
                {plan.blockers.map((b) => <li key={b}><AlertTriangle size={13} /> {b}</li>)}
              </ul>
            )}
            {plan.warnings.length > 0 && (
              <ul className="okas-list" data-tone="warn">
                {plan.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            )}
            <p className="okas-hint">Preview te kono row change hoyni. Confirm korle {plan.students.length} student move hobe.</p>
            <button type="button" className="okas-btn" data-variant="primary" disabled={!plan.ok || running.isPending} onClick={confirm}>
              {running.isPending ? "Moving…" : mode === "merge" ? "Confirm merge" : "Confirm migration"} <ArrowRight size={14} />
            </button>
            {running.isError && <p role="alert" className="okas-err" style={{ marginTop: 10 }}>{(running.error as Error).message}</p>}
            {running.isSuccess && <p className="okas-hint" style={{ marginTop: 10 }}>Done. Students move hoyeche; roster refresh koro.</p>}
          </div>
        </section>
      )}
    </>
  );
}
