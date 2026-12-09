import { useState } from "react";
import { Plus, Trash2, UserRound, ReceiptText } from "lucide-react";
import { OKAS_PLAN_CATALOG, TEACHER_STEPS } from "@ayzen/coaching-core";
import { Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Field, Select, StepNav, Steps, Text } from "@/components/coaching/okas/form";
import {
  useAddOrder, useAssignTeacherBatches, useDeleteTeacher, useOkasDashboard, useOrders, useSaveTeacher,
  useSetOrderStatus, useTeachers, type TeacherRow,
} from "@/lib/okas-api";

/** Corpo is priced by agreement, so it can never be ordered from a fixed price list. */
const ORDERABLE_PLANS = OKAS_PLAN_CATALOG.filter((p) => !p.contactOnly && p.priceBdt != null);

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const BLANK = { fullName: "", phone: "", email: "", subjects: "", monthlyPay: "", joinedOn: "", status: "active" as "active" | "inactive", note: "" };
type Draft = typeof BLANK;

function toDraft(t: TeacherRow): Draft {
  return { fullName: t.fullName, phone: t.phone ?? "", email: t.email ?? "", subjects: t.subjects ?? "", monthlyPay: String(t.monthlyPay), joinedOn: t.joinedOn ?? "", status: t.status, note: t.note ?? "" };
}

function validate(d: Draft): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.fullName.trim()) e.fullName = "Name is required";
  if (d.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email.trim())) e.email = "Email looks wrong";
  if (d.monthlyPay.trim() && !/^\d+$/.test(d.monthlyPay.trim())) e.monthlyPay = "Whole taka only";
  return e;
}

/** Teacher record, split into Profile / Pay & status tabs like the other create forms. */
function TeacherForm({ teacher, onDone }: { teacher: TeacherRow | null; onDone: () => void }) {
  const save = useSaveTeacher();
  const assign = useAssignTeacherBatches();
  const batches = useOkasDashboard("active");
  const [tab, setTab] = useState(0);
  const [d, setD] = useState<Draft>(teacher ? toDraft(teacher) : BLANK);
  const [picked, setPicked] = useState<number[]>(teacher ? teacher.batches.map((b) => b.id) : []);
  const errors = validate(d);
  const set = (k: keyof Draft) => (v: string) => setD((x) => ({ ...x, [k]: v }));

  function finish() {
    if (Object.keys(errors).length) { setTab(0); return; }
    const body = { ...d, monthlyPay: d.monthlyPay.trim() || 0 };
    save.mutate({ id: teacher?.id, body }, {
      onSuccess: (r) => {
        const id = teacher?.id ?? r.id;
        if (id && (teacher || picked.length)) assign.mutate({ id, batchIds: picked }, { onSuccess: onDone });
        else onDone();
      },
    });
  }

  return (
    <section className="okas-card" style={{ marginBottom: 12 }}>
      <div className="okas-card-head"><div className="okas-card-title">{teacher ? "Edit teacher" : "New teacher"}</div></div>
      <div className="okas-card-body">
        <Steps steps={TEACHER_STEPS} current={tab} onGo={setTab} errors={errors} />
        <div className="okas-form-grid">
          {tab === 0 && <>
            <Field id="t-name" label="Full name" error={errors.fullName}><Text id="t-name" value={d.fullName} onChange={set("fullName")} /></Field>
            <Field id="t-subj" label="Subjects"><Text id="t-subj" value={d.subjects} onChange={set("subjects")} placeholder="Physics, Math" /></Field>
            <Field id="t-phone" label="Phone"><Text id="t-phone" inputMode="tel" value={d.phone} onChange={set("phone")} /></Field>
            <Field id="t-email" label="Email" error={errors.email}><Text id="t-email" inputMode="email" value={d.email} onChange={set("email")} /></Field>
          </>}
          {tab === 1 && <>
            <Field id="t-pay" label="Monthly pay (৳)" error={errors.monthlyPay}><Text id="t-pay" inputMode="numeric" value={d.monthlyPay} onChange={set("monthlyPay")} /></Field>
            <Field id="t-join" label="Joined on"><Text id="t-join" type="date" value={d.joinedOn} onChange={set("joinedOn")} /></Field>
            <Field id="t-status" label="Status">
              <Select id="t-status" value={d.status} onChange={set("status")}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
            <Field id="t-note" label="Note"><Text id="t-note" value={d.note} onChange={set("note")} /></Field>
            <div className="okas-span">
              <span className="okas-label">Batches they take</span>
              {batches.isLoading ? <p className="okas-hint">Loading batches…</p> : (batches.data?.batches ?? []).length === 0
                ? <p className="okas-hint">No active batches yet.</p>
                : <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {(batches.data?.batches ?? []).map((b) => {
                      const on = picked.includes(b.id);
                      return (
                        <button key={b.id} type="button" className="okas-btn" data-size="sm" data-variant={on ? "primary" : undefined} aria-pressed={on}
                          onClick={() => setPicked((p) => (on ? p.filter((x) => x !== b.id) : [...p, b.id]))}>{b.name}</button>
                      );
                    })}
                  </div>}
            </div>
          </>}
        </div>
        {(save.isError || assign.isError) && <p role="alert" className="okas-err">{((save.error ?? assign.error) as Error).message}</p>}
        <StepNav
          current={tab} total={TEACHER_STEPS.length}
          onBack={() => setTab((t) => Math.max(0, t - 1))}
          onNext={() => setTab((t) => t + 1)}
          busy={save.isPending || assign.isPending}
          submitLabel={teacher ? "Save teacher" : "Add teacher"}
          onFinish={finish}
        />
      </div>
    </section>
  );
}

function TeacherList() {
  const q = useTeachers();
  const del = useDeleteTeacher();
  const [editing, setEditing] = useState<TeacherRow | "new" | null>(null);

  if (q.isLoading) return <Loading rows={3} />;
  if (q.isError) return <ErrorNote onRetry={() => q.refetch()}>Teachers load hoyni.</ErrorNote>;
  const rows = q.data?.teachers ?? [];

  return (
    <>
      <div className="okas-toolbar">
        <span className="okas-hint">Active payroll: <b>{taka(q.data?.payroll ?? 0)}</b> / month</span>
        <button type="button" className="okas-btn" data-variant="primary" onClick={() => setEditing("new")}><Plus size={14} /> Add teacher</button>
      </div>
      {editing && <TeacherForm key={editing === "new" ? "new" : editing.id} teacher={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      {rows.length === 0 ? <Empty title="No teachers yet">Add the sirs who take your batches.</Empty> : (
        <div className="okas-table">
          <div className="okas-table-head" data-cols="teacher"><span>Teacher</span><span>Subjects</span><span>Batches</span><span>Pay</span><span /></div>
          {rows.map((t) => (
            <div className="okas-table-row" data-cols="teacher" key={t.id}>
              <span><b>{t.fullName}</b> <Pill tone={t.status === "active" ? "good" : "muted"}>{t.status}</Pill><em className="okas-hint" style={{ display: "block" }}>{t.phone ?? t.email ?? "no contact"}</em></span>
              <span>{t.subjects ?? "—"}</span>
              <span>{t.batches.length ? t.batches.map((b) => b.name).join(", ") : "—"}</span>
              <span>{taka(t.monthlyPay)}</span>
              <span style={{ display: "flex", gap: 6 }}>
                <button type="button" className="okas-btn" data-size="sm" onClick={() => setEditing(t)}>Edit</button>
                <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" aria-label={`Delete ${t.fullName}`} disabled={del.isPending}
                  onClick={() => { if (window.confirm(`Delete ${t.fullName}? Their batches stay, just unassigned.`)) del.mutate(t.id); }}><Trash2 size={13} /></button>
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

const PLAN_TONE = { pending: "warn", paid: "good", cancelled: "muted" } as const;

function OrderList() {
  const q = useOrders();
  const teachers = useTeachers();
  const add = useAddOrder();
  const setStatus = useSetOrderStatus();
  const [planKey, setPlanKey] = useState<string>(ORDERABLE_PLANS[0]?.key ?? "go");
  const [amount, setAmount] = useState(String(ORDERABLE_PLANS[0]?.priceBdt ?? ""));
  const [teacherId, setTeacherId] = useState("");

  if (q.isLoading) return <Loading rows={3} />;
  if (q.isError) return <ErrorNote onRetry={() => q.refetch()}>Orders load hoyni.</ErrorNote>;
  const rows = q.data?.orders ?? [];

  return (
    <>
      <section className="okas-card" style={{ marginBottom: 12 }}>
        <div className="okas-card-body">
          <div className="okas-form-grid" data-cols="3">
            <Field id="o-plan" label="Plan">
              <Select id="o-plan" value={planKey} onChange={(v) => { setPlanKey(v); const p = ORDERABLE_PLANS.find((x) => x.key === v); if (p?.priceBdt != null) setAmount(String(p.priceBdt)); }}>
                {ORDERABLE_PLANS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
              </Select>
            </Field>
            <Field id="o-amt" label="Amount (৳)"><Text id="o-amt" inputMode="numeric" value={amount} onChange={setAmount} /></Field>
            <Field id="o-teacher" label="Teacher (optional)">
              <Select id="o-teacher" value={teacherId} onChange={setTeacherId}>
                <option value="">—</option>
                {(teachers.data?.teachers ?? []).map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </Select>
            </Field>
          </div>
          {add.isError && <p role="alert" className="okas-err">{(add.error as Error).message}</p>}
          <button type="button" className="okas-btn" data-variant="primary" style={{ marginTop: 10 }} disabled={add.isPending || !/^\d+$/.test(amount)}
            onClick={() => add.mutate({ planKey, amount: Number(amount), teacherId: teacherId ? Number(teacherId) : null })}>
            {add.isPending ? "Saving…" : "Create order"}
          </button>
        </div>
      </section>
      {rows.length === 0 ? <Empty title="No orders yet">Subscription orders will show here.</Empty> : (
        <div className="okas-table">
          <div className="okas-table-head" data-cols="order"><span>Plan</span><span>Teacher</span><span>Amount</span><span>Status</span><span /></div>
          {rows.map((o) => (
            <div className="okas-table-row" data-cols="order" key={o.id}>
              <span><b>{OKAS_PLAN_CATALOG.find((p) => p.key === o.planKey)?.name ?? o.planKey}</b><em className="okas-hint" style={{ display: "block" }}>{o.orderedOn}</em></span>
              <span>{o.teacherName ?? "—"}</span>
              <span>{taka(o.amount)}</span>
              <span><Pill tone={PLAN_TONE[o.status]}>{o.status}</Pill></span>
              <span style={{ display: "flex", gap: 6 }}>
                {o.status === "pending" && <button type="button" className="okas-btn" data-size="sm" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: o.id, status: "paid" })}>Mark paid</button>}
                {o.status === "pending" && <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: o.id, status: "cancelled" })}>Cancel</button>}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function Teachers() {
  const [tab, setTab] = useState<"teachers" | "orders">("teachers");
  return (
    <>
      <PageHead eyebrow="Teachers" title="Teachers & orders" sub="Each sir has their own record: profile, pay, batches. Subscription orders are tracked per teacher." />
      <div className="okas-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "teachers"} data-active={tab === "teachers"} onClick={() => setTab("teachers")}><UserRound size={13} /> Teachers</button>
        <button type="button" role="tab" aria-selected={tab === "orders"} data-active={tab === "orders"} onClick={() => setTab("orders")}><ReceiptText size={13} /> Orders</button>
      </div>
      {tab === "teachers" ? <TeacherList /> : <OrderList />}
    </>
  );
}
