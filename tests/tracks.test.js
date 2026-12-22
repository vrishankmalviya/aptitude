const test = require('node:test');
const assert = require('node:assert');
const B = require('../js/topics.js');
const old = new Set(B.topics.map((t) => t.id));
require('../js/percent.js'); require('../js/aptitude.js'); require('../js/finance.js');
const guide = require('../js/guide.js');
const { check } = require('./check.js');

const nums = (s) => (s.match(/\d{1,3}(?:,\d{3})+(?!\d)|\d+(?:\.\d+)?/g) || []).map((x) => Number(x.replace(/,/g, '')));
const plain = (s) => s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => ' ^' + [...m].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('') + ' ');
const has = (q, a, x, y) => (q.includes(a) ? x : y);
const g = (a, b) => (b ? g(b, a % b) : a);
// First whole number that fits, by brute force.
const find = (ok, max = 100000) => { for (let i = 1; i <= max; i++) if (ok(i)) return i; throw Error('none'); };
const perms = (s) => (s.length < 2 ? [s] : [...new Set([...s].flatMap((c, i) => perms(s.slice(0, i) + s.slice(i + 1)).map((r) => c + r)))]);
const memo = {}, sum = (l) => l.reduce((a, b) => a + b, 0), same = (a, b) => Math.abs(a - b) < 1e-9;

const S = {
  pany: ([p, n]) => n * p / 100, pof: ([a, b]) => a / b * 100, fpc: ([a, b]) => a / b * 100,
  pupd: ([n, p], q) => n * (1 + has(q, 'Raise', p, -p) / 100), pchg: ([a, b]) => Math.abs(b / a - 1) * 100,
  updown: ([, a, b]) => 100 * (1 + a / 100) * (1 - b / 100), prev: ([p, b], q) => b / (1 + has(q, 'rise', p, -p) / 100),
  pmore: ([p], q) => { const A = 1 + has(q, 'more than B', p, -p) / 100; return Math.abs(1 / A - 1) * 100; },
  ppass: ([p, a, b]) => find((T) => same(T * p / 100, a + b)), ppart: ([p, b]) => find((T) => same(T - T * p / 100, b)),
  hcf: ([a, b]) => { let m; for (let i = 1; i <= a; i++) if (a % i === 0 && b % i === 0) m = i; return m; },
  lcm: ([a, b]) => find((i) => i % a === 0 && i % b === 0),
  unit: (n, q) => { const [a, p] = nums(plain(q)); let r = 1; for (let i = 0; i < p; i++) r = r * a % 10; return r; },
  rem: ([a, b, m]) => a * b % m, miss: (n, q) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => Number(q.split(' ')[0].replace('?', d)) % 9 === 0),
  fac: ([n]) => { let c = 0; for (let i = 1; i <= n; i++) if (n % i === 0) c++; return c; },
  sumn: (n, q) => { let s = 0; for (let i = 1; i <= n.at(-1); i++) s += q.includes('odd') ? 2 * i - 1 : i; return s; },
  share: ([t, a, b], q) => t * (q.includes('larger') ? Math.max(a, b) : Math.min(a, b)) / (a + b), ratio3: ([a, b, c, d, A]) => A * b / a * d / c,
  prop: ([a, c, b]) => c * b / a, partner: ([x, m, y, n, P]) => P * x * m / (x * m + y * n),
  mix: ([c, D, d, m]) => find((k) => same((k * c + D * d) / (k + D), m)), avgnew: ([n, m, w]) => w * (n + 1) - n * m,
  profit: ([c, s]) => Math.abs(s - c) / c * 100, sp: ([c, p], q) => c * (1 + has(q, 'profit', p, -p) / 100), cp: ([s, p], q) => s / (1 + has(q, 'profit', p, -p) / 100),
  disc: ([M, a, b]) => M * (1 - a / 100) * (1 - b / 100), mark: ([u, d]) => ((1 + u / 100) * (1 - d / 100) - 1) * 100, si: ([P, r, t]) => P * r / 100 * t,
  work2: ([a, b]) => 1 / (1 / a + 1 / b), alone: ([t, a]) => 1 / (1 / t - 1 / a), men: ([m, d, n]) => m * d / n, left: ([a, b, t]) => (1 - t / a - t / b) * b,
  eff: ([k, d], q) => { const b = 1 / (d * (k + 1)); return has(q, 'does A', 1 / (k * b), 1 / b); }, part: ([a, b, t]) => t / a + t / b, pipes: ([a, b]) => 1 / (1 / a - 1 / b),
  dst: ([d, m]) => d / (m / 60), avsp: ([a, b]) => 2 / (1 / a + 1 / b), train: ([L, v]) => L / (v / 3.6), plat: ([L, v, P]) => (L + P) / (v / 3.6),
  boat: ([d, u], q) => has(q, 'still', (d + u) / 2, (d - u) / 2), meet: (n, q) => (q.includes('chases') ? n[2] / (n[0] - n[1]) : n[0] / (n[1] + n[2])),
  lin: (n, q) => find((x) => { const [l, r] = q.split('.')[0].split(' = ').map((s) => eval(s.replace(/(\d+)x/g, '$1*x').replace(/^x| x/g, ' x'))); return l === r; }, 99),
  sumdiff: ([s, d], q) => find((x) => (q.includes('larger') ? 2 * x - d === s : 2 * x + d === s)), quad: (n, q) => { const [b, c] = nums(q.replace('x²', '')); return Math.max(...[...Array(200).keys()].filter((x) => x * x - b * x + c === 0)); },
  pow: (n, q) => { const v = nums(plain(q)); return q[0] === '(' ? v[1] * v[2] : v[1] + v[3] - v[5]; },
  apn: ([n, a, b]) => { let x = a; for (let i = 1; i < n; i++) x += b - a; return x; }, aps: ([n, a, b]) => sum([...Array(n).keys()].map((i) => a + i * (b - a))),
  ages: ([k, t, j]) => find((x) => k * x + t === j * (x + t)),
  perm: ([r, n]) => { let p = 1; for (let i = 0; i < r; i++) p *= n - i; return p; }, word: (n, q) => { const w = q.match(/of ([A-Z]+)/)[1]; return memo[w] ??= perms(w).length; },
  comb: ([r, n]) => { let c = 0; for (let m = 0; m < 1 << n; m++) if (m.toString(2).split('1').length - 1 === r) c++; return c; },
  shakes: ([n]) => { let c = 0; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) c++; return c; },
  ball: ([r, b], q) => (q.includes('One') ? r / (r + b) : r / (r + b) * (r - 1) / (r + b - 1)), dice: ([s]) => { let c = 0; for (let i = 1; i < 7; i++) for (let j = 1; j < 7; j++) c += i + j === s; return c / 36; },
  both: ([T, a, b, n]) => a + b + n - T,
  rect: ([a, b], q) => has(q, 'area', a * b, a + a + b + b), tri: ([a, b]) => a * b / 2, pyth: ([a, b], q) => (q.startsWith('The') ? Math.hypot(a, b) : Math.sqrt(a * a - b * b)),
  circ: ([r], q) => has(q, 'area', r * r * 22 / 7, 2 * r * 22 / 7), poly: ([n]) => (n - 2) * 180 / n, box: ([a, b, c], q) => has(q, 'volume', a * b * c, 2 * a * b + 2 * b * c + 2 * a * c), cyl: ([r, h]) => 22 / 7 * r * r * h,
  series: (s) => { if (s.length === 5) return 3 * s[4] - 3 * s[3] + s[2]; const k = (s[3] - s[2]) / (s[2] - s[1]); return s[3] * k + s[1] - s[0] * k; },
  clock: ([h, m]) => { const d = Math.abs(5.5 * m - 30 * h) % 360; return Math.min(d, 360 - d); },
  days: (n, q) => { const m = q.match(/from (\d+ \w+) to (\d+ \w+)/); return (Date.parse(`${m[2]} 2023 UTC`) - Date.parse(`${m[1]} 2023 UTC`)) / 864e5; },
  code: (n, q) => sum([...q.match(/of ([A-Z]+)/)[1]].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(c) + 1)), walk: ([a, b, c]) => Math.hypot(a - c, b),
  med: (l, q) => { const o = [...l].sort((a, b) => a - b); return has(q, 'Median', o[(o.length - 1) / 2], o.at(-1) - o[0]); },
  data: (n, q, { table }) => { const r = Object.fromEntries(table.rows.map((x) => [x[0], x])), who = Object.keys(r).filter((x) => q.includes(x)).sort((a, b) => q.indexOf(a) - q.indexOf(b)).map((x) => r[x]); return q.includes('all sell') ? sum(table.rows.map((x) => x[1])) : q.includes('%') ? (who[0][2] / who[0][1] - 1) * 100 : who[0][1] + who[0][2] - who[1][1] - who[1][2]; },
  gm: ([s, c]) => (1 - c / s) * 100, ebit: ([s, a, b, c]) => s - a - b - c, ebitda: (l) => sum(l), ebm: ([e, d, s]) => (e + d) / s * 100, nm: ([b, t, s]) => b * (1 - t / 100) / s * 100,
  eps: ([n, d, s]) => (n - d) / s, bep: ([F, p, v]) => F / (p - v), roe: ([n, e]) => n / e * 100, roa: ([n, l, e]) => n / (l + e) * 100, roce: ([e, a, l]) => e / (a - l) * 100,
  de: ([a, b, e]) => (a + b) / e, quick: ([a, s, l]) => (a - s) / l, cover: ([e, d, r]) => e / (d * r / 100), dupont: ([m, t, l]) => m * t * l,
  pe: ([p, n, s]) => p / (n / s), ev: ([s, p, d, c]) => s * p + d - c, evx: ([m, d, c, e]) => (m + d - c) / e, val: ([e, k, d, c]) => e * k - d + c,
  yield: ([e, o, p]) => e * o / p, pv: ([b, , r]) => b / (1 + r / 100) ** 2, perp: ([c, gr, r]) => c / ((r - gr) / 100),
};
for (const t of B.topics.filter((x) => !old.has(x.id))) check(t, (q, full) => S[t.id](nums(q), q, full));

test('every level has seven topics, a guide chapter and unique ids', () => {
  assert.strictEqual(new Set(B.topics.map((t) => t.id)).size, B.topics.length);
  for (const l of B.levels) {
    assert.strictEqual(B.topics.filter((t) => t.level === l.n).length, 7, l.name);
    assert.ok(guide.chapters[l.n].idea.length && guide.chapters[l.n].facts.length, l.name);
  }
});
