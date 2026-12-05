/**
 * pages/sylo/public-profile.tsx — /p/:username
 * Public, unauthenticated profile. The owner opts in from Sylo → Profile; otherwise this shows
 * "not found". Only fields the API marks public are rendered (no email, phone or balances).
 */
import { useEffect, useState } from "react";
import { useParams } from "wouter";
import { CountValue } from "@/components/sylo/motion";

interface PublicProfile {
  username: string; displayName: string | null; avatarUrl: string | null; bio: string | null; location: string | null;
  websiteUrl: string | null; twitterHandle: string | null; discordHandle: string | null; telegramHandle: string | null;
  verified: boolean; memberSince: string; projectCount: number; tasksCompleted: number;
}

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const safeUrl = (u: string | null) => { try { const x = new URL(/^https?:\/\//i.test(u ?? "") ? (u as string) : `https://${u}`); return x.protocol === "http:" || x.protocol === "https:" ? x.href : null; } catch { return null; } };
const handle = (h: string | null) => (h ?? "").replace(/^@/, "").trim();

const CSS = `
.pp{min-height:100vh;background:radial-gradient(1200px 500px at 50% -10%,rgba(201,167,90,.14),transparent 60%),#0a0c0e;color:#ece8de;font:15px/1.55 'IBM Plex Sans',system-ui,sans-serif;display:grid;place-items:start center;padding:max(28px,env(safe-area-inset-top)) 16px 48px}
.pp *{box-sizing:border-box}.pp-wrap{width:min(560px,100%);display:grid;gap:14px}
.pp-top{display:flex;justify-content:space-between;align-items:center;font:11px 'IBM Plex Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:#8a8f88;animation:pp-fade .6s ease both}
.pp-card{background:#12151a;border:1px solid rgba(255,255,255,.08);border-radius:22px;padding:26px 22px;animation:pp-rise .6s cubic-bezier(.2,.7,.2,1) both}
.pp-head{display:flex;gap:16px;align-items:center}
.pp-av{width:84px;height:84px;border-radius:50%;flex:0 0 auto;display:grid;place-items:center;font:600 28px 'IBM Plex Sans',sans-serif;color:#c9a75a;background:#1a1d22;border:2px solid rgba(201,167,90,.55);object-fit:cover;position:relative;animation:pp-pop .7s cubic-bezier(.2,.7,.2,1) .1s both}
.pp-name{margin:0;font:600 24px/1.15 'IBM Plex Sans',sans-serif;letter-spacing:-.01em;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pp-user{font:12px 'IBM Plex Mono',monospace;color:#8a8f88;margin-top:3px}
.pp-badge{font:600 10px 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:#34d399;border:1px solid rgba(52,211,153,.4);background:rgba(52,211,153,.1);padding:3px 8px;border-radius:99px}
.pp-bio{margin:18px 0 0;color:#c9c6bc;white-space:pre-wrap;overflow-wrap:anywhere}
.pp-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
.pp-chip{display:inline-flex;align-items:center;gap:6px;font:12px 'IBM Plex Mono',monospace;color:#d9d4c6;background:#171a20;border:1px solid rgba(255,255,255,.08);border-radius:99px;padding:7px 12px;text-decoration:none;transition:transform .18s,border-color .18s,background .18s;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
a.pp-chip:hover{transform:translateY(-2px);border-color:rgba(201,167,90,.6);background:#1c2027}
.pp-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.pp-stat{background:#12151a;border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:14px;animation:pp-rise .6s cubic-bezier(.2,.7,.2,1) both}
.pp-stat:nth-child(1){animation-delay:.12s}.pp-stat:nth-child(2){animation-delay:.2s}.pp-stat:nth-child(3){animation-delay:.28s}
.pp-stat small{display:block;font:10px 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:#8a8f88}
.pp-stat b{display:block;font:600 22px 'IBM Plex Sans',sans-serif;margin-top:4px;font-variant-numeric:tabular-nums}
.pp-skel{height:200px;border-radius:22px;background:linear-gradient(90deg,#12151a 25%,#191d23 50%,#12151a 75%);background-size:200% 100%;animation:pp-sheen 1.4s linear infinite}
.pp-miss{text-align:center;padding:48px 22px}.pp-miss h1{margin:0 0 6px;font:600 22px 'IBM Plex Sans',sans-serif}.pp-miss p{margin:0;color:#8a8f88}
.pp-foot{text-align:center;font:11px 'IBM Plex Mono',monospace;color:#6b706a;animation:pp-fade .8s ease .4s both}
@keyframes pp-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes pp-fade{from{opacity:0}to{opacity:1}}
@keyframes pp-pop{from{opacity:0;transform:scale(.7)}to{opacity:1;transform:none}}
@keyframes pp-sheen{to{background-position:-200% 0}}
@media(max-width:420px){.pp-head{flex-direction:column;text-align:center}.pp-name{justify-content:center}.pp-links{justify-content:center}.pp-av{width:96px;height:96px}}
@media(prefers-reduced-motion:reduce){.pp *{animation:none!important;transition:none!important}}
`;

export default function SyloPublicProfile() {
  const { username = "" } = useParams<{ username: string }>();
  const [p, setP] = useState<PublicProfile | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");

  useEffect(() => {
    let off = false;
    setState("loading");
    fetch(`${BASE}/api/public/profile/${encodeURIComponent(username)}`)
      .then(async (r) => {
        if (off) return;
        if (r.status === 404) return setState("missing");
        if (!r.ok) return setState("error");
        setP(await r.json()); setState("ok");
      })
      .catch(() => !off && setState("error"));
    return () => { off = true; };
  }, [username]);

  useEffect(() => {
    if (p) document.title = `${p.displayName || p.username} (@${p.username}) · Sylo`;
    return () => { document.title = "Sylo"; };
  }, [p]);

  const site = p ? safeUrl(p.websiteUrl) : null;
  const tw = p ? handle(p.twitterHandle) : "", tg = p ? handle(p.telegramHandle) : "", dc = p ? (p.discordHandle ?? "").trim() : "";
  const since = p ? new Date(p.memberSince).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "";

  return (
    <div className="pp">
      <style>{CSS}</style>
      <main className="pp-wrap">
        <div className="pp-top"><span>Sylo</span><span>Public profile</span></div>
        {state === "loading" && <div className="pp-skel" role="status" aria-label="Loading profile" />}
        {(state === "missing" || state === "error") && (
          <div className="pp-card pp-miss">
            <h1>{state === "missing" ? "Profile not found" : "Couldn’t load this profile"}</h1>
            <p>{state === "missing" ? "This profile is private or doesn’t exist." : "Check your connection and try again."}</p>
          </div>
        )}
        {state === "ok" && p && (
          <>
            <section className="pp-card">
              <div className="pp-head">
                {p.avatarUrl ? <img className="pp-av" src={p.avatarUrl} alt="" referrerPolicy="no-referrer" /> : <div className="pp-av" aria-hidden="true">{p.username.slice(0, 2).toUpperCase()}</div>}
                <div style={{ minWidth: 0 }}>
                  <h1 className="pp-name">{p.displayName || p.username}{p.verified && <span className="pp-badge">Verified</span>}</h1>
                  <div className="pp-user">@{p.username}</div>
                </div>
              </div>
              {p.bio && <p className="pp-bio">{p.bio}</p>}
              <div className="pp-links">
                {p.location && <span className="pp-chip">📍 {p.location}</span>}
                {site && <a className="pp-chip" href={site} target="_blank" rel="noopener noreferrer nofollow">↗ {site.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a>}
                {tw && <a className="pp-chip" href={`https://x.com/${encodeURIComponent(tw)}`} target="_blank" rel="noopener noreferrer nofollow">𝕏 @{tw}</a>}
                {tg && <a className="pp-chip" href={`https://t.me/${encodeURIComponent(tg)}`} target="_blank" rel="noopener noreferrer nofollow">✈ @{tg}</a>}
                {dc && <span className="pp-chip">Discord · {dc}</span>}
              </div>
            </section>
            <section className="pp-stats" aria-label="Stats">
              <div className="pp-stat"><small>Joined</small><b>{since}</b></div>
              <div className="pp-stat"><small>Projects</small><b><CountValue value={p.projectCount} /></b></div>
              <div className="pp-stat"><small>Tasks done</small><b><CountValue value={p.tasksCompleted} /></b></div>
            </section>
          </>
        )}
        <div className="pp-foot">{window.location.host}/p/{username}</div>
      </main>
    </div>
  );
}
