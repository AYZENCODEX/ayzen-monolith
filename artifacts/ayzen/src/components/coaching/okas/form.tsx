import { useState, type KeyboardEvent, type ReactNode } from "react";
import { X } from "lucide-react";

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
