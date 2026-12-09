/**
 * Loading placeholders for the OKAS console.
 *
 * Why these exist: pages used to render `null` (or a bare "Loading…" line) while a route
 * chunk or the /coaching/me probe was in flight, so the content area collapsed and the
 * layout jumped when data arrived. These blocks hold the real geometry (card padding, row
 * height, avatar size) so nothing shifts on arrival.
 *
 * They reuse `.okas-skel` from styles/okas.css (already has the okas-shimmer keyframes), so
 * there is no new CSS and no new dependency.
 */
import type { CSSProperties } from "react";

function Block({ w, h = 12, r, style }: { w: number | string; h?: number; r?: number; style?: CSSProperties }) {
  return <span className="okas-skel" style={{ display: "block", width: w, height: h, borderRadius: r, ...style }} />;
}

/** One card-shaped placeholder: title line, sub line, then `rows` content lines. */
export function CardSkeleton({ rows = 3, title = true }: { rows?: number; title?: boolean }) {
  return (
    <div className="okas-card" aria-hidden="true" style={{ padding: 16 }}>
      {title && <Block w="38%" h={13} />}
      {title && <Block w="62%" h={9} style={{ marginTop: 8, marginBottom: 16 }} />}
      <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
        {Array.from({ length: rows }, (_, i) => (
          <Block key={i} w={`${88 - i * 9}%`} />
        ))}
      </div>
    </div>
  );
}

/** Rows that mirror `.okas-row` (avatar + name + trailing value) so a list does not jump. */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="okas-card" role="status" aria-busy="true" aria-live="polite" style={{ padding: 0 }}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="okas-row" style={{ padding: "10px 16px", gap: 12 }}>
          <span className="okas-skel" style={{ width: 30, height: 30, borderRadius: 999, flex: "none" }} />
          <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
            <Block w={`${45 + ((i * 13) % 35)}%`} />
            <Block w={`${22 + ((i * 7) % 20)}%`} h={8} />
          </span>
          <Block w={54} />
        </div>
      ))}
    </div>
  );
}

/** Bare placeholder lines, for cards that only have a few text rows. */
export function Lines({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden="true" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
      {Array.from({ length: rows }, (_, i) => (
        <Block key={i} w={`${76 - i * 12}%`} />
      ))}
    </div>
  );
}

/** Header + stat row + list: the shape most OKAS pages have. */
export function PageSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="okas-pagehead" style={{ marginBottom: 18 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Block w={86} h={9} />
          <Block w={190} h={18} r={6} />
          <Block w={260} h={9} />
        </div>
      </div>
      <div className="okas-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", marginBottom: 16 }} aria-hidden="true">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="okas-card" style={{ padding: 14 }}>
            <Block w="55%" h={8} />
            <Block w="38%" h={20} r={6} style={{ marginTop: 10 }} />
          </div>
        ))}
      </div>
      <ListSkeleton rows={rows} />
    </div>
  );
}

/**
 * Shown while the route chunk downloads, i.e. before the page can mount at all.
 * Deliberately lighter than PageSkeleton: nav is already painted, only the pane is empty.
 */
export function RouteSkeleton() {
  return <PageSkeleton rows={5} />;
}

/** Shown while /coaching/me resolves. Holds the pane so the sidebar does not flash away. */
export function GateSkeleton() {
  return <PageSkeleton rows={4} />;
}
