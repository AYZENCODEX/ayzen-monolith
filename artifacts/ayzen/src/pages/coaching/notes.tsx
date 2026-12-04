import { useMemo, useState } from "react";
import { useBatches } from "@/lib/coaching-api";
import { useStudents } from "@/lib/coaching-students-api";
import {
  useCreateNote, useDeleteNote, useNotes, useUpdateNote, type NoteRow,
} from "@/lib/coaching-console-api";
import { Card, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Area, Select } from "@/components/coaching/okas/form";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" });

/** Phase 8 — notes: quick private notes about a student or a batch, pinned when they matter. */

export default function Notes() {
  const [q, setQ] = useState("");
  const [batchId, setBatchId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [draft, setDraft] = useState("");
  const [draftBatch, setDraftBatch] = useState("");
  const [draftStudent, setDraftStudent] = useState("");
  const [pinned, setPinned] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  const notes = useNotes({
    q,
    batchId: batchId ? Number(batchId) : undefined,
    studentId: studentId ? Number(studentId) : undefined,
  });
  const batches = useBatches("all");
  const students = useStudents({ search: "", batchId: null, enrolled: "active", offset: 0, limit: 200 });
  const create = useCreateNote();
  const update = useUpdateNote();
  const del = useDeleteNote();

  const nameOf = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of students.data?.students ?? []) map.set(s.id, s.fullName);
    return map;
  }, [students.data]);
  const batchOf = useMemo(() => {
    const map = new Map<number, string>();
    for (const b of batches.data ?? []) map.set(b.id, b.name);
    return map;
  }, [batches.data]);

  const rows: NoteRow[] = notes.data ?? [];
  const err = create.error ?? update.error ?? del.error ?? notes.error ?? null;

  return (
    <>
      <PageHead
        eyebrow="Notes"
        title="Notes"
        sub="Private notes about a student or a batch. Only your workspace sees them."
      />

      <Card title="New note" sub="Leave both links empty for a general note.">
        <Area
          id="note-body"
          label="Note"
          rows={4}
          value={draft}
          onChange={setDraft}
          placeholder="Called the guardian about the missed classes..."
          maxLength={4000}
        />
        <div className="okas-grid2">
          <Select id="note-batch" label="Batch" value={draftBatch} onChange={setDraftBatch}>
            <option value="">No batch</option>
            {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
          <Select id="note-student" label="Student" value={draftStudent} onChange={setDraftStudent}>
            <option value="">No student</option>
            {(students.data?.students ?? []).map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
          </Select>
        </div>
        <div className="okas-row" style={{ gap: 10, alignItems: "center" }}>
          <label className="okas-check">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            Pin to top
          </label>
          <button
            className="okas-btn"
            data-variant="primary"
            disabled={create.isPending || !draft.trim()}
            onClick={async () => {
              try {
                await create.mutateAsync({
                  body: draft.trim(),
                  batchId: draftBatch ? Number(draftBatch) : null,
                  studentId: draftStudent ? Number(draftStudent) : null,
                  pinned,
                });
                setDraft("");
                setPinned(false);
              } catch { /* shown below */ }
            }}
          >
            {create.isPending ? "Saving..." : "Save note"}
          </button>
        </div>
      </Card>

      <Card title="Saved notes" flush
        sub={`${rows.length} ${rows.length === 1 ? "note" : "notes"}${q ? ` matching “${q}”` : ""}`}>
        <div className="okas-toolbar">
          <input
            className="okas-input"
            style={{ flex: 1, minWidth: 180 }}
            placeholder="Search notes..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search notes"
          />
          <Select id="filter-batch" ariaLabel="Filter by batch" value={batchId} onChange={setBatchId}>
            <option value="">All batches</option>
            {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
          <Select id="filter-student" ariaLabel="Filter by student" value={studentId} onChange={setStudentId}>
            <option value="">All students</option>
            {(students.data?.students ?? []).map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
          </Select>
        </div>

        {notes.isLoading ? <Loading rows={3} /> : rows.length === 0 ? (
          <Empty title="No notes yet">Note down what a guardian said, or what to bring up next class.</Empty>
        ) : (
          <div>
            {rows.map((n) => (
              <div key={n.id} className="okas-row" style={{ alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="okas-row" style={{ gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
                    {n.pinned && <Pill tone="warn">Pinned</Pill>}
                    {n.studentId && <Pill tone="info">{nameOf.get(n.studentId) ?? `Student #${n.studentId}`}</Pill>}
                    {n.batchId && <Pill tone="muted">{batchOf.get(n.batchId) ?? `Batch #${n.batchId}`}</Pill>}
                    <span className="okas-hint">{when(n.createdAt)}</span>
                  </div>
                  {editing === n.id ? (
                    <>
                      <Area id={`edit-${n.id}`} label="Edit note" rows={3} value={editText} onChange={setEditText} maxLength={4000} />
                      <div className="okas-row" style={{ gap: 6 }}>
                        <button className="okas-btn" data-size="sm" data-variant="primary" disabled={update.isPending || !editText.trim()}
                          onClick={async () => {
                            try {
                              await update.mutateAsync({ id: n.id, body: editText.trim() });
                              setEditing(null);
                            } catch { /* shown */ }
                          }}>
                          {update.isPending ? "Saving..." : "Save"}
                        </button>
                        <button className="okas-btn" data-size="sm" onClick={() => setEditing(null)}>Cancel</button>
                      </div>
                    </>
                  ) : (
                    <p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{n.body}</p>
                  )}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
                  <button className="okas-btn" data-size="sm"
                    onClick={() => void update.mutateAsync({ id: n.id, pinned: !n.pinned })}>
                    {n.pinned ? "Unpin" : "Pin"}
                  </button>
                  <button className="okas-btn" data-size="sm" onClick={() => { setEditing(n.id); setEditText(n.body); }}>
                    Edit
                  </button>
                  {confirmDelete === n.id ? (
                    <>
                      <button className="okas-btn" data-size="sm" data-tone="danger" disabled={del.isPending}
                        onClick={() => void del.mutateAsync(n.id)}>
                        {del.isPending ? "Deleting..." : "Confirm delete"}
                      </button>
                      <button className="okas-btn" data-size="sm" onClick={() => setConfirmDelete(null)}>Keep</button>
                    </>
                  ) : (
                    <button className="okas-btn" data-size="sm" onClick={() => setConfirmDelete(n.id)}>Delete</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {err && <ErrorNote error={err} />}
    </>
  );
}
