import "./lib/api-routing-boot";
import { createRoot } from "react-dom/client";
import { getCurrentSubdomainApp } from "./lib/subdomain-app";
import { buildModuleId } from "./lib/build-module";
import { designHandoff, hasStoredToken, parseIdList, shouldShowModuleLanding } from "./lib/module-landing-gate";
import { schedulePosthogInit } from "./lib/posthog-defer";

const root = createRoot(document.getElementById("root")!);
// A module build IS its module; the central build on a module host resolves it from the hostname.
const build = getCurrentSubdomainApp()?.id as import("@ayzen/module-registry").ModuleId | undefined ?? null;

// Central bundle on a module host: go to that module's designed landing / own login (static files under /m/<id>/).
const handoff = designHandoff({
  build, centralBuild: buildModuleId() === null, pathname: window.location.pathname, search: window.location.search, hash: window.location.hash,
  hasToken: hasStoredToken(), landingDesigns: parseIdList(import.meta.env.VITE_LANDING_DESIGNS), loginDesigns: parseIdList(import.meta.env.VITE_LOGIN_DESIGNS),
  enabled: import.meta.env.VITE_MODULE_LANDING !== "0",
});

// W2-P4: a signed-out visit to "/" on a module build shows the public landing only. App (providers, auth probe, analytics)
// is imported lazily so NOTHING that talks to the API runs before the person chooses to sign in.
if (handoff) {
  window.location.replace(handoff);
} else if (shouldShowModuleLanding({ build, pathname: window.location.pathname, hasToken: hasStoredToken(), enabled: import.meta.env.VITE_MODULE_LANDING !== "0" })) {
  void import("./pages/modules/landing").then(({ default: ModuleLanding }) => {
    document.getElementById("module-landing-css")?.remove();
    // The SPA shell's stylesheet is now linked from index.html so the browser
    // can fetch it in parallel with the entry chunk; a module landing has its
    // own CSS and must not inherit it.
    document.getElementById("app-css")?.remove();
    root.render(<ModuleLanding moduleId={build!} />);
  });
} else {
  void Promise.all([import("./App"), import("./index.css")]).then(([{ default: App }]) => {
    root.render(<App />);
    // Analytics last: its ~110 KB gzip chunk used to sit in the pre-render
    // Promise.all, so nothing painted until it had downloaded. It now loads in
    // the next idle slot, after first paint.
    schedulePosthogInit(() => import("./lib/posthog"));
  });
}
