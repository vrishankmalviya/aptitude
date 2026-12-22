// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const { topics, readAnswer, tableTopic } = require('../js/topics.js');
const { check, calc, num } = require('./check.js');

// Solve the question from its text alone, by a different route than the app.
function solve(q) {
  let m;
  if ((m = q.match(/^([\d.⅓⅔]+)% of (\d+)$/))) {
    const p = m[1].endsWith('⅓') ? 100 / 3 : m[1].endsWith('⅔') ? 200 / 3 : Number(m[1]);
    return p * m[2] / 100;
  }
  if ((m = q.match(/^(\d+)\/(\d+) of (\d+)$/))) return m[1] * m[3] / m[2];
  if ((m = q.match(/rises (\d+)%, then rises (\d+)%/))) return ((1 + m[1] / 100) * (1 + m[2] / 100) - 1) * 100;
  if ((m = q.match(/^Average of (.+)$/))) { const l = m[1].split(', ').map(Number); return l.reduce((a, b) => a + b) / l.length; }
  if ((m = q.match(/interest on ([\d,]+) at (\d+)%/))) return num(m[1]) * ((1 + m[2] / 100) ** 2 - 1);
  if ((m = q.match(/^(\d+) km\/h/))) return m[1] * 1000 / 3600;
  if ((m = q.match(/^(\d+) m\/s/))) return m[1] * 3600 / 1000;
  return calc(q);
}

for (const t of topics) check(t, solve);
for (let n = 1; n <= 19; n++) check(tableTopic(n), calc);

test('reading answers', () => {
  assert.strictEqual(readAnswer(' 1,768 '), 1768);
  assert.strictEqual(readAnswer('.84'), 0.84);
  assert.strictEqual(readAnswer('32%'), 32);
  assert.strictEqual(readAnswer('91/7'), null);
  assert.strictEqual(readAnswer('26/30', true), 26 / 30);
  assert.strictEqual(readAnswer('1/0', true), null);
  for (const bad of ['', 'abc', '3*4', '1.2.3', '-']) assert.strictEqual(readAnswer(bad, true), null);
});
