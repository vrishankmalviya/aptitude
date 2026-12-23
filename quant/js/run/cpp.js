/* Compiles C++ with clang in the browser and runs it, with or without checks. */
import { start } from './wasi.js';
import { STD, cppTests, mainFor } from './check.hpp.js';
import { rules } from './compare.js';

const FLAGS = ['-std=c++23', '-O1', '-fno-builtin', '-fwasm-exceptions', '-D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_EXTENSIVE', '-Idesk', '-fsanitize=signed-integer-overflow,integer-divide-by-zero,shift,bounds,null,return,unreachable,vla-bound,float-cast-overflow', '-fsanitize-minimal-runtime', '-fno-sanitize-recover=all', '-fno-sanitize-trap=local-bounds'];
// libc++ asks this header what to do when a safety check fails: say what went wrong, then stop.
const HANDLER = { __assertion_handler: '#pragma once\nextern "C" [[noreturn]] void desk_assert(const char*) noexcept;\n#define _LIBCPP_ASSERTION_HANDLER(message) ::desk_assert(message)\n' };
const text = new TextDecoder();

export class CppRunner {
  /* files: { 'libc++.a', 'libc++abi.a', 'rt.o' } as bytes. pch: saved header bytes, or null to build them. */
  constructor(clang, files) { this.clang = clang; this.files = files; this.pch = null; }
  stamp() { let h = 2166136261; for (const c of STD + FLAGS.join(' ')) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); } // changes when the saved headers would no longer fit
  async headers() { // compiling the standard headers once makes every later run several times faster
    const parts = []; let err = '';
    try { await this.clang(['clang++', ...FLAGS, '-x', 'c++-header', '-Xclang', '-fno-pch-timestamp', 'std.hpp', '-o', '-'], { 'std.hpp': STD, desk: HANDLER }, { stdout: (b) => { if (b) parts.push(b.slice()); }, stderr: (b) => { if (b) err += text.decode(b); } }); } catch (e) { throw new Error(err || String(e)); }
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } this.pch = out; return out;
  }
  async build(sources, main, extra = []) {
    let err = '';
    try {
      const r = await this.clang(['clang++', ...FLAGS, '-Wall', '-Wextra', '-fno-caret-diagnostics', ...(this.pch ? ['-include-pch', 'std.pch'] : ['-include', 'std.hpp']), ...extra, '-Leh', '-Wl,--wrap=__main_void', '-Wl,-z,stack-size=1048576', main, 'eh/rt.o', '-o', 'a.wasm'], { ...sources, eh: this.files, 'std.hpp': STD, desk: HANDLER, ...(this.pch ? { 'std.pch': this.pch } : {}) }, { stdout: null, stderr: (b) => { if (b) err += text.decode(b); } });
      return { wasm: r['a.wasm'], notes: tidy(err) };
    } catch (e) { if (!err) throw e; return { error: tidy(err) }; }
  }
  async run({ code, q = {}, stdin = '' }, emit = () => {}) {
    const given = q.given?.cpp || ''; if (!/\bmain\s*\(/.test(code)) { const b = await this.build({ 'solution.cpp': code, 'given.hpp': given, 'main.cpp': '#include "given.hpp"\n#include "solution.cpp"\nint main() {}\n' }, 'main.cpp'); return { out: b.error ? [problem(b.error)] : [...warnings(b.notes), { type: 'note', text: 'It compiles. There is no main() to run, so press Check to test it.' }] }; }
    const b = await this.build({ 'solution.cpp': code, 'given.hpp': given, 'main.cpp': '#include "given.hpp"\n#include "solution.cpp"\n' }, 'main.cpp'); if (b.error) return { out: [problem(b.error)] };
    const out = [...warnings(b.notes)]; out.forEach(emit); const r = await this.exec(b.wasm, stdin, (x) => { out.push(x); emit(x); }); if (r.end) { out.push(r.end); emit(r.end); } return { out };
  }
  async check({ code, q }, emit = () => {}) {
    const parts = cppTests(q.tests.cpp), tests = parts.filter((p) => !p.stmt);
    const main = `#include "given.hpp"\n#define main desk_your_main\n#include "solution.cpp"\n#undef main\nusing namespace std::string_literals;\n#pragma clang optimize off\nint main() {\n  ${mainFor(parts)}\n}\n`; // the checks themselves are not optimised: otherwise a call whose result nobody uses is dropped, and within() times nothing
    const b = await this.build({ 'solution.cpp': code, 'given.hpp': q.given?.cpp || '', 'main.cpp': main }, 'main.cpp', ['-Wno-unused', '-Wno-return-type']);
    if (b.error) { const own = b.error.filter((e) => e.file === 'solution.cpp' && e.kind === 'error'); const p = problem(b.error); if (!own.length) p.text = `The checks could not call your code. Compare the name, parameters and return type with the question.\n${p.text}`; return { out: [p], checks: [], error: p }; }
    const checks = []; let now = -1; const out = []; let printed = [];
    const r = await this.exec(b.wasm, '', (x) => { if (x.mark) { if ('start' in x.mark) { now = x.mark.start; printed = []; } else { const t = tests[x.mark.id]; checks.push({ label: t.left, note: t.note, ok: x.mark.ok, got: x.mark.got, want: x.mark.want, error: x.mark.error || undefined, printed: printed.join('').slice(0, 1500) || undefined }); now = -1; } return; } if (now >= 0) printed.push(x.text); else { out.push(x); emit(x); } });
    // Every check must have reported. A crash in a line between two checks, or exit(0) in the middle, may not look like success.
    if (checks.length < tests.length) { const t = tests[checks.length]; checks.push({ label: t.left, note: t.note, ok: false, error: r.end?.type === 'error' ? `${now < 0 ? 'Stopped on the way to this check. ' : ''}${r.end.text}` : 'The program ended before it reached this check.', printed: now >= 0 && printed.length ? printed.join('').slice(0, 1500) : undefined }); }
    const broken = rules(q, code, 'cpp'); if (broken && checks.every((c) => c.ok)) checks.push({ label: 'How it is written', ok: false, why: broken }); return { out, checks };
  }
  async exec(wasm, stdin, emit) {
    let line = ''; const err = [], dec = new TextDecoder(), dec2 = new TextDecoder();
    const push = (s) => { line += s; let i; while ((i = line.indexOf('\n')) >= 0) { const l = line.slice(0, i + 1); line = line.slice(i + 1); const m = l.indexOf('\x1e'); if (m >= 0) { if (m) emit({ type: 'text', text: l.slice(0, m) }); emit({ type: 'mark', mark: JSON.parse(l.slice(m + 1)) }); } else emit({ type: 'text', text: l }); } };
    const r = await start(wasm, { stdin, write: (fd, b) => { if (fd === 2) err.push(dec2.decode(b, { stream: true })); else push(dec.decode(b, { stream: true })); } });
    if (line) emit({ type: 'text', text: line }); const e = err.join('').replace(/^.*?:\d+:\d+: /gm, '').trim(); if (r.code === 0) return { end: e ? { type: e.startsWith('Note:') ? 'note' : 'err', text: e } : null };
    if (r.code === -2) return { end: { type: 'error', text: 'Stopped: it printed more than 400,000 characters.', message: 'too much output' } };
    const why = r.trap && !e ? (/unreachable/.test(r.trap) ? 'The program stopped at undefined behaviour or abort().' : /out of bounds/.test(r.trap) ? 'The program read or wrote memory it does not own.' : /stack|recursion/i.test(r.trap) ? 'Stack overflow: the recursion never stops.' : r.trap) : ''; const t = [e, why].filter(Boolean).join('\n') || `The program ended with exit code ${r.code}.`;
    if (r.code > 0 && r.code < 128 && !r.trap) return { end: { type: 'note', text: `${e ? `${e}\n` : ''}main() returned ${r.code}.` } }; return { end: { type: 'error', text: t, message: t.split('\n')[0] } };
  }
}
/* Compiler output as a list, without the harness's own file names. */
function tidy(err) {
  const list = []; for (const l of err.split('\n')) { const m = /^(?:\.\/)?(\S+?):(\d+):(\d+): (error|warning|note|fatal error): (.*)$/.exec(l); if (m) list.push({ file: m[1], line: Number(m[2]), col: Number(m[3]), kind: m[4].replace('fatal ', ''), text: m[5] }); else { const u = /undefined symbol: (.*)$/.exec(l); if (u) list.push({ file: '', kind: 'error', text: `Declared but never defined: ${u[1]}` }); } }
  return list.length || !err.trim() ? list : [{ file: '', kind: 'error', text: err.trim().slice(0, 600) }];
}
const where = (e) => (e.file === 'solution.cpp' ? `line ${e.line}: ` : e.file === 'given.hpp' ? `given code, line ${e.line}: ` : '');
function problem(list) { const errs = list.filter((e) => e.kind === 'error'), mine = errs.filter((e) => e.file === 'solution.cpp'), use = (mine.length ? mine : errs).slice(0, 4); return { type: 'error', line: mine[0]?.line, message: use[0]?.text || 'It did not compile.', text: use.map((e) => `${where(e)}${e.text}`).join('\n') }; }
const warnings = (list) => list.filter((e) => e.kind === 'warning' && e.file === 'solution.cpp').slice(0, 5).map((e) => ({ type: 'warn', line: e.line, text: `line ${e.line}: warning: ${e.text.replace(/ \[-W[^\]]*\]$/, '')}` }));
