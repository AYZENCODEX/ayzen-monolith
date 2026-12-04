import { useState } from "react";
import {
  useAuditLog, useCompleteDataRequest, useConsents, useCreateDataRequest, useDataRequests,
  useSetConsent, type DataRequestRow,
} from "@/lib/coaching-console-api";
import { useStudents } from "@/lib/coaching-students-api";
import { Card, Empty, ErrorNote, Loading, PageHead, Pill, Stat, StatRow } from "@/components/coaching/okas/ui";
import { Area, Select } from "@/components/coaching/okas/form";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" }) : "—";

const KIND_LABEL: Record<DataRequestRow["kind"], string> = { export: "Data export", delete: "Deletion request" };
const REQ_TONE: Record<DataRequestRow["status"], "warn" | "good" | "muted"> = { pending: "warn", completed: "good", rejected: "muted" };

/** Phase 9 — privacy console: WhatsApp consent per guardian, data requests, and the audit trail. */

export default function Privacy() {
  const consents = useConsents();
  const requests = useDataRequests();
  const audit = useAuditLog();
  const students = useStudents({ search: "", batchId: null, enrolled: "active", offset: 0, limit: 200 });
  const setConsent = useSetConsent();
  const createReq = useCreateDataRequest();
  const complete = useCompleteDataRequest();

  const [reqStudent, setReqStudent] = useState("");
  const [reqKind, setReqKind] = useState<"export" | "delete">("export");
  const [reqNote, setReqNote] = useState("");
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const [doneNote, setDoneNote] = useState("");

  const err = setConsent.error ?? createReq.error ?? complete.error ?? consents.error ?? requests.error ?? audit.error ?? null;
  const cRows = consents.data ?? [];
  const optedOut = cRows.filter((c) => c.status === "opted_out").length;
  const pending = (requests.data ?? []).filter((r) => r.status === "pending").length;

  return (
    <>
      <PageHead
        eyebrow="Privacy"
        title="Privacy & data requests"
        sub="Who agreed to WhatsApp alerts, what a guardian asked us to export or delete, and who touched what."
      />

      <StatRow cols={3}>
        <Stat label="Consent recorded" value={String(cRows.filter((c) => c.status === "opted_in").length)} hint="guardians opted in" tone="accent" />
        <Stat label="Opted out" value={String(optedOut)} hint="no alerts are sent to them" tone={optedOut ? "warn" : undefined} />
        <Stat label="Open requests" value={String(pending)} hint="export or delete, awaiting you" tone={pending ? "warn" : undefined} />
      </StatRow>

      <Card title="WhatsApp consent" sub="A guardian who has not opted in gets no automated alerts. Record what they told you, with the source." flush>
        {consents.isLoading ? <Loading rows={3} /> : cRows.length === 0 ? (
          <Empty title="No guardians yet">Consent shows up here once you add guardians to a student.</Empty>
        ) : (
          <div>
            {cRows.map((c) => (
              <div key={`${c.guardian_id}-${c.status}`} className="okas-row" style={{ gap: 12, alignItems: "flex-start" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontWeight: 550 }}>{c.name}</p>
                  <p className="okas-hint" style={{ margin: "2px 0 0" }}>
                    {c.phone}{c.student_id ? ` · student #${c.student_id}` : ""}{c.source ? ` · via ${c.source}` : ""}
                  </p>
                  {c.note && <p className="okas-hint" style={{ margin: "2px 0 0" }}>{c.note}</p>}
                  <p className="okas-hint" style={{ margin: "2px 0 0" }}>Updated {when(c.updated_at)}</p>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                  <Pill tone={c.status === "opted_in" ? "good" : "danger"}>
                    {c.status === "opted_in" ? "Opted in" : "Opted out"}
                  </Pill>
                  <button className="okas-btn" data-size="sm" disabled={setConsent.isPending}
                    onClick={() => void setConsent.mutateAsync({
                      guardianId: c.guardian_id,
                      status: c.status === "opted_in" ? "opted_out" : "opted_in",
                      note: "Changed from the privacy console",
                    })}>
                    Mark {c.status === "opted_in" ? "opted out" : "opted in"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Data requests" sub="A guardian can ask for a copy of their child's data, or for it to be deleted. Record the request here and close it when done.">
        <div className="okas-grid2">
          <Select id="req-student" label="Student" value={reqStudent} onChange={setReqStudent}>
            <option value="">Pick a student</option>
            {(students.data?.students ?? []).map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
          </Select>
          <Select id="req-kind" label="Request" value={reqKind} onChange={(v) => setReqKind(v as "export" | "delete")}>
            <option value="export">Data export</option>
            <option value="delete">Deletion request</option>
          </Select>
        </div>
        <Area id="req-note" label="What the guardian asked" rows={2} value={reqNote} onChange={setReqNote}
          placeholder="Called on 4 Dec, wants everything we hold on her son." maxLength={300} />
        <button className="okas-btn" data-variant="primary"
          disabled={createReq.isPending || !reqStudent}
          onClick={async () => {
            try {
              await createReq.mutateAsync({ studentId: Number(reqStudent), kind: reqKind, note: reqNote });
              setReqStudent("");
              setReqNote("");
            } catch { /* shown below */ }
          }}>
          {createReq.isPending ? "Recording..." : "Record request"}
        </button>

        <div style={{ marginTop: 14 }}>
          {requests.isLoading ? <Loading rows={2} /> : (requests.data ?? []).length === 0 ? (
            <Empty title="No requests recorded">Nothing waiting on you.</Empty>
          ) : (
            (requests.data ?? []).map((r) => (
              <div key={r.id} className="okas-row" style={{ gap: 12, alignItems: "flex-start" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontWeight: 550 }}>
                    {r.student_name ?? `Student #${r.student_id}`} · {KIND_LABEL[r.kind]}
                  </p>
                  <p className="okas-hint" style={{ margin: "2px 0 0" }}>
                    Asked {when(r.requested_at)}{r.completed_at ? ` · closed ${when(r.completed_at)}` : ""}
                  </p>
                  {r.note && <p className="okas-hint" style={{ margin: "2px 0 0" }}>{r.note}</p>}
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                  <Pill tone={REQ_TONE[r.status]}>{r.status}</Pill>
                  {r.status === "pending" && (
                    noteFor === r.id ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: 6, width: 220 }}>
                        <Area id={`done-${r.id}`} label="What was done" rows={2} value={doneNote} onChange={setDoneNote} maxLength={300} />
                        <div className="okas-row" style={{ gap: 6 }}>
                          <button className="okas-btn" data-size="sm" data-variant="primary" disabled={complete.isPending}
                            onClick={async () => {
                              try {
                                await complete.mutateAsync({ id: r.id, note: doneNote });
                                setNoteFor(null);
                                setDoneNote("");
                              } catch { /* shown */ }
                            }}>
                            {complete.isPending ? "Closing..." : "Mark done"}
                          </button>
                          <button className="okas-btn" data-size="sm" onClick={() => setNoteFor(null)}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <button className="okas-btn" data-size="sm" onClick={() => { setNoteFor(r.id); setDoneNote(""); }}>
                        Mark done
                      </button>
                    )
                  )}
                </div>
              </div>
            ))
          )}
        </div>
        <p className="okas-hint" style={{ marginTop: 10 }}>
          Closing a request does not delete anything by itself. Delete the student from their page when the guardian has confirmed, and keep this record as proof of the request.
        </p>
      </Card>

      <Card title="Who changed what" sub="Every edit in this workspace, newest first." flush>
        {audit.isLoading ? <Loading rows={4} /> : (audit.data ?? []).length === 0 ? (
          <Empty title="Nothing logged yet">Actions appear here as you edit batches, students, payments and settings.</Empty>
        ) : (
          <div>
            {(audit.data ?? []).map((a) => (
              <div key={a.id} className="okas-row" style={{ gap: 10, alignItems: "center" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0 }}>{a.action.replace(/[._]/g, " ")}</p>
                  <p className="okas-hint" style={{ margin: "2px 0 0" }}>
                    {a.entity ? `${a.entity}${a.entity_id ? ` #${a.entity_id}` : ""}` : "workspace"} · {when(a.created_at)}
                  </p>
                </div>
                <span className="okas-hint">{a.actor_user_id ? "teacher" : "system"}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {err && <ErrorNote error={err} />}
    </>
  );
}
