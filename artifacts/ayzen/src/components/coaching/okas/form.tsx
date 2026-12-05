import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { stepProgressPct, stepStatus, type FormStep } from "@ayzen/coaching-core";

/** Okas form kit — the single set of inputs every coaching form uses. */

export function Field({
  id, label, error, hint, children,
}: { id: string; label?: ReactNode; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="okas-field">
      {label ? <label htmlFor={id} className="okas-label">{label}</label> : null}
      {children}
      {error ? <p role="alert" className="okas-err">{error}</p> : hint && !error ? <p className="okas-hint">{hint}</p> : null}
    </div>
  );
}

export function Text({ id, value, onChange, placeholder, type = "text", inputMode, list, ariaLabel }: {
  id: string; value: string; onChange: (v: string) => void; placeholder?: string;
  type?: string; inputMode?: "numeric" | "text" | "tel" | "email"; list?: string; ariaLabel?: string;
}) {
  return (
    <input
      id={id}
      aria-label={ariaLabel}
      className="okas-input"
      type={type}
      inputMode={inputMode}
      list={list}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function Area({ id, value, onChange, placeholder, rows = 3, label, maxLength, hint }: {
  id: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number;
  label?: ReactNode; maxLength?: number; hint?: ReactNode;
}) {
  return (
    <div className="okas-field">
      {label && <label className="okas-label" htmlFor={id}>{label}</label>}
      <textarea
        id={id}
        className="okas-input"
        style={{ minHeight: rows * 26, resize: "vertical", paddingTop: 8, height: "auto" }}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <p className="okas-hint">{hint}</p>}
    </div>
  );
}

export function Select({ id, value, onChange, children, ariaLabel, width, label }: {
  id: string; value: string; onChange: (v: string) => void; children: ReactNode; ariaLabel?: string; width?: number;
  label?: ReactNode;
}) {
  const el = (
    <select
      id={id}
      aria-label={ariaLabel}
      className="okas-select"
      style={width ? { width } : undefined}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {children}
    </select>
  );
  if (!label) return el;
  return (
    <div className="okas-field">
      <label className="okas-label" htmlFor={id}>{label}</label>
      {el}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, name }: {
  value: T; onChange: (v: T) => void; options: { key: T; label: string }[]; name: string;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="okas-seg">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={value === o.key}
          data-active={value === o.key ? "true" : undefined}
          onClick={() => onChange(o.key)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips({ id, values, onChange, placeholder, listId }: {
  id: string; values: string[]; onChange: (v: string[]) => void; placeholder: string; listId?: string;
}) {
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
    <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
      <input
        id={id}
        aria-label={placeholder}
        className="okas-input"
        value={draft}
        list={listId}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKey}
        onBlur={commit}
      />
      {values.length > 0 && (
        <div className="okas-chips">
          {values.map((v) => (
            <span key={v} className="okas-pill" data-tone="info">
              {v}
              <button
                type="button"
                aria-label={`Remove ${v}`}
                onClick={() => onChange(values.filter((x) => x !== v))}
                style={{ background: "none", border: 0, padding: 0, marginLeft: 3, cursor: "pointer", color: "inherit", display: "inline-flex" }}
              >
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}


/**
 * Step rail for multi-step forms. Shows where you are, what is left, and which visited step
 * still has an error, so a long batch/student/award form reads as three short ones.
 * Steps are passed in from @ayzen/coaching-core so the labels and the error-to-step mapping
 * cannot drift from the validation that decides them.
 */
export function Steps({ steps, current, onGo, errors, locked }: {
  steps: readonly FormStep[]; current: number; onGo: (i: number) => void;
  errors?: Record<string, string>; locked?: boolean;
}) {
  const pct = stepProgressPct(steps, current);
  return (
    <div className="okas-steps">
      <div className="okas-steps-track" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
      <ol className="okas-steps-list">
        {steps.map((step, i) => {
          const state = stepStatus(steps, i, current, errors);
          const reachable = !locked && (i <= current || state === "error");
          return (
            <li key={step.key}>
              <button
                type="button"
                className="okas-step"
                data-state={state}
                aria-current={i === current ? "step" : undefined}
                disabled={!reachable}
                onClick={() => reachable && onGo(i)}
              >
                <span className="okas-step-dot" aria-hidden="true">
                  {state === "done" ? <Check size={11} strokeWidth={3} /> : i + 1}
                </span>
                <span className="okas-step-text">
                  <span className="okas-step-label">{step.label}</span>
                  <span className="okas-step-hint">{step.hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Back / Next / Save row for a stepped form. Submit stays on the last step only. */
export function StepNav({ current, total, onBack, onNext, nextLabel, busy, submitLabel, onFinish }: {
  current: number; total: number; onBack: () => void; onNext: () => void;
  nextLabel?: string; busy?: boolean; submitLabel?: string; onFinish?: () => void;
}) {
  const last = current >= total - 1;
  return (
    <div className="okas-stepnav">
      <button type="button" className="okas-btn" data-variant="ghost" onClick={onBack} disabled={current === 0 || busy}>
        Back
      </button>
      <span className="okas-stepnav-count">Step {Math.min(current + 1, total)} of {total}</span>
      {last && onFinish
        ? <button type="button" className="okas-btn" data-variant="primary" disabled={busy} onClick={onFinish}>{busy ? "Saving..." : submitLabel || "Save"}</button>
        : last
        ? <button type="submit" className="okas-btn" data-variant="primary" disabled={busy}>{busy ? "Saving..." : submitLabel || "Save"}</button>
        : <button type="button" className="okas-btn" data-variant="primary" onClick={onNext} disabled={busy}>{nextLabel || "Continue"}</button>}
    </div>
  );
}

/** Two-column form shell with an optional sticky action bar. */
export function FormShell({ children, onSubmit, footer, aside }: {
  children: ReactNode; onSubmit: (e: React.FormEvent) => void; footer?: ReactNode; aside?: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="okas-form-shell">
      <div className="okas-form-main">
        {children}
        {footer && <div className="okas-form-footer">{footer}</div>}
      </div>
      {aside && <aside className="okas-form-aside">{aside}</aside>}
    </form>
  );
}

export function FormNote({ tone, children }: { tone?: "good" | "warn" | "danger"; children: ReactNode }) {
  return <div className="okas-note" data-tone={tone}>{children}</div>;
}
