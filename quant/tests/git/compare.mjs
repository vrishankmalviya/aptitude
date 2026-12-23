/* Compares our git with the real one, command by command: what is printed, the exit code and what the editor shows.
     node tests/git/compare.mjs                          all recorded sessions, in the git of this computer
     node tests/git/compare.mjs file.txt                 one file with sessions
     node tests/git/compare.mjs --random branch 1 80     80 random scripts from seed 1 on (basic, branch, rewrite, plan, team)
     node tests/git/compare.mjs --record                 keeps the answers of the real git for the tests
   The messages follow git 2.43. Other versions say some things in other words. */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { Session, steps } from '../../js/git/world.js'; import { KINDS, random } from './random.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)); export const KEPT = path.join(here, 'git-2.43.json.gz');
/* The sessions of a file: "=== name" starts each one. */
export const sessions = (file) => fs.readFileSync(file, 'utf8').split(/^=== /m).slice(1).map((t) => ({ name: `${path.basename(file, '.txt')}: ${t.split('\n', 1)[0]}`, steps: steps(t.slice(t.indexOf('\n') + 1)) }));
export const allSessions = () => fs.readdirSync(path.join(here, 'sessions')).filter((f) => f.endsWith('.txt')).sort().flatMap((f) => sessions(path.join(here, 'sessions', f)));
/* Runs scripts in the real git, each one in a folder of its own. */
export const real = (runs, jobs = 4) => new Promise((yes, no) => {
  const p = spawn('python3', [path.join(here, 'real.py')], { env: { ...process.env, DESK_JOBS: String(jobs), DESK_LIMIT: '5' } }), out = []; let err = ''; p.stdout.on('data', (d) => out.push(d)); p.stderr.on('data', (d) => { err += d; });
  p.on('close', (c) => (c ? no(new Error(err)) : yes(JSON.parse(Buffer.concat(out).toString())))); p.stdin.end(JSON.stringify(runs.map((r) => ({ steps: r.steps }))));
});
/* The first steps of a run where our git does something else. */
export async function differences(run, seen, max = 1) {
  const s = new Session(), bad = []; let same = 0;
  for (const [k, step] of run.steps.entries()) {
    const w = seen[k]; if (!w) { bad.push({ k, step, want: null, got: null }); break; } let got; try { got = await s.run(step); } catch (e) { got = { out: e.stack, code: -99, opened: [] }; }
    if (got.out === w.out && got.code === w.code && JSON.stringify(got.opened) === JSON.stringify(w.opened)) { same++; continue; } bad.push({ k, step, want: w, got }); if (bad.length >= max) break;
  } return { same, bad };
}
/* Shows only the lines around the first difference. */
export function tell(name, { k, step, want, got }) {
  const l = [`${name}, step ${k}: ${step.cmd}`]; if (!want) return `${l[0]}\n  the real git gave no answer in time`;
  const pair = (a, b, mark) => { const A = a.split('\n'), B = b.split('\n'); let p = 0, q = 0; while (p < A.length && p < B.length && A[p] === B[p]) p++; while (q < A.length - p && q < B.length - p && A.at(-1 - q) === B.at(-1 - q)) q++; l.push(...A.slice(p, A.length - q).slice(0, 12).map((x) => `  ${mark}real  ${x}`), ...B.slice(p, B.length - q).slice(0, 12).map((x) => `  ${mark}ours  ${x}`)); };
  if (want.out !== got.out) pair(want.out, got.out, ''); if (want.code !== got.code) l.push(`  exit code: real ${want.code}, ours ${got.code}`); if (want.opened.length !== got.opened.length) l.push(`  editors opened: real ${want.opened.length}, ours ${got.opened.length}`); want.opened.forEach((t, i) => { if (got.opened[i] !== undefined && t !== got.opened[i]) pair(t, got.opened[i], 'editor '); }); return l.join('\n');
}
async function main([first, ...rest]) {
  const version = execFileSync('git', ['--version'], { encoding: 'utf8' }).trim(); let runs;
  if (first === '--record') { runs = allSessions(); for (const kind of KINDS) for (let i = 0; i < 20; i++) runs.push({ name: `random ${kind} ${i}`, steps: await random(kind, 100000 + i, 45) }); }
  else if (first === '--random') { const [kind, seed, count, len] = [rest[0], ...rest.slice(1).map(Number)]; runs = []; for (let i = 0; i < count; i++) runs.push({ name: `${kind} ${seed + i}`, steps: await random(kind, seed + i, len || 40) }); }
  else runs = first ? [first, ...rest].flatMap(sessions) : allSessions();
  const seen = await real(runs); let same = 0, off = 0; for (const [i, r] of runs.entries()) { const d = await differences(r, seen[i]); same += d.same; if (d.bad.length) { off++; if (off <= 12) console.log(tell(r.name, d.bad[0])); } }
  console.log(`${version}: ${runs.length} scripts, ${same} steps the same, ${off} scripts with a difference`); if (off) process.exitCode = 1;
  else if (first === '--record') { fs.writeFileSync(KEPT, zlib.gzipSync(JSON.stringify({ version, runs: runs.map((r, i) => ({ ...r, seen: seen[i] })) }), { level: 9 })); console.log(`kept in ${path.relative(process.cwd(), KEPT)}, ${fs.statSync(KEPT).size} bytes`); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
