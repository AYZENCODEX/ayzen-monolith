import { useState } from "react";
import { CoachingApiError } from "@/lib/coaching-api";
import {
  useChangePlan, useGenerateBill, usePayBill, useSubscription, type Bill,
} from "@/lib/coaching-console-api";
import { Card, Empty, ErrorNote, Loading, PageHead, Pill, Stat, StatRow } from "@/components/coaching/okas/ui";
import { Area } from "@/components/coaching/okas/form";

const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;
const day = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—";

const PLAN_LABEL: Record<string, string> = {
  starter: "Starter", standard: "Standard", growth: "Growth", pro: "Pro",
};

const BILL_TONE: Record<Bill["status"], "good" | "warn" | "muted"> = {
  paid: "good", due: "warn", void: "muted",
};

export default function Subscription() {
  const sub = useSubscription();
  const change = useChangePlan();
  const generate = useGenerateBill();
  const pay = usePayBill();
  const [confirmPlan, setConfirmPlan] = useState<string | null>(null);
  const [payNote, setPayNote] = useState("");
  const [paying, setPaying] = useState<number | null>(null);

  if (sub.isLoading) return <Loading rows={4} />;
  if (sub.isError || !sub.data) return <ErrorNote error={sub.error} />;

  const d = sub.data;
  const err = change.error ?? generate.error ?? pay.error ?? null;

  return (
    <>
      {d.lapsed && (
        <Card tone="warn">
          <strong>Subscription lapsed.</strong> The paid period ended {day(d.periodEnd)}. New enrollments and outgoing
          guardian alerts are paused until a bill is marked paid. Nothing has been deleted.
        </Card>
      )}

      <PageHead
        eyebrow="Billing"
        title="Progress subscription"
        sub=<>
          What you pay AYZEN each month, based on how many students you actually teach.{" "}
          <a href="/coaching/plans" className="okas-link">Okas plan rates and caps</a>
        </>
        actions={
          <button className="okas-btn" data-variant="primary" onClick={() => void generate.mutateAsync()}
            disabled={generate.isPending}>
            {generate.isPending ? "Generating..." : "Generate this month's bill"}
          </button>
        }
      />

      <StatRow>
        <Stat label="Plan" value={PLAN_LABEL[d.planKey] ?? d.planKey} hint={`up to ${d.plans.find((p) => p.key === d.planKey)?.studentLimit ?? "—"} students`} tone="accent" />
        <Stat label="Students" value={String(d.studentCount)} hint={d.nearLimit ? "close to the plan limit" : "active enrollments"} tone={d.nearLimit ? "warn" : undefined} />
        <Stat label="This month" value={taka(d.quote.totalBdt)} hint={d.quote.extraStudents ? `${d.quote.extraStudents} extra at ${taka(20)} each` : "on plan price"} />
        <Stat label="Alerts" value={`${d.messages.used}/${d.messages.cap}`} hint="guardian messages this month" tone={d.messages.used >= d.messages.cap ? "warn" : undefined} />
        <Stat label="Bills paid" value={String(d.bills.filter((b) => b.status === "paid").length)} hint={`${d.bills.filter((b) => b.status === "due").length} still due`} />
      </StatRow>

      {d.nearLimit && (
        <p className="okas-note" data-tone="warn">
          You are using {d.studentCount} of your plan's students. A higher plan costs less than the extra-student charge once you pass the limit.
        </p>
      )}

      <Card title="Plans" sub="Switch whenever you like. A cheaper plan that no longer fits your student count will not accept new enrollments.">
        <div className="okas-plangrid">
          {d.plans.map((p) => {
            const active = p.key === d.planKey;
            return (
              <div key={p.key} className="okas-plan" data-active={active ? "true" : undefined}>
                <div className="okas-plan-top">
                  <strong>{PLAN_LABEL[p.key] ?? p.key}</strong>
                  {active && <Pill tone="good">Current</Pill>}
                </div>
                <p className="okas-plan-price">{taka(p.priceBdt)}<span>/month</span></p>
                <p className="okas-hint">up to {p.studentLimit} students</p>
                {!active && (
                  <button className="okas-btn" data-size="sm" disabled={change.isPending}
                    onClick={() => setConfirmPlan(p.key)}>
                    {change.isPending && confirmPlan === p.key ? "Switching..." : `Switch to ${PLAN_LABEL[p.key] ?? p.key}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {d.quote.extraStudents > 0 && (
          <p className="okas-hint">
            {d.quote.extraStudents} students above {PLAN_LABEL.pro} are billed at {taka(d.extraStudentPriceBdt)} each: {taka(d.quote.extraBdt)} on top of {taka(d.quote.baseBdt)}.
          </p>
        )}
      </Card>

      {confirmPlan && (
        <Card title="Confirm plan change"
          sub={`You are switching to ${PLAN_LABEL[confirmPlan] ?? confirmPlan}. Your next bill uses the new price.`}>
          <div className="okas-row" style={{ gap: 8 }}>
            <button className="okas-btn" data-variant="primary" disabled={change.isPending}
              onClick={async () => {
                try {
                  await change.mutateAsync(confirmPlan);
                  setConfirmPlan(null);
                } catch { /* shown below */ }
              }}>
              Yes, switch
            </button>
            <button className="okas-btn" onClick={() => setConfirmPlan(null)}>Cancel</button>
          </div>
        </Card>
      )}

      {err && <ErrorNote error={err} />}

      <Card title="Bills" sub="Generate a bill any time in the month; pay by bKash or bank and mark it paid here." flush>
        {d.bills.length === 0 ? (
          <Empty title="No bills yet">Generate this month's bill to see the amount AYZEN charges you.</Empty>
        ) : (
          <div>
            {d.bills.map((b) => (
              <div key={b.id} className="okas-row" style={{ alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontWeight: 550 }}>
                    {day(b.periodStart)} to {day(b.periodEnd)}
                  </p>
                  <p className="okas-hint" style={{ margin: "2px 0 0" }}>
                    {b.studentCount} students · base {taka(b.baseBdt)}
                    {b.extraBdt ? ` + ${taka(b.extraBdt)} extra` : ""}
                    {b.paidAt ? ` · paid ${new Date(b.paidAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" })}` : b.dueOn ? ` · due ${day(b.dueOn)}` : ""}
                  </p>
                  {b.note && <p className="okas-hint" style={{ margin: "2px 0 0" }}>{b.note}</p>}
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                  <strong>{taka(b.totalBdt)}</strong>
                  <Pill tone={BILL_TONE[b.status]}>{b.status === "due" ? "Due" : b.status === "paid" ? "Paid" : "Void"}</Pill>
                  {b.status === "due" && (
                    paying === b.id ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: 6, width: 220 }}>
                        <Area id={`pay-note-${b.id}`} label="Payment note" rows={2} value={payNote}
                          onChange={setPayNote} placeholder="bKash TrxID, bank ref..." maxLength={200} />
                        <div className="okas-row" style={{ gap: 6 }}>
                          <button className="okas-btn" data-size="sm" data-variant="primary" disabled={pay.isPending}
                            onClick={async () => {
                              try {
                                await pay.mutateAsync({ id: b.id, note: payNote });
                                setPaying(null);
                                setPayNote("");
                              } catch { /* shown above */ }
                            }}>
                            {pay.isPending ? "Saving..." : "Mark paid"}
                          </button>
                          <button className="okas-btn" data-size="sm" onClick={() => setPaying(null)}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <button className="okas-btn" data-size="sm" onClick={() => { setPaying(b.id); setPayNote(""); }}>
                        Mark paid
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <p className="okas-hint">
        Payments are recorded by you after bKash or bank transfer. AYZEN does not charge a card automatically, so nothing leaves your account from this page.
      </p>
    </>
  );
}
