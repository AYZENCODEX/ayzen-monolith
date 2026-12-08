import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { coachingFetch } from "@/lib/coaching-api";

const KEY = ["coaching", "phase3"] as const;
const post = <T,>(path: string, body: unknown, method = "POST") => coachingFetch<T>(path, { method, body: JSON.stringify(body) });

export type DiscountRow = {
  id: number; studentId: number; studentName: string; batchId: number | null; batchName: string | null;
  kind: "percent" | "amount"; value: number; reason: string | null; active: boolean;
};
export function useDiscounts() {
  return useQuery({ queryKey: [...KEY, "discounts"], queryFn: async () => (await coachingFetch<{ discounts: DiscountRow[] }>("/discounts")).discounts });
}
export function useAddDiscount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { studentId: number; batchId: number | null; kind: "percent" | "amount"; value: number; reason: string }) => post<{ id: number }>("/discounts", v),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "discounts"] }),
  });
}
export function useToggleDiscount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; active: boolean }) => post<{ ok: boolean }>(`/discounts/${v.id}/active`, { active: v.active }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "discounts"] }),
  });
}
export function useDeleteDiscount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => coachingFetch<{ ok: boolean }>(`/discounts/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "discounts"] }),
  });
}

export type ExpensesData = {
  month: string; total: number; payroll: number;
  byCategory: { category: string; amount: number }[];
  expenses: { id: number; category: string; amount: number; spentOn: string; note: string | null }[];
};
export function useExpenses(month: string) {
  return useQuery({ queryKey: [...KEY, "expenses", month], queryFn: () => coachingFetch<ExpensesData>(`/expenses?month=${month}`) });
}
export function useAddExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { category: string; amount: number; spentOn: string; note: string }) => post<{ id: number }>("/expenses", v),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "expenses"] }),
  });
}
export function useDeleteExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => coachingFetch<{ ok: boolean }>(`/expenses/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "expenses"] }),
  });
}

export type MessageTemplateRow = { id: number; name: string; body: string };
export function useMessageTemplates() {
  return useQuery({ queryKey: [...KEY, "templates"], queryFn: async () => (await coachingFetch<{ templates: MessageTemplateRow[] }>("/message-templates")).templates });
}
export function useAddMessageTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { name: string; body: string }) => post<{ id: number }>("/message-templates", v),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "templates"] }),
  });
}
export function useDeleteMessageTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => coachingFetch<{ ok: boolean }>(`/message-templates/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "templates"] }),
  });
}
export function useBroadcast() {
  return useMutation({
    mutationFn: (v: { audience: "all" | "batch"; batchId?: number | null; body: string; preview?: boolean }) =>
      post<{ recipients: number; queued?: number; skipped?: number; sample?: string }>("/broadcast", v),
  });
}
