/* Runs T-SQL scripts: control flow, variables, transactions and procedures here, queries on Postgres. */
import { batches, lex, TsqlError } from './lexer.js';
import { lateColumn } from './bind.js';
import { Parser } from './parser.js';
import { Gen, Q, S, pgType, isText } from './gen.js';
import { HELPERS } from './helpers.js';

export { TsqlError };
const raw = (v) => v;
// Dates, decimals and big integers stay as text so nothing is rounded on the way out.
const PARSERS = { 1082: raw, 1083: raw, 1114: raw, 1184: raw, 1700: raw, 20: raw, 2950: raw, 16: (v) => (v === 't' || v === 'true' ? 1 : 0), 3802: raw, 114: raw };
const OPTS = { rowMode: 'array', parsers: PARSERS };
const BATCH_ENDING = new Set([245, 241, 242, 8114, 248, 206, 208, 207, 8120, 195, 137, 1087, 8144, 4104, 209, 1033, 8155, 164, 156, 102, 3930, 8117, 402, 174, 4145, 213, 109, 110, 2714, 2715, 8145, 217]);
const COMPILE = new Set([207, 208, 8120, 209, 4104, 195, 206, 402, 8117, 1033, 8155, 164, 174, 213, 109, 110, 4112, 10753, 5308, 137, 1087]);
const BYTES = { INT: 4, INTEGER: 4, BIGINT: 8, SMALLINT: 2, TINYINT: 1, BIT: 1, REAL: 4, MONEY: 8, SMALLMONEY: 4, DATE: 3, DATETIME: 8, SMALLDATETIME: 4, UNIQUEIDENTIFIER: 16, XML: -1, SYSNAME: 256, ROWVERSION: 8, TIMESTAMP: 8 };
/* The storage size of a type, as COL_LENGTH reports it. */
const bytes = (t) => {
  const n = t?.args?.[0], step = (x, a, b, c) => (x < 3 ? a : x < 5 ? b : c); switch (t?.base) {
    case 'DECIMAL': case 'NUMERIC': case 'DEC': { const p = n ?? 18; return p < 10 ? 5 : p < 20 ? 9 : p < 29 ? 13 : 17; } case 'FLOAT': return (n ?? 53) < 25 ? 4 : 8;
    case 'TIME': return step(n ?? 7, 3, 4, 5); case 'DATETIME2': return step(n ?? 7, 6, 7, 8); case 'DATETIMEOFFSET': return step(n ?? 7, 8, 9, 10);
    case 'CHAR': case 'VARCHAR': case 'BINARY': case 'VARBINARY': return String(n).toUpperCase() === 'MAX' ? -1 : n ?? 1; case 'NCHAR': case 'NVARCHAR': return String(n).toUpperCase() === 'MAX' ? -1 : 2 * (n ?? 1); default: return BYTES[t?.base] ?? 8;
  }
};
/* The T-SQL type behind a column that SELECT INTO made, from what Postgres calls it. */
const likely = (t = '') => { const [, name, args] = /^([a-z ]+?)(?:\(([\d,]+)\))?(?: without time zone)?$/.exec(t) || []; const base = { integer: 'INT', bigint: 'BIGINT', smallint: 'SMALLINT', numeric: 'DECIMAL', 'double precision': 'FLOAT', real: 'REAL', date: 'DATE', timestamp: 'DATETIME2', time: 'TIME', 'character varying': 'VARCHAR', character: 'CHAR', uuid: 'UNIQUEIDENTIFIER' }[name]; return base ? { base, args: args?.split(',').map(Number), raw: base.toLowerCase() } : { base: 'VARCHAR', args: ['MAX'], raw: 'varchar' }; };
const TERMINATED = new Set([515, 547, 2601, 2627, 2628, 33504]);
class Leave extends Error { constructor() { super('batch ended'); } }

export class Engine {
  constructor(db) { this.db = db; this.dateFirst = 7; }
  static async create(db) { await db.exec(HELPERS); const e = new Engine(db); await e.reset(); return e; }

  async reset() {
    try { await this.db.exec('ROLLBACK'); } catch { /* nothing open */ }
    const r = await this.db.query(`SELECT nspname FROM pg_namespace WHERE nspname NOT LIKE 'pg\\_%' AND nspname NOT IN ('information_schema', 'tsql', 'public')`);
    await this.db.exec(`${r.rows.map((x) => `DROP SCHEMA ${Q(x.nspname).replace(x.nspname.toLowerCase(), x.nspname)} CASCADE;`).join('')} DISCARD TEMP; CREATE SCHEMA dbo; SET search_path = tsql, pg_catalog, dbo;`); for (const k of this.context?.keys() || []) await this.context_(k, '');
    Object.assign(this, { tables: new Map(), constraints: new Map(), procs: new Map(), funcs: new Map(), views: new Set(), triggers: new Map(), types: new Map(), seqs: new Set(), names: new Map(), temps: [new Map()], tran: 0, doomed: false, rowcount: 0, error: 0, lastIdentity: null, caught: null, cursors: new Map(), fetch: -1, out: [], depth: 0, aliasChecks: [], nocount: false, xactAbort: false, nTemp: 0, dateFirst: 7, identityOn: null, capture: null, policies: new Map(), context: new Map() });
  }

  /* ---------- Entry point ---------- */
  async run(src, { seconds = 12 } = {}) {
    this.out = []; this.deadline = Date.now() + seconds * 1000;
    let list;
    try { list = batches(src); } catch (e) { this.report(this.wrap(e)); return this.out; }
    for (const b of list) for (let n = 0; n < b.times; n++) {
      try { await this.batch(b.toks, { vars: new Map(), tries: 0, line0: b.toks[0].line - 1 }); } catch (e) { if (!(e instanceof Leave)) throw e; }
      if (this.doomed) { await this.rollback(); this.report(new TsqlError(3998, 'Uncommittable transaction is detected at the end of the batch. The transaction is rolled back.')); }
    }
    if (this.tran) this.say(`Note: ${this.tran} transaction${this.tran > 1 ? 's are' : ' is'} still open. COMMIT or ROLLBACK is missing.`, 'note');
    return this.out;
  }
  async batch(toks, scope) {
    let list;
    scope.src = toks;
    try { list = new Parser(toks).script(); this.checkBatch(list, scope); } catch (e) { const t = this.wrap(e); if (scope.nested) { t.line -= 0; throw t; } this.error = t.number; this.report(t); throw new Leave(); }
    return this.list(list, scope);
  }
  checkBatch(list, scope) {
    const early = lateColumn(list, (parts) => { const t = this.table(parts, scope); return t ? Object.assign(new Set(t.cols.map((c) => c.name)), { takes: t.cols.filter((c) => !c.identity && !c.computed).length }) : null; });
    if (early) throw new TsqlError(early.number, early.number === 213 ? 'Column name or number of supplied values does not match table definition.' : `Invalid column name '${early.name}'.`, { line: early.line });
    list.forEach((s, i) => { if (['proc', 'func', 'createview', 'trigger'].includes(s.k) && (i > 0 || (s.k === 'createview' && list.length > 1))) { const w = { proc: 'CREATE/ALTER PROCEDURE', func: 'CREATE FUNCTION', createview: 'CREATE VIEW', trigger: 'CREATE TRIGGER' }[s.k]; throw new TsqlError(111, `'${w}' must be the first statement in a query batch.`, { line: s.line, severity: 15 }); } });
  }
  say(text, type = 'message') { this.out.push({ type, text }); }
  report(e) { this.out.push({ type: 'error', number: e.number, message: e.message, line: e.line, severity: e.severity, state: e.state, proc: e.proc }); }
  wrap(e) { if (e instanceof TsqlError) return e; if (e?.code && e.severity) return this.pgError(e); throw e; }
  shown(name) { this.names.set(name.toLowerCase(), name); }

  /* ---------- Statement list and error rules ---------- */
  async list(list, scope) {
    for (const s of list) {
      if (Date.now() > this.deadline) throw this.stop();
      try {
        const r = await this.stmt(s, scope);
        if (!['if', 'while', 'block', 'try', 'declare', 'print'].includes(s.k) && !r) this.error = 0;
        if (r) return r;
      } catch (x) {
        if (x instanceof Leave) throw x;
        const e = this.wrap(x);
        if (!e.line) e.line = s.line;
        if (e.at === undefined) { e.at = scope; if (scope.proc && !e.proc) e.proc = scope.proc; }
        this.error = e.number;
        if (scope.tries > 0 || scope.nested) throw e;
        this.report(e); const ends = e.abort || BATCH_ENDING.has(e.number) || (this.xactAbort && !e.raised);
        if (e.ended) this.say('The statement has been terminated.', 'print'); if (!ends && !e.thrown && !e.raised && (TERMINATED.has(e.number) || (['insert', 'update', 'delete'].includes(s.k) && e.number > 8000))) this.say('The statement has been terminated.', 'print');
        if (ends) { if (this.tran && (this.xactAbort || !COMPILE.has(e.number))) await this.rollback(); throw new Leave(); }
      }
    }
    return null;
  }
  stop() { return Object.assign(new Error('Stopped: the script ran past the time limit. Look for a loop that never ends.'), { name: 'Timeout' }); }
  async stmt(s, scope) { const f = this[`s_${s.k}`]; if (!f) throw new TsqlError(0, `The practice engine does not run ${s.k}.`, { line: s.line }); if (this.doomed && ['insert', 'update', 'delete', 'merge', 'createtable', 'truncate', 'altertable', 'createindex', 'drop'].includes(s.k)) throw new TsqlError(3930, 'The current transaction cannot be committed and cannot support operations that write to the log file. Roll back the transaction.', { line: s.line }); return f.call(this, s, scope); }

  /* ---------- Talking to Postgres ---------- */
  async pg(sql) {
    const guard = this.tran > 0;
    if (guard) await this.db.exec('SAVEPOINT "$s"');
    try { const r = await this.db.query(sql, [], OPTS); if (guard) await this.db.exec('RELEASE SAVEPOINT "$s"'); return r; }
    catch (e) { if (guard) await this.db.exec('ROLLBACK TO SAVEPOINT "$s"; RELEASE SAVEPOINT "$s"'); if (globalThis.TSQL_DEBUG) console.log('PG>', sql, '\n  ', e.message); throw this.pgError(e); }
  }
  async atomic(fn) { // several Postgres statements that succeed or fail together
    const own = this.tran === 0; await this.db.exec(own ? 'BEGIN' : 'SAVEPOINT "$a"'); if (own) this.tran = 1;
    try { const r = await fn(); if (own) this.tran = 0; await this.db.exec(own ? 'COMMIT' : 'RELEASE SAVEPOINT "$a"'); return r; }
    catch (e) { if (own) { if (this.tran) { this.tran = 0; await this.db.exec('ROLLBACK'); } } else if (this.tran) await this.db.exec('ROLLBACK TO SAVEPOINT "$a"; RELEASE SAVEPOINT "$a"'); throw e; }
  }
  pgError(e) {
    const c = e.code || '', m = e.message || String(e), T = (n, msg, o) => new TsqlError(n, msg, o); const show = (n) => (n || '').split('.').map((x) => this.names.get(x.toLowerCase()) || x).join('.');
    const table = e.table ? (e.table[0] === '#' || e.table[0] === '@' ? e.table.split('~')[0] : `dbo.${show(e.table)}`) : '';
    if (/^T\d{4}$/.test(c)) return T(Number(c.slice(1)), m);
    switch (c) {
      case 'RLS01': return T(33504, `The attempted operation failed because the target object 'practice.dbo.${show(m)}' has a block predicate that conflicts with this operation. If the operation is performed on a view, the block predicate might be enforced on the underlying table. Modify the operation to target only the rows that are allowed by the block predicate.`);
      case '23505': { const v = /\)=\((.*)\) (already exists|conflicts|is duplicated)/s.exec(e.detail || '')?.[1] ?? ''; const con = this.constraints.get(e.constraint); const pk = con ? con.pk : /^pk/i.test(e.constraint || ''); const name = show(e.constraint); if (this.verb === 'ALTER TABLE') return T(1505, `The CREATE UNIQUE INDEX statement terminated because a duplicate key was found for the object name '${table}' and the index name '${name}'. The duplicate key value is (${v}).`); if (con?.index) return T(2601, `Cannot insert duplicate key row in object '${table}' with unique index '${name}'. The duplicate key value is (${v}).`, { severity: 14 }); return T(2627, `Violation of ${pk ? 'PRIMARY' : 'UNIQUE'} KEY constraint '${name}'. Cannot insert duplicate key in object '${table}'. The duplicate key value is (${v}).`, { severity: 14 }); }
      case '23503': { const del = /is still referenced/.test(e.detail || ''); return T(547, `The ${del ? this.verb || 'DELETE' : this.verb || 'INSERT'} statement conflicted with the ${del ? 'REFERENCE' : 'FOREIGN KEY'} constraint "${show(e.constraint)}". The conflict occurred in database "practice", table "${del ? table : `dbo.${show(/table "([^"]+)"/.exec(e.detail || '')?.[1] || '')}`}"${this.conCol(e.constraint)}.`); }
      case '23514': return T(547, `The ${this.verb || 'INSERT'} statement conflicted with the CHECK constraint "${show(e.constraint)}". The conflict occurred in database "practice", table "${table}"${this.conCol(e.constraint)}.`);
      case '23502': return T(515, `Cannot insert the value NULL into column '${show(e.column)}', table '${table[0] === '#' || table[0] === '@' ? '' : 'practice.'}${table}'; column does not allow nulls. ${this.verb || 'INSERT'} fails.`);
      case '22012': return T(8134, 'Divide by zero error encountered.');
      case '22001': return T(2628, 'String or binary data would be truncated. The text is longer than the column.');
      case '22003': return T(8115, /numeric field/.test(m) ? 'Arithmetic overflow error converting numeric to data type numeric.' : `Arithmetic overflow error converting expression to data type ${/bigint/.test(m) ? 'bigint' : 'int'}.`);
      case '22P02': { const x = /type (\w[\w ]*): "(.*)"/s.exec(m); if (x && /integer|bigint|smallint/.test(x[1])) return T(245, `Conversion failed when converting the varchar value '${x[2]}' to data type int.`); if (x && x[1] === 'uuid') return T(8169, 'Conversion failed when converting from a character string to uniqueidentifier.'); return T(8114, 'Error converting data type varchar to numeric.'); }
      case '22007': case '22008': return T(241, 'Conversion failed when converting date and/or time from character string.');
      case '2201E': case '2201F': return T(3623, 'An invalid floating point operation occurred.');
      case '42P01': { const n = /relation "([^"]+)"/.exec(m)?.[1] ?? ''; const miss = /missing FROM-clause entry for table "([^"]+)"/.exec(m); if (miss) return T(4104, `The multi-part identifier "${miss[1]}" could not be bound.`); return T(208, `Invalid object name '${show(n.replace(/^dbo\./, ''))}'.`); }
      case '3F000': return T(2760, m); case '42P07': { const n = /"([^"]+)"/.exec(m)?.[1] ?? ''; return T(2714, `There is already an object named '${show(n)}' in the database.`); }
      case '42703': { const n = /column "?([^" ]+)"? /.exec(m)?.[1] ?? ''; return T(207, `Invalid column name '${show(n.split('.').at(-1))}'.`); }
      case '42702': return T(209, `Ambiguous column name '${show(/"([^"]+)"/.exec(m)?.[1] ?? '')}'.`);
      case '42712': return T(1013, `The objects or aliases in the FROM clause have the same exposed name '${show(/"([^"]+)"/.exec(m)?.[1] ?? '')}'. Use correlation names to distinguish them.`);
      case '42803': { const col = /column "([^"]+)" must appear/.exec(m)?.[1]; if (col) return T(8120, `Column '${show(col)}' is invalid in the select list because it is not contained in either an aggregate function or the GROUP BY clause.`); if (/window function/.test(m)) return T(4109, 'Windowed functions cannot be used in the context of another windowed function or aggregate.', { severity: 15 }); if (/WHERE/.test(m)) return T(147, 'An aggregate may not appear in the WHERE clause unless it is in a subquery contained in a HAVING clause or a select list, and the column being aggregated is an outer reference.', { severity: 15 }); return T(130, 'Cannot perform an aggregate function on an expression containing an aggregate or a subquery.', { severity: 15 }); }
      case '42P10': if (/SELECT DISTINCT/.test(m)) return T(145, 'ORDER BY items must appear in the select list if SELECT DISTINCT is specified.', { severity: 15 }); if (/position (\d+)/.test(m)) return T(108, `The ORDER BY position number ${/position (\d+)/.exec(m)[1]} is out of range of the number of items in the select list.`, { severity: 15 }); break;
      case '42P20': return T(4108, 'Windowed functions can only appear in the SELECT or ORDER BY clauses.', { severity: 15 });
      case '21000': return /MERGE/.test(m) ? T(8672, 'The MERGE statement attempted to UPDATE or DELETE the same row more than once. This happens when a target row matches more than one source row. A MERGE statement cannot UPDATE/DELETE the same row of the target table multiple times. Refine the ON clause to ensure a target row matches at most one source row, or use the GROUP BY clause to group the source rows.') : T(512, 'Subquery returned more than 1 value. This is not permitted when the subquery follows =, !=, <, <= , >, >= or when the subquery is used as an expression.');
      case '42601': if (/each UNION|INTERSECT|EXCEPT/.test(m)) return T(205, 'All queries combined using a UNION, INTERSECT or EXCEPT operator must have an equal number of expressions in their target lists.'); if (/subquery must return only one column/.test(m)) return T(116, 'Only one expression can be specified in the select list when the subquery is not introduced with EXISTS.'); if (/INSERT has (more|fewer)/.test(m)) return T(/more expressions/.test(m) ? 110 : 109, 'The number of columns in the INSERT statement does not match the number of values supplied.', { severity: 15 }); break;
      case '42804': { const r = /recursive query "([^"]+)" column (\d+) has type/.exec(m); if (r) return T(240, `Types don't match between the anchor and the recursive part in column ${r[2]} of recursive query "${show(r[1])}".`); break; }
      case '0A000': { const t = /cannot truncate a table referenced/.test(m); if (t) return T(4712, `Cannot truncate table '${this.last || ''}' because it is being referenced by a FOREIGN KEY constraint.`); if (/DISTINCT is not implemented for window/.test(m)) return T(10759, 'Use of DISTINCT is not allowed with the OVER clause.', { severity: 15 }); break; }
      case '42883': { const f = /function (sum|avg|stddev\w*|var\w*)\((character varying|text|character|date|timestamp[^)]*)\)/.exec(m); if (f) return T(8117, `Operand data type ${/char|text/.test(f[2]) ? 'varchar' : f[2] === 'date' ? 'date' : 'datetime2'} is invalid for ${f[1]} operator.`); }
        if (/operator does not exist/.test(m)) return T(402, `The data types are incompatible in this expression (${m.replace(/^operator does not exist: /, '')}).`); break;
      case '54001': return T(217, 'Maximum stored procedure, function, trigger, or view nesting level exceeded (limit 32).');
      default:
    }
    return T(0, `${m} (reported by the practice engine)`);
  }

  conCol(name) { const c = this.constraints.get((name || '').toLowerCase())?.cols; return c?.length === 1 ? `, column '${c[0]}'` : ''; }

  /* ---------- Session values ---------- */
  sysvar(n) {
    switch (n) {
      case '@@rowcount': return String(this.rowcount); case '@@trancount': return String(this.tran); case '@@error': return String(this.error); case '@@identity': return this.lastIdentity === null ? 'NULL::numeric' : String(this.lastIdentity);
      case '@@fetch_status': return String(this.fetch); case '@@nestlevel': return String(this.depth); case '@@spid': return '51'; case '@@version': return "'Microsoft SQL Server practice engine (runs in your browser)'::text"; case '@@servername': return "'BROWSER'::text"; case '@@datefirst': return String(this.dateFirst); case '@@max_precision': return '38';
      default: throw new TsqlError(137, `Must declare the scalar variable "${n}".`, { severity: 15, abort: true });
    }
  }
  xactState() { return this.tran === 0 ? 0 : this.doomed ? -1 : 1; }
  tempName(n) { const k = n.toLowerCase(); for (let i = this.temps.length - 1; i >= 0; i--) if (this.temps[i].has(k)) return this.temps[i].get(k); return k; }
  key(parts) { return parts.length > 1 ? `${parts.at(-2)}.${parts.at(-1)}`.toLowerCase() : `dbo.${parts[0]}`.toLowerCase(); }
  table(parts, scope) { const n = parts.at(-1); if (n[0] === '#') return this.tables.get(this.tempName(n)); if (n[0] === '@') return this.tables.get(scope.vars.get(n)?.table); return this.tables.get(this.key(parts)); }
  objectId(gen, a) {
    const e = a[0]; if (e.k !== 'str') return `tsql.object_id(tsql.str(${gen.x(e)}), ${a[1]?.k === 'str' ? `'${a[1].v.toUpperCase().replace(/[^A-Z]/g, '')}'` : 'NULL'})`; const p = e.v.replace(/[[\]]/g, '').split('.').filter(Boolean); const n = p.at(-1).toLowerCase(); const type = a[1]?.k === 'str' ? a[1].v.toUpperCase() : null;
    const has = n[0] === '#' ? this.tables.has(this.tempName(n)) : ((!type || type === 'U') && this.tables.has(this.key(p.slice(-2)))) || ((!type || type === 'P') && this.procs.has(this.key(p.slice(-2)))) || ((!type || /^(FN|IF|TF)$/.test(type)) && this.funcs.has(this.key(p.slice(-2)))) || ((!type || type === 'V') && this.views.has(this.key(p.slice(-2)))) || (type === 'TR' && [...this.triggers.values()].flat().some((t) => t.key === this.key(p.slice(-2))));
    const own = n[0] === '#' ? this.tables.has(this.tempName(n)) && Q(this.tempName(n)) : this.tables.has(this.key(p.slice(-2))) && this.key(p.slice(-2)).split('.').map(Q).join('.');
    return !has ? 'NULL::int' : own && (!type || type === 'U') ? `to_regclass('${own.replace(/'/g, "''")}')::oid::int` : '1001';
  }
  /* COL_LENGTH: the bytes of a column, NULL when the table or the column is not there. Scripts ask it before they add a column. */
  colLength(gen, a) {
    const cols = (t) => t.cols.map((c) => [c.name, bytes(c.type)]), text = (e) => (e?.k === 'str' ? e.v.toLowerCase() : null), name = text(a[1]), of = text(a[0])?.replace(/[[\]]/g, '') ?? null; if (a.length !== 2) throw new TsqlError(174, 'The col_length function requires 2 argument(s).', { severity: 15 });
    const pick = (t) => (name !== null ? String(cols(t).find(([n]) => n === name)?.[1] ?? 'NULL') : `CASE lower(tsql.str(${gen.x(a[1])})) ${cols(t).map(([n, b]) => `WHEN '${n.replace(/'/g, "''")}' THEN ${b}`).join(' ')} END`);
    if (of !== null) { const p = of.split('.').filter(Boolean), t = p.length && (p.at(-1)[0] === '#' ? this.tables.get(this.tempName(p.at(-1))) : this.tables.get(this.key(p.slice(-2)))); return `(${t ? pick(t) : 'NULL'})::smallint`; }
    return `(CASE regexp_replace(lower(tsql.str(${gen.x(a[0])})) COLLATE "C", '^dbo\\.|[][]', '', 'g') ${[...this.tables].filter(([k]) => k.startsWith('dbo.')).map(([k, t]) => `WHEN '${k.slice(4).replace(/'/g, "''")}' THEN ${pick(t)}`).join(' ')} END)::smallint`;
  }
  scalarCall(gen, f) {
    const def = this.funcs.get(this.key([f.schema, f.name])); if (!def || def.kind !== 'scalar') throw new TsqlError(4121, `Cannot find either column "${f.schema}" or the user-defined function or aggregate "${f.schema}.${this.names.get(f.name.toLowerCase()) || f.name}", or the name is ambiguous.`);
    if (f.args.length < def.params.length) throw new TsqlError(313, `An insufficient number of arguments were supplied for the procedure or function ${f.schema}.${def.name.at(-1)}.`);
    return `${def.name.length > 1 ? def.name.map(Q).join('.') : `dbo.${Q(def.name[0])}`}(${def.params.map((p, i) => f.args[i].k === 'default' ? gen.x(p.dflt) : gen.cast({ k: 'cast', e: f.args[i], type: p.type })).join(', ')})`;
  }
  tableFunction(gen, t, as) {
    const def = this.funcs.get(this.key(t.name)); if (!def) throw new TsqlError(208, `Invalid object name '${t.name.join('.')}'.`);
    if (def.kind === 'scalar') throw new TsqlError(208, `Invalid object name '${t.name.join('.')}'.`); if (def.kind === 'multi') gen.no('multi-statement table functions; write it as an inline function (RETURNS TABLE AS RETURN ...)', t.line);
    if (t.args.length !== def.params.length) throw new TsqlError(t.args.length < def.params.length ? 313 : 8144, t.args.length < def.params.length ? `An insufficient number of arguments were supplied for the procedure or function ${t.name.join('.')}.` : `Procedure or function ${t.name.join('.')} has too many arguments specified.`);
    const id = `$a${++this.nTemp}`; const names = new Map(def.params.map((p, i) => [p.name, `"${id}"."p${i}"`])); const inner = new Gen(this, { vars: new Map(def.params.map((p) => [p.name, { type: p.type, val: null }])), names });
    const body = inner.query(def.q, { derived: true, named: def.name.at(-1) }); const args = def.params.map((p, i) => `${gen.cast({ k: 'cast', e: t.args[i].k === 'default' ? p.dflt || { k: 'null' } : t.args[i], type: p.type })} AS "p${i}"`);
    return `LATERAL (SELECT "$f".* FROM (SELECT ${args.join(', ') || '1 AS "p0"'}) "${id}", LATERAL (${body}) "$f")${as || ` AS ${Q(def.name.at(-1))}`}`;
  }
  temporal(gen, t) { return gen.no('system-versioned temporal tables', t.line); }

  /* ---------- Row-level security ---------- */
  /* The condition one predicate puts on a row. pre is what stands before a column name. */
  predicate(x, pre) {
    const t = this.tables.get(this.key(x.table)), names = new Map(), vars = new Map(); x.args.forEach((c, i) => { names.set(`@c${i}`, `${pre}${Q(c)}`); vars.set(`@c${i}`, { type: t.cols.find((y) => y.name === c.toLowerCase()).type, val: null }); });
    const was = this.inRule; this.inRule = true; try { return `EXISTS (SELECT 1 FROM ${this.tableFunction(new Gen(this, { vars, names }), { name: x.fn, args: x.args.map((_, i) => ({ k: 'var', name: `@c${i}` })) }, ' AS "$ok"')})`; } finally { this.inRule = was; }
  }
  /* What the security policies let through when a table is read. Empty when there is none. */
  rule(gen, parts, pre) { if (this.inRule || !this.policies.size) return ''; const key = this.key(parts); return [...this.policies.values()].filter((p) => p.on).flatMap((p) => p.list).filter((x) => x.kind === 'filter' && this.key(x.table) === key).map((x) => this.predicate(x, pre)).join(' AND '); }
  async s_policy(s, scope) {
    const key = this.key(s.name), full = this.full(s.name), had = this.policies.get(key); if (s.how === 'drop') { if (!this.policies.delete(key) && !s.ifx) throw new TsqlError(3701, `Cannot drop the security policy '${full}', because it does not exist or you do not have permission.`, { severity: 11 }); await this.blocks(scope); return null; }
    if (s.how === 'create' && had) throw new TsqlError(2714, `There is already an object named '${s.name.at(-1)}' in the database.`); if (s.how === 'alter' && !had) throw new TsqlError(33268, `Cannot find the object "${full}" because it does not exist or you do not have permissions.`); const now = { name: s.name.at(-1), on: s.on ?? had?.on, list: [...(had?.list || [])] };
    for (const x of s.items) {
      const t = this.table(x.table, scope); if (!t) throw new TsqlError(33268, `Cannot find the object "${this.full(x.table)}" because it does not exist or you do not have permissions.`); if (x.act === 'DROP') { now.list = now.list.filter((y) => !(y.kind === x.kind && y.when === x.when && this.key(y.table) === this.key(x.table))); continue; }
      const f = this.funcs.get(this.key(x.fn)); if (!f || f.kind === 'scalar') throw new TsqlError(208, `Invalid object name '${x.fn.join('.')}'.`); if (!f.bound) throw new TsqlError(4513, `Cannot schema bind security policy '${full}'. '${this.full(x.fn)}' is not schema bound.`); const c = x.args.find((n) => !t.cols.some((y) => y.name === n.toLowerCase())); if (c) throw new TsqlError(207, `Invalid column name '${c}'.`); now.list.push(x);
    }
    this.policies.set(key, now); await this.blocks(scope); return null;
  }
  /* BLOCK predicates are triggers in Postgres. */
  async blocks(scope) {
    await this.db.exec(`DO $b$ DECLARE r record; BEGIN FOR r IN SELECT tgname, tgrelid::regclass::text AS t FROM pg_trigger WHERE tgname LIKE '$block%' LOOP EXECUTE format('DROP TRIGGER %I ON %s', r.tgname, r.t); END LOOP; END $b$`); let n = 0;
    for (const p of this.policies.values()) if (p.on) for (const x of p.list.filter((y) => y.kind === 'block')) for (const w of x.when ? [x.when] : ['AFTER INSERT', 'AFTER UPDATE', 'BEFORE UPDATE', 'BEFORE DELETE']) { const [when, verb] = w.split(' '), id = `"$block${++n}"`; await this.db.exec(`CREATE OR REPLACE FUNCTION tsql.${id}() RETURNS trigger LANGUAGE plpgsql AS $b$ BEGIN IF NOT (${this.predicate(x, when === 'AFTER' ? 'NEW.' : 'OLD.')}) THEN RAISE EXCEPTION USING ERRCODE = 'RLS01', MESSAGE = ${S(x.table.at(-1))}; END IF; RETURN ${verb === 'DELETE' ? 'OLD' : 'NEW'}; END $b$; CREATE TRIGGER ${id} BEFORE ${verb} ON ${this.gen(scope).name(x.table)} FOR EACH ROW EXECUTE FUNCTION tsql.${id}()`); }
  }
  context_(k, v) { return this.db.query("SELECT set_config('desk.k' || md5($1::text), $2::text, false)", [k, v]); }
  async setContext(s, scope) {
    const pick = (i, name) => s.args.find((a) => a.name === name) || (s.args[i] && !s.args[i].name ? s.args[i] : null), at = (i, name) => { const a = pick(i, name); if (!a) throw Object.assign(new TsqlError(201, `Procedure or function 'sp_set_session_context' expects parameter '${name}', which was not supplied.`), { proc: 'sp_set_session_context' }); return this.value(a.e, scope); };
    const k = String(await at(0, '@key')), v = await at(1, '@value'), ro = pick(2, '@read_only') && Number(await this.value(pick(2, '@read_only').e, scope)) === 1, low = k.toLowerCase(); if (this.context.get(low)) throw Object.assign(new TsqlError(15664, `Cannot set key '${k}' in the session context. The key has been set as read_only for this session.`), { proc: 'sp_set_session_context' }); this.context.set(low, !!ro); await this.context_(low, v === null ? '' : String(v)); return null;
  }

  /* ---------- Queries ---------- */
  gen(scope) { this.aliasChecks = []; return new Gen(this, scope); }
  // PIVOT and UNPIVOT need the column list of their source before SQL can be written.
  async prepare(node, gen, ctes = []) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) await this.prepare(n, gen, ctes); return; }
    if (node.k === 'query' && node.ctes?.length) { const seen = [...ctes]; for (const c of node.ctes) { await this.prepare(c.q, gen, seen); seen.push(c); } ctes = seen; for (const [k, v] of Object.entries(node)) if (k !== 'ctes') await this.prepare(v, gen, ctes); return; }
    for (const [k, v] of Object.entries(node)) if (k !== 'gen' && k !== 'toks') await this.prepare(v, gen, ctes);
    if ((node.k === 'pivot' || node.k === 'unpivot') && !node.cols) { const g = new Gen(this, gen.scope); const pre = ctes.length ? g.with(ctes) : ''; ctes.forEach((c) => g.ctes.some((x) => x.name === c.name.toLowerCase()) || g.ctes.push({ name: c.name.toLowerCase() })); const r = await this.pg(`${pre}SELECT * FROM ${g.t(node.src)} LIMIT 0`); node.cols = r.fields.map((f) => f.name); }
  }
  async checkAliases() {
    for (const c of this.aliasChecks.splice(0)) { const g = c.gen; const keep = g.ctes; g.ctes = c.ctes; try { await this.pg(`${g.prefix(c.ctes)}SELECT ${Q(c.name)} FROM ${c.from.map((t) => g.t(t)).join(', ')} LIMIT 0`); } catch (e) { if (e.number === 207) throw new TsqlError(207, `Invalid column name '${c.name}'.`, { line: c.line }); } finally { g.ctes = keep; } }
  }
  async select(q, scope) { const g = this.gen(scope); await this.prepare(q, g); const sql = g.query(q); await this.checkAliases(); return this.pg(sql); }
  result(r) {
    const rows = r.rows.map((row) => row.map((v, i) => this.cell(v, r.fields[i].dataTypeID)));
    // A DECIMAL column has one scale for all its rows. ISNULL(price, 0) gives 0.00 when prices have two decimals.
    r.fields.forEach((f, i) => { if (f.dataTypeID !== 1700) return; const places = (v) => (typeof v === 'string' && v.includes('.') ? v.length - v.indexOf('.') - 1 : 0), most = Math.max(0, ...rows.map((x) => places(x[i]))); if (most) for (const x of rows) if (/^-?\d+(\.\d+)?$/.test(x[i] ?? '')) x[i] = `${x[i]}${places(x[i]) ? '' : '.'}${'0'.repeat(most - places(x[i]))}`; });
    return { type: 'rows', columns: r.fields.map((f) => this.names.get(f.name) ?? f.name), rows };
  }
  cell(v, oid) { if (v === null || v === undefined) return null; if (oid === 20) { const n = Number(v); return Number.isSafeInteger(n) ? n : v; } if (oid === 1700) { const m = /^(-?\d+)\.(\d{7,})$/.exec(v); return m ? `${m[1]}.${m[2].slice(0, 6)}` : v; } if (v instanceof Uint8Array) return `0x${[...v].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()}`; if (v && typeof v === 'object') return JSON.stringify(v); return v; }
  emit(r) { const set = this.result(r); if (this.capture) { this.capture.push(set); return set; } this.out.push(set); return set; }
  affected(n) { this.rowcount = n; if (!this.nocount) this.say(`(${n} row${n === 1 ? '' : 's'} affected)`, 'count'); }

  async s_select(s, scope) {
    const core = s.q.body.k === 'core' ? s.q.body : null;
    if (core?.items.some((i) => i.assign)) {
      if (core.items.some((i) => !i.assign)) throw new TsqlError(141, 'A SELECT statement that assigns a value to a variable must not be combined with data-retrieval operations.', { severity: 15 });
      const selfRef = core.from && core.items.some((i) => JSON.stringify(i.e).includes(`"name":"${i.assign}"`)); if (selfRef) return this.accumulate(s, core, scope);
      const items = core.items; const q = { ...s.q, body: { ...core, items: items.map((i, k) => ({ e: this.typed(i.e, scope.vars.get(i.assign)), as: `v${k}` })) } };
      const r = await this.select(q, scope); const last = r.rows.at(-1); if (last) for (let k = 0; k < items.length; k++) this.setVar(scope, items[k].assign, last[k]);
      this.rowcount = r.rows.length; return null;
    }
    if (core?.into) {
      const name = core.into; const g = this.gen(scope); await this.prepare(s.q, g); const q = { ...s.q, body: { ...core, into: null } }; let sql; try { sql = g.query(q, { named: name.at(-1) }); } catch (e) { if (e.number === 8155) throw new TsqlError(1038, 'An object or column name is missing or empty. For SELECT INTO statements, verify each column has a name. For other statements, look for empty alias names. Aliases defined as "" or [] are not allowed. Change the alias to a valid name.', { severity: 15 }); throw e; } await this.checkAliases(); const dest = this.newTable(name, scope);
      const r = await this.pg(`CREATE ${dest.temp ? 'TEMP ' : ''}TABLE ${dest.sql} AS ${sql}`); const d = await this.pg(`SELECT * FROM ${dest.sql} LIMIT 0`); const types = new Map((await this.pg(`SELECT attname, format_type(atttypid, atttypmod) AS t FROM pg_attribute WHERE attrelid = '${dest.sql.replace(/'/g, "''")}'::regclass AND attnum > 0`)).rows.map((x) => [x[0], x[1]])); this.tables.set(dest.key, { cols: d.fields.map((f) => ({ name: f.name, type: likely(types.get(f.name)) })) }); const n = r.affectedRows || (await this.pg(`SELECT count(*) FROM ${dest.sql}`)).rows[0][0]; this.affected(Number(n)); return null;
    }
    const r = await this.select(s.q, scope); const set = this.emit(r); if (!this.capture) this.affected(set.rows.length); else this.rowcount = set.rows.length; return null;
  }
  // SELECT @s = @s + col FROM t : row by row, the old concatenation trick.
  async accumulate(s, core, scope) {
    const vars = core.items.map((i) => i.assign); const names = new Map(); const uses = new Map(); const q = { ...s.q, body: { ...core, items: [] } }; const cols = [];
    const strip = (e) => { if (!e || typeof e !== 'object') return e; if (Array.isArray(e)) return e.map(strip); if (e.k === 'var' && vars.includes(e.name)) return e; if (e.k === 'col' || (e.k === 'fn' && (e.over || !/VAR/.test(e.k)) && !JSON.stringify(e).includes('"k":"var"'))) { const id = `c${cols.length}`; cols.push(e); return { k: 'raw', id }; } return Object.fromEntries(Object.entries(e).map(([k, v]) => [k, strip(v)])); };
    const items = core.items.map((i) => ({ v: i.assign, e: strip(i.e) })); q.body.items = cols.map((e, i) => ({ e, as: `c${i}` })); const r = await this.select(q, scope); void names; void uses;
    for (const row of r.rows) for (const it of items) { const fill = (e) => { if (!e || typeof e !== 'object') return e; if (Array.isArray(e)) return e.map(fill); if (e.k === 'raw' && e.id) { const k = Number(e.id.slice(1)); const f = r.fields[k]; const t = [25, 1043, 1042].includes(f.dataTypeID) ? '::text' : [23, 21].includes(f.dataTypeID) ? '::int' : f.dataTypeID === 20 ? '::bigint' : f.dataTypeID === 701 ? '::double precision' : f.dataTypeID === 1082 ? '::date' : f.dataTypeID === 1114 ? '::timestamp' : '::numeric'; return { k: 'raw', sql: row[k] === null ? `NULL${t}` : `${S(row[k])}${t}` }; } return Object.fromEntries(Object.entries(e).map(([k, v]) => [k, fill(v)])); }; await this.assign(scope, it.v, fill(it.e)); }
    this.rowcount = r.rows.length; return null;
  }

  /* ---------- Variables ---------- */
  typed(e, v) { if (!v) throw new TsqlError(137, 'Must declare the scalar variable.', { abort: true }); return e.k === 'cast' && e.type === v.type ? e : { k: 'cast', e, type: v.type, implicit: true }; }
  setVar(scope, name, val) { const v = scope.vars.get(name); if (!v) throw new TsqlError(137, `Must declare the scalar variable "${name}".`, { severity: 15, abort: true }); v.val = val === null || val === undefined ? null : v.type && /^(VARBINARY|BINARY)$/.test(v.type.base) ? val : String(val); }
  async value(e, scope, type) { const g = this.gen(scope); await this.prepare(e, g); const x = type ? g.cast({ k: 'cast', e, type }) : g.x(e); const sql = `SELECT ${x} AS v`; await this.checkAliases(); const r = await this.pg(sql); return r.rows[0][0]; }
  async assign(scope, name, e) { const v = scope.vars.get(name); if (!v) throw new TsqlError(137, `Must declare the scalar variable "${name}".`, { severity: 15, abort: true }); const quick = this.quick(e, scope, v.type); this.setVar(scope, name, quick !== undefined ? quick : await this.value(e, scope, v.type)); }
  // Integer arithmetic on variables is worked out here, so loops stay fast.
  quick(e, scope, type) { if (!type || !/^(INT|INTEGER|BIGINT)$/.test(type.base)) return undefined; const n = this.int(e, scope); return n === undefined ? undefined : n === null ? null : n > 2147483647 || n < -2147483648 ? undefined : n; }
  int(e, scope) {
    switch (e?.k) {
      case 'num': return /^\d{1,9}$/.test(e.v) ? Number(e.v) : undefined; case 'paren': return this.int(e.e, scope);
      case 'var': { const v = scope.vars.get(e.name); return v?.type && /^(INT|INTEGER|SMALLINT|TINYINT|BIT)$/.test(v.type.base) ? (v.val === null ? null : Number(v.val)) : undefined; }
      case 'sysvar': return { '@@fetch_status': this.fetch, '@@rowcount': this.rowcount, '@@trancount': this.tran, '@@error': this.error }[e.name];
      case 'un': { const v = this.int(e.e, scope); return v === undefined || v === null ? v : e.op === '-' ? -v : e.op === '+' ? v : undefined; }
      case 'bin': { const a = this.int(e.l, scope), b = this.int(e.r, scope); if (a === undefined || b === undefined) return undefined; if (a === null || b === null) return null; const r = { '+': a + b, '-': a - b, '*': a * b }[e.op]; if (r !== undefined) return Math.abs(r) <= 2147483647 ? r : undefined; if (b === 0) return undefined; return e.op === '/' ? Math.trunc(a / b) : e.op === '%' ? a % b : undefined; }
      default: return undefined;
    }
  }
  test(e, scope) {
    switch (e.k) {
      case 'cparen': return this.test(e.e, scope);
      case 'cmp': { const a = this.int(e.l, scope), b = this.int(e.r, scope); if (a === undefined || b === undefined) return undefined; if (a === null || b === null) return false; return { '=': a === b, '<>': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[e.op]; }
      case 'and': { const a = this.test(e.l, scope), b = this.test(e.r, scope); return a === undefined || b === undefined ? undefined : a && b; }
      default: return undefined;
    }
  }
  async cond(e, scope) { const q = this.test(e, scope); if (q !== undefined) return q; const g = this.gen(scope); await this.prepare(e, g); const sql = `SELECT CASE WHEN ${g.c(e)} THEN 1 ELSE 0 END`; await this.checkAliases(); return (await this.pg(sql)).rows[0][0] === 1; }

  async s_declare(s, scope) {
    for (const d of s.vars) {
      const old = scope.vars.get(d.name);
      if (old && old.by !== d) throw new TsqlError(134, `The variable name '${d.name}' has already been declared. Variable names must be unique within a query batch or stored procedure.`, { severity: 15, abort: true });
      const type = d.type && this.types.get(this.key([d.type.schema || 'dbo', d.type.base]));
      if (d.table || type?.table) { if (!old) { const n = `${d.name}~${++this.nTemp}`; scope.vars.set(d.name, { table: n, by: d }); await this.createTable({ sql: Q(n), key: n, temp: true, show: d.name }, d.table || type.table, scope); } continue; }
      if (d.cursor) { scope.vars.set(d.name, { cursor: null, by: d }); continue; }
      if (d.type) pgType(d.type); if (!old) scope.vars.set(d.name, { type: d.type, val: null, by: d }); if (d.e) await this.assign(scope, d.name, d.e);
    }
    return null;
  }
  async s_set(s, scope) { await this.assign(scope, s.name, s.e); this.rowcount = 1; return null; }
  s_setopt(s) { const on = s.value === 'ON'; for (const o of s.opts) { if (o === 'NOCOUNT') this.nocount = on; if (o === 'XACT_ABORT') this.xactAbort = on; if (o === 'DATEFIRST') this.dateFirst = Number(s.value); } return null; }
  s_isolation() { return null; } s_noop() { return null; }
  s_identinsert(s, scope) { const t = this.table(s.table, scope); if (t) t.identityOn = s.on; return null; }

  /* ---------- Control flow ---------- */
  async s_block(s, scope) { return this.list(s.body, scope); }
  async s_if(s, scope) { const yes = await this.cond(s.cond, scope); this.rowcount = 0; if (yes) return this.list([s.then], scope); return s.els ? this.list([s.els], scope) : null; }
  async s_while(s, scope) { while (await this.cond(s.cond, scope)) { if (Date.now() > this.deadline) throw this.stop(); const r = await this.list([s.body], scope); if (r?.k === 'break') break; if (r?.k === 'return') return r; } return null; }
  s_break() { return { k: 'break' }; } s_continue() { return { k: 'continue' }; }
  async s_return(s, scope) { return { k: 'return', v: s.e ? Number(await this.value(s.e, scope)) : 0 }; }
  async s_print(s, scope) { const g = this.gen(scope); const from = g.stype(s.e); const x = from && /^(DATETIME|SMALLDATETIME)$/.test(from.base) ? `tsql.dstyle(${g.x(s.e)}, 0)` : `tsql.str(${g.asText(s.e)})`; const r = await this.pg(`SELECT ${x}`); this.say(r.rows[0][0] ?? ' ', 'print'); this.rowcount = 0; return null; }
  async s_try(s, scope) {
    scope.tries++; let left = false;
    try { const r = await this.list(s.body, scope); return r; }
    catch (x) {
      if (x instanceof Leave) throw x; const e = this.wrap(x);
      // Name errors at this level stop the batch: the statement never compiled, so this CATCH cannot see them.
      if ((COMPILE.has(e.number) || e.number === 134) && e.at === scope && !e.dynamic) { scope.tries--; left = true; if (scope.tries > 0 || scope.nested) throw e; this.report(e); if (this.tran && this.xactAbort) await this.rollback(); throw new Leave(); }
      scope.tries--; left = true; if (this.tran && (this.xactAbort || e.dooms || BATCH_ENDING.has(e.number))) this.doomed = true;
      const was = this.caught; this.caught = e.last ? Object.assign(e.last, { line: e.line, proc: e.proc }) : e; try { return await this.list(s.handler, scope); } finally { this.caught = was; }
    } finally { if (!left) scope.tries--; }
  }
  async s_throw(s, scope) {
    if (!s.args) { if (!this.caught) throw new TsqlError(10704, 'To rethrow an error, a THROW statement must be used inside a CATCH block. Insert the THROW statement inside a CATCH block, or add error parameters to the THROW statement.', { severity: 15, line: s.line, abort: true }); const c = this.caught; throw Object.assign(new TsqlError(c.number, c.message, { line: c.line, severity: c.severity, state: c.state, abort: true }), { proc: c.proc, thrown: true }); }
    const [n, m, st] = [await this.value(s.args[0], scope), await this.value(s.args[1], scope), await this.value(s.args[2], scope)]; if (Number(n) < 50000) throw new TsqlError(35100, `Error number ${n} in the THROW statement is outside the valid range. Specify an error number in the valid range of 50000 to 2147483647.`, { line: s.line }); throw Object.assign(new TsqlError(Number(n), String(m), { line: s.line, state: Number(st), abort: true }), { thrown: true });
  }
  async s_raiserror(s, scope) {
    const a = []; for (const e of s.args) a.push(await this.value(e, scope)); let i = 3; const text = String(a[0]).replace(/%(-?\d*\.?\d*)([sdiu%])/g, (m, w, k) => { if (k === '%') return '%'; const v = a[i++]; return v === null || v === undefined ? '(null)' : String(v).padStart(Number(w) || 0); });
    const sev = Number(a[1]); if (sev <= 10) { this.say(text, 'print'); return null; } const e = new TsqlError(50000, text, { line: s.line, severity: sev, state: Number(a[2]) }); e.raised = true; throw e;
  }

  /* ---------- Transactions ---------- */
  async s_begintran() { if (!this.tran) { await this.db.exec('BEGIN'); this.keep = this.catalog(); } this.tran++; return null; }
  async s_commit(s) { if (!this.tran) throw new TsqlError(3902, 'The COMMIT TRANSACTION request has no corresponding BEGIN TRANSACTION.', { line: s.line }); if (this.doomed) throw new TsqlError(3930, 'The current transaction cannot be committed and cannot support operations that write to the log file. Roll back the transaction.', { line: s.line }); if (--this.tran === 0) await this.db.exec('COMMIT'); return null; }
  // What the engine knows about tables, procedures and so on, so that ROLLBACK can bring it back.
  catalog() { const c = { tables: new Map([...this.tables].map(([k, t]) => [k, { ...t, cols: [...t.cols] }])) }; for (const k of ['constraints', 'procs', 'funcs', 'triggers', 'types', 'views']) c[k] = new this[k].constructor(this[k]); return c; }
  recall(c) { if (!c) return; for (const [k, t] of this.tables) if (k[0] === '@') c.tables.set(k, t); Object.assign(this, c); for (const m of this.temps) for (const [k, real] of m) if (k[0] === '#' && !this.tables.has(real)) m.delete(k); }
  // Table variables ignore ROLLBACK, so their rows are carried across it.
  async rollback() {
    const vars = [...this.tables].filter(([k, t]) => k[0] === '@' && !t.gone); const held = []; for (const [k] of vars) { try { held.push([k, await this.db.query(`SELECT * FROM ${Q(k)}`, [], OPTS)]); } catch { /* made inside this transaction */ } }
    await this.db.exec('ROLLBACK'); this.tran = 0; this.doomed = false; this.recall(this.keep); this.keep = null; for (const [k, r] of held) { try { await this.db.exec(`TRUNCATE ${Q(k)}`); } catch { continue; } for (const row of r.rows) await this.db.query(`INSERT INTO ${Q(k)} (${r.fields.map((f) => Q(f.name)).join(', ')}) VALUES (${row.map((v) => v === null ? 'NULL' : S(v)).join(', ')})`); }
  }
  async s_rollback(s, scope) {
    if (s.name) { const n = s.name[0] === '@' ? scope.vars.get(s.name)?.val : s.name; if (this.saves?.has(n.toLowerCase())) { if (this.doomed) throw new TsqlError(3931, 'The current transaction cannot be committed and cannot be rolled back to a savepoint. Roll back the entire transaction.', { line: s.line }); await this.db.exec(`ROLLBACK TO SAVEPOINT ${Q(`sp_${n}`)}`); return null; } if (!this.tran) throw new TsqlError(3903, 'The ROLLBACK TRANSACTION request has no corresponding BEGIN TRANSACTION.', { line: s.line }); throw new TsqlError(6401, `Cannot roll back ${n}. No transaction or savepoint of that name was found.`, { line: s.line }); }
    if (!this.tran) throw new TsqlError(3903, 'The ROLLBACK TRANSACTION request has no corresponding BEGIN TRANSACTION.', { line: s.line }); await this.rollback(); this.saves = null; return null;
  }
  async s_savetran(s, scope) { const n = s.name[0] === '@' ? scope.vars.get(s.name)?.val : s.name; if (!this.tran) throw new TsqlError(628, 'Cannot issue SAVE TRANSACTION when there is no active transaction.', { line: s.line }); (this.saves ||= new Set()).add(n.toLowerCase()); await this.db.exec(`SAVEPOINT ${Q(`sp_${n}`)}`); return null; }

  /* ---------- Tables ---------- */
  newTable(name, scope) {
    const n = name.at(-1); if (n[0] === '#') { const own = this.temps.at(-1), k = n.toLowerCase(); if (own.has(k)) throw new TsqlError(2714, `There is already an object named '${n}' in the database.`); const real = this.temps.length > 1 ? `${k}~${++this.nTemp}` : k; own.set(k, real); this.shown(n); return { sql: Q(real), key: real, temp: true, show: n }; }
    if (n[0] === '@') { const t = scope.vars.get(n)?.table; return { sql: Q(t), key: t, temp: true, show: n }; }
    this.shown(n); return { sql: name.length > 1 ? name.map(Q).join('.') : `dbo.${Q(n)}`, key: this.key(name), temp: false, show: n };
  }
  async s_createtable(s, scope) { const dest = this.newTable(s.name, scope); if (!dest.temp && this.tables.has(dest.key)) throw new TsqlError(2714, `There is already an object named '${s.name.at(-1)}' in the database.`); try { await this.createTable(dest, s, scope); } catch (e) { if (dest.temp) this.temps.at(-1).delete(s.name.at(-1).toLowerCase()); throw e; } return null; }
  async createTable(dest, def, scope) {
    const g = this.gen(scope), base = dest.show.replace(/^[#@]+/, ''), cons = [...def.cons], after = []; const cols = []; 
    const pkCols = new Set([...def.cons, ...def.cols.flatMap((c) => c.cons)].filter((c) => c.con === 'pk').flatMap((c) => c.cols.map((x) => x.name.toLowerCase())));
    for (const c of def.cols) {
      this.shown(c.name); cons.push(...c.cons);
      if (c.computed) { const plain = def.cols.filter((x) => !x.computed); const probe = await this.pg(`SELECT ${g.x(c.computed)} FROM (SELECT ${plain.map((x) => `NULL::${pgType(x.type, true).replace(/ COLLATE .*/, '')} AS ${Q(x.name)}`).join(', ')}) "$p"`); const t = await this.pg(`SELECT format_type(${probe.fields[0].dataTypeID}, NULL)`); cols.push(`${Q(c.name)} ${t.rows[0][0]} GENERATED ALWAYS AS (${g.x(c.computed)}) STORED`); continue; }
      const id = c.identity ? ` GENERATED BY DEFAULT AS IDENTITY (START WITH ${c.identity[0]} INCREMENT BY ${c.identity[1]})` : ''; cols.push(`${Q(c.name)} ${pgType(c.type, true)}${id}${c.notNull || c.identity || pkCols.has(c.name.toLowerCase()) ? ' NOT NULL' : ''}${c.dflt ? ` DEFAULT ${this.dflt(g, c.dflt.e, c.type)}` : ''}`);
    }
    let n = 0; for (const c of cons) { const name = c.name || `${{ pk: 'PK', unique: 'UQ', check: 'CK', fk: 'FK', index: 'IX' }[c.con]}__${base}${c.con === 'pk' ? '' : `__${++n}`}`; if (c.con === 'index') { after.push(this.indexSql({ name: c.name, cols: c.cols, include: c.include, unique: c.unique, where: c.where }, dest.sql, g, dest.key)); this.shown(c.name); continue; } cols.push(this.constraint(c, name, g, scope, def, dest.key)); }
    await this.pg(`CREATE ${dest.temp ? 'TEMP ' : ''}TABLE ${dest.sql} (${cols.join(', ')})`); for (const a of after) await this.pg(a); if (cons.some((c) => c.con === 'pk' && String(c.clustered).toUpperCase() === 'NONCLUSTERED')) await this.pg(`COMMENT ON TABLE ${dest.sql} IS 'heap'`);
    for (const c of def.cols) if (c.dflt) this.noteDefault(c.dflt.name, base, c.name, dest.key);
    this.tables.set(dest.key, { cols: def.cols.map((c) => ({ name: c.name.toLowerCase(), identity: !!c.identity, computed: !!c.computed, type: c.type })), pk: [...pkCols], show: dest.show });
  }
  dflt(g, e, type) { const x = g.x(e); return isText(type) || e.k === 'null' ? x : /^(BIT)$/.test(type.base) ? x : e.k === 'str' && /DATE|TIME/.test(type.base) ? `${x}::${pgType(type)}` : `(${x})`; }
  noteDefault(name, table, col, on) { const n = name || `DF__${table}__${col}__${++this.nTemp}`; this.shown(n); this.constraints.set(n.toLowerCase(), { dflt: col, on, uses: [col.toLowerCase()], show: n }); }
  constraint(c, name, g, scope, def, on) {
    const uses = (c.con === 'check' ? this.colsIn(c.cond) : c.cols.map((x) => x.name || x)).map((x) => x.toLowerCase()); this.shown(name); this.constraints.set(name.toLowerCase(), { on, uses, show: name, pk: c.con === 'pk', cols: c.con === 'check' ? this.colsIn(c.cond) : c.con === 'fk' ? c.refCols || c.cols.map((x) => x.name || x) : null }); const cols = (l) => l.map((x) => Q(x.name || x)).join(', ');
    switch (c.con) {
      case 'pk': return `CONSTRAINT ${Q(name)} UNIQUE (${cols(c.cols)})`; case 'unique': return `CONSTRAINT ${Q(name)} UNIQUE NULLS NOT DISTINCT (${cols(c.cols)})`; case 'check': return `CONSTRAINT ${Q(name)} CHECK (${g.c(c.cond)})`;
      case 'fk': { const ref = this.table(c.ref, scope); const rc = c.refCols || ref?.pk || (def && c.ref.at(-1).toLowerCase() === def.name?.at(-1).toLowerCase() ? def.pk : []); return `CONSTRAINT ${Q(name)} FOREIGN KEY (${cols(c.cols)}) REFERENCES ${g.name(c.ref)} (${rc.map(Q).join(', ')})${c.on}`; }
      default: throw new TsqlError(0, `Unsupported constraint ${c.con}`);
    }
  }
  colsIn(e, out = new Set()) { if (e && typeof e === 'object') { if (e.k === 'col') out.add(e.parts.at(-1)); else Object.values(e).forEach((v) => this.colsIn(v, out)); } return [...out]; }
  indexSql(s, table, g, on) { this.shown(s.name); this.constraints.set(s.name.toLowerCase(), { index: true, on, uses: [...s.cols.map((c) => c.name), ...(s.include || [])].map((x) => x.toLowerCase()), show: s.name }); return `CREATE ${s.unique ? 'UNIQUE ' : ''}INDEX ${Q(s.name)} ON ${table} (${s.cols.map((c) => `${Q(c.name)}${c.desc ? ' DESC' : ''}`).join(', ')})${s.include?.length ? ` INCLUDE (${s.include.map(Q).join(', ')})` : ''}${s.unique ? ' NULLS NOT DISTINCT' : ''}${s.where ? ` WHERE ${g.c(s.where)}` : ''}`; }
  /* A change of the schema that fails takes the rest of the batch and the open transaction with it, other than a failed INSERT. */
  async ddl(fn, last) {
    const verb = this.verb, before = this.catalog(); this.verb = 'ALTER TABLE';
    try { return await this.atomic(fn); } catch (x) {
      const e = this.wrap(x); this.recall(before); Object.assign(e, { abort: true, dooms: true, ended: [515, 1505, 245, 241, 8114, 2628].includes(e.number) }); if (e.number === 515) e.message = e.message.replace(/ALTER TABLE fails\.$/, 'UPDATE fails.');
      if (e.number === 1505 && last) e.last = new TsqlError(1750, 'Could not create constraint or index. See previous errors.'); throw e;
    } finally { this.verb = verb; }
  }
  where(parts, scope) { const n = parts.at(-1); return n[0] === '#' ? this.tempName(n) : n[0] === '@' ? scope.vars.get(n)?.table : this.key(parts); }
  async s_createindex(s, scope) { const g = this.gen(scope); if (s.store || !s.cols.length) return null; return this.ddl(async () => { await this.pg(this.indexSql(s, g.name(s.table), g, this.where(s.table, scope))); if (s.clustered) await this.pg(`COMMENT ON INDEX ${g.name(s.table).includes('.') ? `${g.name(s.table).split('.')[0]}.` : ''}${Q(s.name)} IS 'clustered'`); return null; }); }
  s_altertable(s, scope) { return this.ddl(() => this.alterTable(s, scope), true); }
  async alterTable(s, scope) {
    const g = this.gen(scope), t = g.name(s.table), full = s.table.join('.'), last = s.table.at(-1), key = this.where(s.table, scope), info = this.table(s.table, scope), E = (n, m, then) => Object.assign(new TsqlError(n, m), then && { last: new TsqlError(...then) });
    if (!info) throw E(4902, `Cannot find the object "${full}" because it does not exist or you do not have permissions.`);
    const col = (n) => info.cols.find((c) => c.name === n.toLowerCase()), run = (x) => this.pg(`ALTER TABLE ${t} ${x}`), old = s.nocheck ? ' NOT VALID' : '';
    const constrain = async (c) => { if (c.con === 'pk') for (const k of c.cols) await run(`ALTER COLUMN ${Q(k.name)} SET NOT NULL`); await run(`ADD ${this.constraint(c, c.name || `${{ pk: 'PK', unique: 'UQ', check: 'CK', fk: 'FK' }[c.con]}__${last}__${++this.nTemp}`, g, scope, null, key)}${/check|fk/.test(c.con) ? old : ''}`); if (c.con === 'pk') info.pk = c.cols.map((k) => k.name.toLowerCase()); };
    for (const c of s.add || []) {
      if (c.con === 'default') { const on = col(c.col); if (!on) throw E(1752, `Column '${c.col}' in table '${last}' is invalid for creating a default constraint.`); await run(`ALTER COLUMN ${Q(c.col)} SET DEFAULT ${this.dflt(g, c.e, on.type)}`); this.noteDefault(c.name, last, c.col, key); continue; }
      if (c.con === 'index') { await this.pg(this.indexSql(c, t, g, key)); continue; } if (c.con) { await constrain(c); continue; }
      if (col(c.name)) throw E(2705, `Column names in each table must be unique. Column name '${c.name}' in table '${full}' is specified more than once.`); this.shown(c.name);
      if (c.computed) { const p = await this.pg(`SELECT ${g.x(c.computed)} FROM ${t} LIMIT 0`); const ty = await this.pg(`SELECT format_type(${p.fields[0].dataTypeID}, NULL)`); await run(`ADD COLUMN ${Q(c.name)} ${ty.rows[0][0]} GENERATED ALWAYS AS (${g.x(c.computed)}) STORED`); }
      else {
        if (c.notNull && !c.dflt && !c.identity && (await this.pg(`SELECT 1 FROM ${t} LIMIT 1`)).rows.length) throw E(4901, `ALTER TABLE only allows columns to be added that can contain nulls, or have a DEFAULT definition specified, or the column being added is an identity or timestamp column, or alternatively if none of the previous conditions are satisfied the table must be empty to allow addition of this column. Column '${c.name}' cannot be added to non-empty table '${last}' because it does not satisfy these conditions.`);
        const d = c.dflt ? this.dflt(g, c.dflt.e, c.type) : '', later = d && !c.notNull && !c.withValues; // the old rows of a column that allows NULL stay NULL
        await run(`ADD COLUMN ${Q(c.name)} ${pgType(c.type, true)}${c.identity ? ` GENERATED BY DEFAULT AS IDENTITY (START WITH ${c.identity[0]} INCREMENT BY ${c.identity[1]})` : ''}${c.notNull ? ' NOT NULL' : ''}${d && !later ? ` DEFAULT ${d}` : ''}`); if (later) await run(`ALTER COLUMN ${Q(c.name)} SET DEFAULT ${d}`); if (d) this.noteDefault(c.dflt.name, last, c.name, key);
      }
      info.cols.push({ name: c.name.toLowerCase(), identity: !!c.identity, computed: !!c.computed, type: c.type }); for (const x of c.cons) await constrain(x);
    }
    for (const { what, ifx, name } of s.drop || []) {
      const low = name.toLowerCase(), c = this.constraints.get(low);
      if (what === 'COLUMN') {
        if (!col(name)) { if (ifx) continue; throw E(4924, `ALTER TABLE DROP COLUMN failed because column '${name}' does not exist in table '${last}'.`); }
        for (const x of this.constraints.values()) if (x.on === key && x.uses?.includes(low)) throw E(5074, `The ${x.index ? 'index' : 'object'} '${x.show}' is dependent on column '${name}'.`, [4922, `ALTER TABLE DROP COLUMN ${name} failed because one or more objects access this column.`]);
        await run(`DROP COLUMN ${Q(name)}`); info.cols = info.cols.filter((x) => x.name !== low); continue;
      }
      if (!c || c.on !== key || c.index) { if (ifx) continue; throw E(3728, `'${name}' is not a constraint.`, [3727, 'Could not drop constraint. See previous errors.']); }
      await run(c.dflt ? `ALTER COLUMN ${Q(c.dflt)} DROP DEFAULT` : `DROP CONSTRAINT ${Q(name)}`); this.constraints.delete(low); if (c.pk) info.pk = [];
    }
    if (s.alterCol) {
      const c = s.alterCol, was = col(c.name); if (!was) throw E(4924, `ALTER TABLE ALTER COLUMN failed because column '${c.name}' does not exist in table '${last}'.`);
      await run(`ALTER COLUMN ${Q(c.name)} TYPE ${pgType(c.type, true)}${isText(c.type) ? '' : ` USING ${g.x({ k: 'cast', e: { k: 'col', parts: [c.name] }, type: c.type })}`}`); was.type = c.type; await run(`ALTER COLUMN ${Q(c.name)} ${c.nn ? 'SET' : 'DROP'} NOT NULL`);
    }
    return null;
  }
  async rename(s, scope) {
    const v = []; for (const a of s.args) v.push(String(await this.value(a.e, scope) ?? '')); const parts = v[0].replace(/[[\]]/g, '').split('.'), to = v[1];
    if (/^column$/i.test(v[2] || '')) {
      const from = parts.pop(), low = from.toLowerCase(), info = parts.length && this.table(parts, scope), c = info && info.cols.find((x) => x.name === low); if (!c) throw new TsqlError(15248, 'Either the parameter @objname is ambiguous or the claimed @objtype (COLUMN) is wrong.', { severity: 11 });
      await this.pg(`ALTER TABLE ${this.gen(scope).name(parts)} RENAME COLUMN ${Q(from)} TO ${Q(to)}`); c.name = to.toLowerCase(); info.pk = info.pk.map((x) => (x === low ? c.name : x)); for (const x of this.constraints.values()) if (x.on === this.where(parts, scope)) { x.uses = x.uses.map((u) => (u === low ? c.name : u)); if (x.dflt?.toLowerCase() === low) x.dflt = to; }
    } else {
      const key = this.key(parts), t = this.tables.get(key); if (!t) throw new TsqlError(15225, `No item by the name of '${v[0]}' could be found in the current database 'practice', given that @itemtype was input as '(null)'.`, { severity: 11 }); const now = this.key([...parts.slice(0, -1), to]); if (this.tables.has(now)) throw new TsqlError(15335, `Error: The new name '${to}' is already in use as a OBJECT name and would cause a duplicate that is not permitted.`, { severity: 11 });
      await this.pg(`ALTER TABLE ${this.gen(scope).name(parts)} RENAME TO ${Q(to)}`); this.tables.delete(key); t.show = to; this.tables.set(now, t); for (const x of this.constraints.values()) if (x.on === key) x.on = now; if (this.triggers.has(key)) { this.triggers.set(now, this.triggers.get(key)); this.triggers.delete(key); }
    }
    this.shown(to); this.say('Caution: Changing any part of an object name could break scripts and stored procedures.', 'print'); return null;
  }
  async s_truncate(s, scope) { const t = this.table(s.table, scope); if (!t) throw new TsqlError(4701, `Cannot find the object "${s.table.at(-1)}" because it does not exist or you do not have permissions.`); this.last = s.table.at(-1); await this.pg(`TRUNCATE TABLE ${this.gen(scope).name(s.table)} RESTART IDENTITY`); return null; }
  async s_drop(s, scope) {
    for (const { n } of s.names) {
      const last = n.at(-1), key = this.key(n), gone = () => { if (!s.ifx) throw new TsqlError(3701, `Cannot drop the ${s.what.toLowerCase()} '${n.join('.')}', because it does not exist or you do not have permission.`, { severity: 11 }); };
      if (s.what === 'TABLE') { const g = this.gen(scope); if (last[0] === '#') { const real = this.tempName(last); if (!this.tables.has(real)) { gone(); continue; } await this.pg(`DROP TABLE ${Q(real)}`); this.tables.delete(real); for (const m of this.temps) m.delete(last.toLowerCase()); continue; } if (!this.tables.has(key)) { gone(); continue; } const user = [...this.policies.values()].find((p) => p.list.some((x) => this.key(x.table) === key)); if (user) throw new TsqlError(3729, `Cannot DROP TABLE '${this.full(n)}' because it is being referenced by object '${user.name}'.`); await this.pg(`DROP TABLE ${g.name(n)}`); this.tables.delete(key); this.triggers.delete(key); for (const [k, c] of this.constraints) if (c.on === key) this.constraints.delete(k); }
      else if (s.what === 'PROCEDURE') { if (!this.procs.delete(key)) gone(); } else if (s.what === 'FUNCTION') { const f = this.funcs.get(key); if (!f) { gone(); continue; } const user = [...this.policies.values()].find((p) => p.list.some((x) => this.key(x.fn) === key)); if (user) throw new TsqlError(3729, `Cannot DROP FUNCTION '${this.full(n)}' because it is being referenced by object '${user.name}'.`); this.funcs.delete(key); if (f.kind === 'scalar') await this.pg(`DROP FUNCTION ${n.length > 1 ? n.map(Q).join('.') : `dbo.${Q(last)}`}`); }
      else if (s.what === 'VIEW') { if (!this.views.delete(key)) { gone(); continue; } await this.pg(`DROP VIEW ${n.length > 1 ? n.map(Q).join('.') : `dbo.${Q(last)}`}`); } else if (s.what === 'TRIGGER') { let hit = false; for (const [k, l] of this.triggers) { const m = l.filter((t) => t.key !== key); if (m.length < l.length) hit = true; this.triggers.set(k, m); } if (!hit) gone(); }
      else if (s.what === 'TYPE') { if (!this.types.delete(key)) gone(); } else if (s.what === 'INDEX') await this.pg(`DROP INDEX ${s.ifx ? 'IF EXISTS ' : ''}${Q(last)}`); else await this.pg(`DROP ${s.what} ${s.ifx ? 'IF EXISTS ' : ''}${s.what === 'SCHEMA' ? Q(last) : n.map(Q).join('.')}`);
    }
    return null;
  }
  async s_createschema(s) { await this.pg(`CREATE SCHEMA ${Q(s.name)}`); return null; }
  s_createtype(s) { this.types.set(this.key(s.name), { table: s.table }); return null; }
  s_createalias(s) { this.types.set(this.key(s.name), { type: s.type }); return null; }
  async s_createseq(s) { await this.pg(`CREATE SEQUENCE ${s.name.length > 1 ? s.name.map(Q).join('.') : `dbo.${Q(s.name[0])}`} START WITH ${s.start} INCREMENT BY ${s.by} MINVALUE ${Math.min(s.start, -2147483648)}`); return null; }
  async s_createview(s, scope) { const g = this.gen(scope); await this.prepare(s.q, g); const name = s.name.length > 1 ? s.name.map(Q).join('.') : `dbo.${Q(s.name[0])}`; const key = this.key(s.name); if (this.views.has(key) && !s.orAlter && !s.alter) throw new TsqlError(2714, `There is already an object named '${s.name.at(-1)}' in the database.`); const sql = g.query(s.q, { derived: true, named: s.cols ? null : s.name.at(-1) }); await this.checkAliases(); if (this.views.has(key)) await this.pg(`DROP VIEW ${name}`); this.shown(s.name.at(-1)); await this.pg(`CREATE VIEW ${name}${s.cols ? ` (${s.cols.map(Q).join(', ')})` : ''} AS ${sql}`); this.views.add(key); return null; }

  /* ---------- Data changes ---------- */
  out_(g, output) { // OUTPUT becomes RETURNING with the same inserted / deleted names
    return ` RETURNING WITH (OLD AS deleted, NEW AS inserted) ${output.items.map((it) => it.star ? (it.of ? `${Q(it.of[0])}.*` : '*') : (() => { const n = it.as || (it.e.k === 'col' ? it.e.parts.at(-1) : it.e.k === 'action' ? '$action' : null); if (n) this.shown(n); return `${g.x(it.e)} AS ${n ? Q(n) : '"(No column name)"'}`; })()).join(', ')}`;
  }
  async change(verb, sql, output, scope, table, counts = true) { // runs a data change with its OUTPUT and triggers
    this.verb = verb; const g = this.gen(scope); const trig = (this.triggers.get(this.key(table)) || []).filter((t) => t.events.includes(verb)); let r, n;
    if (trig.length) { n = await this.fire(verb, sql, table, trig, scope); if (counts) this.affected(n); return n; }
    if (output?.into) { r = await this.pg(this.wrapInto(sql, g, output)); n = r.affectedRows; if (output.items.some((i) => i.star)) n = r.affectedRows; } else { r = await this.pg(sql); n = output ? r.rows.length : r.affectedRows; if (output) this.emit(r); }
    if (counts) { if (output && !output.into && this.capture) this.rowcount = n; else this.affected(n); } return n;
  }
  wrapInto(sql, g, output) { const m = /^(WITH [\s\S]*?\) )?((INSERT|UPDATE|DELETE|MERGE)[\s\S]*)$/.exec(sql); const pre = sql.lastIndexOf('/*main*/'); const head = pre > 0 ? sql.slice(0, pre) : ''; const main = pre >= 0 ? sql.slice(pre + 8) : m[2]; const cols = output.items.map((_, i) => `"o${i}"`); const star = output.items.some((i) => i.star); return `${head ? `${head.trimEnd()}, ` : 'WITH '}"$o"${star ? '' : `(${cols.join(', ')})`} AS (${main}) INSERT INTO ${g.name(output.into)}${output.cols ? ` (${output.cols.map(Q).join(', ')})` : this.colList(output.into, g.scope)} SELECT ${star ? '*' : output.items.map((it, i) => (/^(null|str)$/.test(it.e.k) ? g.x(it.e) : cols[i])).join(', ')} FROM "$o"`; }
  colList(table, scope) { const t = this.table(table, scope); return t?.cols.some((c) => c.identity || c.computed) ? ` (${t.cols.filter((c) => !c.identity && !c.computed).map((c) => Q(c.name)).join(', ')})` : ''; }
  async fire(verb, sql, table, trig, scope) {
    const t = this.tables.get(this.key(table)); const g = this.gen(scope), name = g.name(table), cols = t.cols.map((c) => Q(c.name)); if (/RETURNING WITH/.test(sql)) throw new TsqlError(334, `The target table '${table.at(-1)}' of the DML statement cannot have any enabled triggers if the statement contains an OUTPUT clause without INTO clause.`);
    return this.atomic(async () => {
      const pre = sql.lastIndexOf('/*main*/'); const head = pre > 0 ? `${sql.slice(0, pre).trimEnd()}, ` : 'WITH '; const main = pre >= 0 ? sql.slice(pre + 8) : sql; const id = ++this.nTemp; const ins = `inserted~${id}`, del = `deleted~${id}`; for (const x of [ins, del]) await this.pg(`CREATE TEMP TABLE ${Q(x)} AS SELECT * FROM ${name} LIMIT 0`);
      const o = cols.map((_, i) => `"o${i}"`), nn = cols.map((_, i) => `"n${i}"`); await this.pg(`${head}"$o"(${[...o, ...nn].join(', ')}) AS (${main} RETURNING WITH (OLD AS deleted, NEW AS inserted) ${[...cols.map((c) => `deleted.${c}`), ...cols.map((c) => `inserted.${c}`)].join(', ')}), "$d" AS (INSERT INTO ${Q(del)} SELECT ${o.join(', ')} FROM "$o" WHERE ${verb === 'INSERT' ? 'false' : 'true'}) INSERT INTO ${Q(ins)} SELECT ${nn.join(', ')} FROM "$o" WHERE ${verb === 'DELETE' ? 'false' : 'true'}`);
      const n = Number((await this.pg(`SELECT count(*) FROM ${Q(verb === 'DELETE' ? del : ins)}`)).rows[0][0]); this.temps.push(new Map()); const nc = this.nocount; if (verb !== 'DELETE') await this.identity(table, scope, n);
      try { if (++this.depth > 32) throw new TsqlError(217, 'Maximum stored procedure, function, trigger, or view nesting level exceeded (limit 32).'); for (const tr of trig) { const sc = { vars: new Map([['@@inserted', 0]]), tries: 0, nested: true, proc: this.full([tr.name]), tables: { inserted: ins, deleted: del } }; await this.list(this.retarget(tr.body, ins, del), sc); if (!this.tran) throw new TsqlError(3609, 'The transaction ended in the trigger. The batch has been aborted.', { abort: true }); } } finally { this.depth--; this.temps.pop(); this.nocount = nc; }
      return n;
    });
  }
  retarget(body, ins, del) { const f = (n) => { if (!n || typeof n !== 'object') return n; if (Array.isArray(n)) return n.map(f); if (n.k === 'table' && n.name.length === 1 && /^(inserted|deleted)$/i.test(n.name[0])) { const which = n.name[0].toLowerCase(); return { ...n, k: 'rawtable', sql: Q(which === 'inserted' ? ins : del), as: n.as || which }; } return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, f(v)])); }; return f(body); }
  async identity(table, scope, n) { const t = this.table(table, scope); const id = t?.cols.find((c) => c.identity); if (!id || !n) return; const g = this.gen(scope); const r = await this.pg(`SELECT currval(pg_get_serial_sequence(${S(g.name(table))}, ${S(id.name)}))`).catch(() => null); if (r) this.lastIdentity = r.rows[0][0]; }
  main(g, ctes) { const pre = ctes?.length ? g.with(ctes) : ''; return pre ? `${pre}/*main*/` : ''; }

  async s_insert(s, scope) {
    const g = this.gen(scope); await this.prepare([s.q, s.ctes], g); const t = this.table(s.table, scope); const pre = this.main(g, s.ctes); const target = g.name(s.table);
    let cols = s.cols ? ` (${s.cols.map(Q).join(', ')})` : s.defaults ? '' : this.colList(s.table, scope); const idCol = t?.cols.find((c) => c.identity);
    if (idCol && s.cols?.some((c) => c.toLowerCase() === idCol.name) && !t.identityOn) throw new TsqlError(544, `Cannot insert explicit value for identity column in table '${s.table.at(-1)}' when IDENTITY_INSERT is set to OFF.`);
    if (t && s.rows) { const want = s.cols ? s.cols.length : t.cols.filter((c) => !c.identity && !c.computed).length; if (s.rows.some((r) => r.length !== want)) { if (s.cols) throw new TsqlError(s.rows[0].length < want ? 109 : 110, s.rows[0].length < want ? 'There are more columns in the INSERT statement than values specified in the VALUES clause. The number of values in the VALUES clause must match the number of columns specified in the INSERT statement.' : 'There are fewer columns in the INSERT statement than values specified in the VALUES clause. The number of values in the VALUES clause must match the number of columns specified in the INSERT statement.', { severity: 15 }); throw new TsqlError(213, 'Column name or number of supplied values does not match table definition.'); } }
    let body;
    if (s.rows) body = `VALUES ${s.rows.map((r) => `(${r.map((e) => g.x(e)).join(', ')})`).join(', ')}`; else if (s.defaults) body = 'DEFAULT VALUES';
    else if (s.q) body = g.query(s.top && s.q.body.k === 'core' ? { ...s.q, body: { ...s.q.body, top: s.top } } : s.q);
    else { const was = this.capture; this.capture = []; try { await this.stmt(s.exec, scope); } catch (e) { this.capture = was; throw e; } const sets = this.capture; this.capture = was; const rows = sets.flatMap((x) => x.rows); if (!rows.length) { this.affected(0); return null; } body = `VALUES ${rows.map((r) => `(${r.map((v) => v === null ? 'NULL' : S(v)).join(', ')})`).join(', ')}`; }
    await this.checkAliases(); let sql = `${pre}INSERT INTO ${target}${cols} ${body}`; if (s.output) sql += this.out_(g, s.output);
    const n = await this.change('INSERT', sql, s.output, scope, s.table); if (!(this.triggers.get(this.key(s.table)) || []).some((x) => x.events.includes('INSERT'))) await this.identity(s.table, scope, n); return null;
  }
  // Finds what UPDATE x / DELETE x really touches: a table, an alias in FROM, or a CTE over one table.
  target(s, g) {
    const n = s.table.at(-1).toLowerCase(); const flat = (t) => !t ? [] : t.k === 'table' ? [t] : t.k === 'group' ? flat(t.t) : t.k === 'join' || t.k === 'apply' ? [...flat(t.l), ...flat(t.r)] : [];
    const cte = s.table.length === 1 && s.ctes?.find((c) => c.name.toLowerCase() === n);
    if (cte && !s.from) { const core = cte.q.body.k === 'core' ? cte.q.body : g.no('changes through a CTE that uses a set operation'); const base = (core.from || []).flatMap(flat)[0]; if (!base) g.no('this change through a CTE'); return { cte, base: base.name, alias: base.as || base.name.at(-1), core }; }
    const all = (s.from || []).flatMap(flat); const hit = all.find((t) => (t.as || t.name.at(-1)).toLowerCase() === n) || all.find((t) => t.name.at(-1).toLowerCase() === n); if (hit) { const c2 = hit.name.length === 1 && s.ctes?.find((c) => c.name.toLowerCase() === hit.name[0].toLowerCase()); if (c2) return { ...this.target({ ...s, table: hit.name, from: null }, g), via: hit.as || hit.name.at(-1) }; return { base: hit.name, alias: hit.as || hit.name.at(-1) }; } return { base: s.table, alias: s.from ? s.table.at(-1) : null, extra: !!s.from };
  }
  withCtid(s, t) { const core = t.core; const hasStar = core.items.some((i) => i.star && !i.of); void hasStar; return s.ctes.map((c) => c === t.cte ? { ...c, cols: c.cols ? [...c.cols, '$ctid'] : null, q: { ...c.q, body: { ...core, items: [...core.items, { e: { k: 'raw', sql: `${Q(t.alias)}.ctid` }, as: '$ctid' }] } } } : c); }
  async s_update(s, scope) {
    const g = this.gen(scope); if (s.set.some((x) => x.v)) g.no('SET @variable = column inside UPDATE (the "quirky update"); use a window function'); await this.prepare([s.from, s.ctes, s.where], g); const t = this.target(s, g);
    if (s.where?.k === 'currentof') s.where = this.currentOf(s.where, t); const base = t.base; const cols = this.table(base, scope)?.cols; for (const x of s.set) if (cols && !cols.some((c) => c.name === x.col.toLowerCase())) throw new TsqlError(207, `Invalid column name '${x.col}'.`); const set = (f) => s.set.map((x, i) => `${Q(x.col)} = ${x.e.k === 'default' ? 'DEFAULT' : f(x, i)}`).join(', ');
    const vals = s.set.map((x) => x.e.k === 'default' ? null : this.fit(g, x.e, cols?.find((c) => c.name === x.col.toLowerCase()))); let sql;
    if (!s.from && !t.cte && !s.top) { const pre = this.main(g, s.ctes); const only = this.rule(g, base, `${Q(base.at(-1))}.`), cond = [s.where && `(${g.c(s.where)})`, only].filter(Boolean).join(' AND '); sql = `${pre}UPDATE ${g.name(base)} SET ${set((_, i) => vals[i])}${cond ? ` WHERE ${cond}` : ''}`; }
    else {
      g.ctid = true; const ctes = t.cte ? this.withCtid(s, t) : s.ctes; const pre = ctes.length ? `${g.with(ctes).trimEnd()}, ` : 'WITH '; const again = s.set.map((x) => x.e.k === 'default' ? null : this.fit(g, x.e, cols?.find((c) => c.name === x.col.toLowerCase())));
      const from = s.from ? [...(t.extra ? [{ k: 'table', name: t.base }] : []), ...s.from].map((x) => g.t(x)).join(', ') : t.cte ? Q(t.cte.name) : g.t({ k: 'table', name: base }); const key = t.cte ? `${Q(t.via || t.cte.name)}."$ctid"` : s.from ? `${Q(t.alias)}.ctid` : 'ctid';
      sql = `${pre}"$s" AS (SELECT ${key} AS "$c"${again.map((v, i) => v === null ? '' : `, ${v} AS "$v${i}"`).join('')} FROM ${from}${s.where ? ` WHERE ${g.c(s.where)}` : ''}${s.top ? ` LIMIT ${g.x(s.top.n)}` : ''}) /*main*/UPDATE ${g.name(base)} AS "$t" SET ${set((_, i) => `"$s"."$v${i}"`)} FROM "$s" WHERE "$t".ctid = "$s"."$c"`;
    }
    if (s.output) sql += this.out_(g, s.output); await this.checkAliases(); await this.change('UPDATE', sql, s.output, scope, base); return null;
  }
  fit(g, e, col) { return col?.type && isText(col.type) ? g.asText(e) : col?.type && /^(INT|BIGINT|SMALLINT|TINYINT|BIT|DATE|DATETIME|DATETIME2|DECIMAL|NUMERIC|MONEY|FLOAT)$/.test(col.type.base) && e.k !== 'num' ? g.cast({ k: 'cast', e, type: col.type }) : g.x(e); }
  async s_delete(s, scope) {
    const g = this.gen(scope); await this.prepare([s.from, s.ctes, s.where], g); const t = this.target(s, g); if (s.where?.k === 'currentof') s.where = this.currentOf(s.where, t); let sql;
    if (!s.from && !t.cte && !s.top) { const only = this.rule(g, t.base, `${Q(t.base.at(-1))}.`), cond = [s.where && `(${g.c(s.where)})`, only].filter(Boolean).join(' AND '); sql = `${this.main(g, s.ctes)}DELETE FROM ${g.name(t.base)}${cond ? ` WHERE ${cond}` : ''}`; }
    else { g.ctid = true; const ctes = t.cte ? this.withCtid(s, t) : s.ctes; const pre = ctes.length ? `${g.with(ctes).trimEnd()}, ` : 'WITH '; const from = s.from ? [...(t.extra ? [{ k: 'table', name: t.base }] : []), ...s.from].map((x) => g.t(x)).join(', ') : t.cte ? Q(t.cte.name) : g.t({ k: 'table', name: t.base }); const key = t.cte ? `${Q(t.via || t.cte.name)}."$ctid"` : s.from ? `${Q(t.alias)}.ctid` : 'ctid'; sql = `${pre}"$s" AS (SELECT ${key} AS "$c" FROM ${from}${s.where ? ` WHERE ${g.c(s.where)}` : ''}${s.top ? ` LIMIT ${g.x(s.top.n)}` : ''}) /*main*/DELETE FROM ${g.name(t.base)} WHERE ctid IN (SELECT "$c" FROM "$s")`; }
    if (s.output) sql += this.out_(g, s.output); await this.checkAliases(); await this.change('DELETE', sql, s.output, scope, t.base); return null;
  }
  async s_merge(s, scope) {
    const g = this.gen(scope); await this.prepare([s.source, s.ctes], g); const pre = this.main(g, s.ctes); const cols = this.table(s.table, scope)?.cols; const val = (x) => x.e.k === 'default' ? 'DEFAULT' : this.fit(g, x.e, cols?.find((c) => c.name === x.col.toLowerCase()));
    const whens = s.whens.map((w) => `WHEN ${w.not ? 'NOT ' : ''}MATCHED${w.by ? ` BY ${w.by}` : ''}${w.cond ? ` AND ${g.c(w.cond)}` : ''} THEN ${w.act === 'delete' ? 'DELETE' : w.act === 'update' ? `UPDATE SET ${w.set.map((x) => `${Q(x.col)} = ${val(x)}`).join(', ')}` : `INSERT${w.cols ? ` (${w.cols.map(Q).join(', ')})` : this.colList(s.table, scope)} ${w.defaults ? 'DEFAULT VALUES' : `VALUES (${w.vals.map((e, i) => w.cols ? val({ col: w.cols[i], e }) : g.x(e)).join(', ')})`}`}`);
    let sql = `${pre}MERGE INTO ${g.name(s.table)}${s.as ? ` AS ${Q(s.as)}` : ''} USING ${g.t(s.source)} ON ${g.c(s.on)} ${whens.join(' ')}`; if (s.output) sql += this.out_(g, s.output); if ((this.triggers.get(this.key(s.table)) || []).length) g.no('MERGE into a table with triggers'); if (this.rule(g, s.table, '')) g.no('MERGE into a table with a security policy'); await this.checkAliases(); await this.change('MERGE', sql, s.output, scope, s.table); return null;
  }

  /* ---------- Procedures, functions, triggers ---------- */
  s_proc(s) { const key = this.key(s.name); if (this.procs.has(key) && !s.orAlter && !s.alter) throw new TsqlError(2714, `There is already an object named '${s.name.at(-1)}' in the database.`, { abort: true }); if (s.alter && !this.procs.has(key)) throw new TsqlError(208, `Invalid object name '${s.name.at(-1)}'.`); this.procs.set(key, s); return null; }
  async s_func(s, scope) {
    const key = this.key(s.name); if (this.funcs.has(key) && !s.orAlter && !s.alter) throw new TsqlError(2714, `There is already an object named '${s.name.at(-1)}' in the database.`, { abort: true }); this.shown(s.name.at(-1));
    if (s.kind === 'scalar') { const name = s.name.length > 1 ? s.name.map(Q).join('.') : `dbo.${Q(s.name[0])}`; const names = new Map(s.params.map((p) => [p.name, Q(`p_${p.name.slice(1)}`)])); const vars = new Map(s.params.map((p) => [p.name, { type: p.type, val: null }])); const decl = []; const g = this.gen({ vars, names }); const code = this.plpgsql(s.body, g, vars, names, decl, s.returns); if (this.funcs.has(key)) await this.pg(`DROP FUNCTION ${name}`); await this.pg(`CREATE FUNCTION ${name}(${s.params.map((p) => `${Q(`p_${p.name.slice(1)}`)} ${pgType(p.type).replace(/\(.*\)/, '')}`).join(', ')}) RETURNS ${pgType(s.returns).replace(/\(.*\)/, '')} LANGUAGE plpgsql STABLE AS $fn$ DECLARE ${decl.join(' ')} BEGIN ${code} END $fn$`); }
    this.funcs.set(key, s); void scope; return null;
  }
  plpgsql(s, g, vars, names, decl, ret) {
    const go = (x) => this.plpgsql(x, g, vars, names, decl, ret); const cast = (e, type) => g.cast({ k: 'cast', e, type });
    switch (s.k) {
      case 'block': return s.body.map(go).join(' '); case 'declare': return s.vars.map((v) => { if (v.table) g.no('table variables inside scalar functions'); names.set(v.name, Q(`v_${v.name.slice(1)}`)); vars.set(v.name, { type: v.type, val: null }); decl.push(`${names.get(v.name)} ${pgType(v.type)};`); return v.e ? `${names.get(v.name)} := ${cast(v.e, v.type)};` : ''; }).join(' ');
      case 'set': return `${names.get(s.name)} := ${cast(s.e, vars.get(s.name).type)};`; case 'return': return `RETURN ${cast(s.e, ret)};`; case 'if': return `IF ${g.c(s.cond)} THEN ${go(s.then)}${s.els ? ` ELSE ${go(s.els)}` : ''} END IF;`; case 'while': return `WHILE ${g.c(s.cond)} LOOP ${go(s.body)} END LOOP;`; case 'break': return 'EXIT;'; case 'continue': return 'CONTINUE;';
      case 'select': { const core = s.q.body; if (core.k !== 'core' || !core.items.every((i) => i.assign)) throw new TsqlError(444, 'Select statements included within a function cannot return data to a client.'); const q = { ...s.q, body: { ...core, items: core.items.map((i, k) => ({ e: i.e, as: `v${k}` })) } }; return `SELECT * INTO ${core.items.map((i) => names.get(i.assign)).join(', ')} FROM (${g.query(q)}) "$q";`; }
      default: throw new TsqlError(443, `Invalid use of a side-effecting operator '${s.k.toUpperCase()}' within a function.`);
    }
  }
  s_trigger(s) { if (s.when === 'INSTEAD') new Gen(this, {}).no('INSTEAD OF triggers'); const k = this.key(s.table); const l = (this.triggers.get(k) || []).filter((t) => t.key !== this.key(s.name)); l.push({ key: this.key(s.name), name: s.name.at(-1), events: s.events, body: s.body }); this.triggers.set(k, l); return null; }
  async s_exec(s, scope) {
    const n = s.name.at(-1).toLowerCase(); if (n === 'sp_executesql') return this.executeSql(s, scope); if (n === 'sp_rename') return this.rename(s, scope); if (n === 'sp_set_session_context') return this.setContext(s, scope); if (/^(sp_|xp_)/.test(n) && !this.procs.has(this.key(s.name))) new Gen(this, scope).no(s.name.at(-1), s.line);
    const p = this.procs.get(this.key(s.name)); if (!p) throw new TsqlError(2812, `Could not find stored procedure '${s.name.join('.')}'.`, { state: 62 }); const vars = new Map(), back = []; let pos = 0, named = false;
    for (const a of s.args) { let q; if (a.name) { named = true; q = p.params.find((x) => x.name === a.name); if (!q) throw new TsqlError(8145, `${a.name} is not a parameter for procedure ${p.name.at(-1)}.`); } else { if (named) throw new TsqlError(119, `Must pass parameter number ${pos + 1} and subsequent parameters as '@name = value'.`, { severity: 15 }); q = p.params[pos++]; if (!q) throw new TsqlError(8144, `Procedure or function ${p.name.at(-1)} has too many arguments specified.`); } if (a.dflt) continue; const tt = this.types.get(this.key([q.type.schema || 'dbo', q.type.base])); if (tt?.table) { vars.set(q.name, { table: scope.vars.get(a.e.name)?.table }); continue; } vars.set(q.name, { type: q.type, val: this.str(await this.value(a.e, scope, q.type)) }); if (a.out) { if (!q.out) throw new TsqlError(8162, `The formal parameter "${q.name}" was not declared as an OUTPUT parameter, but the actual parameter passed in requested output.`); back.push([a.e.name, q.name]); } }
    for (const q of p.params) if (!vars.has(q.name)) { if (!q.dflt) throw Object.assign(new TsqlError(201, `Procedure or function '${p.name.at(-1)}' expects parameter '${q.name}', which was not supplied.`), { proc: this.full(p.name) }); vars.set(q.name, { type: q.type, val: this.str(await this.value(q.dflt, { vars: new Map() }, q.type)) }); }
    const r = await this.call(p.body, { vars, tries: 0, nested: true, proc: this.full(p.name) }, scope); for (const [to, from] of back) this.setVar(scope, to, vars.get(from).val); if (s.ret) this.setVar(scope, s.ret, r?.v ?? 0); return null;
  }
  full(n) { return n.length > 1 ? n.slice(-2).join('.') : `dbo.${n[0]}`; }
  str(v) { return v === null || v === undefined ? null : String(v); }
  async call(body, inner, scope, dynamic) {
    if (++this.depth > 32) { this.depth--; throw new TsqlError(217, 'Maximum stored procedure, function, trigger, or view nesting level exceeded (limit 32).'); } this.temps.push(new Map()); const keep = [this.nocount, this.xactAbort]; const outer = scope.tries > 0 || scope.nested; inner.nested = outer; if (dynamic) inner.dynamic = true;
    try { return await (body.toks ? this.batch(body.toks, inner) : this.list(body, inner)); } finally { this.depth--; const own = this.temps.pop(); for (const real of own.values()) { this.tables.delete(real); await this.db.exec(`DROP TABLE IF EXISTS ${Q(real)}`).catch(() => {}); } [this.nocount, this.xactAbort] = keep; }
  }
  tokens(sql) { try { return { toks: lex(sql) }; } catch (e) { e.dynamic = true; throw e; } }
  async s_execsql(s, scope) { const sql = await this.value(s.e, scope); if (sql === null) return null; await this.call(this.tokens(String(sql)), { vars: new Map(), tries: 0 }, scope, true); return null; }
  async s_execvar(s) { throw new TsqlError(2812, `Could not find stored procedure '${s.name}'. To run a string, put it in parentheses: EXEC (${s.name}).`); }
  async executeSql(s, scope) {
    const pick = (i, ...names) => s.args.find((a) => names.includes(a.name)) || (s.args[i] && !s.args[i].name ? s.args[i] : null); const st = pick(0, '@stmt', '@statement'), pd = pick(1, '@params', '@parameters'); const sql = String((await this.value(st.e, scope)) ?? ''); const vars = new Map(), back = [];
    if (pd) { const text = String((await this.value(pd.e, scope)) ?? ''); const defs = text.trim() ? new Parser(this.tokens(text).toks).params() : []; const rest = s.args.filter((a) => a !== st && a !== pd); for (let i = 0; i < defs.length; i++) { const d = defs[i]; const a = rest.find((x) => x.name === d.name) || (rest[i] && !rest[i].name ? rest[i] : null); if (!a) throw new TsqlError(8178, `The parameterized query expects the parameter '${d.name}', which was not supplied.`); vars.set(d.name, { type: d.type, val: this.str(await this.value(a.e, scope, d.type)) }); if (a.out) back.push([a.e.name, d.name]); } }
    await this.call(this.tokens(sql), { vars, tries: 0 }, scope, true); for (const [to, from] of back) this.setVar(scope, to, vars.get(from).val); return null;
  }

  /* ---------- Cursors ---------- */
  s_declcursor(s) { this.cursors.set(s.name.toLowerCase(), { q: s.q, open: false }); return null; }
  cur(n) { const c = this.cursors.get(n.toLowerCase()); if (!c) throw new TsqlError(16916, `A cursor with the name '${n}' does not exist.`); return c; }
  async s_open(s, scope) { const c = this.cur(s.name); const r = await this.select(c.q, scope); Object.assign(c, { rows: r.rows, at: -1, open: true }); return null; }
  s_close(s) { const c = this.cur(s.name); if (!c.open) throw new TsqlError(16917, 'Cursor is not open.'); c.open = false; return null; }
  s_deallocate(s) { this.cur(s.name); this.cursors.delete(s.name.toLowerCase()); return null; }
  async s_fetch(s, scope) {
    const c = this.cur(s.name); if (!c.open) throw new TsqlError(16917, 'Cursor is not open.'); c.at = s.dir === 'FIRST' ? 0 : s.dir === 'LAST' ? c.rows.length - 1 : c.at + (s.dir === 'PRIOR' ? -1 : 1); const row = c.rows[c.at]; this.fetch = row ? 0 : -1; if (!row) { c.at = Math.max(-1, Math.min(c.at, c.rows.length)); return null; }
    if (!s.into) { this.out.push({ type: 'rows', columns: row.map((_, i) => `c${i + 1}`), rows: [row] }); return null; } if (s.into.length !== row.length) throw new TsqlError(16924, 'Cursorfetch: The number of variables declared in the INTO list must match that of selected columns.'); s.into.forEach((v, i) => this.setVar(scope, v, row[i])); this.rowcount = 1; return null;
  }
  currentOf(w, t) { new Gen(this, {}).no('WHERE CURRENT OF; update by key instead'); return t; }
}
