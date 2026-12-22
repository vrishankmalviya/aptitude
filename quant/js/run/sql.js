/* Postgres and T-SQL on one in-browser database. */
import { ddl } from '../market.js';
import { Engine } from '../tsql/engine.js';
import { compareSets, isOrdered, rules } from './compare.js';

const raw = (v) => v;
const PARSERS = { 16: (v) => v === 't' || v === 'true', 20: (v) => { const n = Number(v); return Number.isSafeInteger(n) ? n : v; }, 1082: raw, 1083: raw, 1114: raw, 1184: raw, 1186: raw, 1700: raw, 114: raw, 3802: raw, 1007: raw, 1009: raw, 1231: raw, 1022: raw, 1015: raw, 1115: raw, 1182: raw, 199: raw, 3807: raw };

/* Cuts a script at top-level semicolons, minding quotes, comments and $$ bodies. */
export function statements(src) {
  const out = []; let from = 0, i = 0; const push = (end) => { const t = src.slice(from, end); if (t.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').trim()) { const lead = t.length - t.trimStart().length; out.push({ sql: t.trim(), at: from + lead }); } from = end + 1; };
  while (i < src.length) {
    const c = src[i];
    if (c === "'" || c === '"') { const e = c; i++; while (i < src.length && (src[i] !== e || src[i + 1] === e)) i += src[i] === e ? 2 : 1; i++; continue; }
    if (c === '-' && src[i + 1] === '-') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); i = i < 0 ? src.length : i + 2; continue; }
    if (c === '$') { const m = /^\$\w*\$/.exec(src.slice(i)); if (m) { const e = src.indexOf(m[0], i + m[0].length); i = e < 0 ? src.length : e + m[0].length; continue; } }
    if (c === ';') { push(i); i++; continue; }
    i++;
  }
  push(src.length); return out;
}
const lineAt = (src, pos) => src.slice(0, pos).split('\n').length;

export class SqlRunner {
  constructor(db) { this.db = db; }
  static async create(db) { const r = new SqlRunner(db); r.engine = await Engine.create(db); return r; }
  async fresh(lang, q, variant) {
    if (lang === 'tsql') { await this.engine.reset(); if (q.tables?.length) this.must(await this.engine.run(ddl('tsql', q.tables, variant))); if (q.setup) this.must(await this.engine.run(q.setup)); return; }
    try { await this.db.exec('ROLLBACK'); } catch { /* no transaction */ }
    await this.db.exec('DISCARD ALL'); await this.db.exec('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; SET search_path = public; SET timezone = \'UTC\';'); if (q.tables?.length) await this.db.exec(ddl('sql', q.tables, variant)); if (q.setup) await this.db.exec(q.setup); await this.db.exec('ANALYZE');
  }
  must(out) { const e = out.find((x) => x.type === 'error'); if (e) throw new Error(`Could not set up the tables: ${e.message}`); }
  async script(lang, code, seconds) {
    if (lang === 'tsql') return this.engine.run(code, { seconds });
    const out = []; let open = false, failed = false;
    for (const s of statements(code)) {
      try {
        const r = await this.db.query(s.sql, [], { rowMode: 'array', parsers: PARSERS }), word = /^\s*(\w+)/.exec(s.sql.replace(/^(\s*(--.*\n|\/\*[\s\S]*?\*\/))+/, ''))?.[1].toUpperCase() || '';
        const undone = failed && /^(COMMIT|END)$/.test(word); // Postgres answers ROLLBACK to a COMMIT after an error
        if (/^(BEGIN|START)$/.test(word)) open = true; if (/^(COMMIT|END|ABORT)$/.test(word) || (word === 'ROLLBACK' && !/\bTO\b/i.test(s.sql))) open = failed = false; else if (word === 'ROLLBACK') failed = false;
        if (r.fields.length) out.push({ type: 'rows', columns: r.fields.map((f) => f.name), rows: r.rows.map((x) => x.map((v) => (v instanceof Uint8Array ? `\\x${[...v].map((b) => b.toString(16).padStart(2, '0')).join('')}` : v))) });
        else out.push({ type: 'count', text: undone ? 'ROLLBACK' : /^(INSERT|UPDATE|DELETE|MERGE)$/.test(word) ? `${word} ${r.affectedRows ?? 0}` : word === 'WITH' ? `${r.affectedRows ?? 0} rows changed` : s.sql.split(/\s+/).slice(0, 2).join(' ').toUpperCase() });
      } catch (e) {
        if (!e.code) throw e; out.push({ type: 'error', message: e.message, detail: e.detail, hint: e.hint, line: lineAt(code, s.at + (Number(e.position) || 1) - 1), code: e.code }); if (!open) break; failed = true;
      }
    }
    if (open) out.push({ type: 'note', text: 'A transaction is still open. COMMIT or ROLLBACK is missing.' });
    return out;
  }
  async run({ lang, code, q = {}, variant = 'a' }) { await this.fresh(lang, q, variant); return { out: await this.script(lang, code, 12) }; }
  /* Grades against the model answer, on the visible rows and on a second hidden set. */
  async check({ lang, code, q }) {
    const checks = []; let shownOut; const want = q.code[lang], broken = rules(q, code, lang);
    for (const variant of q.tables?.length ? ['a', 'b'] : ['a']) {
      const go = async (src) => { await this.fresh(lang, q, variant); const out = await this.script(lang, src, 12); const err = out.find((x) => x.type === 'error'); if (!q.verify) return { out, err, sets: out.filter((x) => x.type === 'rows') }; if (this.engine.tran) await this.engine.rollback(); const v = await this.script(lang, q.verify, 12); return { out, err, sets: v.filter((x) => x.type === 'rows'), after: v.find((x) => x.type === 'error') }; };
      const model = await go(want), mine = await go(code); shownOut ||= mine.out; const where = variant === 'a' ? 'The rows you see' : 'Different rows, same tables';
      const errorsWanted = q.output === 'errors', text = (o) => o.filter((x) => x.type === 'error' || x.type === 'print').map((x) => (x.type === 'error' ? `Msg ${x.number ?? x.code}` : x.text.trim())).join('\n');
      if (mine.err && !errorsWanted && !(q.stops && model.err)) { checks.push({ label: where, ok: false, why: `It stopped with an error on line ${mine.err.line}: ${mine.err.message}` }); break; }
      if (mine.after && !model.after) { checks.push({ label: where, ok: false, why: `Your code ran, but the check after it failed: ${mine.after.message}` }); break; }
      if (q.output && text(mine.out) !== text(model.out)) { checks.push({ label: where, ok: false, why: 'The messages are not the ones expected.', got: text(mine.out) || '(nothing printed)', want: text(model.out) }); break; }
      const W = q.verify ? model.sets : model.sets.slice(-1), G = q.verify ? mine.sets : mine.sets.slice(-1); let bad = null, note = '';
      for (let i = 0; i < W.length && !bad; i++) { const r = compareSets(G[i], W[i], q.order ? q.order === 'yes' : isOrdered(q.verify ? '' : want)); if (r.ok) note ||= r.note; else bad = { ...r, got: G[i], want: W[i] }; }
      if (bad) { checks.push({ label: where, ok: false, why: bad.why, row: bad.row, gotSet: bad.got, wantSet: bad.want, variant }); break; }
      checks.push({ label: where, ok: true, note });
    }
    if (broken && checks.every((c) => c.ok)) checks.push({ label: 'How it is written', ok: false, why: broken });
    return { out: shownOut, checks };
  }
}
