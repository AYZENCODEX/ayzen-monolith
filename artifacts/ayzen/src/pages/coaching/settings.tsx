import { useEffect, useState } from "react";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { usePaymentsOverview, useSaveDueDay } from "@/lib/coaching-payments-api";

/** Settings — workspace details and the monthly invoice due day. */
export default function CoachingSettings() {
  const me = useCoachingMe().data;
  const overview = usePaymentsOverview(null);
  const save = useSaveDueDay();
  const [day, setDay] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (overview.data && day === "") setDay(String(overview.data.dueDay)); }, [overview.data, day]);
  const ws = me && "workspace" in me ? me.workspace : null;
  const n = Number(day);
  const valid = Number.isInteger(n) && n >= 1 && n <= 28;
  const row = "flex items-center justify-between gap-3 border-b py-2.5 text-sm last:border-0";

  return (
    <div className="grid max-w-3xl gap-4">
      <section className="rounded-lg border p-4">
        <h2 className="mb-1 text-sm font-semibold">Workspace</h2>
        {ws ? (
          <dl>
            <div className={row}><dt className="text-muted-foreground">Name</dt><dd className="font-medium">{ws.name}</dd></div>
            <div className={row}><dt className="text-muted-foreground">Plan</dt><dd className="font-medium capitalize">{ws.planKey}</dd></div>
            <div className={row}><dt className="text-muted-foreground">Status</dt><dd className="font-medium capitalize">{ws.status}</dd></div>
            <div className={row}><dt className="text-muted-foreground">Your role</dt><dd className="font-medium capitalize">{me && "role" in me ? me.role : "—"}</dd></div>
          </dl>
        ) : <p className="text-sm text-muted-foreground" role="status">Loading…</p>}
      </section>

      <form className="rounded-lg border p-4" onSubmit={(e) => { e.preventDefault(); if (!valid) return; setSaved(false); save.mutate(n, { onSuccess: () => setSaved(true) }); }}>
        <h2 className="mb-1 text-sm font-semibold">Fees</h2>
        <p className="mb-3 text-xs text-muted-foreground">Invoices are generated monthly and fall due on this day (1–28).</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm" htmlFor="due-day">Invoice due day</label>
          <input id="due-day" type="number" min={1} max={28} className="w-24 rounded-md border bg-background px-3 py-2 text-sm" value={day} onChange={(e) => { setDay(e.target.value); setSaved(false); }} />
          <button type="submit" className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50" disabled={!valid || save.isPending}>{save.isPending ? "Saving…" : "Save"}</button>
          {saved && <span className="text-xs text-emerald-600" role="status">Saved</span>}
          {save.isError && <span className="text-xs text-destructive" role="alert">Could not save</span>}
          {!valid && day !== "" && <span className="text-xs text-destructive">Enter a day from 1 to 28</span>}
        </div>
      </form>
    </div>
  );
}
