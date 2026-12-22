/* Opens the app in Chromium. Requests for the engines on the CDN are answered from node_modules, so tests need no internet.
   numpy and pandas come from PYODIDE_DIR, a full Pyodide download. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { pyodideDir } from '../tools/engines.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), TYPE = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml', woff2: 'font/woff2', md: 'text/markdown', gz: 'application/gzip' }; const type = (f) => TYPE[f.split('.').pop()] || 'application/octet-stream';
const modules = path.join(root, 'node_modules'), PLACES = [[/^https:\/\/cdn\.jsdelivr\.net\/pyodide\/v[\d.]+\/full\/(.*)$/, (m) => [pyodideDir() && path.join(pyodideDir(), m[1]), path.join(modules, 'pyodide', m[1])]], [/^https:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/(@[^/]+\/[^@/]+)@[^/]+\/(.*)$/, (m) => [path.join(modules, m[1], m[2])]]];
export async function serve() { const s = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': type(f), 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); }); await new Promise((d) => s.listen(0, '127.0.0.1', d)); return { url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() }; }
export async function open(options = {}) {
  const { chromium, devices } = createRequire('/')('playwright'), site = await serve(), browser = await chromium.launch(), context = await browser.newContext({ ...(options.phone ? devices['Pixel 7'] : { viewport: { width: 1360, height: 900 } }), colorScheme: options.dark ? 'dark' : 'light', serviceWorkers: 'block', ...options.context }); const errors = [], missing = [];
  await context.route(/^https:\/\//, async (route) => { const u = route.request().url(); for (const [re, to] of PLACES) { const m = re.exec(u.split('?')[0]); const f = m && to(m).find((x) => x && fs.existsSync(x)); if (f) return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': type(f), 'access-control-allow-origin': '*' } }); } missing.push(u); return route.abort(); });
  const page = await context.newPage(); page.setDefaultTimeout(options.timeout || 8000); page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); const go = async (hash) => { await page.goto(`${site.url}#${hash}`); await page.waitForSelector('#app > :not(noscript)'); }; return { page, context, errors, missing, go, url: site.url, close: async () => { await browser.close(); site.close(); } };
}
