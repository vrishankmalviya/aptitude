/* The rules that decide whether a query is right. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { compareSets, isOrdered, openTie, sorts } from '../js/run/compare.js';

test('knows which ORDER BY sorts the result', () => {
  for (const [sql, any, last] of [
    ['SELECT a FROM t ORDER BY a', true, true], ['SELECT a FROM t', false, false], ['SELECT a FROM t\nORDER\n  BY a;', true, true],
    ['SELECT a, ROW_NUMBER() OVER (ORDER BY a) FROM t', false, false], ['SELECT * FROM (SELECT a FROM t ORDER BY a) x', false, false], ['SELECT a FROM t -- ORDER BY a', false, false],
    ["SELECT 'order by' FROM t", true, false], ['SELECT a INTO #t FROM t; SELECT * FROM #t ORDER BY a; DROP TABLE #t;', true, false], ["EXEC sp_executesql N'SELECT a FROM t ORDER BY a'", true, false],
  ]) assert.deepEqual([sorts(sql), isOrdered(sql)], [any, last], sql);
});
const set = (columns, ...rows) => ({ columns, rows });
test('sees when rows are in the right order by luck', () => {
  const r = set(['symbol', 'trade_date', 'px'], ['AAPL', '2026-01-05', 1], ['AAPL', '2026-01-06', 2], ['XOM', '2026-01-05', 3]);
  assert.match(openTie('SELECT * FROM p ORDER BY symbol', r), /rows 1 and 2 are equal in symbol/);
  assert.match(openTie('SELECT * FROM p ORDER BY 1 DESC LIMIT 3', r), /equal in symbol/);
  assert.match(openTie('SELECT * FROM dbo.p AS p ORDER BY p.[symbol] OFFSET 0 ROWS', r), /equal in symbol/);
  for (const right of ['ORDER BY symbol, trade_date', 'ORDER BY p.symbol ASC, 2', 'ORDER BY px', 'ORDER BY UPPER(symbol)', 'ORDER BY sector', '']) assert.equal(openTie(`SELECT * FROM p ${right}`, r), '', right);
  assert.equal(openTie('SELECT symbol FROM p ORDER BY symbol', set(['symbol'], ['A'], ['A'])), '', 'equal rows cannot be told apart');
});
test('lets tied rows come in any order when the question allows ties', () => {
  const want = set(['id', 'qty'], [1, 90], [2, 40], [3, 40]), other = set(['id', 'qty'], [1, 90], [3, 40], [2, 40]), wrong = set(['id', 'qty'], [2, 40], [1, 90], [3, 40]);
  assert.equal(compareSets(other, want, true, ['qty']).ok, true); assert.equal(compareSets(wrong, want, true, ['qty']).ok, false); assert.equal(compareSets(other, want, true).ok, false);
});
test('a missing ROUND is not right, a last digit of a float is', () => {
  assert.equal(compareSets(set(['x'], ['131.0309090909']), set(['x'], ['131.0309']), false).ok, false);
  assert.equal(compareSets(set(['x'], [0.30000000000000004]), set(['x'], ['0.3']), false).ok, true); assert.equal(compareSets(set(['x'], ['190.50']), set(['x'], [190.5]), false).ok, true);
});
