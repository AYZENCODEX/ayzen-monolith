import { useState, type FormEvent } from "react";
import {
  BATCH_STEPS, DAY_LABELS, WEEK_DAYS, firstStepWithError, validateBatchInput,
  type BatchInput, type SpecificOrMixed, type WeekDay,
} from "@ayzen/coaching-core";
import { CoachingApiError } from "@/lib/coaching-api";
import { Chips, Field, FormNote, FormShell, Segmented, StepNav, Steps, Text } from "@/components/coaching/okas/form";

type Errors = Partial<Record<keyof BatchInput, string>>;

interface FormState {
  name: string; subject: string; classLevel: string; location: string;
  classDays: WeekDay[]; startTime: string; endTime: string;
  capacity: string; monthlyFee: string;
  institutionType: SpecificOrMixed; institutionNames: string[];
  curriculumType: SpecificOrMixed; curriculumValues: string[];
}

const CLASS_SUGGESTIONS = ["Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "SSC", "HSC 1st year", "HSC 2nd year", "Admission", "O Level", "A Level"];
const CURRICULUM_SUGGESTIONS = ["Bangla version", "English version", "English medium", "Madrasa", "Cambridge", "Edexcel"];

function toState(b?: Partial<BatchInput>): FormState {
  return {
    name: b?.name ?? "", subject: b?.subject ?? "", classLevel: b?.classLevel ?? "", location: b?.location ?? "",
    classDays: b?.classDays ?? [], startTime: b?.startTime ?? "16:00", endTime: b?.endTime ?? "17:30",
    capacity: b?.capacity != null ? String(b.capacity) : "40",
    monthlyFee: b?.monthlyFee != null ? String(b.monthlyFee) : "",
    institutionType: b?.institutionType ?? "mixed", institutionNames: b?.institutionNames ?? [],
    curriculumType: b?.curriculumType ?? "mixed", curriculumValues: b?.curriculumValues ?? [],
  };
}

export function BatchForm({ initial, submitLabel, onSubmit }: {
  initial?: Partial<BatchInput>;
  submitLabel: string;
  onSubmit: (value: BatchInput) => Promise<void>;
}) {
  const [f, setF] = useState<FormState>(() => toState(initial));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const steps = BATCH_STEPS;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const toggleDay = (d: WeekDay) => set("classDays", f.classDays.includes(d) ? f.classDays.filter((x) => x !== d) : [...f.classDays, d]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const r = validateBatchInput(f);
    if (!r.ok) {
      setErrors(r.errors);
      setFormError("Please fix the highlighted fields.");
      setStep(firstStepWithError(steps, r.errors));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await onSubmit(r.value);
    } catch (err) {
      if (err instanceof CoachingApiError) {
        if (err.fieldErrors) {
          setErrors(err.fieldErrors);
          setStep(firstStepWithError(steps, err.fieldErrors));
        }
        setFormError(err.message);
      } else {
        setFormError("Could not save. Check your connection and try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  const specificHint = (t: SpecificOrMixed, what: string) =>
    t === "specific" ? `Required: add each ${what} this batch is for.` : `Optional: list the ${what}s you expect.`;

  return (
    <FormShell
      onSubmit={submit}
      aside={
        <div className="okas-card">
          <div className="okas-eyebrow">How batches work</div>
          <p className="okas-sub" style={{ marginTop: 6 }}>
            Students are admitted into a batch, and the batch&apos;s monthly fee is what the invoice engine bills every month.
            Set the days and time so the calendar and presence sheets line up.
          </p>
        </div>
      }
      footer={
        <StepNav
          current={step}
          total={steps.length}
          busy={busy}
          onBack={() => (step === 0 ? window.history.back() : setStep(step - 1))}
          onNext={() => setStep(Math.min(step + 1, steps.length - 1))}
          submitLabel={submitLabel}
        />
      }
    >
      <div className="okas-card">
        <Steps steps={steps} current={step} onGo={setStep} errors={errors} />
      </div>

      {formError && <FormNote tone="danger">{formError}</FormNote>}

      {step === 0 && (
      <section className="okas-card okas-step-pane">
        <div className="okas-eyebrow">Identity<span className="okas-eyebrow-sub"> · step 1 of {steps.length}</span></div>
        <div className="okas-form-grid" style={{ marginTop: 10 }}>
          <Field id="b-name" label="Batch name" error={errors.name}>
            <Text id="b-name" value={f.name} onChange={(v) => set("name", v)} placeholder="e.g. HSC Physics A" />
          </Field>
          <Field id="b-subject" label="Subject" error={errors.subject}>
            <Text id="b-subject" value={f.subject} onChange={(v) => set("subject", v)} placeholder="e.g. Physics" />
          </Field>
          <Field id="b-class" label="Class" error={errors.classLevel}>
            <Text id="b-class" value={f.classLevel} onChange={(v) => set("classLevel", v)} placeholder="e.g. HSC 1st year" list="b-class-list" />
            <datalist id="b-class-list">{CLASS_SUGGESTIONS.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field id="b-location" label="Location" error={errors.location} hint="Optional">
            <Text id="b-location" value={f.location} onChange={(v) => set("location", v)} placeholder="e.g. Room 2, Dhanmondi" />
          </Field>
        </div>
      </section>
      )}

      {step === 1 && (
      <section className="okas-card okas-step-pane">
        <div className="okas-eyebrow">Schedule<span className="okas-eyebrow-sub"> · step 2 of {steps.length}</span></div>
        <div className="okas-field" style={{ marginTop: 10 }}>
          <span className="okas-label">Class days</span>
          <div className="okas-chips">
            {WEEK_DAYS.map((d) => (
              <button key={d} type="button" aria-pressed={f.classDays.includes(d)} onClick={() => toggleDay(d)}
                className="okas-btn" data-size="sm" data-variant={f.classDays.includes(d) ? "primary" : undefined}>
                {DAY_LABELS[d]}
              </button>
            ))}
          </div>
          {errors.classDays && <p role="alert" className="okas-err">{errors.classDays}</p>}
        </div>
        <div className="okas-form-grid" style={{ marginTop: 12 }}>
          <Field id="b-start" label="Start time" error={errors.startTime}>
            <Text id="b-start" type="time" value={f.startTime} onChange={(v) => set("startTime", v)} />
          </Field>
          <Field id="b-end" label="End time" error={errors.endTime}>
            <Text id="b-end" type="time" value={f.endTime} onChange={(v) => set("endTime", v)} />
          </Field>
        </div>
      </section>
      )}

      {step === 2 && (
      <section className="okas-card okas-step-pane">
        <div className="okas-eyebrow">Seats and money<span className="okas-eyebrow-sub"> · step 3 of {steps.length}</span></div>
        <div className="okas-form-grid" style={{ marginTop: 10 }}>
          <Field id="b-capacity" label="Capacity (students)" error={errors.capacity}>
            <Text id="b-capacity" inputMode="numeric" value={f.capacity} onChange={(v) => set("capacity", v)} />
          </Field>
          <Field id="b-fee" label="Monthly fee (৳)" error={errors.monthlyFee} hint="Whole taka. Use 0 for a free batch.">
            <Text id="b-fee" inputMode="numeric" value={f.monthlyFee} onChange={(v) => set("monthlyFee", v)} placeholder="e.g. 1500" />
          </Field>
        </div>
        <div className="okas-field" style={{ marginTop: 10 }}>
          <span className="okas-label">School / college</span>
          <Segmented name="School or college" value={f.institutionType} onChange={(v) => set("institutionType", v)}
            options={[{ key: "specific", label: "Specific" }, { key: "mixed", label: "Mixed" }]} />
          <Chips id="b-inst" values={f.institutionNames} onChange={(v) => set("institutionNames", v)} placeholder="Type a name, press Enter" />
          {errors.institutionNames
            ? <p role="alert" className="okas-err">{errors.institutionNames}</p>
            : <p className="okas-hint">{specificHint(f.institutionType, "school/college")}</p>}
        </div>
        <div className="okas-field" style={{ marginTop: 14 }}>
          <span className="okas-label">Curriculum</span>
          <Segmented name="Curriculum" value={f.curriculumType} onChange={(v) => set("curriculumType", v)}
            options={[{ key: "specific", label: "Specific" }, { key: "mixed", label: "Mixed" }]} />
          <Chips id="b-curr" listId="b-curr-list" values={f.curriculumValues} onChange={(v) => set("curriculumValues", v)} placeholder="Type or pick, press Enter" />
          <datalist id="b-curr-list">{CURRICULUM_SUGGESTIONS.map((c) => <option key={c} value={c} />)}</datalist>
          {errors.curriculumValues
            ? <p role="alert" className="okas-err">{errors.curriculumValues}</p>
            : <p className="okas-hint">{specificHint(f.curriculumType, "curriculum")}</p>}
        </div>
      </section>
      )}
    </FormShell>
  );
}
