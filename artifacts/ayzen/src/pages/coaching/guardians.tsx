import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ChevronDown, Download, MessageSquare, Phone, Users } from "lucide-react";
import { fetchAllStudents, exportGuardianRows } from "@/lib/coaching-export";
import { useStudentRecord } from "@/lib/coaching-students-api";
import { waHref } from "@/lib/coaching-wa";
import { Av, Card, Empty, ErrorNote, Loading, PageHead, Pill, Stat } from "@/components/coaching/okas/ui";

/**
 * Guardian directory — the students endpoint only exposes one guardian phone per student, so the
 * directory is grouped by phone over the full student list; opening a guardian reads their student's
 * record for the guardian name, relation and WhatsApp opt-in.
 */

interface Group {
  phone: string;
  students: { id: number; fullName: string; batchNames: string[] }[];
}

function groupByPhone(rows: { id: number; fullName: string; guardianPhone: string | null; batches: { batchName: string }[] }[]): Group[] {
  const map = new Map<string, Group>();
  for (const s of rows) {
    if (!s.guardianPhone) continue;
    const key = s.guardianPhone.replace(/[^\d]/g, "");
    const g = map.get(key) ?? { phone: s.guardianPhone, students: [] };
    g.students.push({ id: s.id, fullName: s.fullName, batchNames: s.batches.map((b) => b.batchName) });
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => a.students[0].fullName.localeCompare(b.students[0].fullName));
}

function GuardianRow({ group }: { group: Group }) {
  const [open, setOpen] = useState(false);
  const [revealed, setRevealed] = useState<{ name: string | null; relation: string; optIn: boolean } | null>(null);
  const [probe, setProbe] = useState(false);
  const detail = useStudentRecord(probe ? group.students[0].id : null);

  useEffect(() => {
    if (!detail.data || revealed) return;
    const g = detail.data.guardians.find((x) => x.phone.replace(/[^\d]/g, "") === group.phone.replace(/[^\d]/g, ""));
    if (g) setRevealed({ name: g.name, relation: g.relation, optIn: g.whatsappOptIn });
  }, [detail.data, group.phone, revealed]);

  const batches = [...new Set(group.students.flatMap((s) => s.batchNames))];

  return (
    <>
      <tr>
        <td>
          <button
            type="button"
            className="okas-person"
            onClick={() => { setOpen(!open); if (!probe) setProbe(true); }}
            style={{ background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer" }}
          >
            <Av name={revealed?.name ?? group.students[0].fullName} id={group.phone.length} size="sm" />
            <span>
              <span className="okas-name">{revealed?.name ?? (group.students.length > 1 ? `${group.students[0].fullName} & family` : group.students[0].fullName)}</span>
              <span className="okas-meta okas-num">{group.phone}{revealed ? ` · ${revealed.relation}` : ""}</span>
            </span>
          </button>
        </td>
        <td>
          <div className="okas-chips">
            {group.students.map((s) => (
              <Link key={s.id} href={`/coaching/students/view/${s.id}`} className="okas-pill" data-tone="info">{s.fullName}</Link>
            ))}
          </div>
        </td>
        <td className="okas-dim">{batches.join(", ") || "—"}</td>
        <td>
          {revealed ? <Pill tone={revealed.optIn ? "good" : "warn"} dot>{revealed.optIn ? "WhatsApp on" : "no WhatsApp"}</Pill> : <Pill>unknown</Pill>}
        </td>
        <td className="okas-right">
          <div className="okas-inline" style={{ justifyContent: "flex-end" }}>
            <a href={`tel:${group.phone}`} className="okas-icon-btn" data-size="sm" aria-label="Call guardian"><Phone /></a>
            <a href={waHref(group.phone)} target="_blank" rel="noreferrer" className="okas-icon-btn" data-size="sm" aria-label="WhatsApp guardian"><MessageSquare /></a>
            <button type="button" className="okas-icon-btn" data-size="sm" aria-label="Toggle children" onClick={() => setOpen(!open)}>
              <ChevronDown style={{ transform: open ? "rotate(180deg)" : undefined, transition: "transform .15s" }} />
            </button>
          </div>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={5} style={{ background: "rgba(255,255,255,0.015)" }}>
            <div style={{ padding: "2px 0 8px", display: "flex", flexWrap: "wrap", gap: 8 }}>
              {group.students.map((s) => (
                <Link key={s.id} href={`/coaching/students/view/${s.id}`} className="okas-btn" data-size="sm">
                  {s.fullName} <span style={{ color: "var(--ok-muted)" }}>· {s.batchNames.join(", ") || "no batch"}</span>
                </Link>
              ))}
              {revealed && <span className="okas-meta" style={{ alignSelf: "center" }}>guardian record: {revealed.name ?? "no name"} ({revealed.relation})</span>}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function Guardians() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof fetchAllStudents>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<number | null>(null);

  async function load() {
    setLoading(true); setError(null);
    try {
      setRows(await fetchAllStudents());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const groups = useMemo(() => (rows ? groupByPhone(rows) : []), [rows]);
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return groups;
    return groups.filter((g) => g.phone.includes(term) || g.students.some((s) => s.fullName.toLowerCase().includes(term)));
  }, [groups, q]);

  const linked = (rows ?? []).filter((r) => r.guardianPhone).length;
  const unlinked = (rows ?? []).length - linked;

  async function onExport() {
    setSending(true);
    try {
      setSent(exportGuardianRows(groups.map((g) => ({ phone: g.phone, name: null, relation: null, optIn: null, students: g.students.map((s) => ({ fullName: s.fullName, batchNames: s.batchNames })) }))));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <PageHead
        eyebrow="People"
        title="Guardians"
        sub="one row per guardian phone, with every child and batch attached"
        actions={
          <button type="button" className="okas-btn" onClick={onExport} disabled={sending || !groups.length}>
            <Download /> {sending ? "Exporting…" : "Export CSV"}
          </button>
        }
      />

      {sent != null && <div className="okas-note" data-tone="good">Exported {sent} guardian row{sent === 1 ? "" : "s"} to CSV.</div>}

      <div className="okas-grid" data-cols="3">
        <Stat label="Guardians" value={String(groups.length)} tone="accent" icon={<Users />} hint={<span>{groups.filter((g) => g.students.length > 1).length} with more than one child</span>} />
        <Stat label="Students with a guardian phone" value={String(linked)} hint={<span>of {(rows ?? []).length} students</span>} />
        <Stat label="Missing guardian phone" value={String(unlinked)} tone={unlinked > 0 ? "danger" : undefined} hint={<span>these students cannot get fee reminders</span>} />
      </div>

      <Card
        title="Directory"
        sub="search by guardian phone or child name"
        right={
          <div className="okas-search">
            <input aria-label="Search guardians" placeholder="Phone or student name" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        }
      >
        {loading ? (
          <Loading rows={6} />
        ) : error ? (
          <ErrorNote onRetry={() => void load()}>Could not load guardians.</ErrorNote>
        ) : filtered.length === 0 ? (
          <Empty title={q ? "No guardian matches that search" : "No guardians yet"}>
            {q ? "Try a shorter number or another name." : "Enroll a student with a guardian phone and they show up here."}
          </Empty>
        ) : (
          <div className="okas-table-wrap">
            <table className="okas-table">
              <thead>
                <tr>
                  <th>Guardian</th>
                  <th>Children</th>
                  <th>Batches</th>
                  <th>WhatsApp</th>
                  <th className="okas-right">Contact</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 100).map((g) => <GuardianRow key={g.phone} group={g} />)}
              </tbody>
            </table>
            {filtered.length > 100 && (
              <div className="okas-pager"><span className="okas-meta">showing first 100 of {filtered.length} — refine the search or export the CSV</span></div>
            )}
          </div>
        )}
      </Card>
    </>
  );
}
