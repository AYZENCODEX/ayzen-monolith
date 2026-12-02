import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import {
  parseFeeOverride, validateStudentInput, type GuardianRelation, type StudentInput,
} from "@ayzen/coaching-core";
import { CoachingApiError, useBatches } from "@/lib/coaching-api";
import type { EnrollStudentBody } from "@/lib/coaching-students-api";

const inputCls = "w-full rounded-md border bg-background px-3 py-2 text-sm";

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

interface FormState {
  fullName: string; nickname: string; schoolCollege: string; curriculum: string;
  fatherName: string; motherName: string; address: string; residentialAddress: string;
  guardianPhone: string; guardianName: string; guardianRelation: GuardianRelation;
  batchId: string; feeOverride: string;
}

function toState(s?: Partial<StudentInput>, batchId?: number | null): FormState {
  return {
    fullName: s?.fullName ?? "", nickname: s?.nickname ?? "", schoolCollege: s?.schoolCollege ?? "", curriculum: s?.curriculum ?? "",
    fatherName: s?.fatherName ?? "", motherName: s?.motherName ?? "", address: s?.address ?? "", residentialAddress: s?.residentialAddress ?? "",
    guardianPhone: s?.guardianPhone ?? "", guardianName: s?.guardianName ?? "", guardianRelation: s?.guardianRelation ?? "father",
    batchId: batchId ? String(batchId) : "", feeOverride: "",
  };
}

type Props =
  | { mode: "create"; defaultBatchId?: number | null; canSetFee: boolean; onSubmit: (v: EnrollStudentBody, another: boolean) => Promise<void> }
  | { mode: "edit"; initial: Partial<StudentInput>; onSubmit: (v: StudentInput) => Promise<void> };

export function StudentForm(props: Props) {
  const create = props.mode === "create";
  const [f, setF] = useState<FormState>(() =>
    toState(props.mode === "edit" ? props.initial : undefined, props.mode === "create" ? props.defaultBatchId : null));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateId, setDuplicateId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const batches = useBatches("active");

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  async function run(another: boolean) {
    setFormError(null); setDuplicateId(null);
    const r = validateStudentInput(f);
    const errs: Record<string, string> = r.ok ? {} : { ...r.errors };
    let batchId = 0; let feeOverride: number | null = null;
    if (create) {
      batchId = Number(f.batchId);
      if (!batchId) errs.batchId = "Choose a batch";
      const fee = parseFeeOverride(f.feeOverride);
      if (!fee.ok) errs.feeOverride = "Fee must be a whole taka amount"; else feeOverride = fee.value;
    }
    if (!r.ok || Object.keys(errs).length) { setErrors(errs); setFormError("Please fix the highlighted fields."); return; }
    setErrors({});
    setBusy(true);
    try {
      if (props.mode === "create") await props.onSubmit({ ...r.value, batchId, feeOverride }, another);
      else await props.onSubmit(r.value);
    } catch (err) {
      if (err instanceof CoachingApiError) {
        if (err.fieldErrors) setErrors(err.fieldErrors);
        if (err.code === "DUPLICATE_STUDENT" && typeof err.data.studentId === "number") setDuplicateId(err.data.studentId);
        setFormError(err.message);
      } else {
        setFormError("Could not save. Check your connection and try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  const text = (k: keyof FormState, label: string, opts: { placeholder?: string; hint?: string; inputMode?: "tel" } = {}) => (
    <Field id={`s-${k}`} label={label} error={errors[k]} hint={opts.hint}>
      <input id={`s-${k}`} className={inputCls} value={f[k]} inputMode={opts.inputMode} placeholder={opts.placeholder}
        onChange={(e) => set(k, e.target.value as never)} />
    </Field>
  );

  const list = batches.data ?? [];
  const chosen = list.find((b) => String(b.id) === f.batchId);

  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); void run(false); }} className="mx-auto max-w-2xl space-y-5" noValidate>
      {create && (
        <Field id="s-batchId" label="Batch" error={errors.batchId}
          hint={chosen ? `${chosen.enrolled}/${chosen.capacity} enrolled` : undefined}>
          <select id="s-batchId" className={inputCls} value={f.batchId} onChange={(e) => set("batchId", e.target.value)}>
            <option value="">{batches.isLoading ? "Loading batches..." : "Choose a batch"}</option>
            {list.map((b) => (
              <option key={b.id} value={b.id} disabled={b.enrolled >= b.capacity}>
                {b.name} ({b.enrolled}/{b.capacity}){b.enrolled >= b.capacity ? " — full" : ""}
              </option>
            ))}
          </select>
          {!batches.isLoading && list.length === 0 && (
            <p className="text-xs text-muted-foreground">No active batches. <Link href="/coaching/batches/new" className="underline">Create a batch first</Link>.</p>
          )}
        </Field>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {text("fullName", "Full name", { placeholder: "e.g. Rahim Uddin" })}
        {text("nickname", "Nickname", { hint: "Optional" })}
        {text("schoolCollege", "School / college", { hint: "Optional" })}
        {text("curriculum", "Curriculum", { hint: "Optional, e.g. Bangla version" })}
        {text("fatherName", "Father's name", { hint: "Optional" })}
        {text("motherName", "Mother's name", { hint: "Optional" })}
        {text("address", "Address", { hint: "Optional" })}
        {text("residentialAddress", "Residential address", { hint: "Optional (where the student stays)" })}
      </div>

      <fieldset className="space-y-3 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">Guardian (for alerts and invoices)</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("guardianPhone", "Guardian phone", { inputMode: "tel", placeholder: "01712345678" })}
          <Field id="s-guardianRelation" label="Relation" error={errors.guardianRelation}>
            <select id="s-guardianRelation" className={inputCls} value={f.guardianRelation} onChange={(e) => set("guardianRelation", e.target.value as GuardianRelation)}>
              <option value="father">Father</option><option value="mother">Mother</option><option value="other">Other</option>
            </select>
          </Field>
          {text("guardianName", "Guardian name", { hint: "Optional. Defaults to the father's/mother's name." })}
        </div>
        <p className="text-xs text-muted-foreground">WhatsApp messages are only sent after the guardian agrees to receive them.</p>
      </fieldset>

      {create && props.canSetFee && (
        <Field id="s-feeOverride" label="Custom monthly fee (৳)" error={errors.feeOverride} hint="Optional. Leave empty to use the batch fee; 0 makes it free.">
          <input id="s-feeOverride" inputMode="numeric" className={inputCls} value={f.feeOverride} onChange={(e) => set("feeOverride", e.target.value)} />
        </Field>
      )}

      {formError && (
        <p role="alert" className="text-sm text-red-500">
          {formError}{duplicateId && <> <Link href={`/coaching/students/view/${duplicateId}`} className="underline">Open existing student</Link></>}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={busy} className="flex-1 rounded-md bg-primary px-3 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50">
          {busy ? "Saving..." : create ? "Enroll student" : "Save changes"}
        </button>
        {create && (
          <button type="button" disabled={busy} onClick={() => void run(true)} className="flex-1 rounded-md border px-3 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-50">
            Enroll &amp; add another
          </button>
        )}
      </div>
    </form>
  );
}
