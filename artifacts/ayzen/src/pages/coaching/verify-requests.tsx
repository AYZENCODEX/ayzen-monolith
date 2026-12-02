import { useState } from "react";
import { Link } from "wouter";
import { PAYMENT_LIMITS } from "@ayzen/coaching-core";
import { PhoneLink, StatusBadge, dueText, lateText, monthLabel, taka } from "@/components/coaching/payment-parts";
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
    <li className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">
            <Link href={`/coaching/students/view/${c.studentId}`} className="underline-offset-2 hover:underline">{c.fullName}</Link>
            {c.nickname && <span className="ml-1 text-sm font-normal text-muted-foreground">({c.nickname})</span>}
          </p>
          <p className="text-sm text-muted-foreground">{c.batchName} · {monthLabel(c.period)} · invoice {c.number}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">{taka(c.amount)}</p>
          <p className="text-xs text-muted-foreground">Due {dueText(c.dueAt)}{late ? ` · ${late}` : ""}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge display="claimed" />
        <span className="text-muted-foreground">{SOURCE[c.source] ?? c.source} · {claimedOn(c.claimedAt)}</span>
        <PhoneLink phone={c.phone} />
      </div>
      {c.note && <p className="rounded-md bg-muted p-2 text-sm">{c.note}</p>}

      {rejecting ? (
        <div className="space-y-2">
          <label htmlFor={`reason-${c.paymentId}`} className="text-sm">Reason (optional, shown to you later)</label>
          <input id={`reason-${c.paymentId}`} className="w-full rounded-md border bg-background px-3 py-2 text-sm" maxLength={PAYMENT_LIMITS.noteMax}
            placeholder="e.g. Cash not received" value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex gap-2">
            <button className="rounded-md bg-red-600 px-3 py-1.5 text-sm text-white disabled:opacity-50" disabled={review.isPending}
              onClick={() => review.mutate({ paymentId: c.paymentId, action: "reject", reason })}>{review.isPending ? "Rejecting..." : "Reject claim"}</button>
            <button className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted" disabled={review.isPending} onClick={() => setRejecting(false)}>Back</button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50" disabled={review.isPending} onClick={confirm}>
            {review.isPending ? "Saving..." : "Confirm: money received"}
          </button>
          <button className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50" disabled={review.isPending} onClick={() => setRejecting(true)}>Not received</button>
        </div>
      )}
      {review.isError && <p role="alert" className="text-xs text-red-500">{(review.error as CoachingApiError).message}</p>}
    </li>
  );
}

export default function VerifyRequests() {
  const { data, isLoading, isError, refetch } = useClaims();
  return (
    <div className="space-y-4">
      {isLoading && <p className="text-sm text-muted-foreground">Loading requests...</p>}
      {isError && <p className="text-sm text-red-500">Could not load requests. <button className="underline" onClick={() => refetch()}>Retry</button></p>}
      {data && data.claims.length === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No payment claims waiting. Claims show up here when a guardian says they paid cash. <Link href="/coaching/payments/due" className="underline">Open the due list</Link>
        </div>
      )}
      {data && data.claims.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground">{data.claims.length} {data.claims.length === 1 ? "claim" : "claims"} waiting, oldest first. Confirm only after the cash is in your hand.</p>
          <ul className="grid gap-3 sm:grid-cols-2">{data.claims.map((c) => <ClaimCard key={c.paymentId} c={c} />)}</ul>
        </>
      )}
    </div>
  );
}
