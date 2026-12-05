import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import {
  firstStepWithError, parseFeeOverride, studentSteps, validateStudentInput,
  type GuardianRelation, type StudentInput,
} from "@ayzen/coaching-core";
import { CoachingApiError, useBatches } from "@/lib/coaching-api";
import type { EnrollStudentBody } from "@/lib/coaching-students-api";
import { Field, FormNote, FormShell, Select, StepNav, Steps, Text } from "@/components/coaching/okas/form";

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
  const steps = studentSteps(create ? "create" : "edit");
  const [step, setStep] = useState(0);
  const stepKey = steps[Math.min(step, steps.length - 1)]?.key ?? "student";
  const offset = create ? 1 : 0; // step 0 is the batch picker on a new admission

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
    if (!r.ok || Object.keys(errs).length) {
      setErrors(errs);
      setFormError("Please fix the highlighted fields.");
      setStep(firstStepWithError(steps, errs));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      if (props.mode === "create") await props.onSubmit({ ...r.value, batchId, feeOverride }, another);
      else await props.onSubmit(r.value);
    } catch (err) {
      if (err instanceof CoachingApiError) {
        if (err.fieldErrors) {
          setErrors(err.fieldErrors);
          setStep(firstStepWithError(steps, err.fieldErrors));
        }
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
      <Text id={`s-${k}`} value={f[k]} inputMode={opts.inputMode} placeholder={opts.placeholder}
        onChange={(v) => set(k, v as never)} />
    </Field>
  );

  const list = batches.data ?? [];
  const chosen = list.find((b) => String(b.id) === f.batchId);

  return (
    <FormShell
      onSubmit={(e: FormEvent) => { e.preventDefault(); void run(false); }}
      aside={
        <div className="okas-card">
          <div className="okas-eyebrow">Admission checklist</div>
          <p className="okas-sub" style={{ marginTop: 6 }}>
            Full name, guardian phone and a batch are required. Everything else can be filled in later from the student page.
          </p>
          <p className="okas-sub" style={{ marginTop: 10 }}>
            WhatsApp alerts only start after the guardian agrees to receive them, so nothing is sent on admission.
          </p>
        </div>
      }
      footer={
        <div className="okas-stepnav-wrap">
          <StepNav
            current={step}
            total={steps.length}
            busy={busy}
            onBack={() => (step === 0 ? window.history.back() : setStep(step - 1))}
            onNext={() => setStep(Math.min(step + 1, steps.length - 1))}
            submitLabel={create ? "Enroll student" : "Save changes"}
          />
          {create && step === steps.length - 1 && (
            <button type="button" className="okas-btn" data-variant="ghost" disabled={busy} onClick={() => void run(true)}>
              Enroll &amp; add another
            </button>
          )}
        </div>
      }
    >
      <div className="okas-card">
        <Steps steps={steps} current={step} onGo={setStep} errors={errors} />
      </div>

      {formError && (
        <FormNote tone="danger">
          {formError}{duplicateId ? <> <Link href={`/coaching/students/view/${duplicateId}`} className="okas-link">Open existing student</Link></> : null}
        </FormNote>
      )}

      {create && stepKey === "batch" && (
        <section className="okas-card okas-step-pane">
          <div className="okas-eyebrow">Batch<span className="okas-eyebrow-sub"> · step 1 of {steps.length}</span></div>
          <div className="okas-form-grid" style={{ marginTop: 10 }}>
            <Field id="s-batchId" label="Batch" error={errors.batchId}
              hint={chosen ? `${chosen.enrolled}/${chosen.capacity} enrolled` : undefined}>
              <Select id="s-batchId" value={f.batchId} onChange={(v) => set("batchId", v)}>
                <option value="">{batches.isLoading ? "Loading batches..." : "Choose a batch"}</option>
                {list.map((b) => (
                  <option key={b.id} value={b.id} disabled={b.enrolled >= b.capacity}>
                    {b.name} ({b.enrolled}/{b.capacity}){b.enrolled >= b.capacity ? " - full" : ""}
                  </option>
                ))}
              </Select>
            </Field>
            {create && props.canSetFee && (
              <Field id="s-feeOverride" label="Custom monthly fee (৳)" error={errors.feeOverride}
                hint="Optional. Leave empty to use the batch fee; 0 makes it free.">
                <Text id="s-feeOverride" inputMode="numeric" value={f.feeOverride} onChange={(v) => set("feeOverride", v)} />
              </Field>
            )}
          </div>
          {!batches.isLoading && list.length === 0 && (
            <p className="okas-hint" style={{ marginTop: 8 }}>
              No active batches. <Link href="/coaching/batches/new" className="okas-link">Create a batch first</Link>.
            </p>
          )}
        </section>
      )}

      {stepKey === "student" && (
      <section className="okas-card okas-step-pane">
        <div className="okas-eyebrow">Student<span className="okas-eyebrow-sub"> · step {offset + 1} of {steps.length}</span></div>
        <div className="okas-form-grid" style={{ marginTop: 10 }}>
          {text("fullName", "Full name", { placeholder: "e.g. Rahim Uddin" })}
          {text("nickname", "Nickname", { hint: "Optional" })}
          {text("schoolCollege", "School / college", { hint: "Optional" })}
          {text("curriculum", "Curriculum", { hint: "Optional, e.g. Bangla version" })}
          {text("fatherName", "Father's name", { hint: "Optional" })}
          {text("motherName", "Mother's name", { hint: "Optional" })}
          {text("address", "Address", { hint: "Optional" })}
          {text("residentialAddress", "Residential address", { hint: "Optional (where the student stays)" })}
        </div>
      </section>
      )}

      {stepKey === "guardian" && (
      <section className="okas-card okas-step-pane">
        <div className="okas-eyebrow">Guardian (for alerts and invoices)<span className="okas-eyebrow-sub"> · step {offset + 2} of {steps.length}</span></div>
        <div className="okas-form-grid" style={{ marginTop: 10 }}>
          {text("guardianPhone", "Guardian phone", { inputMode: "tel", placeholder: "01712345678" })}
          <Field id="s-guardianRelation" label="Relation" error={errors.guardianRelation}>
            <Select id="s-guardianRelation" value={f.guardianRelation} onChange={(v) => set("guardianRelation", v as GuardianRelation)}>
              <option value="father">Father</option><option value="mother">Mother</option><option value="other">Other</option>
            </Select>
          </Field>
          {text("guardianName", "Guardian name", { hint: "Optional. Defaults to the father's/mother's name." })}
        </div>
      </section>
      )}
    </FormShell>
  );
}
