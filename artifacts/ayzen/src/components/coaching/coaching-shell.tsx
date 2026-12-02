import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreVertical, X, ChevronDown, ChevronRight } from "lucide-react";
import type { NavItem } from "@ayzen/coaching-core";
import { getApiBase } from "@/lib/api-base";

interface MeResponse {
  workspace: { id: number; name: string; planKey: string; status: string };
  role: string;
  nav: NavItem[];
}

function token(): string {
  return localStorage.getItem("ayzen_token") ?? sessionStorage.getItem("ayzen_token") ?? "";
}

async function api(path: string, init?: RequestInit) {
  return fetch(`${getApiBase()}/api/coaching${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}`, ...(init?.headers ?? {}) },
  });
}

export function useCoachingMe() {
  return useQuery<MeResponse | { needsSetup: true }>({
    queryKey: ["coaching", "me"],
    queryFn: async () => {
      const r = await api("/me");
      if (r.status === 404) return { needsSetup: true as const };
      if (!r.ok) throw new Error("Failed to load workspace");
      return r.json();
    },
  });
}

function SetupWorkspace() {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();

  async function submit() {
    setBusy(true); setError(null);
    const r = await api("/workspace", { method: "POST", body: JSON.stringify({ name }) });
    setBusy(false);
    if (!r.ok) { setError("Name dite hobe (max 120 char)."); return; }
    await qc.invalidateQueries({ queryKey: ["coaching", "me"] });
  }

  return (
    <div className="mx-auto mt-24 max-w-sm space-y-3 p-4">
      <h1 className="text-xl font-semibold">Coaching setup</h1>
      <p className="text-sm text-muted-foreground">Tomar coaching/centre er naam dao.</p>
      <input className="w-full rounded-md border bg-background px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rahim Sir's Academy" />
      {error && <p className="text-sm text-red-500">{error}</p>}
      <button disabled={busy || !name.trim()} onClick={submit} className="w-full rounded-md bg-primary px-3 py-2 text-primary-foreground disabled:opacity-50">
        {busy ? "Creating..." : "Create"}
      </button>
    </div>
  );
}

function NavTree({ items, onNavigate }: { items: NavItem[]; onNavigate: () => void }) {
  const [location] = useLocation();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        if (!item.children) {
          return (
            <li key={item.key}>
              <Link href={item.path!} onClick={onNavigate} className={`block rounded-md px-3 py-2 text-sm hover:bg-muted ${location === item.path ? "bg-muted font-medium" : ""}`}>
                {item.label}
              </Link>
            </li>
          );
        }
        const isOpen = open[item.key] ?? item.children.some((c) => c.path === location);
        return (
          <li key={item.key}>
            <button onClick={() => setOpen((o) => ({ ...o, [item.key]: !isOpen }))} className="flex w-full items-center justify-between rounded-md px-3 py-2 text-sm hover:bg-muted">
              <span>{item.label}</span>
              {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
            {isOpen && (
              <ul className="ml-3 mt-1 space-y-1 border-l pl-2">
                {item.children.map((c) => (
                  <li key={c.key}>
                    <Link href={c.path!} onClick={onNavigate} className={`block rounded-md px-3 py-1.5 text-sm hover:bg-muted ${location === c.path ? "bg-muted font-medium" : ""}`}>
                      {c.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function CoachingShell({ title, children }: { title: string; children?: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const { data, isLoading, isError } = useCoachingMe();

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading...</div>;
  if (isError || !data) return <div className="p-6 text-sm text-red-500">Workspace load kora jai nai. Abar try koro.</div>;
  if ("needsSetup" in data) return <SetupWorkspace />;

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b px-4 py-3">
        <div>
          <div className="text-xs text-muted-foreground">{data.workspace.name}</div>
          <h1 className="text-base font-semibold">{title}</h1>
        </div>
        <button aria-label="Menu" onClick={() => setDrawer(true)} className="rounded-md p-2 hover:bg-muted">
          <MoreVertical className="h-5 w-5" />
        </button>
      </header>

      {drawer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
          <aside className="relative h-full w-72 max-w-[85%] overflow-y-auto border-l bg-background p-3 shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium">Menu</span>
              <button aria-label="Close" onClick={() => setDrawer(false)} className="rounded-md p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <NavTree items={data.nav} onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <main className="p-4">{children}</main>
    </div>
  );
}
