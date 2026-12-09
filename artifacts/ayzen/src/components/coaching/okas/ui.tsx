import type { ReactNode } from "react";
import { Link } from "wouter";

/** Small presentational primitives for the OKAS console. Styling lives in styles/okas.css. */

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Stable colour per person so the same student keeps the same avatar tint. */
export function avatarTone(id: number | string): string {
  const n = typeof id === "number" ? id : [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return String(n % 6);
}

export function Av({ name, id, size }: { name: string; id: number | string; size?: "sm" | "lg" }) {
  return (
    <span className="okas-avatar" data-tone={avatarTone(id)} data-size={size} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function Pill({ children, tone, dot }: { children: ReactNode; tone?: "good" | "warn" | "danger" | "violet" | "muted" | "info"; dot?: boolean }) {
  return (
    <span className="okas-pill" data-tone={tone}>
      {dot && <i className="okas-dotmark" />}
      {children}
    </span>
  );
}

export function Bar({ pct, tone }: { pct: number; tone?: "accent" | "warn" | "danger" | "violet" }) {
  const v = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  return (
    <span className="okas-bar" data-tone={tone} role="img" aria-label={`${Math.round(v)} percent`}>
      <i style={{ width: `${v}%` }} />
    </span>
  );
}

export function BarRow({ pct, tone, label }: { pct: number; tone?: "warn" | "danger" | "violet"; label?: string }) {
  return (
    <span className="okas-bar-row">
      <Bar pct={pct} tone={tone} />
      <span className="okas-bar-pct">{label ?? `${Math.round(pct)}%`}</span>
    </span>
  );
}

export function Ring({ pct, tone, size, label }: { pct: number; tone?: "warn"; size?: "sm"; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <span className="okas-ring" data-tone={tone} data-size={size} style={{ ["--pct" as string]: v }}>
      <span>{label ?? `${v}%`}</span>
    </span>
  );
}

export function Stat({
  label, value, hint, tone, right, href, icon,
}: { label: string; value: ReactNode; hint?: ReactNode; tone?: "accent" | "warn" | "danger" | "violet"; right?: ReactNode; href?: string; icon?: ReactNode }) {
  const body = (
    <>
      <div className="okas-stat-label">
        {icon && <span className="okas-stat-icon" aria-hidden="true">{icon}</span>}
        {label}
      </div>
      <div className="okas-stat-value" data-tone={tone}>{value}</div>
      {hint && <div className="okas-stat-hint">{hint}</div>}
      {right}
    </>
  );
  if (href) {
    return <Link href={href} className="okas-stat" data-tone={tone} style={{ display: "block" }}>{body}</Link>;
  }
  return <div className="okas-stat" data-tone={tone}>{body}</div>;
}

export function Card({
  title, sub, right, children, flush, className, tone,
}: { title?: ReactNode; sub?: ReactNode; right?: ReactNode; children?: ReactNode; flush?: boolean; className?: string;
  tone?: "warn" | "danger" | "good" | "info" }) {
  return (
    <section className={`okas-card ${className ?? ""}`} data-tone={tone} data-flush={flush ? "true" : undefined}>
      {(title || right) && (
        <div className="okas-card-head">
          <div style={{ minWidth: 0 }}>
            {title && <div className="okas-card-title">{title}</div>}
            {sub && <div className="okas-card-sub">{sub}</div>}
          </div>
          {right && <div className="okas-card-head-right">{right}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHead({
  eyebrow, title, sub, actions,
}: { eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="okas-pagehead">
      <div style={{ minWidth: 0 }}>
        {eyebrow && <div className="okas-eyebrow">{eyebrow}</div>}
        <h1 className="okas-h1">{title}</h1>
        {sub && <div className="okas-sub">{sub}</div>}
      </div>
      {actions && <div className="okas-actions">{actions}</div>}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="okas-empty">
      <b>{title}</b>
      {children && <span>{children}</span>}
      {action}
    </div>
  );
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="okas-skel" style={{ width: `${92 - i * 11}%` }} />
      ))}
    </div>
  );
}

function msgOf(error: unknown): string {
  if (!error) return "Something went wrong.";
  if (error instanceof Error) return error.message || "Something went wrong.";
  return String(error);
}

export function ErrorNote({ children, onRetry, error }: { children?: ReactNode; onRetry?: () => void; error?: unknown }) {
  return (
    <div className="okas-error" role="alert" style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <span>{children ?? msgOf(error)}</span>
      {onRetry && (
        <button type="button" className="okas-btn" data-size="sm" style={{ marginLeft: "auto" }} onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="okas-tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={value === t.key} className="okas-tab" data-active={value === t.key} onClick={() => onChange(t.key)}>
          {t.label}
          {t.count != null && <span style={{ marginLeft: 5, color: "var(--ok-muted)" }}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Seg({ options, value, onChange }: { options: { key: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="okas-seg">
      {options.map((o) => (
        <button key={o.key} type="button" data-active={value === o.key} onClick={() => onChange(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Compact SVG sparkline for the stat tiles. */
export function Spark({ values, width = 62, height = 22, tone = "accent" }: { values: number[]; width?: number; height?: number; tone?: "accent" | "warn" | "danger" }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const pts = values.map((v, i) => [ (i / (values.length - 1)) * width, height - ((v - min) / span) * (height - 3) - 1.5 ]);
  const d = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const stroke = tone === "warn" ? "var(--ok-warn)" : tone === "danger" ? "var(--ok-danger)" : "var(--ok-accent)";
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" style={{ overflow: "visible" }}>
      <path d={d} fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="1.9" fill={stroke} />
    </svg>
  );
}

export function dayMonth(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
}

export function weekdayLong(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
}

/** "+8801711284903" -> "01711 284 903" for display; keeps non-BD numbers untouched. */
export function prettyPhone(raw: string | null | undefined): string {
  if (!raw) return "No phone";
  const digits = raw.replace(/[^\d]/g, "");
  const local = digits.startsWith("880") ? `0${digits.slice(3)}` : digits;
  if (local.length === 11) return `${local.slice(0, 5)} ${local.slice(5, 8)} ${local.slice(8)}`;
  return raw;
}

export function relativeDays(days: number): string {
  if (days <= 0) return "due today";
  if (days === 1) return "1 day late";
  return `${days} days late`;
}

/** A responsive row of Stat cards. */
export function StatRow({ children, cols = 4 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  return <div className="okas-stats" data-cols={cols}>{children}</div>;
}
