// Role-aware landing for the Okass host (rule: lib/okas-home.ts).
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Redirect } from "wouter";
import { FullScreenLoader } from "@/components/console";
import { getApiBase } from "@/lib/api-base";
import { okasHomePath } from "@/lib/okas-home";

interface Account {
  id: number | string;
  role?: string; // the static Okass login stores a user without it
}

async function get(path: string): Promise<Response> {
  const token = localStorage.getItem("ayzen_token") ?? sessionStorage.getItem("ayzen_token") ?? "";
  return fetch(`${getApiBase()}/api${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
}

async function resolveHome(known: string | undefined) {
  let role = known;
  if (!role) {
    const res = await get("/auth/me");
    if (!res.ok) throw new Error(`auth_me_${res.status}`);
    role = String(((await res.json()) as { role?: string }).role ?? "");
  }
  if (role === "admin" || role === "dev") return okasHomePath({ role, isMember: false, isStudent: false });
  const me = await get("/coaching/me");
  if (me.ok) return okasHomePath({ role, isMember: true, isStudent: false });
  if (me.status !== 404) throw new Error(`coaching_me_${me.status}`);
  const link = await get("/portal/student/link-status");
  if (!link.ok) throw new Error(`link_status_${link.status}`);
  const body = (await link.json()) as { linked?: boolean };
  return okasHomePath({ role, isMember: false, isStudent: body.linked === true });
}

function useOkasHome(user: Account) {
  // Keyed by account, so switching accounts never reuses the previous answer.
  return useQuery({
    queryKey: ["okas-home", user.id, user.role],
    queryFn: () => resolveHome(user.role),
    staleTime: 60_000,
    retry: 1,
  });
}

/** OKAS_HOME_PATH and "/" on the Okass host: send the account to its own home. */
export function OkasHomeRedirect({ user }: { user: Account }) {
  const { data, isError } = useOkasHome(user);
  if (data) return <Redirect to={data} />;
  if (isError) return <Redirect to="/coaching" />; // that shell has its own error + retry
  return <FullScreenLoader label="Loading" />;
}

/** Staff screens on the Okass host: a student account is sent back to /student. */
export function OkasStudentGuard({ user, children }: { user: Account; children: ReactNode }) {
  const { data, isLoading } = useOkasHome(user);
  if (isLoading) return <FullScreenLoader label="Loading" />;
  if (data === "/student") return <Redirect to="/student" />;
  return <>{children}</>;
}
