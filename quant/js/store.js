/* Progress. Everything stays in this browser. */
const KEY = 'quantdesk.v1', QUERIES = ['sql', 'tsql'], empty = () => ({ v: 1, q: {}, lessons: {}, daily: {}, days: {}, mocks: [] });
let data = empty(), blocked = false; const listeners = new Set();
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 1) data = { ...empty(), ...s }; } catch { blocked = true; }
/* What is written down. SQL and T-SQL queries are only checked, never saved: they last as long as the page is open. */
export const toText = (x) => JSON.stringify(x, function (key, v) {
  if (key === 'code' && typeof v === 'string' && QUERIES.includes(this.lang)) return undefined;
  return (key === 'code' || key === 'codes') && v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([lang]) => !QUERIES.includes(lang))) : v;
});
const save = () => { try { localStorage.setItem(KEY, toText(data)); blocked = false; } catch { blocked = true; } listeners.forEach((f) => f()); };
export const onChange = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const storageBlocked = () => blocked;

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); };

export const get = (id) => data.q[id] || {};
/* '' not started, tried, code (saw the answer), helped (needed the logic), solved (alone) */
export const statusOf = (id) => data.q[id]?.s || '';
export function patch(id, p) { data.q[id] = { ...data.q[id], ...p }; save(); }
export function tried(id, code, lang) { const q = get(id); data.q[id] = { ...q, s: q.s || 'tried', tries: (q.tries || 0) + 1, lang, code: { ...q.code, ...(code === undefined ? {} : { [lang]: code }) }, at: Date.now() }; save(); }
const GAPS = [2, 5, 12];
/* help: 0 none, 1 read what the question means, 2 opened the logic, 3 saw the code */
export function solved(id, help) {
  const q = get(id), today = dayKey(), alone = help < 2, back = !!q.due && q.due <= today; const next = { ...q, at: Date.now(), done: q.done || Date.now(), help };
  if (alone) { next.s = 'solved'; if (back) { const step = (q.step || 1) + 1; if (step > GAPS.length) { delete next.due; delete next.step; } else { next.step = step; next.due = addDays(today, GAPS[step - 1]); } } }
  else if (q.s !== 'solved' || back) { next.s = help > 2 ? 'code' : 'helped'; next.step = 1; next.due = addDays(today, GAPS[0]); } // reading the help of something solved alone costs nothing
  data.q[id] = next; data.days[today] = (data.days[today] || 0) + 1; save(); return next;
}
export function sawCode(id) { const q = get(id); if (q.s === 'solved' && !q.due) return; data.q[id] = { ...q, s: 'code', step: 1, due: addDays(dayKey(), GAPS[0]) }; save(); }
/* Missed in a mock round: it comes back like a question that needed help. */
export function missed(id, code, lang) { tried(id, code, lang); data.q[id] = { ...get(id), step: 1, due: addDays(dayKey(), GAPS[0]) }; save(); }
export const due = (today = dayKey()) => Object.entries(data.q).filter(([, q]) => q.due && q.due <= today).sort((a, b) => a[1].due.localeCompare(b[1].due)).map(([id]) => id);
export const upcoming = (today = dayKey()) => Object.entries(data.q).filter(([, q]) => q.due && q.due > today).map(([id, q]) => ({ id, due: q.due })).sort((a, b) => a.due.localeCompare(b.due));

export const daily = (key) => data.daily[key];
export function setDaily(key, picks) { data.daily[key] = picks; for (const k of Object.keys(data.daily)) if (k < addDays(key, -120)) delete data.daily[k]; save(); }
export const allDaily = () => data.daily;
export const lessonRead = (id) => !!data.lessons[id];
export function readLesson(id, on = true) { if (on) data.lessons[id] = Date.now(); else delete data.lessons[id]; save(); }
export const days = () => data.days;
export const mocks = () => data.mocks;
export function saveMock(m) { const i = data.mocks.findIndex((x) => x.id === m.id); if (i < 0) data.mocks.unshift(m); else data.mocks[i] = m; data.mocks.length = Math.min(data.mocks.length, 60); save(); }
export const all = () => data.q;
export const exportText = () => toText(data);
export function importText(t) { const s = JSON.parse(t); if (s?.v !== 1 || typeof s.q !== 'object') throw new Error('This file is not a Quant desk backup.'); data = { ...empty(), ...s }; save(); }
export function clear() { data = empty(); save(); }
addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { try { const before = data.q; data = { ...empty(), ...JSON.parse(e.newValue) }; for (const [id, q] of Object.entries(data.q)) for (const l of QUERIES) if (before[id]?.code?.[l] !== undefined) q.code = { ...q.code, [l]: before[id].code[l] }; listeners.forEach((f) => f()); } catch { /* other tab wrote something odd */ } } });
