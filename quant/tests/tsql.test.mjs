// The T-SQL engine against answers recorded from SQL Server 2022 (16.0.4335.5, SQL_Latin1_General_CP1_CI_AS).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { Engine } from '../js/tsql/engine.js';

const dir = new URL('./tsql/', import.meta.url);
const setup = fs.readFileSync(new URL('setup.sql', dir), 'utf8');
const golden = JSON.parse(fs.readFileSync(new URL('sqlserver-2022.json', dir)));
const cases = fs.readFileSync(new URL('cases.sql', dir), 'utf8').split(/^### /m).slice(1).map((b) => { const i = b.indexOf('\n'); return { id: b.slice(0, i).trim(), sql: b.slice(i + 1).trim() }; });
// Refused with a clear message instead of a wrong answer.
const REFUSED = new Set(['update-variable']);

const norm = (x) => {
  if (x === null || x === undefined) return null;
  if (typeof x === 'number') return x;
  const s = String(x);
  if (/^-?\d+(\.\d+)?$/.test(s) && !/^0\d/.test(s)) return Number(s);
  return s.replace(/^((?:\d{4}-\d\d-\d\d[ T])?\d\d:\d\d:\d\d)\.(\d*?)0*$/, (m, a, b) => (b ? `${a}.${b}` : a)).replace(/ 00:00:00$/, '').trimEnd();
};
const near = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a)) : a === b);

const db = new PGlite();
const engine = await Engine.create(db);
for (const c of cases) {
  test(c.id, async () => {
    const want = golden[c.id];
    await engine.reset();
    await engine.run(setup);
    const out = await engine.run(c.sql);
    const errors = out.filter((x) => x.type === 'error');
    if (REFUSED.has(c.id)) { assert.match(errors[0].message, /does not run/); return; }
    assert.deepEqual(errors.map((e) => e.number), want.errors.map((e) => e[0]), errors.map((e) => e.message).join('; '));
    const sets = out.filter((x) => x.type === 'rows');
    // SQL Server sends column headings before a failing row, which shows up as an extra empty set.
    let expect = want.sets; if (expect.length > sets.length) expect = expect.filter((s) => !(s.length === 1 && s[0].length === 1 && !s[0][0]));
    // The recording client drops whatever follows an error inside one batch.
    const n = want.errors.length ? Math.min(expect.length, sets.length) : expect.length;
    if (!want.errors.length) assert.equal(sets.length, expect.length, 'number of result sets');
    const ordered = /ORDER\s+BY/i.test(c.sql); const sort = (r) => (ordered ? r : [...r].sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1)));
    for (let i = 0; i < n; i++) {
      const [cols, ...rows] = expect[i];
      assert.deepEqual(sets[i].columns, cols.map((x) => (/^JSON_/.test(x) ? 'JSON' : x || '(No column name)')));
      const a = sort(rows.map((r) => r.map(norm))), b = sort(sets[i].rows.map((r) => r.map(norm)));
      assert.equal(b.length, a.length, 'row count'); a.forEach((r, k) => assert.ok(r.every((v, j) => near(v, b[k][j])), `row ${k}: SQL Server ${JSON.stringify(r)}, engine ${JSON.stringify(b[k])}`));
    }
    assert.deepEqual(out.filter((x) => x.type === 'print').map((x) => x.text.trim()).filter(Boolean), want.prints);
  });
}
test.after(() => db.close());
