import { useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Bot, Check, ChevronDown, ChevronUp, Headphones, Minus, Pencil, PhoneCall, RotateCcw, ShieldCheck, Sparkles, TrendingDown } from "lucide-react";
import {
  useChangePlan, useGenerateBill, usePayBill, useSubscription,
  type AlertKind, type Bill, type Plan, type SubscriptionView,
} from "@/lib/coaching-console-api";
import { useUpdatePlanTier } from "@/lib/okas-api";
import { Card, Empty, ErrorNote, Loading, PageHead, Pill, Stat, StatRow } from "@/components/coaching/okas/ui";
import { Area } from "@/components/coaching/okas/form";

/* ---------------------------------------------------------------- formatting */

const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;
const day = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—";
/** Never print ৳0 for a price that is not set. */
const priceText = (p: Plan) => (p.priceBdt != null ? taka(p.priceBdt) : p.priceLabel ?? "Not set");

const FAMILIES: { key: Plan["family"]; label: string; blurb: string }[] = [
  { key: "lite", label: "Lite", blurb: "Up to 50 students" },
  { key: "go", label: "Go", blurb: "Up to 100 students" },
  { key: "xp", label: "XP", blurb: "Up to 200 students" },
  { key: "hexa", label: "Hexa", blurb: "Up to 300 students" },
  { key: "corpo", label: "Corpo", blurb: "Over 300 students" },
];

const ALERT_LABEL: Record<AlertKind, string> = {
  payment: "Payment alerts", schedule: "Schedule alerts", absence: "Absence alerts", test: "Test alerts",
};
const ALERT_ORDER: AlertKind[] = ["payment", "schedule", "absence", "test"];

const BILL_TONE: Record<Bill["status"], "good" | "warn" | "muted"> = { paid: "good", due: "warn", void: "muted" };
const BILL_LABEL: Record<Bill["status"], string> = { paid: "Paid", due: "Due", void: "Void" };

const capacityText = (p: Plan) =>
  p.contactOnly ? `Over ${p.minStudents - 1} students` : p.studentLimit != null ? `Up to ${p.studentLimit} students` : "Capacity not set";

const planByKey = (plans: Plan[], key: string) => plans.find((p) => p.key === key) ?? null;

/* ---------------------------------------------------------------- small parts */

function Meter({ label, value, max, tone, caption }: { label: string; value: number; max: number | null; tone?: "warn" | "danger"; caption: string }) {
  const pct = max && max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="okas-meter">
      <div className="okas-meter-top"><span>{label}</span><strong>{caption}</strong></div>
      <div className="okas-bar" data-tone={tone} role="progressbar" aria-label={label}
        aria-valuemin={0} aria-valuemax={max ?? undefined} aria-valuenow={value}>
        <i style={{ width: max ? `${pct}%` : "100%", opacity: max ? 1 : 0.28 }} />
      </div>
    </div>
  );
}

function Feature({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <li className="okas-feature" data-on={on ? "true" : "false"}>
      {on ? <Check size={14} aria-hidden /> : <Minus size={14} aria-hidden />}
      <span>{children}</span>
      <span className="okas-sr">{on ? "included" : "not included"}</span>
    </li>
  );
}

function Features({ p }: { p: Plan }) {
  return (
    <ul className="okas-features">
      {ALERT_ORDER.map((k) => <Feature key={k} on={p.alerts.includes(k)}>{ALERT_LABEL[k]}</Feature>)}
      <Feature on={p.unlimitedAlerts}>Unlimited alerts</Feature>
      <Feature on={p.personalAssistant}>Personal assistant (we do your data entry)</Feature>
      <Feature on={p.paymentCalls}>Payment follow-up calls</Feature>
    </ul>
  );
}

/** Owner-only: correct one plan's price or capacity for this workspace. Reversible with Reset. */
function AdjustPlan({ p, onSaved }: { p: Plan; onSaved: () => void }) {
  const update = useUpdatePlanTier();
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState(p.priceBdt != null ? String(p.priceBdt) : "");
  const [limit, setLimit] = useState(p.studentLimit != null ? String(p.studentLimit) : "");
  const overridden = p.priceSource === "override" || p.limitSource === "override";

  const save = () =>
    update.mutate(
      { key: p.key, priceBdt: price.trim() === "" ? null : Number(price), studentLimit: limit.trim() === "" ? null : Number(limit) },
      { onSuccess: () => { setOpen(false); onSaved(); } },
    );

  if (p.contactOnly) return null;
  return (
    <div className="okas-adjust">
      {!open ? (
        <div className="okas-row" style={{ gap: 6 }}>
          <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" onClick={() => setOpen(true)}>
            <Pencil size={12} /> Adjust
          </button>
          {overridden && (
            <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" disabled={update.isPending}
              onClick={() => update.mutate({ key: p.key, priceBdt: null, studentLimit: null }, { onSuccess: onSaved })}>
              <RotateCcw size={12} /> Reset
            </button>
          )}
          {overridden && <Pill tone="info">custom</Pill>}
        </div>
      ) : (
        <div className="okas-form-grid">
          <label><span>Price ৳</span>
            <input className="okas-input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <label><span>Student cap</span>
            <input className="okas-input" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} />
          </label>
          <div className="okas-span okas-row" style={{ gap: 6 }}>
            <button type="button" className="okas-btn" data-size="sm" data-variant="primary" disabled={update.isPending} onClick={save}>
              {update.isPending ? "Saving…" : "Save"}
            </button>
            <button type="button" className="okas-btn" data-size="sm" onClick={() => setOpen(false)}>Cancel</button>
          </div>
          {update.isError && <p role="alert" className="okas-err okas-span">{(update.error as Error).message}</p>}
        </div>
      )}
    </div>
  );
}

function PlanCard({ p, current, students, busy, onPick, onSaved }: {
  p: Plan; current: boolean; students: number; busy: boolean; onPick: (key: string) => void; onSaved: () => void;
}) {
  const quote = p.quote;
  const over = !!quote && quote.extraStudents > 0;
  return (
    <article className="okas-plancard" data-current={current ? "true" : undefined} data-variant={p.variant} aria-label={p.name}>
      <header className="okas-plancard-head">
        <div>
          <h3>{p.name}</h3>
          <p>{p.tagline}</p>
        </div>
        {current ? <Pill tone="good">Current</Pill> : p.variant === "plus" ? <Pill tone="info">Popular</Pill> : p.variant === "premium" ? <Pill tone="muted">Concierge</Pill> : null}
      </header>

      <p className="okas-plancard-price">
        {priceText(p)}{p.priceBdt != null && <span>/month</span>}
      </p>
      <p className="okas-hint" style={{ margin: 0 }}>
        {capacityText(p)}{p.contactOnly ? "" : ` · then ${taka(p.overagePerStudentBdt)} per extra student`}
      </p>

      <Features p={p} />

      {!p.contactOnly && students > 0 && quote && (
        <p className="okas-plancard-quote" data-over={over ? "true" : undefined}>
          At your {students} students: <strong>{taka(quote.totalBdt)}</strong>
          {over ? ` (${quote.extraStudents} extra × ${taka(p.overagePerStudentBdt)})` : ""}
        </p>
      )}

      <footer className="okas-plancard-foot">
        {p.contactOnly ? (
          <Link href="/coaching/admin" className="okas-btn" data-variant="primary" data-size="sm">
            <Headphones size={13} /> Talk to us
          </Link>
        ) : current ? (
          <button type="button" className="okas-btn" data-size="sm" disabled>Your plan</button>
        ) : (
          <button type="button" className="okas-btn" data-size="sm" data-variant={p.variant === "plus" ? "primary" : undefined}
            disabled={busy || p.priceBdt == null} onClick={() => onPick(p.key)}>
            Switch to {p.name.replace(/^Okas /, "")}
          </button>
        )}
        <AdjustPlan p={p} onSaved={onSaved} />
      </footer>
    </article>
  );
}

function CompareTable({ plans, currentKey }: { plans: Plan[]; currentKey: string }) {
  const yes = <Check size={14} aria-label="included" />;
  const no = <Minus size={14} aria-label="not included" style={{ opacity: 0.4 }} />;
  return (
    <div className="okas-tablewrap" tabIndex={0} role="region" aria-label="Compare all plans">
      <table className="okas-compare">
        <thead>
          <tr>
            <th scope="col">Plan</th><th scope="col">Price / month</th><th scope="col">Students</th>
            {ALERT_ORDER.map((k) => <th key={k} scope="col">{ALERT_LABEL[k].replace(" alerts", "")}</th>)}
            <th scope="col">Unlimited</th><th scope="col">Assistant</th><th scope="col">Calls</th>
          </tr>
        </thead>
        <tbody>
          {plans.map((p) => (
            <tr key={p.key} data-current={p.key === currentKey ? "true" : undefined}>
              <th scope="row">{p.name}{p.key === currentKey ? " (current)" : ""}</th>
              <td>{priceText(p)}</td>
              <td>{p.contactOnly ? `${p.minStudents}+` : p.studentLimit ?? "—"}</td>
              {ALERT_ORDER.map((k) => <td key={k}>{p.alerts.includes(k) ? yes : no}</td>)}
              <td>{p.unlimitedAlerts ? yes : no}</td>
              <td>{p.personalAssistant ? yes : no}</td>
              <td>{p.paymentCalls ? yes : no}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------------------------------------------------------- page */

export default function Subscription() {
  const sub = useSubscription();
  const change = useChangePlan();
  const generate = useGenerateBill();
  const pay = usePayBill();
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [family, setFamily] = useState<Plan["family"] | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [payNote, setPayNote] = useState("");
  const [paying, setPaying] = useState<number | null>(null);

  const d: SubscriptionView | undefined = sub.data;
  const activeFamily = family ?? d?.plan?.family ?? "go";
  const shown = useMemo(() => (d ? d.plans.filter((p) => p.family === activeFamily) : []), [d, activeFamily]);

  if (sub.isLoading) return <Loading rows={4} />;
  if (sub.isError || !d) return <ErrorNote error={sub.error} />;

  const plan = d.plan;
  const students = d.studentCount;
  const err = change.error ?? generate.error ?? pay.error ?? null;
  const target = confirmKey ? planByKey(d.plans, confirmKey) : null;
  const upgradeTarget = d.upgrade ? planByKey(d.plans, d.upgrade.planKey) : null;
  const dueBills = d.bills.filter((b) => b.status === "due");
  const outstanding = dueBills.reduce((n, b) => n + b.totalBdt, 0);
  const capacity = plan?.studentLimit ?? null;
  const studentTone = capacity != null && students > capacity ? "danger" : d.nearLimit ? "warn" : undefined;
  const alertTone = d.messages.cap != null && d.messages.used >= d.messages.cap ? "danger" : undefined;
  const lost = plan && target ? ALERT_ORDER.filter((k) => plan.alerts.includes(k) && !target.alerts.includes(k)) : [];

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
        title="Plans & subscription"
        sub="One plan, one bill. Pick the Okas plan that fits your students; going past its capacity is billed per extra student until you upgrade."
        actions={
          <button className="okas-btn" data-variant="primary" disabled={generate.isPending || !!plan?.contactOnly}
            onClick={() => void generate.mutateAsync().catch(() => undefined)}>
            {generate.isPending ? "Generating…" : "Generate this month's bill"}
          </button>
        }
      />

      <StatRow>
        <Stat label="Current plan" value={plan?.name ?? d.planKey} hint={plan ? capacityText(plan) : ""} tone="accent" />
        <Stat label="Students" value={String(students)} hint={capacity != null ? `of ${capacity} on this plan` : "active enrollments"} tone={studentTone ? "warn" : undefined} />
        <Stat label="This month" value={d.quote ? taka(d.quote.totalBdt) : "Custom"}
          hint={d.quote ? (d.quote.extraStudents ? `${d.quote.extraStudents} extra × ${taka(d.overagePerStudentBdt)}` : "on plan price") : "agreed with Okas"} />
        <Stat label="Alerts" value={d.messages.unlimited ? "Unlimited" : `${d.messages.used}/${d.messages.cap ?? "—"}`} hint="guardian messages this month" tone={alertTone ? "warn" : undefined} />
        <Stat label="Outstanding" value={taka(outstanding)} hint={dueBills.length ? `${dueBills.length} bill${dueBills.length > 1 ? "s" : ""} due` : "all paid up"} tone={dueBills.length ? "warn" : undefined} />
      </StatRow>

      {d.upgrade && (
        <Card tone="info">
          <div className="okas-row" style={{ gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <TrendingDown size={18} aria-hidden />
            <div style={{ flex: 1, minWidth: 220 }}>
              {d.upgrade.reason === "cheaper_than_overage" && upgradeTarget ? (
                <>
                  <strong>{upgradeTarget.name} would cost you {taka(d.upgrade.savesBdt ?? 0)} less this month.</strong>
                  <p className="okas-hint" style={{ margin: "2px 0 0" }}>
                    With {students} students the extra-student charge on {plan?.name} is now higher than the next plan up ({taka(d.upgrade.totalBdt ?? 0)} total).
                  </p>
                </>
              ) : (
                <>
                  <strong>You are above 300 students.</strong>
                  <p className="okas-hint" style={{ margin: "2px 0 0" }}>Okas Corpo is built for this size. Talk to us and we will set up a plan with you.</p>
                </>
              )}
            </div>
            {d.upgrade.reason === "cheaper_than_overage" && upgradeTarget ? (
              <button type="button" className="okas-btn" data-variant="primary" onClick={() => setConfirmKey(upgradeTarget.key)}>
                Switch to {upgradeTarget.name.replace(/^Okas /, "")}
              </button>
            ) : (
              <Link href="/coaching/admin" className="okas-btn" data-variant="primary"><Headphones size={14} /> Talk to us</Link>
            )}
          </div>
        </Card>
      )}

      <div className="okas-split">
        <Card title="Usage this month" sub="Measured live from your active enrollments and sent messages.">
          <Meter label="Students" value={students} max={capacity}
            tone={studentTone} caption={capacity != null ? `${students} / ${capacity}` : `${students}`} />
          <Meter label="Guardian alerts" value={d.messages.used} max={d.messages.cap}
            tone={alertTone} caption={d.messages.unlimited ? `${d.messages.used} sent · unlimited` : `${d.messages.used} / ${d.messages.cap ?? "—"}`} />
          {d.nearLimit && !d.upgrade && (
            <p className="okas-note" data-tone="warn">
              You are close to your plan's student capacity. Extra students are billed at {taka(d.overagePerStudentBdt)} each.
            </p>
          )}
        </Card>

        <Card title="What your plan includes" sub={plan?.tagline}>
          {plan ? <Features p={plan} /> : <Empty title="No plan">Choose a plan below.</Empty>}
          <div className="okas-row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            {plan?.personalAssistant && <Pill tone="info"><Bot size={11} /> Assistant active</Pill>}
            {plan?.paymentCalls && <Pill tone="info"><PhoneCall size={11} /> Calls active</Pill>}
            {plan?.unlimitedAlerts && <Pill tone="good"><Sparkles size={11} /> Unlimited alerts</Pill>}
          </div>
        </Card>
      </div>

      <Card title="Choose a plan" sub="Switch whenever you like. The change applies immediately and your next bill uses the new plan.">
        <div className="okas-tabs" role="tablist" aria-label="Plan families">
          {FAMILIES.map((f) => (
            <button key={f.key} type="button" role="tab" id={`tab-${f.key}`} aria-selected={activeFamily === f.key}
              aria-controls="plan-panel" className="okas-tab" data-active={activeFamily === f.key ? "true" : undefined}
              onClick={() => setFamily(f.key)}>
              <strong>{f.label}</strong><span>{f.blurb}</span>
              {d.plan?.family === f.key && <i className="okas-tab-dot" aria-label="your plan family" />}
            </button>
          ))}
        </div>

        <div id="plan-panel" role="tabpanel" aria-labelledby={`tab-${activeFamily}`} className="okas-plancards">
          {shown.length === 0 ? <Empty title="No plans here">This family is not available right now.</Empty> : shown.map((p) => (
            <PlanCard key={p.key} p={p} current={p.key === d.planKey} students={students}
              busy={change.isPending} onPick={setConfirmKey} onSaved={() => void sub.refetch()} />
          ))}
        </div>

        <button type="button" className="okas-btn" data-variant="ghost" data-size="sm" style={{ marginTop: 10 }}
          aria-expanded={showCompare} onClick={() => setShowCompare((v) => !v)}>
          {showCompare ? <ChevronUp size={14} /> : <ChevronDown size={14} />} Compare all plans
        </button>
        {showCompare && <CompareTable plans={d.plans} currentKey={d.planKey} />}
      </Card>

      {target && (
        <Card title={`Switch to ${target.name}?`} tone="info" sub="Review what changes before you confirm.">
          <dl className="okas-diff">
            <div><dt>Now</dt><dd>{plan?.name} · {d.quote ? taka(d.quote.totalBdt) : "custom"} for {students} students</dd></div>
            <div><dt>After</dt><dd>{target.name} · {target.quote ? taka(target.quote.totalBdt) : "custom"} for {students} students</dd></div>
            {target.quote && d.quote && (
              <div>
                <dt>Difference</dt>
                <dd>
                  {target.quote.totalBdt === d.quote.totalBdt
                    ? "No change"
                    : `${target.quote.totalBdt > d.quote.totalBdt ? "+" : "−"}${taka(Math.abs(target.quote.totalBdt - d.quote.totalBdt))} per month`}
                </dd>
              </div>
            )}
            {lost.length > 0 && <div><dt>You will lose</dt><dd>{lost.map((k) => ALERT_LABEL[k]).join(", ")}</dd></div>}
          </dl>
          <div className="okas-row" style={{ gap: 8 }}>
            <button className="okas-btn" data-variant="primary" disabled={change.isPending}
              onClick={async () => {
                try { await change.mutateAsync(target.key); setConfirmKey(null); } catch { /* shown below */ }
              }}>
              {change.isPending ? "Switching…" : "Confirm switch"}
            </button>
            <button className="okas-btn" onClick={() => setConfirmKey(null)}>Cancel</button>
          </div>
        </Card>
      )}

      {err && <ErrorNote error={err} />}

      <Card title="Billing history" sub="Generate a bill any time in the month; pay by bKash or bank and mark it paid here." flush>
        {d.bills.length === 0 ? (
          <Empty title="No bills yet">Generate this month's bill to see the amount Okas charges you.</Empty>
        ) : (
          <div>
            {d.bills.map((b) => (
              <div key={b.id} className="okas-row" style={{ alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontWeight: 550 }}>{day(b.periodStart)} to {day(b.periodEnd)}</p>
                  <p className="okas-hint" style={{ margin: "2px 0 0" }}>
                    {b.studentCount} students · base {taka(b.baseBdt)}
                    {b.extraBdt ? ` + ${taka(b.extraBdt)} extra` : ""}
                    {b.paidAt ? ` · paid ${new Date(b.paidAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" })}` : b.dueOn ? ` · due ${day(b.dueOn)}` : ""}
                  </p>
                  {b.note && <p className="okas-hint" style={{ margin: "2px 0 0" }}>{b.note}</p>}
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                  <strong>{taka(b.totalBdt)}</strong>
                  <Pill tone={BILL_TONE[b.status]}>{BILL_LABEL[b.status]}</Pill>
                  {b.status === "due" && (paying === b.id ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, width: 220 }}>
                      <Area id={`pay-note-${b.id}`} label="Payment note" rows={2} value={payNote}
                        onChange={setPayNote} placeholder="bKash TrxID, bank ref..." maxLength={200} />
                      <div className="okas-row" style={{ gap: 6 }}>
                        <button className="okas-btn" data-size="sm" data-variant="primary" disabled={pay.isPending}
                          onClick={async () => {
                            try { await pay.mutateAsync({ id: b.id, note: payNote }); setPaying(null); setPayNote(""); } catch { /* shown above */ }
                          }}>
                          {pay.isPending ? "Saving…" : "Mark paid"}
                        </button>
                        <button className="okas-btn" data-size="sm" onClick={() => setPaying(null)}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <button className="okas-btn" data-size="sm" onClick={() => { setPaying(b.id); setPayNote(""); }}>Mark paid</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <p className="okas-hint" style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
        <ShieldCheck size={14} aria-hidden style={{ flex: "none", marginTop: 2 }} />
        <span>
          Only the workspace owner can view or change the subscription; teachers and assistants cannot. Every plan change and payment is
          written to the audit log. Payments are recorded by you after bKash or bank transfer; Okas never charges a card automatically.
        </span>
      </p>
    </>
  );
}
