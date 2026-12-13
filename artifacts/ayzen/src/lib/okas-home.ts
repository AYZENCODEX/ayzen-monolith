// okas-home.ts - where each account lands on the Okass host.
//
// Every entry point there (module sign-in, "/", the scope guard) used to fall
// back to the module homePath (/coaching), whoever had signed in. They now all
// go to OKAS_HOME_PATH, which resolves through this one rule. UX routing only: every API
// still authorizes on the server.

// Not "/": on the Okass module build that URL is the static public landing.
export const OKAS_HOME_PATH = "/portal/home";

export interface OkasHomeInput {
  /** Platform role on the signed-in account. */
  role: string | null | undefined;
  /** Has a coaching workspace membership (owner or assistant). */
  isMember: boolean;
  /** Account is linked to a student record. */
  isStudent: boolean;
}

export function okasHomePath({ role, isMember, isStudent }: OkasHomeInput): "/admin" | "/teacher" | "/student" {
  if (role === "admin" || role === "dev") return "/admin";
  if (isMember) return "/teacher";
  if (isStudent) return "/student";
  // Neither yet: the coaching console is where a workspace gets set up.
  return "/teacher";
}

/** Where a sign-in started from the login page goes back to: a same-site path only. */
export function okasSsoReturnPath(next: string | null): string {
  return next && /^\/(?![\/\\])[^\\]*$/.test(next) ? next : OKAS_HOME_PATH;
}
