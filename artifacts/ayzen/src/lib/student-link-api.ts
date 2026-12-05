/**
 * student-link-api.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Client for the redeem-code student linking flow.
 *
 * The raw code only ever exists in the POST response that created it (teacher
 * side) and in the input the student types. Nothing here stores it, caches it
 * in localStorage, or puts it in a URL, so a reload loses it and the teacher
 * must generate a new one. That is deliberate: it is the one-time reveal.
 */

import { getApiBase } from "@/lib/api-base";

function token(): string {
  return localStorage.getItem("ayzen_token") ?? sessionStorage.getItem("ayzen_token") ?? "";
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBase()}/api${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token()}`,
      ...(init?.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(body?.error ?? `request_failed_${res.status}`), {
      status: res.status,
      code: body?.code as string | undefined,
      retryAfterSeconds: body?.retryAfterSeconds as number | undefined,
    });
  }
  return body as T;
}

export interface CreatedLinkCode {
  id: number;
  studentId: number;
  /** Only present in the create response. Never fetched again. */
  code: string;
  expiresAt: string;
  ttlMinutes: number;
}

export type LinkCodeState = "active" | "used" | "revoked" | "expired";

export interface LinkCodeSummary {
  id: number;
  studentId: number;
  createdAt: string;
  expiresAt: string;
  consumedAt: string | null;
  revokedAt: string | null;
  state: LinkCodeState;
  createdByUserId: number | null;
}

export function createStudentLinkCode(studentId: number, ttlMinutes?: number) {
  return call<CreatedLinkCode>(`/portal/teacher/students/${studentId}/link-code`, {
    method: "POST",
    body: JSON.stringify(ttlMinutes ? { ttlMinutes } : {}),
  });
}

export function listStudentLinkCodes(studentId: number) {
  return call<{ codes: LinkCodeSummary[]; portalUserId: number | null }>(
    `/portal/teacher/students/${studentId}/link-codes`,
  );
}

export function revokeStudentLinkCode(studentId: number, codeId: number) {
  return call<{ id: number; revoked: boolean }>(
    `/portal/teacher/students/${studentId}/link-codes/${codeId}`,
    { method: "DELETE" },
  );
}

export function redeemStudentLinkCode(code: string) {
  return call<{ linked: true; student: { studentCode: string; fullName: string; batchName: string | null } | null; codeId: number }>(
    "/portal/student/redeem",
    { method: "POST", body: JSON.stringify({ code }) },
  );
}

export function fetchStudentLinkStatus() {
  return call<{ linked: boolean; studentCode: string | null; fullName: string | null }>(
    "/portal/student/link-status",
  );
}
