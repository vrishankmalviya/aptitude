/* Progress on this device. What is kept, and how several devices are put together, is in merge.js. */
import { VERSION, counter, empty, fromFile, latest, merge, normal, restamped, text, toFile } from './merge.js';

const pad = (n) => String(n).padStart(2, '0'), GAPS = [2, 5, 12], QUERIES = ['sql', 'tsql'], RESULT = ['solved', 'helped', 'code'];
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); };

/* load and keep read and write the text on this device. device is its name in the counts. aside gets a text that cannot be read, before it is replaced.
   Another tab, or an older page that the Back button brought back, may have written since this one looked. So nothing is ever replaced: what is stored is merged first. */
export function createStore({ load, keep, device, aside = () => {}, now = Date.now }) {
  let data = empty(), clock = 0, blocked = false, newer = false, late = 0, last = null; const typed = {}, listeners = new Set(); // typed: SQL and T-SQL queries last as long as the page is open
  const stored = () => { const t = load(); if (!t || t === last) return null; let raw; try { raw = JSON.parse(t); if (!raw || typeof raw !== 'object') throw new Error('no progress'); raw = [normal(raw), raw.v]; } catch { aside(t); return null; } last = t; newer = raw[1] > VERSION; return raw[0]; }; // what is there and was not written or read here
  try { data = stored() || data; } catch { blocked = true; } clock = latest(data);
  const stamp = () => (clock = Math.max(now(), clock + 1)), today = () => dayKey(new Date(now()));
  const write = () => { clearTimeout(late); late = 0; try { const there = stored(); if (there) { data = merge(data, there); clock = Math.max(clock, latest(data)); } if (newer) return; const t = JSON.stringify(data); keep(t); last = t; blocked = false; } catch { blocked = true; } }; // a newer app knows more than this page: its data stays as it is
  const tell = (what) => listeners.forEach((f) => f(what));
  /* Typing is written down a moment later, everything else at once. */
  const save = (typing = false) => { if (!typing) write(); else late ||= setTimeout(write, 300); tell({ typing, away: false }); };
  const set = (id, p) => { data.q[id] = { ...data.q[id], ...p }; };
  /* A new state of a question. It takes the day it comes back with it. */
  const mark = (id, { s, step, due, sAt = stamp(), ...more }) => { const { step: _, due: __, ...q } = data.q[id] || {}; data.q[id] = { ...q, ...more, s, sAt, ...(due ? { step, due } : {}) }; };
  const statusOf = (id) => { const q = data.q[id]; return !q ? '' : q.s === 'missed' ? 'tried' : q.s || (q.tryAt ? 'tried' : ''); }; // '' not started, tried, code (saw the answer), helped (needed the logic), solved (alone)
  const get = (id) => ({ ...data.q[id], s: statusOf(id), ...(typed[id] ? { code: { ...data.q[id]?.code, ...typed[id] } } : {}) });
  const put = (id, lang, code, at = 0) => { if (QUERIES.includes(lang)) { if (typed[id]?.[lang] === code) return false; (typed[id] ||= {})[lang] = code; return false; } const q = data.q[id] || {}; if (q.code?.[lang] === code || (at && q.codeAt?.[lang] >= at)) return false; set(id, { code: { ...q.code, [lang]: code }, codeAt: { ...q.codeAt, [lang]: at || stamp() } }); return true; };
  const pick = (id, lang) => { if (!lang || data.q[id]?.lang === lang) return false; set(id, { lang, langAt: stamp() }); return true; };
  const change = (next) => { if (text(next) === text(data)) return false; data = next; clock = Math.max(clock, latest(data)); write(); return true; };
  const api = {
    get, statusOf,
    all: () => data.q, state: () => data, storageBlocked: () => blocked, outdated: () => newer, refresh() { try { const there = stored(); if (there) api.take(there); } catch { blocked = true; } }, flush: () => { if (late) write(); }, onChange: (f) => { listeners.add(f); return () => listeners.delete(f); },
    setCode(id, lang, code) { const a = put(id, lang, code), b = pick(id, lang); if (a || b) save(true); },
    setLang(id, lang) { if (pick(id, lang)) save(); },
    setPlan(id, plan) { if ((data.q[id]?.plan || '') === plan) return; set(id, { plan, planAt: stamp() }); save(true); },
    tried(id, code, lang) { if (code !== undefined) put(id, lang, code); pick(id, lang); if (!statusOf(id)) set(id, { tryAt: stamp() }); save(); },
    /* help: 0 none, 1 read what the question means, 2 opened the logic, 3 saw the code */
    solved(id, help) {
      const q = data.q[id] || {}, day = today(), back = !!q.due && q.due <= day, step = (q.step || 1) + 1, done = q.done || now(), me = counter(device, data.from);
      if (help < 2) mark(id, { s: 'solved', done, ...(!back ? { step: q.step, due: q.due } : step <= GAPS.length ? { step, due: addDays(day, GAPS[step - 1]) } : {}) });
      else if (q.s !== 'solved' || back) mark(id, { s: help > 2 ? 'code' : 'helped', done, step: 1, due: addDays(day, GAPS[0]) }); // reading the help of something solved alone costs nothing
      data.days[day] = { ...data.days[day], [me]: (data.days[day]?.[me] || 0) + 1 }; save(); return get(id);
    },
    sawCode(id) { const { s, due } = data.q[id] || {}; if (s === 'solved' && !due) return; mark(id, { s: 'code', step: 1, due: addDays(today(), GAPS[0]) }); save(); },
    due: (day = today()) => Object.entries(data.q).filter(([, q]) => q.due && q.due <= day).sort((a, b) => a[1].due.localeCompare(b[1].due) || a[0].localeCompare(b[0])).map(([id]) => id),
    upcoming: (day = today()) => Object.entries(data.q).filter(([, q]) => q.due && q.due > day).map(([id, q]) => ({ id, due: q.due })).sort((a, b) => a.due.localeCompare(b.due)),
    /* Two devices can choose different questions for a day before they know of each other. The one that was worked on counts, then the earlier one. */
    daily(day) { const worked = (id) => { const s = statusOf(id); return RESULT.includes(s) ? 0 : s ? 1 : 2; }; return data.daily[day] && Object.fromEntries(Object.entries(data.daily[day]).map(([l, ids]) => [l, Object.entries(ids).sort((a, b) => worked(a[0]) - worked(b[0]) || a[1] - b[1] || a[0].localeCompare(b[0]))[0][0]])); },
    setDaily(day, picks) { const had = data.daily[day] || {}; data.daily[day] = { ...had, ...Object.fromEntries(Object.entries(picks).filter(([l, id]) => !had[l]?.[id]).map(([l, id]) => [l, { ...had[l], [id]: stamp() }])) }; data = merge(data, empty()); save(); },
    allDaily: () => Object.fromEntries(Object.keys(data.daily).map((day) => [day, api.daily(day)])),
    lessonRead: (id) => data.lessons[id] > 0, readLesson(id, on = true) { data.lessons[id] = on ? stamp() : -stamp(); save(); },
    days: () => Object.fromEntries(Object.entries(data.days).map(([d, by]) => [d, Object.values(by).reduce((a, b) => a + b, 0)])),
    mocks: () => data.mocks,
    /* The mock round that is running, if there is one. */
    round: () => data.round,
    keepRound(m, typing = false) { data.round = m && normal({ round: { ...m, born: data.round?.id === m.id ? data.round.born : stamp(), up: stamp() } }).round; save(typing); },
    answer(id, a, typing = false) { const m = data.round, had = m?.a[id] || {}; if (m) api.keepRound({ ...m, a: { ...m.a, [id]: { ...had, ...a, ...(had.ok ? { ok: true, passed: had.passed, total: had.total } : {}), up: stamp() } } }, typing); }, // solved once in a round is solved
    spent(id, ms) { const m = data.round; if (m) { data.round = { ...m, a: { ...m.a, [id]: { ...m.a[id], ms: (m.a[id]?.ms || 0) + ms } } }; save(true); } }, // states share their parts, so nothing is changed in place
    /* The round is over. What was missed comes back like a question that needed help. It counts from the start of the round, so a device that slept through the end does not replace what another one solved in it. */
    endRound(answers = {}) {
      const m = data.round; if (!m) return; data = merge({ ...data, round: null }, normal({ from: data.from, mocks: [{ ...m, up: stamp(), end: Math.min(now(), m.start + m.minutes * 60000) }] }));
      for (const id of m.qs) { const a = { ...m.a[id], ...answers[id] }, q = data.q[id] || {}; if (a.ok) api.solved(id, 0); else { if (a.code !== undefined && a.lang) put(id, a.lang, a.code, a.up); mark(id, { s: q.s || 'missed', step: 1, due: addDays(today(), GAPS[0]), sAt: Math.max(m.born, (q.sAt || 0) + 1) }); } } save();
    },
    /* Together with other devices */
    take(other) { const ok = change(merge(data, other)); if (ok) tell({ typing: false, away: true }); return ok; },
    add(other) { const from = Math.max(data.from, other.from), lift = (x) => (x.from === from ? x : restamped(x, from, (t) => Math.max(t, from + 1))); const ok = change(merge(lift(data), { ...lift(other), round: null })); if (ok) tell({ typing: false, away: true, mine: true }); return ok; }, // nothing from either side is lost
    goBack(old) { const from = stamp(); data = { ...restamped(old, from), devices: data.devices, backup: data.backup }; clock = latest(data); write(); tell({ typing: false, away: true, mine: true }); },
    clear() { data = { ...empty(), from: stamp(), devices: data.devices, backup: data.backup }; for (const k of Object.keys(typed)) delete typed[k]; write(); tell({ typing: false, away: true, mine: true }); },
    seen(id, name, gone = false) { data.devices[id] = { name, seen: now(), ...(gone ? { gone } : {}) }; write(); }, backedUp(id) { data.backup = { id, at: now() }; write(); },
    exportText: () => toFile(data), importText(t) { api.add(fromFile(t)); },
  };
  return api;
}

const KEY = 'quantdesk.v1', NAME = 'quantdesk.device', fresh = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => (b % 36).toString(36)).join('');
export const device = (() => { try { const id = localStorage.getItem(NAME); if (/^[a-z0-9]{8}$/.test(id)) return id; const n = fresh(); localStorage.setItem(NAME, n); return n; } catch { return fresh(); } })();
const here = createStore({ load: () => localStorage.getItem(KEY), keep: (t) => localStorage.setItem(KEY, t), aside: (t) => localStorage.setItem(`${KEY}.unreadable`, t), device });
export const { get, statusOf, all, state, storageBlocked, outdated, refresh, flush, onChange, setCode, setLang, setPlan, tried, solved, sawCode, due, upcoming, daily, setDaily, allDaily, lessonRead, readLesson, days, mocks, round, keepRound, answer, spent, endRound, take, add, goBack, clear, seen, backedUp, exportText, importText } = here;
globalThis.addEventListener?.('storage', (e) => { if (e.key === KEY && e.newValue) refresh(); });
globalThis.addEventListener?.('pagehide', flush); globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else refresh(); }); globalThis.addEventListener?.('pageshow', (e) => { if (e.persisted) refresh(); });
