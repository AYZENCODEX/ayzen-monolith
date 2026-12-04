import { useState } from "react";
import { Link } from "wouter";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { useBatches } from "@/lib/coaching-api";
import { useDropEnrollment, useEnrollExisting, useStudent } from "@/lib/coaching-students-api";
import { Av, Card, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Select } from "@/components/coaching/okas/form";

const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="okas-rowline">
      <span className="okas-rowline-k">{label}</span>
      <span className="okas-rowline-v" style={{ fontWeight: 450, textAlign: "right" }}>{value}</span>
    </div>
  );
}

export default function StudentDetail({ id }: { id: number }) {
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : "";
  const { data, isLoading, isError } = useStudent(id);
  const batches = useBatches("active");
  const enrollExisting = useEnrollExisting(id);
  const drop = useDropEnrollment();
  const [pick, setPick] = useState("");

  if (isLoading) return <Loading rows={4} />;
  if (isError || !data) {
    return (
      <Empty title="Student not found" action={<Link href="/coaching/students" className="okas-btn">Back to students</Link>}>
        This student may have been removed, or the link is wrong.
      </Empty>
    );
  }

  const { student: s, guardians, enrollments } = data;
  const activeBatchIds = new Set(enrollments.filter((e) => e.status === "active").map((e) => e.batchId));
  const options = (batches.data ?? []).filter((b) => !activeBatchIds.has(b.id));

  function onDrop(enrollmentId: number, name: string) {
    if (window.confirm(`Remove ${s.fullName} from ${name}? This frees the seat. Their history is kept.`)) drop.mutate(enrollmentId);
  }

  return (
    <>
      <PageHead
        eyebrow="Students"
        title={`${s.fullName}${s.nickname ? ` (${s.nickname})` : ""}`}
        sub="Profile, guardian contacts and batch enrollments."
        actions={can(role, "students.enroll") ? <Link href={`/coaching/students/edit/${s.id}`} className="okas-btn">Edit</Link> : null}
      />
      <div className="okas-form-shell">
        <div className="okas-form-main">
          <Card title="Student" sub="As recorded at admission">
            <div className="okas-card-body" style={{ paddingTop: 0 }}>
              <Row label="School/college" value={s.schoolCollege} />
              <Row label="Curriculum" value={s.curriculum} />
              <Row label="Father" value={s.fatherName} />
              <Row label="Mother" value={s.motherName} />
              <Row label="Address" value={s.address} />
              <Row label="Residential" value={s.residentialAddress} />
            </div>
          </Card>

          <Card title="Batches" sub={`${enrollments.filter((e) => e.status === "active").length} active`}>
            <div className="okas-card-body" style={{ paddingTop: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              {enrollments.length === 0 && <p className="okas-hint">Not enrolled in any batch.</p>}
              {enrollments.map((e) => (
                <div key={e.id} className="okas-rowline" style={e.status === "dropped" ? { opacity: 0.6 } : undefined}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 550 }}>
                      {e.batchName}{e.status === "dropped" && <span className="okas-hint"> (left)</span>}
                    </div>
                    <div className="okas-hint">
                      {taka(e.monthlyFee)}/mo{e.feeOverride !== null && " (custom fee)"} · joined {e.joinedAt}
                    </div>
                  </div>
                  {e.status === "active" && can(role, "batches.manage") && (
                    <button onClick={() => onDrop(e.id, e.batchName)} disabled={drop.isPending} className="okas-btn" data-size="sm" data-variant="ghost">Remove</button>
                  )}
                </div>
              ))}
              {drop.isError && <p role="alert" className="okas-err">{(drop.error as Error).message}</p>}

              {can(role, "students.enroll") && options.length > 0 && (
                <div style={{ display: "flex", gap: 8, alignItems: "flex-end", paddingTop: 10, borderTop: "1px solid var(--ok-line)" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Select id="add-batch" ariaLabel="Enroll in another batch" value={pick} onChange={setPick}>
                      <option value="">Enroll in another batch...</option>
                      {options.map((b) => (
                        <option key={b.id} value={b.id} disabled={b.enrolled >= b.capacity}>
                          {b.name} ({b.enrolled}/{b.capacity}){b.enrolled >= b.capacity ? " — full" : ""}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <button disabled={!pick || enrollExisting.isPending} className="okas-btn" data-variant="primary"
                    onClick={() => enrollExisting.mutate({ batchId: Number(pick), feeOverride: null }, { onSuccess: () => setPick("") })}>Enroll</button>
                </div>
              )}
              {enrollExisting.isError && <p role="alert" className="okas-err">{(enrollExisting.error as Error).message}</p>}
            </div>
          </Card>
        </div>

        <div className="okas-form-aside">
          <Card title="Guardian" sub="Payment reminders go here">
            <div className="okas-card-body" style={{ paddingTop: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              {guardians.length === 0 && <p className="okas-hint">No guardian saved.</p>}
              {guardians.map((g) => (
                <div key={g.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <Av name={g.name ?? g.phone} id={g.id} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 550 }}>{g.name ?? "—"}</div>
                      <div className="okas-hint">{g.relation} · {g.phone}</div>
                    </div>
                  </div>
                  <div><Pill tone={g.whatsappOptIn ? "good" : "muted"} dot>{g.whatsappOptIn ? "WhatsApp opted in" : "No WhatsApp"}</Pill></div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
