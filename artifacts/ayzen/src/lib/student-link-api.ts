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

// ─── One-time invite links (current flow) ────────────────────────────────────
//
// A teacher generates a link for ONE student. The token is in the URL and is
// returned by the API exactly once, in the create response; it is never listed,
// never cached and never read back from the server. The student opens the link,
// types their own email + password, and the backend creates the account and
// binds it atomically. Only a hash of the token is stored server side.

export interface CreatedInvite {
  id: number;
  studentId: number;
  /** Shown once. Never fetched again. Never put in a log or storage. */
  token: string;
  /** App-relative path, e.g. /student-invite/abcd… */
  path: string;
  expiresAt: string;
  ttlMinutes: number;
}

export type InviteState = "active" | "used" | "revoked" | "expired";

export interface InviteSummary {
  id: number;
  studentId: number;
  createdAt: string;
  expiresAt: string;
  consumedAt: string | null;
  revokedAt: string | null;
  state: InviteState;
  createdByUserId: number | null;
  /** Only the address the student typed at claim time. */
  claimedEmail: string | null;
}

export interface InvitePreview {
  valid: boolean;
  /** Machine reason only: invite_invalid | invite_expired | invite_used | … */
  reason: string | null;
  expiresAt: string | null;
}

/** Turn the app-relative path from the API into the absolute link to share. */
export function buildInviteUrl(path: string): string {
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}

export function previewStudentInvite(token: string) {
  return call<InvitePreview>(`/portal/invites/${encodeURIComponent(token)}`);
}

export function claimStudentInvite(token: string, email: string, password: string) {
  return call<{ linked: true; email: string; created: boolean }>(
    `/portal/invites/${encodeURIComponent(token)}/claim`,
    { method: "POST", body: JSON.stringify({ email, password }) },
  );
}

/** Attach an invite to the account the caller is already signed in as. */
export function claimExistingStudentInvite(token: string) {
  return call<{ linked: true; created: boolean }>(
    `/portal/invites/${encodeURIComponent(token)}/claim-existing`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export function createStudentInvite(studentId: number, ttlMinutes?: number) {
  return call<CreatedInvite>(`/portal/teacher/students/${studentId}/invites`, {
    method: "POST",
    body: JSON.stringify(ttlMinutes ? { ttlMinutes } : {}),
  });
}

export function listStudentInvites(studentId: number) {
  return call<{ invites: InviteSummary[]; portalUserId: number | null }>(
    `/portal/teacher/students/${studentId}/invites`,
  );
}

export function revokeStudentInvite(studentId: number, inviteId: number) {
  return call<{ id: number; revoked: boolean }>(
    `/portal/teacher/students/${studentId}/invites/${inviteId}`,
    { method: "DELETE" },
  );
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
