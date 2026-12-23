/* Runs one engine off the main thread. ?kind=py, sql, cpp or cs. */
import { fromNpm } from './source.js';
const kind = new URL(self.location).searchParams.get('kind'), tell = (type, x) => self.postMessage({ type, ...x });
const START = {
  async py() {
    const base = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/'; tell('loading', { text: 'Getting Python, about 6 MB' });
    const [{ loadPyodide }, { PythonRunner }] = await Promise.all([import(`${base}pyodide.mjs`), import('./python.js')]); return new PythonRunner(await loadPyodide({ indexURL: base }), new URL('../../vendor/py/', import.meta.url).href);
  },
  async sql() {
    tell('loading', { text: 'Getting the database, about 5 MB' }); const [db, { SqlRunner }] = await Promise.all([fromNpm('@electric-sql/pglite', '0.6.2', 'dist/index.js', async ({ PGlite }) => { const pg = new PGlite(); await pg.waitReady; return pg; }), import('./sql.js')]); tell('loading', { text: 'Setting up the tables' }); return SqlRunner.create(db);
  },
  async cpp() {
    tell('loading', { text: 'Getting the C++ compiler, about 26 MB' }); let shown = -1; const says = (part) => { const p = Math.floor(part * 100); if (p !== shown) { shown = p; tell('loading', { text: `Getting the C++ compiler, ${p}%`, part }); } };
    const [runClang, { CppRunner }, ...libs] = await Promise.all([fromNpm('@yowasp/clang', '22.0.0-git20695-13', 'gen/bundle.js', async (m) => { await m.runLLVM(null, {}, { fetchProgress: ({ totalLength, doneLength }) => says(doneLength / totalLength) }); return m.runClang; }, says), import('./cpp.js'), ...['libc++.a', 'libc++abi.a', 'rt.o'].map(async (n) => { const r = await fetch(new URL(`../../vendor/cpp/${n}.gz`, import.meta.url)); if (!r.ok) throw new Error('The C++ library did not load.'); return [n, new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]; })]);
    const runner = new CppRunner(runClang, Object.fromEntries(libs)); const key = `https://quant.desk/headers-${runner.stamp()}`; let box = null; try { box = await caches.open('quant-desk-cpp'); const hit = await box.match(key); if (hit) { runner.pch = new Uint8Array(await hit.arrayBuffer()); return runner; } } catch { /* storage is off: build every time */ }
    tell('loading', { text: 'Preparing the standard library, once' }); const pch = await runner.headers(); try { for (const k of await box.keys()) await box.delete(k); await box.put(key, new Response(pch)); } catch { /* no room to keep it */ } return runner;
  },
  async cs() {
    self.dotnetSidecar = true; // .NET takes a worker that already listens to messages for one of its own threads, unless this says otherwise
    tell('loading', { text: 'Getting C#, about 8 MB' }); const at = (n) => new URL(`../../vendor/cs/${n}`, import.meta.url), get = async (n) => { const r = await fetch(at(n)); if (!r.ok) throw new Error('C# did not load.'); return new Uint8Array(await r.arrayBuffer()); };
    const [{ dotnet }, { CsRunner }, ...boxes] = await Promise.all([import(at('dotnet.js')), import('./cs.js'), get('net.gz'), get('desk.gz')]); tell('loading', { text: 'Starting C#' }); return CsRunner.create(dotnet, boxes);
  },
};
let runner; const ready = START[kind]().then((r) => { runner = r; tell('ready'); }, (e) => tell('failed', { text: String(e?.message || e) }));
self.onmessage = async ({ data }) => {
  await ready; if (!runner) return tell('done', { id: data.id, failed: true }); if (runner.prepare) await runner.prepare(data.args, (text) => tell('loading', { text })); tell('begin', { id: data.id });
  try { const result = await runner[data.method](data.args, (item) => tell('emit', { id: data.id, item })); tell('done', { id: data.id, result, broken: result.broken }); } catch (e) { tell('done', { id: data.id, result: { out: [{ type: 'error', text: `The engine stopped: ${e?.message || e}`, message: String(e?.message || e) }], checks: [], error: { message: String(e?.message || e), text: String(e?.message || e) } }, broken: true }); }
};
