import { useState } from "react";
import { StudentPageHead } from "@/components/student/student-shell";
import {
  useRequests, useCreateRequest, prettyDay, prettyTime, todayIso, addDaysIso, type RequestRow, StudentApiError,
} from "@/lib/student-app-api";
import { Empty } from "@/components/coaching/okas/ui";

type Kind = "absence" | "backup";

const STATUS_TONE: Record<string, "good" | "danger" | "warn" | "muted"> = {
  approved: "good",
  rejected: "danger",
  pending: "warn",
  cancelled: "muted",
};

function describe(row: RequestRow): string {
  if (row.kind === "absence") {
    return row.toDate && row.toDate !== row.fromDate ? `${prettyDay(row.fromDate ?? "")} to ${prettyDay(row.toDate)}` : prettyDay(row.fromDate ?? "");
  }
  return `${prettyDay(row.fromDate ?? "")} to ${prettyDay(row.preferredDate ?? "")}${row.preferredTime ? `, ${prettyTime(row.preferredTime)}` : ""}`;
}

export default function StudentRequestsPage() {
  const requests = useRequests();
  const create = useCreateRequest();
  const [kind, setKind] = useState<Kind>("absence");
  const [fromDate, setFromDate] = useState(addDaysIso(todayIso(), 1));
  const [toDate, setToDate] = useState(addDaysIso(todayIso(), 1));
  const [missedDate, setMissedDate] = useState(addDaysIso(todayIso(), -1));
  const [preferredDate, setPreferredDate] = useState(addDaysIso(todayIso(), 2));
  const [preferredTime, setPreferredTime] = useState("");
  const [reason, setReason] = useState("");

  const error = create.error as StudentApiError | null;
  const rows = requests.data?.requests ?? [];

  const submit = () => {
    if (kind === "absence") {
      create.mutate({ kind, fromDate, toDate, reason: reason.trim() });
    } else {
      create.mutate({ kind, missedDate, preferredDate, preferredTime: preferredTime || null, reason: reason.trim() });
    }
  };

  return (
    <>
      <StudentPageHead eyebrow="Requests" title="Absence & backup" sub="Tell the office before you miss a class" />

      <section className="student-list" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 11 }}>
        <div className="student-grid-2">
          <button type="button" className="student-pick" data-on={kind === "absence" ? "1" : "0"} onClick={() => setKind("absence")}>
            <b>Pre-absence</b>
            <span>I will miss class</span>
          </button>
          <button type="button" className="student-pick" data-on={kind === "backup" ? "1" : "0"} onClick={() => setKind("backup")}>
            <b>Backup class</b>
            <span>Make up a missed one</span>
          </button>
        </div>

        {kind === "absence" ? (
          <>
            <label className="okas-field">
              <span className="okas-label">From</span>
              <input className="okas-input" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </label>
            <label className="okas-field">
              <span className="okas-label">To</span>
              <input className="okas-input" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </label>
          </>
        ) : (
          <>
            <label className="okas-field">
              <span className="okas-label">Class I missed</span>
              <input className="okas-input" type="date" value={missedDate} onChange={(e) => setMissedDate(e.target.value)} />
            </label>
            <label className="okas-field">
              <span className="okas-label">Preferred backup date</span>
              <input className="okas-input" type="date" value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} />
            </label>
            <label className="okas-field">
              <span className="okas-label">Preferred time (optional)</span>
              <input className="okas-input" type="time" value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)} />
            </label>
          </>
        )}

        <label className="okas-field">
          <span className="okas-label">Reason</span>
          <textarea
            className="okas-textarea"
            rows={3}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Short reason so the office can decide"
          />
        </label>

        {error && (
          <div className="okas-err" role="alert">
            {error.message}
          </div>
        )}
        {create.isSuccess && (
          <div className="okas-note" role="status">
            Sent. You will see the office decision here.
          </div>
        )}

        <button
          type="button"
          className="student-btn-light"
          style={{ background: "var(--ok-accent)", color: "#fff", width: "100%" }}
          disabled={create.isPending || reason.trim().length < 3}
          onClick={submit}
        >
          {create.isPending ? "Sending..." : "Submit request"}
        </button>
      </section>

      <section>
        <div className="student-label" style={{ marginBottom: 7 }}>
          My requests
        </div>
        <div className="student-list">
          {requests.isLoading ? (
            <div style={{ padding: 14, fontSize: 12.5, color: "var(--ok-muted)" }}>Loading requests...</div>
          ) : rows.length === 0 ? (
            <div style={{ padding: 14 }}>
              <Empty title="No requests yet">Anything you send shows up here with the office decision.</Empty>
            </div>
          ) : (
            rows.map((row) => (
              <div key={row.id} className="student-row">
                <span className="student-row-main">
                  <span className="student-row-title">{row.kind === "absence" ? "Pre-absence" : "Backup class"}</span>
                  <span className="student-row-sub">
                    {describe(row)}
                    {row.reason ? ` · ${row.reason}` : ""}
                  </span>
                </span>
                <span className="student-row-right">
                  <span className="okas-pill" data-tone={STATUS_TONE[row.status] ?? "muted"}>
                    {row.status}
                  </span>
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </>
  );
}
