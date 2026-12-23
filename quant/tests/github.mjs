/* Stands in for the part of GitHub's API the app uses, as documented at docs.github.com/en/rest/gists. Nothing here talks to GitHub.
   down, slow and the list next make it fail the way the real one can. */
import { createHash, randomBytes } from 'node:crypto';

const ALLOWED = ['authorization', 'content-type', 'if-match', 'if-modified-since', 'if-none-match', 'if-unmodified-since', 'x-requested-with', 'accept'], MB = 1024 * 1024; // the headers GitHub lets a page send
export const TOKEN = `github_pat_${'A1b2C3d4_'.repeat(9)}Z`, OTHER = `github_pat_${'Z9y8X7w6_'.repeat(9)}A`;
export class GitHub {
  constructor({ now = Date.now } = {}) { this.now = now; this.gists = new Map(); this.people = new Map([[TOKEN, 'learner'], [OTHER, 'someone']]); this.noWrite = new Set(); this.next = []; this.down = false; this.stale = 0; this.log = []; this.raw = new Map(); }
  id() { return randomBytes(16).toString('hex'); }
  commit(g, files) { const text = JSON.stringify(files); if (g.versions.length && JSON.stringify(g.versions[0].files) === text) return; g.versions.unshift({ version: createHash('sha1').update(text + g.versions.length + g.id).digest('hex'), at: this.now(), files }); }
  show(g, v = g.versions[0]) {
    const files = Object.fromEntries(Object.entries(v.files).map(([n, t]) => { const raw = `https://gist.githubusercontent.com/${g.owner}/${g.id}/raw/${createHash('sha1').update(t).digest('hex')}/${n}`; this.raw.set(raw, t); return [n, { filename: n, type: 'application/json', raw_url: raw, size: t.length, truncated: t.length > MB, content: t.slice(0, MB) }]; }));
    return { id: g.id, public: g.public, description: g.description, html_url: `https://gist.github.com/${g.id}`, created_at: this.iso(g.versions.at(-1).at), updated_at: this.iso(v.at), files, truncated: false, owner: { login: g.owner }, history: g.versions.slice(g.versions.indexOf(v)).slice(0, 30).map((x) => ({ version: x.version, committed_at: this.iso(x.at) })) };
  }
  iso(t) { return new Date(t).toISOString().replace(/\.\d+Z$/, 'Z'); }
  /* A request in, the answer out: { status, headers, body }. Throws when there is no connection. */
  answer({ method, url, headers = {}, body }) {
    const h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])), u = new URL(url), reply = (status, data, more = {}) => ({ status, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'access-control-expose-headers': 'ETag, Link, Location, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset', ...more }, body: data === null ? '' : JSON.stringify(data) });
    if (this.down) throw new Error('no connection'); if (u.host === 'gist.githubusercontent.com') { if (h.authorization) throw new Error('the key was sent to the wrong place'); const t = this.raw.get(url); return t === undefined ? reply(404, {}) : { ...reply(200, null), body: t }; }
    const p = u.pathname, who = this.people.get((h.authorization || '').replace(/^Bearer /, '')); this.log.push(`${method} ${p}`); const planned = this.next.shift(); if (planned) { if (planned.then) planned.then(); if (planned.status) return reply(planned.status, { message: planned.message || 'planned' }, planned.headers); if (planned.lost) throw new Error('cut off'); }
    if (!who) return reply(401, { message: 'Bad credentials' }); const [, , id, sub] = p.split('/'), g = id && this.gists.get(id), writes = method !== 'GET';
    if (writes && this.noWrite.has(who)) return reply(403, { message: 'Resource not accessible by personal access token' });
    if (p === '/gists' && method === 'GET') { const per = Number(u.searchParams.get('per_page')) || 30, n = Number(u.searchParams.get('page')) || 1, l = [...this.gists.values()].filter((x) => x.owner === who).map((x) => { const s = this.show(x); for (const f of Object.values(s.files)) delete f.content; return s; }).sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1)); return reply(200, l.slice((n - 1) * per, n * per)); }
    const sent = () => { const b = JSON.parse(body); if (!b.files || !Object.keys(b.files).length) return null; for (const f of Object.values(b.files)) if (f && !f.content) return null; return b; };
    if (p === '/gists' && method === 'POST') { const b = sent(); if (!b) return reply(422, { message: 'Validation Failed' }); const made = { id: this.id(), owner: who, public: !!b.public, description: b.description || '', versions: [] }; this.commit(made, Object.fromEntries(Object.entries(b.files).map(([n, f]) => [n, f.content]))); this.gists.set(made.id, made); return reply(201, this.show(made), this.tag(made)); }
    if (!g) return reply(404, { message: 'Not Found' });
    if (sub === 'commits') return reply(200, g.versions.slice(0, Number(u.searchParams.get('per_page')) || 30).map((v) => ({ url: '', version: v.version, committed_at: this.iso(v.at), change_status: { total: 1, additions: 1, deletions: 0 } })));
    if (sub) { const v = g.versions.find((x) => x.version === sub); return v ? reply(200, this.show(g, v)) : reply(404, { message: 'Not Found' }); }
    if (method === 'PATCH') { if (g.owner !== who) return reply(404, { message: 'Not Found' }); const b = sent(); if (!b) return reply(422, { message: 'Validation Failed' }); const files = { ...g.versions[0].files }; for (const [n, f] of Object.entries(b.files)) { if (!f) { if (!(n in files)) return reply(422, { message: 'Validation Failed' }); delete files[n]; } else files[n] = f.content; } this.commit(g, files); if (planned?.after) throw new Error('cut off after it was written'); return reply(200, this.show(g), this.tag(g)); }
    if (method === 'DELETE') { this.gists.delete(id); return reply(204, null); }
    const v = this.stale && g.versions[1] ? (this.stale--, g.versions[1]) : g.versions[0], t = this.tag(g, v); if (h['if-none-match'] === t.etag) return { ...reply(304, null, t), body: '' }; return reply(200, this.show(g, v), t);
  }
  tag(g, v = g.versions[0]) { return { etag: `W/"${v.version}"` }; }
  /* As a fetch function, for tests without a browser. It refuses what a browser would refuse. */
  fetch = async (url, { method = 'GET', headers = {}, body, keepalive } = {}) => { await null; for (const k of Object.keys(headers)) if (!ALLOWED.includes(k.toLowerCase())) throw new Error(`the header ${k} is not allowed`); if (keepalive && body?.length > 65536) throw new TypeError('too much for keepalive'); const r = this.answer({ method, url, headers, body }); return new Response([204, 304].includes(r.status) ? null : r.body, { status: r.status, headers: r.headers }); };
  /* As a route for Playwright. */
  route = async (route) => { const q = route.request(); for (const k of Object.keys(q.headers())) if (/^x-/.test(k)) return route.abort(); let r; try { r = this.answer({ method: q.method(), url: q.url(), headers: await q.allHeaders(), body: q.postData() }); } catch { return route.abort('internetdisconnected'); } return route.fulfill(r); };
  get main() { return [...this.gists.values()].find((g) => g.versions[0].files['quant-desk.json']); }
  get backup() { return [...this.gists.values()].find((g) => g.versions[0].files['quant-desk-backup.json']); }
}
