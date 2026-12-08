import { useState } from "react";
import { Plus } from "lucide-react";
import { useAddExpense, useDeleteExpense, useExpenses } from "@/lib/coaching-phase3-api";
import { Empty, ErrorNote, Loading, PageHead, Stat, StatRow } from "@/components/coaching/okas/ui";
import { Field, Text } from "@/components/coaching/okas/form";

const bdt = (n: number) => `৳${n.toLocaleString("en-US")}`;
const thisMonth = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 7);
const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

export default function Expenses() {
  const [month, setMonth] = useState(thisMonth());
  const { data, isLoading, isError, refetch } = useExpenses(month);
  const add = useAddExpense();
  const del = useDeleteExpense();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [spentOn, setSpentOn] = useState(today());
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");

  async function save() {
    setErr("");
    try {
      await add.mutateAsync({ category, amount: Number(amount), spentOn, note });
      setCategory(""); setAmount(""); setNote(""); setOpen(false);
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <>
      <PageHead eyebrow="Finance" title="Expenses & cost" sub="Rent, utilities, supplies and teacher pay for the month."
        actions={<button type="button" className="okas-btn" data-variant="primary" onClick={() => setOpen((v) => !v)}><Plus size={14} /> Add expense</button>} />
      <div style={{ marginBottom: 12, maxWidth: 200 }}>
        <Field id="e-month" label="Month"><Text id="e-month" type="month" value={month} onChange={(v) => v && setMonth(v)} /></Field>
      </div>
      {open && (
        <div className="okas-card" style={{ padding: 16, display: "grid", gap: 12, marginBottom: 16 }}>
          <Field id="e-cat" label="Category"><Text id="e-cat" value={category} onChange={setCategory} placeholder="Rent, utilities, supplies…" /></Field>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Field id="e-amt" label="Amount (৳)"><Text id="e-amt" value={amount} onChange={setAmount} inputMode="numeric" /></Field>
            <Field id="e-date" label="Date"><Text id="e-date" type="date" value={spentOn} onChange={setSpentOn} /></Field>
          </div>
          <Field id="e-note" label="Note"><Text id="e-note" value={note} onChange={setNote} /></Field>
          {err && <p role="alert" className="okas-err">{err}</p>}
          <div className="okas-row" style={{ gap: 8 }}>
            <button type="button" className="okas-btn" data-variant="primary" disabled={add.isPending} onClick={save}>{add.isPending ? "Saving…" : "Save"}</button>
            <button type="button" className="okas-btn" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>
      )}
      {isLoading ? <Loading rows={4} /> : isError || !data ? <ErrorNote onRetry={() => refetch()}>Could not load expenses.</ErrorNote> : (
        <>
          <StatRow cols={3}>
            <Stat label="Expenses" value={bdt(data.total)} />
            <Stat label="Teacher pay (monthly)" value={bdt(data.payroll)} />
            <Stat label="Total cost" value={bdt(data.total + data.payroll)} />
          </StatRow>
          {data.byCategory.length > 0 && (
            <div className="okas-row" style={{ gap: 6, flexWrap: "wrap", margin: "14px 0" }}>
              {data.byCategory.map((c) => <span key={c.category} className="okas-pill">{c.category} · {bdt(c.amount)}</span>)}
            </div>
          )}
          {data.expenses.length === 0 ? <Empty title="No expenses this month">Add rent, utilities or supplies to see your real cost.</Empty> : (
            <div className="okas-card" style={{ padding: 0, marginTop: 12 }}>
              {data.expenses.map((x) => (
                <div key={x.id} className="okas-row" style={{ padding: "12px 16px", gap: 12, justifyContent: "space-between", borderBottom: "1px solid var(--ok-line, rgba(255,255,255,.06))" }}>
                  <div><b>{x.category}</b><div className="okas-hint">{x.spentOn}{x.note ? ` · ${x.note}` : ""}</div></div>
                  <div className="okas-row" style={{ gap: 8 }}>
                    <b>{bdt(x.amount)}</b>
                    <button type="button" className="okas-btn" data-size="sm" onClick={() => { if (window.confirm("Delete this expense?")) del.mutate(x.id); }}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
