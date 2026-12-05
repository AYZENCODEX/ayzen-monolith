import { useEffect, useMemo, useState } from "react";
import { firstStepWithError, TEST_STEPS } from "@ayzen/coaching-core";
import { useBatches } from "@/lib/coaching-api";
import { useCreateTest, useDeleteTest, useSaveMarks, useTest, useTests } from "@/lib/coaching-extras-api";
import { Field, FormNote, Segmented, Select, StepNav, Steps, Text } from "@/components/coaching/okas/form";
import { Card, Empty, Loading, PageHead, StatRow, Stat, Ring } from "@/components/coaching/okas/ui";

/** Marks entry: create a test in two short steps, then mark the whole batch on one sheet. */

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
const prettyDate = (iso: string) =>
  new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function gradeFor(pct: number | null) {
  if (pct == null) return null;
  if (pct >= 80) return "A+";
  if (pct >= 70) return "A";
  if (pct >= 60) return "B";
  if (pct >= 50) return "C";
  if (pct >= 40) return "D";
  return "F";
}

function NewTest({ onCreated }: { onCreated: (id: number) => void }) {
  const batches = useBatches("active");
  const create = useCreateTest();
  const [step, setStep] = useState(0);
  const [batchId, setBatchId] = useState<number | "">("");
  const [title, setTitle] = useState("");
  const [topicTitle, setTopicTitle] = useState("");
  const [date, setDate] = useState(today());
  const [maxMarks, setMaxMarks] = useState("100");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const chosen = (batches.data ?? []).find((b) => b.id === batchId);

  function validate() {
    const e: Record<string, string> = {};
    if (!batchId) e.batchId = "Choose a batch";
    if (!title.trim()) e.title = "Give the test a name";
    if (!date) e.testDate = "Pick the date it was held";
    const max = Number(maxMarks);
    if (!maxMarks.trim() || Number.isNaN(max) || max <= 0) e.maxMarks = "Total marks must be more than 0";
    else if (max > 1000) e.maxMarks = "That looks too high";
    return e;
  }

  async function submit() {
    const e = validate();
    if (Object.keys(e).length) {
      setErrors(e);
      setStep(firstStepWithError(TEST_STEPS, e));
      return;
    }
    setErrors({});
    const t = await create.mutateAsync({
      batchId: Number(batchId),
      title: title.trim(),
      testDate: date,
      maxMarks: Number(maxMarks),
    });
    setTitle(""); setTopicTitle(""); setMaxMarks("100"); setStep(0);
    onCreated(t.id);
  }

  return (
    <Card title="New test" sub="Two steps: what it is, then how it is scored.">
      <Steps steps={TEST_STEPS} current={step} onGo={setStep} errors={errors} />

      {create.isError && <FormNote tone="danger">{(create.error as Error).message}</FormNote>}

      {step === 0 && (
        <div className="okas-step-pane okas-form-grid">
          <Field id="t-batch" label="Batch" error={errors.batchId} hint={chosen ? `${chosen.enrolled}/${chosen.capacity} enrolled` : undefined}>
            <Select id="t-batch" value={String(batchId)} onChange={(v) => setBatchId(v ? Number(v) : "")}>
              <option value="">{batches.isLoading ? "Loading batches..." : "Choose a batch"}</option>
              {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field id="t-title" label="Test name" error={errors.title}>
            <Text id="t-title" value={title} onChange={setTitle} placeholder="e.g. Chapter 4 quiz" />
          </Field>
        </div>
      )}

      {step === 1 && (
        <div className="okas-step-pane">
          <div className="okas-form-grid">
            <Field id="t-date" label="Date held" error={errors.testDate}>
              <Text id="t-date" type="date" value={date} onChange={setDate} />
            </Field>
            <Field id="t-max" label="Total marks" error={errors.maxMarks} hint="Everyone is graded against this.">
              <Text id="t-max" inputMode="numeric" value={maxMarks} onChange={(v) => setMaxMarks(v.replace(/[^0-9]/g, ""))} />
            </Field>
            <Field id="t-topic" label="Topic" hint="Optional. Links the test to a syllabus topic.">
              <Text id="t-topic" value={topicTitle} onChange={setTopicTitle} placeholder="e.g. Newton's laws" />
            </Field>
          </div>
          <div className="okas-note" data-tone="info" style={{ marginTop: 12 }}>
            {title.trim() || "Untitled test"} · {chosen?.name ?? "no batch"} · {prettyDate(date)} · out of {maxMarks || "0"}
          </div>
        </div>
      )}

      <StepNav
        current={step}
        total={TEST_STEPS.length}
        busy={create.isPending}
        onBack={() => setStep(Math.max(0, step - 1))}
        onNext={() => { const e = validate(); if (step === 0 && Object.keys(e).length) { setErrors(e); return; } setErrors({}); setStep(1); }}
        submitLabel="Create test"
        onFinish={submit}
      />
    </Card>
  );
}

function Sheet({ testId }: { testId: number }) {
  const { data, isLoading, isError, error, refetch } = useTest(testId);
  const save = useSaveMarks(testId);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [saved, setSaved] = useState(false);
  const [filter, setFilter] = useState<"all" | "missing">("all");

  useEffect(() => {
    if (!data) return;
    const d: Record<number, string> = {};
    const n: Record<number, string> = {};
    for (const s of data.students) {
      d[s.id] = s.marks == null ? "" : String(s.marks);
      n[s.id] = s.note ?? "";
    }
    setDraft(d);
    setNotes(n);
    setSaved(false);
  }, [data]);

  const max = data?.test.maxMarks ?? 100;

  async function submit() {
    if (!data) return;
    const marks = data.students.map((s) => {
      const raw = draft[s.id] ?? "";
      const value = raw.trim() === "" ? null : Number(raw);
      return { studentId: s.id, marks: value, note: (notes[s.id] ?? "").trim() || undefined };
    });
    await save.mutateAsync(marks);
    setSaved(true);
    await refetch();
  }

  if (isLoading) return <Loading rows={4} />;
  if (isError || !data) return <FormNote tone="danger">{(error as Error)?.message ?? "Could not load this test."}</FormNote>;

  const entered = data.students.filter((s) => (draft[s.id] ?? "").trim() !== "").length;
  const pct = data.students.length ? Math.round((entered / data.students.length) * 100) : 0;
  const rows = filter === "missing" ? data.students.filter((s) => (draft[s.id] ?? "").trim() === "") : data.students;

  return (
    <div className="okas-sheet">
      <div className="okas-sheet-head">
        <div>
          <div className="okas-card-title">{data.test.title}</div>
          <div className="okas-hint">
            {data.test.batchTitle} · {prettyDate(data.test.testDate)} · out of {max}
            {data.test.topicTitle ? ` · ${data.test.topicTitle}` : ""}
          </div>
        </div>
        <div className="okas-sheet-meter">
          <Ring pct={pct} size="sm" tone={pct < 100 ? "warn" : undefined} label={`${entered}/${data.students.length}`} />
          <Segmented
            name="Show"
            value={filter}
            onChange={(v) => setFilter(v as "all" | "missing")}
            options={[{ key: "all", label: "All" }, { key: "missing", label: `Blank (${data.students.length - entered})` }]}
          />
        </div>
      </div>

      <div className="okas-tablewrap">
        <table className="okas-table">
          <thead>
            <tr>
              <th>Student</th>
              <th style={{ width: 96 }}>Marks</th>
              <th style={{ width: 74 }}>Grade</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const raw = draft[s.id] ?? "";
              const num = raw.trim() === "" ? null : Number(raw);
              const p = num == null || max <= 0 ? null : Math.round((num / max) * 100);
              const invalid = num != null && (Number.isNaN(num) || num < 0 || num > max);
              return (
                <tr key={s.id} data-tone={invalid ? "danger" : undefined}>
                  <td>
                    <span className="okas-strong">{s.name}</span>
                    {s.nickname && <span className="okas-hint"> ({s.nickname})</span>}
                  </td>
                  <td>
                    <input
                      value={raw}
                      onChange={(e) => setDraft((d) => ({ ...d, [s.id]: e.target.value.replace(/[^0-9.]/g, "") }))}
                      inputMode="decimal"
                      placeholder="-"
                      aria-label={`Marks for ${s.name}`}
                      aria-invalid={invalid || undefined}
                      className="okas-input okas-input-num"
                    />
                  </td>
                  <td className="okas-num">{gradeFor(p) ?? "-"}</td>
                  <td>
                    <input
                      value={notes[s.id] ?? ""}
                      onChange={(e) => setNotes((n) => ({ ...n, [s.id]: e.target.value }))}
                      placeholder="optional"
                      aria-label={`Note for ${s.name}`}
                      className="okas-input okas-input-plain"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="okas-sheet-foot">
        <button onClick={submit} disabled={save.isPending} className="okas-btn" data-variant="primary">
          {save.isPending ? "Saving..." : "Save marks"}
        </button>
        {saved && <span className="okas-pill" data-tone="good">Marks saved</span>}
        {save.isError && <span className="okas-err">{(save.error as Error).message}</span>}
        <span className="okas-hint">Blank means the student did not sit the test.</span>
      </div>
    </div>
  );
}

export default function TestEntry() {
  const [batchId, setBatchId] = useState<number | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const batches = useBatches("active");
  const tests = useTests(batchId);
  const del = useDeleteTest();

  const rows = useMemo(() => tests.data ?? [], [tests.data]);
  const enteredTotal = rows.reduce((a, t) => a + t.entered, 0);
  const rosterTotal = rows.reduce((a, t) => a + t.roster, 0);

  return (
    <div className="okas-stack">
      <PageHead
        eyebrow="Academics"
        title="Tests & marks"
        sub="One sheet per test. Grades are worked out from the total marks, nothing is typed by hand."
        actions={
          <button className="okas-btn" data-variant="primary" onClick={() => setCreating((v) => !v)}>
            {creating ? "Close" : "New test"}
          </button>
        }
      />

      <StatRow cols={3}>
        <Stat label="Tests" value={rows.length} hint={batchId ? "In this batch" : "All batches"} />
        <Stat label="Marks entered" value={enteredTotal} hint={rosterTotal ? `of ${rosterTotal} possible` : "No roster yet"} />
        <Stat
          label="Coverage"
          value={rosterTotal ? `${Math.round((enteredTotal / rosterTotal) * 100)}%` : "-"}
          tone={rosterTotal && enteredTotal < rosterTotal ? "warn" : "accent"}
          hint="Blank sheets hide weak students"
        />
      </StatRow>

      {creating && <NewTest onCreated={(id) => { setOpenId(id); setCreating(false); void tests.refetch(); }} />}

      <Card
        title="Test log"
        sub={rows.length ? `${rows.length} test${rows.length === 1 ? "" : "s"}` : undefined}
        right={
          <Select id="t-filter" ariaLabel="Filter by batch" value={String(batchId ?? "")} onChange={(v) => { setBatchId(v ? Number(v) : null); setOpenId(null); }}>
            <option value="">All batches</option>
            {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        }
        flush
      >
        {tests.isLoading ? (
          <Loading rows={3} />
        ) : rows.length === 0 ? (
          <Empty title="No tests yet" action={<button className="okas-btn" onClick={() => setCreating(true)}>Create a test</button>}>
            Create a test, then mark the whole batch on one sheet.
          </Empty>
        ) : (
          <ul className="okas-list">
            {rows.map((t) => (
              <li key={t.id} className="okas-list-row" data-open={openId === t.id ? "true" : undefined}>
                <button className="okas-list-main" onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                  <span className="okas-strong">{t.title}</span>
                  <span className="okas-hint">
                    {t.batchTitle} · {prettyDate(t.testDate)} · {t.entered}/{t.roster} entered
                    {t.averagePct != null ? ` · avg ${t.averagePct}%` : ""}
                  </span>
                </button>
                <div className="okas-list-actions">
                  {t.entered === 0 && (
                    <button
                      className="okas-btn" data-size="sm" data-variant="ghost"
                      onClick={() => { if (confirm("Delete this test? It has no marks yet.")) void del.mutateAsync(t.id); }}
                    >
                      Delete
                    </button>
                  )}
                  <button className="okas-btn" data-size="sm" onClick={() => setOpenId(t.id)}>Enter marks</button>
                </div>
                {openId === t.id && <div className="okas-list-sheet"><Sheet testId={t.id} /></div>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
