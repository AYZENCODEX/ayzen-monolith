import { useMemo, useState } from "react";
import { Link } from "wouter";
import { CalendarDays, CheckSquare, ClipboardCheck, MoreVertical, Plus, Repeat, Search, Square, UserPlus, X } from "lucide-react";
import { can, formatSchedule } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill, Seg } from "@/components/coaching/okas/ui";
import { StudentQuickView } from "@/components/coaching/okas/quick-view";
import { EnrollSheet, MigrateSheet } from "@/components/coaching/okas/sheets";
import { useBatch } from "@/lib/coaching-api";
import { useRoster, type RosterRow } from "@/lib/okas-api";

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const tone = (v: number, warn: number, bad: number) => (v >= bad ? "danger" : v >= warn ? "warn" : "good");

/**
 * One batch: the students enrolled in it, as cards.
 * Tap a card for the quick view; tick cards to move students to another batch;
 * the Enroll menu adds an existing student or creates a new one.
 */
export default function BatchDetail({ id }: { id: number }) {
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const canEnroll = !!role && can(role, "students.enroll");
  const canMigrate = !!role && can(role, "students.migrate");
  const batch = useBatch(id);
  const roster = useRoster(id);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "due" | "absent">("all");
  const [openId, setOpenId] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [sheet, setSheet] = useState<"enroll" | "migrate" | null>(null);
  const [menu, setMenu] = useState(false);

  const students = roster.data?.students ?? [];
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return students.filter((s) => {
      if (filter === "due" && s.dueBdt <= 0) return false;
      if (filter === "absent" && s.absenceRatePct < 12) return false;
      if (!term) return true;
      return [s.fullName, s.nickname ?? "", ...s.guardians.map((g) => g.phone)].join(" ").toLowerCase().includes(term);
    });
  }, [students, q, filter]);

  const cap = roster.data?.batch.capacity ?? batch.data?.capacity ?? 0;
  const left = Math.max(0, cap - students.length);
  const toggle = (sid: number) => setPicked((cur) => (cur.includes(sid) ? cur.filter((x) => x !== sid) : [...cur, sid]));

  return (
    <>
      <PageHead
        eyebrow={<Link href="/coaching/batches">← Batches</Link>}
        title={roster.data?.batch.name ?? batch.data?.name ?? "Batch"}
        sub={batch.data ? `${[batch.data.subject, batch.data.classLevel].filter(Boolean).join(" · ")} · ${formatSchedule(batch.data)}` : undefined}
      />

      <div className="okas-bt-kpis">
        <div><b>{students.length}</b><span>of {cap || "—"} seats</span></div>
        <div><b>{batch.data ? taka(batch.data.monthlyFee) : "—"}</b><span>per month</span></div>
        <div><b>{left}</b><span>seats left</span></div>
      </div>

      <div className="okas-bd-top">
        <form className="okas-search okas-bd-search" role="search" onSubmit={(e) => e.preventDefault()}>
          <Search size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search enrolled students" aria-label="Search enrolled students" />
          {q && <button type="button" className="okas-icon-btn" aria-label="Clear" onClick={() => setQ("")}><X size={14} /></button>}
        </form>
        {canEnroll && (
          <button type="button" className="okas-btn" data-variant="primary" onClick={() => setSheet("enroll")}>
            <UserPlus size={14} /> <span className="okas-hide-xs">Enroll</span>
          </button>
        )}
        <div className="okas-menu-wrap">
          <button type="button" className="okas-icon-btn okas-bd-dots" aria-haspopup="menu" aria-expanded={menu} aria-label="Batch actions" onClick={() => setMenu((v) => !v)}>
            <MoreVertical size={18} />
          </button>
          {menu && (
            <>
              <button type="button" className="okas-menu-scrim" aria-label="Close menu" onClick={() => setMenu(false)} />
              <div className="okas-menu okas-bd-menu" role="menu">
                <Link role="menuitem" href={`/coaching/presence/batch/${id}`} onClick={() => setMenu(false)}><ClipboardCheck size={14} /> Take attendance</Link>
                <Link role="menuitem" href={`/coaching/batches/syllabus/${id}`} onClick={() => setMenu(false)}><CalendarDays size={14} /> Syllabus</Link>
                {canEnroll && <Link role="menuitem" href={`/coaching/students/new?batchId=${id}`} onClick={() => setMenu(false)}><Plus size={14} /> New student</Link>}
                {rows.length > 0 && (
                  <button role="menuitem" type="button" onClick={() => { setPicked(picked.length === rows.length ? [] : rows.map((r) => r.studentId)); setMenu(false); }}>
                    <CheckSquare size={14} /> {picked.length === rows.length ? "Clear selection" : "Select all"}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="okas-bd-meta">
        <span>{rows.length} student{rows.length === 1 ? "" : "s"}{picked.length ? ` · ${picked.length} selected` : ""}</span>
        <Seg
          options={[{ key: "all", label: "All" }, { key: "due", label: "Due" }, { key: "absent", label: "Absent" }]}
          value={filter}
          onChange={(v) => setFilter(v as typeof filter)}
        />
      </div>

      {picked.length > 0 && canMigrate && (
        <div className="okas-bulkbar" role="region" aria-label="Selected students">
          <span><b>{picked.length}</b> selected</span>
          <button type="button" className="okas-btn" data-size="sm" data-variant="primary" onClick={() => setSheet("migrate")}><Repeat size={13} /> Move to another batch</button>
          <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" onClick={() => setPicked([])}>Clear</button>
        </div>
      )}

      {roster.isLoading && <Loading rows={4} />}
      {roster.isError && <ErrorNote onRetry={() => roster.refetch()}>Could not load the students of this batch.</ErrorNote>}
      {roster.data && rows.length === 0 && (
        <Empty
          title={students.length === 0 ? "No students in this batch yet" : "No student matches"}
          action={canEnroll && students.length === 0 ? <button type="button" className="okas-btn" data-variant="primary" onClick={() => setSheet("enroll")}>Enroll the first student</button> : undefined}
        >
          {students.length === 0 ? "Enroll an existing student or add a new one." : "Change the search or filter."}
        </Empty>
      )}

      <div className="okas-sc-list">
        {rows.map((s, i) => (
          <StudentCard
            key={s.enrollmentId} s={s} i={i}
            picked={picked.includes(s.studentId)} selectable={canMigrate}
            onToggle={() => toggle(s.studentId)} onOpen={() => setOpenId(s.studentId)}
          />
        ))}
      </div>

      {openId != null && <StudentQuickView id={openId} fromBatchId={id} onClose={() => setOpenId(null)} />}
      {sheet === "enroll" && <EnrollSheet batchId={id} onClose={() => setSheet(null)} />}
      {sheet === "migrate" && <MigrateSheet studentIds={picked} fromBatchId={id} onClose={() => setSheet(null)} onDone={() => setPicked([])} />}
    </>
  );
}

function StudentCard({ s, i, picked, selectable, onToggle, onOpen }: { s: RosterRow; i: number; picked: boolean; selectable: boolean; onToggle: () => void; onOpen: () => void }) {
  const phone = s.guardians[0]?.phone;
  return (
    <article className="okas-sc" data-selected={picked} style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
      {selectable && (
        <button type="button" className="okas-bc-check" onClick={onToggle} aria-pressed={picked} aria-label={`${picked ? "Deselect" : "Select"} ${s.fullName}`}>
          {picked ? <CheckSquare size={18} /> : <Square size={18} />}
        </button>
      )}
      <button type="button" className="okas-sc-main" onClick={onOpen} aria-label={`Quick view: ${s.fullName}`}>
        <Av name={s.fullName} id={s.studentId} size="sm" />
        <span className="okas-sc-id">
          <b>{s.nickname ? `${s.fullName} (${s.nickname})` : s.fullName}</b>
          <em>{phone ?? "No guardian phone"}</em>
        </span>
        <span className="okas-sc-chips">
          <Pill tone={tone(s.absenceRatePct, 12, 25)}>{s.absenceRatePct}% abs</Pill>
          <Pill tone={s.dueBdt > 0 ? "danger" : "good"}>{s.dueBdt > 0 ? `${taka(s.dueBdt)} due` : "Paid"}</Pill>
          <Pill tone={s.testPct == null ? "muted" : s.testPct >= 70 ? "good" : s.testPct >= 45 ? "warn" : "danger"}>{s.testPct == null ? "No tests" : `${s.testPct}% tests`}</Pill>
        </span>
      </button>
    </article>
  );
}
