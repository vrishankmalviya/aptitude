/* What all git commands share: options, the person, paths, writing files, hooks and the editor. */
import { lines, pattern, wild } from './text.js';
import { Config, error, EXEC, fatal, FILE, hash, inTree, less, parent, plural, Repo, resolve, Stop, Tree, ZERO } from './repo.js';
import { differ, stat, state, statusLong, subject, summary, textOf, totals } from './show.js';

/* ---- options ---- */
/* spec: "m,message=+ a,all p,patch U=? depth=". = takes a value, =? may take one (only glued on), + can come more than once.
   Returns { rest: other words, after: words behind --, dash: was there a -- } and one field per option, by its long name. */
export function options(args, spec, { stopEarly = false } = {}) {
  const defs = spec.split(/\s+/).filter(Boolean).map((s) => { const m = /^([^=+]+)(=\??)?(\+)?$/.exec(s), names = m[1].split(','); return { names, key: names.at(-1), value: m[2], many: !!m[3] }; }), out = { rest: [], after: [], dash: false };
  const give = (d, v) => { if (d.many) (out[d.key] ||= []).push(v); else out[d.key] = v; }, bad = (t) => { throw new Stop(`error: ${t}\nThis terminal does not know every option of git. The lessons only use the ones it knows.\n`, 129); };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]; if (a === '--') { out.dash = true; out.after = args.slice(i + 1); break; } if (a === '-' || !a.startsWith('-')) { out.rest.push(a); if (stopEarly) { out.rest.push(...args.slice(i + 1)); break; } continue; }
    if (a.startsWith('--')) {
      const [, n, v] = /^--([^=]*)(?:=(.*))?$/s.exec(a); let d = defs.find((x) => x.names.some((y) => y.length > 1 && y === n)), no = false; if (!d && n.startsWith('no-')) { d = defs.find((x) => x.names.includes(n.slice(3))); no = !!d; } if (!d) { const c = defs.filter((x) => x.names.some((y) => y.length > 1 && y.startsWith(n))); if (c.length === 1) [d] = c; else if (c.length > 1) bad(`ambiguous option: ${n} (could be --${c[0].key} or --${c[1].key})`); }
      if (!d) bad(`unknown option \`${n}'`); if (no) out[d.key] = false; else if (d.value === '=') { const x = v ?? args[++i]; if (x === undefined) bad(`option \`${n}' requires a value`); give(d, x); } else give(d, d.value ? v ?? true : true); continue;
    }
    if (/^-\d+$/.test(a)) { const d = defs.find((x) => x.names.includes('#')); if (d) { give(d, a.slice(1)); continue; } }
    for (let k = 1; k < a.length; k++) { const d = defs.find((x) => x.names.includes(a[k])); if (!d) bad(`unknown switch \`${a[k]}'`); if (d.value === '=') { const x = a.slice(k + 1) || args[++i]; if (x === undefined) bad(`switch \`${a[k]}' requires a value`); give(d, x); break; } if (d.value === '=?') { give(d, a.slice(k + 1) || true); break; } give(d, true); }
  } return out;
}

/* ---- one call of git ---- */
export class Call {
  constructor(sh, io, over = []) { this.sh = sh; this.io = io; this.world = sh.world; this.over = over; this.cwd = sh.cwd; const at = this.world.find(this.cwd); this.repo = at?.repo || null; this.tree = at?.tree || null; }
  get now() { return this.world.now; }
  get fs() { return this.world.fs; }
  out(t) { this.io.out(t); }
  err(t) { this.io.err(t); }
  hint(...l) { this.err(l.map((x) => `hint: ${x}\n`).join('')); }
  need(tree = true) { if (!this.repo) throw fatal('not a git repository (or any of the parent directories): .git'); if (tree && !this.tree) throw fatal('this operation must be run in a work tree'); if (tree && this.fs.files.has(`${this.tree.gitdir}/index.lock`)) this.locked = true; return this; }
  /* Another git command as a part of this one: no time passes, and it says what it always says. */
  call(name, args, more = {}) { return this.world.tools.part(this, name, args, more); }
  async quietly(name, args) { const { io } = this; this.io = { ...io, out: () => {} }; try { return await this.call(name, args); } finally { this.io = io; } }
  /* Who does it, also when nobody has said so yet: fetching and cloning do not ask. */
  whoQuiet() { return { name: this.conf('user.name') || this.sh.user, email: this.conf('user.email') || `${this.sh.user}@desk`, time: this.now }; }
  /* Before anything is written to the index. */
  lock() { if (this.fs.files.has(`${this.tree.gitdir}/index.lock`)) throw fatal(`Unable to create '${this.tree.gitdir}/index.lock': File exists.\n\nAnother git process seems to be running in this repository, e.g.\nan editor opened by 'git commit'. Please make sure all processes\nare terminated then try again. If it still fails, a git process\nmay have crashed in this repository earlier:\nremove the file manually to continue.`); }
  get globalPath() { return `${this.sh.home}/.gitconfig`; }
  global() { return new Config(this.fs.files.get(this.globalPath)?.text || ''); }
  conf(key) { for (let i = this.over.length - 1; i >= 0; i--) if (this.over[i][0].toLowerCase() === key.toLowerCase()) return this.over[i][1]; return this.repo?.config.get(key) ?? this.global().get(key); }
  flag(key, none = false) { const v = this.conf(key); return v === undefined ? none : /^(true|yes|on|1)$/i.test(v); }
  who(kind = 'Committer') {
    const K = kind.toUpperCase(), name = this.sh.get(`GIT_${K}_NAME`) ?? this.conf('user.name'), email = this.sh.get(`GIT_${K}_EMAIL`) ?? this.conf('user.email');
    if (!email) { this.err(`${kind} identity unknown\n\n*** Please tell me who you are.\n\nRun\n\n  git config --global user.email "you@example.com"\n  git config --global user.name "Your Name"\n\nto set your account's default identity.\nOmit --global to set the identity only in this repository.\n\n`); throw fatal(`unable to auto-detect email address (got '${this.sh.user}@desk.(none)')`); } if (!name) { this.err(`${kind} identity unknown\n\n*** Please tell me who you are.\n\nRun\n\n  git config --global user.email "you@example.com"\n  git config --global user.name "Your Name"\n\nto set your account's default identity.\nOmit --global to set the identity only in this repository.\n\n`); throw fatal(`empty ident name (for <${email}>) not allowed`); }
    return { name, email, time: this.now };
  }

  /* ---- paths ---- */
  /* How a path from the top looks from here. */
  rel(p) { if (!this.tree || this.cwd === this.tree.root) return p; const here = this.cwd.slice(this.tree.root.length + 1).split('/'), to = p.split('/'); let k = 0; while (k < here.length && k < to.length - (p.endsWith('/') ? 1 : 0) && here[k] === to[k]) k++; return [...here.slice(k).map(() => '..'), ...to.slice(k)].join('/') || './'; }
  /* A test for the paths a person named. used counts which of them were found. */
  spec(args) {
    if (!args.length) return Object.assign(() => true, { all: true, unused: () => [] }); const list = args.map((raw) => { let a = raw, not = false, top = false, m; if (a === ':') { a = ''; top = true; } else if ((m = /^:\(([^)]*)\)(.*)$/.exec(a))) { not = m[1].includes('exclude'); top = m[1].includes('top'); a = m[2]; } else if ((m = /^:([!^/]+)(.*)$/.exec(a))) { not = /[!^]/.test(m[1]); top = m[1].includes('/'); a = m[2]; } else if (/^:./.test(a)) a = a.slice(1); const p = top ? a : inTree(this, a || '.'), w = wild(a); return { raw, not, hit: false, fits: (x) => p === '' || x === p || x.startsWith(`${p.replace(/\/$/, '')}/`) || (w && pattern(p, true).test(x)) }; }), yes = list.filter((l) => !l.not), no = list.filter((l) => l.not);
    return Object.assign((x) => { let ok = !yes.length; for (const l of yes) if (l.fits(x)) { ok = true; l.hit = true; } return ok && !no.some((l) => l.fits(x)); }, { all: false, unused: () => yes.filter((l) => !l.hit).map((l) => l.raw) });
  }

  /* ---- people and programs ---- */
  /* Opens the editor on a file. Returns the text it leaves behind. */
  async edit(name, text) { const { env } = this.sh, by = (name.endsWith('git-rebase-todo') && env.get('GIT_SEQUENCE_EDITOR')) || env.get('GIT_EDITOR'); if (by === 'true' || by === ':') return text; const t = await this.sh.host.edit?.(name, text); return typeof t === 'string' ? t : text; }
  /* Runs a hook when there is one. False when it said no. */
  async hook(name, args = [], input = null) {
    const h = this.repo.hook(name); if (!h) return true; if (!h.x) { if (this.flag('advice.ignoredHook', true)) this.hint(`The '${this.rel_(h.path)}' hook was ignored because it's not set as executable.`, 'You can disable this warning with `git config advice.ignoredHook false`.'); return true; }
    const { sh } = this, was = sh.cwd; sh.cwd = this.tree?.root || this.repo.dir; sh.inner++; try { return (await sh.script(h.text, args, { ...this.io, out: this.io.err, in: input }, h.path)) === 0; } finally { sh.inner--; sh.cwd = was; }
  }
  rel_(p) { return this.tree && p.startsWith(`${this.tree.root}/`) ? p.slice(this.tree.root.length + 1) : p; }

  /* ---- the working tree ---- */
  /* Puts what is on disk into the index. */
  stage(p) { const w = this.tree.work(p); if (!w) { this.tree.stage(p, null); return; } this.tree.stage(p, { mode: w.mode, sha: this.repo.put('blob', w.text) }); }
  /* Goes from one list of files to another and keeps local changes that are not in the way. Throws when they are. why: 'checkout', 'merge'. */
  moveTo(from, to, why, { force = false, dry = false } = {}) {
    const { tree } = this, dirty = [], fresh = [], todo = []; const names = new Set([...from.keys(), ...to.keys(), ...(force ? tree.index.keys() : [])]), same = (a, b) => (!a && !b) || (a && b && a.mode === b.mode && a.sha === b.sha);
    for (const p of [...names].sort()) {
      const a = from.get(p), b = to.get(p), i = tree.index.get(p), w = tree.work(p); if (force) { if (b ? !same(i, b) || !tree.clean(p) : i || a) todo.push([p, b]); continue; } if (same(a, b)) continue;
      if (same(i, b)) { if (!b && i === undefined && w && a) continue; continue; } if (!same(i, a)) { if (!i && w && b && !a) fresh.push(p); else dirty.push(p); continue; } if (i && w && !tree.clean(p)) { dirty.push(p); continue; } if (!i && w && b && !tree.isIgnored(p)) { fresh.push(p); continue; }
      if (b && this.fs.isDir(tree.at(p)) && tree.onDisk().some((f) => f.startsWith(`${p}/`) && !tree.tracked(f))) { fresh.push(p); continue; } todo.push([p, b]);
    }
    if (dirty.length || fresh.length) {
      const list = (l) => l.map((p) => `\t${p}\n`).join(''), what = why === 'merge' ? 'merge' : 'checkout', before = why === 'merge' ? 'merge' : 'switch branches'; let t = ''; if (dirty.length) t += `error: Your local changes to the following files would be overwritten by ${what}:\n${list(dirty)}Please commit your changes or stash them before you ${before}.\n`;
      if (fresh.length) t += `error: The following untracked working tree files would be overwritten by ${what}:\n${list(fresh)}Please move or remove them before you ${before}.\n`; throw new Stop(`${t}Aborting\n`, 1);
    }
    if (dry) return; for (const [p, b] of todo) if (!b) { tree.erase(p, this.cwd); tree.stage(p, null); } for (const [p, b] of todo) if (b) { tree.write(p, b); tree.stage(p, b); }
  }
  /* Everything as in this commit. */
  hard(sha) { const to = this.repo.filesOf(sha); for (const p of this.tree.unmerged.keys()) if (!to.has(p)) this.tree.erase(p, this.cwd); this.moveTo(new Map(), to, '', { force: true }); this.tree.unmerged.clear(); this.tree.index = new Map([...to].map(([p, f]) => [p, { ...f }])); this.tree.touched = true; }
  /* Conflicts and staged changes go, changes that were never staged stay ("reset --merge"). */
  back(sha, named = sha, after = '') {
    const { repo, tree } = this, to = repo.filesOf(sha), todo = []; const stop = (t) => { throw new Stop(`error: ${t}\nfatal: Could not reset index file to revision '${named}'.\n${after}`, 128); };
    for (const p of [...new Set([...tree.index.keys(), ...tree.unmerged.keys(), ...to.keys()])].sort(less)) {
      const f = to.get(p), i = tree.index.get(p); if (tree.unmerged.has(p)) { todo.push(p); continue; } if (i?.sha === f?.sha && i?.mode === f?.mode) continue;
      if (tree.work(p)) { if (i ? !tree.clean(p) : !tree.ignored?.(p)) stop(i ? `Entry '${p}' not uptodate. Cannot merge.` : `Untracked working tree file '${p}' would be overwritten by merge.`); } todo.push(p);
    }
    for (const p of todo) { const f = to.get(p); if (f) { tree.write(p, f); tree.stage(p, { ...f }); } else { tree.erase(p, this.cwd); tree.stage(p, null); } }
  }
  /* Forgets the marks of a merge, a cherry-pick or a revert. */
  forget() { const { tree } = this; for (const k of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'MERGE_MODE', 'AUTO_MERGE']) tree.marks.delete(k); tree.message = null; tree.squash = null; }
  /* The same, and the list of what was still to do. */
  settle() { this.forget(); const { tree } = this; if (tree.op && tree.op.kind !== 'rebase') tree.op = null; }
  unmergedStop(doing) { throw new Stop(`${[...this.tree.unmerged.keys()].sort().map((p) => `U\t${p}\n`).join('')}error: ${doing} is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.\n`, 128); }
  headAt(sha = this.tree.tip) { return `HEAD is now at ${this.repo.short(sha)} ${subject(this.repo.commit(sha).message)}\n`; }

  /* ---- commits ---- */
  /* One commit object. */
  record({ tree, parents, message, author = null }) { return this.repo.put('commit', { tree, parents, author: author || this.who('Author'), committer: this.who(), message }); }
  /* "[main 1a2b3c4] Add fees" and what it changed. */
  report(sha, { date = false, first = false } = {}) {
    const { repo, tree } = this, c = repo.commit(sha), a = c.author, m = c.committer; let out = `[${tree.branch ?? 'detached HEAD'}${first ? ' (root-commit)' : ''} ${repo.short(sha)}] ${subject(c.message)}\n`; if (a.name !== m.name || a.email !== m.email) out += ` Author: ${a.name} <${a.email}>\n`; if (date) out += ` Date: ${this.date(a.time)}\n`;
    if (c.parents.length < 2) { const l = differ(repo, repo.filesOf(c.parents[0]), repo.filesOf(sha)); out += totals(repo, l) + summary(l); } return out;
  }
  date(t) { const d = new Date(t * 1000).toUTCString(); const [, day, num, mon, year, time] = /^(\w+), (\d+) (\w+) (\d+) (\S+)/.exec(d); return `${day} ${mon} ${Number(num)} ${time} ${year} +0000`; }
  /* The comment block under a commit message in the editor. first: lines above it. author: shown when it is not the person at the keyboard; when: shown when the date is an old one. */
  template({ amend = false, first = [], author = null, when = null } = {}) {
    const s = state(this), l = statusLong(this, amend ? this.amended(s) : s, { rel: (p) => this.rel(p), amend, template: true }); while (/^(no changes added|nothing added|nothing to commit|No changes)/.test(l.at(-1) || '')) l.pop(); const me = this.who(), who = [...(author && (author.name !== me.name || author.email !== me.email) ? [`# Author:    ${author.name} <${author.email}>`] : []), ...(when !== null ? [`# Date:      ${this.date(when)}`] : [])];
    return `${[...first, "# Please enter the commit message for your changes. Lines starting", "# with '#' will be ignored, and an empty message aborts the commit.", ...(who.length ? ['#', ...who] : []), '#', ...l.map((x) => (x ? (x.startsWith('\t') ? `#${x}` : `# ${x}`) : '#')).filter((x) => !/^# {3}\(/.test(x))].join('\n')}\n`;
  }
  amended(s) { const { repo, tree } = this, p = repo.commit(tree.tip).parents[0]; return { ...s, staged: differ(repo, repo.filesOf(p), new Map([...tree.sorted()].filter(([, f]) => !f.intent))) }; }
  statusText(opts = {}) { const s = state(this, opts); return `${statusLong(this, opts.amend ? this.amended(s) : s, { rel: (p) => this.rel(p), ...opts }).join('\n')}\n`; }
}
/* A message as git stores it: no comments, no blank lines too many. */
export function cleanMessage(t, comments = true) { const l = t.replace(/^# -+ >8 -+\n[\s\S]*$/m, '').split('\n').filter((x) => !comments || !x.startsWith('#')).map((x) => x.trimEnd()), out = []; for (const x of l) { if (!x && (!out.length || !out.at(-1))) continue; out.push(x); } while (out.length && !out.at(-1)) out.pop(); return out.length ? `${out.join('\n')}\n` : ''; }
export { Config, EXEC, FILE, Repo, Stop, Tree, ZERO, differ, error, fatal, hash, lines, parent, plural, resolve, stat, subject, summary, textOf, totals };
