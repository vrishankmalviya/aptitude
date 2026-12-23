/* What there is to see in a terminal: the prompt, the commits with their branches, the files that changed, the server. */
import { ago } from './text.js';
import { reach, topo, walk } from './repo.js';
import { state, subject } from './show.js';

const SERVER = /^(?:https?:\/\/(?:[^@/]*@)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])(.*?)(?:\.git)?\/?$/;
const place = (s) => { const { cwd, user } = s.shell, home = `/home/${user}`; return cwd === home ? '~' : cwd.startsWith(`${home}/`) ? `~${cwd.slice(home.length)}` : cwd; };
/* What is going on: merging, rebasing and so on. */
function busy(tree) {
  const { op, marks } = tree, n = tree.unmerged.size, rest = n ? `, ${n} ${n === 1 ? 'file' : 'files'} in conflict` : '';
  if (op?.kind === 'rebase') { const done = op.done.length, all = done + op.todo.length; return { short: `REBASE ${done}/${all}`, text: `Rebase in progress, step ${done} of ${all}${rest}` }; }
  if (marks.has('MERGE_HEAD')) return { short: 'MERGING', text: `Merge in progress${rest || ', commit to finish it'}` }; if (marks.has('CHERRY_PICK_HEAD') || op?.kind === 'cherry-pick') return { short: 'CHERRY-PICKING', text: `Cherry-pick in progress${rest}` };
  if (marks.has('REVERT_HEAD') || op?.kind === 'revert') return { short: 'REVERTING', text: `Revert in progress${rest}` }; if (tree.bisect) return { short: 'BISECTING', text: 'Bisect in progress' }; return n ? { short: '', text: `${n} ${n === 1 ? 'file' : 'files'} in conflict` } : null;
}
/* The prompt, with the branch and the state the way git's own prompt script writes them. */
export function prompt(s) {
  const at = s.world.find(s.shell.cwd), where = place(s); if (!at) return `${where} $`; if (!at.tree) return `${where} (${at.repo.bare ? 'BARE:' : 'GIT_DIR!'}${at.repo.bare ? at.repo.head.ref?.slice(11) : ''}) $`;
  const { repo, tree } = at, b = busy(tree), on = tree.op?.kind === 'rebase' && tree.op.branch ? tree.op.branch : tree.branch ?? `(${tagAt(repo, tree.tip) || `${repo.short(tree.tip)}...`})`; return `${where} (${on}${b?.short ? `|${b.short}` : ''}) $`;
}
const tagAt = (repo, sha) => repo.names('refs/tags/').find((n) => repo.peel(repo.ref(n)) === sha)?.slice(10);

/* The commits in the order git log --graph has them, each in a lane. Lane 0 belongs to the main branch. */
export function lanes(repo, list, trunk) {
  const at = new Map(list.map((s, i) => [s, i])), top = list.find((s) => trunk.has(s)), wait = [null], col = new Map(), lines = [], free = () => { let k = 1; while (wait[k]) k++; return k; };
  for (const c of list) {
    const here = wait.flatMap((x, k) => (x === c ? [k] : [])), my = trunk.has(c) ? 0 : here.length ? Math.min(...here) : free(); for (const k of here) wait[k] = null; col.set(c, my);
    repo.commit(c).parents.forEach((p, i) => { let k; if (i === 0) k = my; else { const known = wait.indexOf(p); k = known >= 0 ? known : p === top && !wait[0] ? 0 : free(); } wait[k] = p; lines.push({ from: c, to: p, lane: k, side: i > 0, out: !at.has(p) }); });
  }
  return { col, lines, wide: Math.max(1, ...[...col.values()].map((c) => c + 1), ...lines.map((l) => l.lane + 1)) };
}
const chain = (repo, sha) => { const out = new Set(); while (sha && repo.has(sha) && !out.has(sha)) { out.add(sha); sha = repo.commit(sha).parents[0]; } return out; };
/* Commits no branch or tag leads to any more, as far as HEAD was on them lately. */
function lost(repo, tree, known, max) { const out = []; for (const e of [...tree.log].reverse().slice(0, 40)) for (const s of [e.old, e.new]) if (out.length < max && repo.objects.has(s) && !known.has(s) && !out.includes(s) && repo.obj(s).type === 'commit') out.push(s); return out; }

const WORD = { A: 'new', M: 'changed', D: 'deleted', R: 'renamed', C: 'copied', T: 'changed' };
export function scene(s, { limit = 40, left = 6 } = {}) {
  const { world } = s, { cwd } = s.shell, at = world.find(cwd), out = { prompt: prompt(s), place: place(s), user: s.shell.user, repo: null }; if (!at) { const files = world.fs.isDir(cwd) ? world.fs.list(cwd).filter((n) => !n.startsWith('.')) : []; return { ...out, files }; }
  const { repo, tree } = at, names = new Map(), add = (sha, l) => { if (!sha || !repo.objects.has(sha)) return; const c = repo.peel(sha); if (repo.obj(c).type !== 'commit') return; if (!names.has(c)) names.set(c, []); names.get(c).push(l); };
  const here = tree ? tree.branch : repo.head.ref?.slice(11); if (tree && tree.branch === null) add(tree.tip, { kind: 'head', name: 'HEAD' });
  for (const n of repo.names()) {
    if (n.startsWith('refs/heads/')) { const b = n.slice(11), other = repo.trees.find((t) => t !== tree && t.branch === b); add(repo.ref(n), { kind: 'branch', name: b, here: b === here, ...(other ? { note: `in ${other.root.split('/').pop()}` } : {}) }); } else if (n.startsWith('refs/remotes/')) { if (!n.endsWith('/HEAD')) add(repo.ref(n), { kind: 'remote', name: n.slice(13) }); }
    else if (n.startsWith('refs/tags/')) add(repo.ref(n), { kind: 'tag', name: n.slice(10) }); else if (n.startsWith('refs/bisect/')) add(repo.ref(n), { kind: 'mark', name: /^refs\/bisect\/(\w+)/.exec(n)[1] });
  }
  for (const l of names.values()) { const order = ['head', 'branch', 'remote', 'tag', 'mark']; l.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || !!b.here - !!a.here); }
  const tip = tree ? tree.tip : repo.ref(repo.head.ref), live = walk(repo, [...names.keys(), ...(tip && repo.has(tip) ? [tip] : [])]), known = new Set(live), gone = tree ? lost(repo, tree, known, left) : [], all = topo(repo, walk(repo, [...known, ...gone]));
  const main = ['main', 'master', 'trunk'].map((n) => repo.ref(`refs/heads/${n}`)).find((x) => x && repo.has(x)) || tip, trunk = main ? chain(repo, main) : new Set(), list = all.slice(0, limit), mine = tip ? reach(repo, [tip]) : new Set(), { col, lines, wide } = lanes(repo, list, trunk);
  out.commits = list.map((sha) => { const c = repo.commit(sha); return { sha, short: repo.short(sha), subject: subject(c.message) || '(no message)', by: c.author.name, ago: ago(world.now - c.author.time), names: names.get(sha) || [], col: col.get(sha), head: sha === tip, mine: mine.has(sha), lost: !known.has(sha) }; }); out.lines = lines; out.wide = wide; out.more = all.length - list.length;
  out.repo = { root: tree?.root || repo.dir, branch: tree ? tree.branch : null, bare: repo.bare, empty: !tip };
  if (tree) {
    const st = state({ repo, tree }), fight = new Set(st.unmerged.map((u) => u.path)); out.busy = busy(tree)?.text || '';
    out.folder = [...st.unmerged.map((u) => ({ path: u.path, word: 'conflict' })), ...st.changed.filter((c) => !fight.has(c.path)).map((c) => ({ path: c.path, word: WORD[c.status] })), ...st.untracked.map((p) => ({ path: p, word: 'new' }))]; out.staged = st.staged.map((c) => ({ path: c.path, word: WORD[c.status], from: c.from }));
    out.stash = (repo.logs.get('refs/stash') || []).map((e) => e.msg).reverse(); if (repo.ref('refs/stash') && !out.stash.length) out.stash = ['stash'];
  }
  out.servers = repo.remotes().map((name) => { const r = server(world, repo.config.get(`remote.${name}.url`)); return r && { name, branches: r.names('refs/heads/').map((n) => { const sha = r.ref(n), fresh = [...reach(r, [sha])].filter((x) => !repo.objects.has(x)).length; return { name: n.slice(11), short: r.short(sha), fresh, known: repo.ref(`refs/remotes/${name}/${n.slice(11)}`) === sha }; }) }; }).filter(Boolean);
  return out;
}
/* The repository on the server that belongs to an address. */
function server(world, url = '') { const web = SERVER.exec(url), { repos } = world.fs; if (web) return repos.get(`/srv/${web[1]}.git`) || repos.get(`/srv/${web[1]}`); return repos.get(url) || repos.get(`${url}/.git`) || null; }
