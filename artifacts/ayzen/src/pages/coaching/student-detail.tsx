import { useEffect, useState } from "react";
import { Link } from "wouter";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { useBatches } from "@/lib/coaching-api";
import { useDropEnrollment, useEnrollExisting, useStudent } from "@/lib/coaching-students-api";
import {
  buildInviteUrl,
  createStudentInvite,
  listStudentInvites,
  revokeStudentInvite,
  type CreatedInvite,
  type InviteSummary,
} from "@/lib/student-link-api";
import { Av, Card, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Select } from "@/components/coaching/okas/form";

const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;

const INVITE_STATE_TONE: Record<InviteSummary["state"], "good" | "warn" | "muted" | "danger"> = {
  active: "good",
  used: "muted",
  expired: "warn",
  revoked: "danger",
};

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
}

/**
 * Teacher-side portal access. The generated code is held in component state
 * only, so it disappears on reload / navigation and can never be read back from
 * the server: regenerate to get a fresh one. That is the one-time reveal.
 */
/**
 * Teacher-side portal access.
 *
 * Generates a one-time INVITE LINK for exactly one student. The raw link is
 * held in component state only, so it disappears on reload / navigation and can
 * never be read back from the server: regenerate to get a fresh one. That is
 * the one-time reveal, and it is why only a hash of the token is stored.
 */
function PortalAccessCard({ studentId }: { studentId: number }) {
  const [invites, setInvites] = useState<InviteSummary[]>([]);
  const [portalUserId, setPortalUserId] = useState<number | null>(null);
  const [revealed, setRevealed] = useState<{ invite: CreatedInvite; url: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  async function refresh() {
    try {
      const out = await listStudentInvites(studentId);
      setInvites(out.invites);
      setPortalUserId(out.portalUserId);
      setError(null);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  async function generate() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const created = await createStudentInvite(studentId);
      setRevealed({ invite: created, url: buildInviteUrl(created.path) });
      await refresh();
    } catch (err) {
      setError(err as Error);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(inviteId: number) {
    if (!window.confirm("Cancel this invite link? The student will not be able to use it.")) return;
    setBusy(true);
    try {
      await revokeStudentInvite(studentId, inviteId);
      if (revealed?.invite.id === inviteId) setRevealed(null);
      await refresh();
    } catch (err) {
      setError(err as Error);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Card title="Portal access" sub={portalUserId ? "Linked to a login" : "Not linked yet"}>
      <div className="okas-card-body" style={{ paddingTop: 0, display: "flex", flexDirection: "column", gap: 12 }}>
        {loading ? <p className="okas-hint">Loading...</p> : null}

        {!loading && portalUserId ? (
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <Pill tone="good" dot>Linked</Pill>
            <span className="okas-hint">This student can already sign in to the portal.</span>
          </div>
        ) : null}

        {!loading && !portalUserId ? (
          <>
            <p className="okas-hint">
              Generate a one-time invite link and send it to the student. They open it, set their own email and
              password, and their account is created and linked to this student record. The link works once and
              expires on its own.
            </p>

            {revealed ? (
              <div
                style={{
                  border: "1px solid var(--ok-line)",
                  borderRadius: 10,
                  padding: 10,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  background: "var(--ok-soft, rgba(0,0,0,0.02))",
                }}
              >
                <div style={{ display: "flex", gap: 6, alignItems: "center", justifyContent: "space-between" }}>
                  <span className="okas-hint">Send this once. It cannot be shown again.</span>
                  <Pill tone="warn">One-time</Pill>
                </div>
                <code
                  style={{ fontSize: 12, lineHeight: 1.5, wordBreak: "break-all" }}
                  aria-label="Student invite link"
                >
                  {revealed.url}
                </code>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <button type="button" className="okas-btn" data-size="sm" data-variant="primary" onClick={copy}>
                    {copied ? "Copied" : "Copy link"}
                  </button>
                  <span className="okas-hint">Expires {when(revealed.invite.expiresAt)}</span>
                </div>
                <span className="okas-hint">
                  Only a hash of this token is stored. If the link is lost, regenerate and the old one stops working.
                </span>
              </div>
            ) : null}

            <div>
              <button
                type="button"
                className="okas-btn"
                data-variant={revealed ? "ghost" : "primary"}
                disabled={busy}
                onClick={generate}
              >
                {revealed ? "Generate new link" : "Generate invite link"}
              </button>
            </div>
          </>
        ) : null}

        {invites.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid var(--ok-line)", paddingTop: 10 }}>
            <span className="okas-hint">Recent invites</span>
            {invites.slice(0, 5).map((inv) => (
              <div key={inv.id} className="okas-rowline" style={{ alignItems: "center" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500 }}>#{inv.id}</div>
                  <div className="okas-hint">
                    {inv.claimedEmail ? `Claimed by ${inv.claimedEmail}` : `Created ${when(inv.createdAt)}`}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <Pill tone={INVITE_STATE_TONE[inv.state]} dot>{inv.state}</Pill>
                  {inv.state === "active" ? (
                    <button
                      type="button"
                      className="okas-btn"
                      data-size="sm"
                      data-variant="ghost"
                      disabled={busy}
                      onClick={() => revoke(inv.id)}
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {error ? <ErrorNote error={error} onRetry={refresh} /> : null}
      </div>
    </Card>
  );
}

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
          {can(role, "students.enroll") ? <PortalAccessCard studentId={s.id} /> : null}
        </div>
      </div>
    </>
  );
}
