/* CI/CD in the page: reads a workflow, plays it for a few events, and judges what came out.
   An event is written as in "push to main, pytest fails", and a check as in "push to main: deploy == skipped". */
import { HASHED } from '../ci/machine.js';
import { play, read } from '../ci/play.js';

export const time = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
const list = (l) => [...new Set(l)].join(', ') || 'nothing';
/* A version somebody can read: the commit of this run instead of 40 digits. */
const nice = (r, t) => { let s = String(t); for (const [i, x] of r.runs.entries()) { const n = r.runs.length > 1 ? `the ${['first', 'second'][i]} commit` : 'this commit'; s = s.split(x.sha).join(n).split(x.sha.slice(0, 7)).join(n); } return s; };
const started = (run) => run.jobs.filter((j) => !['skipped', 'waiting'].includes(j.status)).sort((a, b) => a.from - b.from);
const order = (run) => { const by = new Map(); for (const j of started(run)) by.set(j.from, [...(by.get(j.from) || []), j.name]); return [...by].sort((a, b) => a[0] - b[0]).map(([, n]) => n.sort().join(' + ')).join(' > ') || 'nothing'; };
const jobOf = (run, n) => { const l = run.jobs.filter((j) => j.name === n || j.id === n); if (!l.length) throw new Error(`there is no job called ${n}`); return l; };
const status = (l) => ['failure', 'cancelled', 'waiting', 'skipped'].find((s) => l.some((j) => j.status === s)) || 'success';
/* What a check asks for, as text. */
export function answer(r, what) {
  let m; if (what === 'runs') return r.why ? 'no' : 'yes'; const run = r.runs.at(-1); if (what === 'jobs') return run ? list(started(run).map((j) => j.name)) : 'nothing'; if (what === 'result') return run ? run.result : 'no run'; if (what === 'leaked') return run ? list(r.world.leaks) : 'nothing'; if (what === 'did') return run ? nice(r, list(r.world.did.map((d) => d.line))) : 'nothing'; if (what === 'unpinned') return list([...r.used].filter((u) => !u.startsWith('./') && !/@[0-9a-f]{40}$/.test(u)));
  if (!run) return 'no run'; if (what === 'first result') return r.runs[0].result; if (what === 'order') return order(run); if (what === 'time') return time(run.to - run.from); if ((m = /^under (\d+):(\d\d)$/.exec(what))) return run.to - run.from < m[1] * 60 + Number(m[2]) ? 'yes' : 'no'; if ((m = /^version on (\w+)$/.exec(what))) return nice(r, r.world.events.filter((e) => e.place === m[1]).at(-1)?.version || 'nothing');
  if (what === 'pushed') return nice(r, list(r.world.pushed)); if (what === 'cache keys') return list(r.world.caches.map((c) => c.key.replace(/[0-9a-f]{64}/g, (h) => `<hash of ${HASHED.get(h)}>`))); if (what === 'artifacts') return list(Object.keys(run.artifacts)); if ((m = /^files in (\S+)$/.exec(what))) return list(Object.keys(run.artifacts[m[1]] || {})); if (what === 'messages') return nice(r, list(r.world.messages)); if (what === 'releases') return list(r.world.releases); if (what === 'summary') return nice(r, run.summary.trim()) || 'nothing'; if (what === 'asked') return list(r.world.sent);
  if ((m = /^token of (.+)$/.exec(what))) return Object.entries(jobOf(run, m[1])[0].perms || {}).filter(([, v]) => v !== 'none').map(([k, v]) => `${k}: ${v}`).sort().join(', ') || 'nothing'; if ((m = /^time of (.+)$/.exec(what))) { const l = jobOf(run, m[1]); return time(Math.max(...l.map((j) => j.to)) - Math.min(...l.map((j) => j.from))); } if ((m = /^group of (.+)$/.exec(what))) return list(jobOf(run, m[1]).filter((j) => j.status !== 'skipped').map((j) => /\(([^()]*)\)$/.exec(j.name)?.[1] || Object.values(j.matrix || {}).join(', ') || j.name)); if ((m = /^why of (.+)$/.exec(what))) return jobOf(run, m[1])[0].why || 'nothing';
  if ((m = /^(.+) ran "(.*)"$/.exec(what))) return jobOf(run, m[1]).some((j) => j.ran?.some((l) => l === m[2] || l.startsWith(`${m[2]} `))) ? 'yes' : 'no'; if ((m = /^log of (.+) has "(.*)"$/.exec(what))) return jobOf(run, m[1]).some((j) => j.steps.some((s) => nice(r, s.log).includes(m[2]))) ? 'yes' : 'no'; if ((m = /^step "(.*)" of (.+)$/.exec(what))) { const s = jobOf(run, m[2])[0].steps.find((x) => x.name === m[1]); if (!s) throw new Error(`${m[2]} has no step called ${m[1]}`); return s.status; } return status(jobOf(run, what));
}
/* "event: what == value" */
export const tests = (text) => (text || '').split('\n').filter((l) => l.trim()).map((l) => { const m = /^((?:`[^`]*`|"[^"]*"|[^:"`]|:(?=\S))+): (.+?) == (.*)$/.exec(l); if (!m) throw new Error(`A check is "event: what == value", not "${l}"`); return { label: l, when: m[1], what: m[2], want: m[3] }; });

const wrong = (e) => ({ type: 'error', line: e.line, text: `${e.line ? `Line ${e.line}: ` : ''}${e.text}`, message: e.text });
/* What happened, as text. log: also what successful steps printed. */
export function told(r, brief) {
  if (r.why) return `${r.when}: no run, ${r.why}`; if (brief) return [r.when, ...r.runs.flatMap((run) => run.jobs.map((j) => `${j.name}: ${j.status}`))].join('\n');
  return r.runs.map((run, i) => [`${r.when}${r.runs.length > 1 ? `, run ${i + 1}` : ''}: ${run.result} in ${time(run.to - run.from)}`, ...run.jobs.flatMap((j) => [`  ${j.name}: ${j.status}${j.status === 'skipped' || j.status === 'waiting' ? '' : `, ${time(j.from - run.from)} to ${time(j.to - run.from)}`}${j.why ? `, ${j.why}` : ''}`, ...j.steps.flatMap((s) => [`    ${{ success: 'ok     ', failure: 'failed ', skipped: 'skipped', cancelled: 'stopped' }[s.status]} ${nice(r, s.name)}`, ...(s.log && (s.status !== 'success' || !s.uses) ? nice(r, s.log).trimEnd().split('\n').map((l) => `            ${l}`) : [])])])].join('\n')).concat(live(r) ? `  live now: ${live(r)}` : [], lost(r) ? `  GOT OUT: ${lost(r)}` : []).join('\n');
}
/* What the picture has to say besides the jobs: what is live now, and what a stranger could get hold of. */
const live = (r) => (r.world?.events.some((e) => e.t >= 0) ? [...new Set(r.world.events.map((e) => e.place))].map((p) => `${p} ${nice(r, r.world.events.filter((e) => e.place === p).at(-1).version)}`).join(', ') : ''), lost = (r) => (r.world ? [...r.world.leaks].join(', ') : '');
const plays = (q) => [...new Set(q?.setup ? q.setup.split('\n').filter((l) => l.trim()) : tests(q?.tests?.ci).map((t) => t.when))];
const usual = (wf) => { const on = JSON.stringify(wf.on || ''); return ['push to main', ...(/pull_request/.test(on) ? ['pull request'] : []), ...(/tags/.test(on) ? ['tag v1.2.0'] : []), ...(/workflow_dispatch/.test(on) ? ['by hand'] : [])]; };
/* Finds names for the runs that a picture needs, so nothing has to be computed twice. */
const drawn = (r) => ({ when: r.when, why: r.why, live: live(r), lost: lost(r), runs: r.runs.map((run) => ({ result: run.result, seconds: run.to - run.from, summary: nice(r, run.summary.trim()), jobs: run.jobs.map((j) => ({ name: j.name, status: j.status, from: j.from - run.from, to: j.to - run.from, why: j.why, needs: j.needs || [], steps: j.steps.map((s) => ({ name: nice(r, s.name), status: s.status, calm: s.calm, secs: s.secs, log: nice(r, s.log).trimEnd() })) })) })) });
export async function run(code, q) {
  const doc = await read(code); if (doc.errors.length) return { out: doc.errors.map(wrong), checks: [], error: null }; const out = []; for (const w of plays(q).length ? plays(q) : usual(doc.wf)) { const r = await play(doc, w, q?.given?.ci); out.push({ type: 'ci', text: told(r), ...drawn(r) }); } return { out, checks: [], error: null };
}
export async function check(code, q) {
  const doc = await read(code); if (doc.errors.length) return { out: [], checks: [], error: wrong(doc.errors[0]) }; const seen = new Map(), checks = [];
  for (const t of tests(q.tests?.ci)) { if (!seen.has(t.when)) seen.set(t.when, await play(doc, t.when, q.given?.ci)); let got; try { got = answer(seen.get(t.when), t.what); } catch (e) { got = e.message; } checks.push({ ok: got === t.want, label: t.label, want: t.want, got }); } return { out: [], checks, error: null };
}
/* The short form a reader types: the jobs and how each one ended. */
export async function last(code, q) { const doc = await read(code); if (doc.errors.length) return doc.errors.map((e) => wrong(e).text).join('\n'); const out = []; for (const w of plays(q)) { const r = await play(doc, w, q?.given?.ci); out.push(r.why ? 'no run' : r.runs.flatMap((x) => x.jobs.map((j) => `${j.name}: ${j.status}`)).join('\n')); } return out.join('\n'); }
