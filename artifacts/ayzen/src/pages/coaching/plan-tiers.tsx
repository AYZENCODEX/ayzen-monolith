import { useState } from "react";
import { Check, Info, Pencil, RotateCcw } from "lucide-react";
import { ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { usePlanTiers, useUpdatePlanTier, type PlanTier } from "@/lib/okas-api";

const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;
/** Never print 0 for a price the owner has not stated. */
const priceText = (t: PlanTier) =>
  t.priceBdt != null ? taka(t.priceBdt) : t.priceLabel ?? "price not set";

export default function PlanTiers() {
  const { data, isLoading, isError, refetch } = usePlanTiers();

  return (
    <>
      <PageHead
        eyebrow="Subscription"
        title="Okas plans"
        sub="Every taka value here is exactly what the owner stated. A plan with no decided price shows 'price not set', never 0."
      />

      <div className="okas-card" style={{ marginBottom: 12 }}>
        <div className="okas-card-body" style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <Info size={14} style={{ flex: "none", marginTop: 2 }} />
          <p className="okas-hint" style={{ margin: 0 }}>
            Go 1,250 · Go+ 1,750 · Go Premium 3,000 · XP 2,500 · XP+ 3,500 · Hexa 3,750 · Hexa+ 5,250 · Lite 625 BDT, all flat monthly rates as stated.
            Capacity is only shown where the owner gave a number (Go 50, Premium 100, XP 200, Hexa 300, Lite 50). Go+, XP+ and Hexa+ show "student cap not set" until that is decided.
            Edits here are workspace overrides, applied immediately and reversible with Reset to stated.
          </p>
        </div>
      </div>

      {isLoading && <Loading rows={3} />}
      {isError && <ErrorNote onRetry={() => refetch()}>Plans load hoyni.</ErrorNote>}

      {data && (
        <div className="okas-tiers">
          {data.tiers.map((t) => <TierCard key={t.key} t={t} />)}
        </div>
      )}
    </>
  );
}

function TierCard({ t }: { t: PlanTier }) {
  const update = useUpdatePlanTier();
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState(t.priceBdt != null ? String(t.priceBdt) : "");
  const [limit, setLimit] = useState(t.studentLimit != null ? String(t.studentLimit) : "");

  const dirty = price !== (t.priceBdt != null ? String(t.priceBdt) : "") || limit !== (t.studentLimit != null ? String(t.studentLimit) : "");

  function save() {
    update.mutate(
      { key: t.key, priceBdt: price.trim() === "" ? null : Number(price), studentLimit: limit.trim() === "" ? null : Number(limit) },
      { onSuccess: () => setEditing(false) },
    );
  }

  return (
    <article className="okas-tier" data-override={!!t.override}>
      <div className="okas-tier-top">
        <div>
          <div className="okas-tier-name">{t.name}</div>
          <div className="okas-tier-key">{t.key}</div>
        </div>
        {t.override ? <Pill tone="info">override</Pill> : t.priceBdt == null ? <Pill tone="muted">price not set</Pill> : null}
      </div>

      <div className="okas-tier-price">{priceText(t)}</div>
      <div className="okas-tier-limit">
        {t.studentLimit != null ? `${t.studentLimit} students` : "student cap not set"}
        {t.basis ? ` · ${t.basis}` : ""}
      </div>

      {t.override && (
        <div className="okas-hint" style={{ marginTop: 6 }}>
          stated: {t.stated.priceBdt != null ? taka(t.stated.priceBdt) : "not set"}
          {t.stated.studentLimit != null ? ` / ${t.stated.studentLimit} students` : ""}
        </div>
      )}

      {editing ? (
        <div className="okas-form-grid" style={{ marginTop: 10 }}>
          <label><span>Price ৳</span><input className="okas-input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="leave empty = not set" /></label>
          <label><span>Student cap</span><input className="okas-input" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="leave empty = not set" /></label>
          <div className="okas-span" style={{ display: "flex", gap: 8 }}>
            <button type="button" className="okas-btn" data-variant="primary" disabled={!dirty || update.isPending} onClick={save}>
              <Check size={13} /> {update.isPending ? "Saving…" : "Save"}
            </button>
            <button type="button" className="okas-btn" data-variant="ghost" onClick={() => setEditing(false)}>Cancel</button>
          </div>
          {update.isError && <p role="alert" className="okas-err okas-span">{(update.error as Error).message}</p>}
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button type="button" className="okas-btn" data-size="sm" onClick={() => setEditing(true)}><Pencil size={13} /> Adjust</button>
          {t.override && (
            <button
              type="button"
              className="okas-btn"
              data-size="sm"
              data-variant="ghost"
              disabled={update.isPending}
              onClick={() => update.mutate({ key: t.key, priceBdt: null, studentLimit: null })}
            >
              <RotateCcw size={13} /> Reset to stated
            </button>
          )}
        </div>
      )}
    </article>
  );
}
