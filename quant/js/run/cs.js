/* Runs C# and its checks. The compiler and the runtime are .NET itself, see tools/cs-runtime. */
import { cppTests as parts } from './check.hpp.js'; // checks look the same in both languages: statements, "call == value", "call"
import { rules } from './compare.js';

const unzip = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
/* A box holds many files: the length of the list, the list, then one file after the other. */
export async function unbox(gz) { const b = await unzip(gz), n = new DataView(b.buffer).getUint32(0, true), files = new Map(); let at = 4 + n; for (const [name, size] of JSON.parse(new TextDecoder().decode(b.subarray(4, at)))) { files.set(name, b.subarray(at, at + size)); at += size; } return files; }

const THREAD = /new\s+Thread\b/;
export class CsRunner {
  /* dotnet: what vendor/cs/dotnet.js hands out. boxes: net.gz and desk.gz as bytes. script: the address of a file of the runtime. */
  static async create(dotnet, boxes, script = null) {
    const files = new Map((await Promise.all(boxes.map(unbox))).flatMap((m) => [...m])), r = new CsRunner(); r.write = () => {}; r.mark = () => {};
    const net = await dotnet.withResourceLoader((type, name) => { if (files.has(name)) return Promise.resolve(new Response(files.get(name), { headers: { 'content-type': 'application/wasm' } })); return script ? script(name) : undefined; }).withConfig({ disableIntegrityCheck: true }).create();
    net.setModuleImports('desk', { write: (s) => r.write(s), mark: (...a) => r.mark(...a) }); r.size = () => net.Module.HEAP8.length; r.go = (await net.getAssemblyExports('desk')).Desk.Host.Go; files.clear();
    // The first run prepares the compiler, which takes a second. Better now than when somebody waits for an answer.
    await r.go('record W(string A, decimal B);', 'var l = new List<W> { new("a", 1m) };\nforeach (var g in l.Where(x => x.B > 0).GroupBy(x => x.A).OrderBy(g => g.Key)) Console.WriteLine($"{g.Key} {g.Sum(x => x.B):F2}");\nasync Task<int> F(int n) { await Task.Yield(); return n switch { > 1 => n, _ => 0 }; }\nawait F(2);', testsFor(parts('await F(2) == 2'))); return r;
  }
  /* Programs that have run stay in memory. Long before that hurts, a fresh engine takes over. */
  full() { return this.size() > 6e8; }
  async run({ code, q = {} }, emit = () => {}) {
    const out = [], put = (x) => { out.push(x); emit(x); }; let r; this.write = (text) => put({ type: 'text', text });
    try { r = JSON.parse(await this.go(q.given?.cs || '', code, '')); } catch (e) { put(crash(e, code)); return { out, broken: true }; } finally { this.write = () => {}; }
    const bad = r.problems.filter((p) => p.kind === 'error'); if (bad.length) return { out: [problem(bad)] };
    if (r.error) put(failure(r.error, code)); if (r.idle) put({ type: 'note', text: 'It compiles. Nothing calls your code yet, so press Check to test it, or call it yourself and print the result.' }); return { out: [...warnings(r.problems), ...out], broken: this.full() };
  }
  async check({ code, q }, emit = () => {}) {
    const all = parts(q.tests.cs), tests = all.filter((p) => !p.stmt), checks = [], out = []; let now = -1, printed = [], r;
    this.write = (text) => { if (now >= 0) printed.push(text); else { const x = { type: 'text', text }; out.push(x); emit(x); } };
    this.mark = (id, state, got, want, error) => { if (!state) { now = id; printed = []; return; } const t = tests[id]; checks.push({ label: t.left, note: t.note, ok: state === 1, got, want, error: error || undefined, printed: printed.join('').slice(0, 1500) || undefined }); now = -1; };
    let end = null, broken = false; try { r = JSON.parse(await this.go(q.given?.cs || '', code, testsFor(all))); } catch (e) { end = crash(e, code); broken = true; } finally { this.write = () => {}; this.mark = () => {}; }
    if (r) { const bad = r.problems.filter((p) => p.kind === 'error'); if (bad.length) { const p = problem(bad); if (!bad.some((e) => e.file === 'code.cs')) p.text = `The checks could not call your code. Compare the name, parameters and return type with the question.\n${p.text}`; return { out: [p], checks: [], error: p }; } if (r.error) end = failure(r.error, code); }
    if (end && !checks.length && now < 0) return { out: [...out, end], checks: [], error: end, broken };
    // Every check must have reported: what ends the program in the middle may not look like success.
    if (checks.length < tests.length) { const t = tests[checks.length]; checks.push({ label: t.left, note: t.note, ok: false, error: end ? `${now < 0 ? 'Stopped on the way to this check. ' : ''}${end.text}` : 'The program ended before it reached this check.', printed: now >= 0 && printed.length ? printed.join('').slice(0, 1500) : undefined }); }
    const rule = rules(q, code, 'cs'); if (rule && checks.every((c) => c.ok)) checks.push({ label: 'How it is written', ok: false, why: rule }); return { out, checks, broken: broken || this.full() };
  }
}
/* A list in square brackets on the right has no type of its own, so it is compared as a list of what the left side holds. */
function testsFor(all) {
  let id = 0; return all.map((p) => { if (p.stmt) return p.stmt; const n = id++, what = p.right === undefined ? `Truth(${n}, (${p.left}))` : p.right[0] === '[' ? `Items(${n}, (${p.left}), ${p.right})` : `Compare(${n}, (${p.left}), (${p.right}))`; return `Desk.Checks.Begin(${n}); try { Desk.Checks.${what}; } catch (Exception desk) { Desk.Checks.Threw(${n}, desk); }`; }).join('\n');
}
const lineOf = (at) => { const [file, line] = at.split(':'); return { file, line: Number(line) }; };
const place = (p) => (p.file === 'code.cs' ? `line ${p.line}: ` : p.file === 'given.cs' ? `given code, line ${p.line}: ` : '');
const says = (p) => `${place(p)}${p.text}${/[.?)]$/.test(p.text) ? '' : '.'} (${p.id})`;
function problem(list) { const mine = list.filter((p) => p.file === 'code.cs'), use = (mine.length ? mine : list).slice(0, 4); return { type: 'error', line: mine[0]?.line, message: use[0].text, text: use.map(says).join('\n') }; }
const warnings = (list) => list.filter((p) => p.kind === 'warning' && p.file === 'code.cs').slice(0, 5).map((p) => ({ type: 'warn', line: p.line, text: says({ ...p, file: '', text: `line ${p.line}: warning: ${p.text}` }) }));
/* An exception that nobody caught, with the lines it came through. */
function failure(e, code) {
  const at = e.at.map(lineOf).filter((x) => x.file !== 'tests.cs'), mine = at.find((x) => x.file === 'code.cs'); if (e.name === 'TooMuchOutput') return { type: 'error', text: e.text, message: 'too much output' };
  const why = /Cannot wait on monitors/.test(e.text) ? 'This line blocks the only thread there is in the page, so the task it waits for can never finish. Use await instead of Wait() or Result.' : e.name === 'PlatformNotSupportedException' && THREAD.test(code) ? 'A browser page cannot start threads of its own. Task.Run and await work here.' : '';
  return { type: 'error', line: mine?.line, message: `${e.name}: ${e.text}`, text: [`Unhandled exception. ${e.name}: ${why || e.text}`, ...(e.inner && !why ? [` ---> ${e.inner}`] : []), ...at.map((x) => `   at ${x.file === 'given.cs' ? 'given code, ' : ''}line ${x.line}`)].join('\n') };
}
const crash = (e, code) => { const text = String(e?.message || e), ended = /exit\(/.test(text), deep = ended && !/Environment\s*\.\s*Exit/.test(code); return { type: 'error', message: deep ? 'Stack overflow' : text, text: deep ? 'Stack overflow: the recursion never stops.' : ended ? 'The program ended itself with Environment.Exit.' : `The engine stopped: ${text}` }; };
