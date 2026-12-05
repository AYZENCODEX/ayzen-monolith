/**
 * One-time student invite signup — /student-invite/:token
 * ─────────────────────────────────────────────────────────────────────────────
 * The teacher sends one link. The student opens it, types their OWN email and
 * password, and the backend creates the account and binds it to that coaching
 * student in one atomic claim. Nothing about the student (name, batch, code,
 * dues) is shown before the claim succeeds; the preview endpoint answers only
 * "can this secret still be used".
 *
 * Public route, same tier as /login: no session required. If someone IS already
 * signed in, they get "link this account" instead of a second signup, because
 * the backend would refuse to create a duplicate anyway.
 *
 * The token lives in the URL and in this component's memory only. It is never
 * written to localStorage, never put in an analytics event, and never logged.
 */

import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { GraduationCap, Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { getApiBase } from "@/lib/api-base";
import {
  claimExistingStudentInvite,
  claimStudentInvite,
  previewStudentInvite,
  type InvitePreview,
} from "@/lib/student-link-api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const BASE = getApiBase();

const REASON_TEXT: Record<string, string> = {
  invite_invalid: "This invite link is not valid. Ask your teacher for a new one.",
  invite_expired: "This invite link has expired. Ask your teacher for a new one.",
  invite_used: "This invite link has already been used. Sign in instead.",
  invite_revoked: "This invite link was cancelled. Ask your teacher for a new one.",
  student_already_linked: "This student is already linked to an account. Sign in instead.",
};

async function backendLogin(email: string, password: string): Promise<any | null> {
  try {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[100vh] w-full max-w-md flex-col justify-center gap-5 px-4 py-10">
      <div className="flex flex-col items-center gap-2 text-center">
        <GraduationCap className="h-10 w-10 text-primary" />
        <h1 className="text-xl font-semibold">Student portal</h1>
        <p className="text-sm text-muted-foreground">Okass coaching</p>
      </div>
      {children}
    </div>
  );
}

export default function StudentInviteSignup({ token }: { token: string }) {
  const { user, login: setAuthContext } = useAuth() as any;
  const [, setLocation] = useLocation();

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const out = await previewStudentInvite(token);
        if (alive) setPreview(out);
      } catch (err: any) {
        if (alive) setPreview({ valid: false, reason: err?.code ?? "invite_invalid", expiresAt: null });
      } finally {
        if (alive) setChecking(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [token]);

  async function signUp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await claimStudentInvite(token, email.trim(), password);
      // Session is issued by the normal login route right after the claim, so
      // the student lands in their portal without a second form.
      const session = await backendLogin(email.trim(), password);
      if (session?.token && session?.user && !session.requiresStepUp) {
        setAuthContext(session.user, session.token, true);
        setDone(true);
        setTimeout(() => setLocation("/student-portal"), 600);
      } else {
        setDone(true);
        setTimeout(() => setLocation("/login"), 1200);
      }
    } catch (err: any) {
      const code = err?.code as string | undefined;
      setError(REASON_TEXT[code ?? ""] ?? err?.message ?? "Could not use this invite link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function linkExisting() {
    setBusy(true);
    setError(null);
    try {
      await claimExistingStudentInvite(token);
      setDone(true);
      setTimeout(() => setLocation("/student-portal"), 600);
    } catch (err: any) {
      const code = err?.code as string | undefined;
      setError(REASON_TEXT[code ?? ""] ?? err?.message ?? "Could not link this account. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (checking) {
    return (
      <Shell>
        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking your link...
        </div>
      </Shell>
    );
  }

  if (done) {
    return (
      <Shell>
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-6 text-center">
            <ShieldCheck className="h-8 w-8 text-emerald-500" />
            <p className="text-sm font-medium">You are linked.</p>
            <p className="text-sm text-muted-foreground">Taking you to your portal...</p>
          </CardContent>
        </Card>
      </Shell>
    );
  }

  if (!preview?.valid) {
    return (
      <Shell>
        <Card>
          <CardContent className="space-y-3 p-6 text-center">
            <p className="text-sm text-muted-foreground">
              {REASON_TEXT[preview?.reason ?? ""] ?? "This invite link is not valid. Ask your teacher for a new one."}
            </p>
            <Button variant="outline" size="sm" onClick={() => setLocation("/login")}>
              Go to sign in
            </Button>
          </CardContent>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <Card>
        <CardContent className="space-y-4 p-6">
          <p className="text-sm text-muted-foreground">
            Your teacher invited you. Set your email and password to create your student account. This link works
            once.
          </p>

          {user ? (
            <div className="space-y-3">
              <p className="text-sm">
                You are signed in as <span className="font-medium">{user.email ?? user.username}</span>. Link this
                invite to that account?
              </p>
              <Button className="w-full" disabled={busy} onClick={linkExisting}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Link this account
              </Button>
            </div>
          ) : (
            <form className="space-y-3" onSubmit={signUp}>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="invite-email">
                  Email
                </label>
                <Input
                  id="invite-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="invite-password">
                  Password
                </label>
                <Input
                  id="invite-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="invite-confirm">
                  Confirm password
                </label>
                <Input
                  id="invite-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Create my account
              </Button>
            </form>
          )}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          <p className="text-[11px] text-muted-foreground">
            Your teachers cannot see your password. Only your student record (attendance, tests, fees) is linked to
            this account.
          </p>
        </CardContent>
      </Card>
    </Shell>
  );
}
