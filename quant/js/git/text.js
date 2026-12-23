/* What git does with text: SHA-1, the differences between two files, merging three versions, patterns and dates. */

const encoder = new TextEncoder(); export const bytes = (s) => encoder.encode(s);
export function sha1(data) {
  const d = typeof data === 'string' ? bytes(data) : data, n = d.length, blocks = ((n + 8) >> 6) + 1, w = new Int32Array(blocks * 16), x = new Int32Array(80); let h = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476, 0xc3d2e1f0 | 0];
  for (let i = 0; i < n; i++) w[i >> 2] |= d[i] << (24 - (i % 4) * 8); w[n >> 2] |= 0x80 << (24 - (n % 4) * 8); w[blocks * 16 - 1] = n * 8; w[blocks * 16 - 2] = Math.floor(n / 0x20000000);
  for (let b = 0; b < w.length; b += 16) {
    let [p, q, r, s, t] = h;
    for (let i = 0; i < 80; i++) {
      if (i < 16) x[i] = w[b + i]; else { const v = x[i - 3] ^ x[i - 8] ^ x[i - 14] ^ x[i - 16]; x[i] = (v << 1) | (v >>> 31); }
      const f = i < 20 ? ((q & r) | (~q & s)) + 0x5a827999 : i < 40 ? (q ^ r ^ s) + 0x6ed9eba1 : i < 60 ? ((q & r) | (q & s) | (r & s)) - 0x70e44324 : (q ^ r ^ s) - 0x359d3e2a, v = (((p << 5) | (p >>> 27)) + f + t + x[i]) | 0;
      t = s; s = r; r = (q << 30) | (q >>> 2); q = p; p = v;
    }
    h = [(h[0] + p) | 0, (h[1] + q) | 0, (h[2] + r) | 0, (h[3] + s) | 0, (h[4] + t) | 0];
  }
  return h.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

/* ---- lines ---- */
/* A file as lines that keep their line ends, so a missing one at the end is a difference like any other. */
export const lines = (s) => (s === '' ? [] : s.match(/[^\n]*\n|[^\n]+$/g));
export const binary = (s) => s.includes('\0');

/* Which lines are gone from a and which are new in b: the shortest way from one to the other, found from both ends at once (Myers).
   Where several are equally short, git has fixed habits. They are kept here, so the hunks come out the same.
   nice: slide blocks to where they read best, as "git diff" does and merging does not. rare: match the rarest lines first, as "git merge" does. */
export function compare(A, B, { nice = true, rare = false } = {}) {
  const ids = new Map(), id = (l) => { let n = ids.get(l); if (n === undefined) ids.set(l, (n = ids.size)); return n; }, a = A.map(id), b = B.map(id), gone = new Array(a.length + 1).fill(false), fresh = new Array(b.length + 1).fill(false);
  if (rare) { byRarity(a, b, gone, fresh); settle(A, a, gone, fresh, nice); settle(B, b, fresh, gone, nice); return { gone, fresh }; }
  let top = 0, endA = a.length, endB = b.length; while (top < endA && top < endB && a[top] === b[top]) top++; while (endA > top && endB > top && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  /* Lines the other file does not have at all are settled at once. So are very common lines in the middle of those. */
  const count = (l) => { const c = new Map(); for (const x of l) c.set(x, (c.get(x) || 0) + 1); return c; }, inA = count(a), inB = count(b);
  const keep = (l, end, other, marks) => {
    let many = 1; for (let n = l.length; n > 0; n >>= 2) many <<= 1; const kind = new Map(); for (let i = top; i < end; i++) { const c = other.get(l[i]) || 0; kind.set(i, c === 0 ? 0 : c >= many ? 2 : 1); }
    const crowd = (i) => { const run = (step) => { let none = 0, lots = 1; for (let k = i + step; k >= top && k < end && kind.get(k) !== 1 && Math.abs(k - i) <= 100; k += step) if (kind.get(k) === 0) none++; else lots++; return [none, lots]; }; const [n1, m1] = run(-1), [n2, m2] = run(1); return n1 > 0 && n2 > 0 && (m1 + m2) * 4 < m1 + m2 + n1 + n2; };
    const out = []; for (let i = top; i < end; i++) if (kind.get(i) === 1 || (kind.get(i) === 2 && !crowd(i))) out.push(i); else marks[i] = true; return out;
  };
  const ka = keep(a, endA, inB, gone), kb = keep(b, endB, inA, fresh), x = ka.map((i) => a[i]), y = kb.map((i) => b[i]);
  (function solve(l1, h1, l2, h2) {
    while (l1 < h1 && l2 < h2 && x[l1] === y[l2]) { l1++; l2++; } while (l1 < h1 && l2 < h2 && x[h1 - 1] === y[h2 - 1]) { h1--; h2--; }
    if (l1 === h1) { for (; l2 < h2; l2++) fresh[kb[l2]] = true; return; } if (l2 === h2) { for (; l1 < h1; l1++) gone[ka[l1]] = true; return; }
    const [m1, m2] = middle(x, y, l1, h1, l2, h2); solve(l1, m1, l2, m2); solve(m1, h1, m2, h2);
  })(0, x.length, 0, y.length);
  settle(A, a, gone, fresh, nice); settle(B, b, fresh, gone, nice); return { gone, fresh };
}
/* The histogram method: take the common stretch whose lines are rarest, then the same on both sides of it. */
function byRarity(a, b, gone, fresh) {
  (function solve(l1, h1, l2, h2) {
    if (l1 >= h1) { for (; l2 < h2; l2++) fresh[l2] = true; return; } if (l2 >= h2) { for (; l1 < h1; l1++) gone[l1] = true; return; }
    const at = new Map(); for (let i = l1; i < h1; i++) { const l = at.get(a[i]); if (l) l.push(i); else at.set(a[i], [i]); } const often = (i) => at.get(a[i]).length; let best = null, fewest = 65, common = false;
    for (let j = l2; j < h2;) {
      let next = j + 1; const spots = at.get(b[j]);
      if (spots) { common = true; if (spots.length <= fewest) for (let k = 0; k < spots.length;) { let s = spots[k], e = s, t = j, u = j, n = spots.length; while (s > l1 && t > l2 && a[s - 1] === b[t - 1]) { s--; t--; if (n > 1) n = Math.min(n, often(s)); } while (e + 1 < h1 && u + 1 < h2 && a[e + 1] === b[u + 1]) { e++; u++; if (n > 1) n = Math.min(n, often(e)); } next = Math.max(next, u + 1); if (!best || e - s > best.e - best.s || n < fewest) { best = { s, e, t, u }; fewest = n; } while (k < spots.length && spots[k] <= e) k++; } }
      j = next;
    }
    if (!best) { if (common) { const r = compare(a.slice(l1, h1).map(String), b.slice(l2, h2).map(String), { nice: false }); r.gone.forEach((x, i) => { if (x) gone[l1 + i] = true; }); r.fresh.forEach((x, i) => { if (x) fresh[l2 + i] = true; }); return; } for (; l1 < h1; l1++) gone[l1] = true; for (; l2 < h2; l2++) fresh[l2] = true; return; }
    solve(l1, best.s, l2, best.t); solve(best.e + 1, h1, best.u + 1, h2);
  })(0, a.length, 0, b.length);
}
/* A point on a shortest path, where the search from the start meets the search from the end. */
function middle(x, y, l1, h1, l2, h2) {
  const low = l1 - h2, high = h1 - l2, down = l1 - l2, up = h1 - h2, odd = (down - up) & 1, F = new Map([[down, l1]]), R = new Map([[up, h1]]), f = (k) => F.get(k) ?? -1, r = (k) => R.get(k) ?? Infinity; let f0 = down, f1 = down, r0 = up, r1 = up;
  for (;;) {
    if (f0 > low) F.set(--f0 - 1, -1); else f0++; if (f1 < high) F.set(++f1 + 1, -1); else f1--;
    for (let k = f1; k >= f0; k -= 2) { let i = f(k - 1) >= f(k + 1) ? f(k - 1) + 1 : f(k + 1); while (i < h1 && i - k < h2 && x[i] === y[i - k]) i++; F.set(k, i); if (odd && r0 <= k && k <= r1 && r(k) <= i) return [i, i - k]; }
    if (r0 > low) R.set(--r0 - 1, Infinity); else r0++; if (r1 < high) R.set(++r1 + 1, Infinity); else r1--;
    for (let k = r1; k >= r0; k -= 2) { let i = r(k - 1) < r(k + 1) ? r(k - 1) : r(k + 1) - 1; while (i > l1 && i - k > l2 && x[i - 1] === y[i - k - 1]) i--; R.set(k, i); if (!odd && f0 <= k && k <= f1 && i <= f(k)) return [i, i - k]; }
  }
}
/* A block of changed lines can often slide up or down without changing the result. It goes where the other file has a change too, or else where
   it reads best: before a blank line, or at the start of an indented part. */
const indent = (l) => { let n = 0; for (const c of l) { if (c === ' ') n++; else if (c === '\t') n += 8 - (n % 8); else if (c === '\n' || c === '\r' || c === '\f' || c === '\v') continue; else return n; if (n >= 200) return 200; } return -1; };
function settle(text, id, on, other, nice) {
  const n = id.length, run = (marks, s) => { let e = s; while (marks[e]) e++; return { s, e }; }, prev = (marks, r) => { const e = r.s - 1; let s = e; while (s > 0 && marks[s - 1]) s--; return { s, e }; }; let g = run(on, 0), o = run(other, 0);
  const slideUp = () => { if (g.s === 0 || id[g.s - 1] !== id[g.e - 1]) return false; g.s--; on[g.s] = true; g.e--; on[g.e] = false; while (g.s > 0 && on[g.s - 1]) g.s--; o = prev(other, o); return true; };
  const slideDown = () => { if (g.e >= n || id[g.s] !== id[g.e]) return false; on[g.s++] = false; on[g.e++] = true; while (on[g.e]) g.e++; o = run(other, o.e + 1); return true; };
  for (;;) {
    if (g.e > g.s) {
      let size, first, match; do { size = g.e - g.s; match = -1; while (slideUp()); first = g.e; if (o.e > o.s) match = g.e; while (slideDown()) if (o.e > o.s) match = g.e; } while (size !== g.e - g.s);
      if (g.e !== first) {
        if (match >= 0) while (o.e === o.s) slideUp();
        else if (nice) { let best = -1, score = null; for (let at = Math.max(first, g.e - size - 1, g.e - 100); at <= g.e; at++) { const p = cut(text, at), q = cut(text, at - size), s = [p[0] + q[0], p[1] + q[1]]; if (!score || Math.sign(s[0] - score[0]) * 60 + s[1] - score[1] <= 0) { score = s; best = at; } } while (g.e > best) slideUp(); }
      }
    }
    if (g.e >= n) return; g = run(on, g.e + 1); o = run(other, o.e + 1);
  }
}
/* How bad it is to start or end a block at this line: [indentation, penalty]. */
function cut(text, at) {
  const end = at >= text.length, here = end ? -1 : indent(text[at]); let before = -1, blankBefore = 0, after = -1, blankAfter = 0, pen = 0;
  for (let i = at - 1; i >= 0; i--) { before = indent(text[i]); if (before !== -1) break; if (++blankBefore === 20) { before = 0; break; } } for (let i = at + 1; i < text.length; i++) { after = indent(text[i]); if (after !== -1) break; if (++blankAfter === 20) { after = 0; break; } }
  if (before === -1 && blankBefore === 0) pen += 1; if (end) pen += 21; const post = here === -1 ? 1 + blankAfter : 0, blank = blankBefore + post; pen += -30 * blank + 6 * post; const level = here !== -1 ? here : after;
  if (level !== -1 && before !== -1 && level !== before) pen += level > before ? (blank ? 10 : -4) : after !== -1 && after > level ? (blank ? 17 : 24) : blank ? 17 : 23; return [level, pen];
}
/* The changed blocks: { a, an, b, bn }, positions and lengths in both files. */
export function changes(A, B, how) {
  const { gone, fresh } = compare(A, B, how), out = []; let i = 0, j = 0;
  while (i < A.length || j < B.length) { if (gone[i] || fresh[j]) { const c = { a: i, b: j }; while (gone[i]) i++; while (fresh[j]) j++; c.an = i - c.a; c.bn = j - c.b; out.push(c); } else { i++; j++; } }
  return out;
}
/* Hunks with context, as in a unified diff. */
export function hunks(A, B, context = 3, list = changes(A, B)) {
  const out = []; let last = -1, name = '';
  for (let k = 0; k < list.length;) {
    let e = k; while (e + 1 < list.length && list[e + 1].a - (list[e].a + list[e].an) <= 2 * context) e++; const f = list[k], l = list[e], a = Math.max(0, f.a - context), b = Math.max(0, f.b - context), a2 = Math.min(A.length, l.a + l.an + context), b2 = Math.min(B.length, l.b + l.bn + context), rows = [];
    for (let i = a - 1; i > last; i--) if (/^[A-Za-z_$]/.test(A[i])) { name = A[i].slice(0, 80).trimEnd(); break; } last = a - 1; let i = a;
    for (let c = k; c <= e; c++) { while (i < list[c].a) rows.push([' ', A[i++]]); for (let n = 0; n < list[c].an; n++) rows.push(['-', A[i++]]); for (let n = 0; n < list[c].bn; n++) rows.push(['+', B[list[c].b + n]]); } while (i < a2) rows.push([' ', A[i++]]);
    out.push({ a, an: a2 - a, b, bn: b2 - b, name, rows }); k = e + 1;
  }
  return out;
}
const span = (s, n) => `${n ? s + 1 : s}${n === 1 ? '' : `,${n}`}`;
export const hunkHead = (h) => `@@ -${span(h.a, h.an)} +${span(h.b, h.bn)} @@${h.name ? ` ${h.name}` : ''}\n`;
export const row = ([mark, l]) => (l.endsWith('\n') ? mark + l : `${mark}${l}\n\\ No newline at end of file\n`);

/* ---- three versions into one ---- */
/* names: labels for the conflict marks, size: how long the marks are. style: merge, diff3 or zdiff3. favor: ours or theirs settles conflicts. Returns { text, conflicts }. */
export function merge3(base, ours, theirs, { names = ['ours', 'base', 'theirs'], style = 'merge', favor = '', rare = true, size = 7 } = {}) {
  const how = { nice: false, rare }, O = lines(base), A = lines(ours), B = lines(theirs), left = changes(O, A, how), right = changes(O, B, how), parts = []; let i = 0, j = 0, da = 0, db = 0; // da, db: how far each side has moved against the base
  while (i < left.length || j < right.length) {
    const l = left[i], r = right[j];
    if (l && (!r || l.a + l.an < r.a)) { parts.push({ side: 1, o: l.a, on: l.an, a: l.b, an: l.bn, b: l.a + db, bn: l.an }); da += l.bn - l.an; i++; continue; }
    if (r && (!l || r.a + r.an < l.a)) { parts.push({ side: 2, o: r.a, on: r.an, a: r.a + da, an: r.an, b: r.b, bn: r.bn }); db += r.bn - r.an; j++; continue; }
    const o = Math.min(l.a, r.a), a = o + da, b = o + db; let end = Math.max(l.a + l.an, r.a + r.an), n1 = 0, n2 = 0; const from = [i, j];
    for (;;) { if (i < left.length && left[i].a <= end) { end = Math.max(end, left[i].a + left[i].an); da += left[i].bn - left[i].an; i++; n1++; } else if (j < right.length && right[j].a <= end) { end = Math.max(end, right[j].a + right[j].an); db += right[j].bn - right[j].an; j++; n2++; } else break; }
    const p = { side: 0, o, on: end - o, a, an: end + da - a, b, bn: end + db - b }, x = left[from[0]], y = right[from[1]];
    if (n1 === 1 && n2 === 1 && x.a === y.a && x.an === y.an && A.slice(p.a, p.a + p.an).join('') === B.slice(p.b, p.b + p.bn).join('')) p.side = 1; parts.push(p);
  }
  let out = []; const same = (p) => { const x = A.slice(p.a, p.a + p.an), y = B.slice(p.b, p.b + p.bn), c = changes(x, y, how); return c.map((h) => ({ side: 0, o: p.o, on: p.on, a: p.a + h.a, an: h.an, b: p.b + h.b, bn: h.bn })); }; // only what really differs stays in the conflict
  for (const p of parts) if (p.side || style === 'diff3' || !p.an || !p.bn) out.push(p); else out.push(...same(p));
  if (style === 'zdiff3') out = parts.map((p) => { if (p.side) return p; const q = { ...p }; while (q.an && q.bn && A[q.a] === B[q.b]) { q.a++; q.an--; q.b++; q.bn--; } while (q.an && q.bn && A[q.a + q.an - 1] === B[q.b + q.bn - 1]) { q.an--; q.bn--; } return q; });
  else if (style !== 'diff3') for (let k = 0; k + 1 < out.length;) { const p = out[k], q = out[k + 1]; if (!p.side && !q.side && q.a - (p.a + p.an) <= 3) { p.an = q.a + q.an - p.a; p.bn = q.b + q.bn - p.b; p.on = q.o + q.on - p.o; out.splice(k + 1, 1); } else k++; }
  const t = []; let at = 0, conflicts = 0; const put = (l) => { for (const x of l) t.push(x); }, end = (l) => { put(l); if (l.length && !l.at(-1).endsWith('\n')) t.push('\n'); };
  for (const p of out) {
    put(A.slice(at, p.a)); at = p.a + p.an; const x = A.slice(p.a, p.a + p.an), y = B.slice(p.b, p.b + p.bn); if (p.side === 1 || favor === 'ours') { put(x); continue; } if (p.side === 2 || favor === 'theirs') { put(y); continue; } if (favor === 'union') { end(x); put(y); continue; }
    conflicts++; const mark = (c) => c.repeat(size); t.push(`${mark('<')} ${names[0]}\n`); end(x); if (style !== 'merge') { t.push(`${mark('|')} ${names[1]}\n`); end(O.slice(p.o, p.o + p.on)); } t.push(`${mark('=')}\n`); end(y); t.push(`${mark('>')} ${names[2]}\n`);
  }
  put(A.slice(at)); return { text: t.join(''), conflicts };
}

/* How much of one file is still in the other, in 1/60000. Two thirds the same is about 40000. */
export function likeness(from, to) {
  if (from === to) return 60000; const size = (s) => bytes(s).length, n = size(from), m = size(to), max = Math.max(n, m); if (!n || !m) return 0;
  const chunks = (s) => { const c = new Map(); for (const l of lines(s)) { const d = bytes(l); for (let i = 0; i < d.length; i += 64) { if (i + 64 > d.length && !l.endsWith('\n')) break; /* a last line without its end does not count */ const k = d.slice(i, i + 64).join(); c.set(k, (c.get(k) || 0) + Math.min(64, d.length - i)); } } return c; }, x = chunks(from), y = chunks(to); let kept = 0; for (const [k, v] of x) kept += Math.min(v, y.get(k) || 0); return Math.floor((kept * 60000) / max);
}

/* ---- patterns ---- */
/* A path pattern as in .gitignore and in "git add '*.py'". deep: a star also takes slashes. */
const made = new Map();
export function pattern(p, deep = false) {
  const key = `${deep}${p}`; if (made.has(key)) return made.get(key); let r = '', i = 0;
  while (i < p.length) {
    const c = p[i++];
    if (c === '*') { if (p[i] === '*') { while (p[i] === '*') i++; if (p[i] === '/') { i++; r += '(?:.*/)?'; } else r += '.*'; } else r += deep ? '.*' : '[^/]*'; }
    else if (c === '?') r += deep ? '.' : '[^/]'; else if (c === '[') { const e = p.indexOf(']', i + (/[!^]/.test(p[i]) ? 2 : 1)); if (e < 0) r += '\\['; else { r += `[${p.slice(i, e).replace(/^[!^]/, '^').replace(/\\/g, '\\\\')}]`; i = e + 1; } }
    else if (c === '\\' && i < p.length) r += p[i++].replace(/[^\w\s]/g, '\\$&'); else r += c.replace(/[^\w\s]/g, '\\$&');
  }
  const re = new RegExp(`^${r}$`, 's'); made.set(key, re); return re;
}
export const wild = (p) => /[*?[]/.test(p);
/* A regular expression as grep and git write it. basic: + ? | ( ) { } only count with a backslash. */
export function grepRe(p, { extended = false, fixed = false, i = false, w = false } = {}) {
  let s = p; if (fixed) s = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); else if (!extended) s = p.replace(/\\([+?|(){}])|([+?|(){}])/g, (_, a, b) => a || `\\${b}`).replace(/^\*/, '\\*');
  s = s.replace(/\[\[:(\w+):\]\]/g, (m, n) => ({ space: '\\s', digit: '\\d', alpha: '[A-Za-z]', alnum: '[A-Za-z0-9]', upper: '[A-Z]', lower: '[a-z]' })[n] || m).replace(/\\</g, '\\b').replace(/\\>/g, '\\b'); return new RegExp(w ? `\\b(?:${s})\\b` : s, i ? 'i' : '');
}

/* ---- dates ---- */
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], two = (n) => String(n).padStart(2, '0');
export function date(t, style = 'default', now = t) {
  const d = new Date(t * 1000), Y = d.getUTCFullYear(), M = two(d.getUTCMonth() + 1), D = two(d.getUTCDate()), h = two(d.getUTCHours()), m = two(d.getUTCMinutes()), s = two(d.getUTCSeconds());
  if (style.startsWith('format:')) return style.slice(7).replace(/%([YmdHMSybBaAejFTRzZs%])/g, (_, c) => ({ Y, m: M, d: D, H: h, M: m, S: s, y: two(Y % 100), b: MONTH[d.getUTCMonth()], B: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()], a: DAY[d.getUTCDay()], A: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()], e: String(d.getUTCDate()).padStart(2), F: `${Y}-${M}-${D}`, T: `${h}:${m}:${s}`, R: `${h}:${m}`, z: '+0000', Z: '', s: String(t), '%': '%' })[c] ?? '');
  switch (style.replace(/-local$/, '')) {
    case 'iso': case 'iso8601': return `${Y}-${M}-${D} ${h}:${m}:${s} +0000`; case 'iso-strict': case 'iso8601-strict': return `${Y}-${M}-${D}T${h}:${m}:${s}Z`; case 'short': return `${Y}-${M}-${D}`; case 'raw': return `${t} +0000`; case 'unix': return `${t}`;
    case 'rfc': case 'rfc2822': return `${DAY[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTH[d.getUTCMonth()]} ${Y} ${h}:${m}:${s} +0000`; case 'relative': return ago(now - t); case 'human': return date(t); default: return `${DAY[d.getUTCDay()]} ${MONTH[d.getUTCMonth()]} ${d.getUTCDate()} ${h}:${m}:${s} ${Y} +0000`;
  }
}
export function ago(s) {
  const n = (v, u) => `${v} ${u}${v === 1 ? '' : 's'}`; if (s < 0) return 'in the future'; if (s < 90) return `${n(s, 'second')} ago`; let m = Math.floor((s + 30) / 60); if (m < 90) return `${n(m, 'minute')} ago`; const h = Math.floor((m + 30) / 60); if (h < 36) return `${n(h, 'hour')} ago`; const d = Math.floor((h + 12) / 24);
  if (d < 14) return `${n(d, 'day')} ago`; if (d < 70) return `${n(Math.floor((d + 3) / 7), 'week')} ago`; if (d < 365) return `${n(Math.floor((d + 15) / 30), 'month')} ago`; if (d < 1825) { const all = Math.floor((d * 12 * 2 + 365) / (365 * 2)), y = Math.floor(all / 12), r = all % 12; return r ? `${n(y, 'year')}, ${n(r, 'month')} ago` : `${n(y, 'year')} ago`; } return `${n(Math.floor((d + 183) / 365), 'year')} ago`;
}
/* "2026-03-02", "2026-03-02 14:00", "yesterday", "3 days ago", "2.weeks.ago", "@1772442000". Null when it is no date. */
export function when(text, now) {
  const s = text.trim().replace(/\./g, ' ').toLowerCase(); let m; if (/^@\d+/.test(s)) return Number(/\d+/.exec(s)[0]); if (s === 'now') return now;
  if ((m = /^(\d{4})[-/ ](\d\d?)[-/ ](\d\d?)(?:[t ]+(\d\d?):(\d\d)(?::(\d\d))?)?/.exec(s))) { const d = new Date(now * 1000), h = m[4] === undefined ? [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()] : [m[4], m[5], m[6] || 0]; return Date.UTC(m[1], m[2] - 1, m[3], ...h) / 1000; }
  if (s === 'yesterday') return now - 86400; if (s === 'midnight' || s === 'today') return s === 'today' ? now : now - (now % 86400); if (s === 'noon') return now - (now % 86400) + 43200;
  if ((m = /^(\d+|an?|one|two|three|last) *(second|minute|hour|day|week|month|year)s?(?: ago)?$/.exec(s))) { const n = { a: 1, an: 1, one: 1, two: 2, three: 3, last: 1 }[m[1]] ?? Number(m[1]), u = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800 }[m[2]]; if (u) return now - n * u; const d = new Date(now * 1000); if (m[2] === 'month') d.setUTCMonth(d.getUTCMonth() - n); else d.setUTCFullYear(d.getUTCFullYear() - n); return d / 1000; }
  const i = DAY.findIndex((d) => s.replace(/^last /, '').startsWith(d.toLowerCase())); if (i >= 0) { const d = new Date(now * 1000).getUTCDay(); return now - ((d - i + 7) % 7 || 7) * 86400; } return null;
}
