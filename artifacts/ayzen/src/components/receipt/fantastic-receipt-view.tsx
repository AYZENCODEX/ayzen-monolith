/**
 * components/receipt/fantastic-receipt-view.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Shared enterprise invoice-style receipt for every public receipt page (Local Entity, Vault
 * Entity, Project P&L, Task, Vault category). Paper layout: brand + document title, meta block
 * (number, issue date, issuer, status), subject block, line-item table from `stats`, totals box
 * from the hero figure, notes and a verification footer. Print-ready (Print hides the toolbar).
 * The export name and props are unchanged so every receipt page picks it up as is.
 */
import { Download, Printer, ShieldCheck } from "lucide-react";

export interface FantasticStat {
  label: string;
  value: string;
  color?: string;
}

/** AYZ-VEN-000123 — mirrors the server's receiptNumber(). */
function docNumber(kicker: string, id: number | string): string {
  const code = kicker.replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase() || "RCP";
  const n = /^\d+$/.test(String(id)) ? String(id).padStart(6, "0") : String(id);
  return `AYZ-${code}-${n}`;
}

const PAPER_CSS = `
.rcpt{min-height:100vh;background:#eef0f3;padding:24px 12px;color:#111827;font-family:ui-sans-serif,-apple-system,"Segoe UI",Roboto,sans-serif}
.rcpt *{box-sizing:border-box}
.rcpt-bar{max-width:820px;margin:0 auto 14px;display:flex;justify-content:flex-end;gap:8px}
.rcpt-btn{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:500;padding:8px 14px;border-radius:6px;border:1px solid #cbd0d8;background:#fff;color:#111827;cursor:pointer;text-decoration:none}
.rcpt-btn:hover{background:#f3f4f6}
.rcpt-btn.pri{background:#111827;color:#fff;border-color:#111827}.rcpt-btn.pri:hover{background:#1f2937}
.rcpt-paper{max-width:820px;margin:0 auto;background:#fff;border-top:6px solid #111827;box-shadow:0 1px 3px rgba(0,0,0,.08),0 12px 32px -12px rgba(0,0,0,.18);padding:44px 48px 32px}
.rcpt-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:22px;border-bottom:1px solid #e5e7eb}
.rcpt-brand{font-weight:800;font-size:22px;letter-spacing:.18em}
.rcpt-kick{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#6b7280;margin-top:6px}
.rcpt-doc{font-weight:800;font-size:30px;letter-spacing:.22em;text-align:right}
.rcpt-grid{display:grid;grid-template-columns:1.2fr 1fr;gap:32px;margin-top:24px}
.rcpt-lab{font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:#6b7280;font-weight:600}
.rcpt-subj{font-size:19px;font-weight:700;margin-top:6px;overflow-wrap:anywhere}
.rcpt-sub{font-size:13px;color:#6b7280;margin-top:3px}
.rcpt-meta{display:grid;gap:8px;align-content:start}
.rcpt-meta div{display:flex;justify-content:space-between;gap:12px;font-size:13px}
.rcpt-meta b{font-weight:600;text-align:right;overflow-wrap:anywhere}
.rcpt-ok{display:inline-block;padding:1px 8px;border-radius:999px;background:#ecfdf5;color:#047857;font-size:11.5px;font-weight:600}
table.rcpt-t{width:100%;border-collapse:collapse;margin-top:30px;font-size:13.5px}
.rcpt-t th{background:#111827;color:#fff;text-align:left;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;padding:9px 14px}
.rcpt-t th:last-child,.rcpt-t td:last-child{text-align:right}
.rcpt-t td{padding:11px 14px;border-bottom:1px solid #e5e7eb;font-variant-numeric:tabular-nums}
.rcpt-t tr:nth-child(even) td{background:#f9fafb}
.rcpt-tot{display:flex;justify-content:flex-end;margin-top:22px}
.rcpt-box{min-width:300px;border:1px solid #111827;border-left-width:5px;padding:14px 18px}
.rcpt-hero{font-size:30px;font-weight:800;margin-top:4px;font-variant-numeric:tabular-nums}
.rcpt-notes{margin-top:26px;max-width:62%}
.rcpt-notes p{font-size:13.5px;line-height:1.55;margin:6px 0 0}
.rcpt-foot{margin-top:40px;padding-top:14px;border-top:1px solid #e5e7eb;display:flex;gap:8px;font-size:11px;line-height:1.55;color:#6b7280}
@media(max-width:640px){.rcpt-paper{padding:26px 18px}.rcpt-grid{grid-template-columns:1fr;gap:20px}.rcpt-top{flex-direction:column}.rcpt-doc{text-align:left;font-size:24px}.rcpt-notes{max-width:none}.rcpt-box{min-width:0;width:100%}}
@media print{.rcpt{background:#fff;padding:0}.rcpt-bar{display:none}.rcpt-paper{box-shadow:none;max-width:none;padding:24px 8px}.rcpt-t th,.rcpt-t tr:nth-child(even) td{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`;

export function FantasticReceiptView({
  kicker, title, subtitle,
  heroLabel, heroValue, heroPositive,
  stats, notes, receiptId, issuedBy, generatedAt, pdfUrl,
}: {
  kicker: string;
  title: string;
  subtitle?: string | null;
  avatarLetter?: string;
  heroLabel: string;
  heroValue: string;
  heroPositive?: boolean | null;
  stats: FantasticStat[];
  notes?: string | null;
  receiptId: number | string;
  issuedBy?: string | null;
  generatedAt: string;
  pdfUrl: string;
}) {
  const heroColor = heroPositive === true ? "#047857" : heroPositive === false ? "#b91c1c" : "#111827";
  const issued = new Date(generatedAt);
  const dateStr = Number.isNaN(+issued) ? "—" : issued.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
  const number = docNumber(kicker, receiptId);

  return (
    <div className="rcpt">
      <style>{PAPER_CSS}</style>
      <div className="rcpt-bar">
        <button type="button" className="rcpt-btn" onClick={() => window.print()}><Printer size={15} aria-hidden="true" /> Print</button>
        <a className="rcpt-btn pri" href={pdfUrl}><Download size={15} aria-hidden="true" /> Download PDF</a>
      </div>

      <article className="rcpt-paper" aria-label={`Receipt ${number}`}>
        <header className="rcpt-top">
          <div><div className="rcpt-brand">AYZEN</div><div className="rcpt-kick">{kicker}</div></div>
          <div className="rcpt-doc">RECEIPT</div>
        </header>

        <section className="rcpt-grid">
          <div>
            <div className="rcpt-lab">Subject</div>
            <div className="rcpt-subj">{title}</div>
            {subtitle && <div className="rcpt-sub">{subtitle}</div>}
          </div>
          <div className="rcpt-meta">
            <div><span className="rcpt-lab">Receipt no.</span><b>{number}</b></div>
            <div><span className="rcpt-lab">Issue date</span><b>{dateStr}</b></div>
            <div><span className="rcpt-lab">Issued by</span><b>{issuedBy || "AYZEN"}</b></div>
            <div><span className="rcpt-lab">Status</span><b><span className="rcpt-ok">Issued</span></b></div>
          </div>
        </section>

        <table className="rcpt-t">
          <thead><tr><th scope="col">Description</th><th scope="col">Details</th></tr></thead>
          <tbody>
            {stats.map((s, i) => (
              <tr key={i}><td>{s.label}</td><td style={{ fontWeight: 600, color: s.color ?? "#111827" }}>{s.value}</td></tr>
            ))}
          </tbody>
        </table>

        <div className="rcpt-tot">
          <div className="rcpt-box" style={{ borderLeftColor: heroColor }}>
            <div className="rcpt-lab">{heroLabel}</div>
            <div className="rcpt-hero" style={{ color: heroColor }}>{heroValue}</div>
          </div>
        </div>

        {notes && <div className="rcpt-notes"><div className="rcpt-lab">Notes</div><p>{notes}</p></div>}

        <footer className="rcpt-foot">
          <ShieldCheck size={14} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
          <p style={{ margin: 0 }}>
            System-generated by AYZEN · {number} · {issued.toLocaleString()}. This document is read-only; anyone holding the link can view it, and nothing else in the account is reachable from it.
          </p>
        </footer>
      </article>
    </div>
  );
}

export function FantasticReceiptLoading() {
  return (
    <div className="rcpt" style={{ display: "grid", placeItems: "center" }} role="status">
      <style>{PAPER_CSS}</style>
      <p style={{ fontSize: 13, color: "#6b7280" }}>Loading receipt…</p>
    </div>
  );
}

export function FantasticReceiptError({ message }: { message: string }) {
  return (
    <div className="rcpt" style={{ display: "grid", placeItems: "center" }}>
      <style>{PAPER_CSS}</style>
      <div className="rcpt-paper" style={{ maxWidth: 420, textAlign: "center" }} role="alert">
        <ShieldCheck size={28} aria-hidden="true" style={{ color: "#b91c1c", margin: "0 auto 10px" }} />
        <h1 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 8px" }}>Receipt unavailable</h1>
        <p style={{ fontSize: 13.5, color: "#b91c1c", margin: "0 0 16px" }}>{message}</p>
        <a href="/login" style={{ fontSize: 13, color: "#111827", textDecoration: "underline" }}>Go to AYZEN</a>
      </div>
    </div>
  );
}
