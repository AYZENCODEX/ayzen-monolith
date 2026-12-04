import { Link, useLocation } from "wouter";
import type { StudentInput } from "@ayzen/coaching-core";
import { StudentForm } from "@/components/coaching/student-form";
import { ErrorNote, Loading, PageHead } from "@/components/coaching/okas/ui";
import { useStudent, useUpdateStudent } from "@/lib/coaching-students-api";

export default function StudentEdit({ id }: { id: number }) {
  const [, navigate] = useLocation();
  const { data, isLoading, isError } = useStudent(id);
  const update = useUpdateStudent(id);

  if (isLoading) {
    return (
      <>
        <PageHead eyebrow="Students" title="Edit student" />
        <Loading rows={5} />
      </>
    );
  }
  if (isError || !data) {
    return (
      <>
        <PageHead eyebrow="Students" title="Edit student" />
        <ErrorNote>Student not found. <Link href="/coaching/students" className="okas-link">Back to students</Link></ErrorNote>
      </>
    );
  }

  const g = data.guardians[0];
  const initial: Partial<StudentInput> = {
    ...data.student,
    guardianPhone: g?.phone ?? "", guardianName: g?.name ?? "", guardianRelation: g?.relation ?? "father",
  };
  async function onSubmit(v: StudentInput) {
    await update.mutateAsync(v);
    navigate(`/coaching/students/view/${id}`);
  }
  return (
    <>
      <PageHead eyebrow="Students" title={data.student.fullName} sub="Edit details" />
      <StudentForm mode="edit" initial={initial} onSubmit={onSubmit} />
    </>
  );
}
