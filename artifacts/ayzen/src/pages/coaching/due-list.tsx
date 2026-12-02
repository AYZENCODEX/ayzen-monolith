import { useEffect, useState } from "react";
import { Link } from "wouter";
import { StatusBadge, InvoiceActions, PhoneLink, SummaryStrip, dueText, lateText, monthLabel, taka } from "@/components/coaching/payment-parts";
import { useBatches } from "@/lib/coaching-api";
import { useDueList, type InvoiceItem } from "@/lib/coaching-payments-api";

function Row({ inv }: { inv: InvoiceItem }) {
  const late = lateText(inv);
  return (
    <li className="space-y-2 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            <Link href={`/coaching/students/view/${inv.studentId}`} className="underline-offset-2 hover:underline">{inv.fullName}</Link>
            {inv.nickname && <span className="ml-1 text-sm font-normal text-muted-foreground">({inv.nickname})</span>}
          </p>
          <p className="text-sm text-muted-foreground">{inv.batchName} · {monthLabel(inv.period)}</p>
        </div>
        <div className="text-right">
          <p className="font-semibold">{taka(inv.amount)}</p>
          <p className="text-xs text-muted-foreground">Due {dueText(inv.dueAt)}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge display={inv.display} />
        {late && <span className="font-medium text-red-600 dark:text-red-400">{late}</span>}
        <PhoneLink phone={inv.phone} />
      </div>
      <InvoiceActions inv={inv} />
    </li>
  );
}

export default function DueList() {
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [batchId, setBatchId] = useState<number | null>(null);
  const [scope, setScope] = useState<"overdue" | "all">("overdue");
  const batches = useBatches("all");
  const { data, isLoading, isError, refetch, isPlaceholderData } = useDueList({ batchId, q, scope });

  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 300);
    return () => clearTimeout(t);
  }, [input]);

  const inputCls = "rounded-md border bg-background px-3 py-2 text-sm";
  const chip = (on: boolean) => `rounded-full border px-3 py-1 text-sm ${on ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search students" className={`${inputCls} min-w-0 flex-1`} placeholder="Search name, nickname or phone" value={input} onChange={(e) => setInput(e.target.value)} />
        <select aria-label="Filter by batch" className={inputCls} value={batchId ?? ""} onChange={(e) => setBatchId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">All batches</option>
          {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}{b.status === "archived" ? " (archived)" : ""}</option>)}
        </select>
      </div>
      <div role="group" aria-label="Which invoices" className="flex gap-2">
        <button type="button" aria-pressed={scope === "overdue"} className={chip(scope === "overdue")} onClick={() => setScope("overdue")}>Overdue</button>
        <button type="button" aria-pressed={scope === "all"} className={chip(scope === "all")} onClick={() => setScope("all")}>All unpaid</button>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading due list...</p>}
      {isError && <p className="text-sm text-red-500">Could not load the due list. <button className="underline" onClick={() => refetch()}>Retry</button></p>}

      {data && (
        <div className={`space-y-4 ${isPlaceholderData ? "opacity-60" : ""}`}>
          <SummaryStrip s={data.summary} />
          {data.invoices.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              {q || batchId ? "No unpaid invoices match these filters." : scope === "overdue" ? "Nobody is overdue. " : "Nothing is unpaid. "}
              {!q && !batchId && scope === "overdue" && <button className="underline" onClick={() => setScope("all")}>Show all unpaid</button>}
            </div>
          ) : (
            <ul className="divide-y rounded-lg border">{data.invoices.map((inv) => <Row key={inv.id} inv={inv} />)}</ul>
          )}
          {data.truncated && <p className="text-xs text-muted-foreground">Showing the oldest 2,000 invoices. Filter by batch to see the rest.</p>}
        </div>
      )}
    </div>
  );
}
