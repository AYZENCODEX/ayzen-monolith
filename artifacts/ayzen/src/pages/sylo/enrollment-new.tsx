/**
 * pages/sylo/enrollment-new.tsx — /vault/enrollment/new
 *
 * Enroll an entity into a project (same form Skarn has): pick the project first, then the
 * enroll form opens — choose entities (or paste serials) + Main / Info / Recovery details.
 */
import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { customFetch, useListProjects } from "@workspace/api-client-react";
import { EnrollDialog } from "@/pages/user/project-entities";
import { getMetaByTypeKey } from "@/config/projects";
import { InlineError, EmptyState } from "@/components/console";

export default function EnrollmentNew() {
  const [, go] = useLocation();
  const [q, setQ] = useState("");
  const [project, setProject] = useState<any | null>(null);
  const { data, isLoading, error } = useListProjects({ limit: 200 } as never);
  const projects: any[] = useMemo(() => ((data as any)?.projects ?? []) as any[], [data]);
  const shown = projects.filter((p) => !q || `${p.name ?? ""} ${p.projectType ?? ""} ${p.category ?? ""}`.toLowerCase().includes(q.toLowerCase()));

  const enr = useQuery({
    queryKey: ["enroll-new", project?.id], enabled: !!project,
    queryFn: () => customFetch<any[]>(`/api/projects/${project.id}/enrollments`),
  });
  const enrolledIds = useMemo(() => new Set<number>((Array.isArray(enr.data) ? enr.data : []).map((e: any) => Number(e.vaultEntryId)).filter(Boolean)), [enr.data]);
  const meta = project ? getMetaByTypeKey(project.projectType) : undefined;

  return (
    <div className="stack page-enter">
      <button type="button" className="back" onClick={() => go("/vault/enrollment/overview")}>‹ Enrollment</button>
      <div className="ph"><div><div className="eb">Enrollment</div><h1>Enroll an entity</h1><p>Pick the project, then choose the entity and fill its Main / Info / Recovery details.</p></div></div>
      <div className="card">
        <div className="tool">
          <label className="in" style={{ flex: 1 }}>
            <Search size={14} aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a project…" aria-label="Find a project" />
          </label>
        </div>
        {isLoading && <div className="row" style={{ padding: "14px 18px" }} role="status"><div className="g"><b>Loading…</b></div></div>}
        {!isLoading && error ? <InlineError error={error} /> : null}
        {!isLoading && !error && shown.length === 0 && <EmptyState icon={Search} title="No projects" description={q ? "Try a different search." : "No project to enroll into yet."} />}
        {shown.map((p) => (
          <button key={p.id} type="button" className="row go" style={{ padding: "14px 18px", width: "100%", textAlign: "left" }} onClick={() => setProject(p)}>
            <span className="mk">{(String(p.name ?? "·").trim().slice(0, 2) || "··").toUpperCase()}</span>
            <div className="g"><b>{p.name}</b><span>{p.category ?? p.projectType ?? "Project"}</span></div>
          </button>
        ))}
      </div>
      {project && (
        <EnrollDialog
          open onOpenChange={(o) => { if (!o) setProject(null); }}
          projectId={Number(project.id)} alreadyEnrolledIds={enrolledIds}
          showDataEntity={meta?.category === "Exchange"}
          onEnrolled={() => go(`/vault/enrollment/project/${project.id}`)}
        />
      )}
    </div>
  );
}
