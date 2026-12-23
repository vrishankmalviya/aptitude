/* Opens the app in Chromium. The engines come from node_modules instead of the CDN.
   Only numpy and pandas are not there: they come from PYODIDE_DIR, a full Pyodide download, or else from the CDN.
   With ONLINE=1 everything comes from the real CDN. */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { pyodideDir } from '../tools/engines.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), modules = path.join(root, 'node_modules'), online = !!process.env.ONLINE;
const TYPE = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml', woff2: 'font/woff2', md: 'text/markdown', png: 'image/png', webmanifest: 'application/manifest+json', gz: 'application/gzip' };
const type = (f) => TYPE[f.split('.').pop()] || 'application/octet-stream';
const PLACES = [
  [/^https:\/\/cdn\.jsdelivr\.net\/pyodide\/v[\d.]+\/full\/(.*)$/, (m) => [pyodideDir() && path.join(pyodideDir(), m[1]), path.join(modules, 'pyodide', m[1])]],
  [/^https:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/(@[^/]+\/[^@/]+)@[^/]+\/(.*)$/, (m) => [path.join(modules, m[1], m[2])]],
];
/* The compressed package as the npm registry hands it out, downloaded once. */
function fromRegistry(url) {
  const m = /^https:\/\/registry\.npmjs\.org\/(@[^/]+)\/([^/]+)\/-\/\2-(.*)\.tgz$/.exec(url); if (!m) return null; const box = path.join(modules, '.cache/packages'), file = path.join(box, `${m[1].slice(1)}-${m[2]}-${m[3]}.tgz`);
  if (!fs.existsSync(file)) { fs.mkdirSync(box, { recursive: true }); execFileSync('npm', ['pack', `${m[1]}/${m[2]}@${m[3]}`, '--pack-destination', box], { stdio: 'pipe' }); } return file;
}
/* Playwright, or null when it is not installed. */
export const playwright = (() => { try { return createRequire(import.meta.url)('playwright'); } catch { return null; } })();

export async function serve() {
  const server = http.createServer((q, r) => {
    let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': type(f), 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((d) => server.listen(0, '127.0.0.1', d));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } };
}
/* options: phone, dark, width, timeout, context for anything else Playwright takes, refuse(url, size) for a CDN that says no,
   and hub, a stand-in for GitHub from github.mjs.
   errors collects what the page complains about, missing the addresses nobody could answer. */
export async function open(options = {}) {
  const { chromium, devices } = playwright, site = await serve(), browser = await chromium.launch(), errors = [], missing = [];
  const device = options.phone ? { ...devices['Pixel 7'], ...(options.width ? { viewport: { width: options.width, height: 780 } } : {}) } : { viewport: { width: options.width || 1360, height: 900 } };
  const context = await browser.newContext({ ...device, colorScheme: options.dark ? 'dark' : 'light', serviceWorkers: 'block', ...options.context });
  if (!online || options.hub) await context.route(/^https:\/\//, async (route) => {
    const url = route.request().url(); if (options.hub && /^https:\/\/(api\.github|gist\.githubusercontent)\.com\//.test(url)) return options.hub.route(route); if (online) return route.continue();
    for (const [re, to] of PLACES) { const m = re.exec(url.split('?')[0]), f = m && to(m).find((x) => x && fs.existsSync(x)); if (f && options.refuse?.(url, fs.statSync(f).size)) return route.fulfill({ status: 403, body: 'File size exceeded the limit', headers: { 'access-control-allow-origin': '*' } }); if (f) return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': type(f), 'access-control-allow-origin': '*' } }); }
    const whole = fromRegistry(url); if (whole) return route.fulfill({ status: 200, body: fs.readFileSync(whole), headers: { 'content-type': 'application/octet-stream', 'access-control-allow-origin': '*' } });
    return route.continue();
  });
  context.on('requestfailed', (r) => { if (/^https:/.test(r.url())) missing.push(r.url()); });
  const page = await context.newPage(); page.setDefaultTimeout(options.timeout || 8000);
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const go = async (hash) => { await page.goto(`${site.url}#${hash}`); await page.waitForSelector('#app > :not(noscript)'); };
  return { page, context, errors, missing, go, url: site.url, close: async () => { await browser.close(); site.close(); } };
}
