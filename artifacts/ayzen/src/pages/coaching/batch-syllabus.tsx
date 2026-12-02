import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowUp } from "lucide-react";
import { can, formatTime12, TOPIC_LIMITS, type TopicStatus } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { fmtDate, PaceBadge, ProgressBar } from "@/components/coaching/syllabus-parts";
import { CoachingApiError } from "@/lib/coaching-api";
import {
  useAddTopic, useBulkAddTopics, useCancelSession, useDeleteTopic, useMarkHeld, useReopenSession, useReorderTopics,
  useSetTarget, useSyllabus, useUpdateTopic, type Syllabus, type SyllabusSession, type SyllabusTopic,
} from "@/lib/coaching-syllabus-api";

const inputCls = "w-full rounded-md border bg-background px-3 py-2 text-sm";
const btnCls = "rounded-md border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50";
const primaryBtn = "rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50";

const STATUS_LABEL: Record<TopicStatus, string> = { pending: "Not started", in_progress: "In progress", done: "Done" };
const STATUS_CLS: Record<TopicStatus, string> = {
  pending: "bg-muted text-muted-foreground",
  in_progress: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  done: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
};

function ErrorLine({ error }: { error: unknown }) {
  if (!error) return null;
  const e = error as CoachingApiError;
  const lines = (e.data?.lineErrors as { line: number; message: string }[] | undefined) ?? [];
  return (
    <div role="alert" className="space-y-0.5 text-xs text-red-500">
      <p>{e.message}</p>
      {e.fieldErrors && Object.values(e.fieldErrors).map((m) => <p key={m}>{m}</p>)}
      {lines.slice(0, 5).map((l) => <p key={l.line}>Line {l.line}: {l.message}</p>)}
    </div>
  );
}

// ------------------------------------------------------------------ today's class

function TodayCard({ data, canManage }: { data: Syllabus; canManage: boolean }) {
  const batchId = data.batch.id;
  const { date, isClassDay, session, suggestedTopicId } = data.today;
  const open = data.topics.filter((t) => t.status !== "done");
  const [topicId, setTopicId] = useState<string>(String(session?.targetTopicId ?? suggestedTopicId ?? ""));
  const [topicDone, setTopicDone] = useState(false);
  const [note, setNote] = useState("");
  const setTarget = useSetTarget(batchId);
  const markHeld = useMarkHeld(batchId);
  const cancel = useCancelSession(batchId);
  const reopen = useReopenSession(batchId);
  const title = (id: number | null) => data.topics.find((t) => t.id === id)?.title ?? null;
  const chosen = topicId ? Number(topicId) : null;
  const busy = setTarget.isPending || markHeld.isPending || cancel.isPending || reopen.isPending;
  const err = setTarget.error ?? markHeld.error ?? cancel.error ?? reopen.error;

  return (
    <section className="space-y-3 rounded-lg border p-4" aria-labelledby="today-h">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="today-h" className="font-semibold">Today · {fmtDate(date)}</h2>
        <span className="text-xs text-muted-foreground">
          {isClassDay ? `${formatTime12(data.batch.startTime)} – ${formatTime12(data.batch.endTime)}` : "Not a scheduled class day"}
        </span>
      </div>

      {session?.status === "held" && (
        <div className="space-y-2">
          <p className="text-sm">
            Class taught{session.taughtTopicId ? <>: <strong>{title(session.taughtTopicId)}</strong>{session.topicCompleted ? " (topic finished)" : ""}</> : " (no syllabus topic)"}.
          </p>
          {session.note && <p className="text-sm text-muted-foreground">{session.note}</p>}
          {canManage && <button className={btnCls} disabled={busy} onClick={() => reopen.mutate(date)}>Undo</button>}
        </div>
      )}

      {session?.status === "cancelled" && (
        <div className="space-y-2">
          <p className="text-sm">Today's class is cancelled.</p>
          {canManage && <button className={btnCls} disabled={busy} onClick={() => reopen.mutate(date)}>Undo</button>}
        </div>
      )}

      {(!session || session.status === "planned") && (
        <div className="space-y-3">
          {session?.targetTopicId && <p className="text-sm text-muted-foreground">Target: <strong className="text-foreground">{title(session.targetTopicId)}</strong></p>}
          {!canManage && !session?.targetTopicId && <p className="text-sm text-muted-foreground">No target set for today.</p>}
          {canManage && (
            data.topics.length === 0 ? (
              <p className="text-sm text-muted-foreground">Add topics below first, then set today's target.</p>
            ) : (
              <>
                <div className="space-y-1">
                  <label htmlFor="today-topic" className="text-sm font-medium">Topic</label>
                  <select id="today-topic" className={inputCls} value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                    <option value="">No syllabus topic (test, doubt class, revision)</option>
                    {open.map((t) => <option key={t.id} value={t.id}>{t.position}. {t.title}</option>)}
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={topicDone} disabled={!chosen} onChange={(e) => setTopicDone(e.target.checked)} />
                  This topic is finished after today's class
                </label>
                <input className={inputCls} aria-label="Note (optional)" placeholder="Note (optional)" maxLength={TOPIC_LIMITS.noteMax} value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <button className={primaryBtn} disabled={busy} onClick={() => markHeld.mutate({ date, topicId: chosen, topicDone: topicDone && !!chosen, note })}>Class taught</button>
                  <button className={btnCls} disabled={busy} onClick={() => setTarget.mutate({ date, topicId: chosen, note })}>Save as today's target</button>
                  <button className={btnCls} disabled={busy} onClick={() => { if (window.confirm("Mark today's class as cancelled?")) cancel.mutate({ date, note }); }}>Cancel class</button>
                </div>
              </>
            )
          )}
        </div>
      )}
      <ErrorLine error={err} />
    </section>
  );
}

// ------------------------------------------------------------------ topics

function TopicEditor({ t, batchId, onDone }: { t: SyllabusTopic; batchId: number; onDone: () => void }) {
  const update = useUpdateTopic(batchId);
  const [title, setTitle] = useState(t.title);
  const [classes, setClasses] = useState(String(t.plannedClasses));
  const [start, setStart] = useState(t.plannedStart ?? "");

  function submit(e: FormEvent) {
    e.preventDefault();
    update.mutate({ id: t.id, title, plannedClasses: classes, plannedStart: start || null }, { onSuccess: onDone });
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <input className={inputCls} aria-label="Topic title" value={title} maxLength={TOPIC_LIMITS.titleMax} onChange={(e) => setTitle(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-xs text-muted-foreground">Planned classes
          <input className={inputCls} inputMode="numeric" value={classes} onChange={(e) => setClasses(e.target.value)} />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">Planned start (optional)
          <input className={inputCls} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
      </div>
      <div className="flex gap-2">
        <button className={primaryBtn} disabled={update.isPending}>Save</button>
        <button type="button" className={btnCls} onClick={onDone}>Cancel</button>
      </div>
      <ErrorLine error={update.error} />
    </form>
  );
}

function TopicRow({ t, i, total, batchId, canManage, onMove }: {
  t: SyllabusTopic; i: number; total: number; batchId: number; canManage: boolean; onMove: (from: number, to: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const update = useUpdateTopic(batchId);
  const del = useDeleteTopic(batchId);
  const busy = update.isPending || del.isPending;

  return (
    <li className="space-y-2 rounded-lg border p-3">
      {editing ? <TopicEditor t={t} batchId={batchId} onDone={() => setEditing(false)} /> : (
        <>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium"><span className="text-muted-foreground">{t.position}.</span> {t.title}</p>
              <p className="text-xs text-muted-foreground">
                {t.taughtClasses} of {t.plannedClasses} {t.plannedClasses === 1 ? "class" : "classes"} taught
                {t.scheduledStart ? ` · planned ${fmtDate(t.scheduledStart)}${t.scheduledEnd && t.scheduledEnd !== t.scheduledStart ? ` to ${fmtDate(t.scheduledEnd)}` : ""}` : " · no planned date"}
              </p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs ${STATUS_CLS[t.status]}`}>{STATUS_LABEL[t.status]}</span>
          </div>
          <ProgressBar pct={t.pct} label={`${t.title} progress`} />
          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <button className={btnCls} aria-label={`Move ${t.title} up`} disabled={i === 0} onClick={() => onMove(i, i - 1)}><ArrowUp className="h-4 w-4" /></button>
              <button className={btnCls} aria-label={`Move ${t.title} down`} disabled={i === total - 1} onClick={() => onMove(i, i + 1)}><ArrowDown className="h-4 w-4" /></button>
              <button className={btnCls} onClick={() => setEditing(true)}>Edit</button>
              <button className={btnCls} disabled={busy} onClick={() => update.mutate({ id: t.id, status: t.status === "done" ? "in_progress" : "done" })}>
                {t.status === "done" ? "Reopen" : "Mark done"}
              </button>
              <button className={btnCls} disabled={busy} onClick={() => { if (window.confirm(`Delete "${t.title}"?`)) del.mutate(t.id); }}>Delete</button>
            </div>
          )}
          <ErrorLine error={update.error ?? del.error} />
        </>
      )}
    </li>
  );
}

function AddTopics({ batchId, empty }: { batchId: number; empty: boolean }) {
  const [mode, setMode] = useState<"one" | "bulk">(empty ? "bulk" : "one");
  const [title, setTitle] = useState("");
  const [classes, setClasses] = useState("1");
  const [start, setStart] = useState("");
  const [text, setText] = useState("");
  const [defaultClasses, setDefaultClasses] = useState("1");
  const add = useAddTopic(batchId);
  const bulk = useBulkAddTopics(batchId);

  function submitOne(e: FormEvent) {
    e.preventDefault();
    add.mutate({ title, plannedClasses: classes, plannedStart: start || null }, { onSuccess: () => { setTitle(""); setStart(""); } });
  }
  function submitBulk(e: FormEvent) {
    e.preventDefault();
    bulk.mutate({ text, defaultClasses: Number(defaultClasses) || 1 }, { onSuccess: () => setText("") });
  }

  return (
    <section className="space-y-3 rounded-lg border p-4" aria-labelledby="add-h">
      <div className="flex items-center justify-between gap-2">
        <h2 id="add-h" className="font-semibold">Add topics</h2>
        <div role="tablist" className="inline-flex overflow-hidden rounded-md border text-sm">
          {([["one", "One topic"], ["bulk", "Paste list"]] as const).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={`px-3 py-1.5 ${mode === k ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{label}</button>
          ))}
        </div>
      </div>

      {mode === "one" ? (
        <form onSubmit={submitOne} className="space-y-2">
          <input className={inputCls} aria-label="Topic title" placeholder="e.g. Vector basics" value={title} maxLength={TOPIC_LIMITS.titleMax} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs text-muted-foreground">Planned classes
              <input className={inputCls} inputMode="numeric" value={classes} onChange={(e) => setClasses(e.target.value)} />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">Planned start (optional)
              <input className={inputCls} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
          </div>
          <button className={primaryBtn} disabled={add.isPending || !title.trim()}>Add topic</button>
          <ErrorLine error={add.error} />
        </form>
      ) : (
        <form onSubmit={submitBulk} className="space-y-2">
          <textarea className={`${inputCls} min-h-32 font-mono`} aria-label="Topics, one per line" value={text} onChange={(e) => setText(e.target.value)}
            placeholder={"One topic per line. Add the class count after | if it is not the default:\nVectors | 3\nNewton's laws | 4\nWork and energy"} />
          <label className="flex items-center gap-2 text-sm">
            Default classes per topic
            <input className="w-16 rounded-md border bg-background px-2 py-1 text-sm" inputMode="numeric" value={defaultClasses} onChange={(e) => setDefaultClasses(e.target.value)} />
          </label>
          <button className={primaryBtn} disabled={bulk.isPending || !text.trim()}>Add all</button>
          <p className="text-xs text-muted-foreground">Topics are added to the end, in the order you paste them. Up to {TOPIC_LIMITS.bulkLinesMax} at a time.</p>
          <ErrorLine error={bulk.error} />
        </form>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ history

function SessionList({ sessions, topics, today, batchId, canManage }: {
  sessions: SyllabusSession[]; topics: SyllabusTopic[]; today: string; batchId: number; canManage: boolean;
}) {
  const reopen = useReopenSession(batchId);
  const name = (id: number | null) => topics.find((t) => t.id === id)?.title;
  const shown = sessions.filter((s) => s.status !== "planned" || s.targetTopicId || s.date > today);
  if (shown.length === 0) return <p className="text-sm text-muted-foreground">No classes recorded yet.</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {shown.map((s) => {
        const what = s.status === "held" ? (name(s.taughtTopicId) ?? "No syllabus topic") : s.status === "cancelled" ? "Cancelled" : `Target: ${name(s.targetTopicId) ?? "none"}`;
        return (
          <li key={s.id} className="flex items-center justify-between gap-2 p-3 text-sm">
            <div className="min-w-0">
              <p>{fmtDate(s.date)} · <span className={s.status === "cancelled" ? "text-muted-foreground" : ""}>{what}</span>{s.topicCompleted && " · finished"}</p>
              {s.note && <p className="truncate text-xs text-muted-foreground">{s.note}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">{s.status === "held" ? "taught" : s.status}</span>
              {canManage && s.status !== "planned" && <button className={btnCls} disabled={reopen.isPending} onClick={() => reopen.mutate(s.date)}>Undo</button>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ------------------------------------------------------------------ page

export default function BatchSyllabus({ id }: { id: number }) {
  const me = useCoachingMe().data;
  const { data, isLoading, isError, error, refetch } = useSyllabus(id);
  const reorder = useReorderTopics(id);
  const archived = data?.batch.status === "archived";
  const canManage = !!me && "role" in me && can(me.role, "syllabus.manage") && !archived;

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading syllabus...</p>;
  if (isError || !data) {
    const notFound = (error as CoachingApiError | null)?.status === 404;
    return (
      <p className="text-sm text-red-500">
        {notFound ? "Batch not found." : <>Could not load the syllabus. <button className="underline" onClick={() => refetch()}>Retry</button></>}{" "}
        <Link href="/coaching/batches/progress" className="underline">Back to progress</Link>
      </p>
    );
  }

  const { batch, topics, progress } = data;
  function move(from: number, to: number) {
    const ids = topics.map((t) => t.id);
    const [x] = ids.splice(from, 1);
    ids.splice(to, 0, x);
    reorder.mutate(ids);
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-lg border p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-semibold">{batch.name}</h2>
            <p className="text-sm text-muted-foreground">{batch.subject} · {batch.classLevel}</p>
          </div>
          <PaceBadge progress={progress} />
        </div>
        {progress.topicsTotal > 0 && (
          <>
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium">{progress.pct}% taught</span>
              <span className="text-xs text-muted-foreground">{progress.topicsDone} of {progress.topicsTotal} topics done · {progress.remainingClasses} classes left</span>
            </div>
            <ProgressBar pct={progress.pct} expectedPct={progress.expectedPct} label="Syllabus progress" />
            {progress.expectedPct != null && <p className="text-xs text-muted-foreground">Thin line: plan says {progress.expectedPct}% by today.</p>}
          </>
        )}
        {archived && <p className="text-xs text-muted-foreground">This batch is archived. Unarchive it to change the syllabus.</p>}
      </div>

      <TodayCard key={`${data.today.date}-${data.today.session?.status ?? "none"}-${data.today.session?.targetTopicId ?? ""}`} data={data} canManage={canManage} />

      <section className="space-y-3" aria-labelledby="topics-h">
        <h2 id="topics-h" className="font-semibold">Topics</h2>
        {topics.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            {canManage ? "No topics yet. Paste your syllabus below, one topic per line." : "No topics yet."}
          </div>
        ) : (
          <ul className="space-y-2">
            {topics.map((t, i) => <TopicRow key={t.id} t={t} i={i} total={topics.length} batchId={id} canManage={canManage && !reorder.isPending} onMove={move} />)}
          </ul>
        )}
        <ErrorLine error={reorder.error} />
      </section>

      {canManage && <AddTopics batchId={id} empty={topics.length === 0} />}

      <section className="space-y-3" aria-labelledby="hist-h">
        <h2 id="hist-h" className="font-semibold">Recent and upcoming classes</h2>
        <SessionList sessions={data.sessions} topics={topics} today={data.today.date} batchId={id} canManage={canManage} />
      </section>
    </div>
  );
}
