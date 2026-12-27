/* Progress as plain data: what is kept, and how the states of several devices become one.
   Every value carries the moment it was set (the names end in At) and merge() keeps the newer one of each. So it does not matter which
   device comes first, doing it twice changes nothing, and what was solved stays solved. A state may also hold only a part: merging parts gives the whole.
   VERSION goes up whenever a kept value is added or changes its meaning. A device that finds a higher number stops and asks for a reload. */
export const VERSION = 1, SAVED = ['py', 'cpp', 'cs', 'git', 'ci']; // SQL and T-SQL queries are checked, never kept
export const empty = () => ({ v: VERSION, from: 0, q: {}, lessons: {}, daily: {}, days: {}, mocks: [], round: null, devices: {}, backup: null });

const STATES = ['missed', 'code', 'helped', 'solved'], ID = /^[a-z]+\/[\w-]+\/[\w-]+$/, MODULE = /^[a-z]+\/[\w-]+$/, DAY = /^\d{4}-\d\d-\d\d$/, LANG = /^[a-z]+$/, KEEP_DAYS = 60, KEEP_ROUNDS = 60;
const num = (x) => typeof x === 'number' && Number.isFinite(x), str = (x) => typeof x === 'string', obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const map = (o, f) => Object.fromEntries(Object.entries(obj(o)).map(([k, v]) => [k, f(v, k)]).filter(([, v]) => v !== undefined)), some = (o) => (Object.keys(o).length ? o : undefined), is = (re, x) => str(x) && re.test(x);
/* Text with the keys in order, so that equal values are equal text. */
const sorted = (x) => (Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => [k, sorted(x[k])])) : x);
export const text = (x) => JSON.stringify(sorted(x));
/* The newer of two, or a fixed choice when they are equally old. */
const newer = (a, b, at) => (at(a) !== at(b) ? (at(a) > at(b) ? a : b) : text(a) >= text(b) ? a : b);

/* ---- reading: only what belongs here, in the types that belong here ---- */
function cleanQuestion(q) {
  const t = [q.at, q.done].find(num) || 1, out = {}, codeAt = obj(q.codeAt); // progress from before the times were kept has one time for all
  const s = q.s === 'tried' && q.due ? 'missed' : q.s; if (num(q.tryAt) || s === 'tried') out.tryAt = num(q.tryAt) ? q.tryAt : t;
  if (STATES.includes(s)) { out.s = s; out.sAt = num(q.sAt) ? q.sAt : t; if (is(DAY, q.due)) { out.due = q.due; out.step = num(q.step) ? q.step : 1; } if (num(q.done)) out.done = q.done; }
  const code = map(q.code, (v, l) => (SAVED.includes(l) && str(v) ? v : undefined)); if (some(code)) { out.code = code; out.codeAt = map(code, (_, l) => (num(codeAt[l]) ? codeAt[l] : t)); }
  if (str(q.plan)) { out.plan = q.plan; out.planAt = num(q.planAt) ? q.planAt : t; } if (is(LANG, q.lang)) { out.lang = q.lang; out.langAt = num(q.langAt) ? q.langAt : t; }
  return some(out);
}
function cleanRound(m, running) {
  if (!m || !str(m.id) || !/^m\d+$/.test(m.id) || !Array.isArray(m.qs) || !num(m.start)) return null;
  const out = { id: m.id, round: String(m.round), name: String(m.name), minutes: Number(m.minutes) || 0, start: m.start, qs: m.qs.filter((x) => ID.test(x)), l: map(m.l, (l) => (is(LANG, l) ? l : undefined)) }; for (const k of ['born', 'up', 'end', 'at']) if (num(m[k])) out[k] = m[k];
  out.a = map(m.a, (a, id) => { if (!ID.test(id)) return undefined; const x = {}; for (const k of ['passed', 'total', 'ms', 'up']) if (num(a[k])) x[k] = a[k]; if (typeof a.ok === 'boolean') x.ok = a.ok; if (is(LANG, a.lang)) x.lang = a.lang;
    if (running) { const codes = map(a.codes, (v, l) => (SAVED.includes(l) && str(v) ? v : undefined)); if (some(codes)) x.codes = codes; if (str(a.code) && SAVED.includes(a.lang)) x.code = a.code; } return some(x); });
  return out;
}
/* daily: for every day and language the questions that were given out and when. There is more than one only when two devices chose before they knew of each other. */
export function normal(raw) {
  const r = obj(raw), out = empty(); if (num(r.from)) out.from = r.from;
  out.q = map(r.q, (q, id) => (ID.test(id) ? cleanQuestion(obj(q)) : undefined)); out.lessons = map(r.lessons, (t, id) => (MODULE.test(id) && num(t) && t ? t : undefined));
  out.daily = map(r.daily, (d, day) => (DAY.test(day) ? some(map(d, (x, l) => (!LANG.test(l) ? undefined : str(x) ? (ID.test(x) ? { [x]: Date.parse(day) } : undefined) : some(map(x, (t, id) => (ID.test(id) && num(t) ? t : undefined)))))) : undefined));
  out.days = map(r.days, (d, day) => (DAY.test(day) ? some(num(d) ? { old: d } : map(d, (n) => (num(n) ? n : undefined))) : undefined));
  out.mocks = (Array.isArray(r.mocks) ? r.mocks : []).map((m) => cleanRound(m, false)).filter((m) => m && num(m.end)); out.round = cleanRound(r.round, true);
  out.devices = map(r.devices, (d, id) => (/^[a-z0-9]+$/.test(id) && num(d?.seen) ? { name: String(d.name || 'Browser').slice(0, 60), seen: d.seen, ...(d.gone ? { gone: true } : {}) } : undefined));
  if (/^[0-9a-f]{8,64}$/.test(r.backup?.id) && num(r.backup.at)) out.backup = { id: r.backup.id, at: r.backup.at }; return out;
}

/* ---- clearing: whatever was set up to the moment "from" is gone ---- */
export const counter = (device, from) => (from ? `${device}.${from.toString(36)}` : device);
function since(x, from) {
  if (!from) return x; const ok = (t) => num(t) && t > from, tail = counter('', from);
  return { ...x, from,
    q: map(x.q, (q) => { const out = {}; if (ok(q.sAt)) for (const k of ['s', 'sAt', 'step', 'due', 'done']) if (q[k] !== undefined) out[k] = q[k]; const code = map(q.code, (v, l) => (ok(q.codeAt?.[l]) ? v : undefined)); if (ok(q.tryAt)) out.tryAt = q.tryAt; if (some(code)) { out.code = code; out.codeAt = map(code, (_, l) => q.codeAt[l]); } for (const k of ['plan', 'lang']) if (ok(q[`${k}At`])) { out[k] = q[k]; out[`${k}At`] = q[`${k}At`]; } return some(out); }),
    lessons: map(x.lessons, (t) => (ok(Math.abs(t)) ? t : undefined)), daily: map(x.daily, (d) => some(map(d, (ids) => some(map(ids, (t) => (ok(t) ? t : undefined)))))), days: map(x.days, (d) => some(map(d, (n, k) => (k.endsWith(tail) ? n : undefined)))),
    mocks: x.mocks.filter((m) => ok(m.up || m.end)), round: x.round && ok(born(x.round)) ? x.round : null };
}

/* ---- two become one ---- */
const both = (a, b, f) => { const out = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = !(k in a) ? b[k] : !(k in b) ? a[k] : f(a[k], b[k]); return out; };
const most = (...l) => { const n = l.filter(num); return n.length ? Math.max(...n) : undefined; };
function question(a, b) {
  const part = (q) => ({ s: q.s, sAt: q.sAt, step: q.step, due: q.due, done: q.done }), out = { ...newer(part(a), part(b), (x) => x.sAt || 0), tryAt: most(a.tryAt, b.tryAt) };
  for (const k of ['plan', 'lang']) { const w = newer({ v: a[k], t: a[`${k}At`] }, { v: b[k], t: b[`${k}At`] }, (x) => x.t || 0); if (w.v !== undefined) { out[k] = w.v; out[`${k}At`] = w.t; } }
  const pairs = (q) => map(q.code, (v, l) => ({ v, t: q.codeAt[l] })), code = both(pairs(a), pairs(b), (x, y) => newer(x, y, (z) => z.t)); if (some(code)) { out.code = map(code, (x) => x.v); out.codeAt = map(code, (x) => x.t); }
  return map(out, (v) => v);
}
const answer = (x, y) => { const n = newer(x, y, (z) => z.up || 0), won = [x, y].find((z) => z.ok), ms = most(x.ms, y.ms); return map({ ...n, ...(won && !n.ok ? { ok: true, passed: won.passed, total: won.total } : {}), ms }, (v) => v); };
const born = (m) => m.born || m.start, round = (a, b) => ({ ...newer(a, b, (m) => m.up || 0), ...(num(a.end) || num(b.end) ? { end: Math.min(...[a.end, b.end].filter(num)) } : {}), a: both(a.a, b.a, answer) });
export function merge(a, b) {
  const from = Math.max(a.from, b.from), x = since(a, from), y = since(b, from), daily = both(x.daily, y.daily, (c, d) => both(c, d, (i, j) => both(i, j, Math.min)));
  const last = Object.keys(daily).sort().at(-1), old = last && new Date(Date.parse(last) - KEEP_DAYS * 864e5).toISOString().slice(0, 10), byId = (l) => Object.fromEntries(l.map((m) => [m.id, m]));
  const mocks = Object.values(both(byId(x.mocks), byId(y.mocks), round)).sort((m, n) => n.start - m.start || (m.id < n.id ? 1 : -1)).slice(0, KEEP_ROUNDS);
  const on = !x.round || !y.round ? x.round || y.round : x.round.id === y.round.id ? round(x.round, y.round) : (born(x.round) - born(y.round) || (x.round.id > y.round.id ? 1 : -1)) > 0 ? x.round : y.round; // a round that ended, or that another one replaced, is over everywhere
  return { v: VERSION, from, q: both(x.q, y.q, question), lessons: both(x.lessons, y.lessons, (s, t) => (Math.abs(s) !== Math.abs(t) ? (Math.abs(s) > Math.abs(t) ? s : t) : Math.max(s, t))), daily: map(daily, (d, k) => (k < old ? undefined : d)), days: both(x.days, y.days, (c, d) => both(c, d, Math.max)), mocks, round: on && !mocks.some((m) => born(m) >= born(on)) ? on : null,
    devices: both(a.devices, b.devices, (c, d) => newer(c, d, (z) => z.seen)), backup: !a.backup || !b.backup ? a.backup || b.backup : newer(a.backup, b.backup, (z) => z.at) };
}
/* What "all" has and "known" does not. merge(known, minus(all, known)) is all again. */
export function minus(all, known) {
  const less = (a, b) => map(a, (v, k) => (k in b && text(v) === text(b[k]) ? undefined : v)), k = since(known, all.from), had = new Map(k.mocks.map((m) => [m.id, text(m)])), differs = (key) => text(all[key]) !== text(k[key]);
  return { ...empty(), from: all.from, q: less(all.q, k.q), lessons: less(all.lessons, k.lessons), daily: less(all.daily, k.daily), days: less(all.days, k.days), mocks: all.mocks.filter((m) => had.get(m.id) !== text(m)), round: differs('round') ? all.round : null, devices: less(all.devices, k.devices), backup: differs('backup') ? all.backup : null };
}
export const nothing = (x) => !Object.keys(x.q).length && !Object.keys(x.lessons).length && !Object.keys(x.daily).length && !Object.keys(x.days).length && !x.mocks.length && !x.round && !Object.keys(x.devices).length && !x.backup;

/* The same progress with new times, so that it counts after the moment "from". stamp says what an old time becomes. */
export function restamped(x, from, stamp = () => from + 1) {
  const name = (k) => counter(k.split('.')[0], from);
  return { ...x, from, q: map(x.q, (q) => ({ ...q, ...(q.s ? { sAt: stamp(q.sAt) } : {}), ...(q.tryAt ? { tryAt: stamp(q.tryAt) } : {}), ...(q.code ? { codeAt: map(q.codeAt, stamp) } : {}), ...(q.plan === undefined ? {} : { planAt: stamp(q.planAt) }), ...(q.lang ? { langAt: stamp(q.langAt) } : {}) })), lessons: map(x.lessons, (t) => (t > 0 ? stamp(t) : undefined)),
    daily: map(x.daily, (d) => map(d, (ids) => map(ids, stamp))), days: map(x.days, (d) => { const out = {}; for (const [k, n] of Object.entries(d)) out[name(k)] = (out[name(k)] || 0) + n; return out; }), mocks: x.mocks.map((m) => ({ ...m, up: stamp(m.up || m.end) })), round: null };
}
/* The latest moment anything was set. A device whose clock is slow still writes later times than it has seen. */
export const latest = (x) => [...Object.values(x.q).flatMap((q) => [q.sAt, q.tryAt, q.planAt, q.langAt, ...Object.values(q.codeAt || {})]), ...Object.values(x.lessons).map(Math.abs), ...Object.values(x.daily).flatMap((d) => Object.values(d).flatMap(Object.values)), ...x.mocks.map((m) => m.up || m.end), x.round?.born, x.round?.up].filter(num).reduce((m, t) => Math.max(m, t), x.from);

/* The file: one line per question and day, so that a person can read it. */
export function toFile(x) {
  const lines = (o) => (Object.keys(o).length ? `{\n${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}` : '{}');
  return `{\n${Object.entries(sorted(x)).filter(([k, v]) => k === 'v' || k === 'q' || (v && (typeof v !== 'object' || Object.keys(v).length))).map(([k, v]) => `"${k}":${k === 'mocks' ? `[\n${v.map((m) => JSON.stringify(m)).join(',\n')}\n]` : ['q', 'lessons', 'daily', 'days', 'devices'].includes(k) ? lines(v) : JSON.stringify(v)}`).join(',\n')}\n}\n`;
}
export function fromFile(t) {
  let s; try { s = JSON.parse(t); } catch { throw new Error('This is not a Quant desk backup.'); }
  if (!s || !s.q || typeof s.q !== 'object' || !num(s.v)) throw new Error('This is not a Quant desk backup.'); if (s.v > VERSION) throw Object.assign(new Error('This progress comes from a newer version of the app. Reload the page to get it.'), { newer: true }); return normal(s);
}
