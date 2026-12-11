// pages/coaching/admin.tsx - the Okass admin portal, served at /admin on the
// Okass host (okass.ayzen.tech).
//
// Same panel as /coaching/admin (pages/coaching/admin-portal.tsx), mounted on
// the route the user expects, inside the Okass shell and gated by the Okass
// permission admin.view - an owner/admin of the coaching workspace gets it, a
// teacher does not. The AYZEN platform admin keeps /admin/* on every other
// host; see lib/okas-admin.ts.
import { lazy, Suspense } from "react";
import { ErrorBoundary } from "@/components/error-boundary";
import { GateSkeleton, RouteSkeleton } from "@/components/coaching/okas/skeleton";
import { can } from "@ayzen/coaching-core";
import { CoachingShell, useCoachingMe } from "@/components/coaching/coaching-shell";
import type { OkasAdminTab } from "@/lib/okas-admin";

const AdminPortal = lazy(() => import("./admin-portal"));

export default function OkasAdminPage({ tab = "overview" }: { tab?: OkasAdminTab }) {
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  return (
    <CoachingShell title="Admin">
      <ErrorBoundary embedded resetKey={tab}>
        <Suspense fallback={<RouteSkeleton />}>
          {role === null ? <GateSkeleton /> : can(role, "admin.view") ? <AdminPortal initialTab={tab} /> : (
            <div className="mx-auto max-w-lg py-16 text-center">
              <h2 className="text-lg font-semibold">No access</h2>
              <p className="mt-2 text-sm text-muted-foreground">Your role does not have access to the Okass admin portal.</p>
            </div>
          )}
        </Suspense>
      </ErrorBoundary>
    </CoachingShell>
  );
}
