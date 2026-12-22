// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const { topics, levels, makeRound, readAnswer, isRight, answerText } = require('../js/topics.js');

const num = (s) => Number(s.replace(/,/g, ''));
const js = (s) => s.replace(/(\d),(?=\d{3})/g, '$1').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
  .replace(/²/g, '**2').replace(/³/g, '**3').replace(/√(\d+)/g, 'Math.sqrt($1)').replace(/∛(\d+)/g, 'Math.cbrt($1)');
const calc = (s) => { assert.match(js(s), /^(?:[\d\s.+\-*/()]|Math\.(?:sqrt|cbrt))+$/, s); return eval(js(s)); };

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
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

for (const t of topics) {
  test(t.name, () => {
    for (let i = 0; i < 3000; i++) {
      const q = t.make();
      near(solve(q.q), q.a, q.q);
      assert.ok(q.a > 0, q.q);
      assert.ok(q.steps.at(-1).includes(answerText(q)), `last step gives the answer: ${q.q} ${q.steps.at(-1)}`);
      assert.ok(isRight(readAnswer(answerText(q), q.frac), q), `shown answer is accepted: ${q.q}`);
      assert.doesNotMatch(q.q + q.steps.join(), /NaN|undefined|Infinity|\d\.\d{5}/);
      // Every plain "sum = result" inside a step must be true.
      for (const s of [...q.steps, ...t.trick[2]]) {
        const m = s.match(/(?:^|[:,] |^Add )([\d(][\d,.²³ ()+−×÷]*[+−×÷²³][\d,.²³ ()+−×÷]*?) = ([\d,.]*\d)/);
        if (m && !/^-|= −/.test(s)) near(calc(m[1]), num(m[2]), `${q.q} step "${s}"`);
      }
    }
  });
}

test('five levels of seven topics with unique ids', () => {
  assert.strictEqual(new Set(topics.map((t) => t.id)).size, topics.length);
  for (const l of levels) assert.strictEqual(topics.filter((t) => t.level === l.n).length, 7);
});

test('a round has ten different questions', () => {
  for (const t of topics) for (let i = 0; i < 50; i++) assert.strictEqual(new Set(makeRound([t], 10).map((q) => q.q)).size, 10, t.name);
});

test('reading answers', () => {
  assert.strictEqual(readAnswer(' 1,768 '), 1768);
  assert.strictEqual(readAnswer('.84'), 0.84);
  assert.strictEqual(readAnswer('32%'), 32);
  assert.strictEqual(readAnswer('91/7'), null);
  assert.strictEqual(readAnswer('26/30', true), 26 / 30);
  assert.strictEqual(readAnswer('1/0', true), null);
  for (const bad of ['', 'abc', '3*4', '1.2.3', '-']) assert.strictEqual(readAnswer(bad, true), null);
});
