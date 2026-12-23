/* Starts the language runners under Node, with the same versions the page loads. */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
export async function sql() { const { PGlite } = await import('@electric-sql/pglite'); const { SqlRunner } = await import('../js/run/sql.js'); const db = new PGlite(); await db.waitReady; return SqlRunner.create(db); }
/* numpy and pandas come from a full Pyodide download in PYODIDE_DIR or node_modules/pyodide-full, and from the CDN when there is none. */
export function pyodideDir() { const dir = process.env.PYODIDE_DIR || fileURLToPath(new URL('node_modules/pyodide-full/', root)); return fs.existsSync(dir) ? dir.replace(/\/?$/, '/') : ''; }
export async function python() {
  const { loadPyodide, version } = await import('pyodide'); const { PythonRunner } = await import('../js/run/python.js'); const dir = pyodideDir(), cache = fileURLToPath(new URL('node_modules/.cache/pyodide/', root));
  const py = await loadPyodide(dir ? { indexURL: dir, packageBaseUrl: dir } : { packageBaseUrl: `https://cdn.jsdelivr.net/pyodide/v${version}/full/`, packageCacheDir: cache }); return new PythonRunner(py, fileURLToPath(new URL('vendor/py/', root)));
}
/* A program that overflows the stack takes the runtime with it, so every call starts a new one. */
let again = 0; export async function cs() {
  const at = (n) => new URL(`vendor/cs/${n}`, root), get = (n) => fs.readFileSync(at(n)), tag = again++ ? `?${again}` : ''; const [{ dotnet }, { CsRunner }] = await Promise.all([import(`${at('dotnet.js')}${tag}`), import('../js/run/cs.js')]);
  return CsRunner.create(dotnet, [get('net.gz'), get('desk.gz')], (name) => `${at(name)}${tag}`);
}
export async function cpp() {
  const { runClang } = await import('@yowasp/clang'); const { CppRunner } = await import('../js/run/cpp.js'); const quiet = (a, f, o) => runClang(a, f, { fetchProgress() {}, ...o });
  const get = (n) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(new URL(`vendor/cpp/${n}.gz`, root)))); const r = new CppRunner(quiet, { 'libc++.a': get('libc++.a'), 'libc++abi.a': get('libc++abi.a'), 'rt.o': get('rt.o') }); await r.headers(); return r;
}
