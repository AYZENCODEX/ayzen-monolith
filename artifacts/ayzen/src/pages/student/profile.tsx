import { Link } from "wouter";
import { LogOut, ShieldCheck } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import { useOverview, useInvoices, money, prettyDay } from "@/lib/student-app-api";

export default function StudentProfilePage() {
  const overview = useOverview();
  const invoices = useInvoices();
  const profile = overview.data?.profile;
  const dues = overview.data?.dues;
  const paid = (invoices.data?.invoices ?? [])
    .filter((inv) => inv.amountPaid > 0)
    .slice(0, 3);

  return (
    <>
      <StudentPageHead eyebrow="Profile" title="Your account" sub="What the coaching office has on file" back="/student/more" />

      <section className="student-profile-head">
        <span className="student-avatar">
          {(profile?.fullName ?? "S")
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase())
            .join("")}
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{profile?.fullName ?? "Student"}</div>
          <div style={{ fontSize: 11.5, color: "var(--ok-muted)", marginTop: 2 }}>
            {profile?.studentCode ?? ""} · {profile?.programName ?? "Okass"}
          </div>
        </div>
      </section>

      <section className="student-list" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
        <Field label="Batches" value={profile?.batchName || "Not enrolled in a batch"} />
        <Field label="Enrolled on" value={profile?.enrolledOn ? prettyDay(profile.enrolledOn, { year: true }) : "Not recorded"} />
        <Field label="Guardian" value={profile?.guardianName || "Not recorded"} />
        <Field label="Guardian phone" value={profile?.guardianPhone || "Not recorded"} />
        <Field label="Status" value={profile?.isActive ? "Active" : "Inactive"} />
        <Field label="Amount paid to date" value={money((invoices.data?.invoices ?? []).reduce((sum, inv) => sum + inv.amountPaid, 0), "BDT")} />
        <Field label="Outstanding" value={dues ? money(dues.outstanding, dues.currency) : "--"} />
      </section>

      {paid.length > 0 && (
        <section>
          <div className="student-label" style={{ marginBottom: 7 }}>
            Recent payments
          </div>
          <div className="student-list">
            {paid.map((inv) => (
              <div key={inv.id} className="student-row">
                <span className="student-row-main">
                  <span className="student-row-title">{inv.invoiceNumber}</span>
                  <span className="student-row-sub">{inv.payments[0]?.method ?? "payment"}</span>
                </span>
                <span className="student-row-right">
                  <span style={{ fontSize: 12.5, fontWeight: 650 }}>{money(inv.amountPaid, inv.currency)}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="student-list" style={{ padding: 14, display: "flex", gap: 10, alignItems: "flex-start" }}>
        <ShieldCheck size={16} style={{ color: "var(--ok-accent)", flex: "none", marginTop: 2 }} />
        <p style={{ fontSize: 11.5, color: "var(--ok-text-2)", lineHeight: 1.5 }}>
          You can only see your own record. Marks, fees and attendance come live from the coaching office, so nothing
          here is a copy.
        </p>
      </section>

      <Link href="/login" className="student-btn-ghost" style={{ borderColor: "var(--ok-line-2)", color: "var(--ok-text-2)", textDecoration: "none", width: "100%" }}>
        <LogOut size={14} /> Sign out
      </Link>
    </>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
      <span className="student-label">{label}</span>
      <span style={{ fontSize: 12.5, fontWeight: 600, textAlign: "right" }}>{value}</span>
    </div>
  );
}
