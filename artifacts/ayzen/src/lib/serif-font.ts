/**
 * The serif theme face (IBM Plex Serif) is opt-in: it is the only place the app
 * uses a serif stack, and its three weights cost three extra font files (plus a
 * second Google Fonts request) for every visitor who never picks it. It is no
 * longer in the base stylesheet in index.html; it is fetched the first time the
 * serif theme is actually selected.
 */
export const SERIF_FONT_HREF =
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Serif:wght@400;500;600&display=swap";

export const SERIF_FONT_LINK_ID = "serif-font-css";

interface LinkHost {
  getElementById(id: string): unknown;
  createElement(tag: "link"): {
    id: string;
    rel: string;
    href: string;
    crossOrigin: string | null;
  };
  head: { appendChild(node: unknown): unknown };
}

/** Idempotently adds the serif stylesheet. Returns true when it added the link. */
export function ensureSerifFontLoaded(doc: LinkHost): boolean {
  if (doc.getElementById(SERIF_FONT_LINK_ID)) return false;
  const link = doc.createElement("link");
  link.id = SERIF_FONT_LINK_ID;
  link.rel = "stylesheet";
  link.href = SERIF_FONT_HREF;
  link.crossOrigin = "anonymous";
  doc.head.appendChild(link);
  return true;
}
