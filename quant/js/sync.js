/* Keeps progress the same on every device, through one secret gist in the learner's own GitHub account.
   A device writes only its own two files: device-<id>.json with all it knew when that file was last written, and device-<id>-new.json with what
   came later. So two devices never overwrite each other. Reading means merging all files.
   A second gist gets one full copy a day. Its history is the list of backups. */
import { empty, fromFile, merge, minus, nothing, text, toFile } from './merge.js';
import * as here from './store.js';

const API = 'https://api.github.com', MAIN = 'quant-desk.json', COPY = 'quant-desk-backup.json', FILE = /^device-([a-z0-9]{8})(-new)?\.json$/, FULL = 24000; // the small file has to fit into what a closing page may still send
export const KEY_PAGE = 'https://github.com/settings/personal-access-tokens/new?name=Quant%20desk&description=Keeps%20the%20progress%20of%20Quant%20desk%20the%20same%20on%20my%20devices&expires_in=366&gists=write';

/* ---- the files ---- */
/* What the gist holds, seen from one device. files: name to state */
export function view(me, files) {
  let others = empty(), base = empty(), late = empty();
  for (const name of Object.keys(files).sort()) { const [, id, isNew] = FILE.exec(name); if (id !== me) others = merge(others, files[name]); else if (isNew) late = files[name]; else base = files[name]; }
  return { files, others, base, late, all: merge(others, merge(base, late)) };
}
/* The files this device has to write so that the gist knows all it knows, or null when there is nothing to add. */
export function toWrite(me, mine, gist) {
  if (nothing(minus(mine, gist.all)) && mine.from === gist.all.from) return null;
  const late = minus(mine, merge(gist.others, gist.base)); if (text(late) === text(gist.late)) return null;
  return toFile(late).length < FULL && gist.base.from === mine.from ? { [`device-${me}-new.json`]: late } : { [`device-${me}.json`]: minus(mine, gist.others), [`device-${me}-new.json`]: empty() };
}
const contents = (files) => Object.fromEntries(Object.entries(files).map(([n, s]) => [n, { content: toFile(s) }]));

/* A key, or a code from another device: the key and the address of the gist. */
export function parseCode(t) { const m = /(github_pat_\w{20,}|gh[a-z]_\w{20,})(?:\.([0-9a-f]{20,64})\b)?/.exec(t); return m && { token: m[1], gist: m[2] || '' }; }
const trouble = (state, why = '', more = {}) => Object.assign(new Error(why || state), { state, why, ...more });

/* box keeps the key on this device. shown says whether the page can be seen. */
export function createSync({ store, device, name, box, fetch, now = Date.now, shown = () => true, every = setInterval }) {
  let key = box.load(), gist = null, etag = '', updated = '', texts = new Map(), busy = null, dirty = true, pollAt = 0, wantAt = Infinity, waitUntil = 0, lastPush = -1e9, pushes = [], fails = 0, activeAt = now(), timer = 0, away = false, status = { state: key ? 'start' : 'off', at: 0, why: '' }; const watchers = new Set();
  const say = (s) => { status = { ...status, why: '', ...s }; watchers.forEach((f) => f(status)); };

  async function call(method, path, { body, tag, token = key?.token, quick = false } = {}) {
    const headers = { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}), ...(tag ? { 'if-none-match': tag } : {}) }; let r, data = null;
    try { r = await fetch(API + path, { method, headers, body: body && JSON.stringify(body), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: quick }); } catch { throw trouble('offline'); } if (r.status === 304) return { same: true };
    let t; try { t = await r.text(); } catch { throw trouble('offline'); } try { data = JSON.parse(t); } catch { /* not from the API */ }
    if (r.ok && data) return { data, etag: r.headers.get('etag') || '' }; const why = String(data?.message || ''), more = { status: r.status };
    if (r.status === 401) throw trouble('key', why, more); if (r.status === 404) throw trouble('gone', why, more);
    if (r.status === 429 || (r.status === 403 && (r.headers.get('retry-after') || r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(why)))) { const s = Number(r.headers.get('retry-after')), t = Number(r.headers.get('x-ratelimit-reset')) * 1000; throw trouble('wait', why, { ...more, until: s ? now() + s * 1000 : t > now() ? t : now() + 60000 }); }
    if (r.status === 403) throw trouble('rights', why, more); throw trouble(r.status === 409 ? 'again' : r.status >= 500 || r.ok ? 'server' : 'refused', why, more);
  }
  const whole = async (f) => { // GitHub cuts files over one megabyte and gives an address for the rest
    if (!f.truncated) return f.content; if (!/^https:\/\/gist\.githubusercontent\.com\//.test(f.raw_url)) throw trouble('broken'); try { const r = await fetch(f.raw_url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.ok) return await r.text(); } catch { /* same as below */ } throw trouble('offline');
  };
  const read = (t, file) => { try { return fromFile(t); } catch (e) { throw trouble(e.newer ? 'newer' : 'broken', file); } };
  /* Takes in what the gist holds. The first time nothing from either side is dropped. */
  async function look({ data, etag: tag }, first = false) {
    if (!data.id || !data.files) throw trouble('server'); // an answer, but not the gist
    const files = {}, seen = new Map(); for (const [n, f] of Object.entries(data.files || {})) { if (!FILE.test(n)) continue; const t = await whole(f), had = texts.get(n), s = had?.t === t ? had.s : read(t, n); files[n] = s; seen.set(n, { t, s }); }
    texts = seen; gist = view(device, files); etag = tag; updated = data.updated_at; dirty = true; if (store[first ? 'add' : 'take'](gist.all)) activeAt = now();
  }
  async function pull() { const r = await call('GET', `/gists/${key.gist}`, { tag: etag }); if (!r.same && !(r.data.updated_at < updated)) await look(r); } // an earlier state from a slow server is ignored
  function changes() { let files = toWrite(device, store.state(), gist); if (files) { store.seen(device, name); files = toWrite(device, store.state(), gist); } return files; }
  const gap = (typing) => { pushes = pushes.filter((t) => t > now() - 36e5); return (typing ? 12000 : 2500) * (pushes.length > 250 ? 5 : 1); }; // GitHub takes 500 changes an hour
  const want = (typing) => { dirty = true; wantAt = Math.min(wantAt, Math.max(now() + (typing ? 4000 : 600), lastPush + gap(typing))); };
  async function push() {
    const files = changes(); dirty = false; wantAt = Infinity; if (!files) return; lastPush = now(); pushes.push(lastPush);
    try { await look(await call('PATCH', `/gists/${key.gist}`, { body: { files: contents(files) } })); } catch (e) { dirty = true; etag = ''; wantAt = now() + 2500; throw e.state === 'gone' ? trouble('rights', e.why, { status: 404 }) : e; } // readable but not writable: the key is from another account
  }
  /* One full copy a day, and one before anything is replaced. */
  async function copy(token) {
    const files = { [COPY]: { content: toFile({ ...store.state(), devices: {}, backup: null }) } }, id = store.state().backup?.id; let r = null; if (id) try { r = await call('PATCH', `/gists/${id}`, { token, body: { files } }); } catch (e) { if (e.state !== 'gone') throw e; }
    r ||= await call('POST', '/gists', { token, body: { description: 'Quant desk backups. One copy a day, see the revisions.', public: false, files } }); store.backedUp(r.data.id); if (key) want(false);
  }
  const copied = () => { const b = store.state().backup; return b && here.dayKey(new Date(b.at)) >= here.dayKey(new Date(now())); }; // a device in another time zone may already be a day ahead
  async function turn() {
    try {
      await pull(); if (dirty && wantAt === Infinity) { if (toWrite(device, store.state(), gist)) wantAt = Math.max(now(), lastPush + gap(false)); else dirty = false; }
      if (now() >= wantAt) await push(); if (!copied()) await copy(); fails = 0; const quiet = now() - activeAt; pollAt = now() + (quiet < 12e4 ? 3000 : quiet < 9e5 ? 8000 : 30000); say({ state: 'ok', at: now() });
    } catch (e) {
      if (!key) return; fails++; const s = e.state || 'server'; if (!e.state) console.error(e); const retry = Math.min(60000, 4000 * 2 ** Math.min(fails, 4)); waitUntil = s === 'wait' ? e.until : s === 'again' ? now() + 1000 + Math.random() * 2000 : ['offline', 'server'].includes(s) ? now() + retry : Infinity; if (s !== 'again') say({ state: s, why: e.why || '', until: waitUntil }); // the other troubles wait for the learner
    }
  }
  const go = () => (busy ||= turn().finally(() => { busy = null; })), beat = () => { if (key && shown() && now() >= Math.max(waitUntil, Math.min(pollAt, wantAt))) go(); };
  const start = () => { clearInterval(timer); timer = every(beat, 300); pollAt = 0; waitUntil = 0; beat(); }, stop = () => { clearInterval(timer); key = null; gist = null; etag = ''; updated = ''; texts = new Map(); wantAt = Infinity; dirty = true; box.keep(null); say({ state: 'off', at: 0 }); };
  store.onChange((c) => { if (!c.away || c.mine) { activeAt = now(); if (key) want(c.typing); } }); if (key) start();

  const adopt = async (k, r) => { key = k; etag = ''; updated = ''; texts = new Map(); await look(r, true); store.seen(device, name); box.keep(key); say({ state: 'start' }); start(); };
  /* The gist of an account that has the progress in it, if the key may list them. */
  const find = async (token) => { for (let page = 1; page < 6; page++) { const { data } = await call('GET', `/gists?per_page=100&page=${page}`, { token }), hits = data.filter((g) => g.files?.[MAIN]).sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1)); if (hits[0] || data.length < 100) return hits[0]?.id || ''; } return ''; };
  const api = {
    status: () => status, on: () => !!key, watch: (f) => { watchers.add(f); return () => watchers.delete(f); }, code: () => key && `${key.token}.${key.gist}`, page: () => key && `https://gist.github.com/${key.gist}`,
    /* With a code from another device, or a key whose account already has progress. False when there is none yet. */
    async connect(input) {
      const c = parseCode(input); if (!c) throw trouble('input'); const id = c.gist || key?.gist || (await find(c.token)); if (!id) return false;
      const r = await call('GET', `/gists/${id}`, { token: c.token }); if (!r.data.files?.[MAIN]) throw trouble('gone'); await adopt({ token: c.token, gist: id }, r); return true;
    },
    /* The first device: makes the gist. */
    async begin(input) {
      const { token } = parseCode(input), refuse = (e) => { throw e.state === 'gone' ? trouble('rights', e.why) : e; }; await copy(token).catch(refuse); store.seen(device, name); const about = `${JSON.stringify({ app: 'Quant desk', about: 'Progress and answers. The app reads and writes one or two files per device here. You can delete this gist at any time.' }, null, 1)}\n`, files = { [MAIN]: { content: about }, ...contents({ [`device-${device}.json`]: store.state() }) };
      const r = await call('POST', '/gists', { token, body: { description: 'Quant desk progress. Written by the app.', public: false, files } }).catch(refuse); await adopt({ token, gist: r.data.id }, r);
    },
    /* The gist is gone. Maybe another device has started a new one already. */
    async again() { const { token, gist: old } = key, id = await find(token); if (id && id !== old) await api.connect(`${token}.${id}`); else await api.begin(token); },
    async leave() { store.seen(device, name, true); const last = key && gist && toWrite(device, store.state(), gist); if (last) await Promise.race([call('PATCH', `/gists/${key.gist}`, { body: { files: contents(last) } }).catch(() => {}), new Promise((r) => { setTimeout(r, 3000); })]); stop(); },
    /* The page is about to disappear: send what is not there yet, small enough to outlive the page. */
    hide() { if (away || !key || !gist || !dirty) return; away = true; const files = changes(); if (!files) return; lastPush = now(); etag = ''; const body = { files: contents(files) }; call('PATCH', `/gists/${key.gist}`, { body, quick: new TextEncoder().encode(JSON.stringify(body)).length < 6e4 }).catch(() => {}); },
    back() { away = false; activeAt = now(); pollAt = 0; if (status.state !== 'wait') waitUntil = 0; beat(); }, alive() { if (now() - activeAt > 12e4) pollAt = 0; activeAt = now(); }, settled: () => !dirty && wantAt === Infinity, go,
    reload() { const k = box.load(); if (k?.token === key?.token && k?.gist === key?.gist) return; if (!k) { stop(); return; } key = k; gist = null; etag = ''; updated = ''; texts = new Map(); dirty = true; say({ state: 'start' }); start(); },
    async backups() { const id = store.state().backup?.id; return id ? (await call('GET', `/gists/${id}/commits?per_page=100`)).data.map((c) => ({ version: c.version, at: Date.parse(c.committed_at) })) : []; },
    async open(version) { const f = (await call('GET', `/gists/${store.state().backup.id}/${version}`)).data.files?.[COPY]; if (!f) throw trouble('broken'); return read(await whole(f), COPY); },
    async goBack(old) { await copy(); store.goBack(old); }, async clear() { await copy(); store.clear(); },
  };
  return api;
}

/* ---- this page ---- */
export const deviceName = (ua, touch = 0) => {
  const is = (l) => l.find(([re]) => re.test(ua))?.[1], system = /Macintosh/.test(ua) && touch > 1 ? 'iPad' : is([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android.*Mobile/, 'Android phone'], [/Android/, 'Android tablet'], [/Windows/, 'Windows'], [/CrOS/, 'Chromebook'], [/Mac/, 'Mac'], [/Linux/, 'Linux']]);
  return `${is([[/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]) || 'Browser'}${system ? ` on ${system}` : ''}`;
};
const KEY = 'quantdesk.sync', page = globalThis.document;
const box = { load: () => { try { const k = JSON.parse(localStorage.getItem(KEY)); return k?.token && k?.gist ? { token: k.token, gist: k.gist } : null; } catch { return null; } }, keep: (k) => { try { if (k) localStorage.setItem(KEY, JSON.stringify(k)); else localStorage.removeItem(KEY); } catch { /* sync lasts for this visit */ } } };
export const sync = page && createSync({ store: here, device: here.device, name: deviceName(navigator.userAgent, navigator.maxTouchPoints), box, fetch: (...a) => globalThis.fetch(...a), shown: () => !page.hidden });
if (page) {
  page.addEventListener('visibilitychange', () => (page.hidden ? sync.hide() : sync.back())); addEventListener('pagehide', () => sync.hide()); for (const e of ['online', 'focus', 'pageshow']) addEventListener(e, () => sync.back()); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => sync.alive(), { passive: true, capture: true }); addEventListener('storage', (e) => { if (e.key === KEY) sync.reload(); });
}
