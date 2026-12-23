/* The list of modules and questions, and the lesson files behind them. */
import { TRACKS, parseModule } from './parse.js';
import * as store from './store.js';

export let modules = []; const byId = new Map(), qById = new Map(), files = new Map();
export async function loadIndex() {
  const r = await fetch('content/index.json'); if (!r.ok) throw new Error('The list of lessons did not load.'); modules = (await r.json()).modules;
  for (const m of modules) { m.track = m.id.split('/')[0]; byId.set(m.id, m); m.questions.forEach((q) => { q.short = q.id; q.id = `${m.id}/${q.id}`; q.module = m; q.kind ||= 'code'; qById.set(q.id, q); }); }
}
export const module = (id) => byId.get(id);
export const question = (id) => qById.get(id);
export const questions = () => [...qById.values()];
export const track = (id) => TRACKS.find((t) => t.id === id);
export const inTrack = (id) => modules.filter((m) => m.track === id);
export async function full(id) { // the whole lesson, parsed
  const m = byId.get(id); if (!m) return null; if (!files.has(id)) files.set(id, fetch(`content/${m.file}`).catch(() => { throw new Error('This lesson is not on your device yet. Connect to the internet and try again.'); }).then((r) => { if (!r.ok) throw new Error('This lesson did not load. Check your connection and try again.'); return r.text(); }).then((t) => parseModule(t, m.track, m.file.split('/')[1])).catch((e) => { files.delete(id); throw e; }));
  return files.get(id);
}
export async function fullQuestion(id) { const q = qById.get(id); if (!q) return null; return (await full(q.module.id)).questions.find((x) => x.id === id); }

const mulberry = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (s) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x | 0; };
export const shuffled = (list, seed = Math.random() * 2 ** 31) => { const r = mulberry(seed | 0), a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* One question per language per day. It stays the same all day, prefers what is not solved yet, stays near the part of the course reached, and gets harder as more is solved alone. */
export const DAILY = ['py', 'sql', 'tsql', 'cpp'];
export function dailyPicks(key = store.dayKey()) {
  const known = Object.entries(store.daily(key) || {}).filter(([, id]) => qById.has(id)), picks = Object.fromEntries(known); if (DAILY.every((l) => picks[l])) return Object.fromEntries(DAILY.map((l) => [l, picks[l]])); const recent = new Set(Object.entries(store.allDaily()).filter(([k]) => k >= store.addDays(key, -14) && k !== key).flatMap(([, p]) => Object.values(p)));
  for (const lang of DAILY.filter((l) => !picks[l])) {
    const own = questions().filter((q) => q.langs.includes(lang)), alone = own.filter((q) => store.statusOf(q.id) === 'solved').length, home = { py: 'python', sql: 'sql', tsql: 'tsql', cpp: 'cpp' }[lang], course = inTrack(home);
    const reach = Math.max(1, ...course.map((m, i) => (store.lessonRead(m.id) || m.questions.some((q) => store.statusOf(q.id)) ? i + 1 : 0))) + 1, near = (q) => q.module.track !== home || course.indexOf(q.module) <= reach;
    const want = alone < 6 ? ['easy', 'medium'] : alone < 20 ? ['medium', 'easy'] : alone < 45 ? ['medium', 'hard'] : ['hard', 'medium'], turn = Math.abs(hash(`${key}${lang}lvl`)) % 3 === 0 ? 1 : 0, rnd = mulberry(hash(key + lang));
    const score = (q) => (store.statusOf(q.id) === 'solved' ? 100 : 0) + (recent.has(q.id) ? 60 : 0) + (near(q) ? 0 : 30) + (q.module.track === home ? 0 : alone < 12 ? 20 : 2) + (q.level === want[turn] ? 0 : q.level === want[1 - turn] ? 6 : 14) + (q.kind === 'trace' ? 3 : 0) + rnd() * 5;
    if (own.length) picks[lang] = own.map((q) => [score(q), q.id]).sort((a, b) => a[0] - b[0])[0][1];
  }
  store.setDaily(key, picks); return Object.fromEntries(DAILY.filter((l) => picks[l]).map((l) => [l, picks[l]]));
}
