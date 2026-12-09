import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Download, MessageCircle, Phone, Search, UserX, X } from "lucide-react";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill, Seg } from "@/components/coaching/okas/ui";
import { Sheet } from "@/components/coaching/okas/sheets";
import { waHref } from "@/lib/coaching-wa";
import { useGuardianDirectory, type GuardianRow } from "@/lib/okas-api";

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const REL: Record<string, string> = { father: "Father", mother: "Mother", other: "Guardian" };
const display = (g: GuardianRow) => g.name?.trim() || REL[g.relation] || "Guardian";

function exportCsv(rows: GuardianRow[]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [["Guardian", "Relation", "Phone", "WhatsApp", "Students", "Due (BDT)"].map(esc).join(",")];
  for (const g of rows) lines.push([display(g), REL[g.relation] ?? g.relation, g.phone, g.whatsappOptIn ? "yes" : "no", g.students.map((s) => s.fullName).join("; "), g.dueBdt].map(esc).join(","));
  const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = "guardians.csv"; a.click();
  URL.revokeObjectURL(url);
}

/**
 * Guardians, one card per guardian (not per student row).
 * Summary tiles, search and filters on top; tap a card for their children, dues and contact buttons.
 */
export default function Guardians() {
  const { data, isLoading, isError, refetch } = useGuardianDirectory();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "due" | "nowa">("all");
  const [open, setOpen] = useState<GuardianRow | null>(null);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.guardians ?? []).filter((g) => {
      if (filter === "due" && g.dueBdt <= 0) return false;
      if (filter === "nowa" && g.whatsappOptIn) return false;
      if (!term) return true;
      return [g.name ?? "", g.phone, ...g.students.map((s) => s.fullName)].join(" ").toLowerCase().includes(term);
    });
  }, [data, q, filter]);

  if (isLoading) return <Loading rows={4} />;
  if (isError || !data) return <ErrorNote onRetry={() => refetch()}>Could not load guardians.</ErrorNote>;
  const t = data.totals;

  return (
    <>
      <PageHead
        eyebrow="People"
        title="Guardians"
        sub="Who to call, who owes fees, and who still has no contact on file."
        actions={<button type="button" className="okas-btn" onClick={() => exportCsv(data.guardians)} disabled={data.guardians.length === 0}><Download size={14} /> Export</button>}
      />

      <div className="okas-qt-grid okas-360-kpis">
        <section className="okas-qt"><div className="okas-qt-k">Guardians</div><div className="okas-qt-v">{t.guardians}</div><div className="okas-qt-h">with a phone on file</div></section>
        <section className="okas-qt" data-tone={t.withDue ? "danger" : "good"}><div className="okas-qt-k">Fees due</div><div className="okas-qt-v">{t.withDue}</div><div className="okas-qt-h">guardians owe fees</div></section>
        <section className="okas-qt" data-tone={t.whatsappOff ? "warn" : "good"}><div className="okas-qt-k">No WhatsApp</div><div className="okas-qt-v">{t.whatsappOff}</div><div className="okas-qt-h">have not opted in</div></section>
        <section className="okas-qt" data-tone={t.withoutGuardian ? "warn" : "good"}><div className="okas-qt-k">Missing</div><div className="okas-qt-v">{t.withoutGuardian}</div><div className="okas-qt-h">students without a guardian</div></section>
      </div>

      <div className="okas-bd-top" style={{ marginTop: 12 }}>
        <form className="okas-search okas-bd-search" role="search" onSubmit={(e) => e.preventDefault()}>
          <Search size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search guardian, phone or student" aria-label="Search guardians" />
          {q && <button type="button" className="okas-icon-btn" aria-label="Clear" onClick={() => setQ("")}><X size={14} /></button>}
        </form>
      </div>
      <div className="okas-bd-meta" style={{ margin: "10px 0" }}>
        <span>{rows.length} guardian{rows.length === 1 ? "" : "s"}</span>
        <Seg options={[{ key: "all", label: "All" }, { key: "due", label: "Fees due" }, { key: "nowa", label: "No WhatsApp" }]} value={filter} onChange={(v) => setFilter(v as typeof filter)} />
      </div>

      {data.guardians.length === 0 && <Empty title="No guardian yet">Add a guardian phone when you enrol a student and it appears here.</Empty>}
      {data.guardians.length > 0 && rows.length === 0 && <Empty title="No guardian matches">Change the search or filter.</Empty>}

      <div className="okas-sc-list">
        {rows.map((g, i) => (
          <article key={g.phone} className="okas-sc okas-gd" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
            <Link href={`/coaching/guardians/view/${encodeURIComponent(g.phone)}`} className="okas-sc-main" aria-label={`Open ${display(g)}`}>
              <Av name={display(g)} id={g.students[0]?.id ?? 0} size="sm" />
              <span className="okas-sc-id">
                <b>{display(g)}</b>
                <em>{REL[g.relation] ?? g.relation} · {g.phone}</em>
              </span>
              <span className="okas-sc-chips">
                {g.students.map((s) => <Pill key={s.id} tone="info">{s.fullName}</Pill>)}
                <Pill tone={g.dueBdt > 0 ? "danger" : "good"}>{g.dueBdt > 0 ? `${taka(g.dueBdt)} due` : "No dues"}</Pill>
                {!g.whatsappOptIn && <Pill tone="muted">No WhatsApp</Pill>}
              </span>
            </Link>
          </article>
        ))}
      </div>

      {data.withoutGuardian.length > 0 && (
        <section className="okas-card" style={{ marginTop: 16 }}>
          <div className="okas-card-head"><div className="okas-card-title"><UserX size={14} /> Students without a guardian</div><span className="okas-card-sub">{t.withoutGuardian} to fix</span></div>
          <div className="okas-list">
            {data.withoutGuardian.map((s) => (
              <div className="okas-listrow" key={s.id}>
                <div style={{ minWidth: 0 }}><b>{s.fullName}</b></div>
                <Link className="okas-btn" data-size="sm" href={`/coaching/students/edit/${s.id}`}>Add guardian</Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {open && (
        <Sheet title={display(open)} onClose={() => setOpen(null)}>
          <div className="okas-qt" data-wide="true" style={{ animation: "none" }}>
            <div className="okas-qt-k">Contact</div>
            <div className="okas-qt-who">
              <Av name={display(open)} id={open.students[0]?.id ?? 0} size="lg" />
              <div style={{ minWidth: 0 }}>
                <div className="okas-qt-name">{open.phone}</div>
                <div className="okas-qt-h">{REL[open.relation] ?? open.relation} · {open.whatsappOptIn ? "WhatsApp alerts on" : "No WhatsApp opt-in"}</div>
              </div>
            </div>
          </div>
          <div className="okas-qv-foot" style={{ flexDirection: "row" }}>
            <a className="okas-btn" data-variant="primary" data-block="true" href={`tel:${open.phone}`}><Phone size={14} /> Call</a>
            <a className="okas-btn" data-block="true" href={waHref(open.phone)} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} /> WhatsApp</a>
          </div>
          <div className="okas-qt" data-wide="true" style={{ animation: "none" }}>
            <div className="okas-qt-k">Children · {taka(open.dueBdt)} due in total</div>
            {open.students.map((s) => (
              <div key={s.id} className="okas-qt-g">
                <div style={{ minWidth: 0 }}>
                  <b>{s.fullName}</b>
                  <em>{s.batches.map((b) => b.name).join(", ") || "Not in a batch"}</em>
                </div>
                <span className="okas-listrow-r">
                  <Pill tone={s.dueBdt > 0 ? "danger" : "good"}>{s.dueBdt > 0 ? taka(s.dueBdt) : "Paid"}</Pill>
                  <Link className="okas-btn" data-size="sm" href={`/coaching/students/360/${s.id}`}>Open</Link>
                </span>
              </div>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}
