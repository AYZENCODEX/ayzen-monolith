import { useState } from "react";
import { useLocation } from "wouter";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { StudentForm } from "@/components/coaching/student-form";
import { PageHead } from "@/components/coaching/okas/ui";
import { useEnrollNewStudent, type EnrollStudentBody } from "@/lib/coaching-students-api";

export default function StudentEnroll() {
  const [, navigate] = useLocation();
  const me = useCoachingMe().data;
  const canSetFee = !!me && "role" in me && can(me.role, "batches.manage");
  const enroll = useEnrollNewStudent();
  // ?batchId= comes from the "Enroll" button on a batch card
  const initialBatch = Number(new URLSearchParams(window.location.search).get("batchId")) || null;
  const [batchId, setBatchId] = useState<number | null>(initialBatch);
  const [formKey, setFormKey] = useState(0);
  const [saved, setSaved] = useState<string | null>(null);

  async function onSubmit(v: EnrollStudentBody, another: boolean) {
    const r = await enroll.mutateAsync(v);
    if (another) {
      setBatchId(v.batchId);            // keep the batch selected for the next student
      setFormKey((k) => k + 1);         // remount = empty form
      setSaved(`${v.fullName} enrolled.`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      navigate(`/coaching/students/view/${r.student.id}`);
    }
  }

  return (
    <>
      <PageHead
        eyebrow="Students"
        title="New admission"
        sub="Fill the student and guardian details, then pick the batch. Repeat admissions keep the batch selected."
      />
      {saved && <div className="okas-note" data-tone="good" role="status" style={{ marginBottom: 14 }}>{saved}</div>}
      <StudentForm key={formKey} mode="create" defaultBatchId={batchId} canSetFee={canSetFee} onSubmit={onSubmit} />
    </>
  );
}
