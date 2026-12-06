import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import type { EnrollmentStatus, GuardianRelation, StudentInput } from "@ayzen/coaching-core";
import { coachingFetch } from "@/lib/coaching-api";

export interface StudentListItem {
  id: number;
  fullName: string;
  nickname: string | null;
  schoolCollege: string | null;
  guardianPhone: string | null;
  dueBdt: number;
  overdueBdt: number;
  batches: { enrollmentId: number; batchId: number; batchName: string }[];
}
export interface StudentList { total: number; limit: number; offset: number; students: StudentListItem[] }

export interface StudentDetail {
  student: {
    id: number; fullName: string; nickname: string | null; schoolCollege: string | null; curriculum: string | null;
    fatherName: string | null; motherName: string | null; address: string | null; residentialAddress: string | null;
  };
  guardians: { id: number; name: string | null; phone: string; relation: GuardianRelation; whatsappOptIn: boolean; optedInAt: string | null }[];
  enrollments: {
    id: number; batchId: number; batchName: string; batchStatus: string; status: EnrollmentStatus;
    joinedAt: string; leftAt: string | null; feeOverride: number | null; monthlyFee: number;
  }[];
}

export type StudentFilters = { search: string; batchId: number | null; enrolled: "active" | "any"; offset: number; limit: number };

const KEY = ["coaching", "students"] as const;
// Enrolled counts on batch cards change whenever someone is enrolled or dropped.
const BATCHES = ["coaching", "batches"] as const;

export function useStudents(f: StudentFilters) {
  const qs = new URLSearchParams({ enrolled: f.enrolled, limit: String(f.limit), offset: String(f.offset) });
  if (f.search) qs.set("search", f.search);
  if (f.batchId) qs.set("batchId", String(f.batchId));
  return useQuery({
    queryKey: [...KEY, "list", f],
    queryFn: () => coachingFetch<StudentList>(`/students?${qs}`),
    placeholderData: keepPreviousData,
  });
}

export function useStudent(id: number) {
  return useQuery({ queryKey: [...KEY, "one", id], queryFn: () => coachingFetch<StudentDetail>(`/students/${id}`) });
}

/** Student detail with an enabled switch, for lazy on-demand reads (revealing a guardian record). */
export function useStudentRecord(id: number | null) {
  return useQuery({
    queryKey: [...KEY, "one", id],
    queryFn: () => coachingFetch<StudentDetail>(`/students/${id}`),
    enabled: id != null,
  });
}

export type EnrollStudentBody = StudentInput & { batchId: number; feeOverride: number | null };

export function useEnrollNewStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: EnrollStudentBody) =>
      coachingFetch<{ student: { id: number }; enrollmentId: number }>("/students", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: KEY }); qc.invalidateQueries({ queryKey: BATCHES }); },
  });
}

export function useUpdateStudent(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: StudentInput) => coachingFetch(`/students/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useEnrollExisting(studentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { batchId: number; feeOverride: number | null }) =>
      coachingFetch(`/students/${studentId}/enrollments`, { method: "POST", body: JSON.stringify(v) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: KEY }); qc.invalidateQueries({ queryKey: BATCHES }); },
  });
}

export function useDropEnrollment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (enrollmentId: number) =>
      coachingFetch(`/enrollments/${enrollmentId}`, { method: "PATCH", body: JSON.stringify({ status: "dropped" }) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: KEY }); qc.invalidateQueries({ queryKey: BATCHES }); },
  });
}
