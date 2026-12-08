import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { Link } from "wouter";
import { Compass, Copy, Home, LifeBuoy, LockKeyhole, PauseCircle, RefreshCw, ServerCrash, TimerReset, TriangleAlert, WifiOff, type LucideIcon } from "lucide-react";
import { OkassMark } from "@/components/coaching/okas/logo";

/**
 * Dedicated OKAS loading and error screens.
 *
 * Everything under /coaching uses these instead of the generic AYZEN ones, so a teacher mid-class sees okass branding,
 * plain wording, one obvious next step, and a short reference code they can quote to support.
 */

/* ------------------------------------------------------------------ loading */

export function OkasLoadingScreen({ label = "Opening your workspace", embedded = false }: { label?: string; embedded?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="okas" data-embedded={embedded ? "true" : undefined}>
      <div className="okas-screen" role="status" aria-live="polite" aria-busy="true">
        <div className="okas-loader" aria-hidden="true">
          <span className="okas-loader-ring" />
          <OkassMark size={44} />
        </div>
        <p className="okas-screen-title">{label}</p>
        <div className="okas-loader-lines" aria-hidden="true"><i /><i /><i /></div>
        {slow && (
          <div className="okas-screen-slow">
            <p className="okas-hint"><TimerReset size={13} aria-hidden /> This is taking longer than usual. Your data is safe.</p>
            <button type="button" className="okas-btn" data-size="sm" onClick={() => window.location.reload()}>
              <RefreshCw size={13} /> Reload
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ classification */

export type OkasErrorKind = "unauthorized" | "forbidden" | "not-found" | "paused" | "rate-limited" | "server" | "network" | "unknown";

interface Copy { title: string; message: string; retryable: boolean; code: string; icon: LucideIcon; tone: "warn" | "danger" | "info" | "muted" }

const COPY: Record<OkasErrorKind, Copy> = {
  unauthorized: { title: "Your session has ended", message: "Sign in again to carry on. Nothing you were working on has been lost.", retryable: false, code: "401", icon: LockKeyhole, tone: "warn" },
  forbidden: { title: "This area is for the workspace owner", message: "Your role does not include this page. Ask the owner if you need access.", retryable: false, code: "403", icon: LockKeyhole, tone: "warn" },
  "not-found": { title: "We could not find that page", message: "The link may be old or mistyped. Your batches, students and fees are all where you left them.", retryable: false, code: "404", icon: Compass, tone: "info" },
  paused: { title: "This workspace is paused", message: "Viewing still works, but changes are switched off until it is reactivated. Contact support to resume.", retryable: false, code: "PAUSED", icon: PauseCircle, tone: "warn" },
  "rate-limited": { title: "Slow down a moment", message: "Too many requests in a short time. Wait a few seconds and try again.", retryable: true, code: "429", icon: TimerReset, tone: "warn" },
  server: { title: "Something went wrong on our side", message: "We did not change anything. Try again, and if it keeps happening send us the reference code below.", retryable: true, code: "500", icon: ServerCrash, tone: "danger" },
  network: { title: "Cannot reach okass", message: "Check your internet connection. Anything already saved is safe; try again when you are back online.", retryable: true, code: "OFFLINE", icon: WifiOff, tone: "muted" },
  unknown: { title: "Something went wrong", message: "An unexpected problem stopped this page. Try again, and contact support if it continues.", retryable: true, code: "ERR", icon: TriangleAlert, tone: "danger" },
};

/** Works for CoachingApiError (status/code), a fetch TypeError (offline) and anything else. */
export function classifyOkasError(error: unknown): { kind: OkasErrorKind; status?: number } {
  const e = error as { status?: unknown; code?: unknown } | null;
  const status = e && typeof e.status === "number" ? e.status : undefined;
  if (e && e.code === "WORKSPACE_PAUSED") return { kind: "paused", status };
  if (status === 401) return { kind: "unauthorized", status };
  if (status === 403) return { kind: "forbidden", status };
  if (status === 404) return { kind: "not-found", status };
  if (status === 429) return { kind: "rate-limited", status };
  if (status !== undefined && status >= 500) return { kind: "server", status };
  if (error instanceof TypeError) return { kind: "network" };
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { kind: "network" };
  return { kind: "unknown", status };
}

export function newReference(): string {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

/* ------------------------------------------------------------------ error screen */

export interface OkasErrorScreenProps {
  kind?: OkasErrorKind;
  /** Any thrown value; used to pick the kind when `kind` is not given. */
  error?: unknown;
  title?: string;
  message?: string;
  reference?: string | null;
  onRetry?: () => void;
  embedded?: boolean;
}

export function OkasErrorScreen({ kind, error, title, message, reference, onRetry, embedded = false }: OkasErrorScreenProps) {
  const k = kind ?? classifyOkasError(error).kind;
  const c = COPY[k];
  const Icon = c.icon;
  const [copied, setCopied] = useState(false);
  const showRef = (k === "server" || k === "unknown") && !!reference;

  const copyRef = async () => {
    try { await navigator.clipboard.writeText(reference ?? ""); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ }
  };

  return (
    <div className="okas" data-embedded={embedded ? "true" : undefined}>
      <div className="okas-screen" role="alert" data-tone={c.tone}>
        <div className="okas-screen-icon" aria-hidden="true"><Icon size={26} /></div>
        <p className="okas-screen-code">{c.code}</p>
        <h1 className="okas-screen-title">{title ?? c.title}</h1>
        <p className="okas-screen-msg">{message ?? c.message}</p>

        <div className="okas-screen-actions">
          {c.retryable && onRetry && (
            <button type="button" className="okas-btn" data-variant="primary" onClick={onRetry}><RefreshCw size={14} /> Try again</button>
          )}
          {k === "unauthorized" && <a className="okas-btn" data-variant="primary" href="/login">Sign in</a>}
          {k !== "unauthorized" && (
            <Link href="/coaching/console" className="okas-btn" data-variant={c.retryable && onRetry ? undefined : "primary"}><Home size={14} /> Back to console</Link>
          )}
          {(k === "server" || k === "unknown" || k === "paused") && (
            <Link href="/coaching/admin" className="okas-btn" data-variant="ghost"><LifeBuoy size={14} /> Contact support</Link>
          )}
        </div>

        {showRef && (
          <p className="okas-screen-ref">
            Reference <code>{reference}</code>
            <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" onClick={() => void copyRef()} aria-label="Copy reference code">
              <Copy size={12} /> {copied ? "Copied" : "Copy"}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

export const OkasNotFound = ({ embedded }: { embedded?: boolean }) => <OkasErrorScreen kind="not-found" embedded={embedded} />;
export const OkasForbidden = ({ embedded }: { embedded?: boolean }) => <OkasErrorScreen kind="forbidden" embedded={embedded} />;

/* ------------------------------------------------------------------ boundary */

interface BoundaryProps { children: ReactNode; resetKey?: string; embedded?: boolean }
interface BoundaryState { error: Error | null; reference: string | null }

/** Catches render crashes anywhere under /coaching. Resets when the route changes, so one bad page never traps the user. */
export class OkasErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, reference: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error, reference: newReference() };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[OKAS] render error ref=${this.state.reference}`, error, info.componentStack);
  }

  componentDidUpdate(prev: BoundaryProps) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null, reference: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { kind } = classifyOkasError(this.state.error);
    return (
      <OkasErrorScreen
        kind={kind === "unknown" || kind === "network" ? kind : "server"}
        reference={this.state.reference}
        embedded={this.props.embedded}
        onRetry={() => this.setState({ error: null, reference: null })}
      />
    );
  }
}
