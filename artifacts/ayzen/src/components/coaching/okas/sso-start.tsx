// "Continue with AYZEN" for the static Okass sign-in page: it links here, and
// the Authorization Code + PKCE round trip (lib/module-oidc-login.ts) starts
// inside the app, which returns through /oidc/callback.
import { useEffect, useRef, useState } from "react";
import { FullScreenLoader } from "@/components/console";
import { getModuleAuthOptions } from "@/lib/module-auth-api";
import { startModuleOidcLogin } from "@/lib/module-oidc-login";
import { OKAS_HOME_PATH, okasSsoReturnPath } from "@/lib/okas-home";

export function OkasSsoStart() {
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const next = new URLSearchParams(window.location.search).get("next");
    void (async () => {
      const options = await getModuleAuthOptions();
      // Switched off since the button was drawn: back to the password form.
      if (!options?.oidc) return window.location.replace("/login");
      await startModuleOidcLogin("okas", { returnToPath: okasSsoReturnPath(next) });
    })().catch(() => setFailed(true));
  }, []);

  if (!failed) return <FullScreenLoader label="Opening AYZEN" />;
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background px-4 text-center">
      <p role="alert" className="text-sm">Could not start AYZEN sign-in.</p>
      <a className="text-sm underline" href={`/portal/sso?next=${encodeURIComponent(OKAS_HOME_PATH)}`}>Try again</a>
      <a className="text-sm underline" href="/login">Use email and password</a>
    </div>
  );
}
