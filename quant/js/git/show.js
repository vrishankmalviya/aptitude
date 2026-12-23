/* How git shows things: patches, stat bars, log entries, the graph, status. Everything here returns text. */
import { binary, bytes, changes, date, hunkHead, hunks, likeness, lines, row } from './text.js';
import { base, EXEC, FILE, hash, less, plural, reach, upstream, ZERO } from './repo.js';

const short7 = (repo, s) => (!s || s === ZERO ? '0000000' : repo.short(s));
export const textOf = (repo, f) => (f ? f.text ?? repo.blob(f.sha) : ''), shaOf = (f) => (f ? f.sha ?? (f.sha = hash('blob', f.text)) : ZERO);
/* Names with unusual letters are shown in quotes, as git does. */
export const quote = (p, spaces = false) => { if (!/[\x00-\x1f"\\\x7f-\uffff]/.test(p)) return spaces && p.includes(' ') ? `"${p}"` : p; let out = ''; for (const b of bytes(p)) out += b === 34 || b === 92 ? `\\${String.fromCharCode(b)}` : b === 9 ? '\\t' : b === 10 ? '\\n' : b < 32 || b > 126 ? `\\${b.toString(8).padStart(3, '0')}` : String.fromCharCode(b); return `"${out}"`; };

/* ---- what differs between two lists of files ---- */
/* Entries: { path, from, status: A M D R T U, a, b, score }. a and b are { mode, sha } or { mode, text }. */
export function differ(repo, a, b, { renames = true, limit = 30000, emptyToo = true, wanted = null } = {}) {
  const out = []; for (const p of [...new Set([...a.keys(), ...b.keys()])].sort(less)) { const x = a.get(p), y = b.get(p); if (x && y && x.mode === y.mode && shaOf(x) === shaOf(y)) continue; out.push({ path: p, status: !x ? 'A' : !y ? 'D' : 'M', a: x, b: y }); }
  return renames ? pairUp(repo, out, limit, emptyToo, wanted) : out;
}
/* Finds files that only got a new name: first the identical ones, then those that are alike enough. */
/* wanted: the old names worth a closer look, when only some matter (a merge skips the others). */
function pairUp(repo, list, limit, emptyToo, wanted) {
  const gone = list.filter((c) => c.status === 'D' && (emptyToo || textOf(repo, c.a))), fresh = list.filter((c) => c.status === 'A' && (emptyToo || textOf(repo, c.b))); if (!gone.length || !fresh.length) return list; const used = new Set(), done = new Set();
  const take = (d, s, score) => { done.add(d); used.add(s); d.status = 'R'; d.from = s.path; d.a = s.a; d.score = score; };
  for (const d of fresh) { const same = gone.filter((s) => !used.has(s) && shaOf(s.a) === shaOf(d.b)), s = same.find((x) => base(x.path) === base(d.path)) || same[0]; if (s) take(d, s, 60000); }
  if (limit < 60000) {
    const left = () => [gone.filter((s) => !used.has(s) && (!wanted || wanted(s.path))), fresh.filter((d) => !done.has(d))], only = (l) => { const m = new Map(); for (const c of l) m.set(base(c.path), m.has(base(c.path)) ? null : c); return m; }, score = (s, d) => { const x = textOf(repo, s.a), y = textOf(repo, d.b), n = bytes(x).length, m = bytes(y).length; return Math.max(n, m) * (60000 - limit) < Math.abs(n - m) * 60000 ? 0 : likeness(x, y); };
    const [g, f] = left(), bg = only(g), bf = only(f); for (const s of g) { const n = base(s.path), d = bf.get(n); if (d && bg.get(n) === s) { const v = score(s, d); if (v >= limit + (60000 - limit) / 2) take(d, s, v); } }
    const [g2, f2] = left(), all = []; for (const d of f2) all.push(...g2.map((s) => ({ s, d, v: score(s, d), n: base(s.path) === base(d.path) ? 1 : 0 })).filter((x) => x.v >= limit).sort((x, y) => y.v - x.v || y.n - x.n).slice(0, 4)); for (const x of all.sort((p, q) => q.v - p.v || q.n - p.n)) if (!used.has(x.s) && !done.has(x.d)) take(x.d, x.s, x.v);
  }
  return list.filter((c) => !used.has(c));
}
const percent = (c) => Math.floor((c.score * 100) / 60000);

/* ---- patches ---- */
export function patch(repo, list, { context = 3, swap = false, funcs = true } = {}) {
  let out = ''; for (const c0 of list) {
    if (c0.status === 'U') { out += `* Unmerged path ${quote(c0.path)}\n`; continue; } const c = swap ? { path: c0.from || c0.path, from: c0.from && c0.path, a: c0.b, b: c0.a, status: { A: 'D', D: 'A' }[c0.status] || c0.status, score: c0.score } : c0, old = c.from || c.path, A = textOf(repo, c.a), B = textOf(repo, c.b), sa = shaOf(c.a), sb = shaOf(c.b);
    out += `diff --git ${quote(`a/${old}`)} ${quote(`b/${c.path}`)}\n`; if (c.a && c.b && c.a.mode !== c.b.mode) out += `old mode ${c.a.mode}\nnew mode ${c.b.mode}\n`; if (c.status === 'R') out += `similarity index ${percent(c)}%\nrename from ${quote(old)}\nrename to ${quote(c.path)}\n`; if (!c.a) out += `new file mode ${c.b.mode}\n`; if (!c.b) out += `deleted file mode ${c.a.mode}\n`;
    if (sa === sb) continue; out += `index ${short7(repo, sa)}..${short7(repo, sb)}${c.a && c.b && c.a.mode === c.b.mode ? ` ${c.a.mode}` : ''}\n`; const na = c.a ? quote(`a/${old}`) : '/dev/null', nb = c.b ? quote(`b/${c.path}`) : '/dev/null'; if (binary(A) || binary(B)) { out += `Binary files ${na} and ${nb} differ\n`; continue; }
    const h = hunks(lines(A), lines(B), context); if (!h.length) continue; const tab = (n) => (n.includes(' ') ? '\t' : ''); out += `--- ${na}${tab(na)}\n+++ ${nb}${tab(nb)}\n${h.map((x) => hunkHead(funcs ? x : { ...x, name: '' }) + x.rows.map(row).join('')).join('')}`;
  } return out;
}
const counts = (repo, c) => { const A = textOf(repo, c.a), B = textOf(repo, c.b); if (binary(A) || binary(B)) return { bin: true, add: bytes(B).length, del: bytes(A).length }; if (shaOf(c.a) === shaOf(c.b)) return { add: 0, del: 0 }; const l = changes(lines(A), lines(B)); return { add: l.reduce((n, x) => n + x.bn, 0), del: l.reduce((n, x) => n + x.an, 0) }; };
export function arrow(a, b) {
  let pre = 0; for (let i = 0; i < a.length && i < b.length && a[i] === b[i]; i++) if (a[i] === '/') pre = i + 1; let suf = 0; const floor = pre ? pre - 1 : 0; for (let i = a.length, j = b.length; i >= floor && j >= floor && a[i] === b[j]; i--, j--) if (a[i] === '/') suf = a.length - i;
  const mid = (s) => s.slice(pre, Math.max(pre, s.length - suf)); return pre + suf ? `${a.slice(0, pre)}{${mid(a)} => ${mid(b)}}${suf ? a.slice(a.length - suf) : ''}` : `${a} => ${b}`;
}
const shownName = (c) => (c.status === 'R' ? arrow(c.from, c.path) : quote(c.path));
export function totals(repo, list) { let add = 0, del = 0; for (const c of list) { const n = counts(repo, c); if (!n.bin) { add += n.add; del += n.del; } } if (!list.length) return ''; return ` ${plural(list.length, 'file')} changed${add || !del ? `, ${plural(add, 'insertion')}(+)` : ''}${del || !add ? `, ${plural(del, 'deletion')}(-)` : ''}\n`; }
export function stat(repo, list, width = 80) {
  if (!list.length) return ''; const all = list.map((c) => ({ name: c.status === 'U' ? c.path : shownName(c), ...(c.status === 'U' ? { un: true, add: 0, del: 0 } : counts(repo, c)) })), max = Math.max(0, ...all.filter((x) => !x.bin && !x.un).map((x) => x.add + x.del)), longest = Math.max(...all.map((x) => x.name.length)), bin = Math.max(0, ...all.map((x) => (x.bin ? 14 + String(x.add).length + String(x.del).length : x.un ? 8 : 0)));
  const num = Math.max(String(max).length, all.some((x) => x.bin) ? 3 : 0), w = Math.max(width, 22 + num); let graph = max + 4 > bin ? max : bin - 4, name = longest; if (name + num + 6 + graph > w) { graph = Math.min(graph, Math.max(6, Math.floor((w * 3) / 8) - num - 6)); if (name > w - num - 6 - graph) name = w - num - 6 - graph; else graph = w - num - 6 - name; }
  const scale = (n) => (n ? 1 + Math.floor((n * (graph - 1)) / max) : 0); let out = '';
  for (const x of all) {
    let n = x.name, dots = ''; if (n.length > name) { dots = '...'; n = n.slice(n.length - (name - 3)); const i = n.indexOf('/'); if (i >= 0) n = n.slice(i); } const head = ` ${(dots + n).padEnd(name)} | `; if (x.un) { out += `${head}Unmerged\n`; continue; } if (x.bin) { out += `${head}${'Bin'.padStart(num)}${x.add || x.del ? ` ${x.del} -> ${x.add} bytes` : ''}\n`; continue; }
    let { add, del } = x; if (graph <= max) { let t = scale(add + del); if (t < 2 && add && del) t = 2; if (add < del) { add = scale(add); del = t - add; } else { del = scale(del); add = t - del; } } out += `${head}${String(x.add + x.del).padStart(num)}${x.add + x.del ? ' ' : ''}${'+'.repeat(add)}${'-'.repeat(del)}\n`;
  } return out + totals(repo, list.filter((c) => c.status !== 'U'));
}
export const summary = (list) => list.map((c) => (c.status === 'A' ? ` create mode ${c.b.mode} ${quote(c.path)}\n` : c.status === 'D' ? ` delete mode ${c.a.mode} ${quote(c.path)}\n` : c.status === 'R' ? ` rename ${arrow(c.from, c.path)} (${percent(c)}%)\n${c.a.mode !== c.b.mode ? ` mode change ${c.a.mode} => ${c.b.mode}\n` : ''}` : c.a && c.b && c.a.mode !== c.b.mode ? ` mode change ${c.a.mode} => ${c.b.mode} ${quote(c.path)}\n` : '')).join('');
export const nameStatus = (list) => list.map((c) => (c.status === 'R' ? `R${String(percent(c)).padStart(3, '0')}\t${quote(c.from)}\t${quote(c.path)}\n` : `${c.status}\t${quote(c.path)}\n`)).join('');
export const numstat = (repo, list) => list.map((c) => { const n = counts(repo, c); return `${n.bin ? '-\t-' : `${n.add}\t${n.del}`}\t${shownName(c)}\n`; }).join('');
/* The asked-for forms of one list of changes. want: { patch, stat, shortstat, numstat, nameOnly, nameStatus, summary } */
export function forms(repo, list, want, opts = {}) {
  let out = ''; if (want.raw) out += list.map((c) => `:${c.a?.mode || '000000'} ${c.b?.mode || '000000'} ${short7(repo, shaOf(c.a))} ${short7(repo, shaOf(c.b))} ${c.status}${c.status === 'R' ? `${String(percent(c)).padStart(3, '0')}\t${quote(c.from)}` : ''}\t${quote(c.path)}\n`).join(''); if (want.nameOnly) out += list.map((c) => `${quote(c.path)}\n`).join(''); if (want.nameStatus) out += nameStatus(list); if (want.numstat) out += numstat(repo, list); if (want.stat) out += stat(repo, list); if (want.shortstat) out += totals(repo, list); if (want.summary) out += summary(list);
  if (want.patch) { const p = patch(repo, list, opts); out += (out && p ? '\n' : '') + p; } return out;
}

/* ---- a merge against both parents ---- */
/* The combined patch of one file. dense leaves out what came unchanged from one side. head: lines before the hunks. */
export function combined(result, parents, head, dense = true) {
  const R = lines(result), n = R.length, at = Array.from({ length: n + 1 }, () => ({ plus: 0, lost: [], no: [] })); if (binary(result) || parents.some(binary)) return '';
  parents.forEach((p, k) => { const P = lines(p), list = changes(P, R); let i = 0, j = 0; const step = (to) => { while (j < to) { at[j].no[k] = i; i++; j++; } }; for (const c of list) { step(c.b); const gone = P.slice(c.a, c.a + c.an); at[c.b].no[k] = c.a; lose(at[c.b], gone, 1 << k); for (let x = 0; x < c.bn; x++) { at[c.b + x].plus |= 1 << k; if (x) at[c.b + x].no[k] = c.a + c.an; } if (c.bn) { i = c.a + c.an; j = c.b + c.bn; } else i = c.a + c.an; } step(n); at[n].no[k] ??= P.length; at[n].end = [...(at[n].end || [])]; at[n].end[k] = P.length; });
  const all = (1 << parents.length) - 1, on = at.map((l) => !!l.plus || l.lost.length > 0), tail = (from, i) => (from + 1 <= i && !at[i - 1].plus ? i - 1 : i);
  if (dense) for (let i = 0; i <= n;) { while (i <= n && !on[i]) i++; if (i > n) break; let j = i + 1; for (; j <= n; j++) if (!on[j]) { let la = Math.min(tail(i, j) + 3, n + 1), more = false; while (la && j <= --la) if (on[la]) { more = true; break; } if (!more) break; j = la; } const kinds = new Set(); for (let k = i; k < Math.min(j, n + 1); k++) { if (at[k].plus) kinds.add(at[k].plus); for (const l of at[k].lost) kinds.add(l.from); } if (kinds.size < 2 && !kinds.has(all)) for (let k = i; k < j; k++) on[k] = false; i = j; }
  const quiet = new Set(), next = (from, want) => { let i = from; while (i <= n && on[i] !== want) i++; return i; }; let i = next(0, true); if (i > n) return '';
  while (i <= n) { for (let j = Math.max(0, i - 3); j < i; j++) { if (!on[j]) quiet.add(j); on[j] = true; } let j, k; for (;;) { j = next(i, false); if (j > n) break; k = next(j, true); j = tail(i, j); if (k < j + 3) { while (j < k) on[j++] = true; i = k; } else break; } if (j > n) break; i = k; for (const end = Math.min(j + 3, n + 1); j < end; j++) on[j] = true; }
  let out = head, l = 0, name = ''; const mark = '@'.repeat(parents.length + 1);
  for (;;) {
    while (l <= n && !on[l]) { if (l < n && /^[A-Za-z_$]/.test(R[l])) name = R[l]; l++; } if (l > n) break; let e = l + 1; while (e <= n && on[e]) e++; const size = e > n ? e - l - 1 : e - l;
    const no = (x, k) => (x > n ? at[n].end[k] : at[x].no[k]); out += `${mark}${parents.map((_, k) => ` -${no(l, k) + 1},${no(e, k) - no(l, k)}`).join('')} +${l + 1},${size} ${mark}${name ? ` ${name.slice(0, 40).trimEnd().slice(0, -1)}` : ''}\n`; name = '';
    for (; l < e; l++) { const s = at[l], put = (m, t) => { out += `${parents.map((_, k) => (m.bits & (1 << k) ? m.c : ' ')).join('')}${t.replace(/\n$/, '')}\n`; }; if (!quiet.has(l)) for (const x of s.lost) put({ bits: x.from, c: '-' }, x.text); if (l < n) put({ bits: s.plus, c: '+' }, R[l]); }
  } return out;
}
/* Lines lost from both parents are shown once. */
function lose(s, gone, bit) { if (!s.lost.length) { s.lost = gone.map((text) => ({ text, from: bit })); return; } const A = s.lost, m = Array.from({ length: A.length + 1 }, () => new Array(gone.length + 1).fill(0)); for (let i = A.length - 1; i >= 0; i--) for (let j = gone.length - 1; j >= 0; j--) m[i][j] = A[i].text === gone[j] ? m[i + 1][j + 1] + 1 : Math.max(m[i + 1][j], m[i][j + 1]); const out = []; let i = 0, j = 0; while (i < A.length || j < gone.length) { if (i < A.length && j < gone.length && A[i].text === gone[j]) { out.push({ text: A[i].text, from: A[i].from | bit }); i++; j++; } else if (j >= gone.length || (i < A.length && m[i + 1][j] >= m[i][j + 1])) out.push(A[i++]); else out.push({ text: gone[j++], from: bit }); } s.lost = out; }
/* lists: what a merge changed against each parent. Returns the files that differ from every one: { path, now, olds: [{ mode, sha, status }] }. */
export function bothWays(lists) {
  const sides = lists.map((l) => new Map(l.map((c) => [c.path, c])));
  return [...sides[0].keys()].filter((p) => sides.every((m) => m.has(p))).sort(less).map((path) => ({ path, now: sides[0].get(path).b, olds: sides.map((m) => ({ ...m.get(path).a, status: m.get(path).status })) }));
}
/* Their patch against all parents at once. fresh: the file on disk while a merge is open, shown even when nothing is odd about it. */
export function mergePatch(repo, list, { dense = true, fresh = false } = {}) {
  return list.map(({ path, now, olds }) => {
    const odd = olds.some((o) => o.mode !== now?.mode), add = odd && olds.every((o) => o.status === 'A'), texts = olds.map((o) => (o.sha ? textOf(repo, o) : '')), text = now ? textOf(repo, now) : '', bin = [text, ...texts].some(binary), body = bin || (fresh && !now) ? '' : combined(text, texts, '', dense); if (!body && !odd && !bin && !fresh) return '';
    const top = `diff --${dense ? 'cc' : 'combined'} ${quote(path)}\nindex ${olds.map((o) => short7(repo, o.sha)).join(',')}..${fresh ? '0000000' : short7(repo, now?.sha)}\n${!odd ? '' : add ? `new file mode ${now.mode}\n` : `${now ? '' : 'deleted file '}mode ${olds.map((o) => o.mode || '000000').join(',')}${now ? `..${now.mode}` : ''}\n`}`;
    return bin ? `${top}Binary files differ\n` : `${top}--- ${add ? '/dev/null' : `a/${path}`}\n+++ ${now ? `b/${path}` : '/dev/null'}\n${body}`;
  }).join('');
}

/* ---- log entries ---- */
export const subject = (msg) => { const l = msg.replace(/^\n+/, '').split('\n'), i = l.findIndex((x) => !x.trim()); return (i < 0 ? l : l.slice(0, i)).map((x) => x.trimEnd()).join(' '); };
export const bodyOf = (msg) => { const l = msg.replace(/^\n+/, '').split('\n'), i = l.findIndex((x) => !x.trim()); if (i < 0) return ''; let k = i; while (k < l.length && !l[k].trim()) k++; return l.slice(k).join('\n'); };
/* The names that point at each commit, in the order git prints them. */
export function labels(ctx) {
  const { repo, tree } = ctx, m = new Map(), add = (s, l) => { if (!m.has(s)) m.set(s, []); m.get(s).push(l); }; for (const x of repo.shallow || []) add(x, { name: 'grafted' }); const head = tree ? tree.head : repo.head, tip = tree ? tree.tip : repo.ref(repo.head.ref); if (tip) add(tip, head.ref ? { head: true, name: head.ref.replace(/^refs\/heads\//, '') } : { head: true });
  for (const n of repo.names().reverse()) { if (n === head.ref || n.startsWith('refs/bisect/')) continue; const s = repo.ref(n); if (!s || !repo.has(s)) continue; const tag = n.startsWith('refs/tags/'); add(repo.peel(s), { tag, name: n.replace(/^refs\/(heads|tags|remotes)\//, '') }); } return m;
}
export const decoration = (l) => (l?.length ? l.map((x) => (x.head ? (x.name ? `HEAD -> ${x.name}` : 'HEAD') : x.tag ? `tag: ${x.name}` : x.name)).join(', ') : '');
/* Fills in a --format string. */
export function fill(ctx, sha, form, { names, style = 'default', extra = {} } = {}) {
  const { repo } = ctx, c = repo.commit(sha), who = (p, k) => ({ n: p.name, N: p.name, e: p.email, E: p.email, l: p.email.split('@')[0], d: date(p.time, style, ctx.now), D: date(p.time, 'rfc'), r: date(p.time, 'relative', ctx.now), t: String(p.time), i: date(p.time, 'iso'), I: date(p.time, 'iso-strict'), s: date(p.time, 'short'), h: date(p.time, 'human') })[k]; let pad = null;
  const one = (k) => {
    if (k === '%') return '%'; if (k === 'n') return '\n'; if (k[0] === 'x') return String.fromCharCode(parseInt(k.slice(1), 16)); if (k[0] === 'C') return ''; if (k[0] === 'a') return who(c.author, k[1]); if (k[0] === 'c') return who(c.committer, k[1]); if (k[0] === 'g') return { gd: extra.gd, gD: extra.gD, gs: extra.gs, gn: extra.who?.name, ge: extra.who?.email }[k] ?? '';
    return { H: sha, h: repo.short(sha), T: c.tree, t: repo.short(c.tree), P: c.parents.join(' '), p: c.parents.map((p) => repo.short(p)).join(' '), s: subject(c.message), f: subject(c.message).replace(/[^\w.]+/g, '-').replace(/^-|-$/g, ''), b: bodyOf(c.message), B: c.message, d: names?.get(sha) ? ` (${decoration(names.get(sha))})` : '', D: decoration(names?.get(sha)), e: '', N: '', m: extra.mark || '>', S: extra.source || '' }[k];
  };
  return form.replace(/%(?:([<>]{1,2}|><)\((\d+)(?:,\s*(\w+))?\)|C\([^)]*\)|C(?:red|green|blue|yellow|reset|bold|cyan|magenta)|([+\- ]?)(a[nNeEldDrtiIsh]|c[nNeEldDrtiIsh]|g[dDsne]|x[0-9a-fA-F]{2}|[HhTtPpsfbBdDeNmSn%]))/g, (m, side, n, trunc, sign, k) => {
    if (side) { pad = { side, n: Number(n), trunc }; return ''; } if (!k) return ''; let v = one(k); if (sign === '+' && v) v = `\n${v}`; if (sign === ' ' && v) v = ` ${v}`; if (sign === '-' && !v) v = ''; if (pad) { const p = pad; pad = null; if (p.trunc && v.length > p.n) v = p.trunc === 'ltrunc' ? `..${v.slice(v.length - p.n + 2)}` : p.trunc === 'mtrunc' ? `${v.slice(0, Math.floor(p.n / 2) - 1)}..${v.slice(v.length - Math.ceil(p.n / 2) + 1)}` : `${v.slice(0, p.n - 2)}..`; v = p.side === '><' ? v.padStart(Math.floor((p.n + v.length) / 2)).padEnd(p.n) : p.side[0] === '<' ? v.padEnd(p.n) : v.padStart(p.n); } return v;
  });
}
const indentAll = (msg, pre = '    ') => msg.replace(/\n+$/, '').split('\n').map((l) => `${pre}${l}\n`).join('');
/* One commit in a named format, or in one of its own. Ends with a line end, except for formats that say otherwise. */
export function entryText(ctx, sha, kind, o = {}) {
  const { repo } = ctx, c = repo.commit(sha), deco = o.names?.get(sha) ? ` (${decoration(o.names.get(sha))})` : '', id = o.abbrev ? repo.short(sha) : sha, mark = o.extra?.markText || '', from = o.extra?.from ? ` (from ${o.abbrev ? repo.short(o.extra.from) : o.extra.from})` : '';
  if (kind.form !== undefined) return fill(ctx, sha, kind.form, o); if (kind.name === 'oneline') return `${mark}${id}${from}${deco} ${o.extra?.gd ? `${o.extra.gd}: ${o.extra.gs}` : subject(c.message)}`;
  let out = `commit ${mark}${id}${from}${deco}\n`; if (c.parents.length > 1) out += `Merge: ${c.parents.map((p) => repo.short(p)).join(' ')}\n`; if (o.extra?.gd) out += `Reflog: ${o.extra.gd} (${o.extra.who.name} <${o.extra.who.email}>)\nReflog message: ${o.extra.gs}\n`; const a = c.author, m = c.committer;
  if (kind.name === 'raw') return `commit ${id}${from}${deco}\ntree ${c.tree}\n${c.parents.map((p) => `parent ${p}\n`).join('')}author ${a.name} <${a.email}> ${a.time} +0000\ncommitter ${m.name} <${m.email}> ${m.time} +0000\n\n${indentAll(c.message)}`; if (kind.name === 'fuller') out += `Author:     ${a.name} <${a.email}>\nAuthorDate: ${date(a.time, o.style, ctx.now)}\nCommit:     ${m.name} <${m.email}>\nCommitDate: ${date(m.time, o.style, ctx.now)}\n`; else out += `Author: ${a.name} <${a.email}>\n`; if (kind.name === 'full') out += `Commit: ${m.name} <${m.email}>\n`; if (kind.name === 'medium') out += `Date:   ${date(a.time, o.style, ctx.now)}\n`;
  return `${out}\n${kind.name === 'short' ? `    ${subject(c.message)}\n` : c.message ? indentAll(c.message) : ''}`;
}
export const patchId = (repo, sha) => { const c = repo.commit(sha), l = differ(repo, repo.filesOf(c.parents[0]), repo.filesOf(sha), { renames: false }); return patch(repo, l).replace(/^index .*\n|^@@.*\n/gm, '').replace(/\s/g, ''); };

/* ---- the graph ---- */
/* Draws the lines on the left of "git log --graph". Each column waits for a commit. After a commit its column waits for the parents, and columns
   that wait for the same commit are drawn together, one step to the left per line. */
export class Graph {
  constructor(parentsOf) { Object.assign(this, { parentsOf, cols: [], next: [], lanes: [], before: [], state: 'pad', was: 'pad', at: 0, atBefore: 0, extra: 0, extraBefore: 0, width: 0, lean: 1, grown: 0 }); }
  get done() { return this.state === 'pad'; }
  go(s) { this.was = this.state; this.state = s; }
  /* Takes the next commit: works out the columns after it, and which edge has to end up where. */
  update(c) {
    this.commit = c; this.parents = this.parentsOf(c); this.atBefore = this.at; this.cols = this.next; this.next = []; this.lanes = []; this.width = 0; this.extraBefore = this.extra; this.extra = 0; const n = this.cols.length, many = this.parents.length > 1; let seen = false;
    const put = (x, own) => {
      let i = this.next.indexOf(x), spot; if (i < 0) i = this.next.push(x) - 1;
      if (many && own >= 0 && this.lean === -1) { const dist = own - i; this.lean = dist > 0 ? 0 : 1; this.extra = this.parents.length + this.lean - 2; spot = this.width + (this.lean - 1) * (dist > 1 ? 2 * dist - 3 : 1); this.width += 2 * this.lean; } // the first parent of a merge: down and left when it is already waited for there
      else if (this.extra > 0 && i === this.lanes[this.width - 2]) { spot = this.width - 2; this.extra = -1; } else { spot = this.width; this.width += 2; } this.lanes[spot] = i;
    };
    for (let i = 0; i <= n; i++) { const x = i === n ? c : this.cols[i]; if (i === n && seen) break; if (x === c) { seen = true; this.at = i; this.lean = -1; for (const p of this.parents) put(p, i); if (!this.parents.length) this.width += 2; } else put(x, -1); }
    this.grown = 0; const wide = this.parents.length >= 3 && this.at < n - 1 && this.dashes() > 0; this.state = this.state !== 'pad' ? 'skip' : wide ? 'grow' : 'commit';
  }
  dashes() { return this.parents.length + this.lean - 3; }
  settled() { for (let i = 0; i < this.lanes.length; i++) if (this.lanes[i] !== undefined && this.lanes[i] !== i >> 1) return false; return true; }
  /* The next line: [text, is it the line of the commit]. */
  line() { const s = this.state, t = s === 'pad' ? this.next.map(() => '| ').join('') : s === 'skip' ? this.skip() : s === 'grow' ? this.grow() : s === 'commit' ? this.star() : s === 'merge' ? this.merge() : this.slide(); return [t.padEnd(this.width), s === 'commit']; }
  /* A line that changes nothing, for text that has to stand beside the graph. */
  pad() { if (this.state !== 'commit') return this.line()[0]; this.was = 'pad'; return this.cols.map((c) => (c === this.commit && this.parents.length > 2 ? `|${' '.repeat((this.parents.length - 2) * 2)}` : '| ')).join('').padEnd(this.width); }
  skip() { this.go(this.parents.length >= 3 && this.at < this.cols.length - 1 && this.dashes() > 0 ? 'grow' : 'commit'); return '...'; }
  grow() { let out = '', seen = false; this.cols.forEach((c, i) => { if (c === this.commit) { seen = true; out += `|${' '.repeat(this.grown)}`; } else out += seen && this.grown === 0 ? (this.was === 'merge' && this.atBefore < i ? '\\' : '|') : seen ? '\\' : '|'; out += ' '; }); this.grown++; if (this.grown >= this.dashes() * 2) this.go('commit'); return out; }
  star() {
    let out = '', seen = false; const n = this.cols.length;
    for (let i = 0; i <= n; i++) {
      const c = i === n ? this.commit : this.cols[i]; if (i === n && seen) break;
      if (c === this.commit) { seen = true; out += '*'; const d = this.dashes(); if (d > 0) { for (let k = 0; k < d; k++) out += k === d - 1 ? '-.' : '--'; } }
      else if (seen && this.extra > 1) out += '\\'; else if (seen && this.extra === 1) out += this.was === 'merge' && this.extraBefore > 0 && this.atBefore < i ? '\\' : '|'; else if (this.was === 'slide' && this.before[2 * i + 1] === i && this.lanes[2 * i] < i) out += '/'; else out += '|'; out += ' ';
    } this.go(this.parents.length > 1 ? 'merge' : this.settled() ? 'pad' : 'slide'); return out;
  }
  merge() {
    let out = '', seen = false, joined = false; const n = this.cols.length;
    for (let i = 0; i <= n; i++) {
      const c = i === n ? this.commit : this.cols[i]; if (i === n && seen) break;
      if (c === this.commit) { seen = true; let k = this.lean; this.parents.forEach((_, j) => { out += '/|\\'[k]; if (k === 2) { if (this.extra > 0 || j < this.parents.length - 1) out += ' '; } else k++; }); if (this.extra === 0) out += ' '; }
      else if (seen) out += this.extra > 0 ? '\\ ' : '| '; else { out += '|'; if (this.lean !== 0 || i !== this.at - 1) out += joined ? '_' : ' '; } if (c === this.parents[0]) joined = true;
    } this.go(this.settled() ? 'pad' : 'slide'); return out;
  }
  slide() {
    const old = this.lanes, now = []; let edge = -1, goal = -1; const flat = (i, t) => { if (edge >= 0) return; edge = i; goal = t; };
    for (let i = 0; i < old.length; i++) {
      const t = old[i]; if (t === undefined) continue; if (t * 2 === i) { now[i] = t; continue; }
      if (now[i - 1] === undefined) { now[i - 1] = t; if (edge < 0) { flat(i, t); for (let j = t * 2 + 3; j < i - 2; j += 2) now[j] = t; } } else if (now[i - 1] !== t) { now[i - 2] = t; if (edge < 0) { flat(i - 1, t); for (let j = t * 2 + 3; j < i - 2; j += 2) now[j] = t; } }
    } this.before = [...now]; this.lanes = now; let out = '', used = false;
    for (let i = 0; i < now.length; i++) { const t = now[i]; if (t === undefined) out += ' '; else if (t * 2 === i) out += '|'; else if (t === goal && i !== edge - 1) { if (i !== t * 2 + 3) now[i] = undefined; used = true; out += '_'; } else { if (used && i < edge) now[i] = undefined; out += '/'; } } while (now.length && now.at(-1) === undefined) now.pop(); if (this.settled()) this.go('pad'); return out;
  }
}
/* Puts log entries next to the graph. items: { sha, text, more } where more is a patch or stat below the entry. between: blank line between entries. */
export function beside(items, parentsOf, between) {
  const g = new Graph(parentsOf); let out = '', first = true;
  for (const it of items) {
    if (it.again) { if (between) out += `${g.pad()}\n`; for (const l of `${it.text.replace(/\n$/, '')}\n${it.more}`.replace(/\n$/, '').split('\n')) out += `${g.pad()}${l}\n`; continue; }
    g.update(it.sha); if (!first && between) out += `${g.pad()}\n`; first = false; let on = false; while (!on) { const [t, is] = g.line(); out += t; if (!is) out += '\n'; on = is; }
    const L = it.text.replace(/\n$/, '').split('\n'); out += L[0]; for (const l of L.slice(1)) out += `\n${g.line()[0]}${l}`; while (!g.done) out += `\n${g.line()[0]}`; out += '\n'; if (it.more) for (const l of it.more.replace(/\n$/, '').split('\n')) out += `${g.pad()}${l}\n`;
  } return out;
}

/* ---- status ---- */
/* What is staged, changed, new and in conflict. */
export function state(ctx, { untracked = 'normal', ignored = false } = {}) {
  const { repo, tree } = ctx, head = repo.filesOf(tree.tip), index = new Map([...tree.sorted()].filter(([, f]) => !f.intent)), staged = differ(repo, new Map([...head].filter(([p]) => !tree.unmerged.has(p))), index), changed = [];
  for (const [p, i] of tree.sorted()) { const w = tree.work(p); if (!w) changed.push({ path: p, status: 'D', a: i }); else if (i.intent) changed.push({ path: p, status: 'A', b: { mode: w.mode, text: w.text } }); else if (!tree.clean(p)) changed.push({ path: p, status: 'M', a: i, b: { mode: w.mode, text: w.text } }); }
  const KIND = { 1: 'DD', 2: 'AU', 3: 'UD', 4: 'UA', 5: 'DU', 6: 'AA', 7: 'UU' }, unmerged = [...tree.unmerged].sort((a, b) => less(a[0], b[0])).map(([path, u]) => ({ path, code: KIND[(u[1] ? 1 : 0) + (u[2] ? 2 : 0) + (u[3] ? 4 : 0)] })), fresh = new Set(), skipped = new Set(), known = [...tree.index.keys(), ...tree.unmerged.keys()], hasKnown = (d) => known.some((k) => k.startsWith(`${d}/`));
  if (untracked !== 'no') for (const p of tree.onDisk()) { if (tree.tracked(p)) continue; const out = tree.isIgnored(p); if (out && !ignored) continue; const parts = p.split('/'); let show = p; if (untracked === 'normal' || out) for (let n = 1; n < parts.length; n++) { const d = parts.slice(0, n).join('/'); if (out ? tree.isIgnored(d, true) : !hasKnown(d)) { show = `${d}/`; break; } } (out ? skipped : fresh).add(show); }
  if (untracked !== 'no') for (const r of repo.fs.repos.keys()) { const d = r.replace(/\/\.git$/, ''); if (d !== tree.root && d.startsWith(`${tree.root}/`)) { const p = d.slice(tree.root.length + 1); if (![...fresh].some((f) => f.endsWith('/') && `${p}/`.startsWith(f)) && !tree.isIgnored(p, true) && !tree.index.has(p)) fresh.add(`${p}/`); } }
  return { staged, changed, unmerged, untracked: [...fresh].sort(less), ignored: [...skipped].sort(less) };
}
export function tracking(ctx, branch) {
  const { repo } = ctx, u = upstream(repo, branch), tip = repo.ref(`refs/heads/${branch}`); if (!u || !tip) return null; const other = repo.ref(u.ref); if (!other) return { ...u, gone: true }; const a = reach(repo, [tip]), b = reach(repo, [other]); return { ...u, ahead: [...a].filter((s) => !b.has(s)).length, behind: [...b].filter((s) => !a.has(s)).length };
}
export function trackingText(t) {
  if (!t) return ''; if (t.gone) return `Your branch is based on '${t.short}', but the upstream is gone.\n  (use "git branch --unset-upstream" to fixup)\n`; if (!t.ahead && !t.behind) return `Your branch is up to date with '${t.short}'.\n`; if (!t.behind) return `Your branch is ahead of '${t.short}' by ${plural(t.ahead, 'commit')}.\n  (use "git push" to publish your local commits)\n`;
  if (!t.ahead) return `Your branch is behind '${t.short}' by ${plural(t.behind, 'commit')}, and can be fast-forwarded.\n  (use "git pull" to update your local branch)\n`; return `Your branch and '${t.short}' have diverged,\nand have ${t.ahead} and ${t.behind} different commits each, respectively.\n  (use "git pull" if you want to integrate the remote branch with yours)\n`;
}
/* Where a detached HEAD came from. */
export function detachedFrom(ctx) {
  const { repo, tree } = ctx; for (let i = tree.log.length - 1; i >= 0; i--) { const m = /^checkout: moving from .* to (.*)$/.exec(tree.log[i].msg); if (!m) continue; const to = tree.log[i].new, full = [`refs/tags/${m[1]}`, `refs/heads/${m[1]}`, `refs/remotes/${m[1]}`].find((n) => repo.refs.has(n) && repo.peel(repo.ref(n)) === to); return { name: full ? full.replace(/^refs\/(tags|remotes)\//, '') : repo.short(to), at: to === tree.tip }; } return null;
}
const PAIR = { DD: 'both deleted:', AU: 'added by us:', UD: 'deleted by them:', UA: 'added by them:', DU: 'deleted by us:', AA: 'both added:', UU: 'both modified:' }, WORD = { A: 'new file:', M: 'modified:', D: 'deleted:', R: 'renamed:', T: 'typechange:' };
/* rel: how a path looks from the folder the person is in. */
export function statusLong(ctx, s, { rel = (p) => p, amend = false, untracked = 'normal', template = false, asked = template } = {}) {
  const { repo, tree } = ctx, out = [], say = (...l) => out.push(...l), op = tree.op, unmerged = s.unmerged.length > 0, first = !tree.tip || (amend && !repo.commit(tree.tip).parents.length), rebase = op?.kind === 'rebase';
  if (tree.branch !== null && !rebase) { say(`On branch ${tree.branch}`); if (!first) { const t = trackingText(tracking(ctx, tree.branch)); if (t) say(...t.replace(/\n$/, '').split('\n'), ''); } }
  else if (rebase) say(`${op.interactive ? 'interactive rebase' : 'rebase'} in progress; onto ${repo.short(op.onto)}`); else { const d = detachedFrom(ctx); say(d ? `HEAD detached ${d.at ? 'at' : 'from'} ${d.name}` : 'Not currently on any branch.'); }
  const on = rebase && op.branch ? ` branch '${op.branch}' on '${repo.short(op.onto)}'` : '';
  const splitting = rebase && op.amend && (amend || template || s.changed.length > 0) && (op.amend === op.orig ? tree.tip !== op.amend : tree.marks.get('ORIG_HEAD') !== op.orig);
  if (rebase) {
    const line = (x) => `   ${x.join(' ')}`; if (!op.done.length) say('No commands done.'); else { say(`Last ${op.done.length === 1 ? 'command' : 'commands'} done (${plural(op.done.length, 'command')} done):`, ...op.done.slice(-2).map(line)); if (op.done.length > 2) say(`  (see more in file .git/rebase-merge/done)`); } if (!op.todo.length) say('No commands remaining.'); else say(`Next ${op.todo.length === 1 ? 'command' : 'commands'} to do (${op.todo.length} remaining ${op.todo.length === 1 ? 'command' : 'commands'}):`, ...op.todo.slice(0, 2).map(line), '  (use "git rebase --edit-todo" to view and edit)');
    if (unmerged) say(`You are currently rebasing${on}.`, '  (fix conflicts and then run "git rebase --continue")', '  (use "git rebase --skip" to skip this patch)', '  (use "git rebase --abort" to check out the original branch)', ''); else if (tree.message !== null) say(`You are currently rebasing${on}.`, '  (all conflicts fixed: run "git rebase --continue")', '');
    else if (splitting) say(on ? `You are currently splitting a commit while rebasing${on}.` : 'You are currently splitting a commit during a rebase.', '  (Once your working directory is clean, run "git rebase --continue")', ''); else say(on ? `You are currently editing a commit while rebasing${on}.` : 'You are currently editing a commit during a rebase.', ...(amend ? [] : ['  (use "git commit --amend" to amend the current commit)', '  (use "git rebase --continue" once you are satisfied with your changes)']), '');
  } else if (tree.marks.has('MERGE_HEAD')) say(...(unmerged ? ['You have unmerged paths.', '  (fix conflicts and run "git commit")', '  (use "git merge --abort" to abort the merge)'] : ['All conflicts fixed but you are still merging.', '  (use "git commit" to conclude merge)']), '');
  else for (const [mark, name, doing] of [['CHERRY_PICK_HEAD', 'cherry-pick', 'cherry-picking'], ['REVERT_HEAD', 'revert', 'reverting']]) if (tree.marks.has(mark)) say(`You are currently ${doing} commit ${repo.short(tree.marks.get(mark))}.`, unmerged ? `  (fix conflicts and run "git ${name} --continue")` : `  (all conflicts fixed: run "git ${name} --continue")`, `  (use "git ${name} --skip" to skip this patch)`, `  (use "git ${name} --abort" to cancel the ${name} operation)`, '');
    else if (op?.kind === name && op.count > 1) say(`${name === 'revert' ? 'Revert' : 'Cherry-pick'} currently in progress.`, `  (run "git ${name} --continue" to continue)`, `  (use "git ${name} --skip" to skip this patch)`, `  (use "git ${name} --abort" to cancel the ${name} operation)`, '');
  if (tree.bisect) say(tree.bisect.from ? `You are currently bisecting, started from branch '${tree.bisect.from}'.` : 'You are currently bisecting.', '  (use "git bisect reset" to get back to the original branch)', '');
  if (first) say('', asked ? 'Initial commit' : 'No commits yet', ''); const plain = rebase || (!tree.marks.has('MERGE_HEAD') && !tree.marks.has('CHERRY_PICK_HEAD')), unstage = !plain ? [] : [first ? '  (use "git rm --cached <file>..." to unstage)' : `  (use "git restore ${amend ? '--source=HEAD^1 ' : ''}--staged <file>..." to unstage)`];
  if (s.staged.length) say('Changes to be committed:', ...unstage, ...s.staged.map((c) => `\t${WORD[c.status].padEnd(12)}${c.status === 'R' ? `${quote(rel(c.from))} -> ` : ''}${quote(rel(c.path))}`), '');
  if (unmerged) { const c = s.unmerged.map((u) => u.code), both = c.includes('DD'), one = c.some((x) => x === 'UD' || x === 'DU'), rest = c.some((x) => !['DD', 'UD', 'DU'].includes(x)); say('Unmerged paths:', ...unstage, both && !one && !rest ? '  (use "git rm <file>..." to mark resolution)' : both || one ? '  (use "git add/rm <file>..." as appropriate to mark resolution)' : '  (use "git add <file>..." to mark resolution)', ...s.unmerged.map((u) => `\t${PAIR[u.code].padEnd(17)}${quote(rel(u.path))}`), ''); }
  if (s.changed.length) say('Changes not staged for commit:', s.changed.some((c) => c.status === 'D') ? '  (use "git add/rm <file>..." to update what will be committed)' : '  (use "git add <file>..." to update what will be committed)', '  (use "git restore <file>..." to discard changes in working directory)', ...s.changed.map((c) => `\t${WORD[c.status].padEnd(12)}${quote(rel(c.path))}`), '');
  if (s.untracked.length) say('Untracked files:', '  (use "git add <file>..." to include in what will be committed)', ...s.untracked.map((p) => `\t${quote(rel(p))}`), ''); if (s.ignored.length) say('Ignored files:', '  (use "git add -f <file>..." to include in what will be committed)', ...s.ignored.map((p) => `\t${quote(rel(p))}`), ''); const ready = s.staged.length || (tree.marks.has('MERGE_HEAD') && !unmerged);
  if (untracked === 'no' && ready) say('Untracked files not listed (use -u option to show untracked files)');
  if (!ready) { if (amend) say('No changes'); else if (s.changed.length || unmerged) say('no changes added to commit (use "git add" and/or "git commit -a")'); else if (s.untracked.length) say('nothing added to commit but untracked files present (use "git add" to track)'); else if (first) say('nothing to commit (create/copy files and use "git add" to track)'); else if (untracked === 'no') say('nothing to commit (use -u to show untracked files)'); else say('nothing to commit, working tree clean'); }
  return out;
}
export function statusShort(ctx, s, { rel = (p) => p, branch = false, plain = false } = {}) {
  const { tree } = ctx; let out = ''; if (branch) { if (tree.branch === null) out += '## HEAD (no branch)\n'; else if (!tree.tip) out += `## No commits yet on ${tree.branch}\n`; else { const t = tracking(ctx, tree.branch); out += `## ${tree.branch}${t ? `...${t.short}${t.gone ? ' [gone]' : t.ahead || t.behind ? ` [${[t.ahead && `ahead ${t.ahead}`, t.behind && `behind ${t.behind}`].filter(Boolean).join(', ')}]` : ''}` : ''}\n`; } }
  const rows = new Map(), at = (p) => { if (!rows.has(p)) rows.set(p, [' ', ' ', '']); return rows.get(p); }; for (const c of s.staged) { const r = at(c.path); r[0] = c.status; if (c.from) r[2] = c.from; } for (const c of s.changed) at(c.path)[1] = c.status; for (const u of s.unmerged) { const r = at(u.path); [r[0], r[1]] = u.code; } const q = (p) => quote(plain ? p : rel(p), true);
  for (const [p, r] of [...rows].sort((a, b) => less(a[0], b[0]))) out += `${r[0]}${r[1]} ${r[2] ? `${q(r[2])} -> ` : ''}${q(p)}\n`; for (const p of s.untracked) out += `?? ${q(p)}\n`; for (const p of s.ignored) out += `!! ${q(p)}\n`; return out;
}
export { EXEC, FILE };
