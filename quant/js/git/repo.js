/* The data behind the terminal: a small file system, and repositories with objects, refs, an index and a config, as git keeps them. */
import { bytes, date, pattern, sha1, when } from './text.js';

/* A command that ends early: what it says, and its exit code. */
export class Stop extends Error { constructor(text, code = 1) { super(text); this.code = code; } }
export const fatal = (t, code = 128) => new Stop(`fatal: ${t}\n`, code), error = (t, code = 1) => new Stop(`error: ${t}\n`, code);
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const ZERO = '0'.repeat(40), EMPTY = '4b825dc642cb6eb9a060e54bf8d69288fbee4904', FILE = '100644', EXEC = '100755', DIR = '40000';

/* ---- files ---- */
export const parent = (p) => p.slice(0, p.lastIndexOf('/')) || '/', base = (p) => p.slice(p.lastIndexOf('/') + 1), join = (a, b) => (a === '/' ? `/${b}` : b ? `${a}/${b}` : a);
export function resolve(cwd, p) { const out = []; for (const x of (p.startsWith('/') ? p : `${cwd}/${p}`).split('/')) if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); return `/${out.join('/')}`; }
/* Folders of git itself are answered by the repository they belong to (see Repo.inside). */
export class Files {
  constructor() { this.files = new Map(); this.dirs = new Set(['/']); this.repos = new Map(); this.links = new Map(); this.tick = 0; } // repos: git folder -> Repo, links: folder of a second working tree -> Tree
  repoAt(p) { for (let d = p; ; d = parent(d)) { const r = this.repos.get(d); if (r) return [r, p === d ? '' : p.slice(d.length + 1)]; if (d === '/') return null; } }
  read(p) { const f = this.files.get(p); if (f) return f.text; const l = p.endsWith('/.git') && this.links.get(p.slice(0, -5)); if (l) return `gitdir: ${l.gitdir}\n`; const r = this.repoAt(p); return r ? r[0].inside(r[1]) : undefined; }
  isFile(p) { return this.files.has(p) || typeof this.read(p) === 'string'; }
  isDir(p) { if (this.dirs.has(p) || this.repos.has(p)) return true; const r = this.repoAt(p); return !!r && r[0].insideNames().some((n) => n.startsWith(`${r[1]}/`)); }
  has(p) { return this.isFile(p) || this.isDir(p); }
  exec(p) { const f = this.files.get(p); return !!f?.x; }
  write(p, text, x) { const r = this.repoAt(p); if (r && !this.files.has(p) && r[0].insideWrite(r[1], text)) return; for (let d = parent(p); !this.dirs.has(d); d = parent(d)) this.dirs.add(d); this.files.set(p, { text, x: x ?? this.files.get(p)?.x ?? false }); }
  mkdir(p) { for (let d = p; !this.dirs.has(d); d = parent(d)) this.dirs.add(d); }
  list(p) {
    const at = p === '/' ? '/' : `${p}/`, names = new Set(), add = (x) => { if (x.startsWith(at) && x !== p && x.length > at.length) names.add(x.slice(at.length).split('/')[0]); }; for (const f of this.files.keys()) add(f); for (const d of this.dirs) add(d); for (const d of this.repos.keys()) add(d); if (this.links.has(p)) names.add('.git');
    const r = this.repoAt(p); if (r) for (const n of r[0].insideNames()) if (!r[1] || n.startsWith(`${r[1]}/`)) names.add((r[1] ? n.slice(r[1].length + 1) : n).split('/')[0]); names.delete(''); return [...names].sort();
  }
  remove(p) {
    this.files.delete(p); this.dirs.delete(p); const at = `${p}/`; for (const f of [...this.files.keys()]) if (f.startsWith(at)) this.files.delete(f); for (const d of [...this.dirs]) if (d.startsWith(at)) this.dirs.delete(d);
    for (const d of [...this.repos.keys()]) if (d === p || d.startsWith(at)) this.repos.delete(d); const r = this.repoAt(p); if (r) r[0].insideRemove(r[1]);
  }
  /* All files below a folder, without what git keeps for itself. */
  under(p) { const at = p === '/' ? '/' : `${p}/`; return [...this.files.keys()].filter((f) => f.startsWith(at)); }
  /* Removes folders that became empty, up to but without the given one. */
  tidy(d, stop) { while (d.length > stop.length && this.dirs.has(d) && !this.list(d).length) { this.dirs.delete(d); d = parent(d); } }
}

/* ---- config ---- */
/* The text is what counts: changes are made in place, so notes a person wrote in the file stay. */
export class Config {
  constructor(text = '') { this.parse(text); }
  parse(text) {
    this.text = text; this.parts = []; let part = null; const L = text.split('\n'); for (let i = 0; i < L.length; i++) {
      const at = i; let l = L[i]; while (l.endsWith('\\') && i + 1 < L.length) l = l.slice(0, -1) + L[++i]; l = l.trim(); if (!l || /^[#;]/.test(l)) continue; const h = /^\[\s*([\w.-]+)(?:\s+"((?:[^"\\]|\\.)*)")?\s*\]\s*(.*)$/.exec(l); if (h) { part = { name: h[1].toLowerCase(), sub: h[2]?.replace(/\\(.)/g, '$1'), items: [], from: at, to: i }; this.parts.push(part); if (!h[3]) continue; }
      const m = /^([A-Za-z][\w-]*)\s*(?:=\s*(.*))?$/.exec(h ? h[3] : l); if (m && part) { part.items.push([m[1], m[2] === undefined ? 'true' : unquote(m[2]), at, i]); part.to = i; }
    } return this;
  }
  toString() { return this.text; }
  static split(key) { const a = key.indexOf('.'), b = key.lastIndexOf('.'); if (a <= 0) throw error(`key does not contain a section: ${key}`, 1); if (b === key.length - 1) throw error(`key does not contain variable name: ${key}`, 1); if (!/^[A-Za-z][\w-]*$/.test(key.slice(b + 1)) || !/^[\w-]+$/.test(key.slice(0, a))) throw error(`invalid key: ${key}`, 1); return { name: key.slice(0, a).toLowerCase(), sub: a === b ? undefined : key.slice(a + 1, b), key: key.slice(b + 1) }; }
  static row(k, v) { return `\t${k} = ${/^\s|\s$|[;#"\\\n]/.test(v) ? `"${v.replace(/["\\]/g, '\\$&').replace(/\n/g, '\\n')}"` : v}`; }
  edit(f) { const L = this.text.split('\n'); if (L.at(-1) === '') L.pop(); f(L); this.parse(L.length ? `${L.join('\n')}\n` : ''); }
  items(key) { const k = Config.split(key), out = []; for (const p of this.parts) if (p.name === k.name && p.sub === k.sub) for (const x of p.items) if (x[0].toLowerCase() === k.key.toLowerCase()) out.push([p, x]); return out; }
  all(key) { return this.items(key).map(([, x]) => x[1]); }
  get(key) { return this.all(key).at(-1); }
  set(key, value) { const k = Config.split(key), hit = this.items(key).at(-1)?.[1]; if (hit) this.edit((L) => L.splice(hit[2], hit[3] - hit[2] + 1, Config.row(k.key, value))); else this.add(key, value); }
  add(key, value) { const k = Config.split(key), p = this.parts.filter((x) => x.name === k.name && x.sub === k.sub).at(-1); this.edit((L) => { if (p) L.splice(p.to + 1, 0, Config.row(k.key, value)); else L.push(`[${k.name}${k.sub === undefined ? '' : ` "${k.sub.replace(/["\\]/g, '\\$&')}"`}]`, Config.row(k.key, value)); }); }
  /* False when there was nothing to take out. A part that is left empty goes too. */
  unset(key) { const hits = this.items(key); if (!hits.length) return false; const cut = new Set(); for (const [p, x] of hits) { for (let i = x[2]; i <= x[3]; i++) cut.add(i); if (p.items.every((y) => hits.some(([, z]) => z === y)) && !this.text.split('\n').slice(p.from + 1, p.to + 1).some((l) => /^\s*[#;]/.test(l))) for (let i = p.from; i <= p.to; i++) cut.add(i); } this.edit((L) => { for (let i = L.length - 1; i >= 0; i--) if (cut.has(i)) L.splice(i, 1); }); return true; }
  drop(name, sub) { for (const p of this.parts.filter((x) => x.name === name && x.sub === sub).reverse()) this.edit((L) => L.splice(p.from, p.to - p.from + 1)); }
  rename(name, from, to) { for (const p of this.parts.filter((x) => x.name === name && x.sub === from)) this.edit((L) => { L[p.from] = `[${name} "${to}"]`; }); }
  subs(name) { return [...new Set(this.parts.filter((p) => p.name === name && p.sub !== undefined).map((p) => p.sub))]; }
  entries() { return this.parts.flatMap((p) => p.items.map(([k, v]) => [`${p.name}.${p.sub === undefined ? '' : `${p.sub}.`}${k.toLowerCase()}`, v])); }
}
const unquote = (v) => { let out = '', q = false; for (let i = 0; i < v.length; i++) { const c = v[i]; if (c === '"') q = !q; else if (c === '\\' && i + 1 < v.length) { const n = v[++i]; out += n === 'n' ? '\n' : n === 't' ? '\t' : n; } else if (!q && (c === '#' || c === ';')) break; else out += c; } return q || v.includes('"') ? out : out.trim(); };

/* ---- objects ---- */
export const ident = (p) => `${p.name} <${p.email}> ${p.time} +0000`;
export const less = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const order = (e) => (e.mode === DIR ? `${e.name}/` : e.name);
export function body(type, d) {
  if (type === 'blob') return bytes(d);
  if (type === 'commit') return bytes(`tree ${d.tree}\n${d.parents.map((p) => `parent ${p}\n`).join('')}author ${ident(d.author)}\ncommitter ${ident(d.committer)}\n\n${d.message}`);
  if (type === 'tag') return bytes(`object ${d.object}\ntype ${d.type}\ntag ${d.tag}\ntagger ${ident(d.tagger)}\n\n${d.message}`);
  const parts = d.map((e) => { const h = bytes(`${e.mode} ${e.name}\0`), x = new Uint8Array(h.length + 20); x.set(h); for (let i = 0; i < 20; i++) x[h.length + i] = parseInt(e.sha.slice(i * 2, i * 2 + 2), 16); return x; }), all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all;
}
export const hash = (type, d) => { const b = body(type, d), h = bytes(`${type} ${b.length}\0`), all = new Uint8Array(h.length + b.length); all.set(h); all.set(b, h.length); return sha1(all); };

const lineOf = (h) => (h.ref ? `ref: ${h.ref}\n` : `${h.sha}\n`), logText = (l) => l.map((e) => `${e.old} ${e.new} ${ident(e.who)}\t${e.msg}\n`).join('');
const flat = new Map(); // tree hash -> its files. Trees never change
export class Repo {
  constructor(fs, dir, { bare = false, now = 0 } = {}) { Object.assign(this, { fs, dir, bare, objects: new Map(), refs: new Map(), logs: new Map(), config: new Config(), files: new Map([['info/exclude', { text: '' }]]), trees: [], now, head: { ref: 'refs/heads/main' } }); fs.repos.set(dir, this); }

  /* objects */
  put(type, data) { const sha = hash(type, data); if (!this.objects.has(sha)) this.objects.set(sha, { type, data }); return sha; }
  has(sha) { return this.objects.has(sha) || sha === EMPTY; }
  obj(sha) { const o = this.objects.get(sha); if (o) return o; if (sha === EMPTY) return { type: 'tree', data: [] }; throw fatal(`bad object ${sha}`); }
  commit(sha) { const o = this.obj(sha); if (o.type === 'tag') return this.commit(o.data.object); return this.shallow?.has(sha) ? { ...o.data, parents: [] } : o.data; }
  blob(sha) { return this.obj(sha).data; }
  treeOf(sha) { const o = this.obj(sha); return o.type === 'tree' ? sha : o.type === 'commit' ? o.data.tree : o.type === 'tag' ? this.treeOf(o.data.object) : null; }
  peel(sha) { let o = this.obj(sha); while (o.type === 'tag') { sha = o.data.object; o = this.obj(sha); } return sha; }
  /* All files of a tree: path -> { mode, sha }, in git's order. */
  files_(tree) {
    if (!tree) return new Map(); const known = flat.get(tree); if (known) return known; const out = new Map(); for (const e of this.obj(tree).data) if (e.mode === DIR) for (const [p, f] of this.files_(e.sha)) out.set(`${e.name}/${p}`, f); else out.set(e.name, { mode: e.mode, sha: e.sha });
    const sorted = new Map([...out].sort((a, b) => less(a[0], b[0]))); flat.set(tree, sorted); return sorted;
  }
  filesOf(rev) { return rev ? this.files_(this.treeOf(rev)) : new Map(); }
  /* Writes the tree objects for a list of files and returns the top one. */
  writeTree(files) {
    const here = [], below = new Map(); for (const [p, f] of files) { const i = p.indexOf('/'); if (i < 0) here.push({ mode: f.mode, name: p, sha: f.sha }); else { const d = p.slice(0, i); if (!below.has(d)) below.set(d, []); below.get(d).push([p.slice(i + 1), f]); } }
    for (const [name, list] of below) here.push({ mode: DIR, name, sha: this.writeTree(list) }); return this.put('tree', here.sort((a, b) => less(order(a), order(b))));
  }
  short(sha, min = 7) { let n = min; const all = [...this.objects.keys()]; while (n < 40 && all.some((x) => x !== sha && x.startsWith(sha.slice(0, n)))) n++; return sha.slice(0, n); }

  /* refs */
  ref(name) { const r = this.refs.get(name); return typeof r === 'object' ? this.ref(r.ref) : r; }
  names(prefix = 'refs/') { return [...this.refs.keys()].filter((n) => n.startsWith(prefix)).sort(less); }
  branches() { return this.names('refs/heads/').map((n) => n.slice(11)); }
  remotes() { return this.config.subs('remote'); }
  setRef(name, sha, who, msg) {
    const old = this.ref(name) || ZERO; if (sha === null) { this.refs.delete(name); this.logs.delete(name); return; } if (old === sha) return;
    if (!this.refs.has(name)) for (const n of this.refs.keys()) if (n.startsWith(`${name}/`) || name.startsWith(`${n}/`)) throw fatal(`cannot lock ref '${name}': '${n}' exists; cannot create '${name}'`);
    this.refs.set(name, sha); if (msg === undefined || this.bare || !/^refs\/(heads|remotes|stash)/.test(name)) return; if (!this.logs.has(name)) this.logs.set(name, []); this.logs.get(name).push({ old, new: sha, who, msg });
  }

  /* What "cat .git/HEAD" and friends show. */
  get main() { return this.trees[0]; }
  get headLine() { return this.bare ? lineOf(this.head) : this.main?.headLine; }
  insideNames() {
    const t = this.main, out = ['HEAD', 'config', 'objects/info/', 'objects/pack/', 'refs/heads/', 'refs/tags/', 'hooks/', ...this.files.keys(), ...this.refs.keys()]; for (const s of this.objects.keys()) out.push(`objects/${s.slice(0, 2)}/${s.slice(2)}`);
    if (t) { if (t.index.size || t.touched) out.push('index'); if (t.log.length) out.push('logs/HEAD'); for (const [k] of t.marks) out.push(k); if (t.message !== null) out.push('MERGE_MSG'); if (t.lastMessage) out.push('COMMIT_EDITMSG'); if (t.op?.kind === 'rebase') { out.push('rebase-merge/git-rebase-todo', 'rebase-merge/done', 'rebase-merge/onto', 'rebase-merge/orig-head', 'rebase-merge/head-name'); if (t.op.current) out.push('rebase-merge/message'); } for (const x of this.trees.slice(1)) out.push(...['HEAD', 'gitdir', 'commondir', 'index', 'logs/HEAD', ...x.marks.keys(), ...(x.message !== null ? ['MERGE_MSG'] : []), ...(x.lastMessage ? ['COMMIT_EDITMSG'] : [])].map((n) => `worktrees/${x.name}/${n}`)); } for (const n of this.logs.keys()) out.push(`logs/${n}`); return out;
  }
  inside(p) {
    const far = this.linked(p); if (far) { const [x, q] = far; return q === 'HEAD' ? x.headLine : q === 'gitdir' ? `${x.root}/.git\n` : q === 'commondir' ? '../..\n' : this.treeFile(x, q); } const t = this.main; if (this.files.has(p)) return this.files.get(p).text; if (p === 'HEAD') return this.headLine; if (p === 'config') return this.config.toString(); const r = this.refs.get(p); if (r) return typeof r === 'object' ? `ref: ${r.ref}\n` : `${r}\n`;
    if (p.startsWith('logs/') && this.logs.has(p.slice(5))) return logText(this.logs.get(p.slice(5))); const v = t && this.treeFile(t, p); if (v !== undefined && v !== null) return v;
    const o = /^objects\/([0-9a-f]{2})\/([0-9a-f]{38})$/.exec(p); if (o && this.objects.has(o[1] + o[2])) return 'x\u0001\0(compressed)'; return undefined;
  }
  /* The files git keeps for one working tree. */
  linked(p) { const m = /^worktrees\/([^/]+)\/(.+)$/.exec(p), t = m && this.trees.find((x) => x.name === m[1]); return t ? [t, m[2]] : null; }
  treeFile(t, p) {
    if (p === 'logs/HEAD') return t.log.length ? logText(t.log) : undefined; { if (t.marks.has(p)) return `${[t.marks.get(p)].flat().join('\n')}\n`; if (p === 'MERGE_MSG' && t.message !== null) return t.message; if (p === 'COMMIT_EDITMSG' && t.lastMessage) return t.lastMessage; if (p === 'index' && (t.index.size || t.touched)) return 'DIRC\0(binary)'; if (p.startsWith('rebase-merge/') && t.op?.kind === 'rebase') { const { op } = t, plan = (l) => l.map((x) => `${x.join(' ')}\n`).join(''); return { 'git-rebase-todo': plan(op.todo), done: plan(op.done), onto: `${op.onto}\n`, 'orig-head': `${op.orig}\n`, 'head-name': `${op.branch ? `refs/heads/${op.branch}` : 'detached HEAD'}\n`, message: op.current ? `${this.commit(op.current).message}\n` : undefined }[p.slice(13)]; } } return undefined;
  }
  /* True when the write was taken care of here. */
  insideWrite(p, text) {
    const far = this.linked(p); if (far) { if (far[1] === 'COMMIT_EDITMSG') far[0].lastMessage = text; else if (far[1] === 'MERGE_MSG') far[0].message = text; return true; }
    if (p === 'config') { this.config.parse(text); return true; } if (p === 'HEAD') { const m = /^ref: (\S+)/.exec(text), h = m ? { ref: m[1] } : { sha: text.trim() }; if (this.main) this.main.head = h; else this.head = h; return true; }
    if (/^refs\//.test(p)) { const s = text.trim(); if (/^[0-9a-f]{40}$/.test(s)) this.refs.set(p, s); if (!s || this.refs.get(p) === s) return true; } if (p === 'MERGE_MSG' && this.main) { this.main.message = text; return true; } if (p === 'COMMIT_EDITMSG' && this.main) { this.main.lastMessage = text; return true; } this.files.set(p, { text }); return false;
  }
  insideRemove(p) { this.files.delete(p); this.refs.delete(p); if (this.main) this.main.marks.delete(p); }
  hook(name) { const p = `${this.dir}/hooks/${name}`, f = this.fs.files.get(p); return f && { path: p, x: f.x, text: f.text }; }
  exclude() { return this.fs.files.get(`${this.dir}/info/exclude`)?.text ?? this.files.get('info/exclude')?.text ?? ''; }
}

/* ---- a working tree ---- */
export class Tree {
  constructor(repo, root, name = '') { Object.assign(this, { repo, root, name, head: { ref: 'refs/heads/main' }, index: new Map(), unmerged: new Map(), marks: new Map(), log: [], message: null, op: null, bisect: null, lastMessage: '', touched: false }); repo.trees.push(this); } // marks: ORIG_HEAD, MERGE_HEAD, CHERRY_PICK_HEAD, ...
  get fs() { return this.repo.fs; }
  get gitdir() { return this.name ? `${this.repo.dir}/worktrees/${this.name}` : this.repo.dir; }
  get headLine() { return lineOf(this.head); }
  /* How a hook is told where a file of git is. */
  inner(n) { return this.name ? `${this.gitdir}/${n}` : `.git/${n}`; }
  get branch() { return this.head.ref?.startsWith('refs/heads/') ? this.head.ref.slice(11) : null; }
  get tip() { return this.head.ref ? this.repo.ref(this.head.ref) || null : this.head.sha; }
  at(p) { return `${this.root}/${p}`; }
  /* Moves the branch we are on, or HEAD itself when it is detached. */
  move(sha, who, msg) { const old = this.tip || ZERO; if (this.head.ref) this.repo.setRef(this.head.ref, sha, who, msg); else this.head = { sha }; this.log.push({ old, new: sha, who, msg }); }
  /* Points HEAD somewhere else. */
  turn(head, who, msg) { const old = this.tip || ZERO; this.head = head; this.log.push({ old, new: this.tip || ZERO, who, msg }); }

  /* the index */
  sorted() { return new Map([...this.index].sort((a, b) => less(a[0], b[0]))); }
  tracked(p) { return this.index.has(p) || this.unmerged.has(p); }
  stage(p, f) { this.touched = true; this.unmerged.delete(p); if (f) this.index.set(p, f); else this.index.delete(p); }
  writeTree() { return this.repo.writeTree([...this.sorted()].filter(([, f]) => !f.intent)); }
  /* the files on disk */
  work(p) { const f = this.fs.files.get(this.at(p)); return f && { mode: f.x ? EXEC : FILE, text: f.text }; }
  workSha(p) { const f = this.work(p); return f && { mode: f.mode, sha: hash('blob', f.text) }; }
  /* Is the file on disk what the index says? */
  clean(p) { const i = this.index.get(p), w = this.work(p); return !!i && !!w && !i.intent && i.mode === w.mode && (this.repo.objects.get(i.sha)?.data === w.text); }
  write(p, f) { this.repo.fs.dirs.has(this.at(p)) && this.fs.remove(this.at(p)); for (let d = parent(this.at(p)); d.length > this.root.length; d = parent(d)) if (this.fs.files.has(d)) this.fs.files.delete(d); this.fs.write(this.at(p), f.text ?? this.repo.blob(f.sha), f.mode === EXEC); }
  erase(p, keep) { this.fs.files.delete(this.at(p)); const cwd = keep || ''; let d = parent(this.at(p)); while (d.length > this.root.length && this.fs.dirs.has(d) && !this.fs.list(d).length && d !== cwd) { this.fs.dirs.delete(d); d = parent(d); } }
  onDisk() { const out = [], skip = [...this.fs.repos.keys()].map(parent).filter((d) => d !== this.root && d.startsWith(`${this.root}/`)), git = `${this.root}/.git`; for (const f of this.fs.under(this.root)) if (f !== git && !f.startsWith(`${git}/`) && !skip.some((d) => f.startsWith(`${d}/`)) && !this.repo.trees.some((t) => t !== this && t.root.startsWith(`${this.root}/`) && f.startsWith(`${t.root}/`))) out.push(f.slice(this.root.length + 1)); return out.sort(less); }

  /* .gitignore: the last rule that fits wins, and nothing below an ignored folder comes back. */
  rules(dir) { const p = dir ? `${dir}/.gitignore` : '.gitignore', f = this.fs.files.get(this.at(p)); return f ? readRules(f.text, dir, p) : []; }
  ignored(path, isDir = false, extra = null) {
    const parts = path.split('/'); let hit = null;
    for (let n = 1; n <= parts.length; n++) {
      const p = parts.slice(0, n).join('/'), folder = n < parts.length || isDir; hit = null; const lists = [extra || [], readRules(this.repo.exclude(), '', '.git/info/exclude')]; for (let k = 0; k < n; k++) lists.push(this.rules(parts.slice(0, k).join('/')));
      for (const rules of lists) for (const r of rules) if ((!r.folder || folder) && r.fits(p)) hit = r; if (hit && !hit.back) return hit;
    } return hit?.back ? { ...hit, no: true } : null;
  }
  isIgnored(path, isDir) { const h = this.ignored(path, isDir); return !!h && !h.no; }
}
function readRules(text, dir, file) {
  return text.split('\n').flatMap((raw, i) => {
    let l = raw.replace(/\r$/, '').replace(/(?<!\\)\s+$/, ''); if (!l || l.startsWith('#')) return []; const shown = l, back = l.startsWith('!'); if (back) l = l.slice(1); l = l.replace(/^\\([!#])/, '$1'); const folder = l.endsWith('/'); if (folder) l = l.slice(0, -1);
    const fixed = l.includes('/'), re = pattern(l.replace(/^\//, '').replace(/\/\*\*$/, '/**')), pre = dir ? `${dir}/` : ''; return [{ back, folder, file, line: i + 1, shown, fits: (p) => p.startsWith(pre) && re.test(fixed ? p.slice(pre.length) : p.slice(p.lastIndexOf('/') + 1)) }];
  });
}

/* ---- history ---- */
/* Commits that can be reached, newest first, as git walks them. cut: hashes whose history is left out. */
export function walk(repo, tips, { cut = [], first = false, parentsOf = null } = {}) {
  const out = [], away = new Set(), seen = new Set(), queue = [], time = (s) => repo.commit(s).committer.time; const ps = parentsOf || ((s) => { const p = repo.commit(s).parents; return first ? p.slice(0, 1) : p; });
  const drop = [...cut]; while (drop.length) { const s = drop.pop(); if (away.has(s)) continue; away.add(s); drop.push(...repo.commit(s).parents); }
  const add = (s) => { if (seen.has(s) || away.has(s)) return; seen.add(s); const t = time(s); let i = queue.length; while (i > 0 && queue[i - 1].t < t) i--; queue.splice(i, 0, { s, t }); }; for (const s of tips) add(s);
  while (queue.length) { const { s } = queue.shift(); out.push(s); for (const p of ps(s)) add(p); } return out;
}
export const reach = (repo, tips) => { const seen = new Set(), todo = [...tips]; while (todo.length) { const s = todo.pop(); if (!s || seen.has(s)) continue; seen.add(s); todo.push(...repo.commit(s).parents); } return seen; };
export const isAncestor = (repo, a, b) => reach(repo, [b]).has(a);
/* Children before parents, and one line of history at a time. */
export function topo(repo, list, parentsOf = (s) => repo.commit(s).parents) {
  const deg = new Map(list.map((s) => [s, 1])); for (const s of list) for (const p of parentsOf(s)) if (deg.has(p)) deg.set(p, deg.get(p) + 1); const stack = list.filter((s) => deg.get(s) === 1).reverse(), out = [];
  while (stack.length) { const s = stack.pop(); for (const p of parentsOf(s)) { if (!deg.get(p)) continue; deg.set(p, deg.get(p) - 1); if (deg.get(p) === 1) stack.push(p); } deg.set(s, 0); out.push(s); } return out;
}
/* The best common ancestors, newest first. */
/* Where a branch once left another one, also when that one was rewritten since: its reflog still knows. */
export function forkPoint(repo, ref, tip) { const log = repo.logs.get(ref) || [], l = [repo.ref(ref), ...[...log].reverse().map((e) => e.new), log[0]?.old].filter((s) => s && s !== ZERO && repo.objects.has(s)); return l.find((s) => isAncestor(repo, s, tip)) ?? null; }
export function mergeBases(repo, a, b) {
  const ra = reach(repo, [a]), rb = reach(repo, [b]), both = [...ra].filter((s) => rb.has(s)), best = both.filter((s) => !both.some((o) => o !== s && reach(repo, [o]).has(s))); return best.sort((x, y) => repo.commit(y).committer.time - repo.commit(x).committer.time);
}

/* ---- names for commits ---- */
const HEX = /^[0-9a-f]{4,40}$/i;
export const validRef = (n) => !!n && !/[\x00-\x20~^:?*[\\\x7f]|\.\.|@\{|\/\/|^\/|\/$|\.$|^@$|\.lock($|\/)|(^|\/)\./.test(n) && !n.startsWith('-');
/* The full name of a ref a person typed, or null. */
export function fullRef(repo, n) { for (const p of [n, `refs/${n}`, `refs/tags/${n}`, `refs/heads/${n}`, `refs/remotes/${n}`, `refs/remotes/${n}/HEAD`]) if (p.startsWith('refs/') && repo.refs.has(p)) return p; return null; }
export function upstream(repo, branch) { const r = repo.config.get(`branch.${branch}.remote`), m = repo.config.get(`branch.${branch}.merge`); if (!r || !m) return null; return r === '.' ? { remote: r, merge: m, ref: m, short: m.replace(/^refs\/heads\//, '') } : { remote: r, merge: m, ref: m.replace(/^refs\/heads\//, `refs/remotes/${r}/`), short: m.replace(/^refs\/heads\//, `${r}/`) }; }
/* ctx: { repo, tree, now }. Returns a hash, or null when nothing has that name. Throws when it is a name git complains about in its own way. */
export function rev(ctx, spec) {
  const { repo, tree } = ctx; let m; if (spec === ':') return null;
  if ((m = /^:\/(.+)$/s.exec(spec))) return search(repo, walk(repo, [...new Set([tree?.tip, ...repo.names().map((n) => repo.peel(repo.ref(n)))].filter(Boolean))]), m[1]);
  if ((m = /^:(?:([0-3]):)?(.+)$/s.exec(spec))) { const p = inTree(ctx, m[2]); if (m[1] > 0) return tree?.unmerged.get(p)?.[m[1]]?.sha ?? null; return tree?.index.get(p)?.sha ?? null; }
  if ((m = /^((?:[^:{]|\{[^}]*\})*):(.*)$/s.exec(spec))) { const c = rev(ctx, m[1] || 'HEAD'); if (!c) return null; const p = m[2] === '' || m[2] === '.' ? '' : /^\.\.?\//.test(m[2]) ? inTree(ctx, m[2]) : m[2].replace(/\/$/, ''); return p ? entry(repo, repo.treeOf(c), p)?.sha ?? null : repo.treeOf(c); }
  const s = /^(.*?)((?:\^\{[^}]*\}|\^\d*|~\d*)*)$/s.exec(spec); let sha = name(ctx, s[1]); if (!sha) return null;
  for (const op of s[2].match(/\^\{[^}]*\}|\^\d*|~\d*/g) || []) {
    if (op.startsWith('^{')) { const t = op.slice(2, -1); if (t === '' || t === 'commit') { sha = repo.peel(sha); if (t && repo.obj(sha).type !== 'commit') return null; } else if (t === 'tree') sha = repo.treeOf(sha); else if (t.startsWith('/')) sha = search(repo, walk(repo, [repo.peel(sha)]), t.slice(1)); else if (repo.obj(sha).type !== t && t !== 'object') return null; if (!sha) return null; continue; }
    sha = repo.peel(sha); if (repo.obj(sha).type !== 'commit') return null; const n = op.length > 1 ? Number(op.slice(1)) : 1; if (op[0] === '^') { if (n) sha = repo.commit(sha).parents[n - 1]; } else for (let k = 0; k < n && sha; k++) sha = repo.commit(sha).parents[0]; if (!sha) return null;
  } return sha;
}
const search = (repo, list, text) => { const re = new RegExp(text); return list.find((s) => re.test(repo.commit(s).message)) ?? null; };
export function entry(repo, tree, path) { let e = { mode: DIR, sha: tree }; for (const n of path.split('/')) { const o = repo.obj(e.sha); if (o.type !== 'tree') return null; e = o.data.find((x) => x.name === n); if (!e) return null; } return e; }
/* A path as typed, seen from the top of the working tree. */
export function inTree(ctx, p) { const full = resolve(ctx.cwd, p), { root } = ctx.tree; if (full !== root && !full.startsWith(`${root}/`)) throw fatal(`${p}: '${p}' is outside repository at '${root}'`); return full.slice(root.length + 1); }
function name(ctx, n) {
  const { repo, tree } = ctx, at = /^(.*)@\{(.*)\}$/s.exec(n); if (n === '@') n = 'HEAD';
  if (at) {
    const [, who, what] = at; if (/^(u|upstream|push)$/i.test(what)) { const b = who === '' || who === 'HEAD' || who === '@' ? tree?.branch : who; if (!b) throw fatal('HEAD does not point to a branch'); if (!repo.refs.has(`refs/heads/${b}`)) throw fatal(`no such branch: '${b}'`); const u = upstream(repo, b); if (!u) throw fatal(`no upstream configured for branch '${b}'`); return repo.ref(u.ref) ?? null; }
    if (/^-\d+$/.test(what)) { const b = lastBranch(tree, -Number(what)); return b ? name(ctx, b) : null; }
    const full = who === '' ? (tree?.branch ? `refs/heads/${tree.branch}` : 'HEAD') : who === 'HEAD' || who === '@' ? 'HEAD' : fullRef(repo, who), log = full === 'HEAD' ? tree?.log : repo.logs.get(full); if (!full) return null; if (!log?.length) throw fatal(`log for '${who || full.replace('refs/heads/', '')}' is empty`);
    if (/^\d+$/.test(what)) { const k = Number(what), now = full === 'HEAD' ? tree.tip : repo.ref(full); if (k < log.length) return k && log[log.length - k].old === ZERO ? now : log[log.length - 1 - k].new; if (k === log.length && log[0].old !== ZERO) return log[0].old; throw fatal(`log for '${who || full.replace('refs/heads/', '')}' only has ${log.length} entries`); }
    const t = when(what, ctx.now); if (t === null) return null; const e = [...log].reverse().find((x) => x.who.time <= t); return e ? e.new : log[0].old === ZERO ? log[0].new : log[0].old;
  }
  if (n === 'HEAD') return tree ? tree.tip : repo.ref(repo.head.ref) ?? null; if (tree?.marks.has(n)) return [tree.marks.get(n)].flat()[0].split('\t')[0]; const full = fullRef(repo, n); if (full) return repo.ref(full) ?? null;
  const d = /-(\d+)-g([0-9a-f]{4,40})$/.exec(n), h = d ? d[2] : n; if (!HEX.test(h)) return null; const low = h.toLowerCase(); if (repo.objects.has(low)) return low; const hits = [...repo.objects.keys()].filter((s) => s.startsWith(low)); if (hits.length === 1) return hits[0]; const c = hits.filter((s) => repo.obj(s).type === 'commit'); if (c.length === 1) return c[0];
  if (hits.length > 1) throw new Stop(`error: short object ID ${h} is ambiguous\nhint: The candidates are:\n${hits.sort((x, y) => less(repo.obj(x).type, repo.obj(y).type) || less(x, y)).map((x) => { const o = repo.obj(x); return `hint:   ${repo.short(x)} ${o.type}${o.type === 'commit' ? ` ${date(o.data.committer.time, 'short')} - ${o.data.message.split('\n')[0]}` : ''}\n`; }).join('')}fatal: ambiguous argument '${n}': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'\n`, 128); return null;
}
/* The branch we were on n switches ago. */
export function lastBranch(tree, n) { const l = tree?.log || []; for (let i = l.length - 1; i >= 0; i--) { const m = /^checkout: moving from (\S+) to /.exec(l[i].msg); if (m && --n === 0) return m[1]; } return null; }
export const unknown = (n) => (/^[^:]+:/.test(n) && !n.startsWith(':') ? fatal(`invalid object name '${n.slice(0, n.indexOf(':'))}'.`) : fatal(`ambiguous argument '${n}': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'`));
export const mustRev = (ctx, spec) => { const s = rev(ctx, spec); if (!s) throw unknown(spec); return s; };
/* The commit behind a name; say is the message when there is none, also when the name stands for a folder or a file. */
export function commitOr(ctx, spec, say, none = say) { const s = rev(ctx, spec); if (!s) throw fatal(none); const c = ctx.repo.peel(s), { type } = ctx.repo.obj(c); if (type !== 'commit') throw new Stop(`error: object ${c} is a ${type}, not a commit\nfatal: ${say}\n`, 128); return c; }
export const validBranch = (n) => validRef(n) && n !== 'HEAD';
export const mustCommit = (ctx, spec) => { const s = ctx.repo.peel(mustRev(ctx, spec)); if (ctx.repo.obj(s).type !== 'commit') throw error(`object ${s} is a ${ctx.repo.obj(s).type}, not a commit`, 128); return s; };
