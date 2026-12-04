/**
 * pages/receipt/entry.tsx — public receipt for a KYC or Game account (/receipt/kyc/:token, /receipt/game/:token).
 * The server returns the finished receipt config, so one page serves both kinds.
 */
import { useEffect, useState } from "react";
import { useParams } from "wouter";
import { kycReceiptApi, gameReceiptApi } from "@/lib/receipt-api";
import { FantasticReceiptView, FantasticReceiptLoading, FantasticReceiptError } from "@/components/receipt/fantastic-receipt-view";

type Cfg = React.ComponentProps<typeof FantasticReceiptView>;

export function EntryReceipt({ api }: { api: typeof kycReceiptApi }) {
  const { token } = useParams<{ token: string }>();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!token) return;
    api.getPublic(token).then(setD).catch((e: any) => setErr(e?.message ?? "This receipt link is invalid or has been revoked."));
  }, [token, api]);
  if (err) return <FantasticReceiptError message={err} />;
  if (!d) return <FantasticReceiptLoading />;
  const props: Cfg = {
    kicker: d.kicker, title: d.title, subtitle: d.subtitle, avatarLetter: d.avatarLetter,
    heroLabel: d.heroLabel, heroValue: d.heroValue, heroPositive: d.heroPositive,
    stats: (d.stats ?? []).map((s: any) => ({ ...s, color: s.color === "#0f9d58" ? "#34d399" : s.color === "#e4453a" ? "#f87171" : s.color })),
    notes: d.notes, receiptId: d.receiptId, issuedBy: d.issuedBy, generatedAt: d.generatedAt, pdfUrl: api.publicPdfUrl(token!),
  } as Cfg;
  return <FantasticReceiptView {...props} />;
}
