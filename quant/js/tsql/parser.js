/* Recursive-descent parser for the T-SQL this course teaches. Produces a plain-object tree. */
import { TsqlError } from './lexer.js';

const RESERVED = new Set(`ADD ALL ALTER AND ANY AS ASC AUTHORIZATION BACKUP BEGIN BETWEEN BREAK BROWSE BULK BY CASCADE CASE CHECK CHECKPOINT CLOSE CLUSTERED COALESCE
COLLATE COLUMN COMMIT COMPUTE CONSTRAINT CONTAINS CONTINUE CONVERT CREATE CROSS CURRENT CURRENT_DATE CURRENT_TIME CURRENT_TIMESTAMP CURRENT_USER CURSOR DATABASE DBCC
DEALLOCATE DECLARE DEFAULT DELETE DENY DESC DISTINCT DISTRIBUTED DOUBLE DROP ELSE END ERRLVL ESCAPE EXCEPT EXEC EXECUTE EXISTS EXIT EXTERNAL FETCH FILE FILLFACTOR FOR
FOREIGN FROM FULL FUNCTION GOTO GRANT GROUP HAVING HOLDLOCK IDENTITY IDENTITY_INSERT IF IN INDEX INNER INSERT INTERSECT INTO IS JOIN KEY KILL LEFT LIKE MERGE NATIONAL
NOCHECK NONCLUSTERED NOT NULL NULLIF OF OFF OFFSETS ON OPEN OPTION OR ORDER OUTER OVER PERCENT PIVOT PLAN PRECISION PRIMARY PRINT PROC PROCEDURE PUBLIC RAISERROR READ
RECONFIGURE REFERENCES REPLICATION RESTORE RESTRICT RETURN REVERT REVOKE RIGHT ROLLBACK ROWCOUNT ROWGUIDCOL RULE SAVE SCHEMA SELECT SESSION_USER SET SETUSER SHUTDOWN SOME
STATISTICS SYSTEM_USER TABLE TABLESAMPLE TEXTSIZE THEN TO TOP TRAN TRANSACTION TRIGGER TRUNCATE TRY_CONVERT UNION UNIQUE UNPIVOT UPDATE USE USER VALUES VARYING VIEW WAITFOR
WHEN WHERE WHILE WITH WITHIN`.split(/\s+/));
const NOT_ALIAS = new Set(['OFFSET', 'USING', 'OUTPUT', 'APPLY', 'WINDOW', 'THROW', 'GO']);
const JOIN_HINT = new Set(['HASH', 'LOOP', 'MERGE', 'REMOTE']);
const NILADIC = new Set(['CURRENT_TIMESTAMP', 'CURRENT_USER', 'SESSION_USER', 'SYSTEM_USER', 'USER', 'CURRENT_DATE']);
const AFTER_STATEMENT = new Set(['THEN', 'WHEN', 'ELSE', 'END']);

export class Parser {
  constructor(toks) { this.toks = toks; this.i = 0; }
  get cur() { return this.toks[this.i]; }
  peek(k = 1) { return this.toks[Math.min(this.i + k, this.toks.length - 1)]; }
  fail(tok = this.cur, near) {
    const v = near ?? (tok.t === 'eof' ? this.toks[Math.max(0, this.i - 1)]?.v ?? '' : tok.v);
    const kw = tok.t === 'id' && RESERVED.has(tok.up);
    throw new TsqlError(kw ? 156 : 102, kw ? `Incorrect syntax near the keyword '${v}'.` : `Incorrect syntax near '${v}'.`, { line: tok.line, severity: 15, abort: true });
  }
  is(...words) { return this.cur.t === 'id' && words.includes(this.cur.up); }
  at(k, ...words) { const t = this.peek(k); return t.t === 'id' && words.includes(t.up); }
  op(v) { return this.cur.t === 'op' && this.cur.v === v; }
  opAt(k, v) { const t = this.peek(k); return t.t === 'op' && t.v === v; }
  eat(...words) { if (this.is(...words)) return this.toks[this.i++].up; return null; }
  eatOp(v) { if (this.op(v)) { this.i++; return true; } return false; }
  need(...words) { return this.eat(...words) || this.fail(); }
  needOp(v) { if (!this.eatOp(v)) this.fail(); }
  tryParse(fn) { const i = this.i; try { return fn(); } catch (e) { if (!(e instanceof TsqlError)) throw e; this.i = i; this.lastTry = e; return null; } }
  isName(t = this.cur) { return t.t === 'qid' || (t.t === 'id' && !RESERVED.has(t.up)); }
  name() { const t = this.cur; if (!this.isName(t)) this.fail(); this.i++; return t.v; }
  // db.schema.name, with empty parts allowed: tempdb..#t
  qname() {
    const parts = [this.name()];
    while (this.op('.')) { this.i++; if (this.op('.')) { parts.push(''); continue; } parts.push(this.op('*') ? (this.i++, '*') : this.anyName()); }
    return parts;
  }
  anyName() { const t = this.cur; if (t.t !== 'qid' && t.t !== 'id') this.fail(); this.i++; return t.v; }
  list(fn) { const out = [fn()]; while (this.eatOp(',')) out.push(fn()); return out; }
  paren(fn) { this.needOp('('); const v = fn(); this.needOp(')'); return v; }

  /* ---------- Statements ---------- */
  script() {
    const out = [];
    while (this.cur.t !== 'eof') { if (this.eatOp(';')) continue; this.checkWith(out); out.push(this.statement()); }
    return out;
  }
  // A CTE needs the statement before it closed with a semicolon.
  checkWith(before) { if (this.is('WITH') && before.length && this.toks[this.i - 1]?.v !== ';') throw new TsqlError(319, "Incorrect syntax near the keyword 'with'. If this statement is a common table expression, an xmlnamespaces clause or a change tracking context clause, the previous statement must be terminated with a semicolon.", { line: this.cur.line, severity: 15, abort: true }); }
  until(...end) {
    const out = [];
    while (!this.is(...end)) { if (this.cur.t === 'eof') this.fail(); if (this.eatOp(';')) continue; this.checkWith(out); out.push(this.statement()); }
    return out;
  }
  statement() {
    const t = this.cur, at = this.i;
    const s = this.rawStatement();
    s.line = t.line; s.at = at;
    s.text = [t.pos, this.toks[Math.max(at, this.i - 1)].end];
    if (s.k !== 'if' && s.k !== 'while' && s.k !== 'block' && s.k !== 'try' && s.k !== 'proc' && s.k !== 'func') s.semi = this.op(';');
    this.eatOp(';');
    return s;
  }
  rawStatement() {
    const t = this.cur;
    if (t.t === 'op' && t.v === '(') { const q = this.query(); return { k: 'select', q }; }
    if (t.t !== 'id') this.fail();
    switch (t.up) {
      case 'SELECT': return { k: 'select', q: this.query() };
      case 'WITH': return this.withStatement();
      case 'INSERT': return this.insert([]);
      case 'UPDATE': return this.update([]);
      case 'DELETE': return this.del([]);
      case 'MERGE': return this.merge([]);
      case 'DECLARE': return this.declare();
      case 'SET': return this.set();
      case 'IF': { this.i++; const cond = this.cond(); const then = this.statement(); while (this.op(';') && this.at(1, 'ELSE')) this.i++; const els = this.eat('ELSE') ? this.statement() : null; return { k: 'if', cond, then, els }; }
      case 'WHILE': { this.i++; const cond = this.cond(); return { k: 'while', cond, body: this.statement() }; }
      case 'BREAK': this.i++; return { k: 'break' };
      case 'CONTINUE': this.i++; return { k: 'continue' };
      case 'RETURN': { this.i++; const ends = this.op(';') || this.cur.t === 'eof' || this.is('END', 'ELSE') || (this.cur.t === 'id' && RESERVED.has(this.cur.up) && !this.is('NULL', 'CASE', 'COALESCE', 'CONVERT', 'NULLIF', 'LEFT', 'RIGHT')); return { k: 'return', e: ends ? null : this.is('SELECT', 'WITH') ? null : this.expr() }; }
      case 'BEGIN': return this.begin();
      case 'COMMIT': this.i++; this.eat('TRAN', 'TRANSACTION', 'WORK'); this.tranName(); return { k: 'commit' };
      case 'ROLLBACK': { this.i++; const tran = this.eat('TRAN', 'TRANSACTION', 'WORK'); return { k: 'rollback', name: tran ? this.tranName() : null }; }
      case 'SAVE': this.i++; this.need('TRAN', 'TRANSACTION'); return { k: 'savetran', name: this.tranName() };
      case 'PRINT': this.i++; return { k: 'print', e: this.expr() };
      case 'THROW': { this.i++; if (this.op(';') || this.cur.t === 'eof' || this.is('END')) return { k: 'throw' }; const a = this.list(() => this.expr()); if (a.length !== 3) this.fail(); return { k: 'throw', args: a }; }
      case 'RAISERROR': { this.i++; const args = this.paren(() => this.list(() => this.expr())); if (this.eat('WITH')) this.list(() => this.name()); return { k: 'raiserror', args }; }
      case 'EXEC': case 'EXECUTE': return this.exec();
      case 'CREATE': return this.create();
      case 'ALTER': return this.alter();
      case 'DROP': return this.drop();
      case 'TRUNCATE': this.i++; this.need('TABLE'); return { k: 'truncate', table: this.tableName() };
      case 'OPEN': this.i++; return { k: 'open', name: this.cursorName() };
      case 'CLOSE': this.i++; return { k: 'close', name: this.cursorName() };
      case 'DEALLOCATE': this.i++; return { k: 'deallocate', name: this.cursorName() };
      case 'FETCH': { this.i++; const dir = this.eat('NEXT', 'PRIOR', 'FIRST', 'LAST') || 'NEXT'; this.eat('FROM'); const name = this.cursorName(); const into = this.eat('INTO') ? this.list(() => this.variable()) : null; return { k: 'fetch', dir, name, into }; }
      case 'WAITFOR': this.i++; this.need('DELAY', 'TIME'); this.expr(); return { k: 'noop' };
      case 'USE': this.i++; this.name(); return { k: 'noop' };
      case 'CHECKPOINT': this.i++; return { k: 'noop' };
      default: {
        // A bare procedure call is allowed as the first statement of a batch.
        if (this.i === 0 && this.isName()) return this.exec(true);
        return this.fail();
      }
    }
  }
  cursorName() { this.eat('GLOBAL', 'LOCAL'); return this.cur.t === 'var' ? this.variable() : this.name(); }
  tranName() { if (this.cur.t === 'var') return this.variable(); return this.isName() ? this.name() : null; }
  variable() { const t = this.cur; if (t.t !== 'var') this.fail(); this.i++; return t.v.toLowerCase(); }
  withStatement() {
    this.need('WITH');
    const ctes = this.list(() => { const name = this.name(); const cols = this.op('(') ? this.paren(() => this.list(() => this.name())) : null; this.need('AS'); return { name, cols, q: this.paren(() => this.query()) }; });
    if (this.is('INSERT')) return this.insert(ctes);
    if (this.is('UPDATE')) return this.update(ctes);
    if (this.is('DELETE')) return this.del(ctes);
    if (this.is('MERGE')) return this.merge(ctes);
    if (!this.is('SELECT') && !this.op('(')) this.fail();
    const q = this.query(); q.ctes = ctes;
    return { k: 'select', q };
  }
  begin() {
    this.i++;
    if (this.is('TRY')) {
      this.i++; const body = this.until('END'); this.need('END'); this.need('TRY'); this.eatOp(';');
      this.need('BEGIN'); this.need('CATCH'); const handler = this.until('END'); this.need('END'); this.need('CATCH');
      return { k: 'try', body, handler };
    }
    if (this.eat('TRAN', 'TRANSACTION', 'DISTRIBUTED')) { this.tranName(); if (this.eat('WITH')) { this.need('MARK'); if (this.cur.t === 'str') this.i++; } return { k: 'begintran' }; }
    const body = this.until('END');
    if (!body.length) this.fail();
    this.need('END');
    return { k: 'block', body };
  }
  declare() {
    this.i++;
    if (this.cur.t !== 'var') { // DECLARE c CURSOR ...
      const name = this.name(); this.need('CURSOR');
      while (this.eat('LOCAL', 'GLOBAL', 'FORWARD_ONLY', 'SCROLL', 'STATIC', 'KEYSET', 'DYNAMIC', 'FAST_FORWARD', 'READ_ONLY', 'SCROLL_LOCKS', 'OPTIMISTIC'));
      this.need('FOR'); const q = this.selectWithCtes(); if (this.eat('FOR')) { this.need('READ', 'UPDATE'); this.eat('ONLY'); }
      return { k: 'declcursor', name, q };
    }
    const vars = this.list(() => {
      const name = this.variable(); this.eat('AS');
      if (this.eat('TABLE')) return { name, table: this.tableBody() };
      if (this.eat('CURSOR')) return { name, cursor: true };
      const type = this.type();
      return { name, type, e: this.eatOp('=') ? this.expr() : null };
    });
    return { k: 'declare', vars };
  }
  selectWithCtes() { if (this.is('WITH')) { const s = this.withStatement(); if (s.k !== 'select') this.fail(); return s.q; } return this.query(); }
  set() {
    this.i++;
    if (this.cur.t === 'var') {
      const name = this.variable();
      if (this.cur.t === 'op' && /^[-+*/%&|^]?=$/.test(this.cur.v)) {
        const op = this.toks[this.i++].v;
        const e = this.expr();
        return { k: 'set', name, e: op === '=' ? e : { k: 'bin', op: op[0], l: { k: 'var', name }, r: e } };
      }
      this.fail();
    }
    if (this.eat('TRANSACTION')) { this.need('ISOLATION'); this.need('LEVEL'); const w = []; while (this.cur.t === 'id' && !this.op(';') && ['READ', 'UNCOMMITTED', 'COMMITTED', 'REPEATABLE', 'SERIALIZABLE', 'SNAPSHOT'].includes(this.cur.up)) w.push(this.toks[this.i++].up); return { k: 'isolation', level: w.join(' ') }; }
    if (this.eat('IDENTITY_INSERT')) { const table = this.tableName(); return { k: 'identinsert', table, on: this.need('ON', 'OFF') === 'ON' }; }
    const opts = [];
    do { opts.push(this.toks[this.i++].up); } while (this.eatOp(',') || (this.cur.t === 'id' && ['IO', 'TIME', 'XML', 'PROFILE'].includes(this.cur.up)));
    const t = this.cur; this.i++;
    return { k: 'setopt', opts, value: t.up || t.v };
  }
  exec(bare) {
    if (!bare) this.i++;
    if (this.op('(')) { const e = this.paren(() => this.expr()); return { k: 'execsql', e }; }
    let ret = null;
    if (this.cur.t === 'var') { const v = this.variable(); if (this.eatOp('=')) ret = v; else return { k: 'execvar', name: v, args: this.execArgs() }; }
    const name = this.qname();
    return { k: 'exec', name, ret, args: this.execArgs() };
  }
  execArgs() {
    const args = [];
    if (this.op(';') || this.cur.t === 'eof') return args;
    if (!(this.cur.t === 'var' || this.cur.t === 'str' || this.cur.t === 'num' || this.op('-') || this.is('NULL', 'DEFAULT') || (this.isName() && !this.startsStatement()))) return args;
    return this.list(() => {
      let name = null;
      if (this.cur.t === 'var' && this.opAt(1, '=')) { name = this.variable(); this.i++; }
      if (this.eat('DEFAULT')) return { name, dflt: true };
      let e;
      if (this.isName()) e = { k: 'str', v: this.name() }; else e = this.expr();
      const out = !!this.eat('OUTPUT', 'OUT');
      return { name, e, out };
    });
  }
  startsStatement() { return this.is('THROW', 'GO', 'MERGE'); }

  /* ---------- Data definition ---------- */
  create() {
    this.i++;
    let orAlter = false;
    if (this.is('OR')) { this.i++; this.need('ALTER'); orAlter = true; }
    if (this.eat('TABLE')) { const name = this.tableName(); return { k: 'createtable', name, ...this.tableBody(true) }; }
    if (this.eat('PROC', 'PROCEDURE')) return this.proc(orAlter);
    if (this.eat('FUNCTION')) return this.func(orAlter);
    if (this.eat('VIEW')) { const name = this.tableName(); const cols = this.op('(') ? this.paren(() => this.list(() => this.name())) : null; if (this.eat('WITH')) this.list(() => this.name()); this.need('AS'); const q = this.selectWithCtes(); if (this.eat('WITH')) { this.need('CHECK'); this.need('OPTION'); } return { k: 'createview', name, cols, q, orAlter }; }
    if (this.eat('TRIGGER')) return this.trigger(orAlter);
    if (this.eat('SCHEMA')) return { k: 'createschema', name: this.name() };
    if (this.eat('TYPE')) { const name = this.tableName(); if (this.eat('FROM')) return { k: 'createalias', name, type: this.type() }; this.need('AS'); this.need('TABLE'); return { k: 'createtype', name, table: this.tableBody() }; }
    if (this.is('SECURITY')) return this.policy('create');
    if (this.eat('SEQUENCE')) { const s = { k: 'createseq', name: this.tableName(), start: 1, by: 1 }; if (this.eat('AS')) this.type(); for (;;) { if (this.eat('START')) { this.need('WITH'); s.start = this.int(); } else if (this.eat('INCREMENT')) { this.need('BY'); s.by = this.int(); } else if (this.eat('MINVALUE', 'MAXVALUE', 'CACHE')) { if (this.cur.t === 'num') this.i++; } else if (this.eat('NO')) this.i++; else break; } return s; }
    const unique = !!this.eat('UNIQUE'); let clustered = false; let store = '';
    if (this.eat('CLUSTERED')) clustered = true; else this.eat('NONCLUSTERED');
    if (this.eat('COLUMNSTORE')) store = 'columnstore';
    if (this.eat('INDEX')) {
      const name = this.name(); this.need('ON'); const table = this.tableName();
      const cols = this.op('(') ? this.paren(() => this.list(() => this.indexCol())) : [];
      const include = this.eat('INCLUDE') ? this.paren(() => this.list(() => this.name())) : [];
      const where = this.eat('WHERE') ? this.cond() : null;
      if (this.eat('WITH')) this.skipParens();
      if (this.eat('ON')) this.name();
      return { k: 'createindex', name, table, cols, include, where, unique, clustered, store };
    }
    return this.fail();
  }
  int() { const neg = this.eatOp('-'); const t = this.cur; if (t.t !== 'num') this.fail(); this.i++; return (neg ? -1 : 1) * Number(t.v); }
  indexCol() { const name = this.name(); return { name, desc: this.eat('ASC', 'DESC') === 'DESC' }; }
  skipParens() { this.needOp('('); let d = 1; while (d) { if (this.cur.t === 'eof') this.fail(); if (this.op('(')) d++; if (this.op(')')) d--; this.i++; } }
  tableBody(full) {
    const cols = [], cons = [];
    this.needOp('(');
    do { if (this.op(')')) break; const c = this.tableItem(); (c.con ? cons : cols).push(c); } while (this.eatOp(','));
    this.needOp(')');
    if (full) { if (this.eat('ON')) this.name(); if (this.eat('WITH')) this.skipParens(); }
    return { cols, cons };
  }
  tableItem() {
    if (this.is('CONSTRAINT', 'PRIMARY', 'UNIQUE', 'CHECK', 'FOREIGN') || (this.is('INDEX') && this.isName(this.peek()))) return this.tableConstraint();
    const col = { name: this.name(), cons: [] };
    if (this.eat('AS')) { col.computed = this.expr(); if (this.eat('PERSISTED')) col.persisted = true; if (this.eat('NOT')) this.need('NULL'); return col; }
    col.type = this.type();
    for (;;) {
      let cname = null;
      if (this.eat('CONSTRAINT')) cname = this.name();
      if (this.eat('NOT')) { this.need('NULL'); col.notNull = true; }
      else if (this.eat('NULL')) col.nullable = true;
      else if (this.eat('IDENTITY')) { col.identity = [1, 1]; if (this.op('(')) col.identity = this.paren(() => [this.int(), (this.needOp(','), this.int())]); }
      else if (this.eat('DEFAULT')) { col.dflt = { name: cname, e: this.op('(') ? this.paren(() => this.expr()) : this.expr() }; if (this.is('WITH') && this.peek().up === 'VALUES') { this.i += 2; col.withValues = true; } }
      else if (this.eat('PRIMARY')) { this.need('KEY'); const cl = this.eat('CLUSTERED', 'NONCLUSTERED'); if (this.op('(')) { col.cons.push({ con: 'pk', name: cname, cols: this.paren(() => this.list(() => this.indexCol())), clustered: cl }); } else col.cons.push({ con: 'pk', name: cname, cols: [{ name: col.name }], clustered: cl }); }
      else if (this.eat('UNIQUE')) { this.eat('CLUSTERED', 'NONCLUSTERED'); col.cons.push({ con: 'unique', name: cname, cols: [{ name: col.name }] }); }
      else if (this.eat('CHECK')) col.cons.push({ con: 'check', name: cname, cond: this.paren(() => this.cond()) });
      else if (this.is('REFERENCES', 'FOREIGN')) { if (this.eat('FOREIGN')) this.need('KEY'); this.i++; col.cons.push({ con: 'fk', name: cname, cols: [{ name: col.name }], ...this.references() }); }
      else if (this.eat('COLLATE')) this.name();
      else if (this.eat('INDEX')) { this.name(); this.eat('CLUSTERED', 'NONCLUSTERED'); }
      else if (this.eat('SPARSE', 'ROWGUIDCOL', 'HIDDEN')) { /* storage details */ }
      else break;
    }
    return col;
  }
  references() {
    const ref = this.tableName(); const refCols = this.op('(') ? this.paren(() => this.list(() => this.name())) : null; let on = '';
    while (this.is('ON') && this.at(1, 'DELETE', 'UPDATE')) { this.i++; const w = this.toks[this.i++].up; const a = this.eat('CASCADE', 'NO', 'SET'); if (a === 'NO') { this.need('ACTION'); on += ` ON ${w} NO ACTION`; } else if (a === 'SET') on += ` ON ${w} SET ${this.need('NULL', 'DEFAULT')}`; else on += ` ON ${w} CASCADE`; }
    return { ref, refCols, on };
  }
  tableConstraint() {
    const name = this.eat('CONSTRAINT') ? this.name() : null;
    if (this.eat('PRIMARY')) { this.need('KEY'); const clustered = this.eat('CLUSTERED', 'NONCLUSTERED'); return { con: 'pk', name, cols: this.paren(() => this.list(() => this.indexCol())), clustered }; }
    if (this.eat('UNIQUE')) { this.eat('CLUSTERED', 'NONCLUSTERED'); return { con: 'unique', name, cols: this.paren(() => this.list(() => this.indexCol())) }; }
    if (this.eat('CHECK')) return { con: 'check', name, cond: this.paren(() => this.cond()) };
    if (this.eat('FOREIGN')) { this.need('KEY'); const cols = this.paren(() => this.list(() => this.indexCol())); this.need('REFERENCES'); return { con: 'fk', name, cols, ...this.references() }; }
    if (this.eat('DEFAULT')) { const e = this.op('(') ? this.paren(() => this.expr()) : this.expr(); this.need('FOR'); return { con: 'default', name, e, col: this.name() }; }
    if (this.eat('INDEX')) { const n = this.name(); const unique = !!this.eat('UNIQUE'); this.eat('CLUSTERED', 'NONCLUSTERED'); const cols = this.paren(() => this.list(() => this.indexCol())); const include = this.eat('INCLUDE') ? this.paren(() => this.list(() => this.name())) : []; const where = this.eat('WHERE') ? this.cond() : null; return { con: 'index', name: n, cols, unique, include, where }; }
    return this.fail();
  }
  type() {
    const t = this.cur; let base = this.anyName().toUpperCase(); let schema = null;
    if (this.op('.')) { this.i++; schema = base; base = this.anyName().toUpperCase(); }
    if (base === 'DOUBLE') { this.need('PRECISION'); base = 'FLOAT'; }
    if (base === 'NATIONAL') { base = 'N' + this.need('CHARACTER', 'CHAR'); }
    if (['CHARACTER', 'CHAR', 'NCHAR'].includes(base) && this.eat('VARYING')) base = base[0] === 'N' ? 'NVARCHAR' : 'VARCHAR';
    const args = [];
    if (this.op('(')) { this.i++; do { if (this.eat('MAX')) args.push('MAX'); else args.push(this.int()); } while (this.eatOp(',')); this.needOp(')'); }
    return { base, args, schema, raw: t.v };
  }
  params() {
    return this.list(() => {
      const name = this.variable(); this.eat('AS'); const type = this.type(); const p = { name, type };
      this.eat('NULL'); this.eat('VARYING');
      if (this.eatOp('=')) p.dflt = this.isName() ? { k: 'str', v: this.name() } : this.expr();
      if (this.eat('OUTPUT', 'OUT')) p.out = true;
      if (this.eat('READONLY')) p.readonly = true;
      return p;
    });
  }
  proc(orAlter, alter) {
    const name = this.tableName(); let params = [];
    if (this.eatOp('(')) { params = this.params(); this.needOp(')'); } else if (this.cur.t === 'var') params = this.params();
    if (this.eat('WITH')) this.list(() => { if (this.eat('EXECUTE', 'EXEC')) { this.need('AS'); this.i++; } else this.name(); });
    this.need('AS');
    const body = []; while (this.cur.t !== 'eof') { if (this.eatOp(';')) continue; body.push(this.statement()); }
    if (!body.length) this.fail();
    return { k: 'proc', name, params, body, orAlter, alter };
  }
  func(orAlter, alter) {
    const name = this.tableName(); this.needOp('('); const params = this.op(')') ? [] : this.params(); this.needOp(')'); this.need('RETURNS');
    const f = { k: 'func', name, params, orAlter, alter };
    if (this.cur.t === 'var') { f.kind = 'multi'; f.ret = this.variable(); this.need('TABLE'); f.table = this.tableBody(); this.funcOpts(f); this.need('AS'); f.body = this.statement(); return f; }
    if (this.eat('TABLE')) { f.kind = 'inline'; this.funcOpts(f); this.eat('AS'); this.need('RETURN'); if (this.op('(')) { const i = this.i; this.i++; if (this.is('WITH')) { f.q = this.selectWithCtes(); this.needOp(')'); } else { this.i = i; f.q = this.query(); } } else f.q = this.selectWithCtes(); return f; }
    f.kind = 'scalar'; f.returns = this.type(); this.funcOpts(f); this.eat('AS'); f.body = this.statement(); return f;
  }
  funcOpts(f) { if (this.eat('WITH')) this.list(() => { if (this.eat('RETURNS')) { this.need('NULL'); this.need('ON'); this.need('NULL'); this.i++; } else if (this.name().toUpperCase() === 'SCHEMABINDING') f.bound = true; }); }
  trigger(orAlter, alter) {
    const name = this.tableName(); this.need('ON'); const table = this.tableName(); if (this.eat('WITH')) this.list(() => this.name());
    const when = this.eat('AFTER', 'FOR', 'INSTEAD'); if (!when) this.fail(); if (when === 'INSTEAD') this.need('OF');
    const events = this.list(() => this.need('INSERT', 'UPDATE', 'DELETE')); this.need('AS');
    const body = []; while (this.cur.t !== 'eof') { if (this.eatOp(';')) continue; body.push(this.statement()); }
    return { k: 'trigger', name, table, when, events, body, orAlter, alter };
  }
  alter() {
    this.i++;
    if (this.eat('PROC', 'PROCEDURE')) return this.proc(false, true);
    if (this.eat('FUNCTION')) return this.func(false, true);
    if (this.eat('TRIGGER')) return this.trigger(false, true);
    if (this.is('SECURITY')) return this.policy('alter');
    if (this.eat('VIEW')) { const name = this.tableName(); this.need('AS'); return { k: 'createview', name, q: this.selectWithCtes(), alter: true }; }
    if (this.eat('INDEX')) { this.i++; this.need('ON'); this.tableName(); this.i++; while (this.cur.t !== 'eof' && !this.op(';') && !this.startsAny()) this.i++; return { k: 'noop' }; }
    if (this.eat('DATABASE')) { while (this.cur.t !== 'eof' && !this.op(';')) this.i++; return { k: 'noop' }; }
    this.need('TABLE'); const table = this.tableName();
    const nocheck = !!this.eat('WITH') && this.need('CHECK', 'NOCHECK') === 'NOCHECK';
    if (this.eat('ADD')) { const items = this.list(() => this.tableItem()); return { k: 'altertable', table, add: items, nocheck }; }
    if (this.eat('DROP')) { let what = 'CONSTRAINT', ifx = false; return { k: 'altertable', table, drop: this.list(() => { const w = this.eat('COLUMN', 'CONSTRAINT'); if (w) { what = w; ifx = false; } if (this.eat('IF')) { this.need('EXISTS'); ifx = true; } return { what, ifx, name: this.name() }; }) }; }
    if (this.eat('ALTER')) { this.need('COLUMN'); const name = this.name(); const type = this.type(); let nn = null; if (this.eat('NOT')) { this.need('NULL'); nn = true; } else if (this.eat('NULL')) nn = false; return { k: 'altertable', table, alterCol: { name, type, nn } }; }
    return this.fail();
  }
  startsAny() { return this.is('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP', 'EXEC', 'DECLARE', 'SET', 'IF', 'PRINT', 'BEGIN', 'END'); }
  /* CREATE, ALTER or DROP SECURITY POLICY */
  policy(how) {
    this.i++; this.need('POLICY'); const s = { k: 'policy', how, items: [], on: how === 'create' ? true : null }; if (how === 'drop' && this.eat('IF')) { this.need('EXISTS'); s.ifx = true; } s.name = this.tableName(); if (how === 'drop') return s;
    if (this.is('ADD', 'DROP')) this.list(() => { const act = this.need('ADD', 'DROP'), x = { act, kind: this.need('FILTER', 'BLOCK').toLowerCase(), when: '' }; this.need('PREDICATE'); if (act === 'ADD') { x.fn = this.tableName(); x.args = this.paren(() => this.list(() => this.name())); } this.need('ON'); x.table = this.tableName(); if (x.kind === 'block' && this.is('AFTER', 'BEFORE')) x.when = `${this.eat('AFTER', 'BEFORE')} ${this.need('INSERT', 'UPDATE', 'DELETE')}`; s.items.push(x); });
    if (this.eat('WITH')) this.paren(() => this.list(() => { const o = this.need('STATE', 'SCHEMABINDING'); this.needOp('='); const v = this.need('ON', 'OFF'); if (o === 'STATE') s.on = v === 'ON'; })); if (this.eat('NOT')) { this.need('FOR'); this.need('REPLICATION'); } return s;
  }
  drop() {
    this.i++; if (this.is('SECURITY')) return this.policy('drop'); const what = this.need('TABLE', 'PROC', 'PROCEDURE', 'FUNCTION', 'VIEW', 'INDEX', 'TRIGGER', 'SCHEMA', 'TYPE', 'SEQUENCE'); let ifx = false;
    if (this.eat('IF')) { this.need('EXISTS'); ifx = true; }
    const names = this.list(() => { const n = this.tableName(); return what === 'INDEX' && this.eat('ON') ? { n, on: this.tableName() } : { n }; });
    return { k: 'drop', what: what === 'PROC' ? 'PROCEDURE' : what, ifx, names };
  }
  // Keeps schema and name; drops the database part.
  tableName() { if (this.cur.t === 'var') return [this.variable()]; const p = this.qname(); return p.at(-1)[0] === '#' ? [p.at(-1)] : p.slice(-2).filter(Boolean); }

  /* ---------- Data changes ---------- */
  top() {
    if (!this.eat('TOP')) return null;
    let n; if (this.op('(')) n = this.paren(() => this.is('SELECT') ? { k: 'sub', q: this.query() } : this.expr()); else { const t = this.cur; if (t.t === 'num') { this.i++; n = { k: 'num', v: t.v }; } else if (t.t === 'var') n = { k: 'var', name: this.variable() }; else this.fail(); }
    const percent = !!this.eat('PERCENT'); let ties = false; if (this.is('WITH') && this.at(1, 'TIES')) { this.i += 2; ties = true; }
    return { n, percent, ties };
  }
  output() {
    if (!this.is('OUTPUT')) return null;
    this.i++;
    const items = this.list(() => { if (this.op('$')) this.fail(); if (this.cur.t === 'id' && this.cur.v.toLowerCase() === '$action') { this.i++; const e = { k: 'action' }; return { e, as: this.alias() }; } const e = this.selectItem(); return e; });
    let into = null, cols = null;
    if (this.eat('INTO')) { into = this.tableName(); if (this.op('(')) cols = this.paren(() => this.list(() => this.name())); }
    return { items, into, cols };
  }
  insert(ctes) {
    this.i++; const top = this.top(); this.eat('INTO'); const table = this.tableName(); this.hints();
    const cols = this.op('(') && !this.at(1, 'SELECT') ? this.paren(() => this.list(() => this.name())) : null; const output = this.output();
    const s = { k: 'insert', ctes, top, table, cols, output };
    if (this.eat('VALUES')) s.rows = this.list(() => this.paren(() => this.list(() => this.eat('DEFAULT') ? { k: 'default' } : this.expr())));
    else if (this.eat('DEFAULT')) { this.need('VALUES'); s.defaults = true; }
    else if (this.is('EXEC', 'EXECUTE')) s.exec = this.exec();
    else if (this.is('SELECT', 'WITH') || this.op('(')) s.q = this.selectWithCtes();
    else this.fail();
    return s;
  }
  assignments() {
    return this.list(() => {
      if (this.cur.t === 'var') { const v = this.variable(); this.needOp('='); if (this.isName() && this.opAt(1, '=')) { const col = this.name(); this.i++; return { col, v, e: this.expr() }; } return { v, e: this.expr() }; }
      const n = this.qname(); const col = n.at(-1); const t = this.cur; if (t.t !== 'op' || !/^[-+*/%&|^]?=$/.test(t.v)) this.fail(); this.i++;
      if (this.eat('DEFAULT')) return { col, e: { k: 'default' } };
      const e = this.expr(); return { col, e: t.v === '=' ? e : { k: 'bin', op: t.v[0], l: { k: 'col', parts: n }, r: e } };
    });
  }
  update(ctes) {
    this.i++; const top = this.top(); const table = this.tableName(); this.hints(); this.need('SET');
    const set = this.assignments(); const output = this.output(); const from = this.eat('FROM') ? this.from() : null; const where = this.where(); this.option();
    return { k: 'update', ctes, top, table, set, output, from, where };
  }
  del(ctes) {
    this.i++; const top = this.top(); this.eat('FROM'); const table = this.tableName(); this.hints(); const output = this.output(); const from = this.eat('FROM') ? this.from() : null; const where = this.where(); this.option();
    return { k: 'delete', ctes, top, table, output, from, where };
  }
  where() {
    if (!this.eat('WHERE')) return null;
    if (this.eat('CURRENT')) { this.need('OF'); return { k: 'currentof', name: this.cursorName() }; }
    return this.cond();
  }
  merge(ctes) {
    const at = this.cur; this.i++; const top = this.top(); this.eat('INTO'); const table = this.tableName(); this.hints(); const as = this.alias(); this.need('USING'); const source = this.tableRef(); this.need('ON'); const on = this.cond(); const whens = [];
    while (this.eat('WHEN')) {
      const w = { not: !!this.eat('NOT') }; this.need('MATCHED'); if (this.eat('BY')) w.by = this.need('TARGET', 'SOURCE'); if (this.eat('AND')) w.cond = this.cond(); this.need('THEN');
      if (this.eat('UPDATE')) { this.need('SET'); w.act = 'update'; w.set = this.assignments(); } else if (this.eat('DELETE')) w.act = 'delete';
      else { this.need('INSERT'); w.act = 'insert'; w.cols = this.op('(') ? this.paren(() => this.list(() => this.name())) : null; if (this.eat('DEFAULT')) { this.need('VALUES'); w.defaults = true; } else { this.need('VALUES'); w.vals = this.paren(() => this.list(() => this.eat('DEFAULT') ? { k: 'default' } : this.expr())); } }
      whens.push(w);
    }
    if (!whens.length) this.fail();
    const output = this.output(); this.option();
    if (!this.op(';')) throw new TsqlError(10713, 'A MERGE statement must be terminated by a semi-colon (;).', { line: at.line, severity: 15, abort: true });
    return { k: 'merge', ctes, top, table, as, source, on, whens, output };
  }

  /* ---------- Queries ---------- */
  query() {
    const q = { k: 'query', ctes: [], body: this.setOp() };
    if (this.is('ORDER')) { this.i++; this.need('BY'); q.order = this.list(() => this.orderItem()); if (this.eat('OFFSET')) { q.offset = this.expr(); this.need('ROW', 'ROWS'); if (this.eat('FETCH')) { this.need('NEXT', 'FIRST'); q.fetch = this.expr(); this.need('ROW', 'ROWS'); this.need('ONLY'); } } }
    if (this.is('FOR') && this.at(1, 'XML', 'JSON')) { this.i++; const kind = this.toks[this.i++].up; const f = { kind, mode: this.need('PATH', 'AUTO', 'RAW'), arg: null, opts: [] }; if (this.op('(')) f.arg = this.paren(() => { const t = this.cur; this.i++; return t.v; }); while (this.eatOp(',')) { f.opts.push(this.toks[this.i++].up); if (this.op('(')) this.skipParens(); } q.forx = f; }
    q.option = this.option();
    return q;
  }
  option() {
    if (!this.eat('OPTION')) return null; const o = {};
    this.paren(() => this.list(() => { const w = this.toks[this.i++].up; if (w === 'MAXRECURSION') o.maxRecursion = this.int(); else { while (!this.op(',') && !this.op(')') && this.cur.t !== 'eof') { if (this.op('(')) this.skipParens(); else this.i++; } } }));
    return o;
  }
  setOp() {
    let l = this.setTerm();
    while (this.is('UNION', 'EXCEPT')) { const op = this.toks[this.i++].up; const all = !!this.eat('ALL'); l = { k: 'set', op, all, l, r: this.setTerm() }; }
    return l;
  }
  setTerm() { let l = this.setPrim(); while (this.is('INTERSECT')) { this.i++; l = { k: 'set', op: 'INTERSECT', l, r: this.setPrim() }; } return l; }
  setPrim() { if (this.op('(')) return this.paren(() => this.setOp()); return this.select(); }
  select() {
    const line = this.cur.line; this.need('SELECT'); const s = { k: 'core', line };
    if (this.eat('DISTINCT')) s.distinct = true; else this.eat('ALL');
    s.top = this.top(); s.items = this.list(() => this.selectItem());
    if (this.eat('INTO')) s.into = this.tableName();
    if (this.eat('FROM')) s.from = this.from();
    if (this.eat('WHERE')) s.where = this.cond();
    if (this.is('GROUP')) { this.i++; this.need('BY'); s.group = this.list(() => this.groupItem()); if (this.is('WITH') && this.at(1, 'ROLLUP', 'CUBE')) { this.i++; s.group = [{ k: this.toks[this.i++].up.toLowerCase(), items: s.group }]; } }
    if (this.eat('HAVING')) s.having = this.cond();
    if (this.is('WINDOW')) { this.i++; s.windows = this.list(() => { const name = this.name(); this.need('AS'); return { name, w: this.paren(() => this.windowSpec()) }; }); }
    return s;
  }
  groupItem() {
    if (this.is('ROLLUP', 'CUBE') && this.opAt(1, '(')) { const k = this.toks[this.i++].up.toLowerCase(); return { k, items: this.paren(() => this.list(() => this.groupItem())) }; }
    if (this.is('GROUPING') && this.at(1, 'SETS')) { this.i += 2; return { k: 'sets', items: this.paren(() => this.list(() => this.groupItem())) }; }
    if (this.op('(') && this.opAt(1, ')')) { this.i += 2; return { k: 'tuple', items: [] }; }
    const t = this.tryParse(() => { this.needOp('('); const items = this.list(() => this.expr()); this.needOp(')'); if (!this.op(',') && !this.op(')') && this.cur.t !== 'eof' && !this.op(';') && !this.is('HAVING', 'ORDER', 'WITH')) this.fail(); return items.length > 1 ? { k: 'tuple', items } : { k: 'e', e: items[0] }; });
    return t || { k: 'e', e: this.expr() };
  }
  alias() {
    if (this.eat('AS')) { const t = this.cur; if (t.t === 'str' || t.t === 'qid' || (t.t === 'id' && !RESERVED.has(t.up))) { this.i++; return t.v; } this.fail(); }
    const t = this.cur;
    if (t.t === 'str' || t.t === 'qid' || (t.t === 'id' && !RESERVED.has(t.up) && !NOT_ALIAS.has(t.up))) { this.i++; return t.v; }
    return null;
  }
  selectItem() {
    if (this.eatOp('*')) return { star: true };
    if (this.cur.t === 'var' && (this.opAt(1, '=') || (this.peek().t === 'op' && /^[-+*/%&|^]=$/.test(this.peek().v)))) { const v = this.variable(); const op = this.toks[this.i++].v; const e = this.expr(); return { assign: v, e: op === '=' ? e : { k: 'bin', op: op[0], l: { k: 'var', name: v }, r: e } }; }
    if ((this.isName() || this.cur.t === 'str') && this.opAt(1, '=')) { const as = this.toks[this.i].v; this.i += 2; return { e: this.expr(), as }; }
    const e = this.expr();
    if (e.k === 'col' && e.parts.at(-1) === '*') return { star: true, of: e.parts.slice(0, -1) };
    return { e, as: this.alias() };
  }
  orderItem() { const e = this.expr(); if (this.eat('COLLATE')) this.name(); return { e, desc: this.eat('ASC', 'DESC') === 'DESC' }; }
  from() { return this.list(() => this.tableRef()); }
  tableRef() {
    let l = this.tablePrim();
    for (;;) {
      if (this.is('PIVOT') && this.opAt(1, '(')) { l = this.pivot(l); continue; }
      if (this.is('UNPIVOT') && this.opAt(1, '(')) { l = this.unpivot(l); continue; }
      if (this.is('CROSS', 'OUTER') && this.at(1, 'APPLY')) { const outer = this.cur.up === 'OUTER'; this.i += 2; l = { k: 'apply', outer, l, r: this.tablePrim() }; continue; }
      if (this.is('CROSS') && this.at(1, 'JOIN')) { this.i += 2; l = { k: 'join', type: 'CROSS', l, r: this.tablePrim() }; continue; }
      let type = null; const i = this.i;
      if (this.eat('INNER')) type = 'INNER'; else if (this.is('LEFT', 'RIGHT', 'FULL')) { type = this.toks[this.i++].up; this.eat('OUTER'); } else if (this.is('JOIN')) type = 'INNER';
      if (!type) break;
      if (this.cur.t === 'id' && JOIN_HINT.has(this.cur.up)) this.i++;
      if (!this.eat('JOIN')) { this.i = i; break; }
      const r = this.tableRef1(); this.need('ON'); l = { k: 'join', type, l, r, on: this.cond() };
    }
    return l;
  }
  // The right side of a join may itself be joined before its ON: a JOIN b JOIN c ON .. ON ..
  tableRef1() {
    let l = this.tablePrim();
    for (;;) {
      if (this.is('PIVOT') && this.opAt(1, '(')) { l = this.pivot(l); continue; }
      if (this.is('INNER', 'JOIN', 'LEFT', 'RIGHT', 'FULL')) { let type = 'INNER'; if (this.is('LEFT', 'RIGHT', 'FULL')) { type = this.toks[this.i++].up; this.eat('OUTER'); } else this.eat('INNER'); if (this.cur.t === 'id' && JOIN_HINT.has(this.cur.up)) this.i++; this.need('JOIN'); const r = this.tableRef1(); this.need('ON'); l = { k: 'join', type, l, r, on: this.cond() }; continue; }
      return l;
    }
  }
  hints() { if (this.is('WITH') && this.opAt(1, '(')) { this.i++; this.skipParens(); return true; } if (this.op('(') && this.at(1, 'NOLOCK', 'READPAST', 'UPDLOCK', 'HOLDLOCK')) { this.skipParens(); return true; } return false; }
  aliasCols(n) { n.as = this.alias(); if (n.as && this.op('(')) n.cols = this.paren(() => this.list(() => this.name())); return n; }
  tablePrim() {
    if (this.op('(')) {
      if (this.at(1, 'VALUES')) { this.i += 2; const rows = this.list(() => this.paren(() => this.list(() => this.expr()))); this.needOp(')'); const n = this.aliasCols({ k: 'values', rows }); if (!n.as) this.fail(); return n; }
      const q = this.tryParse(() => { this.needOp('('); const x = this.is('WITH') ? this.fail() : this.query(); this.needOp(')'); return x; });
      if (q) { const n = this.aliasCols({ k: 'derived', q }); if (!n.as) this.fail(); return n; }
      const why = this.lastTry; const j = this.tryParse(() => this.paren(() => this.tableRef()));
      if (j) return { k: 'group', t: j };
      throw why;
    }
    if (this.cur.t === 'var') { const n = this.aliasCols({ k: 'table', name: [this.variable()] }); this.hints(); return n; }
    const line = this.cur.line; const name = this.tableName();
    if (this.op('(') && !(this.at(1, 'NOLOCK', 'READPAST', 'UPDLOCK', 'HOLDLOCK'))) {
      const args = this.paren(() => this.op(')') ? [] : this.list(() => this.is('DEFAULT') ? (this.i++, { k: 'default' }) : this.expr())); const n = { k: 'tvf', name, args, line };
      if (this.is('WITH') && this.opAt(1, '(')) { this.i++; n.schema = this.paren(() => this.list(() => { const c = { name: this.name(), type: this.type() }; if (this.cur.t === 'str') { c.path = this.cur.v; this.i++; } if (this.eat('AS')) this.need('JSON'); return c; })); }
      return this.aliasCols(n);
    }
    const n = { k: 'table', name, line };
    if (this.is('FOR') && this.at(1, 'SYSTEM_TIME')) { this.i += 2; if (this.eat('ALL')) n.sys = 'all'; else { this.need('AS'); this.need('OF'); n.sys = this.expr(); } }
    this.hints(); this.aliasCols(n); this.hints();
    if (this.eat('TABLESAMPLE')) { this.skipParens(); }
    return n;
  }
  pivot(src) {
    this.i++; const p = { k: 'pivot', src };
    this.paren(() => { const agg = this.name().toUpperCase(); const val = this.paren(() => this.op('*') ? (this.i++, null) : this.qname()); this.need('FOR'); const col = this.qname(); this.need('IN'); p.in = this.paren(() => this.list(() => this.name())); p.agg = agg; p.val = val?.at(-1); p.col = col.at(-1); });
    p.as = this.alias(); if (!p.as) this.fail(); return p;
  }
  unpivot(src) {
    this.i++; const p = { k: 'unpivot', src };
    this.paren(() => { p.val = this.name(); this.need('FOR'); p.col = this.name(); this.need('IN'); p.in = this.paren(() => this.list(() => this.qname().at(-1))); });
    p.as = this.alias(); if (!p.as) this.fail(); return p;
  }

  /* ---------- Conditions ---------- */
  cond() { let l = this.andCond(); while (this.eat('OR')) l = { k: 'or', l, r: this.andCond() }; return l; }
  andCond() { let l = this.notCond(); while (this.eat('AND')) l = { k: 'and', l, r: this.notCond() }; return l; }
  notCond() { if (this.eat('NOT')) return { k: 'not', e: this.notCond() }; return this.predicate(); }
  predicate() {
    if (this.is('EXISTS')) { this.i++; return { k: 'exists', q: this.paren(() => this.selectWithCtes()) }; }
    if (this.is('UPDATE') && this.opAt(1, '(')) { this.i++; return { k: 'updated', col: this.paren(() => this.name()) }; }
    if (this.op('(')) { // a nested condition, or a value in parentheses
      const c = this.tryParse(() => { this.i++; const x = this.cond(); this.needOp(')'); if (this.cur.t === 'op' && !['(', ')', ',', ';'].includes(this.cur.v)) this.fail(); if (this.is('IS', 'IN', 'LIKE', 'BETWEEN', 'NOT')) this.fail(); return x; });
      if (c) return { k: 'cparen', e: c };
    }
    const line = this.cur.line; const l = this.expr();
    if (this.eat('IS')) { const not = !!this.eat('NOT'); if (this.eat('DISTINCT')) { this.need('FROM'); return { k: 'distinct', not, l, r: this.expr() }; } this.need('NULL'); return { k: 'isnull', not, e: l }; }
    const not = !!this.eat('NOT');
    if (this.eat('IN')) { this.needOp('('); let r; if (this.is('SELECT', 'WITH')) r = { q: this.selectWithCtes() }; else r = { list: this.list(() => this.expr()) }; this.needOp(')'); return { k: 'in', not, e: l, ...r }; }
    if (this.eat('BETWEEN')) { const a = this.expr(); this.need('AND'); return { k: 'between', not, e: l, a, b: this.expr() }; }
    if (this.eat('LIKE')) { const p = this.expr(); const esc = this.eat('ESCAPE') ? this.expr() : null; return { k: 'like', not, e: l, p, esc }; }
    if (not) this.fail();
    const t = this.cur;
    if (t.t === 'op' && ['=', '<>', '<', '>', '<=', '>=', '!<', '!>'].includes(t.v)) {
      this.i++; const op = t.v === '!<' ? '>=' : t.v === '!>' ? '<=' : t.v;
      if (this.is('ALL', 'ANY', 'SOME')) { const q = this.toks[this.i++].up; return { k: 'quant', op, l, quant: q === 'SOME' ? 'ANY' : q, q: this.paren(() => this.query()) }; }
      return { k: 'cmp', op, l, r: this.expr(), line };
    }
    if (t.t === 'eof' || t.t === 'op' || AFTER_STATEMENT.has(t.up) || t.t === 'id') throw new TsqlError(4145, `An expression of non-boolean type specified in a context where a condition is expected, near '${t.v || this.toks[this.i - 1].v}'.`, { line: t.line, severity: 15, abort: true });
    return this.fail();
  }

  /* ---------- Expressions ---------- */
  expr() { return this.additive(); }
  additive() {
    let l = this.multiplicative();
    while (this.cur.t === 'op' && ['+', '-', '&', '|', '^', '||'].includes(this.cur.v)) { const op = this.toks[this.i++].v; l = { k: 'bin', op, l, r: this.multiplicative() }; }
    return l;
  }
  multiplicative() { let l = this.unary(); while (this.cur.t === 'op' && ['*', '/', '%'].includes(this.cur.v)) { const op = this.toks[this.i++].v; l = { k: 'bin', op, l, r: this.unary() }; } return l; }
  unary() {
    if (this.cur.t === 'op' && ['-', '+', '~'].includes(this.cur.v)) { const op = this.toks[this.i++].v; return { k: 'un', op, e: this.unary() }; }
    let e = this.primary();
    for (;;) {
      if (this.eat('COLLATE')) { e = { k: 'collate', e, name: this.name() }; continue; }
      if (this.is('AT') && this.at(1, 'TIME')) { this.i += 2; this.need('ZONE'); e = { k: 'attz', e, tz: this.primary() }; continue; }
      return e;
    }
  }
  primary() {
    const t = this.cur;
    if (t.t === 'num') { this.i++; return { k: 'num', v: t.v }; }
    if (t.t === 'str') { this.i++; return { k: 'str', v: t.v }; }
    if (t.t === 'hex') { this.i++; return { k: 'hex', v: t.v }; }
    if (t.t === 'var') { this.i++; const name = t.v.toLowerCase(); if (name.startsWith('@@')) return { k: 'sysvar', name }; if (this.op('.')) this.fail(); return { k: 'var', name }; }
    if (this.op('(')) {
      if (this.at(1, 'SELECT', 'WITH')) return { k: 'sub', q: this.paren(() => this.selectWithCtes()) };
      return { k: 'paren', e: this.paren(() => this.expr()) };
    }
    if (t.t === 'op' && t.v === '*') { this.i++; return { k: 'star' }; }
    if (t.t === 'id') {
      switch (t.up) {
        case 'NULL': this.i++; return { k: 'null' };
        case 'CASE': return this.caseExpr();
        case 'CAST': case 'TRY_CAST': case 'PARSE': case 'TRY_PARSE': { if (!this.opAt(1, '(')) break; this.i += 2; const e = this.expr(); this.need('AS'); const type = this.type(); this.needOp(')'); return { k: 'cast', e, type, try: t.up[0] === 'T' }; }
        case 'CONVERT': case 'TRY_CONVERT': { this.i++; this.needOp('('); const type = this.type(); this.needOp(','); const e = this.expr(); const style = this.eatOp(',') ? this.expr() : null; this.needOp(')'); return { k: 'cast', e, type, style, try: t.up[0] === 'T' }; }
        case 'IIF': { if (!this.opAt(1, '(')) break; this.i += 2; const c = this.cond(); this.needOp(','); const a = this.expr(); this.needOp(','); const b = this.expr(); this.needOp(')'); return { k: 'case', whens: [{ c, e: a }], els: b }; }
        case 'NEXT': if (this.at(1, 'VALUE')) { this.i += 2; this.need('FOR'); return { k: 'nextval', name: this.tableName() }; } break;
        case 'COALESCE': case 'NULLIF': case 'LEFT': case 'RIGHT': if (this.opAt(1, '(')) return this.call([this.toks[this.i++].v]); break;
        default: if (NILADIC.has(t.up)) { this.i++; return { k: 'fn', name: t.up, args: [] }; }
      }
      if (RESERVED.has(t.up)) this.fail();
    }
    if (t.t === 'id' || t.t === 'qid') {
      if (t.t === 'id' && t.v.toLowerCase() === '$action') { this.i++; return { k: 'action' }; }
      const parts = [this.anyName()];
      while (this.op('.')) { this.i++; if (this.op('.')) continue; if (this.op('*')) { this.i++; parts.push('*'); break; } parts.push(this.anyName()); }
      if (this.op('(') && parts.at(-1) !== '*') return this.call(parts, t);
      return { k: 'col', parts, line: t.line };
    }
    return this.fail();
  }
  caseExpr() {
    this.i++; const base = this.is('WHEN') ? null : this.expr(); const whens = [];
    while (this.eat('WHEN')) { const c = base ? this.expr() : this.cond(); this.need('THEN'); whens.push({ c, e: this.expr() }); }
    if (!whens.length) this.fail();
    const els = this.eat('ELSE') ? this.expr() : null; this.need('END'); return { k: 'case', base, whens, els };
  }
  call(parts, t = this.toks[this.i - 1]) {
    this.needOp('('); const f = { k: 'fn', name: parts.at(-1).toUpperCase(), schema: parts.length > 1 ? parts.at(-2) : null, args: [], line: t.line };
    if (this.eat('DISTINCT')) f.distinct = true; else this.eat('ALL');
    if (this.op('*')) { this.i++; f.star = true; }
    else if (!this.op(')')) {
      // Date parts are bare words: DATEADD(day, 1, d)
      if (/^(DATEADD|DATEDIFF|DATEDIFF_BIG|DATEPART|DATENAME|DATETRUNC|DATE_BUCKET)$/.test(f.name) && this.cur.t === 'id') { f.part = this.toks[this.i++].v.toLowerCase(); if (this.eatOp(',')) f.args = this.list(() => this.expr()); }
      else if (f.name === 'TRIM') { if (this.eat('BOTH', 'LEADING', 'TRAILING')) f.side = this.toks[this.i - 1].up; f.args = [this.expr()]; if (this.eat('FROM')) f.args.push(this.expr()); }
      else if (f.name === 'CHOOSE' || !/^JSON_(OBJECT|ARRAY)$/.test(f.name)) f.args = this.list(() => this.expr());
      else this.fail();
    }
    this.needOp(')');
    if (this.eat('WITHIN')) { this.need('GROUP'); f.within = this.paren(() => { this.need('ORDER'); this.need('BY'); return this.list(() => this.orderItem()); }); }
    if (this.is('IGNORE', 'RESPECT') && this.at(1, 'NULLS')) { f.nulls = this.toks[this.i].up; this.i += 2; }
    if (this.eat('OVER')) f.over = this.op('(') ? this.paren(() => this.windowSpec()) : { ref: this.name() };
    return f;
  }
  windowSpec() {
    const w = {}; if (this.isName() && !this.is('PARTITION', 'ROWS', 'RANGE')) w.ref = this.name();
    if (this.eat('PARTITION')) { this.need('BY'); w.part = this.list(() => this.expr()); }
    if (this.is('ORDER')) { this.i++; this.need('BY'); w.order = this.list(() => this.orderItem()); }
    if (this.is('ROWS', 'RANGE')) { const unit = this.toks[this.i++].up; const bound = () => { if (this.eat('UNBOUNDED')) return `UNBOUNDED ${this.need('PRECEDING', 'FOLLOWING')}`; if (this.eat('CURRENT')) { this.need('ROW'); return 'CURRENT ROW'; } const n = this.int(); return `${n} ${this.need('PRECEDING', 'FOLLOWING')}`; }; if (this.eat('BETWEEN')) { const a = bound(); this.need('AND'); w.frame = `${unit} BETWEEN ${a} AND ${bound()}`; } else w.frame = `${unit} ${bound()}`; }
    return w;
  }
}
