/**
 * App.tsx
 * ─────────────────────────────────────────────
 * Drop this at: artifacts/ayzen/src/App.tsx
 *
 * Router() is now driven by ADMIN_ROUTES / USER_ROUTES arrays.
 * To add a new page: edit lib/route-config.tsx only — this file stays clean.
 */

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Switch, Route, Router as WouterRouter, Redirect, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setAuthTokenGetter, setBaseUrl } from "@workspace/api-client-react";
import { getApiBase } from "@/lib/api-base";

// Configure generated API requests before route components mount and run queries.
setBaseUrl(getApiBase());
setAuthTokenGetter(() => localStorage.getItem("ayzen_token") ?? sessionStorage.getItem("ayzen_token"));
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { PluginsProvider } from "@/hooks/use-plugins";
import { DevNavProvider } from "@/hooks/use-dev-nav";
import { UiThemeProvider, ThemeRouteSync } from "@/hooks/use-ui-theme";
import { CustomButtonsProvider } from "@/hooks/use-custom-buttons";
import { AppLayout } from "@/components/layout/app-layout";
import { VaultUnlockGate } from "@/components/vault/vault-unlock-gate";
import { useRealtime } from "@/hooks/use-realtime";
import { ScrollToTop } from "@/components/scroll-to-top";
import { ErrorBoundary } from "@/components/error-boundary";
import { ErrorByCode, FullScreenLoader, PageSkeleton } from "@/components/console";
import { ADMIN_ROUTES, USER_ROUTES } from "@/lib/route-config";
import type { RouteConfig } from "@/lib/route-config";
import { getCurrentSubdomainApp, isPathInSubdomainScope } from "@/lib/subdomain-app";
import { isRouteInBuild } from "@/lib/build-module";
import { getRoleHostRedirect } from "@/lib/role-hosts";
import { isOkasAdminContext, isOkasHost, okasAdminCanonicalPath, resolveOkasPostLoginPath } from "@/lib/okas-admin";
import { OkasHomeRedirect, OkasStudentGuard } from "@/components/coaching/okas/home-redirect";
import { OKAS_HOME_PATH } from "@/lib/okas-home";
import { OkasSsoStart } from "@/components/coaching/okas/sso-start";
// OIDC Roadmap — Season 3, Phase 5b-a/5b-b.
import { startSyloOidcLogin } from "@/lib/sylo-oidc-login";
// OIDC Roadmap — Season 3, Phase 5c-c: dual-run gate — reads the same
// rollout flag login.tsx's own cutover-redirect effect (5d-c) checks.
import { getSyloOidcRolloutFlag } from "@/lib/sylo-oidc-rollout-flag";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Analytics } from "@vercel/analytics/react";

// ─── Overlay components (lazy — not on initial paint) ─────────────────────────

const AiChat          = lazy(() => import("@/components/ai-chat").then(m => ({ default: m.AiChat })));
const CommandSearch   = lazy(() => import("@/components/command-search").then(m => ({ default: m.CommandSearch })));
const KeyboardShortcuts = lazy(() => import("@/components/keyboard-shortcuts").then(m => ({ default: m.KeyboardShortcuts })));
const CustomButtonsOverlay = lazy(() => import("@/components/custom-buttons-overlay").then(m => ({ default: m.CustomButtonsOverlay })));

// Okass owns /admin on the Okass host (lib/okas-admin.ts) - a module page, so lazy.
// /status is a tiny utility page but it pulls recharts (~115 KB gzip). Eager
// import put the whole charts chunk on every first load; lazy keeps it on /status only.
const StatusPage = lazy(() => import("@/pages/status"));
// Public token/receipt/callback screens: reachable only by their own URL.
const EmergencyAccessConfirm = lazy(() => import("@/pages/emergency-access/confirm"));
const StudentInviteSignup = lazy(() => import("@/pages/user/student-invite-signup"));
const EmergencyAccessView = lazy(() => import("@/pages/emergency-access/view"));
const FinanceReceiptPublic = lazy(() => import("@/pages/finance/receipt"));
const SyloPublicProfile = lazy(() => import("@/pages/sylo/public-profile"));
const FinanceInvoicePublic = lazy(() => import("@/pages/finance/invoice-public"));
const FinancePaymentAgreementPublic = lazy(() => import("@/pages/finance/payment-agreement-public"));
const LocalEntityReceiptPublic = lazy(() => import("@/pages/receipt/local"));
const KycReceiptPublic = lazy(() => import("@/pages/receipt/kyc"));
const GameReceiptPublic = lazy(() => import("@/pages/receipt/game"));
const VaultEntityReceiptPublic = lazy(() => import("@/pages/receipt/entity"));
const ProjectPnlReceiptPublic = lazy(() => import("@/pages/receipt/project"));
const TaskSubmissionReceiptPublic = lazy(() => import("@/pages/receipt/task"));
const VaultCategoryReceiptPublic = lazy(() => import("@/pages/receipt/vault-category"));
const OidcCallback = lazy(() => import("@/pages/oidc-callback"));
const ClerkCallback = lazy(() => import("@/pages/clerk-callback"));
const OidcConsent = lazy(() => import("@/pages/oidc-consent"));
const OkasAdminPage = lazy(() => import("@/pages/coaching/admin-console"));
// /admin on the Okass host: the Okass admin portal, never the AYZEN platform admin.
function OkasAdminHostPageImpl() {
  return <OkasAdminPage />;
}
// ProtectedRoute takes the same lazy components RouteConfig uses, so wrap it.
const OkasAdminHostPage = lazy(async () => ({ default: OkasAdminHostPageImpl }));
function OkasAdminRoute() {
  const [path] = useLocation();
  const bare = path.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
  const canonical = okasAdminCanonicalPath(path);
  if (bare !== canonical) return <Redirect to={canonical} />;
  return <ProtectedRoute component={OkasAdminHostPage} adminOnly={false} />;
}

// ─── Auth pages — eager (users hit these before bundle splits matter) ─────────

import Login          from "@/pages/login";
import Register       from "@/pages/register";
import ForgotPassword from "@/pages/forgot-password";
import NotFound       from "@/pages/not-found";
// OIDC Roadmap — Season 3, Phase 5b-b: Callback Route.
// Single source of truth for post-login landing + the admin/module scope
// exemption (see that file's header for the /coaching-instead-of-/admin bug).
import { defeatsModuleScope, resolveDeniedPath, resolvePostLoginPath } from "@/lib/post-login";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function ProtectedRoute({
  component: Component,
  adminOnly = false,
  allowedRoles,
  vaultGated = false,
  ...rest
}: Omit<RouteConfig, "path"> & { vaultGated?: boolean; [k: string]: any }) {
  const { user, isAdmin, isDev, isLoading } = useAuth();
  const [location] = useLocation();

  // AYZEN Workspace subdomain scoping (master plan §7 Phase 2 — Sylo
  // split). Read unconditionally, before any early return below, since
  // it's also needed by the OIDC Roadmap Phase 5b-a effect immediately
  // after it — a plain hostname/window.location read, not a hook, so
  // calling it here doesn't affect hook-ordering rules either way.
  const subdomainApp = getCurrentSubdomainApp();

  // W2-P2: the client-side central -> module redirect (VITE_SPLIT_REDIRECTS / VITE_SPLIT_REDIRECT_MODULES) is retired.
  // Modules ship as their own builds (vite.module.config.ts) on their own hosts, and the central host forwards module
  // URLs server-side with a 308 (SPLIT_REDIRECTS / SPLIT_REDIRECT_MODULES in the API app). In-app links between modules
  // already full-navigate through moduleUrl() (ModuleLink).

  // Phase 7 — role domains (flagged: VITE_ROLE_HOSTS=1, see lib/role-hosts.ts).
  // A signed-in admin/moderator/team-leader on the central host moves to
  // their own host, and a wrong-role session on a role host moves off it.
  // The server independently denies the wrong-role API calls; this just
  // avoids a dead-end screen. replace() keeps Back from looping.
  const roleRedirectUrl =
    user && !isOkasAdminContext(subdomainApp?.id ?? null, location)
      ? getRoleHostRedirect(user.role, location)
      : null;
  const [roleRedirecting, setRoleRedirecting] = useState(false);
  useEffect(() => {
    if (!roleRedirectUrl) return;
    setRoleRedirecting(true);
    window.location.replace(roleRedirectUrl);
  }, [roleRedirectUrl]);

  // OIDC Roadmap — Season 3, Phase 5c-c (dual-run gate, additive to 5b-a
  // below): BEFORE starting the OIDC redirect, ask the rollout flag
  // whether Sylo (or whichever app is scoped) is actually cut over yet.
  // `null` = "still checking" (initial state and the fail-safe-adjacent
  // "don't decide yet" value — never treated as either true or false
  // below); `getSyloOidcRolloutFlag()` itself already fails safe to
  // `false` on any read error/timeout, so this effect never needs its own
  // separate error handling (see that function's own header).
  const [oidcRolloutEnabled, setOidcRolloutEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    if (!subdomainApp || isLoading || user) return;
    let cancelled = false;
    void getSyloOidcRolloutFlag(subdomainApp.id).then((enabled) => {
      if (!cancelled) setOidcRolloutEnabled(enabled);
    });
    return () => { cancelled = true; };
  }, [subdomainApp, isLoading, user]);

  // OIDC Roadmap — Season 3, Phase 5b-a: Login Entry Point, the other half
  // of "connect login action to OIDC authorize" (sylo-oidc-login.ts owns
  // the actual redirect logic). An unauthenticated hit on an in-scope
  // subdomain app (Sylo today) starts a real Authorization Code + PKCE
  // attempt instead of falling through to the generic credential-entry
  // `/login` form below — if the shared `ayzen_session` cookie is already
  // valid (the common case: the user signed in on ayzen.tech or another
  // *.ayzen.tech subdomain earlier), 3b-a's existing-session check on the
  // provider side lets the whole redirect round-trip complete silently,
  // landing the user back here already signed in to Sylo's OWN local
  // session (5b-e) with no credential form ever shown. If there's no
  // valid cookie, `/oidc/authorize` itself bounces through the ordinary
  // `/login` page (3b-b/3b-c, already built) exactly as it does for any
  // other unauthenticated `/oidc/authorize` hit — this is additive, not a
  // second, parallel login mechanism.
  //
  // Never runs on the main domain (`subdomainApp` is null there) — the
  // generic `/login` form below remains the only path for ayzen.tech
  // itself, unchanged from before this phase. As of Phase 5c, also never
  // runs while `oidcRolloutEnabled` is `false` — this is 5c-b's "keep the
  // old cookie path intact" made real: with the flag off, an
  // unauthenticated hit falls straight through to `/login` exactly as it
  // did before Phase 5b existed.
  const shouldStartOidcLogin = !isLoading && !user && !!subdomainApp && oidcRolloutEnabled === true;
  const oidcLoginStartedRef = useRef(false);
  useEffect(() => {
    if (!shouldStartOidcLogin) return;
    if (oidcLoginStartedRef.current) return;
    oidcLoginStartedRef.current = true;
    // No explicit returnToPath — sylo-oidc-login.ts's own default reads
    // window.location.pathname+search directly, which is exactly the
    // route this component is being asked to protect (wouter's `location`
    // here is derived from the same window.location in this codebase's
    // default, non-hash routing setup).
    void startSyloOidcLogin();
  }, [shouldStartOidcLogin, location]);

  // Full-screen loader while a role-host redirect is in flight (the client-side central -> module redirect was retired in W2-P2).
  if (roleRedirecting) return <FullScreenLoader label="Redirecting" />;
  if (isLoading) return <FullScreenLoader label="Loading" />;
  if (!user) {
    // 5c-c: only take the "OIDC redirect in flight" branch once the flag
    // check has resolved to `true` — `null` (still checking) renders the
    // identical loader below rather than racing ahead to either outcome,
    // and `false` falls through to the plain `/login` redirect exactly as
    // if `subdomainApp` were null, per 5c-b.
    if (subdomainApp && oidcRolloutEnabled !== false) {
      // The OIDC redirect above is in flight (or about to be), or the
      // flag check itself is still in flight — render the same full-screen
      // loader as the isLoading case above rather than a wouter
      // <Redirect>, since the destination here is an absolute,
      // cross-origin provider URL wouter has no notion of, not an SPA
      // route.
      return <FullScreenLoader label="Redirecting to sign in" />;
    }
    return <Redirect to="/login" />;
  }
  // Denied → the account's own home. Deliberately NOT "/dashboard" for
  // everyone: on a module host /dashboard is out of scope and bounced again,
  // and an admin sent to /dashboard is exactly the /coaching bug's cousin.
  if (adminOnly && !isAdmin && !isDev) return <Redirect to={resolveDeniedPath(user.role)} />;
  if (allowedRoles && !allowedRoles.includes(user.role)) return <Redirect to={resolveDeniedPath(user.role)} />;

  // AYZEN Workspace subdomain scoping (master plan §7 Phase 2 — Sylo
  // split). On sylo.ayzen.tech (or any recognized subdomain), any route
  // outside that app's scope bounces back to its home page instead of
  // rendering — e.g. hitting /finance on sylo.ayzen.tech lands on /vault.
  // Everything is a no-op on the main domain (getCurrentSubdomainApp()
  // returns null there).
  // Platform admins are exempt inside the admin area: /admin/* belongs to the
  // platform, not to any module, so a module's route prefixes can never
  // contain it. Without this exemption an admin who signed in correctly was
  // bounced from /admin/dashboard straight to the module home (/coaching on
  // Okass) — the reported "admin login lands on /coaching" bug. Non-admins
  // get no exemption: their guarded pages still redirect above, and any
  // remaining out-of-scope path still bounces here.
  // Okass claims /admin on its own host (lib/okas-admin.ts): there it is the
  // Okass admin portal, not an out-of-scope platform route, so it must not be
  // bounced to the module home. Every other module host is unchanged.
  const okasAdminRoute = isOkasAdminContext(subdomainApp?.id, location);
  if (subdomainApp && !okasAdminRoute && !defeatsModuleScope(location, user.role) && !isPathInSubdomainScope(location, subdomainApp)) {
    // Okass has a home per role (lib/okas-home.ts).
    return <Redirect to={isOkasHost(subdomainApp.id) ? OKAS_HOME_PATH : subdomainApp.homePath} />;
  }

  const page = (
    <ErrorBoundary embedded resetKey={location}>
      <Suspense fallback={<PageSkeleton />}>
        <Component {...rest} />
      </Suspense>
    </ErrorBoundary>
  );

  const staffScreen = /^\/(teacher|admin)(\/|$)/.test(location);

  const layout = (
    <AppLayout>
      {/* Phase 5 — Vault Security: every /vault/* route unlocks behind the
          vault-login PIN before its page mounts (see route mapping below). */}
      {vaultGated ? <VaultUnlockGate>{page}</VaultUnlockGate> : page}
    </AppLayout>
  );

  if (isOkasHost(subdomainApp?.id) && staffScreen && !isAdmin && !isDev) {
    return <OkasStudentGuard user={user}>{layout}</OkasStudentGuard>;
  }
  return layout;
}

// ─── Router ───────────────────────────────────────────────────────────────────

/**
 * Full-page (non-SPA) redirect. The public home landing is a static page served from
 * public/landing/ (see CHANGES_HOME_LANDING.md), so wouter's <Redirect> cannot be used.
 * location.replace keeps "/" out of the back-button history.
 */
function ExternalRedirect({ to }: { to: string }) {
  useEffect(() => { window.location.replace(to); }, [to]);
  return null;
}

function LegacyCoachingRedirect() {
  const [path] = useLocation();
  const to = path.replace(/^\/coaching(?=\/|$)/, "/teacher") + window.location.search + window.location.hash;
  return <Redirect to={to} replace />;
}

function Router() {
  const { user, isAdmin, isDev, isModerator, isTeamLeader, isLoading } = useAuth();
  const subdomainApp = getCurrentSubdomainApp();

  return (
    <Switch>
      {/* Root redirect — role-based, or straight to the subdomain app's
          home when running on a scoped subdomain (e.g. sylo.ayzen.tech). */}
      <Route path="/">
        {user
          ? isOkasHost(subdomainApp?.id) ? <OkasHomeRedirect user={user} />
          : isAdmin || isDev         ? <Redirect to={resolveOkasPostLoginPath(subdomainApp?.id, user.role) ?? resolvePostLoginPath(user.role)} />
          : subdomainApp             ? <Redirect to={subdomainApp.homePath} />
          : (isAdmin || isDev)  ? <Redirect to="/admin/dashboard" />
          : isModerator         ? <Redirect to="/dashboard" />
          : isTeamLeader        ? <Redirect to="/teams" />
                                : <Redirect to="/home" />
          : <ExternalRedirect to="/landing/" />}
      </Route>

      {/* The console moved from /coaching to /teacher; old links and bookmarks still work. */}
      <Route path="/coaching">{() => <LegacyCoachingRedirect />}</Route>
      <Route path="/coaching/*">{() => <LegacyCoachingRedirect />}</Route>

      {/* Okass role-based landing: every Okass sign-in ends here. */}
      <Route path={OKAS_HOME_PATH}>
        {!isOkasHost(subdomainApp?.id) ? <Redirect to="/teacher" />
          : user ? <OkasHomeRedirect user={user} />
          : isLoading ? <FullScreenLoader label="Loading" />
          : <Redirect to="/login" />}
      </Route>

      {/* Okass "Continue with AYZEN" entry (linked from the static sign-in page). */}
      <Route path="/portal/sso">
        {!isOkasHost(subdomainApp?.id) ? <Redirect to="/login" />
          : user ? <Redirect to={OKAS_HOME_PATH} />
          : isLoading ? <FullScreenLoader label="Loading" />
          : <OkasSsoStart />}
      </Route>

      {/* Public */}
      <Route path="/login"           component={Login} />
      <Route path="/register"        component={Register} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/status">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><StatusPage /></Suspense>}</Route>
      {/* Linkable preview of every error surface: /error/401|expired|403|404|429|500|503|offline */}
      <Route path="/error/:code">{(params) => <ErrorByCode code={params.code} />}</Route>
      {/* OIDC Roadmap — Season 3, Phase 5b-b: Callback Route. Outside
          ProtectedRoute entirely, same tier as /login — the whole point of
          this route is to establish the session, so it can't require one
          first. Also listed in subdomain-app.ts's ALWAYS_ALLOWED_PREFIXES
          so it renders regardless of which subdomain app is scoped. */}
      <Route path="/oidc/callback">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><OidcCallback /></Suspense>}</Route>
      {/* W1-P5: return from Google/Facebook/GitHub via this module's own Clerk application. */}
      <Route path="/clerk/callback">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><ClerkCallback /></Suspense>}</Route>
      {/* Season 4, Phase 7b — consent screen. Standalone, outside
          ProtectedRoute/AppLayout, same tier as /login and /oidc/callback
          above: see pages/oidc-consent.tsx's own header for why. */}
      <Route path="/oidc/consent">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><OidcConsent /></Suspense>}</Route>

      {/* Feature 16 — Emergency Access. Public, unauthenticated — these
          serve the links mailed to a nominated contact, who may not have
          an AYZEN account at all. Deliberately outside /vault (gated by
          the Vault's own PIN/passkey re-auth) and outside AppLayout/
          ProtectedRoute entirely, same tier as /login. */}
      <Route path="/emergency-access/confirm/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><EmergencyAccessConfirm /></Suspense>}</Route>
      {/* Okass student invite link. Public like /login: the token in the URL is
          the only credential, the page asks for the student's own email and
          password, and the backend does the atomic create-and-link. */}
      <Route path="/student-invite/:token">
        {(params) => <Suspense fallback={<FullScreenLoader label="Loading" />}><StudentInviteSignup token={params.token} /></Suspense>}
      </Route>
      <Route path="/emergency-access/view/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><EmergencyAccessView /></Suspense>}</Route>

      {/* Finance — public, unauthenticated receipt link for a single ledger
          entry (routes/finance.ts GET /finance/receipt/:token). Same tier as
          the emergency-access links above — anyone with the link can view
          it, no AYZEN account required. */}
      <Route path="/p/:username">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><SyloPublicProfile /></Suspense>}</Route>
      <Route path="/finance/receipt/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><FinanceReceiptPublic /></Suspense>}</Route>
      {/* Phase 5 — Invoices + peer payment gateway + payment agreements.
          Same public, unauthenticated, token-gated tier as the receipt link
          above; the pages themselves prompt for login only at the submit/
          confirm step (see routes/finance-invoices.ts). */}
      <Route path="/finance/invoice/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><FinanceInvoicePublic /></Suspense>}</Route>
      <Route path="/finance/payment-agreement/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><FinancePaymentAgreementPublic /></Suspense>}</Route>
      {/*
        Same tier as the finance receipt above — public, unauthenticated,
        token-gated "fantastic themed" receipts. See
        routes/local-accounts.ts, routes/vault.ts, routes/projects.ts
        ("Public receipt link" sections) and components/receipt/
        fantastic-receipt-view.tsx for the shared visual shell.
      */}
      <Route path="/receipt/local/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><LocalEntityReceiptPublic /></Suspense>}</Route>
      <Route path="/receipt/kyc/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><KycReceiptPublic /></Suspense>}</Route>
      <Route path="/receipt/game/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><GameReceiptPublic /></Suspense>}</Route>
      <Route path="/receipt/entity/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><VaultEntityReceiptPublic /></Suspense>}</Route>
      <Route path="/receipt/project/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><ProjectPnlReceiptPublic /></Suspense>}</Route>
      <Route path="/receipt/task/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><TaskSubmissionReceiptPublic /></Suspense>}</Route>
      <Route path="/receipt/vault-category/:token">{() => <Suspense fallback={<FullScreenLoader label="Loading" />}><VaultCategoryReceiptPublic /></Suspense>}</Route>

      {/* Legacy NFT redirect */}
      <Route path="/nft-marketplace">
        {() => { window.location.replace("/marketplace?tab=nft"); return null; }}
      </Route>

      {/* Bare /admin has no page of its own; send it to the admin home (auth + role are enforced there by ProtectedRoute). */}
      {isOkasHost(subdomainApp?.id) ? (
        <Route path="/admin">{() => <OkasAdminRoute />}</Route>
      ) : (
        <Route path="/admin"><Redirect to="/admin/dashboard" /></Route>
      )}

      {/* Okass host owns every /admin subpath too: wouter/regexparam gives `/admin/*` the
          multi-segment match and `/admin` the bare one, so both are needed. On any other
          host this route is not rendered and the platform ADMIN_ROUTES below keep working. */}
      {isOkasHost(subdomainApp?.id) ? (
        <Route path="/admin/*">{() => <OkasAdminRoute />}</Route>
      ) : null}

      {/* Admin + Dev routes — from config */}
      {ADMIN_ROUTES.filter((r) => isRouteInBuild(r.path)).map(({ path, component, adminOnly, allowedRoles }) => (
        <Route key={path} path={path}>
          {() => (
            <ProtectedRoute
              component={component}
              adminOnly={adminOnly}
              allowedRoles={allowedRoles}
            />
          )}
        </Route>
      ))}

      {/* User routes — from config */}
      {USER_ROUTES.filter((r) => isRouteInBuild(r.path)).map(({ path, component }) => (
        <Route key={path} path={path}>
          {/* Phase 5 — Vault Security: any /vault/* path (the whole Vault
              section — Entity/Wallet/Local/Mail/KYC/Game tabs, and the
              Enroll/Security/Backup/Shared sidebar from Phase 4) unlocks
              behind the vault-login PIN. Note this is a distinct PIN and
              gate from EntityPinGate, which guards individual entity detail
              pages (see components/vault/entity-pin-gate.tsx). */}
          {/* /vault/security is exempt from the gate so users can enable 2FA
              there before the vault gate itself can be satisfied. */}
          {() => <ProtectedRoute component={component} vaultGated={path.startsWith("/vault") && path !== "/vault/security"} />}
        </Route>
      ))}

      <Route component={NotFound} />
    </Switch>
  );
}

// ─── Query client ─────────────────────────────────────────────────────────────

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

// ─── Providers ────────────────────────────────────────────────────────────────

function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useRealtime();
  return <>{children}</>;
}

// ─── Root ─────────────────────────────────────────────────────────────────────

export default function App() {
  useEffect(() => {
    const saved = localStorage.getItem("ayzen_theme");
    document.documentElement.classList.toggle("dark", saved !== "light");
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AuthProvider>
            <UiThemeProvider>
              <CustomButtonsProvider>
              <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
                <ThemeRouteSync />
                <PluginsProvider>
                  <DevNavProvider>
                    <RealtimeProvider>
                      <ErrorBoundary>
                        <Router />
                      </ErrorBoundary>
                      <Suspense fallback={null}>
                        <AiChat />
                        <CommandSearch />
                        <KeyboardShortcuts />
                        <CustomButtonsOverlay />
                      </Suspense>
                      <ScrollToTop />
                    </RealtimeProvider>
                  </DevNavProvider>
                </PluginsProvider>
              </WouterRouter>
              </CustomButtonsProvider>
            </UiThemeProvider>
          </AuthProvider>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
      <SpeedInsights />
      <Analytics />
    </ErrorBoundary>
  );
}
