/* Runs everything in content/ on the same engines the page uses.
   node tools/check.mjs [name ...] [--write] [--fresh] [--weak] [-v]
   --write fills in the ```out blocks with real output. --fresh ignores results remembered from earlier runs.
   Everything typed in a git terminal is also compared with the real git, when this computer has version 2.43.
   Every workflow is also read by actionlint, when this computer has it (ACTIONLINT=path, or in the PATH).
   --weak lists git commands of model answers that no check would miss. */
import { fork, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRACKS, LANGS, forEngine, parseModule, slug } from '../js/parse.js';
import * as ci from '../js/run/ci.js';
import * as git from '../js/run/git.js';
import { toText } from '../js/run/text.js';
import { explore, parseThreads } from '../js/run/threads.js';
import { pyodideDir } from './engines.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), me = fileURLToPath(import.meta.url), LIMIT = 60, SLOW = { ci: 2000, py: 6000, sql: 6000, tsql: 6000, cpp: 12000, cs: 6000 }; // ms. The page stops a run after 20 s, C++ after 40 s, and a phone is a few times slower than this machine
const ENGINE = { py: 'python', cpp: 'cpp', cs: 'cs', sql: 'sql', tsql: 'sql' };
const sha = (s) => createHash('sha1').update(s).digest('hex');
if (process.send) await worker(); else await main();

/* ---- one engine per process ---- */
async function worker() {
  const E = await import('./engines.mjs'); const made = {}; const engine = (l) => (made[l] ||= E[l]()); engine.lost = (l) => { delete made[l]; }; process.on('message', async (t) => {
    try { if (t.do !== 'native') await engine(ENGINE[t.lang]); const since = Date.now(), r = await job(t, engine); r.ms = Date.now() - since; process.send({ id: t.id, r }); } catch (e) { process.send({ id: t.id, r: { fail: `the engine failed: ${e.stack || e}`.slice(0, 900) } }); }
  }); process.send({ ready: true });
}
async function job(t, engine) {
  if (t.do === 'native') return native(t); if (t.lang === 'git') return shell(t); if (t.lang === 'ci') return flow(t);
  const r = await engine(ENGINE[t.lang]), alive = (x) => { if (x.broken) engine.lost(ENGINE[t.lang]); return x; };
  if (t.do === 'run') { const { out } = alive(await r.run({ lang: t.lang, code: t.code, q: t.q })); return { text: toText(t.bare ? out.filter((x) => x.type !== 'warn' && x.type !== 'note') : out, t.lang), error: out.some((x) => x.type === 'error') }; }
  const c = alive(await r.check({ lang: t.lang, code: t.code, q: t.q })); const bad = c.checks.find((x) => !x.ok);
  return { ok: !c.error && !bad && c.checks.length > 0, n: c.checks.length, why: c.error ? c.error.text || c.error.message : bad ? `${bad.label}: ${bad.why || bad.error || `got ${bad.got}, expected ${bad.want}`}` : c.checks.length ? '' : 'no checks ran', compile: !!c.error && !/^RecursionError/.test(c.error.message), out: toText(c.out || [], t.lang).slice(0, 400) };
}
/* git needs no engine, it runs right here. */
async function shell(t) {
  if (t.do === 'lesson') return { text: await git.transcript(t.code, await git.play(t.before)) }; if (t.do === 'run') return { text: t.bare ? await git.last(t.code, t.q) : await git.transcript(t.code, await git.begin(t.q)) };
  const c = await git.check(t.code, t.q), bad = c.checks.find((x) => !x.ok); return { ok: !bad && c.checks.length > 0, n: c.checks.length, why: bad ? `${bad.label}: got\n${bad.got}\nexpected\n${bad.want}` : 'no checks', out: '' };
}
/* A workflow is played right here, too. */
async function flow(t) {
  if (t.do === 'run') { const r = await ci.run(t.code, t.q); return { text: t.bare ? await ci.last(t.code, t.q) : r.out.map((x) => x.text).join('\n'), error: r.out.some((x) => x.type === 'error') }; }
  const c = await ci.check(t.code, t.q), bad = c.checks.find((x) => !x.ok); return { ok: !c.error && !bad && c.checks.length > 0, n: c.checks.length, why: c.error ? c.error.text : bad ? `${bad.label}, got ${bad.got}` : 'no checks', out: '' };
}
/* What the page says about a workflow, against another program that knows the rules. */
function happens(role) { return role.replace(/^run( invalid)?\s*/, '').split(' / ').join('\n'); }
function meant(f) { return f.lang === 'ci' ? /^run invalid/.test(f.role) : f.role.includes('fails'); }
function compareWithActionlint(files, fail) {
  if (!files.length) return; const tool = process.env.ACTIONLINT || 'actionlint', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flows-')); try { execFileSync(tool, ['--version'], { stdio: 'ignore' }); } catch { console.log('workflows not compared with actionlint: there is none on this computer'); return; }
  try { files.forEach((f, i) => fs.writeFileSync(path.join(dir, `${i}.yml`), f.code)); let out = ''; try { execFileSync(tool, ['-shellcheck=', '-pyflakes=', '-format', '{{json .}}', ...files.map((_, i) => `${i}.yml`)], { cwd: dir, encoding: 'utf8', maxBuffer: 1e8 }); } catch (e) { out = e.stdout; } const said = JSON.parse(out || '[]').filter((x) => !/potentially untrusted|could not read reusable workflow|the runner of .* action is too old|label "/.test(x.message) && !(x.kind === 'action')); for (const x of said) { const f = files[Number(path.basename(x.filepath, '.yml'))]; fail(`${f.name}, read by actionlint`, `line ${x.line}: ${x.message}`); } console.log(`${files.length} workflows read by actionlint`); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
/* Threads do not start inside a browser page, so these run on this machine, C++ twice: once plainly, once under the race detector. */
function native(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-')); try {
    if (t.lang === 'py') { fs.writeFileSync(path.join(dir, 'a.py'), `${t.q.given?.py || ''}\n${t.code}`); return { text: execFileSync('python3', ['-I', path.join(dir, 'a.py')], { encoding: 'utf8', timeout: 40000, stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd() }; }
    if (t.lang === 'cs') { const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' }, o = { encoding: 'utf8', timeout: 100000, stdio: ['ignore', 'pipe', 'pipe'], cwd: dir, env }; fs.writeFileSync(path.join(dir, 'a.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable><AllowUnsafeBlocks>true</AllowUnsafeBlocks><InvariantGlobalization>true</InvariantGlobalization></PropertyGroup></Project>'); fs.writeFileSync(path.join(dir, 'a.cs'), t.code); if (t.q.given?.cs) fs.writeFileSync(path.join(dir, 'given.cs'), t.q.given.cs); execFileSync('dotnet', ['build', '-c', 'Release', '-o', 'out', '-v', 'q'], o); return { text: execFileSync('dotnet', ['out/a.dll'], o).trimEnd() }; }
    fs.writeFileSync(path.join(dir, 'a.cpp'), `${t.q.given?.cpp || ''}\n${t.code}`); const o = { encoding: 'utf8', timeout: 100000, stdio: ['ignore', 'pipe', 'pipe'], cwd: dir };
    execFileSync('g++', ['-std=c++23', '-O2', '-Wall', '-Wextra', 'a.cpp', '-o', 'a', '-pthread'], o); const text = execFileSync('./a', [], o).trimEnd();
    if (!/races/.test(t.role)) { execFileSync('g++', ['-std=c++23', '-O1', '-g', '-fsanitize=thread', 'a.cpp', '-o', 'b', '-pthread'], o); execFileSync('./b', [], { ...o, env: { ...process.env, TSAN_OPTIONS: 'halt_on_error=1' } }); }
    return { text };
  } catch (e) { return { text: '', fail: String(e.stderr || e.message).slice(0, 900) }; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/* ---- the list of jobs ---- */
function fences(src) { // every runnable block with the place of its "out" block
  const L = src.split('\n'), out = []; let i = 0;
  while (i < L.length) {
    const m = /^```(\w+)\s+(.*)$/.exec(L[i]); if (!m) { if (/^```\S*/.test(L[i])) { i++; while (i < L.length && L[i].trim() !== '```') i++; } i++; continue; }
    let j = i + 1; while (L[j].trim() !== '```') j++; const f = { lang: m[1], role: m[2].trim(), code: L.slice(i + 1, j).join('\n'), line: i + 1, end: j }; let k = j + 1; while (k < L.length && !L[k].trim()) k++;
    if (/^```out/.test(L[k] || '')) { let e = k + 1; while (L[e].trim() !== '```') e++; f.out = { from: k, to: e, tag: L[k].slice(6).trim(), text: L.slice(k + 1, e).join('\n') }; }
    if (/^(run|native|trace)\b/.test(f.role)) out.push(f); i = j + 1;
  }
  return out;
}
async function main() {
  const args = process.argv.slice(2), flag = (f) => args.includes(f), names = args.filter((a) => !a.startsWith('-')), fails = [], tasks = [], scripts = [], flows = [], answers = [], ids = new Set(); let questions = 0;
  const fail = (where, why) => fails.push(`${where}\n    ${String(why).replace(/\n/g, '\n    ')}`);
  const files = TRACKS.flatMap((t) => { const d = path.join(root, 'content', t.id); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.md')).sort().map((f) => ({ track: t.id, file: f, at: path.join(d, f) })) : []; }).filter((f) => !names.length || names.some((n) => `${f.track}/${f.file}`.includes(n)));
  /* A git question: the answer passes, also when every hash is another one because time went on, and doing nothing does not. */
  const shells = (q, passes, fails2, need) => {
    if (q.kind === 'number') return; const all = q.kind === 'trace' ? [q.trace] : [q.code.git, ...(q.alt.git || []), ...(q.kind === 'bug' ? [q.buggy] : [])].filter(Boolean); for (const [i, a] of all.entries()) scripts.push({ name: `${q.id}, ${i ? `script ${i + 1}` : 'answer'}`, steps: [...git.steps(q.setup || ''), ...git.steps(a), ...git.tests(q.tests.git).map((t) => ({ cmd: t.cmd }))] });
    if (q.kind === 'trace' || !q.tests.git) return; passes('git', `git status\ngit status\n${q.code.git}`, 'The model answer, two minutes later,'); fails2('git', '', 'Doing nothing'); if (q.kind === 'bug') fails2('git', q.buggy, 'The wrong way'); need(!/\bat 20|\bserver |\bas (mia|ben|you)/.test(q.code.git), 'the answer uses a helper of the setups'); answers.push(q);
  };
  const add = (t) => { const task = { id: tasks.length, ...t, then: (r) => { task.answered = true; if (t.do !== 'native' && r.ms > SLOW[t.lang] * (Number(process.env.PATIENCE) || 1)) fail(t.from, `one ${LANGS[t.lang]} run takes ${(r.ms / 1000).toFixed(1)} s, too slow for the page: ${(t.code || '').trim().split('\n')[0].slice(0, 80)}`); t.then(r); } }; tasks.push(task); };
  for (const f of files) {
    f.src = fs.readFileSync(f.at, 'utf8'); let mod; try { mod = parseModule(f.src, f.track, f.file); } catch (e) { fail(`${f.track}/${f.file}`, e.message); continue; }
    if (!mod.questions.length) fail(mod.id, 'no practice questions'); if (!mod.lesson.length) fail(mod.id, 'no lesson');
    const outs = fences(f.src); let n = 0; const given = {}, setup = {}, parts = new Set(mod.lesson.flatMap((b) => (b.text ? [...b.text.matchAll(/^## (.*)$/gm)].map((m) => slug(m[1].replace(/[`*]/g, ''))) : []))), told = new Map(git.chapters(mod.lesson).map((c) => [c.block, c]));
    const long = []; for (const c of told.values()) { if (!c.before) long.push(c.after); else if (long.length) long[long.length - 1] = c.after; else long.push(c.after); } long.forEach((l, i) => scripts.push({ name: `${mod.id}, session ${i + 1}`, steps: l }));
    const compare = (fence, where, varies) => (r) => {
      if (r.fail) return fail(where, r.fail); if (meant(fence) ? !r.error : r.error) return fail(where, meant(fence) ? 'meant to fail, but it ran' : r.text);
      if (varies) { // the numbers differ from run to run, so a recorded output stays for as long as the code does
        const tag = sha(`${varies}\n${fence.code}`).slice(0, 6); if (fence.out?.tag === tag) return; if (flag('--write')) { (f.edits ||= []).push({ fence, text: r.text, tag }); return; }
        return fail(where, fence.out ? 'the code has changed since its output was recorded (run with --write)' : 'no output recorded (run with --write)');
      }
      if (!fence.out || fence.out.text !== r.text) { if (flag('--write')) { f.edits ||= []; f.edits.push({ fence, text: r.text }); } else fail(where, `${fence.out ? 'the output shown is not what it prints' : 'no output recorded'} (run with --write)\n${r.text.slice(0, 500)}`); }
    };
    for (const b of mod.lesson) {
      if (b.text) continue; if (b.role === 'given') { given[b.lang] = [given[b.lang], b.code].filter(Boolean).join('\n'); continue; } if (b.role === 'setup') { setup[b.lang] = [setup[b.lang], b.code].filter(Boolean).join('\n'); continue; }
      if (!/^(run|native)\b/.test(b.role)) continue; const fence = outs[n++], where = `${mod.id}, line ${fence.line}`; if (fence.code !== b.code) { fail(where, 'blocks out of step'); break; } if (b.lang === 'git') { add({ from: where, do: 'lesson', lang: 'git', code: b.code, before: told.get(b).before, then: compare(fence, where) }); continue; }
      if (b.lang === 'ci' && !meant(b)) flows.push({ name: where, code: b.code }); add({ from: where, do: b.role.startsWith('native') ? 'native' : 'run', role: b.role, lang: b.lang, code: b.code, q: { tables: mod.tables, given: { ...given }, setup: b.lang === 'ci' ? happens(b.role) : setup[b.lang] }, then: compare(fence, where, b.lang !== 'ci' && /varies|native/.test(b.role) && (given[b.lang] || ' ')) });
    }
    for (const q of mod.questions) {
      questions++; if (ids.has(q.id)) fail(q.id, 'the same title twice'); ids.add(q.id); const need = (c, why) => { if (!c) fail(q.id, why); };
      need(q.ask.length, 'no question text'); need(!q.ask.some((b) => /^(kind|lang|part|tables|uses|avoid|answer|tolerance|unit|order|output|stops|labels): /m.test(b.text || '')), 'a setting stands below the question text, where it only shows as text'); need(q.explain?.length, 'no "### Question" explanation'); need(q.logic?.length, 'no "### Logic"'); need(q.notes?.length || Object.keys(q.code).length, 'no "### Code"'); if (mod.questions.some((x) => x.part)) need(q.part && parts.has(slug(q.part)), q.part ? `the lesson has no part "${q.part}"` : 'no "part:" line');
      const slim = (l) => ({ ...forEngine(q), code: { [l]: q.code[l] } });
      const passes = (l, code, what) => add({ from: q.id, do: 'check', lang: l, code, q: slim(l), then: (r) => { if (r.fail || !r.ok) fail(`${q.id} (${LANGS[l]})`, `${what} does not pass. ${r.fail || r.why}${r.out ? `\n${r.out}` : ''}`); } });
      const fails2 = (l, code, what) => add({ from: q.id, do: 'check', lang: l, code, q: slim(l), then: (r) => { if (r.fail) fail(q.id, r.fail); else if (r.ok) fail(`${q.id} (${LANGS[l]})`, `${what} already passes every check`); else if (r.compile && !['sql', 'tsql', 'ci'].includes(l)) fail(`${q.id} (${LANGS[l]})`, `${what} does not even start: ${r.why}`); } });
      if (q.code.ci) { flows.push(...[q.code.ci, ...(q.alt.ci || [])].map((code) => ({ name: `${q.id}, answer`, code }))); const said = q.ask.map((b) => b.text || b.code || '').concat(q.head.ci || '', q.now.ci || '', q.buggy || '', q.given.ci || '').join('\n'), jobs = [...q.code.ci.matchAll(/^ {2}([\w-]+):\s*$/gm)].map((m) => m[1]).filter((j) => new RegExp(`(?<![\\w-])${j}(?![\\w-])`).test((q.tests.ci || '').replace(/^.*?: /gm, ''))); for (const j of jobs) need(new RegExp(`(?<![\\w-])${j}(?![\\w-])`).test(said), `the checks ask for the job ${j}, but the question never names it`); if (q.kind === 'code' && !q.now.ci) fails2('ci', 'on: push\njobs:\n  nothing:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo nothing\n', 'A workflow that does nothing'); }
      const graded = (l) => l === 'sql' || l === 'tsql' || q.tests[l]; if (q.lang === 'git' || q.code.git) shells(q, passes, fails2, need);
      if (['choice', 'match', 'word'].includes(q.kind) || q.steps) { // answered with a tap: nothing runs, so the shape is all there is to check
        need(!q.tests[q.lang], 'has code to test but is answered with a tap'); const same = (l) => new Set(l).size !== l.length, longest = (l) => Math.max(...l.map((x) => x.length));
        if (q.kind === 'choice') { const c = q.choices || [], yes = c.filter((x) => x.ok), no = c.filter((x) => !x.ok); need(c.length > 2 && c.length < 8, 'needs three to seven choices'); need(yes.length && no.length, 'needs a right and a wrong choice'); need(!same(c.map((x) => x.text)), 'the same choice twice'); if (yes.length === 1 && no.length) need(yes[0].text.length <= longest(no.map((x) => x.text)) * 1.25 + 8, 'the right choice stands out, it is much longer than the others'); }
        if (q.kind === 'match') { const p = q.pairs || [], labels = q.labels ? q.labels.split('|').map((l) => l.trim()) : [...new Set(p.map((x) => x.label))]; need(p.length > 3 && p.length < 11, 'needs four to ten lines'); need(!same(p.map((x) => x.text)), 'the same line twice'); need(new Set(p.map((x) => x.label)).size > 1, 'every line has the same group'); for (const x of p) need(labels.includes(x.label), `"${x.label}" is not one of the labels`); }
        if (q.kind === 'word') need(q.answer, 'no "answer:"'); if (q.steps) { need(q.kind === 'order', 'steps need "kind: order"'); need(q.steps.length > 3 && !same(q.steps), 'needs at least four different steps'); } continue;
      }
      if (q.kind === 'trace') { const fence = outs[n++]; need(q.trace && fence?.role === 'trace', 'no "trace" block'); if (fence) add({ from: q.id, do: 'run', lang: q.lang, code: q.trace, bare: true, q: { tables: q.tables, given: q.given, setup: q.setup }, then: compare(fence, q.id) }); continue; }
      if (q.kind === 'interleave') { const r = explore(q.threads || ''); need(r.bad > 0, 'no order of steps breaks it'); need(r.bad < r.total, 'every order breaks it');
        const t = parseThreads(q.threads || ''), known = new Set([...t.shared.map(([k]) => k), 'true', 'false', 'null', 'if', 'else', 'Math', 'deadlock']), names = (s) => [...s.replace(/'[^']*'|"[^"]*"/g, '').matchAll(/(?<![.\w])[a-z_]\w*/gi)].map((x) => x[0]); need(t.goal, 'no goal'); need(t.threads.length === 2, 'needs two threads');
        for (const x of [t.broken, ...t.threads.flatMap((y) => y.steps.flatMap((z) => [z.guard, z.code]))]) for (const n of names(x)) need(known.has(n), `"${n}" is not declared as shared`); for (const y of t.threads) for (const z of y.steps) need(!/\[[^\]]*[=<>][^\]]*\]\s*$/.test(z.says), `a condition belongs in front of the step or into its code: ${z.says}`); continue; }
      if (q.kind === 'number') { const l = Object.keys(q.code)[0]; need(q.answer !== undefined && Number.isFinite(Number(q.answer)), 'no "answer:" number'); need(l, 'no code that works the answer out'); if (l) add({ from: q.id, do: 'run', lang: l, code: q.code[l], q: { tables: q.tables, given: q.given }, then: (r) => { const v = Number(/(-?[\d.]+(?:e-?\d+)?)\D*$/i.exec(r.text || '')?.[1]); if (r.fail || r.error || !(Math.abs(v - Number(q.answer)) <= Number(q.tolerance || 0) + 1e-12)) fail(q.id, `answer says ${q.answer}, the code prints ${r.text || r.fail}`); } }); continue; }
      need(Object.keys(q.code).length, 'no model answer');
      for (const l of Object.keys(q.code)) {
        need(graded(l) || q.kind === 'bug', `no ${l} tests`); if (!graded(l)) continue; passes(l, q.code[l], 'The model answer'); (q.alt[l] || []).forEach((a) => passes(l, a, 'The other answer'));
        if (l === 'git') continue; if (/sql/.test(l) && !q.verify && !q.output) add({ from: q.id, do: 'run', lang: l, code: q.code[l], q: { tables: q.tables, given: q.given, setup: q.setup }, then: (r) => { if (/\(no rows\)\s*$/.test(r.text)) fail(q.id, 'the right answer finds nothing in the rows the reader sees'); } });
        if (q.kind !== 'code' || !['py', 'cpp', 'cs', 'ci'].includes(l)) continue; if (l === 'ci') { if (q.now.ci) fails2(l, q.now.ci, 'The workflow of today'); continue; }
        add({ from: q.id, do: 'check', lang: l, code: '', q: slim(l), then: (r) => { if (r.ok) fail(`${q.id} (${LANGS[l]})`, 'an empty answer passes every check'); } }); if (q.now[l]) fails2(l, q.now[l], 'The code of today');
        const told = [...q.ask.map((b) => b.text || b.code || ''), q.head[l], q.given[l], q.after[l], q.now[l]].join('\n'), lost = unsaid(q, l, told); need(!lost.length, `${LANGS[l]}: the checks use ${lost.join(', ')}, but the question never says that name`);
      }
      if (q.kind === 'bug') { need(q.bugLines?.length, 'no line marked !bug'); if (q.lang !== 'git' && graded(q.lang)) fails2(q.lang, q.buggy, 'The buggy version'); }
      if (q.kind === 'order') need(q.code[q.lang].split('\n').filter((x) => x.trim()).length > 2, 'too short to arrange');
    }
    if (parts.size && mod.questions.some((q) => q.part)) for (const p of parts) { const k = mod.questions.filter((q) => q.part && slug(q.part) === p).length; if (k < 2) fail(mod.id, `${k ? 'only one question' : 'no question'} about "${p}"`); }
  }
  await runAll(tasks, flag('--fresh'), flag('-v')); compareWithActionlint(flows, fail); await compareWithGit(scripts, fail, flag('--fresh')); if (flag('--weak')) await weak(answers);
  const lost = tasks.filter((t) => !t.answered); if (lost.length) fail('the checker itself', `${lost.length} tasks were never run`);
  for (const f of files) if (f.edits) { const L = f.src.split('\n'); for (const { fence, text, tag } of f.edits.sort((a, b) => b.fence.line - a.fence.line)) { const block = [`\`\`\`out${tag ? ` ${tag}` : ''}`, ...text.split('\n'), '```']; if (fence.out) L.splice(fence.out.from, fence.out.to - fence.out.from + 1, ...block); else L.splice(fence.end + 1, 0, ...block); } fs.writeFileSync(f.at, L.join('\n')); console.log(`wrote ${f.edits.length} outputs in ${f.track}/${f.file}`); }
  for (const x of fails) console.log(`FAIL ${x}`); console.log(`${files.length} modules, ${questions} questions, ${tasks.length} runs, ${fails.length} problems`); process.exit(fails.length ? 1 : 0);
}
/* Names that the answer makes up and the checks rely on. The editor is empty at the start, so the question has to say them. */
function unsaid(q, l, told) {
  const own = new Set([...q.code[l].matchAll(l === 'py' ? /^\s*(?:async )?(?:def|class) (\w+)|^(\w+)(?:: [^=\n]+)? = /gm : /\b(?:struct|class|enum|record|interface|using) (\w+)|(?<![.>:])\b(\w+)(?=\([^;{}]*\)\s*(?:const|noexcept|override)?\s*(?:=>|\{|:))/gm)].map((m) => m[1] || m[2]));
  const used = new Set(q.tests[l].replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\/\/.*|(?<=def )\w+/g, ' ').match(/[A-Za-z_]\w*/g)), said = new Set(told.match(/[A-Za-z_]\w*/g)); return [...own].filter((n) => n.length > 1 && !n.startsWith('__') && used.has(n) && !said.has(n) && !/^(if|for|while|switch|catch|return|main|sizeof|new|GetHashCode|ToString)$/.test(n));
}
/* The same scripts in the real git. What it said is kept, so only new scripts are played again. */
async function compareWithGit(scripts, fail, fresh) {
  if (!scripts.length) return; let version = ''; try { version = execFileSync('git', ['--version'], { encoding: 'utf8' }).trim(); } catch { /* none */ } if (!/ 2\.43\./.test(version)) { console.log(`not compared with the real git: ${version ? `this is ${version}, the terminal follows 2.43` : 'there is none on this computer'}`); return; }
  const { real, differences, tell } = await import('../tests/git/compare.mjs'), at = path.join(root, 'node_modules/.cache/git.json'), helper = sha(fs.readFileSync(path.join(root, 'tests/git/real.py'), 'utf8')); let memo = {}; try { if (!fresh) memo = JSON.parse(fs.readFileSync(at)); } catch { /* first run */ }
  for (const s of scripts) s.key = sha(JSON.stringify(s.steps) + helper); const open = scripts.filter((s) => !memo[s.key]); if (open.length) (await real(open, Math.min(4, os.availableParallelism()))).forEach((seen, i) => { memo[open[i].key] = seen; });
  let same = 0; for (const s of scripts) { const d = await differences(s, memo[s.key]); same += d.same; if (d.bad.length) { fail(`${s.name}, compared with the real git`, tell('', d.bad[0])); delete memo[s.key]; } } fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, JSON.stringify(memo)); console.log(`${scripts.length} terminal sessions compared with ${version}: ${same} commands the same`);
}
/* Leaves out one command of an answer at a time. When everything still passes, either the command only looks, or a check is missing. */
async function weak(answers) {
  const looks = /^(git (status|log|diff|show|blame|branch( -[av]+)?$|reflog|grep|tag$|remote -v|stash list|ls-|cat-file|rev-parse|describe|fsck|worktree list|check-ignore)|ls|cat|cd|echo|python)/; for (const q of answers) { const list = git.steps(q.code.git); for (const [i, x] of list.entries()) { if (looks.test(x.cmd)) continue; const c = await git.check(list.filter((_, k) => k !== i).map(git.written).join('\n'), q); if (c.checks.every((y) => y.ok)) console.log(`weak: ${q.id} does not notice when this is missing: ${x.cmd}`); } }
}
async function runAll(tasks, fresh, verbose) {
  const hash = sha, stamp = {}; const src = (...n) => hash(n.map((x) => fs.readFileSync(path.join(root, x))).join('\n'));
  stamp.py = src('js/run/python.js', 'js/run/web.js', 'js/run/compare.js', 'js/run/text.js', ...fs.readdirSync(path.join(root, 'vendor/py')).map((x) => `vendor/py/${x}`)) + pyodideDir(); stamp.sql = src('js/run/sql.js', 'js/market.js', 'js/run/compare.js', 'js/run/text.js'); stamp.tsql = src('js/run/sql.js', 'js/market.js', 'js/run/compare.js', 'js/run/text.js', ...['lexer', 'parser', 'bind', 'helpers', 'gen', 'engine'].map((x) => `js/tsql/${x}.js`)); stamp.cpp = src('js/run/cpp.js', 'js/run/check.hpp.js', 'js/run/wasi.js', 'vendor/cpp/rt.o.gz', 'js/run/compare.js', 'js/run/text.js'); stamp.cs = src('js/run/cs.js', 'js/run/check.hpp.js', 'js/run/compare.js', 'js/run/text.js', 'vendor/cs/net.gz', 'vendor/cs/desk.gz');
  const file = path.join(root, 'node_modules/.cache/check.json'); let memo = {}; try { if (!fresh) memo = JSON.parse(fs.readFileSync(file)); } catch { /* first run */ } const next = { ...memo };
  const todo = { py: [], sql: [], cpp: [], cs: [] };
  for (const t of tasks.filter((x) => x.lang === 'git' || x.lang === 'ci')) { const since = Date.now(); let r; try { r = await (t.lang === 'ci' ? flow : shell)(t); } catch (e) { r = { fail: String(e.stack || e).slice(0, 900) }; } r.ms = Date.now() - since; t.then(r); }
  for (const t of tasks.filter((x) => x.lang !== 'git' && x.lang !== 'ci')) { const { id, then, answered, from, ...rest } = t; t.key = hash(JSON.stringify(rest) + stamp[t.lang]); if (memo[t.key]) then(memo[t.key]); else todo[t.do === 'native' ? 'cpp' : t.lang === 'tsql' ? 'sql' : t.lang].push(t); }
  const cost = { py: 0.4, sql: 0.3, cpp: 3, cs: 0.2 }, active = { py: 0, sql: 0, cpp: 0, cs: 0 }, load = (k) => (todo[k].length * cost[k]) / (active[k] + 1);
  /* One lane works through the list with one process. If that hangs or dies, the task fails and a new process takes the rest. */
  const lane = (list) => new Promise((done) => {
    const w = fork(me, [], { silent: true }); let now = null, timer, noise = '', over = false;
    const end = (why) => { if (over) return; over = true; clearTimeout(timer); if (why) (now || list.shift())?.then({ fail: why }); w.kill('SIGKILL'); done(); };
    const give = () => { now = list.shift(); if (!now) return end(); clearTimeout(timer); timer = setTimeout(() => end(`took longer than ${LIMIT} seconds`), LIMIT * 1000); const { then, from, ...t } = now; w.send(t); };
    w.stderr.on('data', (d) => { noise = (noise + d).slice(-1500); }); w.on('exit', () => end(`the engine process ended: ${noise}`));
    w.on('message', (m) => { if (m.ready) return give(); if (verbose) console.log(now.lang, now.do, JSON.stringify(m.r).slice(0, 200)); if (!m.r.fail) next[now.key] = m.r; now.then(m.r); give(); });
  });
  // One process per core. Whoever is free takes the language with the most work left per process.
  const helper = async () => { for (;;) { const k = Object.keys(todo).sort((a, b) => load(b) - load(a))[0]; if (!todo[k].length) return; active[k]++; await lane(todo[k]); active[k]--; } };
  await Promise.all(Array.from({ length: Math.max(3, Math.min(6, os.availableParallelism())) }, helper));
  let since = {}; try { since = JSON.parse(fs.readFileSync(file)); } catch { /* nobody else was here */ } // another checker may have finished in the meantime
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(`${file}.${process.pid}`, JSON.stringify({ ...since, ...next })); fs.renameSync(`${file}.${process.pid}`, file);
}
