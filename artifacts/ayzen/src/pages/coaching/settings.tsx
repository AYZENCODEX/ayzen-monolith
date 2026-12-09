import { useEffect, useState } from "react";
import { okasPlan } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { Card, ErrorNote, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Lines } from "@/components/coaching/okas/skeleton";
import { Field, Text } from "@/components/coaching/okas/form";
import { usePaymentsOverview, useSaveDueDay } from "@/lib/coaching-payments-api";

/** Settings — workspace details and the monthly invoice due day. */
export default function CoachingSettings() {
  const meQuery = useCoachingMe();
  const me = meQuery.data;
  const overview = usePaymentsOverview(null);
  const save = useSaveDueDay();
  const [day, setDay] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (overview.data && day === "") setDay(String(overview.data.dueDay)); }, [overview.data, day]);
  const ws = me && "workspace" in me ? me.workspace : null;
  const n = Number(day);
  const valid = Number.isInteger(n) && n >= 1 && n <= 28;

  const row = (label: string, value: React.ReactNode) => (
    <div className="okas-rowline" key={label}>
      <span className="okas-rowline-k">{label}</span>
      <span className="okas-rowline-v">{value}</span>
    </div>
  );

  return (
    <>
      <PageHead eyebrow="Settings" title="Coaching settings" sub="Workspace plan and the monthly invoice cycle." />
      <div className="okas-grid" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}>
        <Card title="Workspace" sub="Read-only, managed by your plan">
          {ws ? (
            <div style={{ marginTop: 6 }}>
              {row("Name", ws.name)}
              {row("Plan", <span>{okasPlan(ws.planKey)?.name ?? ws.planKey}</span>)}
              {row("Status", <Pill tone={ws.status === "active" ? "good" : "warn"} dot>{ws.status}</Pill>)}
              {row("Your role", <span style={{ textTransform: "capitalize" }}>{me && "role" in me ? me.role : "-"}</span>)}
            </div>
          ) : meQuery.isError ? (
            <ErrorNote onRetry={() => void meQuery.refetch()}>Could not load the workspace.</ErrorNote>
          ) : (
            <Lines rows={4} />
          )}
        </Card>

        <Card title="Fees" sub="Invoices are generated monthly and fall due on this day">
          <form
            onSubmit={(e) => { e.preventDefault(); if (!valid) return; setSaved(false); save.mutate(n, { onSuccess: () => setSaved(true) }); }}
            style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 6 }}
          >
            <Field
              id="due-day"
              label="Invoice due day"
              hint="1 to 28, so every month has the day"
              error={!valid && day !== "" ? "Enter a day from 1 to 28" : undefined}
            >
              <Text id="due-day" inputMode="numeric" value={day} onChange={(v) => { setDay(v); setSaved(false); }} />
            </Field>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button type="submit" className="okas-btn" data-variant="primary" disabled={!valid || save.isPending}>
                {save.isPending ? "Saving..." : "Save"}
              </button>
              {saved && <span className="okas-hint" role="status" style={{ color: "var(--ok-accent)" }}>Saved</span>}
              {save.isError && <span className="okas-err" role="alert">Could not save</span>}
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
