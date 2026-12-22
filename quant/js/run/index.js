/* The page's side of the engines: start on first use, stop what runs too long, start again. */
const KIND = { py: 'py', sql: 'sql', tsql: 'sql', cpp: 'cpp' }, LIMIT = { py: 20000, sql: 20000, cpp: 40000 }, engines = {}, watchers = new Set(); let n = 0;
export const watch = (f) => { watchers.add(f); return () => watchers.delete(f); };
export const state = (lang) => engines[KIND[lang]]?.state || { name: 'off' };
const set = (e, s) => { e.state = s; watchers.forEach((f) => f(e.kind, s)); };
function start(kind) {
  const e = { kind, jobs: new Map(), worker: new Worker(new URL(`./worker.js?kind=${kind}`, import.meta.url), { type: 'module' }) }; engines[kind] = e; set(e, { name: 'loading', text: 'Starting' });
  e.worker.onmessage = ({ data }) => {
    const j = e.jobs.get(data.id);
    if (data.type === 'loading') set(e, { name: 'loading', text: data.text, part: data.part }); else if (data.type === 'ready') set(e, { name: 'ready' }); else if (data.type === 'failed') drop(e, `It could not start. ${/fetch|import|network|load/i.test(data.text) ? 'The first run needs an internet connection.' : data.text}`);
    else if (data.type === 'begin' && j) { set(e, { name: 'busy' }); j.timer = setTimeout(() => drop(e, `Stopped after ${LIMIT[kind] / 1000} seconds. Look for a loop that never ends.`, true), LIMIT[kind]); }
    else if (data.type === 'emit') j?.emit(data.item); else if (data.type === 'done' && j) { clearTimeout(j.timer); e.jobs.delete(data.id); set(e, { name: 'ready' }); j.done(data.result); if (data.broken) { e.worker.terminate(); delete engines[kind]; set(e, { name: 'off' }); } }
  };
  e.worker.onerror = (x) => drop(e, `It could not start. ${x.message || ''}`); return e;
}
function drop(e, text, slow) { e.worker.terminate(); if (engines[e.kind] === e) delete engines[e.kind]; set(e, { name: slow ? 'off' : 'failed', text }); for (const j of e.jobs.values()) { clearTimeout(j.timer); const error = { type: 'error', text, message: text }; j.done({ out: [...j.seen, error], checks: [], error, stopped: true }); } e.jobs.clear(); }
export const warm = (lang) => { const k = KIND[lang]; if (!engines[k]) start(k); };
export function call(lang, method, args, emit = () => {}) {
  const k = KIND[lang], e = engines[k] || start(k), id = ++n; return new Promise((done) => { const job = { done, seen: [], emit: (x) => { job.seen.push(x); emit(x); } }; e.jobs.set(id, job); e.worker.postMessage({ id, method, args: { lang, ...args } }); });
}
export const stop = (lang) => { const e = engines[KIND[lang]]; if (e) drop(e, 'Stopped.', true); };
/* Only what the engine needs, so nothing odd is sent to the worker. */
const slim = (q) => (q ? { tables: q.tables, given: q.given, setup: q.setup, verify: q.verify, tests: q.tests, code: q.code, uses: q.uses, avoid: q.avoid, order: q.order, output: q.output, stops: q.stops } : {});
export const run = (lang, code, q, emit) => call(lang, 'run', { code, q: slim(q) }, emit);
export const check = (lang, code, q, emit) => call(lang, 'check', { code, q: slim(q) }, emit);
