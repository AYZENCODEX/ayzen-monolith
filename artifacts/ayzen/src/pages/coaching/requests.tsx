import { useMemo, useState } from "react";
import { CalendarClock, Check, Plus, RefreshCcw, X } from "lucide-react";
import { ABSENCE_STEPS, BACKUP_STEPS } from "@ayzen/coaching-core";
import { Steps, StepNav } from "@/components/coaching/okas/form";
import { Empty, ErrorNote, Loading, PageHead, Pill, Seg } from "@/components/coaching/okas/ui";
import {
  useAbsenceRequests, useBackupRequests, useCreateAbsenceRequest, useCreateBackupRequest,
  useDecideAbsenceRequest, useDecideBackupRequest, type AbsenceRequestRow, type BackupRequestRow,
} from "@/lib/okas-api";

const TONE: Record<string, "good" | "warn" | "danger" | "muted"> = {
  pending: "warn", approved: "good", scheduled: "good", rejected: "danger",
  cancelled: "muted", completed: "good", declined: "danger",
};

/**
 * Two request queues in one screen, split by tabs:
 *  - pre-absence: the guardian/student signals a future gap BEFORE it is marked.
 *  - backup class: a missed session can be made up in another class.
 * Both are a plan, not a mark: approving one never writes attendance by itself.
 */
export default function Requests() {
  const [mode, setMode] = useState<"absence" | "backup">("absence");
  const [status, setStatus] = useState<"pending" | "all">("pending");
  const [formOpen, setFormOpen] = useState(false);

  return (
    <>
      <PageHead
        eyebrow="Requests"
        title="Absence & backup classes"
        sub="Students or guardians tell you in advance. Nothing is marked absent until someone decides and the date arrives."
        actions={<button type="button" className="okas-btn" data-variant="primary" onClick={() => setFormOpen((v) => !v)}><Plus size={14} /> New request</button>}
      />

      <div className="okas-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === "absence"} data-active={mode === "absence"} onClick={() => setMode("absence")}><CalendarClock size={13} /> Pre-absence</button>
        <button type="button" role="tab" aria-selected={mode === "backup"} data-active={mode === "backup"} onClick={() => setMode("backup")}><RefreshCcw size={13} /> Backup class</button>
      </div>

      <div className="okas-toolbar">
        <Seg
          options={[{ key: "pending", label: "Pending" }, { key: "all", label: "All" }]}
          value={status}
          onChange={(v) => setStatus(v as "pending" | "all")}
        />
        <span className="okas-hint">Approve korle oi date er attendance record toiri hoy, present default thake.</span>
      </div>

      {formOpen && (mode === "absence" ? <AbsenceForm onDone={() => setFormOpen(false)} /> : <BackupForm onDone={() => setFormOpen(false)} />)}

      {mode === "absence"
        ? <AbsenceList status={status === "pending" ? "pending" : undefined} />
        : <BackupList status={status === "pending" ? "pending" : undefined} />}
    </>
  );
}

function AbsenceForm({ onDone }: { onDone: () => void }) {
  const create = useCreateAbsenceRequest();
  const [tab, setTab] = useState(0);
  const [studentId, setStudentId] = useState("");
  const [fromDate, setFrom] = useState("");
  const [toDate, setTo] = useState("");
  const [reason, setReason] = useState("");
  const errors: Record<string, string> = {};
  if (!Number(studentId)) errors.studentId = "Student id required";
  if (!fromDate) errors.fromDate = "Pick a start date";
  if (!toDate) errors.toDate = "Pick an end date";
  else if (fromDate && toDate < fromDate) errors.toDate = "End is before start";
  const bad = Object.keys(errors).length > 0;

  return (
    <section className="okas-card" style={{ marginBottom: 12 }}>
      <div className="okas-card-head"><div className="okas-card-title">New pre-absence request</div></div>
      <div className="okas-card-body">
        <Steps steps={ABSENCE_STEPS} current={tab} onGo={setTab} errors={errors} />
        <div className="okas-form-grid">
          {tab === 0 && <label className="okas-span"><span>Student id</span><input className="okas-input" inputMode="numeric" value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="e.g. 42" /></label>}
          {tab === 1 && <>
            <label><span>From</span><input className="okas-input" type="date" value={fromDate} onChange={(e) => setFrom(e.target.value)} /></label>
            <label><span>To</span><input className="okas-input" type="date" value={toDate} onChange={(e) => setTo(e.target.value)} /></label>
          </>}
          {tab === 2 && <label className="okas-span"><span>Reason</span><input className="okas-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Family trip, fever, exam leave…" /></label>}
        </div>
        {bad && tab === ABSENCE_STEPS.length - 1 && <p role="alert" className="okas-err">{Object.values(errors)[0]}</p>}
        {create.isError && <p role="alert" className="okas-err">{(create.error as Error).message}</p>}
        <StepNav
          current={tab} total={ABSENCE_STEPS.length}
          onBack={() => setTab((t) => Math.max(0, t - 1))}
          onNext={() => setTab((t) => t + 1)}
          busy={create.isPending}
          submitLabel="Submit request"
          onFinish={() => {
            if (bad) { setTab(0); return; }
            create.mutate({ studentId: Number(studentId), fromDate, toDate, reason }, { onSuccess: onDone });
          }}
        />
      </div>
    </section>
  );
}

function BackupForm({ onDone }: { onDone: () => void }) {
  const create = useCreateBackupRequest();
  const [tab, setTab] = useState(0);
  const [studentId, setStudentId] = useState("");
  const [requestedFor, setFor] = useState("");
  const [reason, setReason] = useState("");
  const errors: Record<string, string> = {};
  if (!Number(studentId)) errors.studentId = "Student id required";

  return (
    <section className="okas-card" style={{ marginBottom: 12 }}>
      <div className="okas-card-head"><div className="okas-card-title">New backup class request</div></div>
      <div className="okas-card-body">
        <Steps steps={BACKUP_STEPS} current={tab} onGo={setTab} errors={errors} />
        <div className="okas-form-grid">
          {tab === 0 && <label className="okas-span"><span>Student id</span><input className="okas-input" inputMode="numeric" value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="e.g. 42" /></label>}
          {tab === 1 && <>
            <label><span>Preferred date</span><input className="okas-input" type="date" value={requestedFor} onChange={(e) => setFor(e.target.value)} /></label>
            <label className="okas-span"><span>Reason</span><input className="okas-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Missed Thursday class" /></label>
          </>}
        </div>
        {create.isError && <p role="alert" className="okas-err">{(create.error as Error).message}</p>}
        <StepNav
          current={tab} total={BACKUP_STEPS.length}
          onBack={() => setTab((t) => Math.max(0, t - 1))}
          onNext={() => setTab((t) => t + 1)}
          busy={create.isPending}
          submitLabel="Submit request"
          onFinish={() => {
            if (errors.studentId) { setTab(0); return; }
            create.mutate({ studentId: Number(studentId), requestedFor: requestedFor || undefined, reason }, { onSuccess: onDone });
          }}
        />
      </div>
    </section>
  );
}

function AbsenceList({ status }: { status?: string }) {
  const q = useAbsenceRequests(status);
  const decide = useDecideAbsenceRequest();
  const rows = useMemo(() => q.data?.requests ?? [], [q.data]);

  if (q.isLoading) return <Loading rows={3} />;
  if (q.isError) return <ErrorNote onRetry={() => q.refetch()}>Requests load hoyni.</ErrorNote>;
  if (rows.length === 0) return <Empty title="No pre-absence request">Guardian theke asha request ekhane dekhabe.</Empty>;

  return (
    <div className="okas-table">
      <div className="okas-table-head" data-cols="req"><span>Student</span><span>Dates</span><span>Reason</span><span>Status</span><span /></div>
      {rows.map((r: AbsenceRequestRow) => (
        <div className="okas-table-row" data-cols="req" key={r.id}>
          <span><b>{r.studentName}</b><em className="okas-hint" style={{ display: "block" }}>{r.batchName ?? "no batch"}</em></span>
          <span>{r.fromDate}{r.toDate !== r.fromDate ? ` → ${r.toDate}` : ""}</span>
          <span>{r.reason ?? "—"}</span>
          <span><Pill tone={TONE[r.status] ?? "muted"}>{r.status}</Pill></span>
          <span style={{ display: "flex", gap: 6 }}>
            {r.status === "pending" && (
              <>
                <button type="button" className="okas-btn" data-size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, action: "approve" })}><Check size={13} /> Approve</button>
                <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, action: "reject" })}><X size={13} /></button>
              </>
            )}
          </span>
        </div>
      ))}
      {decide.isError && <p role="alert" className="okas-err" style={{ padding: 12 }}>{(decide.error as Error).message}</p>}
    </div>
  );
}

function BackupList({ status }: { status?: string }) {
  const q = useBackupRequests(status);
  const decide = useDecideBackupRequest();
  const rows = useMemo(() => q.data?.requests ?? [], [q.data]);

  if (q.isLoading) return <Loading rows={3} />;
  if (q.isError) return <ErrorNote onRetry={() => q.refetch()}>Requests load hoyni.</ErrorNote>;
  if (rows.length === 0) return <Empty title="No backup class request">Missed class er makeup request ekhane ashbe.</Empty>;

  return (
    <div className="okas-table">
      <div className="okas-table-head" data-cols="req"><span>Student</span><span>Wanted for</span><span>Batch</span><span>Status</span><span /></div>
      {rows.map((r: BackupRequestRow) => (
        <div className="okas-table-row" data-cols="req" key={r.id}>
          <span><b>{r.studentName}</b></span>
          <span>{r.requestedFor ?? "any class"}</span>
          <span>{r.batchName ?? "—"}</span>
          <span><Pill tone={TONE[r.status] ?? "muted"}>{r.status}</Pill></span>
          <span style={{ display: "flex", gap: 6 }}>
            {r.status === "pending" && (
              <>
                <button type="button" className="okas-btn" data-size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, action: "approve" })}><Check size={13} /> Approve</button>
                <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, action: "reject" })}><X size={13} /></button>
              </>
            )}
          </span>
        </div>
      ))}
      {decide.isError && <p role="alert" className="okas-err" style={{ padding: 12 }}>{(decide.error as Error).message}</p>}
    </div>
  );
}
