import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  DAY_LABELS, WEEK_DAYS, validateBatchInput,
  type BatchInput, type SpecificOrMixed, type WeekDay,
} from "@ayzen/coaching-core";
import { CoachingApiError } from "@/lib/coaching-api";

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

const inputCls = "w-full rounded-md border bg-background px-3 py-2 text-sm";

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      {label && <label htmlFor={id} className="text-sm font-medium">{label}</label>}
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

function Segmented({ value, onChange, name }: { value: SpecificOrMixed; onChange: (v: SpecificOrMixed) => void; name: string }) {
  return (
    <div role="radiogroup" aria-label={name} className="inline-flex overflow-hidden rounded-md border text-sm">
      {(["specific", "mixed"] as const).map((v) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`px-3 py-1.5 capitalize ${value === v ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
          {v}
        </button>
      ))}
    </div>
  );
}

function ChipInput({ id, values, onChange, placeholder, listId }: { id: string; values: string[]; onChange: (v: string[]) => void; placeholder: string; listId?: string }) {
  const [draft, setDraft] = useState("");
  function commit() {
    const v = draft.replace(/\s+/g, " ").trim();
    setDraft("");
    if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...values, v]);
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); commit(); }
    else if (e.key === "Backspace" && !draft && values.length) onChange(values.slice(0, -1));
  }
  return (
    <div className="space-y-2">
      <input id={id} aria-label={placeholder} className={inputCls} value={draft} list={listId} placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onBlur={commit} />
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <li key={v} className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs">
              {v}
              <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))} className="text-muted-foreground hover:text-foreground">×</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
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

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const toggleDay = (d: WeekDay) => set("classDays", f.classDays.includes(d) ? f.classDays.filter((x) => x !== d) : [...f.classDays, d]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const r = validateBatchInput(f);
    if (!r.ok) { setErrors(r.errors); setFormError("Please fix the highlighted fields."); return; }
    setErrors({});
    setBusy(true);
    try {
      await onSubmit(r.value);
    } catch (err) {
      if (err instanceof CoachingApiError) {
        if (err.fieldErrors) setErrors(err.fieldErrors);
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
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="b-name" label="Batch name" error={errors.name}>
          <input id="b-name" className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. HSC Physics A" />
        </Field>
        <Field id="b-subject" label="Subject" error={errors.subject}>
          <input id="b-subject" className={inputCls} value={f.subject} onChange={(e) => set("subject", e.target.value)} placeholder="e.g. Physics" />
        </Field>
        <Field id="b-class" label="Class" error={errors.classLevel}>
          <input id="b-class" className={inputCls} list="b-class-list" value={f.classLevel} onChange={(e) => set("classLevel", e.target.value)} placeholder="e.g. HSC 1st year" />
          <datalist id="b-class-list">{CLASS_SUGGESTIONS.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field id="b-location" label="Location" error={errors.location} hint="Optional">
          <input id="b-location" className={inputCls} value={f.location} onChange={(e) => set("location", e.target.value)} placeholder="e.g. Room 2, Dhanmondi" />
        </Field>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Class days</legend>
        <div className="flex flex-wrap gap-2">
          {WEEK_DAYS.map((d) => (
            <button key={d} type="button" aria-pressed={f.classDays.includes(d)} onClick={() => toggleDay(d)}
              className={`rounded-md border px-3 py-1.5 text-sm ${f.classDays.includes(d) ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
              {DAY_LABELS[d]}
            </button>
          ))}
        </div>
        {errors.classDays && <p role="alert" className="text-xs text-red-500">{errors.classDays}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="b-start" label="Start time" error={errors.startTime}>
          <input id="b-start" type="time" className={inputCls} value={f.startTime} onChange={(e) => set("startTime", e.target.value)} />
        </Field>
        <Field id="b-end" label="End time" error={errors.endTime}>
          <input id="b-end" type="time" className={inputCls} value={f.endTime} onChange={(e) => set("endTime", e.target.value)} />
        </Field>
        <Field id="b-capacity" label="Capacity (students)" error={errors.capacity}>
          <input id="b-capacity" inputMode="numeric" className={inputCls} value={f.capacity} onChange={(e) => set("capacity", e.target.value)} />
        </Field>
        <Field id="b-fee" label="Monthly fee (৳)" error={errors.monthlyFee} hint="Whole taka. Use 0 for a free batch.">
          <input id="b-fee" inputMode="numeric" className={inputCls} value={f.monthlyFee} onChange={(e) => set("monthlyFee", e.target.value)} placeholder="e.g. 1500" />
        </Field>
      </div>

      <div className="space-y-2">
        <span className="text-sm font-medium">School / college</span>
        <div><Segmented name="School or college" value={f.institutionType} onChange={(v) => set("institutionType", v)} /></div>
        <Field id="b-inst" label="" error={errors.institutionNames} hint={specificHint(f.institutionType, "school/college")}>
          <ChipInput id="b-inst" values={f.institutionNames} onChange={(v) => set("institutionNames", v)} placeholder="Type a name, press Enter" />
        </Field>
      </div>

      <div className="space-y-2">
        <span className="text-sm font-medium">Curriculum</span>
        <div><Segmented name="Curriculum" value={f.curriculumType} onChange={(v) => set("curriculumType", v)} /></div>
        <Field id="b-curr" label="" error={errors.curriculumValues} hint={specificHint(f.curriculumType, "curriculum")}>
          <ChipInput id="b-curr" listId="b-curr-list" values={f.curriculumValues} onChange={(v) => set("curriculumValues", v)} placeholder="Type or pick, press Enter" />
          <datalist id="b-curr-list">{CURRICULUM_SUGGESTIONS.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
      </div>

      {formError && <p role="alert" className="text-sm text-red-500">{formError}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-md bg-primary px-3 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50">
        {busy ? "Saving..." : submitLabel}
      </button>
    </form>
  );
}
