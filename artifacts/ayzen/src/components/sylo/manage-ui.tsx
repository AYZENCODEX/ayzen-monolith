/**
 * manage-ui.tsx — shared frame for the full "manage" pages (Entity, Local, KYC).
 * One header with the record's identity, at most two primary buttons, and a single
 * "Actions" sheet that groups everything else (record, settings, danger). Tabs are a
 * horizontally scrollable pill row. Styling is the Sylo `.sx` set in styles/sylo-ui.css.
 */
import { useEffect, useState, type ElementType, type ReactNode } from "react";
import { Link } from "wouter";

export interface ManageAction {
  label: string; hint?: string; icon?: ElementType; onClick: () => void;
  tone?: "danger" | "ok"; disabled?: boolean; loading?: boolean;
}
export interface ManageActionGroup { title: string; items: ManageAction[] }

function Row({ a, done }: { a: ManageAction; done: () => void }) {
  const Icon = a.icon;
  return (
    <button type="button" className={`arow ${a.tone ?? ""}`} disabled={a.disabled || a.loading}
      onClick={() => { done(); a.onClick(); }}>
      {Icon && <Icon className="aico" aria-hidden />}
      <span className="g"><b>{a.loading ? `${a.label}…` : a.label}</b>{a.hint && <small>{a.hint}</small>}</span>
      <em aria-hidden>›</em>
    </button>
  );
}

export function ManageHeader(props: {
  backHref: string; backLabel: string; icon?: ElementType; eyebrow?: string; title: string;
  badges?: ReactNode; meta?: ReactNode; primary?: ManageAction[]; groups: ManageActionGroup[]; bare?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const Icon = props.icon;
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open]);
  return (
    <>
      <Link href={props.backHref} className="back">‹ {props.backLabel}</Link>
      <div className="mhead">
        {Icon && <span className="mico"><Icon aria-hidden /></span>}
        <div className="g">
          {props.eyebrow && <div className="eb">{props.eyebrow}</div>}
          <h1>{props.title}</h1>
          {(props.badges || props.meta) && <div className="mmeta">{props.badges}{props.meta}</div>}
        </div>
      </div>
      {!props.bare && <div className="mbar2">
        {props.primary?.map((a) => {
          const I = a.icon;
          return (
            <button key={a.label} type="button" className="btn p" disabled={a.disabled || a.loading} onClick={a.onClick}>
              {I && <I className="bico" aria-hidden />}{a.label}
            </button>
          );
        })}
        <button type="button" className="btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>Actions ⋯</button>
      </div>}
      {open && (
        <>
          <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Actions">
            {props.groups.filter((g) => g.items.length).map((g) => (
              <div key={g.title} className="agrp">
                <div className="agh">{g.title}</div>
                {g.items.map((a) => <Row key={a.label} a={a} done={() => setOpen(false)} />)}
              </div>
            ))}
            <button type="button" className="btn g" style={{ width: "100%", marginTop: 10 }} onClick={() => setOpen(false)}>Close</button>
          </div>
        </>
      )}
    </>
  );
}

export function ManageTabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; icon?: ElementType }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="gtabs sticky-tabs" role="tablist" aria-label="Sections">
      {tabs.map((t) => {
        const I = t.icon;
        return (
          <button key={t.id} type="button" role="tab" aria-selected={value === t.id} className={`gtab ${value === t.id ? "on" : ""}`} onClick={() => onChange(t.id)}>
            {I && <I className="bico" aria-hidden />}{t.label}
          </button>
        );
      })}
    </div>
  );
}
