/* Compares two result sets and says what differs in words a learner can use. */
const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(v) && !/^-?0\d/.test(v) ? Number(v) : null);
export const cellKey = (v) => {
  if (v === null || v === undefined) return '\u0000null';
  const n = num(v); if (n !== null) return n === 0 ? '0' : Number(n.toPrecision(9)).toString();
  return String(v).replace(/^((?:\d{4}-\d\d-\d\d[ T])?\d\d:\d\d:\d\d)\.(\d*?)0*$/, (m, a, b) => (b ? `${a}.${b}` : a)).replace(/^(\d{4}-\d\d-\d\d) 00:00:00$/, '$1').trimEnd();
};
const same = (a, b) => { const x = num(a), y = num(b); return x !== null && y !== null ? Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(y)) : cellKey(a) === cellKey(b); };
const sameRow = (a, b) => a.length === b.length && a.every((v, i) => same(v, b[i]));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/* SQL without comments, strings and everything in brackets: OVER (ORDER BY ...) and subqueries do not sort the result. */
const outside = (sql) => { let s = sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:[^']|'')*'/g, "''"); for (let prev; prev !== s;) { prev = s; s = s.replace(/\([^()]*\)/g, ' '); } return s; };
const SORT = /\border\s+by\b/i;
/* Does the last statement sort its result? */
export const isOrdered = (sql) => SORT.test(outside(sql).split(';').filter((x) => x.trim()).at(-1) || '');
/* Does anything in here sort a result? A query that is put together as a string may. */
export const sorts = (sql) => SORT.test(outside(sql)) || SORT.test((sql.replace(/--.*$/gm, '').match(/'(?:[^']|'')*'/g) || []).join(' '));
/* Two neighbours that are equal in everything the query sorts by may swap places at any time. Looks at sort keys that are columns of the result; anything else is left alone. */
export function openTie(sql, set) {
  const last = outside(sql).split(';').filter((x) => SORT.test(x)).at(-1); if (!last) return ''; const keys = last.split(/\border\s+by\b/i).at(-1).split(/\b(?:limit|offset|fetch|for|option|go)\b/i)[0].split(',').map((k) => k.replace(/\b(asc|desc|nulls\s+(first|last))\b/gi, '').trim());
  const at = keys.map((k) => { if (/^\d+$/.test(k)) return Number(k) - 1; const m = /^(?:\w+\.)*["[]?(\w+)["\]]?$/.exec(k); return m ? set.columns.findIndex((c) => String(c).toLowerCase() === m[1].toLowerCase()) : -1; });
  if (!at.length || at.some((i) => i < 0 || i >= set.columns.length)) return ''; const i = set.rows.findIndex((r, n) => n && at.every((c) => same(r[c], set.rows[n - 1][c])) && !sameRow(r, set.rows[n - 1]));
  return i < 0 ? '' : `The rows are right, but their order is luck: rows ${i} and ${i + 1} are equal in ${at.map((c) => set.columns[c]).join(' and ')}, so they may swap places. Sort by everything the question names.`;
}
/* by: the columns that decide the order. Rows that are equal in them may come in any order. */
export function compareSets(got, want, ordered, by) {
  if (!got) return { ok: false, why: 'Your code returned no rows to look at. End with a SELECT.' };
  if (got.columns.length !== want.columns.length) return { ok: false, why: `Return ${plural(want.columns.length, 'column')} (${want.columns.join(', ')}). Yours has ${got.columns.length}${got.columns.length ? ` (${got.columns.join(', ')})` : ''}.` };
  const names = want.columns.map((c, i) => [c, got.columns[i]]).filter(([a, b]) => a.toLowerCase() !== String(b).toLowerCase()), note = names.length ? `Right numbers. The question asked for the column ${names.length > 1 ? 'names' : 'name'} ${names.map(([a]) => a).join(', ')}.` : '';
  if (ordered) {
    const n = Math.min(got.rows.length, want.rows.length);
    for (let i = 0; i < n; i++) if (!sameRow(got.rows[i], want.rows[i])) {
      const k = (r) => r.map(cellKey).join('\u0001'), sameSet = got.rows.length === want.rows.length && [...got.rows].map(k).sort().join('\u0002') === [...want.rows].map(k).sort().join('\u0002');
      const at = sameSet && by ? by.map((c) => want.columns.findIndex((x) => x.toLowerCase() === c)) : [];
      if (at.length && at.every((c) => c >= 0) && got.rows.every((r, j) => at.every((c) => same(r[c], want.rows[j][c])))) return { ok: true, note };
      if (sameSet) return { ok: false, row: i, why: `The rows are right but the order is not. Row ${i + 1} should be (${want.rows[i].map(shown).join(', ')}).` };
      const c = got.rows[i].findIndex((v, j) => !same(v, want.rows[i][j])); return { ok: false, row: i, col: c, why: `Row ${i + 1}, column ${want.columns[c]}: expected ${shown(want.rows[i][c])}, got ${shown(got.rows[i][c])}.` };
    }
    if (got.rows.length !== want.rows.length) return { ok: false, why: `Expected ${plural(want.rows.length, 'row')}, got ${got.rows.length}.` };
    return { ok: true, note };
  }
  const left = [...want.rows], extra = []; got.rows.forEach((r, i) => { const j = left.findIndex((w) => sameRow(r, w)); if (j < 0) extra.push(i); else left.splice(j, 1); });
  if (!extra.length && !left.length) return { ok: true, note };
  const bits = []; if (got.rows.length !== want.rows.length) bits.push(`Expected ${plural(want.rows.length, 'row')}, got ${got.rows.length}.`);
  if (left.length) bits.push(`Missing: (${left[0].map(shown).join(', ')})${left.length > 1 ? ` and ${left.length - 1} more` : ''}.`); if (extra.length) bits.push(`Should not be there: (${got.rows[extra[0]].map(shown).join(', ')})${extra.length > 1 ? ` and ${extra.length - 1} more` : ''}.`);
  return { ok: false, row: extra[0], why: bits.join(' ') };
}
export const shown = (v) => (v === null || v === undefined ? 'NULL' : String(v));
/* "uses:" and "avoid:" rules in a question look at the code with comments and strings taken out. */
export function rules(q, code, lang) {
  const plain = code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace({ py: /#.*$/gm, cpp: /\/\/.*$/gm, cs: /\/\/.*$/gm }[lang] || /--.*$/gm, ' ');
  if (q.uses) for (const r of q.uses.split(/\s*,\s*/)) if (!new RegExp(r, 'i').test(plain)) return `This one asks for ${r.replace(/\\[bs(]\+?|\\/g, ' ').trim()}. Your code does not use it.`;
  if (q.avoid) for (const r of q.avoid.split(/\s*,\s*/)) if (new RegExp(r, 'i').test(plain)) return `This one is meant to be done without ${r.replace(/\\[bs(]\+?|\\/g, ' ').trim()}.`;
  return '';
}
