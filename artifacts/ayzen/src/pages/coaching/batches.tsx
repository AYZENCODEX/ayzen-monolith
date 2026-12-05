import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  Archive, ArchiveRestore, ArrowRight, BookOpen, CalendarDays, CheckSquare, ChevronRight,
  MoreVertical, Pencil, Plus, Search, Square, Users, Wallet,
} from "lucide-react";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { Empty, ErrorNote, Loading, PageHead, Pill, Seg } from "@/components/coaching/okas/ui";
import { useSetBatchArchived } from "@/lib/coaching-api";
import { useOkasDashboard, type BatchCardRow } from "@/lib/okas-api";

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;

const DAY: Record<string, string> = { sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat" };
const scheduleOf = (b: { classDays: string[]; startTime: string; endTime: string }) =>
  `${b.classDays.map((d) => DAY[d] ?? d).join("/")} ${b.startTime}–${b.endTime}`;

/**
 * Batch dashboard: a card per batch, search on top, a per-card 3-dot menu, and a
 * select-then-act bar for bulk moves (merge, migrate, archive).
 */
export default function BatchDashboard() {
  const [status, setStatus] = useState<"active" | "archived">("active");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [menuOpen, setMenuOpen] = useState<number | null>(null);
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const canManage = !!role && can(role, "batches.manage");
  const canMerge = !!role && can(role, "batches.merge");
  const canEnroll = !!role && can(role, "students.enroll");

  const { data, isLoading, isError, refetch } = useOkasDashboard(status);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const all = data?.batches ?? [];
    if (!term) return all;
    return all.filter((b) =>
      [b.name, b.subject, b.classLevel, b.location ?? "", String(b.monthlyFee)].join(" ").toLowerCase().includes(term),
    );
  }, [data, q]);

  const seatsTotal = useMemo(() => (data?.batches ?? []).reduce((n, b) => n + b.capacity, 0), [data]);
  const studentsTotal = useMemo(() => (data?.batches ?? []).reduce((n, b) => n + b.studentCount, 0), [data]);
  const fillPct = seatsTotal > 0 ? Math.round((studentsTotal / seatsTotal) * 100) : 0;
  const nextClassLabel = useMemo(() => {
    const dates = (data?.batches ?? []).map((b) => b.nextSessionDate).filter((d): d is string => Boolean(d)).sort();
    return dates[0] ?? "none";
  }, [data]);

  function toggle(id: number) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  const bulkHref = selected.length >= 2
    ? `/coaching/batches/merge?target=${selected[0]}&sources=${selected.slice(1).join(",")}`
    : null;

  return (
    <>
      <PageHead
        eyebrow="Academics"
        title="Batches"
        sub="Each batch is a class with its own days, fee and capacity. Tap a card to open its students."
        actions={canManage ? <Link href="/coaching/batches/new" className="okas-btn" data-variant="primary"><Plus size={14} /> Create batch</Link> : undefined}
      />

      {data && (
        <div className="okas-kpis">
          <Kpi icon={<BookOpen size={13} />} label="Batches" value={`${data.batches.length}`} hint={`${seatsTotal} seats`} />
          <Kpi icon={<Users size={13} />} label="Students" value={`${studentsTotal}`} hint={`${fillPct}% filled`} />
          <Kpi icon={<Wallet size={13} />} label="Next class" value={nextClassLabel} hint="earliest upcoming session" />
        </div>
      )}

      <div className="okas-toolbar">
        <form className="okas-search" role="search" onSubmit={(e) => e.preventDefault()} style={{ maxWidth: 420, flex: 1 }}>
          <Search size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search batch, subject, class, area" aria-label="Search batches" />
          {q && <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" onClick={() => setQ("")}>clear</button>}
        </form>
        <Seg
          options={[{ key: "active" as const, label: `Active${data ? ` ${data.batches.length}` : ""}` }, { key: "archived" as const, label: `Archived` }]}
          value={status}
          onChange={(v) => { setStatus(v as "active" | "archived"); setSelected([]); }}
        />
      </div>

      {selected.length > 0 && (
        <div className="okas-bulkbar" role="region" aria-label="Batch actions">
          <span><b>{selected.length}</b> selected</span>
          {bulkHref && canMerge && <Link href={bulkHref} className="okas-btn" data-size="sm" data-variant="primary">Merge batches</Link>}
          {canMerge && <Link href={`/coaching/batches/merge?target=${selected[0]}&sources=${selected.slice(1).join(",")}&mode=migrate`} className="okas-btn" data-size="sm">Migrate students</Link>}
          <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" onClick={() => setSelected([])}>Clear</button>
        </div>
      )}

      {isLoading && <Loading rows={4} />}
      {isError && <ErrorNote onRetry={() => refetch()}>Could not load batches.</ErrorNote>}

      {data && rows.length === 0 && (
        <Empty
          title={q ? `No batch matches "${q}"` : status === "active" ? "No active batches yet" : "No archived batches"}
          action={!q && status === "active" && canManage ? <Link className="okas-btn" data-variant="primary" href="/coaching/batches/new">Create your first batch</Link> : undefined}
        >
          {q ? "Search clear kore abar dekho." : "Create a batch to start enrolling students and billing monthly fees."}
        </Empty>
      )}

      {rows.length > 0 && (
        <>
          <p className="okas-hint">{rows.length} {rows.length === 1 ? "batch" : "batches"}{q ? ` matching "${q}"` : ""}</p>
          <div className="okas-batchgrid">
            {rows.map((b) => (
              <BatchCard
                key={b.id}
                b={b}
                selected={selected.includes(b.id)}
                onToggle={() => toggle(b.id)}
                menuOpen={menuOpen === b.id}
                onMenu={() => setMenuOpen((cur) => (cur === b.id ? null : b.id))}
                onMenuClose={() => setMenuOpen(null)}
                canSelect={canMerge || canManage}
                canManage={canManage}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Kpi({ icon, label, value, hint, tone }: { icon: React.ReactNode; label: string; value: string; hint: string; tone?: "good" | "warn" }) {
  return (
    <div className="okas-kpi" data-tone={tone}>
      <div className="okas-kpi-k">{icon}{label}</div>
      <div className="okas-kpi-v">{value}</div>
      <div className="okas-kpi-h">{hint}</div>
    </div>
  );
}

function BatchCard({
  b, selected, onToggle, menuOpen, onMenu, onMenuClose, canSelect, canManage,
}: {
  b: BatchCardRow; selected: boolean; onToggle: () => void; menuOpen: boolean;
  onMenu: () => void; onMenuClose: () => void; canSelect: boolean; canManage: boolean;
}) {
  const setArchived = useSetBatchArchived();
  const archived = b.status === "archived";

  function toggleArchive() {
    onMenuClose();
    const msg = archived ? `Unarchive "${b.name}"?` : `Archive "${b.name}"? Data is kept and you can unarchive later.`;
    if (window.confirm(msg)) setArchived.mutate({ id: b.id, archive: !archived });
  }

  return (
    <article className="okas-batchcard" data-selected={selected} data-archived={archived}>
      <div className="okas-batchcard-top">
        {canSelect && (
          <button type="button" className="okas-batchcard-check" onClick={onToggle} aria-pressed={selected} aria-label={selected ? `Deselect ${b.name}` : `Select ${b.name}`}>
            {selected ? <CheckSquare size={16} /> : <Square size={16} />}
          </button>
        )}
        <Link href={`/coaching/batches/view/${b.id}`} className="okas-batchcard-link">
          <div className="okas-batchcard-name">{b.name}</div>
          <div className="okas-batchcard-sub">{b.subject} · {b.classLevel}</div>
        </Link>
        <div className="okas-menu-wrap">
          <button type="button" className="okas-icon-btn" aria-haspopup="menu" aria-expanded={menuOpen} aria-label={`Actions for ${b.name}`} onClick={onMenu}>
            <MoreVertical size={16} />
          </button>
          {menuOpen && (
            <>
              <button type="button" className="okas-menu-scrim" aria-label="Close menu" onClick={onMenuClose} />
              <div className="okas-menu" role="menu">
                <Link role="menuitem" href={`/coaching/batches/view/${b.id}`} onClick={onMenuClose}><Users size={14} /> Open students</Link>
                {!archived && <Link role="menuitem" href={`/coaching/presence/batch/${b.id}`} onClick={onMenuClose}><CalendarDays size={14} /> Take attendance</Link>}
                <Link role="menuitem" href={`/coaching/batches/syllabus/${b.id}`} onClick={onMenuClose}><BookOpen size={14} /> Syllabus</Link>
                <Link role="menuitem" href={`/coaching/batches/progress/${b.id}`} onClick={onMenuClose}><ArrowRight size={14} /> Progress</Link>
                <Link role="menuitem" href={`/coaching/batches/merge?target=${b.id}`} onClick={onMenuClose}><Users size={14} /> Merge into this</Link>
                {canManage && !archived && <Link role="menuitem" href={`/coaching/batches/edit/${b.id}`} onClick={onMenuClose}><Pencil size={14} /> Edit batch</Link>}
                {canManage && (
                  <button role="menuitem" type="button" onClick={toggleArchive} disabled={setArchived.isPending}>
                    {archived ? <ArchiveRestore size={14} /> : <Archive size={14} />} {archived ? "Unarchive" : "Archive"}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <Link href={`/coaching/batches/view/${b.id}`} className="okas-batchcard-body">
        <div className="okas-batchcard-metrics">
          <span className="okas-batchcard-metric"><b>{b.enrolled}</b>/{b.capacity}</span>
          <span className="okas-batchcard-metric"><b>{taka(b.monthlyFee)}</b>/mo</span>
        </div>
        <div className="okas-batchcard-line">{scheduleOf(b)}</div>
        <div className="okas-batchcard-line">{b.location ?? "Location not set"}</div>
        <div className="okas-batchcard-foot">
          <Pill tone={archived ? "muted" : b.seatsLeft === 0 ? "warn" : "good"}>
            {archived ? "Archived" : b.seatsLeft === 0 ? "Full" : `${b.seatsLeft} seats`}
          </Pill>
          {b.thisMonthDueBdt > 0
            ? <Pill tone="danger">{taka(b.thisMonthDueBdt)} due</Pill>
            : <Pill tone="good">fees clear</Pill>}
          <ChevronRight size={14} className="okas-batchcard-chev" />
        </div>
      </Link>
      {setArchived.isError && <p role="alert" className="okas-err" style={{ padding: "0 12px 10px" }}>{(setArchived.error as Error).message}</p>}
    </article>
  );
}
