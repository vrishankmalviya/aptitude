/* Keeps scores the same on all the learner's devices, through one secret Gist
   in their own GitHub account. Each sync reads the Gist, joins it with the
   scores here and writes back what was missing. If two devices write at the
   same moment, the one that lost sees it at its next check and writes again. */
(function (root) {
  const API = 'https://api.github.com', FILE = 'aptitude-sync.json', FORMAT = 1;
  const EVERY = 15000, AFTER = 1500;
  const fail = (code, message) => Object.assign(new Error(message), { code });
  const RETRY = 'The app will try again.';

  /* Only plain numbers come in, because scores are shown on the page. */
  function clean(scores) {
    const out = {};
    for (const [id, s] of Object.entries(scores && typeof scores === 'object' ? scores : {})) {
      if (!/^[a-z0-9-]{1,60}$/i.test(id) || !s || !Number.isInteger(s.best) || s.best < 0 || !Number.isFinite(s.time) || s.time < 0) continue;
      out[id] = { best: s.best, time: s.time, ...(Number.isInteger(s.of) && { of: s.of }) };
    }
    return out;
  }

  /* The better score wins, then the faster one: the same rule as after a round. */
  const better = (a, b) => (!b || (a && (a.best > b.best || (a.best === b.best && a.time <= b.time))) ? a : b);
  function merge(a, b) {
    // "Clear my scores" clears them everywhere: the side cleared last wins.
    if (a.reset !== b.reset) return a.reset > b.reset ? a : b;
    const scores = {};
    for (const id of [...new Set([...Object.keys(a.scores), ...Object.keys(b.scores)])].sort()) scores[id] = better(a.scores[id], b.scores[id]);
    return { reset: a.reset, scores };
  }
  const text = ({ reset, scores }) => JSON.stringify([reset, Object.keys(scores).sort().map((id) => [id, scores[id].best, scores[id].time, scores[id].of])]);

  const pack = (data) => JSON.stringify({ app: 'aptitude', format_version: FORMAT, ...data });
  function unpack(content) {
    let d;
    try { d = JSON.parse(content); } catch {}
    if (d?.app !== 'aptitude' || !d.scores) throw fail('unreadable', 'The synced file on GitHub cannot be read. Nothing was changed.');
    if (d.format_version > FORMAT) throw fail('old_app', 'Another device has a newer version of this app. Reload this page.');
    return { reset: typeof d.reset === 'string' ? d.reset : '', scores: clean(d.scores) };
  }

  /* getScores and setScores reach the app's scores. `store` holds this device's
     link: { token, id, reset, last }. onStatus runs when something to show changes. */
  function create({ getScores, setScores, store, onStatus = () => {} }) {
    let seen = null, running = null, again = false, timer = 0;
    const status = { busy: false, error: null };
    const show = (next) => { Object.assign(status, next); onStatus(status); };

    async function call(token, path, init = {}) {
      let res;
      try {
        res = await fetch(API + path, { ...init, cache: 'no-store', signal: AbortSignal.timeout(20000), headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...init.headers } });
      } catch { throw fail('offline', `GitHub could not be reached. ${RETRY}`); }
      if (res.ok || res.status === 304) return res;
      if (res.status === 401) throw fail('bad_key', 'GitHub did not accept this key. It may be wrong or too old. Make a new one.');
      if (res.status === 429 || (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0')) throw fail('busy', `GitHub is busy. ${RETRY}`);
      if (res.status === 403) throw fail('bad_key', 'This key may not use Gists. Make a new one with the “gist” box ticked.');
      if (res.status === 404) throw fail('missing', 'The synced file was not found.');
      throw fail('busy', `GitHub answered ${res.status}. ${RETRY}`);
    }
    const files = (data) => ({ files: { [FILE]: { content: pack(data) } } });

    // If two devices each made a Gist, all devices use the oldest.
    async function find(token) {
      const found = [];
      for (let page = 1; page <= 30; page++) {
        const list = await (await call(token, `/gists?per_page=100&page=${page}`)).json();
        found.push(...list.filter((g) => FILE in g.files));
        if (list.length < 100) break;
      }
      return found.sort((a, b) => (a.created_at + a.id < b.created_at + b.id ? -1 : 1))[0]?.id;
    }
    async function make(token, data) {
      try {
        const res = await call(token, '/gists', { method: 'POST', body: JSON.stringify({ description: 'Aptitude: my scores. Do not edit.', public: false, ...files(data) }) });
        return (await res.json()).id;
      } catch (e) {
        // GitHub answers "not found" when a key has no permission to write.
        throw e.code === 'missing' ? fail('bad_key', 'This key may not use Gists. Make a new one with the “gist” box ticked.') : e;
      }
    }
    async function read(token, id) {
      const res = await call(token, `/gists/${encodeURIComponent(id)}`, seen?.etag ? { headers: { 'If-None-Match': seen.etag } } : {});
      if (res.status === 304) return;
      const file = (await res.json()).files[FILE];
      if (!file) throw fail('missing', 'The synced file was not found.');
      seen = { data: unpack(file.content), etag: res.headers.get('etag') };
    }

    async function once() {
      const link = store.get();
      if (!link) return;
      const local = () => ({ reset: store.get()?.reset || '', scores: clean(getScores()) });
      try { await read(link.token, link.id); } catch (e) {
        if (e.code !== 'missing') throw e;
        // The Gist was deleted: use another device's new one, or make one.
        seen = null;
        link.id = (await find(link.token)) || (await make(link.token, local()));
        await read(link.token, link.id);
      }
      // Stopped while waiting for GitHub.
      const now = store.get();
      if (now?.token !== link.token) return;
      const mine = local(), all = merge(mine, seen.data);
      if (text(all) !== text(mine)) setScores(all.scores);
      store.set({ ...now, id: link.id, reset: all.reset });
      if (text(all) !== text(seen.data)) {
        await call(link.token, `/gists/${encodeURIComponent(link.id)}`, { method: 'PATCH', body: JSON.stringify(files(all)) });
        seen = { data: all };
      }
      const last = store.get();
      if (last) store.set({ ...last, last: new Date().toISOString() });
    }

    function sync() {
      if (running) { again = true; return running; }
      if (!store.get()) return Promise.resolve();
      show({ busy: true });
      running = (async () => {
        try {
          // One tab at a time.
          do { again = false; await (root.navigator?.locks ? navigator.locks.request('aptitude-sync', once) : once()); } while (again);
          show({ busy: false, error: null });
        } catch (e) {
          if (!e.code || typeof e.code !== 'string') console.error(e);
          show({ busy: false, error: typeof e.code === 'string' ? { code: e.code, message: e.message } : { code: 'other', message: `Sync did not work. ${RETRY}` } });
        } finally { running = null; }
      })();
      return running;
    }

    /* Returns true if the account already had scores. Throws when the key does not work. */
    async function connect(input) {
      const token = input.trim();
      if (!/^[\x21-\x7e]+$/.test(token)) throw fail('bad_key', 'Paste the whole key from GitHub.');
      seen = null;
      const old = await find(token);
      let id = old;
      if (id) await read(token, id);
      else id = await make(token, { reset: '', scores: clean(getScores()) });
      // Scores made here before connecting are joined, not cleared.
      store.set({ token, id, reset: seen?.data.reset || '', last: null });
      seen = null;
      await sync();
      return !!old;
    }
    function disconnect() { store.set(null); seen = null; show({ busy: false, error: null }); }

    const soon = (ms) => { clearTimeout(timer); timer = setTimeout(() => { if (navigator.onLine && status.error?.code !== 'bad_key') sync(); }, ms); };
    function start() {
      setInterval(() => { if (!document.hidden) soon(0); }, EVERY);
      document.addEventListener('visibilitychange', () => soon(0));
      addEventListener('online', () => soon(0));
      soon(0);
    }
    return {
      status, sync, connect, disconnect, start,
      changed: () => soon(AFTER),
      cleared: () => { const link = store.get(); if (link) { store.set({ ...link, reset: new Date(Math.max(Date.now(), (Date.parse(link.reset) || 0) + 1)).toISOString() }); soon(0); } },
    };
  }

  const Sync = { create, merge, clean, FILE };
  if (typeof module !== 'undefined') module.exports = Sync; else root.Sync = Sync;
})(typeof window !== 'undefined' ? window : globalThis);
