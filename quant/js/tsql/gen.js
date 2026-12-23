/* Turns a parsed T-SQL query into Postgres SQL that gives the same answer. */
import { TsqlError } from './lexer.js';

export const Q = (n) => `"${String(n).toLowerCase().replace(/"/g, '""')}"`;
export const S = (v) => `'${String(v).replace(/'/g, "''")}'`;
const NONAME = '(No column name)';
const TEXT = new Set(['CHAR', 'VARCHAR', 'NCHAR', 'NVARCHAR', 'TEXT', 'NTEXT', 'SYSNAME']);
const INTS = new Set(['INT', 'INTEGER', 'BIGINT', 'SMALLINT', 'TINYINT', 'BIT']);
const RANK = new Set(['ROW_NUMBER', 'RANK', 'DENSE_RANK', 'NTILE', 'LAG', 'LEAD', 'FIRST_VALUE', 'LAST_VALUE', 'CUME_DIST', 'PERCENT_RANK']);
const NEED_ORDER = new Set(['ROW_NUMBER', 'RANK', 'DENSE_RANK', 'NTILE', 'LAG', 'LEAD', 'FIRST_VALUE', 'LAST_VALUE']);
export const AGG = new Set(['SUM', 'AVG', 'MIN', 'MAX', 'COUNT', 'COUNT_BIG', 'STDEV', 'STDEVP', 'VAR', 'VARP', 'STRING_AGG', 'APPROX_COUNT_DISTINCT']);

export const isText = (t) => !!t && TEXT.has(t.base);
export function pgType(t, col = false) {
  const [a, b] = t.args; const ci = col ? ' COLLATE tsql.ci' : '';
  switch (t.base) {
    case 'INT': case 'INTEGER': return 'integer'; case 'BIGINT': return 'bigint'; case 'SMALLINT': case 'TINYINT': case 'BIT': return 'smallint';
    case 'DECIMAL': case 'NUMERIC': case 'DEC': return `numeric(${a ?? 18},${b ?? 0})`; case 'MONEY': return 'numeric(19,4)'; case 'SMALLMONEY': return 'numeric(10,4)';
    case 'FLOAT': return a && a <= 24 ? 'real' : 'double precision'; case 'REAL': return 'real';
    case 'VARCHAR': case 'NVARCHAR': return (a === 'MAX' ? 'text' : `varchar(${a ?? (col ? 1 : 30)})`) + ci; case 'CHAR': case 'NCHAR': return `char(${a ?? (col ? 1 : 30)})${ci}`;
    case 'TEXT': case 'NTEXT': case 'XML': return `text${ci}`; case 'SYSNAME': return `varchar(128)${ci}`;
    case 'DATE': return 'date'; case 'DATETIME': return 'timestamp(3)'; case 'SMALLDATETIME': return 'timestamp(0)'; case 'DATETIME2': return `timestamp(${Math.min(a ?? 6, 6)})`;
    case 'DATETIMEOFFSET': return `timestamptz(${Math.min(a ?? 6, 6)})`; case 'TIME': return `time(${Math.min(a ?? 6, 6)})`;
    case 'UNIQUEIDENTIFIER': return 'uuid'; case 'VARBINARY': case 'BINARY': return 'bytea'; case 'SQL_VARIANT': return `text${ci}`; case 'ROWVERSION': case 'TIMESTAMP': return 'bigint';
    default: throw new TsqlError(2715, `Column, parameter, or variable: Cannot find data type ${t.raw}.`);
  }
}

let uniq = 0;
export class Gen {
  /* scope: { vars: Map, names: Map of rewritten column refs }, eng: the engine (catalog, session values) */
  constructor(eng, scope) { this.eng = eng; this.scope = scope; this.ctes = []; this.subst = null; }
  no(what, line) { throw new TsqlError(0, `The practice engine does not run ${what}. It works on a real SQL Server.`, { line, abort: true }); }

  /* ---------- Static types, only where they change the answer ---------- */
  stype(e) {
    if (!e) return null;
    switch (e.k) {
      case 'str': return { base: 'VARCHAR', args: [], lit: true };
      case 'num': return /[eE]/.test(e.v) ? { base: 'FLOAT', args: [] } : e.v.includes('.') ? { base: 'NUMERIC', args: [] } : { base: 'INT', args: [] };
      case 'paren': case 'collate': return this.stype(e.e);
      case 'var': return this.scope.vars.get(e.name)?.type || null;
      case 'cast': return e.type;
      case 'case': for (const w of e.whens) { const t = this.stype(w.e); if (t) return t; } return this.stype(e.els);
      case 'bin': { const l = this.stype(e.l), r = this.stype(e.r); if (e.op === '+' && (isText(l) || isText(r))) return isText(l) && isText(r) ? { base: 'VARCHAR', args: ['MAX'] } : isText(l) ? r : l; if (l && r && INTS.has(l.base) && INTS.has(r.base)) return { base: 'INT', args: [] }; if (this.money(e)) return { base: 'MONEY', args: [] }; return null; }
      case 'fn':
        if (/^(GETDATE|GETUTCDATE|CURRENT_TIMESTAMP)$/.test(e.name)) return { base: 'DATETIME', args: [] };
        if (/^(SYSDATETIME|SYSUTCDATETIME)$/.test(e.name)) return { base: 'DATETIME2', args: [] };
        if (/^(DATEADD|DATETRUNC)$/.test(e.name)) return this.stype(e.args.at(-1))?.lit ? { base: 'DATETIME', args: [] } : this.stype(e.args.at(-1));
        if (/^(EOMONTH|DATEFROMPARTS)$/.test(e.name)) return { base: 'DATE', args: [] };
        if (/^(DATEDIFF|DATEPART|YEAR|MONTH|DAY|LEN|CHARINDEX|COUNT|ROW_NUMBER|RANK|DENSE_RANK)$/.test(e.name)) return { base: 'INT', args: [] };
        if (/^(UPPER|LOWER|LTRIM|RTRIM|TRIM|LEFT|RIGHT|SUBSTRING|REPLACE|STUFF|CONCAT|CONCAT_WS|REPLICATE|FORMAT|DATENAME|STRING_AGG|QUOTENAME|SPACE|CHAR|ERROR_MESSAGE|STR|SESSION_CONTEXT)$/.test(e.name)) return { base: 'VARCHAR', args: ['MAX'] };
        if (/^(ISNULL|COALESCE|NULLIF|MIN|MAX)$/.test(e.name)) return this.stype(e.args[0]);
        return null;
      default: return null;
    }
  }

  /* ---------- Expressions ---------- */
  lit(v, type) { // a stored value with its type
    if (v === null || v === undefined) return `NULL::${pgType(type).replace(/ COLLATE .*/, '')}`;
    return `CAST(${S(v)} AS ${pgType(type)})${isText(type) ? ' COLLATE tsql.ci' : ''}`;
  }
  x(e) {
    switch (e.k) {
      case 'num': return /[eE]/.test(e.v) ? `${S(e.v)}::float8` : e.v; case 'null': return 'NULL'; case 'str': return S(e.v); case 'hex': return `decode(${S(e.v.slice(2))}, 'hex')`;
      case 'default': return 'DEFAULT'; case 'star': return '*'; case 'raw': return e.sql;
      case 'action': return 'merge_action()';
      case 'paren': return `(${this.x(e.e)})`;
      case 'collate': return /_CS_|_BIN/i.test(e.name) ? `(${this.x(e.e)} COLLATE "C")` : `(${this.x(e.e)} COLLATE tsql.ci)`;
      case 'var': return this.varRef(e.name);
      case 'sysvar': return this.eng.sysvar(e.name);
      case 'col': return this.col(e);
      case 'un': return e.op === '~' ? `(~${this.x(e.e)})` : `(${e.op}${this.x(e.e)})`;
      case 'bin': return this.bin(e);
      case 'cast': return this.cast(e);
      case 'case': return `CASE${e.base ? ` ${this.x(e.base)}` : ''}${e.whens.map((w) => ` WHEN ${e.base ? this.x(w.c) : this.c(w.c)} THEN ${this.x(w.e)}`).join('')}${e.els ? ` ELSE ${this.x(e.els)}` : ''} END`;
      case 'sub': return `(${this.query(e.q, { sub: true })})`;
      case 'nextval': return `nextval(${S(e.name.map(Q).join('.'))})`;
      case 'attz': return `(${this.x(e.e)} AT TIME ZONE ${this.zone(e.tz)})`;
      case 'fn': return this.fn(e);
      default: throw new TsqlError(102, `Incorrect syntax near '${e.k}'.`);
    }
  }
  zone(e) { const z = { UTC: 'UTC', 'EASTERN STANDARD TIME': 'America/New_York', 'CENTRAL STANDARD TIME': 'America/Chicago', 'GMT STANDARD TIME': 'Europe/London', 'INDIA STANDARD TIME': 'Asia/Kolkata', 'TOKYO STANDARD TIME': 'Asia/Tokyo' }; return e.k === 'str' ? S(z[e.v.toUpperCase()] || e.v) : this.x(e); }
  varRef(name) {
    if (this.scope.names?.has(name)) return this.scope.names.get(name);
    const v = this.scope.vars.get(name);
    if (!v) throw new TsqlError(137, `Must declare the scalar variable "${name}".`, { severity: 15, abort: true });
    if (v.table) throw new TsqlError(137, `Must declare the scalar variable "${name}".`, { severity: 15, abort: true });
    return this.lit(v.val, v.type);
  }
  col(e) {
    const p = e.parts.map((x) => x.toLowerCase());
    if (p.length > 2) p.splice(0, p.length - 2);
    return p.map((x) => x === '*' ? '*' : Q(x)).join('.');
  }
  bin(e) {
    const op = e.op === '^' ? '#' : e.op;
    if (op === '+') {
      const l = this.stype(e.l), r = this.stype(e.r);
      if (isText(l) && isText(r)) return `(${this.asText(e.l)} || ${this.asText(e.r)})`;
      if ((isText(l) && e.r.k === 'null') || (isText(r) && e.l.k === 'null')) return 'NULL::text';
      const chain = (x) => x.k === 'bin' && x.op === '+' ? `(${this.x(x)})` : this.x(x);
      return `(${chain(e.l)} + ${chain(e.r)})`;
    }
    if ((op === '/' || op === '*') && this.money(e)) return op === '/' ? `trunc((${this.x(e.l)})::numeric / ${this.x(e.r)}, 4)` : `round((${this.x(e.l)})::numeric * ${this.x(e.r)}, 4)`;
    return `(${this.x(e.l)} ${op} ${this.x(e.r)})`;
  }
  money(e) { const l = this.stype(e.l)?.base, r = this.stype(e.r)?.base, m = (t) => t === 'MONEY' || t === 'SMALLMONEY'; return (m(l) && (m(r) || INTS.has(r))) || (m(r) && INTS.has(l)); } // MONEY keeps four decimals after every step
  trimmed(e) { return e.k === 'str' ? S(e.v.replace(/ +$/, '')) + (e.v.trim() ? '' : '::text') : this.x(e); } // trailing spaces do not count in comparisons
  asText(e) { return e.k === 'str' ? `${S(e.v)}::text` : this.x(e); }
  ts(e) { return `tsql.ts(${this.asText(e)})`; }
  cast(e) {
    const t = e.type, b = t.base, v = this.asText(e.e), from = this.stype(e.e);
    if (e.e.k === 'null') return `NULL::${pgType(t).replace(/ COLLATE .*/, '')}`;
    if (e.try) {
      const pg = pgType(t).replace(/ COLLATE .*/, '');
      const read = `tsql.plain(tsql.str(${v}), '${INTS.has(b) ? 'int' : /^(FLOAT|REAL)$/.test(b) ? 'float' : /MONEY$/.test(b) ? 'money' : /^(DATE|DATETIME|DATETIME2|SMALLDATETIME)$/.test(b) ? 'date' : ''}')`;
      if (INTS.has(b)) return `(CASE WHEN tsql.valid(${read}, 'numeric') AND ((tsql.str(${v}) COLLATE "C") !~ '[.eE]' OR ${isText(from) || !from ? 'pg_typeof(' + v + ") NOT IN ('text'::regtype, 'character varying'::regtype)" : 'true'}) THEN trunc(${read}::numeric)::${pg} END)`;
      if (isText(t)) return this.cast({ ...e, try: false });
      if (e.style && /DATE|TIME/.test(b) && this.dmy(e.style)) { const c = `(${v} COLLATE "C")`; return `(CASE WHEN ${c} ~ '^\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{4}$' AND tsql.valid(regexp_replace(${c}, ${this.dmy(e.style)}), 'date') THEN regexp_replace(${c}, ${this.dmy(e.style)})::${pg} END)`; }
      return `(CASE WHEN tsql.valid(${read}, ${S(pg)}) THEN ${read}::${pg} END)`;
    }
    if (b === 'BIT') return `(CASE WHEN ${v} IS NULL THEN NULL WHEN lower(${v}::text) IN ('0', 'false') OR (${v}::text ~ '^[-+0. ]*$') THEN 0 ELSE 1 END)::smallint`;
    if (INTS.has(b)) return `tsql.to_${b === 'INTEGER' ? 'int' : b.toLowerCase()}(${v})`;
    if (isText(t)) {
      const pg = pgType(t).replace(/ COLLATE .*/, '');
      const s = e.style ? `tsql.dstyle(${this.ts(e.e)}, ${this.x(e.style)})` : from && /^(DATETIME|SMALLDATETIME)$/.test(from.base) ? `tsql.dstyle(${v}, 0)` : `tsql.str(${v})`;
      return `(${s}::${pg} COLLATE tsql.ci)`;
    }
    if (/^(DATE|DATETIME|DATETIME2|SMALLDATETIME)$/.test(b)) { const pg = pgType(t); if (e.style && this.dmy(e.style)) return `tsql.ts(regexp_replace(${v} COLLATE "C", ${this.dmy(e.style)}))::${pg}`; return b === 'DATETIME' ? `tsql.tick(${this.ts(e.e)})` : `${this.ts(e.e)}::${pg}`; }
    if (b === 'TIME') return `${this.ts(e.e)}::${pgType(t)}`;
    if (/MONEY$/.test(b) && isText(from)) return `CAST(tsql.plain(${v}, 'money') AS ${pgType(t)})`;
    if (/^(DECIMAL|NUMERIC|DEC|FLOAT|REAL)$/.test(b) && isText(from)) { const f = b === 'FLOAT' || b === 'REAL', w = f ? `tsql.plain(${v}, 'float')` : v; return `CAST(CASE WHEN tsql.valid(${w}, 'numeric') OR tsql.fail(8114, 'Error converting data type varchar to ${f ? 'float' : 'numeric'}.') THEN ${w} END AS ${pgType(t)})`; }
    return `CAST(${v} AS ${pgType(t)})`;
  }
  // Styles that read day/month/year text: a pattern and replacement giving yyyy-mm-dd
  dmy(style) { const n = Number(style.v); if ([103, 104, 105].includes(n)) return `'^(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{4})$', '\\3-\\2-\\1'`; if (n === 101 || n === 110) return `'^(\\d{1,2})[/-](\\d{1,2})[/-](\\d{4})$', '\\3-\\1-\\2'`; return null; }

  order(list, inWindow) {
    return list.map((o) => {
      if (inWindow && o.e.k === 'num') throw new TsqlError(5308, 'Windowed functions, aggregates and NEXT VALUE FOR functions do not support integer indices as ORDER BY clause expressions.');
      return `${this.x(o.e)} ${o.desc ? 'DESC NULLS LAST' : 'ASC NULLS FIRST'}`;
    }).join(', ');
  }
  over(f) {
    const w = f.over;
    if (!w) return '';
    if (NEED_ORDER.has(f.name) && !w.order && !w.ref) throw new TsqlError(4112, `The function '${f.name}' must have an OVER clause with ORDER BY.`, { severity: 15 });
    return ` OVER ${this.win(w)}`;
  }
  win(w) { if (w.ref && !w.part && !w.order && !w.frame) return Q(w.ref); return `(${[w.ref ? Q(w.ref) : '', w.part ? `PARTITION BY ${w.part.map((e) => this.x(e)).join(', ')}` : '', w.order ? `ORDER BY ${this.order(w.order, true)}` : '', w.frame || ''].filter(Boolean).join(' ')})`; }

  fn(f) {
    const a = f.args, X = (i) => this.x(a[i]), T = (i) => this.asText(a[i]), n = f.name;
    const need = (lo, hi = lo) => { if (a.length < lo || a.length > hi) throw new TsqlError(174, `The ${n.toLowerCase()} function requires ${lo === hi ? lo : `${lo} to ${hi}`} argument(s).`, { severity: 15 }); };
    if (f.schema && !/^(sys)$/i.test(f.schema)) return this.eng.scalarCall(this, f);
    if (f.over && !AGG.has(n) && !RANK.has(n) && !/^PERCENTILE_/.test(n)) throw new TsqlError(195, `'${n}' is not a recognized built-in function name.`, { severity: 15 });
    const d = f.distinct ? 'DISTINCT ' : '';
    switch (n) {
      case 'COUNT': case 'COUNT_BIG': return `count(${f.star ? '*' : d + X(0)})${this.over(f)}`;
      case 'APPROX_COUNT_DISTINCT': return `count(DISTINCT ${X(0)})${this.over(f)}`;
      case 'SUM': need(1); return `${this.num(a[0], 'SUM')}sum(${d}${X(0)})${this.over(f)}`;
      case 'AVG': need(1); return `${this.num(a[0], 'AVG')}avg(${d}${X(0)})${this.over(f)}`;
      case 'MIN': case 'MAX': need(1); return `${n.toLowerCase()}(${X(0)})${this.over(f)}`;
      case 'STDEV': return `stddev_samp((${X(0)})::double precision)${this.over(f)}`; case 'STDEVP': return `stddev_pop((${X(0)})::double precision)${this.over(f)}`;
      case 'VAR': return `var_samp((${X(0)})::double precision)${this.over(f)}`; case 'VARP': return `var_pop((${X(0)})::double precision)${this.over(f)}`;
      case 'STRING_AGG': need(2); return `string_agg(tsql.str(${T(0)}), ${T(1)}${f.within ? ` ORDER BY ${this.order(f.within)}` : ''})${this.over(f)}`;
      case 'PERCENTILE_CONT': case 'PERCENTILE_DISC': if (!f.over) throw new TsqlError(10753, `The function '${n}' must have an OVER clause.`, { severity: 15 }); return `tsql.pct_${n === 'PERCENTILE_CONT' ? 'cont' : 'disc'}((${f.within[0].desc ? `1 - ${X(0)}` : X(0)})::double precision, (${this.x(f.within[0].e)})::double precision)${this.over(f)}`;
      case 'ROW_NUMBER': case 'RANK': case 'DENSE_RANK': case 'CUME_DIST': case 'PERCENT_RANK': if (!f.over) throw new TsqlError(10753, `The function '${n}' must have an OVER clause.`, { severity: 15 }); return `${n.toLowerCase()}()${this.over(f)}`;
      case 'NTILE': return `ntile((${X(0)})::int)${this.over(f)}`;
      case 'LAG': case 'LEAD': case 'FIRST_VALUE': case 'LAST_VALUE': if (!f.over) throw new TsqlError(10753, `The function '${n}' must have an OVER clause.`, { severity: 15 }); return `${n.toLowerCase()}(${a.map((_, i) => X(i)).join(', ')})${f.nulls ? ` ${f.nulls} NULLS` : ''}${this.over(f)}`;
      case 'GROUPING': return `GROUPING(${X(0)})`; case 'GROUPING_ID': return `GROUPING(${a.map((_, i) => X(i)).join(', ')})`;
      case 'ISNULL': { need(2); const t = this.stype(a[0]); return `COALESCE(${X(0)}, ${t?.args.length && isText(t) && t.args[0] !== 'MAX' ? this.cast({ k: 'cast', e: a[1], type: t }) : X(1)})`; } case 'COALESCE': return `COALESCE(${a.map((_, i) => X(i)).join(', ')})`; case 'NULLIF': need(2); return `NULLIF(${X(0)}, ${X(1)})`;
      case 'CHOOSE': return `(CASE ${X(0)}${a.slice(1).map((_, i) => ` WHEN ${i + 1} THEN ${X(i + 1)}`).join('')} END)`;
      case 'GREATEST': case 'LEAST': return `${n}(${a.map((_, i) => X(i)).join(', ')})`;
      case 'SIGN': need(1); return `tsql.sign(${X(0)})`;
      case 'ABS': case 'CEILING': case 'FLOOR': need(1); return `${n.toLowerCase()}(${X(0)})`;
      case 'ROUND': need(2, 3); return `tsql.round(${a.map((_, i) => X(i)).join(', ')})`; case 'POWER': need(2); return `tsql.power(${X(0)}, (${X(1)})::double precision)`;
      case 'SQRT': case 'EXP': case 'SIN': case 'COS': case 'TAN': case 'ATAN': need(1); return `${n.toLowerCase()}((${X(0)})::double precision)`; case 'SQUARE': return `pg_catalog.power((${X(0)})::double precision, 2)`; case 'PI': return 'pi()';
      case 'LOG': need(1, 2); return a.length > 1 ? `(ln((${X(0)})::double precision) / ln((${X(1)})::double precision))` : `ln((${X(0)})::double precision)`; case 'LOG10': return `log((${X(0)})::double precision)`;
      case 'RAND': return 'random()'; case 'NEWID': case 'NEWSEQUENTIALID': return 'gen_random_uuid()';
      case 'LEN': need(1); return `tsql.len(tsql.str(${T(0)}))`; case 'DATALENGTH': return `octet_length(tsql.str(${T(0)}))`;
      case 'LEFT': case 'RIGHT': need(2); return `"${n.toLowerCase()}"(tsql.str(${T(0)}), (${X(1)})::int)`; case 'SUBSTRING': need(3); return `substr(tsql.str(${T(0)}), (${X(1)})::int, (${X(2)})::int)`;
      case 'UPPER': case 'LOWER': case 'LTRIM': case 'RTRIM': case 'REVERSE': return `${n.toLowerCase()}(${T(0)})`;
      case 'TRIM': return a.length > 1 ? `btrim(${T(1)}, ${T(0)})` : `btrim(${T(0)})`;
      case 'CHARINDEX': return `tsql.charindex(${a.map((_, i) => i < 2 ? T(i) : X(i)).join(', ')})`; case 'PATINDEX': return `tsql.patindex(${T(0)}, ${T(1)})`;
      case 'REPLACE': need(3); return `tsql.replace(${T(0)}, ${T(1)}, ${T(2)})`; case 'STUFF': need(4); return `tsql.stuff(${T(0)}, ${X(1)}, ${X(2)}, ${T(3)})`; case 'TRANSLATE': return `translate(${T(0)}, ${T(1)}, ${T(2)})`;
      case 'REPLICATE': return `repeat(${T(0)}, ${X(1)})`; case 'SPACE': return `repeat(' ', ${X(0)})`; case 'CHAR': case 'NCHAR': return `chr(${X(0)})`; case 'ASCII': case 'UNICODE': return `ascii(${T(0)})`;
      case 'CONCAT': return `concat(${a.map((_, i) => a[i].k === 'null' ? "''" : `tsql.str(${T(i)})`).join(', ')})`; case 'CONCAT_WS': return `concat_ws(${a.map((_, i) => `tsql.str(${T(i)})`).join(', ')})`;
      case 'QUOTENAME': return `tsql.quotename(${a.map((_, i) => T(i)).join(', ')})`; case 'STR': return `lpad(pg_catalog.round((${X(0)})::numeric, ${a[2] ? X(2) : 0})::text, ${a[1] ? X(1) : 10})`;
      case 'FORMAT': need(2, 3); return `tsql.format(${X(0)}, ${T(1)})`; case 'ISNUMERIC': return `tsql.isnumeric(${T(0)})`; case 'ISDATE': return `(CASE WHEN tsql.valid(${T(0)}, 'timestamp') THEN 1 ELSE 0 END)`;
      case 'HASHBYTES': return `sha256(convert_to(${T(1)}, 'UTF8'))`; case 'CHECKSUM': return `hashtext(concat(${a.map((_, i) => X(i)).join(", '|', ")}))`;
      case 'JSON_VALUE': return `tsql.json_value(${T(0)}, ${T(1)})`; case 'JSON_QUERY': return `tsql.json_query(${T(0)}, ${T(1)})`; case 'ISJSON': return `(CASE WHEN tsql.valid(${T(0)}, 'jsonb') THEN 1 ELSE 0 END)`;
      case 'GETDATE': case 'CURRENT_TIMESTAMP': case 'GETUTCDATE': return "(now() AT TIME ZONE 'UTC')::timestamp(3)"; case 'SYSDATETIME': case 'SYSUTCDATETIME': return "(clock_timestamp() AT TIME ZONE 'UTC')"; case 'SYSDATETIMEOFFSET': return 'clock_timestamp()';
      case 'DATEADD': need(2); return `tsql.dateadd(${S(f.part)}, (trunc((${X(0)})::numeric))::bigint, ${a[1].k === 'str' ? this.ts(a[1]) : X(1)})`;
      case 'DATEDIFF': case 'DATEDIFF_BIG': need(2); return `tsql.datediff(${S(f.part)}, ${this.ts(a[0])}, ${this.ts(a[1])})::int`.replace(/::int$/, n === 'DATEDIFF' ? '::int' : '');
      case 'DATEPART': return `tsql.datepart(${S(f.part)}, ${this.ts(a[0])}, ${this.eng.dateFirst})`; case 'DATENAME': return `tsql.datename(${S(f.part)}, ${this.ts(a[0])})`;
      case 'YEAR': case 'MONTH': case 'DAY': return `tsql.datepart('${n.toLowerCase()}', ${this.ts(a[0])})`;
      case 'DATETRUNC': return `tsql.datetrunc(${S(f.part)}, ${a[0].k === 'str' ? this.ts(a[0]) : X(0)})`; case 'DATE_BUCKET': return `tsql.date_bucket(${S(f.part)}, ${X(0)}, ${a[1].k === 'str' ? this.ts(a[1]) : X(1)}${a[2] ? `, ${this.ts(a[2])}` : ''})`;
      case 'EOMONTH': return `tsql.eomonth(${this.ts(a[0])}${a[1] ? `, ${X(1)}` : ''})`; case 'DATEFROMPARTS': need(3); return `tsql.mkdate(${X(0)}, ${X(1)}, ${X(2)})`;
      case 'DATETIMEFROMPARTS': case 'DATETIME2FROMPARTS': return `make_timestamp(${X(0)}, ${X(1)}, ${X(2)}, ${X(3)}, ${X(4)}, (${X(5)})::double precision)`; case 'TIMEFROMPARTS': return `make_time(${X(0)}, ${X(1)}, (${X(2)})::double precision)`;
      case 'SWITCHOFFSET': case 'TODATETIMEOFFSET': return X(0);
      case 'OBJECT_ID': return this.eng.objectId(this, a); case 'DB_NAME': return "'practice'"; case 'SUSER_SNAME': case 'SYSTEM_USER': case 'CURRENT_USER': case 'USER': case 'SESSION_USER': case 'ORIGINAL_LOGIN': case 'USER_NAME': return "'learner'"; case 'HOST_NAME': return "'browser'"; case 'APP_NAME': return "'quant desk'"; case 'COL_LENGTH': return this.eng.colLength(this, a); case 'OBJECT_NAME': return `(SELECT name FROM tsql.sys_tables WHERE object_id = ${this.x(a[0])})`;
      case 'SCOPE_IDENTITY': case 'IDENT_CURRENT': return this.eng.lastIdentity === null ? 'NULL::numeric' : String(this.eng.lastIdentity); case 'ROWCOUNT_BIG': return String(this.eng.rowcount); case 'XACT_STATE': return String(this.eng.xactState());
      case 'ERROR_NUMBER': case 'ERROR_SEVERITY': case 'ERROR_STATE': case 'ERROR_LINE': { const v = this.eng.caught?.[n.slice(6).toLowerCase()]; return v === undefined || v === null ? 'NULL::int' : `(${v})`; } case 'ERROR_MESSAGE': return this.eng.caught ? `${S(this.eng.caught.message)}::text` : 'NULL::text'; case 'ERROR_PROCEDURE': return this.eng.caught?.proc ? `${S(this.eng.caught.proc)}::text` : 'NULL::text';
      case 'SESSION_CONTEXT': need(1); return `tsql.ctx((${X(0)})::text)`;
      default: throw new TsqlError(195, `'${n}' is not a recognized built-in function name.`, { severity: 15, line: f.line });
    }
  }
  num(e, fn) { const t = this.stype(e); if (isText(t)) throw new TsqlError(8117, `Operand data type varchar is invalid for ${fn.toLowerCase()} operator.`); if (t && /^(DATE|DATETIME|DATETIME2)$/.test(t.base)) throw new TsqlError(8117, `Operand data type ${t.base.toLowerCase()} is invalid for ${fn.toLowerCase()} operator.`); return ''; }

  /* ---------- Conditions ---------- */
  c(e) {
    switch (e.k) {
      case 'and': return `(${this.c(e.l)} AND ${this.c(e.r)})`; case 'or': return `(${this.c(e.l)} OR ${this.c(e.r)})`; case 'not': return `(NOT ${this.c(e.e)})`; case 'cparen': return `(${this.c(e.e)})`;
      case 'cmp': return this.cmp(e);
      case 'isnull': return `(${this.x(e.e)} IS ${e.not ? 'NOT ' : ''}NULL)`; case 'distinct': return `(${this.x(e.l)} IS ${e.not ? 'NOT ' : ''}DISTINCT FROM ${this.x(e.r)})`;
      case 'in': return `(${this.x(e.e)} ${e.not ? 'NOT ' : ''}IN (${e.q ? this.query(e.q, { sub: true }) : e.list.map((v) => this.trimmed(v)).join(', ')}))`;
      case 'between': return `(${this.x(e.e)} ${e.not ? 'NOT ' : ''}BETWEEN ${this.x(e.a)} AND ${this.x(e.b)})`;
      case 'like': return `(${e.not ? 'NOT ' : ''}tsql."like"(tsql.str(${this.asText(e.e)}), ${this.asText(e.p)}${e.esc ? `, ${this.asText(e.esc)}` : ''}))`;
      case 'exists': return `EXISTS (${this.query(e.q, { sub: true, exists: true })})`;
      case 'quant': return `(${this.x(e.l)} ${e.op} ${e.quant} (${this.query(e.q, { sub: true })}))`;
      case 'updated': return 'true'; case 'raw': return e.sql;
      default: throw new TsqlError(4145, 'An expression of non-boolean type specified in a context where a condition is expected.', { severity: 15 });
    }
  }
  cmp(e) {
    const l = this.stype(e.l), r = this.stype(e.r);
    // Two literals or variables of text compare without case, like the default collation.
    if (isText(l) && isText(r)) return `(${this.trimmed(e.l)} COLLATE tsql.ci ${e.op} ${this.trimmed(e.r)})`;
    if (isText(l) || isText(r)) return `(${this.trimmed(e.l)} ${e.op} ${this.trimmed(e.r)})`;
    // Text against a number: the text converts.
    if (l && r && isText(l) && !l.lit && INTS.has(r.base)) return `(tsql.to_int(${this.x(e.l)}) ${e.op} ${this.x(e.r)})`;
    if (l && r && isText(r) && !r.lit && INTS.has(l.base)) return `(${this.x(e.l)} ${e.op} tsql.to_int(${this.x(e.r)}))`;
    return `(${this.x(e.l)} ${e.op} ${this.x(e.r)})`;
  }

  /* ---------- Queries ---------- */
  query(q, o = {}) {
    const saved = this.ctes.length; let pre = '';
    if (q.ctes?.length) pre = this.with(q.ctes, q.option);
    const core = q.body.k === 'core' ? q.body : null;
    const inner = o.sub || o.derived || o.cte;
    if (inner && q.order && !(core?.top) && !q.offset && !q.forx) throw new TsqlError(1033, 'The ORDER BY clause is invalid in views, inline functions, derived tables, subqueries, and common table expressions, unless TOP, OFFSET or FOR XML is also specified.', { severity: 15, abort: true });
    let sql = this.body(q.body, { ...o, order: q.order });
    let tail = '';
    if (q.order) tail += ` ORDER BY ${this.queryOrder(q, core)}`;
    if (core?.top) tail += this.limit(core.top, () => `${pre}${sql}`, q.order);
    if (q.offset) { tail += ` OFFSET ${this.x(q.offset)} ROWS`; if (q.fetch) tail += ` FETCH NEXT ${this.x(q.fetch)} ROWS ONLY`; }
    sql += tail;
    if (q.forx) sql = this.forX(q, sql);
    this.ctes.length = saved;
    return pre + sql;
  }
  queryOrder(q, core) {
    return q.order.map((o) => {
      // ORDER BY may name an output column; a set operation can only use those.
      let e = this.x(o.e); if (o.e.k === 'num') e = o.e.v;
      return `${e} ${o.desc ? 'DESC NULLS LAST' : 'ASC NULLS FIRST'}`;
    }).join(', ');
  }
  limit(t, whole, order) {
    if (t.ties && !order) throw new TsqlError(1062, 'The TOP N WITH TIES clause is not allowed without a corresponding ORDER BY clause.', { severity: 15 });
    const n = t.percent ? `(SELECT ceil(count(*) * (${this.x(t.n)}) / 100.0)::bigint FROM (${whole()}) "$p")` : `(${this.x(t.n)})`;
    return t.ties ? ` FETCH FIRST ${n} ROWS WITH TIES` : ` LIMIT ${n}`;
  }
  forX(q, sql) {
    if (q.forx.kind === 'XML') { if (q.forx.mode !== 'PATH' || q.forx.arg !== '') this.no("FOR XML other than the PATH('') string trick"); return `SELECT string_agg("$v"::text, '') FROM (${sql.replace(`AS "${NONAME}"`, 'AS "$v"')}) "$x"("$v")`; }
    const wrap = q.forx.opts.includes('WITHOUT_ARRAY_WRAPPER'); const nulls = q.forx.opts.includes('INCLUDE_NULL_VALUES'); const core = q.body.k === 'core' && !q.body.items.some((i) => i.star) ? q.body : null; const obj = core ? `json_build_object(${core.items.map((i) => { const n = this.itemName(i) || ''; return `${S(n)}, "$j".${Q(n)}`; }).join(', ')})` : 'to_json("$j")'; const row = nulls ? obj : `json_strip_nulls(${obj})`;
    return `SELECT ${wrap ? '' : `'[' || `}string_agg(tsql.jmin(${row}), ',')${wrap ? '' : ` || ']'`} AS "JSON" FROM (${sql}) "$j"`;
  }
  body(b, o) {
    if (b.k === 'set') { const side = (x) => { if (x.k === 'core' && x.top) return `(${this.core(x, { ...o, order: null })}${this.limit(x.top, () => this.core(x, o))})`; return x.k === 'set' ? `(${this.body(x, o)})` : this.core(x, { ...o, order: null }); }; const left = side(b.l); o = { ...o, named: null }; return `${left} ${b.op}${b.all ? ' ALL' : ''} ${side(b.r)}`; }
    return this.core(b, o);
  }
  itemName(it) { if (it.as) return it.as; if (it.e?.k === 'col') return it.e.parts.at(-1); return null; }
  core(s, o) {
    if (s.group) this.checkGroup(s);
    const items = s.items.map((it, i) => {
      if (it.star) return it.of ? `${it.of.slice(-1).map(Q)}.*` : '*';
      const name = this.itemName(it); if (name) this.eng.shown(name);
      if (!name && o.named) throw new TsqlError(8155, `No column name was specified for column ${i + 1} of '${o.named}'.`);
      return `${this.x(it.e)} AS ${name ? Q(name) : `"${NONAME}"`}`;
    });
    if (o.rec === 'start') items[0] = items[0].replace(/^([\s\S]*) AS ("(?:[^"]|"")*")$/, `CASE WHEN tsql.rec_start('${o.recId}') THEN $1 END AS $2`);
    if (o.rec === 'step' && !s.items[0].star) items[0] = items[0].replace(/^([\s\S]*) AS ("(?:[^"]|"")*")$/, `CASE WHEN tsql.rec_ok('${o.recId}', ${o.recMax}) THEN $1 END AS $2`);
    let sql = `SELECT ${s.distinct ? 'DISTINCT ' : ''}${items.join(', ')}`;
    if (s.from) sql += ` FROM ${s.from.map((t) => this.t(t)).join(', ')}`;
    const where = [s.where ? this.c(s.where) : '', o.rec === 'step' ? `tsql.rec_tick('${o.recId}')` : ''].filter(Boolean).join(' AND '); if (where) sql += ` WHERE ${where}`;
    if (s.group) sql += ` GROUP BY ${s.group.map((g) => this.g(g)).join(', ')}`;
    if (s.having) sql += ` HAVING ${this.c(s.having)}`;
    if (s.windows) sql += ` WINDOW ${s.windows.map((w) => `${Q(w.name)} AS ${this.win(w.w)}`).join(', ')}`;
    return sql;
  }
  g(g) { switch (g.k) { case 'e': return this.x(g.e); case 'tuple': return `(${g.items.map((e) => this.x(e.k === 'e' ? e.e : e)).join(', ')})`; case 'sets': return `GROUPING SETS (${g.items.map((i) => this.g(i)).join(', ')})`; default: return `${g.k.toUpperCase()} (${g.items.map((i) => this.g(i)).join(', ')})`; } }
  checkGroup(s) {
    const flat = (g) => g.k === 'e' ? [g.e] : g.items.flatMap((i) => i.k === 'e' || i.items ? flat(i) : [i]);
    for (const e of s.group.flatMap(flat)) {
      if (e.k === 'num' || e.k === 'str') throw new TsqlError(164, 'Each GROUP BY expression must contain at least one column that is not an outer reference.');
      // SQL Server cannot group by a SELECT alias; Postgres can. Note it so the engine can check.
      if (e.k === 'col' && e.parts.length === 1) { const n = e.parts[0].toLowerCase(); const hit = s.items.find((i) => i.as && i.as.toLowerCase() === n && !(i.e.k === 'col' && i.e.parts.at(-1).toLowerCase() === n)); if (hit && s.from) this.eng.aliasChecks.push({ name: e.parts[0], from: s.from, ctes: [...this.ctes], line: e.line, gen: this }); }
    }
  }
  with(ctes, option) {
    const max = option?.maxRecursion ?? 100; let recursive = false;
    const out = ctes.map((c) => {
      const me = c.name.toLowerCase(); const uses = (n) => !!n && typeof n === 'object' && (Array.isArray(n) ? n.some(uses) : (n.k === 'table' && n.name.length === 1 && n.name[0].toLowerCase() === me) || Object.values(n).some(uses));
      let sql; const b = c.q.body;
      this.ctes.push({ name: me, sql: null });
      if (uses(c.q)) {
        recursive = true;
        if (b.k !== 'set' || b.op !== 'UNION' || !b.all) throw new TsqlError(252, `Recursive common table expression '${c.name}' does not contain a top-level UNION ALL operator.`);
        const id = String(++uniq); const names = c.cols ? null : c.name;
        const anchor = (x) => x.k === 'set' ? anchor(x.l) : x, base = anchor(b.l), rec = b.r.k === 'core' ? b.r : null;
        if (rec && !base.items.some((i) => i.star)) base.items.forEach((it, i) => { const a = this.stype(it.e), re = rec.items[i]?.e, r = re && (this.stype(re) || (re.k === 'bin' && re.op === '+' && [re.l, re.r].some((z) => z.k === 'str') ? { base: 'VARCHAR', args: ['MAX'] } : null)); if (isText(a) && isText(r) && (a.lit || String(a.args) !== String(r.args) || a.base !== r.base)) throw new TsqlError(240, `Types don't match between the anchor and the recursive part in column "${c.cols?.[i] || this.itemName(it) || i + 1}" of recursive query "${c.name}".`); });
        const step = (x) => x.k === 'set' ? `(${step(x.l)} UNION ALL ${step(x.r)})` : this.core(x, uses(x) ? { rec: 'step', recId: id, recMax: max } : { rec: 'start', recId: id, named: names });
        sql = `${step(b.l)} UNION ALL ${step(b.r)}`;
      } else sql = this.query(c.q, { cte: true, named: c.cols ? null : c.name });
      if (c.cols) c.cols.forEach((n) => this.eng.shown(n));
      const text = `${Q(c.name)}${c.cols ? ` (${c.cols.map(Q).join(', ')})` : ''} AS (${sql})`; this.ctes.at(-1).sql = text; this.ctes.at(-1).rec = uses(c.q); return text;
    });
    return `WITH ${recursive ? 'RECURSIVE ' : ''}${out.join(', ')} `;
  }
  // The WITH prefix needed to look at a table expression on its own.
  prefix(ctes = this.ctes) { const l = ctes.filter((c) => c.sql); return l.length ? `WITH ${l.some((c) => c.rec) ? 'RECURSIVE ' : ''}${l.map((c) => c.sql).join(', ')} ` : ''; }

  /* ---------- Tables ---------- */
  name(parts) {
    const n = parts.at(-1); if (!this.eng.names.has(n.toLowerCase())) this.eng.shown(n);
    if (n[0] === '@') { const v = this.scope.vars.get(n.toLowerCase()); if (!v?.table) throw new TsqlError(1087, `Must declare the table variable "${n}".`, { severity: 15, abort: true }); return Q(v.table); }
    if (n[0] === '#') return Q(this.eng.tempName(n));
    if (parts.length === 1 && this.ctes.some((c) => c.name === n.toLowerCase())) return Q(n);
    if (parts.length > 1 && /^sys$/i.test(parts[0]) && /^(tables|columns|indexes|index_columns)$/i.test(n)) return `tsql.sys_${n.toLowerCase()}`;
    if (parts.length > 1 && /^sys$/i.test(parts[0])) this.no(`the sys.${n} catalog view`);
    if (parts.length > 1 && /^information_schema$/i.test(parts[0])) return `information_schema.${Q(n)}`;
    return parts.length > 1 ? parts.map(Q).join('.') : Q(n);
  }
  t(t) {
    const as = (n) => n.as ? ` AS ${Q(n.as)}${n.cols ? ` (${n.cols.map(Q).join(', ')})` : ''}` : '';
    switch (t.k) {
      case 'table': { if (t.sys) return this.eng.temporal(this, t, as(t)); const only = this.eng.rule(this, t.name, '"$r".'); if (only) return `(SELECT ${this.ctid ? '"$r".ctid AS ctid, ' : ''}"$r".* FROM ${this.name(t.name)} AS "$r" WHERE ${only})${as(t) || ` AS ${Q(t.name.at(-1))}`}`; return `${this.name(t.name)}${as(t) || (t.name.at(-1)[0] === '@' ? '' : t.name.at(-1)[0] === '#' ? ` AS ${Q(t.name.at(-1))}` : '')}`; }
      case 'rawtable': return `${t.sql} AS ${Q(t.as)}`;
      case 'derived': return `(${this.query(t.q, { derived: true, named: t.cols ? null : t.as })})${as(t)}`;
      case 'values': return `(VALUES ${t.rows.map((r) => `(${r.map((e) => this.x(e)).join(', ')})`).join(', ')})${as(t)}`;
      case 'group': return `(${this.t(t.t)})`;
      case 'join': return t.type === 'CROSS' ? `${this.t(t.l)} CROSS JOIN ${this.t(t.r)}` : `${this.t(t.l)} ${t.type} JOIN ${this.t(t.r)} ON ${this.c(t.on)}`;
      case 'apply': { const r = this.t(t.r); const lat = /^LATERAL /.test(r) ? r : t.r.k === 'derived' || t.r.k === 'values' || t.r.k === 'tvf' || t.r.k === 'pivot' ? `LATERAL ${r}` : r; return t.outer ? `${this.t(t.l)} LEFT JOIN ${lat} ON true` : `${this.t(t.l)} CROSS JOIN ${lat}`; }
      case 'tvf': return this.tvf(t, as(t));
      case 'pivot': return this.pivot(t); case 'unpivot': return this.unpivot(t);
      default: throw new TsqlError(102, `Incorrect syntax near '${t.k}'.`);
    }
  }
  tvf(t, as) {
    const n = t.name.at(-1).toUpperCase(); const a = t.args.map((e) => this.asText(e));
    if (t.name.length === 1) {
      if (n === 'STRING_SPLIT') return `tsql.string_split(${a[0]}, ${a[1]})${as || ' AS "string_split"'}`;
      if (n === 'GENERATE_SERIES') return `tsql.series(${a.join(', ')})${as || ' AS "generate_series"'}`;
      if (n === 'OPENJSON') return this.openjson(t, as);
    }
    return this.eng.tableFunction(this, t, as);
  }
  openjson(t, as) {
    const src = t.args[1] ? `tsql.json_query(${this.asText(t.args[0])}, ${this.asText(t.args[1])})` : this.asText(t.args[0]);
    if (!t.schema) return `(SELECT CASE WHEN jsonb_typeof("$d") = 'array' THEN NULL END AS "$n", "$k" AS "key", "$e" AS "value" FROM (SELECT (${src})::jsonb AS "$d") "$s", LATERAL (SELECT ("$i" - 1)::text AS "$k", "$a" #>> '{}' AS "$e" FROM jsonb_array_elements(CASE WHEN jsonb_typeof("$d") = 'array' THEN "$d" ELSE '[]' END) WITH ORDINALITY u("$a", "$i") UNION ALL SELECT key, value #>> '{}' FROM jsonb_each(CASE WHEN jsonb_typeof("$d") = 'object' THEN "$d" ELSE '{}' END)) "$u")${as || ' AS "openjson"'}`;
    const cols = t.schema.map((c) => { this.eng.shown(c.name); return `(jsonb_path_query_first("$e", ${S(c.path || `$."${c.name}"`)}::jsonpath) #>> '{}')::${pgType(c.type).replace(/ COLLATE .*/, '')} AS ${Q(c.name)}`; });
    return `(SELECT ${cols.join(', ')} FROM jsonb_array_elements(CASE WHEN jsonb_typeof((${src})::jsonb) = 'array' THEN (${src})::jsonb ELSE jsonb_build_array((${src})::jsonb) END) "$x"("$e"))${as || ' AS "openjson"'}`;
  }
  pivot(p) {
    const cols = p.cols; if (!cols) throw new TsqlError(0, 'PIVOT source columns are unknown.');
    const keep = cols.filter((c) => c !== p.val?.toLowerCase() && c !== p.col.toLowerCase());
    for (const c of [p.val, p.col].filter(Boolean)) if (!cols.includes(c.toLowerCase())) throw new TsqlError(207, `Invalid column name '${c}'.`);
    p.in.forEach((n) => this.eng.shown(n));
    const agg = { SUM: 'sum', AVG: 'avg', MIN: 'min', MAX: 'max', COUNT: 'count', STDEV: 'stddev_samp', VAR: 'var_samp' }[p.agg] || this.no(`PIVOT with ${p.agg}`);
    const sel = p.in.map((n) => `${agg}(${p.val ? `"$s".${Q(p.val)}` : '*'}) FILTER (WHERE "$s".${Q(p.col)}::text = ${S(n)} COLLATE tsql.ci) AS ${Q(n)}`);
    return `(SELECT ${[...keep.map((c) => `"$s".${Q(c)}`), ...sel].join(', ')} FROM (SELECT * FROM ${this.t(p.src)}) "$s"${keep.length ? ` GROUP BY ${keep.map((c) => `"$s".${Q(c)}`).join(', ')}` : ''}) AS ${Q(p.as)}`;
  }
  unpivot(p) {
    const cols = p.cols; const list = p.in.map((n) => n.toLowerCase()); const keep = cols.filter((c) => !list.includes(c)); [p.val, p.col].forEach((n) => this.eng.shown(n));
    return `(SELECT ${[...keep.map((c) => `"$s".${Q(c)}`), '"$v".*'].join(', ')} FROM (SELECT * FROM ${this.t(p.src)}) "$s" CROSS JOIN LATERAL (VALUES ${p.in.map((n) => `("$s".${Q(n)}, ${S(n)}::text)`).join(', ')}) "$v"(${Q(p.val)}, ${Q(p.col)}) WHERE "$v".${Q(p.val)} IS NOT NULL) AS ${Q(p.as)}`;
  }
}
