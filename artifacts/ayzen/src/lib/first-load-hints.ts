/**
 * First-load hints for the SPA shell.
 *
 * Vite only links what the entry chunk imports *statically*. This app loads the
 * real application with `import("./App")`, so the built index.html shipped with
 * no app stylesheet link and no modulepreload for the App graph:
 *
 *   HTML -> entry.js (11 KB) -> App.js + react-vendor + ui-vendor
 *
 * Two costs follow: the stylesheet is discovered only after entry.js has run (a
 * full extra round trip before anything paints), and App.js plus its vendors
 * cannot be requested until entry.js is parsed (another serial hop). Emitting
 * the tags into index.html lets the browser fetch them in parallel with the
 * entry chunk. The functions here are pure so the build behaviour is testable.
 */

export interface OutputChunkLike {
  type: "chunk" | "asset";
  fileName: string;
  isEntry?: boolean;
  imports?: string[];
  dynamicImports?: string[];
  viteMetadata?: { importedCss?: Iterable<string> };
}

export interface FirstLoadHints {
  styles: string[];
  modulePreloads: string[];
}

/** Chunks that must never be pulled onto the critical path. */
const NEVER_PRELOAD: RegExp[] = [/posthog/i, /landing/i];

export function withBase(base: string, fileName: string): string {
  const clean = base && base !== "/" ? `/${base.replace(/^\/+|\/+$/g, "")}` : "";
  return `${clean}/${fileName.replace(/^\/+/, "")}`;
}

export function firstLoadHints(
  bundle: Record<string, OutputChunkLike | unknown>,
  base = "/",
): FirstLoadHints {
  const chunks = Object.values(bundle).filter(
    (c): c is OutputChunkLike => !!c && typeof c === "object" && (c as OutputChunkLike).type === "chunk",
  );
  const entry = chunks.find((c) => c.isEntry);
  if (!entry) return { styles: [], modulePreloads: [] };

  const byName = new Map(chunks.map((c) => [c.fileName, c]));

  // The app chunk: what the entry pulls in dynamically (import("./App")).
  const appChunks = (entry.dynamicImports ?? [])
    .map((f) => byName.get(f))
    .filter((c): c is OutputChunkLike => !!c && NEVER_PRELOAD.every((re) => !re.test(c.fileName)));

  const graph: OutputChunkLike[] = [];
  const seen = new Set<string>();
  const walk = (chunk: OutputChunkLike) => {
    if (seen.has(chunk.fileName)) return;
    seen.add(chunk.fileName);
    if (NEVER_PRELOAD.some((re) => re.test(chunk.fileName))) return;
    graph.push(chunk);
    for (const dep of chunk.imports ?? []) {
      const next = byName.get(dep);
      if (next) walk(next);
    }
  };
  for (const app of appChunks) walk(app);

  const styles: string[] = [];
  const pushCss = (chunk?: OutputChunkLike) => {
    for (const css of Array.from(chunk?.viteMetadata?.importedCss ?? [])) {
      const href = withBase(base, css);
      if (!styles.includes(href)) styles.push(href);
    }
  };
  pushCss(entry);
  for (const chunk of graph) pushCss(chunk);

  return {
    styles,
    // The entry is already fetched by its <script type="module"> tag; a
    // modulepreload for it would be a second request for the same URL.
    modulePreloads: graph
      .filter((c) => c.fileName !== entry.fileName)
      .map((c) => withBase(base, c.fileName)),
  };
}

/** Serialises hints as the tags that go into <head>. */
export function renderFirstLoadHintTags(hints: FirstLoadHints): string {
  const lines = hints.styles.map(
    (href) => `  <link rel="stylesheet" id="app-css" href="${href}">`,
  );
  for (const href of hints.modulePreloads) {
    lines.push(`  <link rel="modulepreload" crossorigin href="${href}">`);
  }
  return lines.join("\n");
}

/**
 * Drops hints Vite already emitted for the entry (react-vendor is both a
 * static import of the entry and part of the app graph), so the head does not
 * carry the same modulepreload twice.
 */
export function withoutAlreadyHinted(html: string, hints: FirstLoadHints): FirstLoadHints {
  const already = (href: string) => html.includes(`href="${href}"`);
  return {
    styles: hints.styles.filter((href) => !already(href)),
    modulePreloads: hints.modulePreloads.filter((href) => !already(href)),
  };
}
