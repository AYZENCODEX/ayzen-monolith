/**
 * Brand logo for a local-account category (Reddit, LinkedIn, GitHub, Google, Facebook, X).
 * Categories without a bundled logo (Discord, custom ones…) get a tinted initial instead.
 */
import { LOCAL_ACCOUNT_PLATFORM_META } from "@/config/vault-local";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const FILE: Record<string, string> = {
  reddit: "reddit", linkedin: "linkedin", github: "github", google: "google", gmail: "google",
  facebook: "facebook", twitter: "x", x: "x", "twitter / x": "x",
};

export const logoFor = (category: string | null | undefined) => FILE[String(category ?? "").trim().toLowerCase()] ?? null;

export function CategoryLogo({ category, size = 36 }: { category: string | null | undefined; size?: number }) {
  const f = logoFor(category);
  const name = String(category ?? "?");
  const box = { width: size, height: size, borderRadius: Math.round(size * 0.28), flex: "none" as const };
  if (f) {
    return <img src={`${BASE}/logos/${f}.png`} alt={name} width={size} height={size} loading="lazy" style={{ ...box, objectFit: "cover", background: "#fff" }} />;
  }
  const color = LOCAL_ACCOUNT_PLATFORM_META[name]?.color ?? "#22d3ee";
  return (
    <span aria-label={name} style={{ ...box, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: size * 0.42, color, background: `${color}22`, border: `1px solid ${color}55` }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
