/* One world: the files, the repositories, the clock and the people. A session is one terminal in it. */
import { Shell, complete } from './shell.js';
import { Files, Repo, Tree, parent } from './repo.js';
import { diffTool, git, part } from './git.js';

export const START = 1772442000; // Monday 2 March 2026, 09:00 UTC. Every git command takes a minute, so hashes are the same on every run
export const PEOPLE = { you: 'You', mia: 'Mia Chen', ben: 'Ben Okoye', bot: 'Release Bot' };
export class World {
  constructor() { this.fs = new Files(); this.now = START; this.tools = { git, part, diff_: diffTool }; for (const [p, name] of Object.entries(PEOPLE)) { this.fs.mkdir(`/home/${p}`); this.fs.write(`/home/${p}/.gitconfig`, `[user]\n\tname = ${name}\n\temail = ${p}@desk.example\n[init]\n\tdefaultBranch = main\n`); } this.fs.mkdir('/srv'); this.fs.mkdir('/tmp'); }
  /* The repository a folder belongs to: { repo, tree }. tree is null inside .git and in a bare repository. */
  find(cwd) { const { repos, links } = this.fs; for (let d = cwd; ; d = parent(d)) { const bare = repos.get(d); if (bare) return { repo: bare, tree: null }; const r = repos.get(d === '/' ? '/.git' : `${d}/.git`); if (r) return { repo: r, tree: r.trees.find((t) => t.root === d) || null }; const t = links.get(d); if (t && repos.get(t.repo.dir) === t.repo && t.repo.trees.includes(t)) return { repo: t.repo, tree: t }; if (d === '/') return null; } }
  /* What belongs to a folder that was removed, moved or copied. */
  gone(p) { for (const d of [...this.fs.links.keys()]) if (d === p || d.startsWith(`${p}/`)) this.fs.links.delete(d); }
  moved(p, d) { const { repos, links } = this.fs; for (const [k, r] of [...repos]) if (k.startsWith(`${p}/`) || k === p) { repos.delete(k); r.dir = d + k.slice(p.length); repos.set(r.dir, r); for (const t of r.trees) if (t.root === p || t.root.startsWith(`${p}/`)) t.root = d + t.root.slice(p.length); } for (const [k, t] of [...links]) if (k === p || k.startsWith(`${p}/`)) { links.delete(k); links.set(d + k.slice(p.length), t); t.root = d + k.slice(p.length); } }
  copied(p, d) { for (const [k, r] of [...this.fs.repos]) if (k.startsWith(`${p}/`) || k === p) twin(r, this.fs, d + k.slice(p.length), (x) => (x.startsWith(`${p}/`) || x === p ? d + x.slice(p.length) : x)); }
  /* The same world again. What happens in one is not seen in the other. */
  copy() { const w = Object.create(World.prototype); Object.assign(w, this); const f = new Files(); w.fs = f; f.files = new Map([...this.fs.files].map(([k, v]) => [k, { ...v }])); f.dirs = new Set(this.fs.dirs); for (const [k, r] of this.fs.repos) twin(r, f, k, (x) => x); return w; }
}
const deep = (x) => (x === null || typeof x !== 'object' ? x : Array.isArray(x) ? x.map(deep) : x instanceof Map ? new Map([...x].map(([k, v]) => [k, deep(v)])) : x instanceof Set ? new Set(x) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, deep(v)])));
function twin(r, fs, dir, at) { const n = new Repo(fs, dir, { bare: r.bare }); n.objects = new Map(r.objects); n.refs = new Map(r.refs); n.logs = deep(r.logs); n.config.parse(r.config.text); n.files = deep(r.files); n.head = { ...r.head }; n.packed = r.packed && new Set(r.packed); n.shallow = r.shallow && new Set(r.shallow); for (const t of r.trees) { const m = new Tree(n, at(t.root), t.name); for (const k of Object.keys(t)) if (!['repo', 'root', 'name'].includes(k)) m[k] = deep(t[k]); if (t.name) fs.links.set(m.root, m); } return n; }

/* ---- a terminal ---- */
/* edits: what is saved in each editor a command opens. An editor without an answer closes unchanged. */
export class Session {
  constructor(world = new World(), user = 'you') {
    this.world = world; this.edits = []; this.answers = []; this.opened = []; this.asked = []; const host = { edit: (name, text) => this.edit(name, text), ask: (prompt) => this.ask(prompt), clear: () => {} }; this.shell = new Shell(world, { user, host }); this.last = 0;
  }
  async edit(name, text) { this.opened.push({ name, text }); if (!this.edits.length) return this.open ? this.open(name, text) : text; let t = this.edits.shift(); if (name.endsWith('git-rebase-todo')) t = plan(t, text); return t; }
  async ask(prompt) { this.asked.push(prompt); const a = this.answers.length ? this.answers.shift() : this.answer ? await this.answer(prompt) : null; if (typeof a === 'string') this.shell.err(`${a}\n`); return a; }
  /* Runs one command as typed. step: { cmd, edits, answers }. Returns { out, code }. */
  async run(step, onText) {
    const s = typeof step === 'string' ? { cmd: step } : step; let out = ''; const put = (t) => { out += t; onText?.(t); }; this.edits = [...(s.edits || [])]; this.answers = [...(s.answers || [])]; this.opened = []; this.shell.err = put;
    this.shell.code = this.last; this.last = await this.shell.run(s.cmd, { out: put, err: put, in: null, tty: true }); return { out, code: this.last, opened: this.opened.map((o) => o.text) };
  }
  async all(steps) { const out = []; for (const s of steps) out.push(await this.run(s)); return out; }
  copy() { const s = new Session(this.world.copy(), this.shell.user), a = this.shell, b = s.shell; b.cwd = a.cwd; b.vars = new Map(a.vars); b.env = new Map(a.env); b.places = { ...a.places }; b.functions = new Map(a.functions); b.args = [...a.args]; s.last = this.last; return s; }
}
/* A plan for rebase -i may name a commit by its subject instead of its hash. */
function plan(t, text) { const old = text.split('\n').filter((l) => l && l[0] !== '#').map((l) => [l.split(' ', 1)[0], l.split(' ')[1], l.split(' ').slice(2).join(' ')]); return t.split('\n').map((l) => { const i = l.indexOf(' '), hit = i > 0 && old.find((o) => o[2] && o[2] === l.slice(i + 1)); return hit ? `${l.slice(0, i)} ${hit[1]} ${l.slice(i + 1)}` : l; }).join('\n'); }

/* ---- scripts ---- */
/* Reads the notation of the lessons: a command per line, "  | text" for what is saved in the editor it opens, "  ---" for the next editor,
   "  > y" for an answer at a prompt. A command that is not complete goes on in the next line. */
export function steps(text) {
  const out = []; let open = null; for (const l of text.replace(/\n+$/, '').split('\n')) {
    if (open) { open.cmd += `\n${l}`; if (complete(open.cmd)) open = null; continue; } const s = out.at(-1); if (s && (l.startsWith('  | ') || l === '  |')) { (s.edits ||= ['']).push(`${s.edits.pop()}${l.slice(4)}\n`); continue; } if (s && l === '  ---') { (s.edits ||= ['']).push(''); continue; } if (s && l.startsWith('  > ')) { (s.answers ||= []).push(l.slice(4)); continue; }
    if (!l.trim() || l.startsWith('# ')) continue; const n = { cmd: l }; out.push(n); if (!complete(l)) open = n;
  } return out;
}
