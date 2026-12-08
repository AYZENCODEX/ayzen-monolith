import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { useTeachers } from "@/lib/okas-api";
import { Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";

const bdt = (n: number) => `৳${n.toLocaleString("en-US")}`;

export default function TeacherDetail({ id, tab }: { id: number; tab: "info" | "pay" }) {
  const { data, isLoading, isError, refetch } = useTeachers();
  if (isLoading) return <Loading rows={4} />;
  if (isError || !data) return <ErrorNote onRetry={() => refetch()}>Could not load teachers.</ErrorNote>;
  const t = data.teachers.find((x) => x.id === id);
  if (!t) return <Empty title="Teacher not found">They may have been removed.</Empty>;
  const share = data.payroll > 0 ? Math.round((t.monthlyPay / data.payroll) * 100) : 0;
  return (
    <>
      <PageHead
        eyebrow={<Link href="/coaching/teachers"><ArrowLeft size={12} /> Teachers</Link>}
        title={t.fullName}
        sub={t.subjects || "No subjects listed"}
        actions={<Pill tone={t.status === "active" ? "good" : "muted"}>{t.status}</Pill>}
      />
      {tab === "info" ? (
        <div className="okas-card" style={{ padding: 16, display: "grid", gap: 10 }}>
          <Row k="Phone" v={t.phone} />
          <Row k="Email" v={t.email} />
          <Row k="Joined" v={t.joinedOn} />
          <Row k="Note" v={t.note} />
          <div>
            <div className="okas-hint" style={{ marginBottom: 6 }}>Batches</div>
            {t.batches.length === 0 ? <span className="okas-hint">Not assigned to any batch.</span> : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {t.batches.map((b) => <Link key={b.id} href={`/coaching/batches/view/${b.id}`} className="okas-btn" data-size="sm">{b.name}</Link>)}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="okas-card" style={{ padding: 16, display: "grid", gap: 10 }}>
          <Row k="Monthly pay" v={bdt(t.monthlyPay)} />
          <Row k="Share of payroll" v={`${share}% of ${bdt(data.payroll)}`} />
          <Row k="Batches taught" v={String(t.batches.length)} />
          <Row k="Pay per batch" v={t.batches.length ? bdt(Math.round(t.monthlyPay / t.batches.length)) : "—"} />
        </div>
      )}
    </>
  );
}

function Row({ k, v }: { k: string; v: string | null }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
      <span className="okas-hint">{k}</span>
      <span>{v || "—"}</span>
    </div>
  );
}
