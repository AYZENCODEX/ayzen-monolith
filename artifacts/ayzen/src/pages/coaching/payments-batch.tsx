import { useState } from "react";
import { Link } from "wouter";
import { PAYMENT_LIMITS } from "@ayzen/coaching-core";
import { ProgressBar } from "@/components/coaching/syllabus-parts";
import { SummaryStrip, monthLabel, taka } from "@/components/coaching/payment-parts";
import { CoachingApiError } from "@/lib/coaching-api";
import {
  useGenerateInvoices, usePaymentsOverview, useSaveDueDay, type BatchCollection, type PaymentsOverview,
} from "@/lib/coaching-payments-api";

function BatchRow({ b }: { b: BatchCollection }) {
  return (
    <li className="space-y-2 rounded-lg border p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{b.name}{b.status === "archived" && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-normal">Archived</span>}</h2>
          <p className="text-sm text-muted-foreground">{b.enrolled} students · {b.monthlyFee > 0 ? `${taka(b.monthlyFee)}/mo` : "No monthly fee"}</p>
        </div>
        {b.count > 0 && <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs">{b.collectionPct}% collected</span>}
      </div>
      {b.count === 0 ? (
        <p className="text-sm text-muted-foreground">{b.monthlyFee === 0 ? "Set a monthly fee on the batch to bill its students." : "No invoices for this month yet."}</p>
      ) : (
        <>
          <ProgressBar pct={b.collectionPct} label={`${b.name} collection`} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <dt>Billed</dt><dd>{taka(b.billed)} ({b.count} invoices)</dd>
            <dt>Collected</dt><dd>{taka(b.paid)} ({b.paidCount})</dd>
            <dt>Still to collect</dt><dd>{taka(b.outstanding)} ({b.outstandingCount})</dd>
            {b.claimedCount > 0 && (<><dt>Awaiting verify</dt><dd>{taka(b.claimed)} ({b.claimedCount})</dd></>)}
            {b.overdueCount > 0 && (<><dt className="text-red-600 dark:text-red-400">Overdue</dt><dd className="text-red-600 dark:text-red-400">{taka(b.overdue)} ({b.overdueCount})</dd></>)}
          </dl>
        </>
      )}
      <Link href={`/coaching/payments/invoices?batchId=${b.id}`} className="inline-block rounded-md border px-3 py-1.5 text-sm hover:bg-muted">Invoices</Link>
    </li>
  );
}

function DueDayForm({ current }: { current: number }) {
  const [value, setValue] = useState(String(current));
  const save = useSaveDueDay();
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= PAYMENT_LIMITS.dueDayMin && n <= PAYMENT_LIMITS.dueDayMax;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="due-day">Invoices are due on day</label>
        <input id="due-day" inputMode="numeric" className="w-14 rounded-md border bg-background px-2 py-1" value={value}
          onChange={(e) => { save.reset(); setValue(e.target.value.replace(/\D/g, "").slice(0, 2)); }} />
        <span>of the month.</span>
        <button className="rounded-md border px-3 py-1 hover:bg-muted disabled:opacity-50" disabled={!valid || n === current || save.isPending} onClick={() => save.mutate(n)}>
          {save.isPending ? "Saving..." : "Save"}
        </button>
        {save.isSuccess && <span role="status" className="text-emerald-600">Saved</span>}
      </div>
      <p className="text-xs text-muted-foreground">Applies to invoices created from now on. A student who joins after the 1st gets at least {PAYMENT_LIMITS.newJoinGraceDays} days to pay their first invoice.</p>
      {!valid && value !== "" && <p role="alert" className="text-xs text-red-500">Pick a day from {PAYMENT_LIMITS.dueDayMin} to {PAYMENT_LIMITS.dueDayMax}.</p>}
      {save.isError && <p role="alert" className="text-xs text-red-500">{(save.error as CoachingApiError).message}</p>}
    </div>
  );
}

function Body({ d }: { d: PaymentsOverview }) {
  const generate = useGenerateInvoices();
  return (
    <div className="space-y-4">
      {d.pendingClaims > 0 && (
        <p role="status" className="rounded-md bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {d.pendingClaims} payment {d.pendingClaims === 1 ? "claim is" : "claims are"} waiting. <Link href="/coaching/payments/verify" className="font-medium underline">Review now</Link>
        </p>
      )}
      <SummaryStrip s={d.totals} />

      {d.canGenerate && (
        <div className="flex flex-wrap items-center gap-3">
          <button className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50" disabled={generate.isPending} onClick={() => generate.mutate()}>
            {generate.isPending ? "Creating..." : "Create this month's invoices now"}
          </button>
          <p className="text-xs text-muted-foreground">Invoices are also created automatically every night, so this is only for a student you just enrolled.</p>
        </div>
      )}
      {generate.isSuccess && (
        <p role="status" className="text-sm text-emerald-600">{generate.data.created > 0 ? `Created ${generate.data.created} new ${generate.data.created === 1 ? "invoice" : "invoices"}.` : "Everything is already up to date."}</p>
      )}
      {generate.isError && <p role="alert" className="text-sm text-red-500">{(generate.error as CoachingApiError).message}</p>}

      {d.batches.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No batches yet. <Link href="/coaching/batches/new" className="underline">Create a batch</Link> to start billing.
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">{d.batches.map((b) => <BatchRow key={b.id} b={b} />)}</ul>
      )}

      <div className="border-t pt-4"><DueDayForm key={d.dueDay} current={d.dueDay} /></div>
    </div>
  );
}

export default function PaymentsBatch() {
  const [period, setPeriod] = useState<string | null>(null);
  const { data, isLoading, isError, refetch, isPlaceholderData } = usePaymentsOverview(period);
  return (
    <div className="space-y-4">
      {isLoading && <p className="text-sm text-muted-foreground">Loading payments...</p>}
      {isError && <p className="text-sm text-red-500">Could not load payments. <button className="underline" onClick={() => refetch()}>Retry</button></p>}
      {data && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="space-y-1 text-xs text-muted-foreground">Month
              <select className="block rounded-md border bg-background px-3 py-1.5 text-sm text-foreground" value={data.period} onChange={(e) => setPeriod(e.target.value)}>
                {data.periods.map((p) => <option key={p} value={p}>{monthLabel(p)}</option>)}
              </select>
            </label>
            <div className="flex gap-2 text-sm">
              <Link href="/coaching/payments/due" className="rounded-md border px-3 py-1.5 hover:bg-muted">Due list</Link>
              <Link href="/coaching/payments/invoices" className="rounded-md border px-3 py-1.5 hover:bg-muted">All invoices</Link>
            </div>
          </div>
          <div className={isPlaceholderData ? "opacity-60" : ""}><Body d={data} /></div>
        </>
      )}
    </div>
  );
}
