import { Link, useLocation } from "wouter";
import type { StudentInput } from "@ayzen/coaching-core";
import { StudentForm } from "@/components/coaching/student-form";
import { useStudent, useUpdateStudent } from "@/lib/coaching-students-api";

export default function StudentEdit({ id }: { id: number }) {
  const [, navigate] = useLocation();
  const { data, isLoading, isError } = useStudent(id);
  const update = useUpdateStudent(id);
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading student...</p>;
  if (isError || !data) return <p className="text-sm text-red-500">Student not found. <Link href="/coaching/students" className="underline">Back to students</Link></p>;

  const g = data.guardians[0];
  const initial: Partial<StudentInput> = {
    ...data.student,
    guardianPhone: g?.phone ?? "", guardianName: g?.name ?? "", guardianRelation: g?.relation ?? "father",
  };
  async function onSubmit(v: StudentInput) {
    await update.mutateAsync(v);
    navigate(`/coaching/students/view/${id}`);
  }
  return <StudentForm mode="edit" initial={initial} onSubmit={onSubmit} />;
}
