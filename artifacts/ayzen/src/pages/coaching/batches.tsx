import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Archive, ArchiveRestore, BookOpen, CalendarDays, CheckSquare, ChevronRight, MoreVertical, Pencil,
  Plus, Repeat, Search, Square, Users, X,
} from "lucide-react";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { Empty, ErrorNote, Loading, Pill, Seg } from "@/components/coaching/okas/ui";
import { useSetBatchArchived } from "@/lib/coaching-api";
import { useOkasDashboard, type BatchCardRow } from "@/lib/okas-api";

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const DAY: Record<string, string> = { sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat" };
const nextLabel = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const scheduleOf = (b: BatchCardRow) => `${(b.classDays ?? []).map((d) => DAY[d] ?? d).join("/")} ${b.startTime}–${b.endTime}`;

/**
 * Batch dashboard.
 * - one compact card per batch (3-4 fit on a phone screen)
 * - top row: search + one 3-dot button
 * - tick one or more batches, then the 3-dot button lists what you can do with them
 * - tapping a card opens that batch's students
 */
export default function BatchDashboard() {
  const [, navigate] = useLocation();
  const [status, setStatus] = useState<"active" | "archived">("active");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [menu, setMenu] = useState(false);
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const canManage = !!role && can(role, "batches.manage");
  const canMerge = !!role && can(role, "batches.merge");
  const canMigrate = !!role && can(role, "students.migrate");
  const setArchived = useSetBatchArchived();
  const { data, isLoading, isError, refetch } = useOkasDashboard(status);

  const all = data?.batches ?? [];
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return all;
    return all.filter((b) => [b.name, b.subject ?? "", b.classLevel ?? "", b.location ?? "", String(b.monthlyFee)].join(" ").toLowerCase().includes(term));
  }, [all, q]);

  // Drop selections that disappeared (filter, tab switch, archive).
  useEffect(() => { setSelected((cur) => cur.filter((id) => rows.some((r) => r.id === id))); }, [rows]);

  const sel = rows.filter((r) => selected.includes(r.id));
  const one = sel.length === 1 ? sel[0] : null;
  const toggle = (id: number) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const close = () => setMenu(false);
  const go = (href: string) => { close(); navigate(href); };

  async function bulkArchive(archive: boolean) {
    close();
    const word = archive ? "Archive" : "Unarchive";
    if (!window.confirm(`${word} ${sel.length} batch${sel.length === 1 ? "" : "es"}? Data is kept.`)) return;
    for (const b of sel) await setArchived.mutateAsync({ id: b.id, archive }).catch(() => undefined);
    setSelected([]);
    void refetch();
  }

  return (
    <div className="okas-bd">
      <div className="okas-bd-top">
        <form className="okas-search okas-bd-search" role="search" onSubmit={(e) => e.preventDefault()}>
          <Search size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search batches" aria-label="Search batches" />
          {q && <button type="button" className="okas-icon-btn" aria-label="Clear search" onClick={() => setQ("")}><X size={14} /></button>}
        </form>
        <div className="okas-menu-wrap">
          <button type="button" className="okas-icon-btn okas-bd-dots" data-has={sel.length > 0} aria-haspopup="menu" aria-expanded={menu} aria-label="Batch actions" onClick={() => setMenu((v) => !v)}>
            <MoreVertical size={18} />
            {sel.length > 0 && <i className="okas-bd-badge">{sel.length}</i>}
          </button>
          {menu && (
            <>
              <button type="button" className="okas-menu-scrim" aria-label="Close menu" onClick={close} />
              <div className="okas-menu okas-bd-menu" role="menu">
                {sel.length === 0 && <div className="okas-menu-hint">Tick a batch to see its actions</div>}

                {one && (
                  <>
                    <button role="menuitem" type="button" onClick={() => go(`/coaching/batches/view/${one.id}`)}><Users size={14} /> Open students</button>
                    {status === "active" && <button role="menuitem" type="button" onClick={() => go(`/coaching/presence/batch/${one.id}`)}><CalendarDays size={14} /> Take attendance</button>}
                    <button role="menuitem" type="button" onClick={() => go(`/coaching/batches/syllabus/${one.id}`)}><BookOpen size={14} /> Syllabus</button>
                    {canManage && status === "active" && <button role="menuitem" type="button" onClick={() => go(`/coaching/batches/edit/${one.id}`)}><Pencil size={14} /> Edit batch</button>}
                    {canMerge && status === "active" && <button role="menuitem" type="button" onClick={() => go(`/coaching/batches/merge?target=${one.id}`)}><Users size={14} /> Merge other batches into this</button>}
                    {canMigrate && status === "active" && <button role="menuitem" type="button" onClick={() => go(`/coaching/batches/merge?mode=migrate&from=${one.id}`)}><Repeat size={14} /> Migrate students out of this</button>}
                  </>
                )}
                {sel.length >= 2 && canMerge && status === "active" && (
                  <button role="menuitem" type="button" onClick={() => go(`/coaching/batches/merge?target=${sel[0].id}&sources=${sel.slice(1).map((b) => b.id).join(",")}`)}>
                    <Users size={14} /> Merge {sel.length} batches
                  </button>
                )}
                {sel.length > 0 && canManage && (
                  <button role="menuitem" type="button" onClick={() => void bulkArchive(status === "active")}>
                    {status === "active" ? <Archive size={14} /> : <ArchiveRestore size={14} />} {status === "active" ? "Archive" : "Unarchive"}{sel.length > 1 ? ` ${sel.length}` : ""}
                  </button>
                )}

                {(sel.length > 0 || canManage) && <hr />}
                {canManage && <button role="menuitem" type="button" onClick={() => go("/coaching/batches/new")}><Plus size={14} /> Create batch</button>}
                {rows.length > 0 && (
                  <button role="menuitem" type="button" onClick={() => { setSelected(selected.length === rows.length ? [] : rows.map((r) => r.id)); close(); }}>
                    <CheckSquare size={14} /> {selected.length === rows.length ? "Clear selection" : "Select all"}
                  </button>
                )}
                {sel.length > 0 && <button role="menuitem" type="button" onClick={() => { setSelected([]); close(); }}><X size={14} /> Clear selection</button>}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="okas-bd-meta">
        <span>{rows.length} {rows.length === 1 ? "batch" : "batches"}{sel.length > 0 ? ` · ${sel.length} selected` : ""}</span>
        <Seg
          options={[{ key: "active" as const, label: "Active" }, { key: "archived" as const, label: "Archived" }]}
          value={status}
          onChange={(v) => { setStatus(v as "active" | "archived"); setSelected([]); }}
        />
      </div>

      {isLoading && <Loading rows={4} />}
      {isError && <ErrorNote onRetry={() => refetch()}>Could not load batches.</ErrorNote>}
      {data && rows.length === 0 && (
        <Empty
          title={q ? `No batch matches “${q}”` : status === "active" ? "No active batches yet" : "No archived batches"}
          action={!q && status === "active" && canManage ? <Link className="okas-btn" data-variant="primary" href="/coaching/batches/new">Create your first batch</Link> : undefined}
        >
          {q ? "Try a different search." : "Create a batch to start enrolling students and billing monthly fees."}
        </Empty>
      )}

      <div className="okas-bd-list">
        {rows.map((b, i) => (
          <BatchCard key={b.id} b={b} i={i} selected={selected.includes(b.id)} onToggle={() => toggle(b.id)} selectable={canManage || canMerge || canMigrate} />
        ))}
      </div>
    </div>
  );
}

function BatchCard({ b, i, selected, onToggle, selectable }: { b: BatchCardRow; i: number; selected: boolean; onToggle: () => void; selectable: boolean }) {
  const left = Math.max(0, b.capacity - b.studentCount);
  const full = b.capacity > 0 && left === 0;
  const archived = b.status === "archived";
  const ref = useRef<HTMLElement | null>(null);
  return (
    <article ref={ref} className="okas-bc" data-selected={selected} data-archived={archived} style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
      {selectable && (
        <button type="button" className="okas-bc-check" onClick={onToggle} aria-pressed={selected} aria-label={`${selected ? "Deselect" : "Select"} ${b.name}`}>
          {selected ? <CheckSquare size={19} /> : <Square size={19} />}
        </button>
      )}
      <Link href={`/coaching/batches/view/${b.id}`} className="okas-bc-main">
        <div className="okas-bc-r1">
          <b className="okas-bc-name">{b.name}</b>
          <Pill tone={archived ? "muted" : full ? "warn" : "good"}>{archived ? "Archived" : full ? "Full" : `${left} seats`}</Pill>
        </div>
        <div className="okas-bc-sub">{[b.subject, b.classLevel].filter(Boolean).join(" · ") || "No subject"} · {scheduleOf(b)}</div>
        {(b.teacherName || b.nextSessionDate) && (
          <div className="okas-bc-sub">{[b.teacherName, b.nextSessionDate ? `next class ${nextLabel(b.nextSessionDate)}` : null].filter(Boolean).join(" · ")}</div>
        )}
        {b.capacity > 0 && !archived && (
          <div className="okas-bc-cap" role="img" aria-label={`${b.studentCount} of ${b.capacity} seats filled`}>
            <span style={{ width: `${Math.min(100, Math.round((b.studentCount / b.capacity) * 100))}%` }} data-full={full} />
          </div>
        )}
        <div className="okas-bc-r3">
          <span><Users size={12} /> <b>{b.studentCount}</b>/{b.capacity}</span>
          <span>{taka(b.monthlyFee)}/mo</span>
          {b.dueBdt > 0 ? <span className="okas-bc-due">{taka(b.dueBdt)} due</span> : <span className="okas-bc-ok">fees clear</span>}
        </div>
      </Link>
      <ChevronRight size={16} className="okas-bc-chev" aria-hidden />
    </article>
  );
}
