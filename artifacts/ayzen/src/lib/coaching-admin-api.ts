// lib/coaching-admin-api.ts - reads behind the /admin console pages.
//
// Every page in the Okass admin console (demo pages 02-11 and 21-29) reads ONE real endpoint
// scoped to the caller's workspace by the API. Nothing here invents a row: a page renders what
// the endpoint returned, and an empty answer is shown as an empty answer. The generic
// `useAdminRead` exists so a page declares its data source as a path instead of a bespoke hook
// per screen, which keeps the console honest about where a number came from.
import { useQuery } from "@tanstack/react-query";
import { coachingFetch } from "@/lib/coaching-api";

export const adminKeys = {
  all: ["okas-admin"] as const,
  read: (path: string) => ["okas-admin", "read", path] as const,
};

/** One workspace-scoped read. `path` is relative to /api/coaching. */
export function useAdminRead<T = unknown>(path: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: adminKeys.read(path),
    queryFn: () => coachingFetch<T>(path),
    enabled: options.enabled ?? true,
    retry: 1,
  });
}

/* ---------- new read models (artifacts/api-server/src/routes/coaching-admin-console.ts) ---------- */

export interface AdminAccountRow {
  user_id?: number; role?: string; name?: string | null; username?: string | null;
  email?: string | null; phone?: string | null; status?: string | null;
  last_active_at?: string | null; created_at?: string | null;
}

export interface AdminAccountsPayload {
  accounts?: AdminAccountRow[];
  teachers?: AdminAccountRow[];
  pending?: Record<string, number>;
  queue?: Record<string, number>[];
}

export interface AdminTestPayload {
  passPct?: number;
  totals?: Record<string, number>;
  papers?: Record<string, unknown>[];
  batches?: Record<string, unknown>[];
  students?: Record<string, unknown>[];
  needHelp?: Record<string, unknown>[];
}

export interface AdminRolePayload {
  roles?: { key: string; label: string; permissions: string[]; memberCount: number }[];
  ownerOnly?: string[];
}

export interface AdminActivityPayload {
  events?: {
    id: number; action: string; entity: string; entity_id: number | null;
    meta?: Record<string, unknown> | null; ip?: string | null;
    created_at?: string; actor_name?: string | null; actor_username?: string | null;
  }[];
  actors?: {
    user_id: number; role: string; name?: string | null; username?: string | null;
    email?: string | null; last_active_at?: string | null; status?: string | null;
  }[];
  totals?: Record<string, unknown>;
  gaps?: string[];
}

export function useAdminAccounts() {
  return useAdminRead<AdminAccountsPayload>("/admin/accounts");
}
export function useAdminTests() {
  return useAdminRead<AdminTestPayload>("/admin/tests");
}
export function useAdminRoles() {
  return useAdminRead<AdminRolePayload>("/admin/roles");
}
export function useAdminActivity() {
  return useAdminRead<AdminActivityPayload>("/admin/activity?limit=80");
}
export function useAdminSettings() {
  return useAdminRead<Record<string, unknown>>("/admin/settings");
}
export function useAdminHierarchy(kind: "student" | "guardian") {
  return useAdminRead<Record<string, unknown>>(`/admin/hierarchy?kind=${kind}`);
}
