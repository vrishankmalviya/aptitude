/* Does the check notice wrong queries? Plants typical mistakes in every SQL and T-SQL answer, one at a time, and lists those that still count as right.
   node tools/mutants.mjs [name ...] [--jobs=4] */
import { fork } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TRACKS, parseModule } from '../js/parse.js';

const root = fileURLToPath(new URL('../content/', import.meta.url)), args = process.argv.slice(2), names = args.filter((a) => !a.startsWith('--')), LANG = ['sql', 'tsql'];
export const questions = () => TRACKS.flatMap((t) => fs.readdirSync(root + t.id).filter((f) => f.endsWith('.md')).sort().flatMap((f) => { const m = parseModule(fs.readFileSync(`${root}${t.id}/${f}`, 'utf8'), t.id, f); return m.questions.flatMap((q) => LANG.filter((l) => q.langs.includes(l) && q.code[l]).map((lang) => ({ lang, q: { tables: m.tables, ...q } }))); })).filter(({ q }) => !names.length || names.some((n) => q.id.includes(n)));

const TOKEN = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"[^"]*"|\[\w+\]|\$\$|[A-Za-z_@#][\w@#$]*|\d+(?:\.\d+)?|<=|>=|<>|!=|::|\|\||\s+|[^\s]/g;
const STOP = new Set('AND OR GROUP ORDER HAVING LIMIT WINDOW UNION EXCEPT INTERSECT JOIN LEFT RIGHT FULL CROSS INNER OUTER WHERE WHEN THEN ELSE END OPTION FETCH OFFSET ; , RETURNING ON BEGIN SET IF PRINT SELECT INSERT UPDATE DELETE'.split(' '));
/* Every way to get one thing wrong: [what, code]. */
export function mutants(code) {
  const t = code.match(TOKEN), up = t.map((x) => x.toUpperCase()), solid = t.map((x) => !/^(\s+|--.*|\/\*[\s\S]*)$/.test(x)), depth = []; let d = 0; up.forEach((x, i) => { if (x === ')') d--; depth[i] = d; if (x === '(') d++; });
  const next = (i, n = 1) => { for (let j = i + 1; j < t.length; j++) if (solid[j] && !--n) return j; return -1; }, prev = (i) => { for (let j = i - 1; j >= 0; j--) if (solid[j]) return j; return -1; }, close = (i) => { for (let j = i + 1; j < t.length; j++) if (up[j] === ')' && depth[j] === depth[i]) return j; return t.length - 1; };
  const out = new Map(), add = (what, from, to, text = '') => { const s = [...t.slice(0, from), text, ...t.slice(to + 1)].join(''); if (s !== code && !out.has(s)) out.set(s, what); }, swap = (i, text) => add(`${t[i]} becomes ${text}`, i, i, text), until = (i, stop) => { let j = i; while (j + 1 < t.length && depth[j + 1] >= depth[i] && !(depth[j + 1] === depth[i] && stop.has(up[j + 1]))) j++; return j; };
  const pieces = (i) => { const end = until(i, new Set([...STOP].filter((x) => x !== ',' && x !== 'AND' && x !== 'OR').concat('ROWS', 'RANGE', 'GROUPS'))), l = [[i, i - 1]]; for (let j = i; j <= end; j++) if (t[j] === ',' && depth[j] === depth[i]) { l.at(-1)[1] = j - 1; l.push([j + 1, j]); } l.at(-1)[1] = end; return l; };
  // The length of a type, SELECT 1 inside EXISTS, and the state of an error change nothing worth noticing.
  const harmless = (i) => { let j = i; while (j >= 0 && depth[j] >= depth[i]) j--; if (depth[i] > 0 && /^(DECIMAL|NUMERIC|N?VARCHAR|N?CHAR|DATETIME2|TIMESTAMP|TIME|FLOAT|VARBINARY)$/.test(up[prev(j)] || '')) return true; if (up[prev(i)] === 'SELECT' && ['FROM', 'WHERE'].includes(up[next(i)])) return true; for (let k = i; k >= 0 && t[k] !== ';'; k--) if (['THROW', 'RAISERROR'].includes(up[k])) return true; return false; };
  t.forEach((_, i) => {
    const x = up[i], n = next(i), m = next(i, 2);
    if ({ '<': 1, '<=': 1, '>': 1, '>=': 1 }[x]) swap(i, { '<': '<=', '<=': '<', '>': '>=', '>=': '>' }[x]);
    if (x === 'DISTINCT' && up[prev(i)] !== 'IS' && up[prev(i)] !== 'NOT') add('no DISTINCT', i, i); if (x === 'IS' && up[n] === 'DISTINCT') add('<> instead of IS DISTINCT FROM', i, m, '<>'); if (x === 'IS' && up[n] === 'NOT' && up[m] === 'DISTINCT') add('= instead of IS NOT DISTINCT FROM', i, next(i, 3), '=');
    if (x === 'JOIN') { const p = prev(i), o = up[p] === 'OUTER' ? prev(p) : p; if (['LEFT', 'FULL', 'RIGHT'].includes(up[o])) { add(`JOIN instead of ${up[o]} JOIN`, o, i, 'JOIN'); if (up[o] === 'FULL') add('LEFT JOIN instead of FULL JOIN', o, i, 'LEFT JOIN'); } else if (up[p] !== 'CROSS') add('LEFT JOIN instead of JOIN', up[p] === 'INNER' ? p : i, i, 'LEFT JOIN'); }
    if (x === 'APPLY') swap(prev(i), up[prev(i)] === 'CROSS' ? 'OUTER' : 'CROSS'); if (x === 'UNION') { if (up[n] === 'ALL') add('UNION instead of UNION ALL', i, n, 'UNION'); else swap(i, 'UNION ALL'); }
    if (x === 'WITH' && up[n] === 'TIES') add('no WITH TIES', i, n); for (const [a, b] of [['ROW_NUMBER', 'RANK'], ['RANK', 'DENSE_RANK'], ['RANK', 'ROW_NUMBER'], ['DENSE_RANK', 'RANK'], ['DENSE_RANK', 'ROW_NUMBER'], ['LAG', 'LEAD'], ['LEAD', 'LAG'], ['FIRST_VALUE', 'LAST_VALUE'], ['LAST_VALUE', 'FIRST_VALUE'], ['MIN', 'MAX'], ['MAX', 'MIN'], ['SUM', 'AVG'], ['ROWS', 'RANGE'], ['STDEV', 'STDEVP'], ['STDDEV_SAMP', 'STDDEV_POP']]) if (x === a && (a === 'ROWS' ? up[n] === 'BETWEEN' || up[n] === 'UNBOUNDED' : t[n] === '(')) swap(i, b);
    if (x === 'COUNT' && t[n] === '(' && t[m] !== '*') add('COUNT(*)', n, close(n), '(*)');
    if (['COALESCE', 'ISNULL', 'NULLIF', 'ROUND'].includes(x) && t[n] === '(') { const c = until(m, new Set([','])); if (c < close(n)) add(`no ${x}`, i, close(n), `(${t.slice(n + 1, c + 1).join('')})`); }
    if (x === 'DESC') add('no DESC', i, i); if (x === 'FILTER' && t[n] === '(') add('no FILTER', i, close(n)); if (x === 'ELSE') add('no ELSE', i, until(i, new Set(['END'])));
    if (x === '1.0' && t[n] === '*') add('no 1.0 *', i, n); if (x === '*' && t[n] === '1.0') add('no * 1.0', i, n); if (x === '::' && /^(NUMERIC|FLOAT8|DECIMAL|DOUBLE)$/.test(up[n])) add(`no ::${t[n]}`, i, up[n] === 'DOUBLE' || t[m] === '(' ? (t[m] === '(' ? close(m) : m) : n); if (/^\d+\.0$/.test(x) && x !== '1.0') swap(i, x.slice(0, -2));
    if (/^\d+$/.test(x) && t[i - 1] !== '.' && Number(x) < 1000 && !harmless(i)) { swap(i, String(Number(x) + 1)); if (x !== '0') swap(i, String(Number(x) - 1)); }
    if (x === 'PARTITION' && up[n] === 'BY') { const l = pieces(m); add('no PARTITION BY', i, l.at(-1)[1]); }
    if (x === 'ORDER' && up[n] === 'BY') { const l = pieces(m); if (l.length > 1) l.forEach(([a, b], k) => add(`not sorted by ${t.slice(a, b + 1).join('').trim()}`, k ? a - 1 : a, k ? b : b + 1)); else if (depth[i] === 0) add('no ORDER BY', i, l[0][1]); }
    if (x === 'AND' || x === 'OR') { let b = 0; for (let j = i - 1; j >= 0 && depth[j] >= depth[i] && !(depth[j] === depth[i] && STOP.has(up[j])); j--) if (depth[j] === depth[i] && up[j] === 'BETWEEN') b = 1; if (!b) add(`without: ${t.slice(i, until(i, STOP) + 1).join('').replace(/\s+/g, ' ').trim()}`, i, until(i, STOP)); }
    if (x === 'WHERE' || x === 'HAVING') { let e = until(i, STOP); const q = t.slice(i, e + 1).join('').replace(/\s+/g, ' ').trim(); if (up.slice(i, e + 1).some((y, k) => y === 'BETWEEN' && depth[i + k] === depth[i])) e = until(e + 1, STOP); if (up[e + 1] === 'AND') add(`without the first: ${q}`, n, e + 1); else if (up[e + 1] !== 'OR') add(`without: ${q}`, i, e); }
  });
  return [...out].map(([s, what]) => [what, s]);
}

if (process.send) {
  const { sql } = await import('./engines.mjs'), e = await sql(), all = questions(), made = {};
  process.on('message', async ([k, i]) => { const { q, lang } = all[k]; made[k] ||= mutants(q.code[lang]); let right = false; try { const r = await e.check({ lang, code: made[k][i][1], q }); right = !r.error && r.checks.length > 0 && r.checks.every((c) => c.ok); } catch { /* it does not run, so it is noticed */ } process.send([k, i, right]); });
  process.send('ready');
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = questions(), jobs = Number(args.find((a) => a.startsWith('--jobs='))?.slice(7) || 4), todo = all.flatMap(({ q, lang }, k) => mutants(q.code[lang]).map(([what], i) => ({ k, i, what }))), planted = todo.length, missed = all.map(() => []);
  // One engine per lane. A query that never ends blocks its engine, so the clock runs out here: the page stops it too, and it counts as noticed.
  const lane = () => new Promise((done) => { const w = fork(fileURLToPath(import.meta.url), names, { silent: true }); let now, clock; const again = () => { clearTimeout(clock); w.removeAllListeners(); w.kill('SIGKILL'); done(lane()); }; const give = () => { clearTimeout(clock); now = todo.shift(); if (!now) { w.removeAllListeners(); w.kill(); return done(); } w.send([now.k, now.i]); clock = setTimeout(again, 6000); }; w.on('message', (m) => { if (m !== 'ready' && m[2]) missed[m[0]].push(now.what); give(); }); w.on('exit', again); });
  await Promise.all(Array.from({ length: Math.min(jobs, planted) }, lane)); let n = 0;
  all.forEach(({ q, lang }, k) => { n += missed[k].length; if (missed[k].length) console.log(`${q.id} ${lang}\n${missed[k].map((x) => `    ${x}`).join('\n')}`); }); console.log(`${all.length} answers, ${planted} planted mistakes, ${planted - n} noticed, ${n} not`);
}
