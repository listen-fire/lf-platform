/**
 * Show the chat app the way a chat host does, and screenshot it: the dev loop
 * has no chat client, so this plays one.
 *
 *   node packages/diagram-view/standalone/preview-app.mjs --link <story url> --out <png>
 *        [--viewport 420x700] [--click <selector>] [--wait <ms>]
 *
 * It fetches the link page, takes the diagram the server inlined in it, and
 * serves a scratch page that frames `apps/api/public/story/app.html` in a
 * sandboxed iframe. It answers the app's `ui/initialize` with that diagram as
 * the tool result's `_meta`, exactly where `app-host.ts` reads it, and grows
 * the frame to the size the app reports. A link page with no diagram (an
 * automation with an error) hands the app the bare link, as the tool's text
 * does. Run `pnpm --filter diagram-view bundle` first.
 */

import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
// Playwright is the API's dev dependency; this tool borrows it.
const { chromium } = createRequire(path.join(repo, 'apps/api/package.json'))('playwright');
// The constants package is TypeScript, which plain node cannot load; the key
// is one string literal in it.
const constants = readFileSync(path.join(repo, 'packages/platform-constants/story_app.ts'), 'utf8');
const STORY_RESULT_META_KEY = constants.match(/export const STORY_RESULT_META_KEY = "([^"]+)"/)?.[1];
if (STORY_RESULT_META_KEY === undefined) throw new Error('STORY_RESULT_META_KEY not found in platform-constants/story_app.ts');

function flag(name) {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? undefined : process.argv[at + 1];
}

const link = flag('link');
const out = flag('out');
if (!link || !out) {
  console.error('usage: preview-app.mjs --link <story url> --out <png> [--viewport WxH] [--click <selector>] [--wait <ms>]');
  process.exit(1);
}
const [width, height] = (flag('viewport') ?? '420x700').split('x').map(Number);
const click = flag('click');
const wait = Number(flag('wait') ?? '1200');

const page = await (await fetch(link)).text();
const match = page.match(/<script type="application\/json" id="diagram-data">([\s\S]*?)<\/script>/);
const view = match ? JSON.parse(match[1]) : undefined;
const name = page.match(/<title>([^<]*)<\/title>/)?.[1]?.replace(/ — Listen-Fire$/, '') ?? 'This automation';
const toolResult = {
  content: [{ type: 'text', text: JSON.stringify({ name, storyUrl: link }) }],
  ...(view === undefined ? {} : { _meta: { [STORY_RESULT_META_KEY]: view } }),
};

const appHtml = readFileSync(path.join(repo, 'apps/api/public/story/app.html'), 'utf8');
const hostHtml = `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;background:#f6f7f9;font-family:system-ui}#frame{display:block;width:100%;border:0;background:#fff}</style>
</head><body><iframe id="frame" sandbox="allow-scripts" src="/app.html"></iframe>
<script>
const frame = document.getElementById('frame');
const toolResult = ${JSON.stringify(toolResult).replace(/</g, '\\u003c')};
const maxHeight = ${height};
frame.style.height = maxHeight + 'px';
window.addEventListener('message', (event) => {
  const message = event.data;
  if (!message || message.jsonrpc !== '2.0') return;
  const reply = (result) => frame.contentWindow.postMessage({ jsonrpc: '2.0', id: message.id, result }, '*');
  if (message.method === 'ui/initialize') {
    reply({ protocolVersion: '2026-01-26', hostContext: { theme: 'light', containerDimensions: { maxHeight }, toolResult } });
  } else if (message.method === 'ui/notifications/size-changed') {
    frame.style.height = Math.min(maxHeight, message.params.height) + 'px';
    window.reportedSize = message.params;
  } else if (message.method === 'ui/open-link') {
    window.openedLink = message.params.url;
    reply({});
  }
});
</script></body></html>`;

const server = createServer((request, response) => {
  const body = request.url === '/app.html' ? appHtml : hostHtml;
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  response.end(body);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

const browser = await chromium.launch();
try {
  const tab = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  tab.on('pageerror', (error) => errors.push(error.message));
  await tab.goto(`http://127.0.0.1:${port}/`);
  await tab.waitForTimeout(wait);
  if (click) {
    await tab.frameLocator('#frame').locator(click).first().click();
    await tab.waitForTimeout(500);
  }
  await tab.screenshot({ path: out, fullPage: true });
  const reported = await tab.evaluate(() => window.reportedSize ?? null);
  console.log(JSON.stringify({ out, drawn: view !== undefined, reported, errors }));
} finally {
  await browser.close();
  server.close();
}
