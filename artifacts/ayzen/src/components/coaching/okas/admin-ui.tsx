// components/coaching/okas/admin-ui.tsx - the primitives the /admin console is built
// from, ported from the approved v4 demo (okas-admin-hierarchy-v4).
//
// Kept deliberately dumb: no data fetching, no business rules. The palette lives in
// one place (styles/okas-admin.css, `.oax` tokens) so a screen can never drift from
// the demo by hardcoding a colour, and every number that reaches the screen is
// formatted here instead of at each call site.
import type { ReactNode } from "react";
import { Link } from "wouter";
import { AlertTriangle, ChevronRight, Inbox, Search } from "lucide-react";

/* ---------- formatting ---------- */

/** Indian digit grouping (1,84,500) - the reference demo's numbering, BDT is always INR-grouped. */
export function fmtInt(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "0";
  const neg = n < 0;
  const s = String(Math.abs(Math.round(n)));
  if (s.length <= 3) return (neg ? "-" : "") + s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${rest},${last3}`;
}

export function fmtBdt(n: number | null | undefined): string {
  return `${fmtInt(n)} BDT`;
}

export function fmtPct(n: number | null | undefined, digits = 0): string {
  if (n == null || !Number.isFinite(n)) return "n/a";
  return `${n.toFixed(digits)}%`;
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AV_TONES = ["", "tan", "char"] as const;

/** Stable avatar tint so the same person keeps the same chip colour between pages. */
export function avTone(seed: number | string): string {
  const s = String(seed);
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 997;
  return AV_TONES[h % AV_TONES.length];
}

export function prettyPhone(raw: string | null | undefined): string {
  const digits = (raw ?? "").replace(/[^\d+]/g, "");
  if (digits.startsWith("+880") && digits.length === 14) {
    const rest = digits.slice(4);
    return `+880 ${rest.slice(0, 4)}-${rest.slice(4)}`;
  }
  return raw || "no phone";
}

/** "12 Dec" / "12 Dec 2026" - the demo shows a short date everywhere. */
export function shortDate(iso: string | null | undefined, withYear = false): string {
  if (!iso) return "no date";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "no date";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "Asia/Dhaka",
  });
}

export function shortDateTime(iso: string | null | undefined): string {
  if (!iso) return "no date";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "no date";
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  });
}

export function todayLong(): string {
  return new Date().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });
}

/* ---------- atoms ---------- */

export function Av({ name, id, size, tone }: { name: string | null | undefined; id: number | string; size?: "sm" | "lg"; tone?: string }) {
  return (
    <span className="oax-av" data-size={size} data-tone={tone ?? avTone(id)} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function Chip({ children, tone = "mint" }: { children: ReactNode; tone?: "mint" | "tan" }) {
  return (
    <span className="oax-chip" data-tone={tone}>
      {children}
    </span>
  );
}

export type TagTone = "mint" | "tan" | "red" | "soft";

export function Tag({ children, tone = "soft", dot = false }: { children: ReactNode; tone?: TagTone; dot?: boolean }) {
  return (
    <span className="oax-tag" data-tone={tone}>
      {dot ? <i /> : null}
      {children}
    </span>
  );
}

/** Health tag: the demo never shows a bare red row, it names the state. */
export function StatusTag({ status }: { status: string | null | undefined }) {
  const s = (status ?? "").toLowerCase();
  if (s === "active") return <Tag tone="mint" dot>Active</Tag>;
  if (s === "inactive" || s === "left" || s === "dropped") return <Tag tone="red" dot>Inactive</Tag>;
  if (s === "paused" || s === "on_hold" || s === "hold") return <Tag tone="tan" dot>On hold</Tag>;
  return <Tag tone="soft" dot>{status || "unknown"}</Tag>;
}

/** Due cell: clear / amount, never a colour without a number. */
export function DueTag({ bdt }: { bdt: number | null | undefined }) {
  const v = bdt ?? 0;
  if (v <= 0) return <Tag tone="mint">clear</Tag>;
  return <Tag tone="tan">{fmtInt(v)}</Tag>;
}

export function Btn({
  children,
  href,
  onClick,
  variant,
  size,
  block,
  disabled,
  title,
  type = "button",
}: {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  variant?: "primary" | "ghost";
  size?: "sm";
  block?: boolean;
  disabled?: boolean;
  title?: string;
  type?: "button" | "submit";
}) {
  const props = {
    className: "oax-btn",
    "data-v": variant,
    "data-size": size,
    "data-block": block ? "true" : undefined,
    title,
  } as const;
  if (href) {
    return (
      <Link href={href} {...props}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled} {...props}>
      {children}
    </button>
  );
}

export function Spark({ values, width = 58, height = 20 }: { values: number[]; width?: number; height?: number }) {
  const pts = values.filter((v) => Number.isFinite(v));
  if (pts.length < 2) return null;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const step = width / (pts.length - 1);
  const d = pts
    .map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${(height - ((v - min) / span) * (height - 3) - 1.5).toFixed(1)}`)
    .join(" ");
  return (
    <svg className="oax-stat-spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={d} fill="none" stroke="#247a57" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
    </svg>
  );
}

export function Stat({
  label,
  value,
  unit,
  hint,
  delta,
  deltaTone,
  spark,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  delta?: string;
  deltaTone?: "up" | "down" | "warn";
  spark?: number[];
}) {
  return (
    <div className="oax-stat">
      <div className="oax-stat-label">{label}</div>
      <div className="oax-stat-value">
        {value}
        {unit ? <small>{unit}</small> : null}
      </div>
      {(hint || delta) && (
        <div className="oax-stat-hint">
          {delta ? <span className="oax-delta" data-tone={deltaTone ?? "up"}>{delta}</span> : null}
          {hint ? <span>{hint}</span> : null}
        </div>
      )}
      {spark ? <Spark values={spark} /> : null}
    </div>
  );
}

export function PageHead({
  title,
  chips,
  sub,
  actions,
}: {
  title: ReactNode;
  chips?: { text: string; tone?: "mint" | "tan" }[];
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="oax-ph">
      <div className="oax-ph-l">
        <div className="oax-h1row">
          <h1 className="oax-h1">{title}</h1>
          {(chips ?? []).map((c) => (
            <Chip key={c.text} tone={c.tone ?? "mint"}>
              {c.text}
            </Chip>
          ))}
        </div>
        {sub ? <div className="oax-sub">{sub}</div> : null}
      </div>
      {actions ? <div className="oax-actions">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  sub,
  actions,
  footer,
  children,
  pad = false,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  pad?: boolean;
}) {
  return (
    <section className="oax-card">
      {(title || actions) && (
        <div className="oax-card-hd">
          {title ? (
            <div className="oax-card-t">
              {title}
              {sub ? <small>{sub}</small> : null}
            </div>
          ) : null}
          {actions ? <div className="oax-actions">{actions}</div> : null}
        </div>
      )}
      <div className={pad ? "oax-card-bd" : undefined}>{children}</div>
      {footer ? <div className="oax-card-ft">{footer}</div> : null}
    </section>
  );
}

export function Meter({ pct, tone }: { pct: number; tone?: "tan" | "red" }) {
  const v = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  return (
    <div className="oax-bar" data-tone={tone} role="presentation">
      <i style={{ width: `${v}%` }} />
    </div>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  width,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  width?: number;
}) {
  return (
    <label className="oax-field">
      <Search size={13} />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        style={width ? { width } : undefined}
      />
    </label>
  );
}

export function Select({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  label: string;
}) {
  return (
    <select className="oax-select" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="oax-seg" role="group">
      {options.map((o) => (
        <button key={o.value} type="button" data-on={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="oax-empty">
      <span className="oax-empty-ic">
        <Inbox size={16} />
      </span>
      <div className="oax-empty-t">{title}</div>
      {children ? <div className="oax-empty-s">{children}</div> : null}
      {action ? <div style={{ marginTop: 8 }}>{action}</div> : null}
    </div>
  );
}

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div className="oax-card" aria-busy="true" aria-live="polite">
      <div className="oax-card-bd" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="oax-skel" style={{ height: 14, width: `${92 - i * 7}%` }} />
        ))}
      </div>
    </div>
  );
}

export function ErrorNote({ error, children, onRetry }: { error?: unknown; children?: ReactNode; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : null;
  return (
    <div className="oax-note" data-tone="red">
      <AlertTriangle size={14} style={{ flex: "0 0 auto", marginTop: 1 }} />
      <div style={{ flex: 1 }}>
        <b>{children ?? "Ei data ta asheni."}</b>
        {message ? <div style={{ marginTop: 2, opacity: 0.9 }}>{message}</div> : null}
      </div>
      {onRetry ? (
        <button type="button" className="oax-btn" data-size="sm" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  );
}

/** Detail pages keep a back link to their list, exactly like the demo breadcrumb. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="oax-link" style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 11.6, marginBottom: 8 }}>
      <ChevronRight size={12} style={{ transform: "rotate(180deg)" }} />
      {children}
    </Link>
  );
}

export function KV({ rows }: { rows: { k: string; v: ReactNode }[] }) {
  return (
    <dl className="oax-kv">
      {rows.map((r) => (
        <div key={r.k} style={{ display: "contents" }}>
          <dt>{r.k}</dt>
          <dd>{r.v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The demo's page footer. Figures are live, so it says live - never "sample demo data". */
export function FootLine({ right }: { right?: ReactNode }) {
  return (
    <div className="oax-foot">
      <span>
        Okass Owner Console · <b>live workspace data</b> · amounts in BDT · Asia/Dhaka
      </span>
      <span>{right ?? `v4 hierarchy · ${todayLong()}`}</span>
    </div>
  );
}
