import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BatchInput, BatchStatus } from "@ayzen/coaching-core";
import { getApiBase } from "@/lib/api-base";
import { boundedFetch } from "@/lib/coaching-http";

export interface Batch extends BatchInput {
  id: number;
  enrolled: number;
  status: BatchStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export class CoachingApiError extends Error {
  status: number;
  code?: string;
  fieldErrors?: Record<string, string>;
  /** Whole error body, e.g. { studentId } on DUPLICATE_STUDENT. */
  data: Record<string, unknown>;
  constructor(message: string, status: number, code?: string, fieldErrors?: Record<string, string>, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.data = data;
  }
}

function token(): string {
  return localStorage.getItem("ayzen_token") ?? sessionStorage.getItem("ayzen_token") ?? "";
}

export async function coachingFetch<T>(path: string, init?: RequestInit): Promise<T> {
  // Bounded: a stalled API must surface as an error the UI can retry, not as a
  // page stuck on its loading skeleton. Reads retry once; writes never retry.
  const r = await boundedFetch(`${getApiBase()}/api/coaching${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}`, ...(init?.headers ?? {}) },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new CoachingApiError(body?.error ?? "Request failed", r.status, body?.code, body?.errors, body ?? {});
  return body as T;
}

const BATCHES = ["coaching", "batches"] as const;

export function useBatches(status: BatchStatus | "all" = "active") {
  return useQuery({
    queryKey: [...BATCHES, "list", status],
    queryFn: async () => (await coachingFetch<{ batches: Batch[] }>(`/batches?status=${status}`)).batches,
  });
}

export function useBatch(id: number) {
  return useQuery({
    queryKey: [...BATCHES, "one", id],
    queryFn: async () => (await coachingFetch<{ batch: Batch }>(`/batches/${id}`)).batch,
  });
}

export function useCreateBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: BatchInput) =>
      (await coachingFetch<{ batch: Batch }>("/batches", { method: "POST", body: JSON.stringify(input) })).batch,
    onSuccess: () => qc.invalidateQueries({ queryKey: BATCHES }),
  });
}

export function useUpdateBatch(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: BatchInput) =>
      (await coachingFetch<{ batch: Batch }>(`/batches/${id}`, { method: "PATCH", body: JSON.stringify(input) })).batch,
    onSuccess: () => qc.invalidateQueries({ queryKey: BATCHES }),
  });
}

export function useSetBatchArchived() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: number; archive: boolean }) =>
      (await coachingFetch<{ batch: Batch }>(`/batches/${v.id}/${v.archive ? "archive" : "unarchive"}`, { method: "POST" })).batch,
    onSuccess: () => qc.invalidateQueries({ queryKey: BATCHES }),
  });
}
