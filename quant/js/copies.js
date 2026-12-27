/* A second copy of the progress, in the database of the browser. The page works with the text in localStorage (store.js). If that is
   ever gone, damaged or written over by an old page, the copy here puts it back by itself. It also keeps a copy for each day.
   The newest copy is merged and not replaced, so an older state can never push out a newer one. */
import { empty, merge, normal, VERSION } from './merge.js';
import * as store from './store.js';

const KEEP = 20, some = (x) => Object.keys(x.q).length + Object.keys(x.lessons).length > 0, pad = (n) => String(n).padStart(2, '0'); let box = null, late = 0, back = 0;
const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const open = () => (box ||= new Promise((ok, no) => { const r = indexedDB.open('quantdesk', 1); r.onupgradeneeded = () => r.result.createObjectStore('copies'); r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); box = null; }; ok(r.result); }; r.onerror = () => no(r.error); }));
const table = async (mode) => (await open()).transaction('copies', mode).objectStore('copies');
const key = (d = new Date()) => `${store.dayKey(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

async function keepNow() {
  clearTimeout(late); late = 0; const state = store.state(); if (!some(state) && !state.from) return; const t = await table('readwrite');
  await new Promise((ok, no) => { const r = t.get('now'); r.onerror = () => no(r.error); r.onsuccess = () => { const had = r.result?.state; if (had?.v > VERSION) { ok(); return; } const w = t.put({ at: Date.now(), state: had ? merge(normal(had), state) : state }, 'now'); w.onsuccess = () => ok(); w.onerror = () => no(w.error); }; });
}
/* One more copy to go back to. */
export async function keepCopy() {
  const state = store.state(); if (!some(state)) return; const t = await table('readwrite'); await ask(t.put({ at: Date.now(), state }, key())); const old = (await ask(t.getAllKeys())).filter((k) => k !== 'now').sort().slice(0, -KEEP); for (const k of old) t.delete(k);
}
export async function list() { const t = await table('readonly'), [keys, all] = await Promise.all([ask(t.getAllKeys()), ask(t.getAll())]); return keys.map((k, i) => ({ key: k, ...all[i] })).filter((x) => x.key !== 'now').sort((a, b) => b.at - a.at).map((x) => ({ key: x.key, at: x.at, solved: Object.values(x.state.q).filter((q) => q.s === 'solved').length, seen: Object.keys(x.state.q).length })); }
/* Adds what is in a copy to what is there. Nothing gets lost. */
export async function bring(k) { const c = await ask((await table('readonly')).get(k)); if (!c) throw new Error('This copy is gone.'); await keepCopy(); store.add(normal(c.state)); }
/* How many questions the copy has put back when the page opened. */
export const rescued = () => back;

export async function start() {
  try {
    const had = Object.keys(store.all()).length, t = await table('readonly'), [now, keys] = await Promise.all([ask(t.get('now')), ask(t.getAllKeys())]);
    if (now && !(now.state?.v > VERSION) && store.take(merge(empty(), normal(now.state)))) back = Object.keys(store.all()).length - had;
    if (!keys.some((k) => k.startsWith(store.dayKey()))) await keepCopy(); await keepNow();
  } catch { /* no database in this browser, for example in a private window: localStorage is still there */ }
  store.onChange(() => { late ||= setTimeout(() => keepNow().catch(() => {}), 1500); }); const flush = () => { if (late) keepNow().catch(() => {}); }; addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  /* Ask the browser not to clear this page when it runs out of space. Firefox would show a question, so it is left out. */
  if (some(store.state()) && !/Firefox/.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {});
}
