/**
 * pages/sylo/entry-detail.tsx — shared full-page detail for Local and KYC entries.
 * Layout follows the approved prototype: head + KPIs, then stacked cards
 * (credentials with Reveal, stats, dates, extras) and a danger zone.
 * The legacy page with mail / 2FA / edit tooling stays at …/manage.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Back, Card, Kpis } from "./credit-ui";
import { ManageHeader } from "@/components/sylo/manage-ui";
import { Pencil, Wrench, Trash2, Sparkles } from "lucide-react";
import { ReceiptLinkDialog } from "@/components/receipt-link-dialog";
import type { ReceiptLink } from "@/lib/receipt-api";
import { generateTOTP } from "@/lib/totp";

export interface DetailRow { label: string; value: ReactNode; secret?: boolean; totp?: boolean }
/** `group` puts the card on its own tab (default "Details"). */
export interface DetailSection { title: string; note?: ReactNode; rows: DetailRow[]; group?: string }
const isTotp = (r: DetailRow) => typeof r.value === "string" && (r.totp ?? (!!r.secret && /2fa|otp/i.test(r.label) && !/backup/i.test(r.label)));
const has = (r: DetailRow) => r.value !== null && r.value !== undefined && r.value !== "";

/** Pull the base32 secret out of a raw secret or an otpauth:// URI. */
const secretOf = (v: string) => { const m = /secret=([^&\s]+)/i.exec(v); return (m ? m[1] : v).replace(/\s+/g, ""); };

export function Copy({ value }: { value: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="cpy" aria-label="Copy" onClick={() => {
      try { void navigator.clipboard.writeText(value).then(() => { setOk(true); setTimeout(() => setOk(false), 1200); }); } catch { /* clipboard blocked */ }
    }}>{ok ? "Copied" : "Copy"}</button>
  );
}

/** Live 6-digit code from a stored 2FA secret, refreshed every 30s with a countdown. */
export function Totp({ secret }: { secret: string }) {
  const [code, setCode] = useState("------");
  const [left, setLeft] = useState(30);
  useEffect(() => {
    let dead = false;
    const sec = secretOf(secret);
    const tick = async () => {
      setLeft(30 - (Math.floor(Date.now() / 1000) % 30));
      const c = await generateTOTP(sec);
      if (!dead) setCode(c);
    };
    void tick();
    const t = setInterval(() => void tick(), 1000);
    return () => { dead = true; clearInterval(t); };
  }, [secret]);
  const bad = code === "------";
  return (
    <span className="totp">
      <b className="mono" aria-live="off">{bad ? "Invalid secret" : `${code.slice(0, 3)} ${code.slice(3)}`}</b>
      {!bad && <><i className="ring" style={{ ["--p" as string]: `${(left / 30) * 100}%` }} aria-hidden /><small className="mono">{left}s</small><Copy value={code} /></>}
    </span>
  );
}

function RowView({ r }: { r: DetailRow }) {
  const str = typeof r.value === "string" ? r.value : null;
  return (
    <div className="row drow">
      <span className="dl">{r.label}</span>
      <div className="g">
        {str && isTotp(r) ? <Totp secret={str} />
          : r.secret && str ? <><Reveal value={str} /> <Copy value={str} /></>
          : <><span className="mono" style={{ color: "var(--tx)", overflowWrap: "anywhere" }}>{r.value}</span>{str && <> <Copy value={str} /></>}</>}
      </div>
    </div>
  );
}

/** Opening one record costs credit (admin-priced). When the balance is too low, say so plainly and link to the store. */
export function isOutOfCredits(e: unknown): boolean {
  return !!e && typeof e === "object" && (e as { status?: number }).status === 402;
}
export function OutOfCredits({ backHref, backLabel }: { backHref: string; backLabel: string }) {
  return (
    <div className="stack">
      <Back href={backHref} label={backLabel} />
      <div className="card"><div className="body" role="alert">
        <b>Out of credits</b>
        <p style={{ color: "var(--mu)", margin: "6px 0 14px" }}>Opening a record uses 1 credit and your balance is too low. Add credit to keep going.</p>
        <Link href="/vault/credit" className="btn p">Add credit</Link>
      </div></div>
    </div>
  );
}

export function Reveal({ value }: { value: string }) {
  const [on, setOn] = useState(false);
  return (
    <>
      <span className="mono">{on ? value : "••••••••••"}</span>{" "}
      <button type="button" className="reveal" onClick={() => setOn((v) => !v)}
        style={{ background: "none", border: 0, color: "var(--ac)", font: "500 10px var(--mono)", letterSpacing: ".08em", textTransform: "uppercase", cursor: "pointer" }}>
        {on ? "Hide" : "Reveal"}
      </button>
    </>
  );
}

export function EntryDetail(props: {
  backHref: string; backLabel: string; eyebrow: string; title: string; sub?: string;
  badge?: ReactNode; manageHref: string; editHref?: string; manageLabel?: string; kpis: [string, ReactNode, ReactNode?][];
  sections: DetailSection[]; extra?: ReactNode; extraLabel?: string; quick?: DetailRow[];
  onDelete: () => void; deleting: boolean; deleteError?: string | null; tone?: string;
  /** Three-tab mode (Dashboard / Credentials / Info): `dashboard` is the Dashboard tab body. */
  dashboard?: ReactNode;
  /** Deep-linkable tabs: pages live at `${viewBase}/dashboard|credentials|info`. */
  viewBase?: string;
  /** Adds a Receipt button + share dialog. */
  receipt?: { api: { create: (id: number) => Promise<ReceiptLink>; revoke: (id: number) => Promise<unknown>; getPublic: (t: string) => Promise<unknown>; publicPdfUrl: (t: string) => string }; id: number; label: string; title: string };
}) {
  const three = props.dashboard !== undefined;
  const [confirm, setConfirm] = useState(false);
  const [path] = useLocation();
  const urlTab = props.viewBase ? ({ dashboard: "Dashboard", credentials: "Credentials", info: "Info" } as Record<string, string>)[path.split("/").pop() ?? ""] : undefined;
  const [tabState, setTab] = useState(three ? "Dashboard" : "Quick");
  const tab = urlTab ?? tabState;
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [, go] = useLocation();
  const sections = props.sections.map((s) => ({ ...s, rows: s.rows.filter(has) })).filter((s) => s.rows.length);
  const groups = Array.from(new Set(sections.map((s) => s.group ?? "Details")));
  const all = sections.flatMap((s) => s.rows);
  const quick = props.quick?.filter(has) ?? [...all.filter((r) => !r.secret).slice(0, 5), ...all.filter(isTotp)];
  const tabs = three ? ["Dashboard", "Credentials", "Info"] : ["Quick", ...groups, "Manage"];
  const cur = tabs.includes(tab) ? tab : tabs[0];
  const credSections = sections.filter((s) => s.group === "Credentials");
  const infoSections = sections.filter((s) => s.group !== "Credentials");
  const dangerCard = (
    <Card title="Danger zone" flush>
      <div className="row" style={{ padding: "14px 18px" }}>
        <div className="g"><b>Delete this entry</b><span>{confirm ? "This cannot be undone. Press again to confirm." : "Removes it from your vault."}</span></div>
        <button type="button" className="btn" disabled={props.deleting}
          onClick={() => (confirm ? props.onDelete() : setConfirm(true))}>
          {props.deleting ? "Deleting…" : confirm ? "Confirm delete" : "Delete"}
        </button>
      </div>
      {props.deleteError && <div className="note" role="alert" style={{ margin: "0 18px 14px" }}>{props.deleteError}</div>}
    </Card>
  );
  return (
    <div className={`stack ${props.tone ?? "t-patina"}`}>
      <ManageHeader
        backHref={props.backHref} backLabel={props.backLabel} eyebrow={props.eyebrow} title={props.title}
        badges={props.badge} meta={props.sub ? <span>{props.sub}</span> : undefined}
        primary={[
          ...(props.receipt ? [{ label: "Receipt", icon: Sparkles, onClick: () => setReceiptOpen(true) }] : []),
          ...(props.editHref ? [{ label: "Edit", icon: Pencil, onClick: () => { go(props.editHref!); } }] : []),
          { label: props.manageLabel ?? "Manage", icon: Wrench, onClick: () => { go(props.manageHref); } },
        ]}
        groups={[{ title: "Danger", items: [{ label: "Delete…", hint: "Opens the Manage tab to confirm", icon: Trash2, tone: "danger", onClick: () => { setTab(three ? "Info" : "Manage"); setConfirm(true); } }] }]}
      />

      <div className="gtabs" role="tablist" aria-label="Record sections">
        {tabs.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={cur === t} className={`gtab ${cur === t ? "on" : ""}`} onClick={() => { setTab(t); if (props.viewBase && three) go(`${props.viewBase}/${t.toLowerCase()}`); }}>{t === "Manage" && props.extraLabel ? props.extraLabel : t}</button>
        ))}
      </div>

      {three && cur === "Dashboard" && (<><Kpis items={props.kpis} />{props.dashboard}</>)}

      {three && cur === "Credentials" && (
        <>
          {quick.some(isTotp) && (
            <section className="card mb"><header><h3>Live 2FA</h3><span>refreshes every 30s</span></header>
              <div className="body codes">
                {quick.filter(isTotp).map((r) => (
                  <div className="codecard" key={r.label}><span className="dl">{r.label}</span><Totp secret={String(r.value)} /></div>
                ))}
              </div>
            </section>
          )}
          <div className="dgrid">{credSections.map((s) => <Card key={s.title} title={s.title} note={s.note} flush>{s.rows.map((r) => <RowView key={r.label} r={r} />)}</Card>)}</div>
          {credSections.length === 0 && <Card title="Credentials"><span style={{ color: "var(--mu)" }}>No credentials saved yet. Use Edit to add them.</span></Card>}
        </>
      )}

      {three && cur === "Info" && (
        <>
          <div className="dgrid">{infoSections.map((s) => <Card key={s.title} title={s.title} note={s.note} flush>{s.rows.map((r) => <RowView key={r.label} r={r} />)}</Card>)}</div>
          {props.extra}
          {dangerCard}
        </>
      )}

      {!three && cur === "Quick" && (
        <>
          <Kpis items={props.kpis} />
          {quick.some(isTotp) && (
            <section className="card mb"><header><h3>Live 2FA</h3><span>refreshes every 30s</span></header>
              <div className="body codes">
                {quick.filter(isTotp).map((r) => (
                  <div className="codecard" key={r.label}><span className="dl">{r.label}</span><Totp secret={String(r.value)} /></div>
                ))}
              </div>
            </section>
          )}
          {quick.some((r) => !isTotp(r)) && <Card title="At a glance" note="quick view" flush>{quick.filter((r) => !isTotp(r)).map((r) => <RowView key={r.label} r={r} />)}</Card>}
          {quick.length === 0 && <Card title="At a glance"><span style={{ color: "var(--mu)" }}>Nothing filled in yet. Use Edit to add details.</span></Card>}
        </>
      )}

      {!three && groups.includes(cur) && sections.filter((s) => (s.group ?? "Details") === cur).map((s) => (
        <Card key={s.title} title={s.title} note={s.note} flush>{s.rows.map((r) => <RowView key={r.label} r={r} />)}</Card>
      ))}

      {!three && cur === "Manage" && (
        <>
          {props.extra}
          {dangerCard}
        </>
      )}

      {props.receipt && (
        <ReceiptLinkDialog open={receiptOpen} onOpenChange={setReceiptOpen} itemId={props.receipt.id} itemLabel={props.receipt.label} api={props.receipt.api} title={props.receipt.title} />
      )}
    </div>
  );
}

export const money = (n: number | null | undefined) => (n === null || n === undefined ? null : `$${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`);
export const day = (s: string | null | undefined) => (s ? new Date(s).toISOString().slice(0, 10) : null);
export function roi(worth: number | null | undefined, buy: number | null | undefined) {
  if (!buy || worth === null || worth === undefined) return null;
  const v = ((worth - buy) / buy) * 100;
  return `${v >= 0 ? "+" : ""}${v.toFixed(0)}%`;
}
