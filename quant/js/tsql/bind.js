/* SQL Server looks up every column name of a batch before it runs the first line. So a column that the batch itself adds to a table that is already there cannot be used before the next GO: error 207, and nothing of the batch runs.
   Postgres looks names up statement by statement, so this finds such uses beforehand. It only judges names that the batch adds, and what it cannot resolve it lets through. */
const low = (s) => s.toLowerCase(), any = () => undefined; // "cannot tell"
const each = (n, f) => { if (!n || typeof n !== 'object') return; if (!Array.isArray(n) && n.k) f(n); for (const v of Object.values(n)) each(v, f); };

/* columns(name) gives the Set of lower-case column names a table has now, or null when it is not known. Set.takes is how many values an INSERT without a column list needs. Returns { number, name, line } of the first problem, or null. */
export function lateColumn(list, columns) {
  const late = new Map(), changed = new Set(); each(list, (n) => { if (n.k !== 'altertable' || !n.add) return; const have = columns(n.table); if (have) for (const c of n.add) if (!c.con && c.name && !have.has(low(c.name))) { late.set(low(c.name), c.name); changed.add(low(n.table.at(-1))); } });
  if (!late.size) return null;
  let line = 0; const found = (name) => { throw { late: true, name, line }; }; // the first one ends the search
  const has = (set) => (c) => set.has(c), table = (name) => { const s = columns(name); return s ? has(s) : any; };

  /* A source is { name, has }: has(column) says true, false, or undefined for "cannot tell". */
  const sources = (n, ctes, outer, out = []) => {
    if (n.k === 'join' || n.k === 'apply') { sources(n.l, ctes, outer, out); sources(n.r, ctes, n.k === 'apply' ? [out, ...outer] : outer, out); if (n.on) out.on = [...(out.on || []), n.on]; return out; }
    const as = low(n.as || (n.k === 'table' ? n.name.at(-1) : '')); let h = any;
    if (n.k === 'table') h = (n.name.length === 1 && ctes.get(low(n.name[0]))) || table(n.name); else if (n.k === 'derived') { query(n.q, outer, ctes); h = columnsOf(n.q, ctes); } else if (n.k === 'values') expr(n.rows, outer, ctes);
    if (n.cols?.length) h = has(new Set(n.cols.map(low))); out.push({ name: as, has: h }); return out;
  };
  const first = (b) => (b.k === 'set' ? first(b.l) : b);
  const columnsOf = (q, ctes) => { // which columns a query hands on
    const own = new Map(ctes); for (const c of q.ctes || []) own.set(low(c.name), c.cols?.length ? has(new Set(c.cols.map(low))) : columnsOf(c.q, own)); const core = first(q.body); if (core.k !== 'core') return any;
    const src = (core.from || []).flatMap((f) => quiet(() => sources(f, own, []))), names = new Set(), stars = []; for (const i of core.items) if (i.star) stars.push(...src.filter((s) => !i.of || s.name === low([].concat(i.of).at(-1)))); else if (i.as) names.add(low(i.as)); else if (i.e?.k === 'col') names.add(low(i.e.parts.at(-1)));
    return (c) => { if (names.has(c)) return true; const r = stars.map((s) => s.has(c)); return r.includes(true) ? true : r.includes(undefined) ? undefined : false; };
  };
  const quiet = (f) => { try { return f(); } catch (e) { if (!e.late) throw e; return [{ name: '', has: any }]; } };
  const column = (parts, scopes, l) => {
    const c = low(parts.at(-1)); if (!late.has(c)) return; const of = parts.length > 1 ? low(parts.at(-2)) : null; let seen = false;
    for (const scope of scopes) for (const s of scope) { if (of !== null && s.name !== of) continue; const r = s.has(c); if (r !== false) return; seen = true; if (of !== null) { if (l) line = l; found(parts.at(-1)); } }
    if (seen) { if (l) line = l; found(parts.at(-1)); }
  };
  const expr = (n, scopes, ctes) => {
    if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { for (const x of n) expr(x, scopes, ctes); return; }
    if (n.k === 'col') return column(n.parts, scopes, n.line); if (n.k === 'query') return query(n, scopes, ctes); for (const v of Object.values(n)) expr(v, scopes, ctes);
  };
  const body = (b, outer, ctes) => {
    if (b.k === 'set') { body(b.l, outer, ctes); body(b.r, outer, ctes); return []; } if (b.k !== 'core') { expr(b, outer, ctes); return []; }
    const own = []; for (const f of b.from || []) { const s = sources(f, ctes, [own, ...outer]); own.push(...s); expr(s.on, [own, ...outer], ctes); }
    for (const [key, v] of Object.entries(b)) if (key !== 'from') expr(v, [own, ...outer], ctes); return own;
  };
  const query = (q, outer, ctes) => {
    const own = new Map(ctes); for (const c of q.ctes || []) { query(c.q, outer, own); own.set(low(c.name), c.cols?.length ? has(new Set(c.cols.map(low))) : columnsOf(c.q, own)); }
    const src = body(q.body, outer, own), core = first(q.body), names = new Set((core.items || []).filter((i) => i.as).map((i) => low(i.as))); for (const o of q.order || []) if (!(o.e?.k === 'col' && o.e.parts.length === 1 && names.has(low(o.e.parts[0])))) expr(o.e, [src, ...outer], own);
  };
  const into = (names, h) => { for (const c of names || []) { const name = typeof c === 'string' ? c : c.col; if (late.has(low(name)) && h(low(name)) === false) found(name); } };

  const stmt = (s) => {
    if (!s) return; if (Array.isArray(s)) { s.forEach(stmt); return; } if (s.line) line = s.line; const none = new Map();
    const ctes = new Map(); for (const c of s.ctes || []) { query(c.q, [], ctes); ctes.set(low(c.name), c.cols?.length ? has(new Set(c.cols.map(low))) : columnsOf(c.q, ctes)); }
    if (s.k === 'select' || s.k === 'declcursor') return expr(s.q, [], ctes);
    if (s.k === 'update' || s.k === 'delete') {
      const src = []; for (const f of s.from || []) { const x = sources(f, ctes, [src]); src.push(...x); expr(x.on, [src], ctes); } const name = low(s.table.at(-1)), hit = s.table.length === 1 && src.find((x) => x.name === name), target = hit || { name, has: ctes.get(name) || table(s.table) }; if (!hit) src.push(target);
      into(s.set, target.has); expr([s.set?.map((x) => x.e), s.where, s.top], [src], ctes); return expr(s.output, [[{ name: 'inserted', has: target.has }, { name: 'deleted', has: target.has }], src], ctes);
    }
    if (s.k === 'insert') { const h = table(s.table); into(s.cols, h); if (!s.cols && changed.has(low(s.table.at(-1)))) { const takes = columns(s.table)?.takes, items = s.q && first(s.q.body).items, counts = s.rows ? s.rows.map((r) => r.length) : items && !items.some((i) => i.star) ? [items.length] : []; if (counts.some((n) => n !== takes)) throw { late: true, number: 213, line }; } const { cols, ctes: _, table: __, output, ...rest } = s; expr(rest, [], ctes); return expr(output, [[{ name: 'inserted', has: h }]], ctes); }
    if (s.k === 'merge') {
      const t = { name: low(s.as || s.table.at(-1)), has: table(s.table) }, src = sources(s.source, ctes, []), both = [[t, ...src]]; expr(s.on, both, ctes);
      for (const w of s.whens) { into(w.set, t.has); into(w.cols, t.has); expr([w.cond, w.and, w.set?.map((x) => x.e), w.vals], both, ctes); } return expr(s.output, [[{ name: 'inserted', has: t.has }, { name: 'deleted', has: t.has }], ...both], ctes);
    }
    if (s.k === 'altertable') { const own = new Set((s.add || []).filter((c) => !c.con && c.name).map((c) => low(c.name))), h = table(s.table); return expr((s.add || []).map((c) => (c.con === 'check' ? c.cond : [c.computed, c.checks, c.check])), [[{ name: low(s.table.at(-1)), has: (c) => own.has(c) || h(c) }]], none); }
    if (s.k === 'createindex') return expr(s.where, [[{ name: low(s.table.at(-1)), has: table(s.table) }]], none);
    if (s.k === 'if') { expr(s.cond, [], none); stmt(s.then); return stmt(s.els); } if (s.k === 'while') { expr(s.cond, [], none); return stmt(s.body); } if (s.k === 'block') return stmt(s.body);
    if (s.k === 'createtable' || s.k === 'droptable') return; for (const [key, v] of Object.entries(s)) if (v && typeof v === 'object' && !['at', 'text', 'ctes'].includes(key)) { if (Array.isArray(v) && v[0]?.k && v[0]?.text) stmt(v); else if (v.k && v.text) stmt(v); else expr(v, [], none); }
  };
  try { stmt(list); return null; } catch (e) { if (e.late) return { number: e.number || 207, name: e.name && late.get(low(e.name)), line: e.line }; throw e; }
}
