import { useState } from "react";
import { Plus } from "lucide-react";
import { useBatches } from "@/lib/coaching-api";
import { useStudentSearch } from "@/lib/okas-api";
import { useAddDiscount, useDeleteDiscount, useDiscounts, useToggleDiscount } from "@/lib/coaching-phase3-api";
import { Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Field, Select, Text } from "@/components/coaching/okas/form";

/** Scholarships and sibling/merit discounts. Active ones are subtracted when monthly invoices are generated. */
export default function Discounts() {
  const list = useDiscounts();
  const batches = useBatches("active");
  const add = useAddDiscount();
  const toggle = useToggleDiscount();
  const del = useDeleteDiscount();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [studentId, setStudentId] = useState<number | null>(null);
  const [studentName, setStudentName] = useState("");
  const [batchId, setBatchId] = useState("");
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const search = useStudentSearch(q.trim(), q.trim().length >= 2 && !studentId);

  function reset() { setStudentId(null); setStudentName(""); setQ(""); setBatchId(""); setValue(""); setReason(""); setErr(""); }
  async function save() {
    setErr("");
    if (!studentId) return setErr("Pick a student");
    try {
      await add.mutateAsync({ studentId, batchId: batchId ? Number(batchId) : null, kind, value: Number(value), reason });
      reset(); setOpen(false);
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <>
      <PageHead eyebrow="Finance" title="Discounts & scholarships" sub="Applied automatically to new monthly invoices. Existing invoices are not changed."
        actions={<button type="button" className="okas-btn" data-variant="primary" onClick={() => setOpen((v) => !v)}><Plus size={14} /> New discount</button>} />
      {open && (
        <div className="okas-card" style={{ padding: 16, display: "grid", gap: 12, marginBottom: 16 }}>
          <Field id="d-student" label="Student">
            {studentId ? (
              <div className="okas-row" style={{ gap: 8 }}><b>{studentName}</b><button type="button" className="okas-btn" data-size="sm" onClick={() => { setStudentId(null); setStudentName(""); }}>Change</button></div>
            ) : (
              <>
                <Text id="d-student" value={q} onChange={setQ} placeholder="Search by name" />
                {(search.data?.students ?? []).slice(0, 6).map((s) => (
                  <button key={s.id} type="button" className="okas-btn" data-size="sm" style={{ justifyContent: "flex-start", marginTop: 4 }} onClick={() => { setStudentId(s.id); setStudentName(s.fullName); }}>{s.fullName}</button>
                ))}
              </>
            )}
          </Field>
          <Select id="d-batch" label="Applies to" value={batchId} onChange={setBatchId}>
            <option value="">All of this student's batches</option>
            {(batches.data ?? []).map((b: { id: number; name: string }) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Select id="d-kind" label="Type" value={kind} onChange={(v) => setKind(v as "percent" | "amount")}>
              <option value="percent">Percent off</option>
              <option value="amount">Fixed ৳ off</option>
            </Select>
            <Field id="d-value" label={kind === "percent" ? "Percent (1-100)" : "Amount (৳)"}><Text id="d-value" value={value} onChange={setValue} inputMode="numeric" /></Field>
          </div>
          <Field id="d-reason" label="Reason"><Text id="d-reason" value={reason} onChange={setReason} placeholder="Sibling, merit, hardship…" /></Field>
          {err && <p role="alert" className="okas-err">{err}</p>}
          <div className="okas-row" style={{ gap: 8 }}>
            <button type="button" className="okas-btn" data-variant="primary" disabled={add.isPending} onClick={save}>{add.isPending ? "Saving…" : "Save discount"}</button>
            <button type="button" className="okas-btn" onClick={() => { reset(); setOpen(false); }}>Cancel</button>
          </div>
        </div>
      )}
      {list.isLoading ? <Loading rows={4} /> : list.isError ? <ErrorNote onRetry={() => list.refetch()}>Could not load discounts.</ErrorNote> :
        (list.data ?? []).length === 0 ? <Empty title="No discounts yet">Add a scholarship or sibling discount and it applies to the next invoices.</Empty> : (
          <div className="okas-card" style={{ padding: 0 }}>
            {(list.data ?? []).map((d) => (
              <div key={d.id} className="okas-row" style={{ padding: "12px 16px", gap: 12, borderBottom: "1px solid var(--ok-line, rgba(255,255,255,.06))", justifyContent: "space-between" }}>
                <div style={{ minWidth: 0 }}>
                  <b>{d.studentName}</b>
                  <div className="okas-hint">{d.batchName ?? "All batches"}{d.reason ? ` · ${d.reason}` : ""}</div>
                </div>
                <div className="okas-row" style={{ gap: 8 }}>
                  <Pill tone={d.active ? "good" : "muted"}>{d.kind === "percent" ? `${d.value}% off` : `৳${d.value.toLocaleString("en-US")} off`}</Pill>
                  <button type="button" className="okas-btn" data-size="sm" onClick={() => toggle.mutate({ id: d.id, active: !d.active })}>{d.active ? "Pause" : "Resume"}</button>
                  <button type="button" className="okas-btn" data-size="sm" onClick={() => { if (window.confirm("Delete this discount?")) del.mutate(d.id); }}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
    </>
  );
}
