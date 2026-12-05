import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowUp, Check, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { can, formatTime12, TOPIC_LIMITS, type TopicStatus } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { PaceBadge, ProgressBar, fmtDate } from "@/components/coaching/syllabus-parts";
import { Area, Field, Select, Text } from "@/components/coaching/okas/form";
import { Bar, Card, Empty, ErrorNote, Loading, PageHead, Pill, Ring, Seg } from "@/components/coaching/okas/ui";
import { CoachingApiError } from "@/lib/coaching-api";
import {
  useAddTopic, useBulkAddTopics, useCancelSession, useDeleteTopic, useMarkHeld, useReopenSession, useReorderTopics,
  useSetTarget, useSyllabus, useUpdateTopic, type Syllabus, type SyllabusSession, type SyllabusTopic,
} from "@/lib/coaching-syllabus-api";

const STATUS_LABEL: Record<TopicStatus, string> = { pending: "Not started", in_progress: "In progress", done: "Done" };
const STATUS_TONE: Record<TopicStatus, "muted" | "info" | "good"> = { pending: "muted", in_progress: "info", done: "good" };

function ErrorLine({ error }: { error: unknown }) {
  if (!error) return null;
  const e = error as CoachingApiError;
  const lines = (e.data?.lineErrors as { line: number; message: string }[] | undefined) ?? [];
  return (
    <div role="alert" className="okas-err">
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

  const statusPill =
    session?.status === "held" ? <Pill tone="good" dot>Class taught</Pill>
      : session?.status === "cancelled" ? <Pill tone="danger" dot>Cancelled</Pill>
        : isClassDay ? <Pill tone="warn" dot>Not marked yet</Pill> : <Pill tone="muted">No class today</Pill>;

  return (
    <Card
      title={`Today · ${fmtDate(date)}`}
      sub={isClassDay ? `${formatTime12(data.batch.startTime)} to ${formatTime12(data.batch.endTime)}` : "Not a scheduled class day"}
      right={statusPill}
    >
      <div className="okas-card-body" style={{ paddingTop: 0 }}>
        {session?.status === "held" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <p className="okas-hint" style={{ fontSize: 13 }}>
              Class taught{session.taughtTopicId ? <>: <b style={{ color: "var(--ok-fg)" }}>{title(session.taughtTopicId)}</b>{session.topicCompleted ? " (topic finished)" : ""}</> : " (no syllabus topic)"}.
            </p>
            {session.note && <p className="okas-hint">{session.note}</p>}
            {canManage && <button className="okas-btn" data-size="sm" disabled={busy} onClick={() => reopen.mutate(date)}><RotateCcw size={13} /> Undo</button>}
          </div>
        )}

        {session?.status === "cancelled" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <p className="okas-hint" style={{ fontSize: 13 }}>Today&apos;s class is cancelled.</p>
            {canManage && <button className="okas-btn" data-size="sm" disabled={busy} onClick={() => reopen.mutate(date)}><RotateCcw size={13} /> Undo</button>}
          </div>
        )}

        {(!session || session.status === "planned") && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {session?.targetTopicId && (
              <div className="okas-rowline"><span className="okas-rowline-k">Target</span><span className="okas-rowline-v">{title(session.targetTopicId)}</span></div>
            )}
            {!canManage && !session?.targetTopicId && <p className="okas-hint">No target set for today.</p>}
            {canManage && (
              data.topics.length === 0 ? (
                <p className="okas-hint">Add topics below first, then set today&apos;s target.</p>
              ) : (
                <>
                  <Field id="today-topic" label="Topic">
                    <Select id="today-topic" value={topicId} onChange={setTopicId}>
                      <option value="">No syllabus topic (test, doubt class, revision)</option>
                      {open.map((t) => <option key={t.id} value={t.id}>{t.position}. {t.title}</option>)}
                    </Select>
                  </Field>
                  <label className="okas-check">
                    <input type="checkbox" checked={topicDone} disabled={!chosen} onChange={(e) => setTopicDone(e.target.checked)} />
                    This topic is finished after today&apos;s class
                  </label>
                  <Field id="today-note" label="Note (optional)">
                    <Text id="today-note" value={note} onChange={setNote} placeholder="What happened in class" />
                  </Field>
                  <div className="okas-actions" style={{ justifyContent: "flex-start" }}>
                    <button className="okas-btn" data-variant="primary" disabled={busy} onClick={() => markHeld.mutate({ date, topicId: chosen, topicDone: topicDone && !!chosen, note })}>
                      <Check size={14} /> Class taught
                    </button>
                    <button className="okas-btn" disabled={busy} onClick={() => setTarget.mutate({ date, topicId: chosen, note })}>Save as target</button>
                    <button className="okas-btn" data-variant="ghost" disabled={busy} onClick={() => { if (window.confirm("Mark today's class as cancelled?")) cancel.mutate({ date, note }); }}>Cancel class</button>
                  </div>
                </>
              )
            )}
          </div>
        )}
        <ErrorLine error={err} />
      </div>
    </Card>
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
    <form onSubmit={submit} className="okas-form-grid">
      <label className="okas-span"><span>Topic title</span><input className="okas-input" value={title} maxLength={TOPIC_LIMITS.titleMax} onChange={(e) => setTitle(e.target.value)} /></label>
      <label><span>Planned classes</span><input className="okas-input" inputMode="numeric" value={classes} onChange={(e) => setClasses(e.target.value)} /></label>
      <label><span>Planned start (optional)</span><input className="okas-input" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
      <div className="okas-span okas-actions" style={{ justifyContent: "flex-start" }}>
        <button className="okas-btn" data-variant="primary" data-size="sm" disabled={update.isPending}><Check size={13} /> Save</button>
        <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" onClick={onDone}>Cancel</button>
      </div>
      {update.isError && <ErrorLine error={update.error} />}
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
    <li className="okas-topic">
      {editing ? <TopicEditor t={t} batchId={batchId} onDone={() => setEditing(false)} /> : (
        <>
          <div className="okas-topic-main">
            <Ring pct={t.pct} size="sm" label={`${t.title} progress`} />
            <div className="okas-topic-body">
              <div className="okas-topic-title"><span className="okas-topic-pos">{t.position}.</span> {t.title}</div>
              <div className="okas-hint">
                {t.taughtClasses} of {t.plannedClasses} {t.plannedClasses === 1 ? "class" : "classes"} taught
                {t.scheduledStart ? ` · planned ${fmtDate(t.scheduledStart)}${t.scheduledEnd && t.scheduledEnd !== t.scheduledStart ? ` to ${fmtDate(t.scheduledEnd)}` : ""}` : " · no planned date"}
              </div>
              <Bar pct={t.pct} tone={t.pct >= 100 ? undefined : t.pct < 35 ? "warn" : undefined} />
            </div>
            <Pill tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Pill>
          </div>
          {canManage && (
            <div className="okas-topic-acts">
              <button className="okas-btn" data-size="sm" aria-label={`Move ${t.title} up`} disabled={i === 0} onClick={() => onMove(i, i - 1)}><ArrowUp size={13} /></button>
              <button className="okas-btn" data-size="sm" aria-label={`Move ${t.title} down`} disabled={i === total - 1} onClick={() => onMove(i, i + 1)}><ArrowDown size={13} /></button>
              <button className="okas-btn" data-size="sm" onClick={() => setEditing(true)}><Pencil size={13} /> Edit</button>
              <button className="okas-btn" data-size="sm" disabled={busy} onClick={() => update.mutate({ id: t.id, status: t.status === "done" ? "in_progress" : "done" })}>
                {t.status === "done" ? "Reopen" : "Mark done"}
              </button>
              <button className="okas-btn" data-size="sm" data-variant="ghost" disabled={busy} onClick={() => { if (window.confirm(`Delete "${t.title}"?`)) del.mutate(t.id); }}><Trash2 size={13} /></button>
            </div>
          )}
          <ErrorLine error={update.error ?? del.error} />
        </>
      )}
    </li>
  );
}

function AddTopics({ batchId, empty }: { batchId: number; empty: boolean }) {
  const [mode, setMode] = useState<string>(empty ? "bulk" : "one");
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
    <Card
      title="Add topics"
      sub="One at a time, or paste the whole syllabus."
      right={<Seg options={[{ key: "one", label: "One topic" }, { key: "bulk", label: "Paste list" }]} value={mode} onChange={setMode} />}
    >
      <div className="okas-card-body" style={{ paddingTop: 0 }}>
        {mode === "one" ? (
          <form onSubmit={submitOne} className="okas-form-grid">
            <label className="okas-span"><span>Topic title</span><input className="okas-input" placeholder="e.g. Vector basics" value={title} maxLength={TOPIC_LIMITS.titleMax} onChange={(e) => setTitle(e.target.value)} /></label>
            <label><span>Planned classes</span><input className="okas-input" inputMode="numeric" value={classes} onChange={(e) => setClasses(e.target.value)} /></label>
            <label><span>Planned start (optional)</span><input className="okas-input" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <div className="okas-span">
              <button className="okas-btn" data-variant="primary" disabled={add.isPending || !title.trim()}><Plus size={14} /> Add topic</button>
            </div>
            {add.isError && <ErrorLine error={add.error} />}
          </form>
        ) : (
          <form onSubmit={submitBulk} className="okas-form-grid">
            <div className="okas-span">
              <Area id="bulk-topics" rows={6} label="Topics, one per line" value={text} onChange={setText}
                placeholder={"One topic per line. Add the class count after | if it is not the default:\nVectors | 3\nNewton's laws | 4\nWork and energy"} />
            </div>
            <label><span>Default classes per topic</span><input className="okas-input" inputMode="numeric" value={defaultClasses} onChange={(e) => setDefaultClasses(e.target.value)} /></label>
            <div className="okas-span" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button className="okas-btn" data-variant="primary" disabled={bulk.isPending || !text.trim()}><Plus size={14} /> Add all</button>
              <p className="okas-hint">Topics go to the end in the order you paste them. Up to {TOPIC_LIMITS.bulkLinesMax} at a time.</p>
            </div>
            {bulk.isError && <ErrorLine error={bulk.error} />}
          </form>
        )}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ history

function SessionList({ sessions, topics, today, batchId, canManage }: {
  sessions: SyllabusSession[]; topics: SyllabusTopic[]; today: string; batchId: number; canManage: boolean;
}) {
  const reopen = useReopenSession(batchId);
  const name = (id: number | null) => topics.find((t) => t.id === id)?.title;
  const shown = sessions.filter((s) => s.status !== "planned" || s.targetTopicId || s.date > today);
  if (shown.length === 0) return <Empty title="No classes recorded yet">Mark today&apos;s class to start the log.</Empty>;
  return (
    <ul className="okas-sessionlist">
      {shown.map((s) => {
        const what = s.status === "held" ? (name(s.taughtTopicId) ?? "No syllabus topic") : s.status === "cancelled" ? "Cancelled" : `Target: ${name(s.targetTopicId) ?? "none"}`;
        return (
          <li key={s.id}>
            <div style={{ minWidth: 0 }}>
              <div className="okas-session-what">{fmtDate(s.date)} · {what}{s.topicCompleted ? " · finished" : ""}</div>
              {s.note && <div className="okas-hint">{s.note}</div>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <Pill tone={s.status === "held" ? "good" : s.status === "cancelled" ? "danger" : "muted"}>{s.status === "held" ? "taught" : s.status}</Pill>
              {canManage && s.status !== "planned" && <button className="okas-btn" data-size="sm" data-variant="ghost" disabled={reopen.isPending} onClick={() => reopen.mutate(s.date)}>Undo</button>}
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

  if (isLoading) return <Loading rows={4} />;
  if (isError || !data) {
    const notFound = (error as CoachingApiError | null)?.status === 404;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <ErrorNote onRetry={() => refetch()}>
          {notFound ? "Batch not found." : "Could not load the syllabus."}
        </ErrorNote>
        <Link href="/coaching/batches/progress" className="okas-btn" data-size="sm" style={{ alignSelf: "flex-start" }}>Back to progress</Link>
      </div>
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
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <PageHead
        eyebrow={<><Link href="/coaching/batches" className="okas-link">Batches</Link> · <Link href={`/coaching/batches/${batch.id}`} className="okas-link">{batch.name}</Link></>}
        title="Syllabus"
        sub={`${batch.subject} · ${batch.classLevel}${archived ? " · archived" : ""}`}
        actions={<PaceBadge progress={progress} />}
      />

      <Card title="Progress" sub={progress.topicsTotal > 0 ? `${progress.topicsDone} of ${progress.topicsTotal} topics done · ${progress.remainingClasses} classes left` : "No topics yet"}>
        <div className="okas-card-body" style={{ paddingTop: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          {progress.topicsTotal > 0 ? (
            <>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontWeight: 650, fontSize: 18 }}>{progress.pct}% taught</span>
                {progress.expectedPct != null && <span className="okas-hint">Plan says {progress.expectedPct}% by today</span>}
              </div>
              <ProgressBar pct={progress.pct} expectedPct={progress.expectedPct} label="Syllabus progress" />
            </>
          ) : (
            <p className="okas-hint">Paste your syllabus below, one topic per line, to start tracking pace.</p>
          )}
          {archived && <p className="okas-note" data-tone="warn">This batch is archived. Unarchive it to change the syllabus.</p>}
        </div>
      </Card>

      <TodayCard key={`${data.today.date}-${data.today.session?.status ?? "none"}-${data.today.session?.targetTopicId ?? ""}`} data={data} canManage={canManage} />

      <Card title="Topics" sub={`${topics.length} ${topics.length === 1 ? "topic" : "topics"}`} flush>
        {topics.length === 0 ? (
          <div className="okas-card-body">
            <Empty title="No topics yet">{canManage ? "Add them below, one at a time or as a pasted list." : "The teacher has not added a syllabus yet."}</Empty>
          </div>
        ) : (
          <ul className="okas-topics">
            {topics.map((t, i) => <TopicRow key={t.id} t={t} i={i} total={topics.length} batchId={id} canManage={canManage && !reorder.isPending} onMove={move} />)}
          </ul>
        )}
        {reorder.isError && <div className="okas-card-body"><ErrorLine error={reorder.error} /></div>}
      </Card>

      {canManage && <AddTopics batchId={id} empty={topics.length === 0} />}

      <Card title="Recent and upcoming classes" flush>
        <SessionList sessions={data.sessions} topics={topics} today={data.today.date} batchId={id} canManage={canManage} />
      </Card>
    </div>
  );
}
