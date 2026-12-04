import { useEffect, useMemo, useState } from "react";
import { useBatches } from "@/lib/coaching-api";
import { useCreateTest, useDeleteTest, useSaveMarks, useTest, useTests } from "@/lib/coaching-extras-api";

/** Phase 6 — enter a test, then mark the whole batch on one screen. */

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
const prettyDate = (iso: string) =>
  new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function NewTest({ onCreated }: { onCreated: (id: number) => void }) {
  const batches = useBatches("active");
  const create = useCreateTest();
  const [batchId, setBatchId] = useState<number | "">("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today());
  const [maxMarks, setMaxMarks] = useState("100");

  const submit = async () => {
    if (!batchId) return;
    const t = await create.mutateAsync({ batchId: Number(batchId), title: title.trim(), testDate: date, maxMarks: Number(maxMarks) });
    setTitle("");
    onCreated(t.id);
  };

  return (
    <div className="space-y-2 rounded-lg border p-4">
      <h2 className="font-semibold">New test</h2>
      <div className="grid gap-2 sm:grid-cols-4">
        <select value={batchId} onChange={(e) => setBatchId(e.target.value ? Number(e.target.value) : "")} className="rounded-md border bg-background px-2 py-1.5 text-sm">
          <option value="">Batch…</option>
          {(batches.data ?? []).map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Test name (e.g. Chapter 4 quiz)" className="rounded-md border bg-background px-2 py-1.5 text-sm sm:col-span-2" />
        <div className="flex gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" />
          <input value={maxMarks} onChange={(e) => setMaxMarks(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" className="w-16 rounded-md border bg-background px-2 py-1.5 text-sm" aria-label="Total marks" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={submit}
          disabled={!batchId || !title.trim() || create.isPending}
          className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {create.isPending ? "Saving…" : "Create test"}
        </button>
        {create.isError && <span className="text-sm text-red-600">{(create.error as Error).message}</span>}
      </div>
    </div>
  );
}

function Sheet({ testId }: { testId: number }) {
  const { data, isLoading, isError, error, refetch } = useTest(testId);
  const save = useSaveMarks(testId);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [saved, setSaved] = useState(false);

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

  const submit = async () => {
    if (!data) return;
    const marks = data.students.map((s) => {
      const raw = draft[s.id] ?? "";
      const value = raw.trim() === "" ? null : Number(raw);
      return { studentId: s.id, marks: value, note: (notes[s.id] ?? "").trim() || undefined };
    });
    await save.mutateAsync(marks);
    setSaved(true);
    await refetch();
  };

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading sheet…</p>;
  if (isError || !data) return <p className="text-sm text-red-600">{(error as Error)?.message ?? "Could not load this test."}</p>;

  const entered = data.students.filter((s) => (draft[s.id] ?? "").trim() !== "").length;

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{data.test.title}</h2>
          <p className="text-sm text-muted-foreground">
            {data.test.batchTitle} · {prettyDate(data.test.testDate)} · out of {max}
            {data.test.topicTitle ? ` · ${data.test.topicTitle}` : ""}
          </p>
        </div>
        <span className="text-sm text-muted-foreground">{entered}/{data.students.length} entered</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="py-1.5 pr-2">Student</th>
              <th className="w-24 py-1.5 pr-2">Marks</th>
              <th className="w-20 py-1.5 pr-2">Grade</th>
              <th className="py-1.5">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.students.map((s) => {
              const raw = draft[s.id] ?? "";
              const num = raw.trim() === "" ? null : Number(raw);
              const pct = num == null || max <= 0 ? null : Math.round((num / max) * 100);
              const grade = pct == null ? null : pct >= 80 ? "A+" : pct >= 70 ? "A" : pct >= 60 ? "B" : pct >= 50 ? "C" : pct >= 40 ? "D" : "F";
              const invalid = num != null && (Number.isNaN(num) || num < 0 || num > max);
              return (
                <tr key={s.id}>
                  <td className="py-1.5 pr-2">
                    {s.name}
                    {s.nickname && <span className="ml-1 text-muted-foreground">({s.nickname})</span>}
                  </td>
                  <td className="py-1.5 pr-2">
                    <input
                      value={raw}
                      onChange={(e) => setDraft((d) => ({ ...d, [s.id]: e.target.value.replace(/[^0-9.]/g, "") }))}
                      inputMode="decimal"
                      placeholder="—"
                      aria-label={`Marks for ${s.name}`}
                      className={`w-16 rounded-md border bg-background px-2 py-1 tabular-nums ${invalid ? "border-red-500" : ""}`}
                    />
                  </td>
                  <td className="py-1.5 pr-2 tabular-nums text-muted-foreground">{grade ?? "—"}</td>
                  <td className="py-1.5">
                    <input
                      value={notes[s.id] ?? ""}
                      onChange={(e) => setNotes((n) => ({ ...n, [s.id]: e.target.value }))}
                      placeholder="optional"
                      className="w-full rounded-md border bg-background px-2 py-1"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={submit} disabled={save.isPending} className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50">
          {save.isPending ? "Saving…" : "Save marks"}
        </button>
        {saved && <span className="text-sm text-emerald-600 dark:text-emerald-400">Marks saved</span>}
        {save.isError && <span className="text-sm text-red-600">{(save.error as Error).message}</span>}
        <span className="text-xs text-muted-foreground">Blank means did not sit the test.</span>
      </div>
    </div>
  );
}

export default function TestEntry() {
  const [batchId, setBatchId] = useState<number | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const batches = useBatches("active");
  const tests = useTests(batchId);
  const del = useDeleteTest();

  const rows = useMemo(() => tests.data ?? [], [tests.data]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={batchId ?? ""}
          onChange={(e) => { setBatchId(e.target.value ? Number(e.target.value) : null); setOpenId(null); }}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
        >
          <option value="">All batches</option>
          {(batches.data ?? []).map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <span className="text-sm text-muted-foreground">{rows.length} test{rows.length === 1 ? "" : "s"}</span>
      </div>

      <NewTest onCreated={(id) => { setOpenId(id); void tests.refetch(); }} />

      {tests.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading tests…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No tests yet. Create one above to start entering marks.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map((t) => (
            <li key={t.id} className="p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button onClick={() => setOpenId(openId === t.id ? null : t.id)} className="text-left">
                  <p className="font-medium">{t.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {t.batchTitle} · {prettyDate(t.testDate)} · {t.entered}/{t.roster} entered
                    {t.averagePct != null && ` · avg ${t.averagePct}%`}
                  </p>
                </button>
                <div className="flex items-center gap-2">
                  <button onClick={() => setOpenId(t.id)} className="rounded-md border px-2 py-1 text-sm hover:bg-muted">
                    {openId === t.id ? "Close" : "Enter marks"}
                  </button>
                  {t.entered === 0 && (
                    <button
                      onClick={() => { if (confirm("Delete this test?")) void del.mutateAsync(t.id); }}
                      className="rounded-md border px-2 py-1 text-sm text-red-600 hover:bg-muted"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
              {openId === t.id && <div className="mt-3"><Sheet testId={t.id} /></div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
