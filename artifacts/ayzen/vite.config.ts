import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import { defineConfig, type Plugin } from 'vite';
import { MODULE_IDS } from '@ayzen/module-registry';
import { designIds, loginIds, emitModuleSite, emitLandingAssets } from '@ayzen/module-registry/landing-designs';

import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';
import { firstLoadHints, renderFirstLoadHintTags, withoutAlreadyHinted } from './src/lib/first-load-hints';

const rawPort = process.env.PORT ?? '5000';

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH ?? '/';

// Module landings on the CENTRAL build: a module host that still runs this bundle (one Vercel project, many domains) is handed to its
// designed landing / own login, which are emitted as plain static files under /m/<id>/ (see lib/module-landing-gate.ts: designHandoff).
function moduleSitesPlugin(): Plugin {
  return {
    name: 'ayzen-module-sites',
    closeBundle() {
      const out = path.resolve(import.meta.dirname, 'dist/public');
      if (!fs.existsSync(out)) return;
      for (const id of designIds()) {
        emitModuleSite(id, path.join(out, 'm', id), { apiOrigin: process.env.VITE_API_URL || undefined });
        emitLandingAssets(id, out);
      }
    },
  };
}


/**
 * Adds the first-load hints Vite skips for a dynamically imported app:
 *   - <link rel="stylesheet"> for the emitted app CSS, so the preload scanner
 *     fetches it in parallel with the entry chunk instead of discovering it
 *     only after the entry has executed (one round trip saved before paint);
 *   - <link rel="modulepreload"> for the App chunk and its static imports, so
 *     they download alongside the entry instead of after it.
 * Logic lives in src/lib/first-load-hints.ts and is unit tested there.
 */
function firstLoadHintsPlugin(): Plugin {
  return {
    name: 'ayzen-first-load-hints',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const hints = withoutAlreadyHinted(html, firstLoadHints(ctx.bundle, basePath));
        if (!hints.styles.length && !hints.modulePreloads.length) return html;
        const tags = renderFirstLoadHintTags(hints);
        return html.includes('</head>') ? html.replace('</head>', tags + '\n  </head>') : tags + '\n' + html;
      },
    },
  };
}

export default defineConfig({
  base: basePath,
  define: {
    'import.meta.env.VITE_LANDING_DESIGNS': JSON.stringify(designIds().filter((d) => (MODULE_IDS as readonly string[]).includes(d)).join(',')),
    'import.meta.env.VITE_LOGIN_DESIGNS': JSON.stringify(loginIds().join(',')),
  },
  plugins: [
    react(),
    moduleSitesPlugin(),
    firstLoadHintsPlugin(),
    tailwindcss(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== 'production' &&
    process.env.REPL_ID !== undefined
      ? [
          await import('@replit/vite-plugin-cartographer').then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, '..'),
            }),
          ),
          await import('@replit/vite-plugin-dev-banner').then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@assets': path.resolve(
        import.meta.dirname,
        '..',
        '..',
        'attached_assets',
      ),
    },
    dedupe: ['react', 'react-dom'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
    // The app chunk was a single ~1.1 MB file that every authenticated page had to
    // download and parse before first paint. Splitting the heavy, rarely-changing
    // vendors out of it keeps the app chunk small and lets the browser fetch the
    // chart and vendor code in parallel (and reuse it across deploys, since these
    // chunk hashes stay stable).
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules[\\/](recharts|d3-[a-z]+|victory-vendor|react-smooth|internals)[\\/]/.test(id)) return 'charts';
          if (/node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react-vendor';
          if (/node_modules[\\/](@radix-ui|@floating-ui|lucide-react|class-variance-authority|clsx|tailwind-merge)[\\/]/.test(id)) return 'ui-vendor';
          return undefined;
        },
      },
    },
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
