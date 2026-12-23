/* Merging two versions of a whole folder tree against their common ancestor. */
import { binary, merge3 } from './text.js';
import { less, mergeBases } from './repo.js';
import { differ } from './show.js';

const up = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''), same = (a, b) => !!a && !!b && a.sha === b.sha && a.mode === b.mode;
/* base, ours, theirs: files by path. names: how the two sides and the ancestor are called. depth: how deep we are in ancestors of ancestors.
   Returns { files: what is settled, open: path -> { 1, 2, 3 } for what is not, work: path -> { mode, text } to look at, notes: what to say, told: the same as [path, text] }. */
export function join(repo, base, ours, theirs, { names = ['HEAD', 'base', 'theirs'], style = 'merge', favor = '', rare = true, depth = 0, dirs = true } = {}) {
  const S = [null, ours, theirs], who = [null, names[0], names[2]], notes = [], say = (p, t) => notes.push([p, t]), items = new Map(), item = (p) => { if (!items.has(p)) items.set(p, { names: [p, p, p], stage: [undefined, undefined, undefined], stuck: false }); return items.get(p); };
  [base, ours, theirs].forEach((m, k) => { for (const [p, f] of m) item(p).stage[k] = f; });

  /* What each side renamed. Files the other side left alone matter only for moved folders. */
  const gone = [null, new Set(), new Set()], folders = (m) => { const s = new Set(['']); for (const p of m.keys()) for (let d = up(p); d; d = up(d)) s.add(d); return s; }, had = folders(base), has = [null, folders(ours), folders(theirs)]; for (const k of [1, 2]) for (const d of had) if (d && !has[k].has(d)) gone[k].add(d);
  const news = (k, d) => [...S[k].keys()].some((p) => up(p) === d && !base.has(p)), moving = [null, new Set(), new Set()]; for (const k of [1, 2]) for (const d of gone[k]) if (dirs && (news(3 - k, d) || [...S[3 - k].keys()].some((p) => p.startsWith(`${d}/`) && !base.has(p)))) moving[k].add(d);
  const pairs = [null, 1, 2].map((k) => (k ? differ(repo, base, S[k], { wanted: (p) => !same(base.get(p), S[3 - k].get(p)) || [...moving[k]].some((d) => p.startsWith(`${d}/`)) }).filter((c) => c.status === 'R') : null)), to = [null, 1, 2].map((k) => (k ? new Map(pairs[k].map((c) => [c.from, c.path])) : null));

  /* Moved folders: when one side moved a whole folder, new files of the other side in the old folder belong into the new one. */
  const moved = [null, new Map(), new Map()]; if (dirs) for (const k of [1, 2]) {
    const votes = new Map(); for (const [a, b] of to[k]) { let x = up(a), y = up(b), first = true, sx = '', sy = ''; for (;;) { if (!first && sx !== sy) break; if (x === y) break; if (gone[k].has(x)) { if (!votes.has(x)) votes.set(x, new Map()); votes.get(x).set(y, (votes.get(x).get(y) || 0) + 1); } if (!x || !y) break; sx = x.slice(x.lastIndexOf('/') + 1); sy = y.slice(y.lastIndexOf('/') + 1); x = up(x); y = up(y); first = false; } }
    for (const [d, v] of votes) { const l = [...v].sort((p, q) => q[1] - p[1]); if (l.length > 1 && l[0][1] === l[1][1]) { if (news(3 - k, d)) say(d, `CONFLICT (directory rename split): Unclear where to rename ${d} to; it was renamed to multiple other directories, with no destination getting a majority of the files.\n`); } else moved[k].set(d, l[0][0]); }
  } for (const d of [...moved[1].keys()]) if (moved[2].has(d)) { moved[1].delete(d); moved[2].delete(d); }
  const reroute = (p, k) => { for (let d = up(p); d; d = up(d)) { const t = moved[k].get(d); if (t !== undefined) { if (moved[3 - k].has(t)) return null; return (t ? `${t}/` : '') + p.slice(d.length + 1); } } return null; };
  for (const k of [1, 2]) if (moved[k].size) { const o = 3 - k, olds = new Map([...to[o]].map(([a, b]) => [b, a])), wantedBy = new Map(); for (const p of S[o].keys()) if (!base.has(p)) { const n = reroute(p, k); if (n) wantedBy.set(n, (wantedBy.get(n) || 0) + 1); } for (const p of [...S[o].keys()]) { if (base.has(p)) continue; const n = reroute(p, k); if (!n || n === p || wantedBy.get(n) > 1 || S[1].has(n) || S[2].has(n)) continue; const it = items.get(p), f = it.stage[o]; it.stage[o] = undefined; const x = item(n); x.stage[o] = f; x.stuck = true; const old = olds.get(p); if (old !== undefined) { to[o].set(old, n); say(n, `CONFLICT (file location): ${old} renamed to ${p} in ${who[o]}, inside a directory that was renamed in ${who[k]}, suggesting it should perhaps be moved to ${n}.\n`); } else say(n, `CONFLICT (file location): ${p} added in ${who[o]} inside a directory that was renamed in ${who[k]}, suggesting it should perhaps be moved to ${n}.\n`); } }

  /* Contents of one file from three versions. */
  const blob = (f) => (f ? repo.blob(f.sha) : ''), content = (p, o, a, b, n, extra) => {
    const mode = a.mode === b.mode || a.mode === o?.mode ? b.mode : a.mode; let clean = a.mode === b.mode || a.mode === o?.mode || b.mode === o?.mode; if (a.sha === b.sha || a.sha === o?.sha) return { f: { mode, sha: b.sha }, clean }; if (b.sha === o?.sha) return { f: { mode, sha: a.sha }, clean };
    const A = blob(a), B = blob(b), O = blob(o), label = n[0] === n[1] && n[1] === n[2] ? names : [`${names[0]}:${n[1]}`, `${names[1]}:${n[0]}`, `${names[2]}:${n[2]}`]; if (binary(A) || binary(B) || binary(O)) { if (favor === 'ours' || favor === 'theirs') return { f: { mode, sha: favor === 'ours' ? a.sha : b.sha }, clean }; say(p, `warning: Cannot merge binary files: ${p} (${label[0]} vs. ${label[2]})\n`); say(p, `Auto-merging ${p}\n`); return { f: depth ? o || a : { mode, sha: a.sha }, clean: false, bin: true }; }
    const m = merge3(O, A, B, { names: [label[0], label[1], label[2]], style, favor: depth ? '' : favor, rare, size: 7 + extra }); say(p, `Auto-merging ${p}\n`); if (m.conflicts) clean = false; return { f: { mode, sha: repo.put('blob', m.text) }, clean };
  };

  /* Renamed files bring their history to the new name. */
  const drop = (p, k) => { const i = items.get(p); if (i) i.stage[k] = undefined; }; const olds = [...new Set([...to[1].keys(), ...to[2].keys()])].sort(less);
  for (const old of olds) {
    const a = to[1].get(old), b = to[2].get(old), src = items.get(old), O = base.get(old); if (a !== undefined && b !== undefined) {
      if (a === b) { const x = item(a); x.stage[0] = O; x.names[0] = old; drop(old, 0); continue; } const X = item(a), Y = item(b), m = content(a, O, X.stage[1], Y.stage[2], [old, a, b], 1 + 2 * depth); X.stage[1] = m.f; Y.stage[2] = m.f; X.stuck = Y.stuck = true; src.stuck = true; src.half = true; say(old, `CONFLICT (rename/rename): ${old} renamed to ${a} in ${who[1]} and to ${b} in ${who[2]}.\n`); if (depth) { X.stage[0] = X.stage[2] = undefined; } continue;
    }
    const k = a !== undefined ? 1 : 2, o = 3 - k, now = k === 1 ? a : b, x = item(now), left = src.stage[o], hit = x.stage[o] !== undefined && !(base.has(now) && same(base.get(now), x.stage[o]) && false);
    if (!left && hit) { say(now, `CONFLICT (rename/delete): ${old} renamed to ${now} in ${who[k]}, but deleted in ${who[o]}.\n`); x.stuck = true; x.stage[0] = undefined; drop(old, 0); }
    else if (hit) { const v = [O, null, null], n = [old, old, old]; v[k] = x.stage[k]; v[o] = left; n[k] = now; const m = content(old, v[0], v[1], v[2], n, 1 + 2 * depth); x.stage[k] = m.f; if (!m.clean) say(now, `CONFLICT (rename involved in collision): rename of ${old} -> ${now} has content conflicts AND collides with another path; this may result in nested conflict markers.\n`); if (!base.has(now)) x.stage[0] = undefined; drop(old, 0); drop(old, o); }
    else if (!left) { say(now, `CONFLICT (rename/delete): ${old} renamed to ${now} in ${who[k]}, but deleted in ${who[o]}.\n`); x.stage[0] = O; x.names[0] = old; x.stuck = true; drop(old, 0); } else { x.stage[0] = O; x.stage[o] = left; x.names[0] = x.names[o] = old; drop(old, 0); drop(old, o); }
  }

  /* Path by path. */
  const files = new Map(), open = new Map(), work = new Map(), done = [];
  for (const [p, it] of [...items].sort((x, y) => less(x[0], y[0]))) {
    const [o, a, b] = it.stage; let f = null, clean = !it.stuck; if (!o && !a && !b) continue; if (it.half) { open.set(p, { 1: o }); continue; }
    if (a && b) { if (same(a, b)) f = a; else if (same(a, o)) f = b; else if (same(b, o)) f = a; else { const m = content(p, o, a, b, it.names, 2 * depth); f = m.f; if (!m.clean) { clean = false; say(p, `CONFLICT (${o ? 'content' : 'add/add'}): Merge conflict in ${p}\n`); } } }
    else if (o && (a || b)) { const k = a ? 1 : 2, x = it.stage[k]; if (same(x, o) && !it.stuck) f = null; else { f = depth ? o : x; clean = false; if (!(it.stuck && same(x, o))) say(p, `CONFLICT (modify/delete): ${p} deleted in ${who[3 - k]} and modified in ${who[k]}.  Version ${who[k]} of ${p} left in tree.\n`); } } else if (a || b) f = a || b; done.push({ p, f, clean, stage: { 1: o, 2: a, 3: b } });
  }
  /* A file where the other side has a folder steps aside. */
  const roots = new Set(); for (const d of done) if (d.f) for (let x = up(d.p); x; x = up(x)) roots.add(x); for (const d of done) if (d.f && roots.has(d.p)) { const k = d.stage[2] ? 1 : 2; let n = `${d.p}~${who[k].replace(/\//g, '_')}`; for (let i = 0; items.has(n); i++) n = `${d.p}~${who[k].replace(/\//g, '_')}_${i}`; say(n, `CONFLICT (file/directory): directory in the way of ${d.p} from ${who[k]}; moving it to ${n} instead.\n`); d.p = n; d.clean = false; }
  for (const d of done.sort((x, y) => less(x.p, y.p))) { if (d.clean || depth) { if (d.f) files.set(d.p, d.f); if (d.clean) continue; } const u = {}; for (const k of [1, 2, 3]) if (d.stage[k]) u[k] = d.stage[k]; open.set(d.p, u); if (d.f) work.set(d.p, { mode: d.f.mode, text: repo.blob(d.f.sha) }); }
  notes.sort((x, y) => less(x[0], y[0])); return { files: new Map([...files].sort((x, y) => less(x[0], y[0]))), open, work, notes: notes.map((n) => n[1]).join(''), told: notes };
}
/* The files of the common ancestor. With several ancestors they are merged first, as git does. */
export function ancestor(repo, bases, opts = {}, depth = 0) {
  if (!bases.length) return { files: new Map(), name: 'empty tree' }; if (bases.length === 1) return { files: repo.filesOf(bases[0]), name: repo.short(bases[0]) };
  const list = [...bases].reverse(); let files = repo.filesOf(list[0]), tips = [list[0]]; for (const s of list.slice(1)) { const below = [...new Set(tips.flatMap((t) => mergeBases(repo, t, s)))].filter((x, i, a) => !a.some((y) => y !== x && mergeBases(repo, x, y)[0] === x)), o = ancestor(repo, below, opts, depth + 1); files = join(repo, o.files, files, repo.filesOf(s), { ...opts, names: ['Temporary merge branch 1', o.name, 'Temporary merge branch 2'], depth: depth + 1 }).files; tips = [...tips, s]; } return { files, name: 'merged common ancestors' };
}
