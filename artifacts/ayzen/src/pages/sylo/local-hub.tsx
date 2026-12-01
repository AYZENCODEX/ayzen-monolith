/**
 * pages/sylo/local-hub.tsx — Local accounts, laid out like Entity:
 *   /vault/local/{dashboard|credentials|info}          account list (grouped by platform logo)
 *   /vault/local/:id/dashboard                          Overview · PnL · Health
 *   /vault/local/:id/credentials[/account|/mail]        Main · Recovery  /  IMAP-SMTP configuration
 *   /vault/local/:id/info[/stats|/seller]               Followers, value & dates  /  Seller
 */
import { useEffect, useMemo, useState, useCallback, type ReactNode } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Search, Eye, EyeOff, Copy, Check, KeyRound, Mail, BarChart2, Store } from "lucide-react";
import { customFetch } from "@workspace/api-client-react";
import { InlineError, EmptyState, PageHeader } from "@/components/console";
import { useAuth } from "@/hooks/use-auth";
import { EntityPinGate } from "@/components/vault/entity-pin-gate";
import { HealthChecklistCard } from "@/components/vault/health-checklist";
import { LOCAL_ACCOUNT_HEALTH_CHECKS } from "@/config/columns/entity-view";
import { ValuePnlPanel } from "@/components/value-pnl-panel";
import { ValueEntryDialog, ValueEntryButton } from "@/components/value-entry-dialog";
import { ImapSmtpForm, type EmailAccount } from "@/components/mail/imap-smtp-form";
import { CategoryLogo } from "@/components/sylo/category-logo";
import { SYLO_HOME } from "@/lib/sylo-routes";

export type LocalMode = "dashboard" | "credentials" | "info";

interface Acc {
  id: number; category: string; label: string | null; username: string | null; email: string | null; password: string | null;
  recovery_email: string | null; recovery_email_password: string | null; backup_codes: string | null; twofa: string | null; recovery_email_twofa: string | null;
  followers: string | null; account_worth: number; buy_price: number; account_create_date: string | null; account_buy_date: string | null;
  account_last_login_date: string | null; notes: string | null; status?: string | null;
  seller_name?: string | null; seller_connection?: string | null; seller_platform?: string | null; seller_price?: number | null;
  seller_date?: string | null; seller_social?: string | null; seller_phone?: string | null;
}

const META: Record<LocalMode, { title: string; blurb: string }> = {
  dashboard: { title: "Local dashboard", blurb: "Pick an account to see its overview, PnL and health." },
  credentials: { title: "Local credentials", blurb: "Pick an account to see its credentials, recovery and mail server." },
  info: { title: "Local info", blurb: "Pick an account to see its followers, value and seller." },
};
const nameOf = (a: Acc) => a.label || a.username || a.email || `Account #${a.id}`;
const day = (v?: string | null) => (v ? new Date(v).toISOString().slice(0, 10) : null);
const money = (v: unknown) => (v === null || v === undefined || v === "" ? null : `$${Number(v).toLocaleString()}`);
function age(from: string | null): string | null {
  if (!from) return null;
  const d = Math.floor((Date.now() - new Date(from).getTime()) / 86400000);
  if (d < 1) return "today";
  if (d < 60) return `${d}d`;
  if (d < 730) return `${Math.floor(d / 30)}mo`;
  return `${(d / 365).toFixed(1)}y`;
}

/* ── list ─────────────────────────────────────────────────────────────── */
export function LocalHub({ mode }: { mode: LocalMode }) {
  const m = META[mode];
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const query = useQuery({ queryKey: ["sylo", "local-hub"], queryFn: () => customFetch<Acc[]>("/api/local-accounts") });
  const rows = useMemo(() => (Array.isArray(query.data) ? query.data : []), [query.data]);
  const cats = useMemo(() => {
    const c = new Map<string, number>();
    rows.forEach((r) => c.set(r.category, (c.get(r.category) ?? 0) + 1));
    return Array.from(c.entries()).sort((a, b) => b[1] - a[1]);
  }, [rows]);
  const needle = q.trim().toLowerCase();
  const shown = rows.filter((r) => (cat === "all" || r.category === cat) && (!needle || `${nameOf(r)} ${r.username ?? ""} ${r.email ?? ""} ${r.category}`.toLowerCase().includes(needle)));

  return (
    <div className="space-y-6 page-enter">
      <PageHeader eyebrow="Local accounts" title={m.title} description={m.blurb}
        actions={<Link href="/vault/account/local/new" className="btn p">+ Add account</Link>}
        breadcrumbs={[{ label: "Sylo", href: SYLO_HOME }, { label: "Local accounts" }, { label: mode[0].toUpperCase() + mode.slice(1) }]} />
      <div className="card">
        {cats.length > 0 && (
          <div className="tool" style={{ gap: 8, overflowX: "auto", flexWrap: "nowrap" }} role="tablist" aria-label="Platform">
            <button type="button" className={`chip ${cat === "all" ? "on" : ""}`} onClick={() => setCat("all")}>All <em style={{ opacity: 0.6, marginLeft: 4 }}>{rows.length}</em></button>
            {cats.map(([c, n]) => (
              <button key={c} type="button" className={`chip ${cat === c ? "on" : ""}`} onClick={() => setCat(c)} style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
                <CategoryLogo category={c} size={18} />{c}<em style={{ opacity: 0.6 }}>{n}</em>
              </button>
            ))}
          </div>
        )}
        <div className="tool">
          <label className="in" style={{ flex: 1, minWidth: 180 }}>
            <Search size={14} aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an account…" aria-label="Find account" />
          </label>
        </div>
        {query.isPending && <div className="row" style={{ padding: "14px 18px" }} role="status"><div className="g"><b>Loading…</b></div></div>}
        {!query.isPending && query.error ? <InlineError error={query.error} onRetry={() => void query.refetch()} /> : null}
        {!query.isPending && !query.error && shown.length === 0 && (
          <EmptyState icon={Search} title={needle || cat !== "all" ? "No matches" : "No local accounts yet"} description={needle || cat !== "all" ? "Try a different search or platform." : "Add your first account to see it here."} />
        )}
        {shown.map((r) => (
          <Link key={r.id} href={`/vault/local/${r.id}/${mode}`} className="row go" style={{ padding: "12px 18px", gap: 14 }}>
            <CategoryLogo category={r.category} size={40} />
            <div className="g"><b>{nameOf(r)}</b><span>{[r.category, r.username && r.username !== nameOf(r) ? r.username : r.email].filter(Boolean).join(" · ")}</span></div>
            {r.status === "banned" && <span className="pill warn">Banned</span>}
            {mode === "dashboard" && Number(r.account_worth) > 0 && <span className="pill">{money(r.account_worth)}</span>}
          </Link>
        ))}
      </div>
    </div>
  );
}

/* ── detail pieces ────────────────────────────────────────────────────── */
function Row({ label, value, secret }: { label: string; value?: string | null; secret?: boolean }) {
  const [shown, setShown] = useState(!secret);
  const [copied, setCopied] = useState(false);
  const copy = async () => { if (!value) return; await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  return (
    <div className="flex items-center gap-3 py-3 border-b border-border/20 last:border-0">
      <span className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-wider w-28 flex-shrink-0">{label}</span>
      <span className={`flex-1 font-mono text-xs break-all ${value ? (shown ? "text-foreground/90" : "text-muted-foreground/50") : "text-muted-foreground/30 italic"}`}>
        {value ? (shown ? value : "•".repeat(Math.min(value.length, 14))) : "Not set"}
      </span>
      {value && secret && <button onClick={() => setShown((s) => !s)} className="p-1 text-muted-foreground/40 hover:text-primary" aria-label={shown ? "Hide" : "Reveal"}>{shown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button>}
      {value && <button onClick={() => void copy()} className={`p-1 ${copied ? "text-emerald-400" : "text-muted-foreground/40 hover:text-primary"}`} aria-label="Copy">{copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}</button>}
    </div>
  );
}
function Panel({ title, tint = "text-primary", right, children }: { title: string; tint?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="bg-card border border-card-border rounded-2xl overflow-hidden">
      <div className={`px-4 py-3 border-b border-border/30 font-mono text-xs font-bold uppercase tracking-widest flex items-center justify-between gap-2 ${tint}`}><span>{title}</span>{right}</div>
      <div className="px-4 py-1">{children}</div>
    </div>
  );
}
function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-card-border bg-card px-4 py-3.5">
      <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground/50">{label}</p>
      <p className={`font-mono text-xl font-bold mt-1 ${tone ?? "text-foreground"}`}>{value}</p>
    </div>
  );
}
function Tile({ href, icon: Icon, tint, title, sub, hint }: { href: string; icon: React.ElementType; tint: string; title: string; sub?: string | null; hint: string }) {
  return (
    <Link href={href} className="group flex items-center gap-3.5 rounded-2xl border border-card-border bg-card px-4 py-4 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_8px_24px_-12px_var(--primary)]">
      <span className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border ${tint}`}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <b className="block font-mono text-sm tracking-tight">{title}</b>
        <span className={`block truncate font-mono text-[11px] ${sub ? "text-foreground/70" : "text-muted-foreground/45 italic"}`}>{sub || "Not added"}</span>
        <span className="block font-mono text-[9px] uppercase tracking-wider text-muted-foreground/40 mt-0.5">{hint}</span>
      </span>
      <span className="text-lg text-muted-foreground/30 group-hover:text-primary">›</span>
    </Link>
  );
}
function Seg<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1.5" role="tablist">
      {items.map((i) => (
        <button key={i.id} type="button" role="tab" aria-selected={value === i.id} onClick={() => onChange(i.id)}
          className={`px-3.5 py-1.5 rounded-full font-mono text-[11px] border transition-all ${value === i.id ? "border-primary/50 bg-primary/15 text-primary font-bold" : "border-border/40 text-muted-foreground/60 hover:text-foreground"}`}>
          {i.label}
        </button>
      ))}
    </div>
  );
}

/* ── detail ───────────────────────────────────────────────────────────── */
export function LocalView({ view }: { view: LocalMode }) {
  return <EntityPinGate><LocalViewInner view={view} /></EntityPinGate>;
}

function LocalViewInner({ view }: { view: LocalMode }) {
  const { id = "", acct } = useParams<{ id: string; acct?: string }>();
  const [, go] = useLocation();
  const { token } = useAuth() as any;
  const q = useQuery({ queryKey: ["sylo", "local-hub", "one", id], queryFn: () => customFetch<Acc>(`/api/local-accounts/${encodeURIComponent(id)}`) });
  const [dtab, setDtab] = useState<"overview" | "pnl" | "health">("overview");
  const [sub, setSub] = useState<"main" | "recovery">("main");
  const [valueOpen, setValueOpen] = useState(false);
  const [mailAccts, setMailAccts] = useState<EmailAccount[]>([]);
  const [mailLoading, setMailLoading] = useState(false);
  const mailPage = view === "credentials" && acct === "mail";
  const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
  const loadMail = useCallback(async () => {
    setMailLoading(true);
    try { const r = await fetch(`${BASE}/api/email-accounts`, { headers: { Authorization: `Bearer ${token}` } }); if (r.ok) setMailAccts(await r.json()); } catch { /* ignore */ } finally { setMailLoading(false); }
  }, [BASE, token]);
  useEffect(() => { if (mailPage) void loadMail(); }, [mailPage, loadMail]);

  const back = `/vault/local/${view}`;
  if (q.isPending) return <div className="stack" role="status"><Link href={back} className="back">‹ Local accounts</Link><div className="card"><div className="body">Loading…</div></div></div>;
  if (q.error || !q.data) return <div className="stack"><Link href={back} className="back">‹ Local accounts</Link><InlineError error={q.error} onRetry={() => void q.refetch()} /></div>;
  const a = q.data;
  const worth = Number(a.account_worth) || 0, buy = Number(a.buy_price) || 0;
  const roi = buy > 0 ? ((worth - buy) / buy) * 100 : null;
  const base = `/vault/local/${a.id}/${view}`;
  const crumb = acct ? `‹ ${view === "credentials" ? "Credentials" : "Info"}` : "‹ Local accounts";
  const crumbHref = acct ? base : back;
  const eyebrow = `${a.category} · ${view[0].toUpperCase() + view.slice(1)}`;

  const body = (() => {
    if (view === "dashboard") return (
      <div className="space-y-4">
        <Seg items={[{ id: "overview", label: "Overview" }, { id: "pnl", label: "PnL" }, { id: "health", label: "Health" }]} value={dtab} onChange={setDtab} />
        {dtab === "overview" && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Worth" value={money(worth) ?? "$0"} tone="text-amber-400" />
              <Stat label="Buy price" value={money(buy) ?? "$0"} tone="text-cyan-400" />
              <Stat label="ROI" value={roi === null ? "—" : `${roi >= 0 ? "+" : ""}${roi.toFixed(1)}%`} tone={roi === null ? undefined : roi >= 0 ? "text-emerald-400" : "text-red-400"} />
              <Stat label="Followers" value={a.followers || "—"} />
              <Stat label="Age" value={age(a.account_create_date) ?? "—"} />
              <Stat label="Owned for" value={age(a.account_buy_date) ?? "—"} />
            </div>
            <div className="flex justify-end"><ValueEntryButton onClick={() => setValueOpen(true)} /></div>
          </>
        )}
        {dtab === "pnl" && <ValuePnlPanel compact sourceType="local" sourceId={a.id} />}
        {dtab === "health" && <HealthChecklistCard title="Local Account Health" checks={LOCAL_ACCOUNT_HEALTH_CHECKS} entry={a} />}
        <ValueEntryDialog open={valueOpen} onOpenChange={setValueOpen} sourceType="local" sourceId={a.id} title={nameOf(a)}
          targets={[{ value: "account", label: "Local account", currentValue: worth, currentBuyValue: buy }]} onSaved={() => void q.refetch()} />
      </div>
    );

    if (view === "credentials") {
      if (!acct) return (
        <div className="grid gap-3 sm:grid-cols-2">
          <Tile href={`${base}/account`} icon={KeyRound} tint="text-primary bg-primary/10 border-primary/25" title={`${a.category} account`} sub={a.username || a.email} hint="Main · Recovery" />
          <Tile href={`${base}/mail`} icon={Mail} tint="text-cyan-400 bg-cyan-400/10 border-cyan-400/25" title="Mail server" sub={a.email} hint="IMAP / SMTP configuration" />
        </div>
      );
      if (acct === "mail") return (
        <Panel title="Mail server · IMAP / SMTP" tint="text-cyan-400">
          {!a.email ? <p className="font-mono text-xs text-muted-foreground py-4 text-center">No email on this account yet. Add it from Edit, then configure the server here.</p>
            : mailLoading && mailAccts.length === 0 ? <p className="font-mono text-xs py-6 text-center" role="status">Loading…</p>
            : (
              <div className="py-3 space-y-3">
                <p className="font-mono text-[11px] text-muted-foreground/60">Mail server for <b className="text-foreground/80">{a.email}</b></p>
                <ImapSmtpForm emailAddress={a.email} existingAccount={mailAccts.find((x) => x.emailAddress === a.email) ?? null} token={token} onSaved={() => void loadMail()} onDeleted={() => void loadMail()} />
              </div>
            )}
        </Panel>
      );
      return (
        <div className="space-y-3">
          <Seg items={[{ id: "main", label: "Main" }, { id: "recovery", label: "Recovery" }]} value={sub} onChange={setSub} />
          {sub === "main" ? (
            <Panel title={`${a.category} · Main`}>
              <Row label="Username" value={a.username} secret /><Row label="Email" value={a.email} secret /><Row label="Password" value={a.password} secret /><Row label="2FA" value={a.twofa} secret />
            </Panel>
          ) : (
            <Panel title={`${a.category} · Recovery`}>
              <Row label="Rec. email" value={a.recovery_email} secret /><Row label="Rec. pass" value={a.recovery_email_password} secret /><Row label="Rec. 2FA" value={a.recovery_email_twofa} secret /><Row label="Backup codes" value={a.backup_codes} secret />
            </Panel>
          )}
        </div>
      );
    }

    // info
    if (!acct) return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Tile href={`${base}/stats`} icon={BarChart2} tint="text-amber-400 bg-amber-400/10 border-amber-400/25" title="Followers & value" sub={[a.followers && `${a.followers} followers`, money(worth)].filter(Boolean).join(" · ") || null} hint="Dates, followers, worth" />
        <Tile href={`${base}/seller`} icon={Store} tint="text-orange-400 bg-orange-400/10 border-orange-400/25" title="Seller" sub={a.seller_name} hint="Who sold it and where" />
      </div>
    );
    if (acct === "seller") return (
      <Panel title="Seller" tint="text-amber-400" right={<Link href={`/vault/account/local/${a.id}/edit`} className="btn sm">Edit</Link>}>
        <Row label="Seller name" value={a.seller_name} /><Row label="Connection" value={a.seller_connection} /><Row label="Platform" value={a.seller_platform} />
        <Row label="Price" value={money(a.seller_price)} /><Row label="Date purchased" value={day(a.seller_date)} />
        <Row label="Social / link" value={a.seller_social} /><Row label="Phone" value={a.seller_phone} />
      </Panel>
    );
    return (
      <Panel title="Followers & value" tint="text-amber-400">
        <Row label="Followers" value={a.followers} /><Row label="Worth" value={money(worth)} /><Row label="Buy price" value={money(buy)} />
        <Row label="Created" value={day(a.account_create_date)} /><Row label="Bought" value={day(a.account_buy_date)} /><Row label="Last login" value={day(a.account_last_login_date)} />
      </Panel>
    );
  })();

  return (
    <div className="space-y-5 page-enter max-w-3xl mx-auto">
      <Link href={crumbHref} className="back">{crumb}</Link>
      <div className="mhead">
        <span className="mico" style={{ background: "transparent", border: 0 }}><CategoryLogo category={a.category} size={52} /></span>
        <div className="g">
          <div className="eb">{eyebrow}</div>
          <h1>{nameOf(a)}</h1>
          <div className="mmeta">{a.status === "banned" ? <span className="pill bad">Banned</span> : <span className="pill ok">Active</span>}<span>{a.username || a.email || ""}</span></div>
        </div>
      </div>
      {body}
      {!acct && view !== "dashboard" && (
        <div className="flex gap-2"><button type="button" className="btn" onClick={() => go(`/vault/local/${a.id}/manage`)}>Open full page</button></div>
      )}
    </div>
  );
}

export const LocalHubDashboard = () => <LocalHub mode="dashboard" />;
export const LocalHubCredentials = () => <LocalHub mode="credentials" />;
export const LocalHubInfo = () => <LocalHub mode="info" />;
export const LocalViewDashboard = () => <LocalView view="dashboard" />;
export const LocalViewCredentials = () => <LocalView view="credentials" />;
export const LocalViewInfo = () => <LocalView view="info" />;
