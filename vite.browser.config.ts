// The build of the app that needs no server: all of it, the server code included, runs in
// the visitor's browser and keeps its data there. Made for a host that only serves files
// (GitHub Pages). See browser/ for the pieces that stand in for the server's own.
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { type Plugin, defineConfig } from 'vite';

const root = import.meta.dirname;
const at = (file: string): string => path.resolve(root, file);

// The address the site is served under. GitHub Pages serves a project at /<repository>/.
const base = process.env.JUNG_BASE ?? '/Jung/';
// Folders ending in .nosync are kept out of iCloud Drive, which this project lives in.
const outDir = 'dist-browser.nosync';

/** Modules of the app that need a server, and what stands in for each of them here. */
const STAND_INS: Record<string, string> = {
  'src/transport': 'browser/transport.ts',
  'server/env': 'browser/env.ts',
  'server/storage': 'browser/storage.ts',
  'server/push': 'browser/push.ts',
  'server/ai/claude': 'browser/claude.ts',
  'server/media/openai': 'browser/openai.ts',
  'server/media/art': 'browser/art.ts',
  'server/media/images': 'browser/images.ts',
};

/** Packages that only work on a server, and what stands in for each of them here. */
const PACKAGE_STAND_INS: Record<string, string> = {
  'better-sqlite3': 'browser/shims/better-sqlite3.ts',
  'node:fs': 'browser/shims/node-fs.ts',
  'node:path': 'browser/shims/node-path.ts',
  'node:crypto': 'browser/shims/node-crypto.ts',
  'node:module': 'browser/shims/node-module.ts',
  'hono/body-limit': 'browser/shims/hono-body-limit.ts',
};

/** The same list, in the form Vite's own name-replacement takes (it also covers Node's built-in modules in the tests). */
export function packageStandIns(): { find: RegExp; replacement: string }[] {
  return Object.entries(PACKAGE_STAND_INS).map(([name, file]) => ({ find: new RegExp(`^${name.replace(/[/.]/g, '\\$&')}$`), replacement: at(file) }));
}

/** Anything else of this kind, asked for by the app's own code, has no place in a browser. */
const SERVER_ONLY = /^(node:|sharp$|web-push$|openai$|@anthropic-ai\/|all-the-cities$|@hono\/node-server)/;

export function standIns(): Plugin {
  const byFile = new Map(Object.entries(STAND_INS).map(([from, to]) => [at(from), at(to)]));
  return {
    name: 'jung:stand-ins',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer) return null;
      const from = importer.split('?')[0];
      if (SERVER_ONLY.test(source) && !from.includes('/node_modules/')) {
        this.error(`"${source}" só existe num servidor, e ${path.relative(root, from)} pede-o. Falta-lhe um substituto em browser/ (ver STAND_INS).`);
      }
      if (!source.startsWith('.')) return null;
      const file = path.resolve(path.dirname(from), source).replace(/\.tsx?$/, '');
      return byFile.get(file) ?? null;
    },
  };
}

/** Files the app asks for only later, when a screen needs them: not part of getting started. */
const LATER = /^(cities)$/;

/**
 * Writes into the page the names of the files the server code is made of. They are asked
 * for one after another as the code reaches them; with the list, the app asks for all of
 * them at once (browser/transport.ts).
 */
function startFiles(): Plugin {
  return {
    name: 'jung:start-files',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const files = Object.values(ctx.bundle ?? {});
        const code = files.filter((f) => f.type === 'chunk' && !f.isEntry && !LATER.test(f.name)).map((f) => f.fileName);
        const database = files.filter((f) => f.type === 'asset' && f.fileName.endsWith('.wasm')).map((f) => f.fileName);
        if (!code.length) return [];
        return [{ tag: 'meta', attrs: { name: 'jung-arranque', content: [...code, ...database].sort().join(' ') }, injectTo: 'head' }];
      },
    },
  };
}

function forStaticHosting(): Plugin {
  return {
    name: 'jung:static-hosting',
    apply: 'build',
    closeBundle() {
      const out = at(outDir);
      if (!fs.existsSync(path.join(out, 'index.html'))) return;
      // A host that only serves files answers an address it has no file for with 404.html.
      // Every screen of the app is such an address, so that page is the app itself.
      fs.copyFileSync(path.join(out, 'index.html'), path.join(out, '404.html'));
      // Tells GitHub Pages to publish the files exactly as they are.
      fs.writeFileSync(path.join(out, '.nojekyll'), '');
    },
  };
}

export default defineConfig({
  base,
  plugins: [standIns(), react(), startFiles(), forStaticHosting()],
  resolve: { alias: packageStandIns() },
  build: {
    outDir,
    emptyOutDir: true,
    target: 'es2022',
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
});
