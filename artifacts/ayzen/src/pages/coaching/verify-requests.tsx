import { useState } from "react";
import { Link } from "wouter";
import { PAYMENT_LIMITS } from "@ayzen/coaching-core";
import { PhoneLink, StatusBadge, dueText, lateText, monthLabel, taka } from "@/components/coaching/payment-parts";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Field, Text } from "@/components/coaching/okas/form";
import { CoachingApiError } from "@/lib/coaching-api";
import { useClaims, useReviewClaim, type ClaimItem } from "@/lib/coaching-payments-api";

const SOURCE: Record<string, string> = { manual: "Recorded by you", whatsapp: "WhatsApp reply", gateway: "Online payment" };
const claimedOn = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" });

function ClaimCard({ c }: { c: ClaimItem }) {
  const review = useReviewClaim();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const late = lateText(c);
  const who = `${c.fullName} (${c.batchName}, ${c.period})`;

  function confirm() {
    if (window.confirm(`Confirm that you received ${taka(c.amount)} from ${who}? The invoice will be marked paid.`)) {
      review.mutate({ paymentId: c.paymentId, action: "confirm" });
    }
  }

  return (
    <div className="okas-card">
      <div className="okas-card-head">
        <div style={{ display: "flex", gap: 10, minWidth: 0 }}>
          <Av name={c.fullName} id={c.studentId} />
          <div style={{ minWidth: 0 }}>
            <div className="okas-card-title">
              <Link href={`/coaching/students/view/${c.studentId}`}>{c.fullName}</Link>
              {c.nickname && <span className="okas-hint"> ({c.nickname})</span>}
            </div>
            <div className="okas-card-sub">{c.batchName} · {monthLabel(c.period)} · invoice {c.number}</div>
          </div>
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div style={{ fontSize: 18, fontWeight: 650 }}>{taka(c.amount)}</div>
          <div className="okas-hint">Due {dueText(c.dueAt)}{late ? ` · ${late}` : ""}</div>
        </div>
      </div>
      <div className="okas-card-body" style={{ paddingTop: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <StatusBadge display="claimed" />
          {late && <Pill tone="danger" dot>{late}</Pill>}
          <span className="okas-hint">{SOURCE[c.source] ?? c.source} · {claimedOn(c.claimedAt)}</span>
          <PhoneLink phone={c.phone} />
        </div>
        {c.note && <p className="okas-note" data-tone="muted">{c.note}</p>}

        {rejecting ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Field id={`reason-${c.paymentId}`} label="Reason (optional, shown to you later)">
              <Text id={`reason-${c.paymentId}`} value={reason} onChange={setReason} placeholder="e.g. Cash not received" />
            </Field>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="okas-btn" data-variant="danger" disabled={review.isPending}
                onClick={() => review.mutate({ paymentId: c.paymentId, action: "reject", reason })}>
                {review.isPending ? "Rejecting..." : "Reject claim"}
              </button>
              <button className="okas-btn" data-variant="ghost" disabled={review.isPending} onClick={() => setRejecting(false)}>Back</button>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button className="okas-btn" data-variant="primary" disabled={review.isPending} onClick={confirm}>
              {review.isPending ? "Saving..." : "Confirm: money received"}
            </button>
            <button className="okas-btn" data-variant="ghost" disabled={review.isPending} onClick={() => setRejecting(true)}>Not received</button>
          </div>
        )}
        {review.isError && <p role="alert" className="okas-err">{(review.error as CoachingApiError).message}</p>}
      </div>
    </div>
  );
}

export default function VerifyRequests() {
  const { data, isLoading, isError, refetch } = useClaims();
  return (
    <>
      <PageHead eyebrow="Payments" title="Verify payments" sub="Cash claims from guardians. Confirm only after the money is in your hand." />
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {isLoading && <Loading rows={2} />}
        {isError && <ErrorNote onRetry={() => refetch()}>Could not load requests.</ErrorNote>}
        {data && data.claims.length === 0 && (
          <Empty title="No payment claims waiting" action={<Link href="/coaching/payments/due" className="okas-btn">Open the due list</Link>}>
            Claims show up here when a guardian says they paid cash.
          </Empty>
        )}
        {data && data.claims.length > 0 && (
          <>
            <p className="okas-hint">{data.claims.length} {data.claims.length === 1 ? "claim" : "claims"} waiting, oldest first.</p>
            <div className="okas-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))" }}>
              {data.claims.map((c) => <ClaimCard key={c.paymentId} c={c} />)}
            </div>
          </>
        )}
      </div>
    </>
  );
}
