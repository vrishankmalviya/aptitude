/* Starts the language runners under Node, with the same versions the page loads. */
import fs from 'node:fs';
import zlib from 'node:zlib';

const root = new URL('../', import.meta.url);
export async function sql() { const { PGlite } = await import('@electric-sql/pglite'); const { SqlRunner } = await import('../js/run/sql.js'); const db = new PGlite(); await db.waitReady; return SqlRunner.create(db); }
/* PYODIDE_DIR points at a full Pyodide download; without it numpy and pandas come from the CDN. */
export async function python() {
  const { loadPyodide, version } = await import('pyodide'); const { PythonRunner } = await import('../js/run/python.js'); const dir = process.env.PYODIDE_DIR;
  const py = await loadPyodide(dir ? { indexURL: dir, packageBaseUrl: dir } : { packageBaseUrl: `https://cdn.jsdelivr.net/pyodide/v${version}/full/` }); return new PythonRunner(py);
}
export async function cpp() {
  const { runClang } = await import('@yowasp/clang'); const { CppRunner } = await import('../js/run/cpp.js'); const quiet = (a, f, o) => runClang(a, f, { fetchProgress() {}, ...o });
  const get = (n) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(new URL(`vendor/cpp/${n}.gz`, root)))); const r = new CppRunner(quiet, { 'libc++.a': get('libc++.a'), 'libc++abi.a': get('libc++abi.a'), 'rt.o': get('rt.o') }); await r.headers(); return r;
}
