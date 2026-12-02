import { useState } from "react";
import { useLocation } from "wouter";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { StudentForm } from "@/components/coaching/student-form";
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
    <div className="space-y-3">
      {saved && <p role="status" className="mx-auto max-w-2xl rounded-md bg-muted px-3 py-2 text-sm">{saved}</p>}
      <StudentForm key={formKey} mode="create" defaultBatchId={batchId} canSetFee={canSetFee} onSubmit={onSubmit} />
    </div>
  );
}
