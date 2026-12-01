/**
 * Build the standalone diagram bundles, emitted where the API serves static
 * files from (`apps/api/public/story/`). TWO shapes of the same component:
 *
 *   diagram.js + diagram.css   the link page: an HTML shell fetches them
 *   app.html                   the in-chat app: ONE file, nothing fetched
 *
 * The app variant exists because an MCP App is sandboxed with `default-src
 * 'none'`: a second request for a script, a stylesheet or a font is refused.
 * So its JS and CSS are inlined into the document.
 *
 * Run it with `pnpm --filter diagram-view bundle`. The API's own build runs it
 * too, so a release always ships the bundle built from that release's
 * components.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../../../apps/api/public/story');

mkdirSync(out, { recursive: true });

const settings = {
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  // The components carry `"use client"` for Next; a plain browser bundle has
  // no such notion and esbuild would otherwise warn once per file.
  logOverride: { 'unsupported-jsx-comment': 'silent', 'ignored-directive': 'silent' },
};

// The page: esbuild writes the imported stylesheets beside the script.
await esbuild.build({ ...settings, entryPoints: [path.join(here, 'entry.tsx')], outfile: path.join(out, 'diagram.js') });

// The app: the same components, one file.
const app = await esbuild.build({ ...settings, entryPoints: [path.join(here, 'app-entry.tsx')], outdir: out, write: false });
const script = app.outputFiles.find((file) => file.path.endsWith('.js'))?.text ?? '';
const css = app.outputFiles.find((file) => file.path.endsWith('.css'))?.text ?? '';
writeFileSync(
  path.join(out, 'app.html'),
  `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>What this automation does</title>` +
    // `</style` could end the block early; nothing in these sheets writes it.
    `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>` +
    `</head><body><div id="diagram-root"></div>` +
    // `</script` is the only sequence that can end a script block early, and
    // the bundle is minified JS that may legitimately contain it in a string.
    `<script>${script.replace(/<\/script/gi, '<\\/script')}</script>` +
    `</body></html>`,
);

console.log(`diagram bundle → ${out}`);
