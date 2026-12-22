// Shared checks. solve(text, question) must get the answer by its own route.
const test = require('node:test');
const assert = require('node:assert');
const { readAnswer, isRight, answerText, makeRound } = require('../js/topics.js');
const num = (s) => Number(s.replace(/,/g, ''));
const js = (s) => s.replace(/(\d),(?=\d{3})/g, '$1').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
  .replace(/²/g, '**2').replace(/³/g, '**3').replace(/√(\d+)/g, 'Math.sqrt($1)').replace(/∛(\d+)/g, 'Math.cbrt($1)');
const calc = (s) => { assert.match(js(s), /^(?:[\d\s.+\-*/()]|Math\.(?:sqrt|cbrt))+$/, s); return eval(js(s)); };
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);
// Every plain "sum = result" inside a step must be true.
function checkStep(s, where) {
  const m = s.match(/(?:^|[:,] |^Add | is | do | at | gives | does | are )([\d(][\d,.²³ ()+−×÷]*[+−×÷²³][\d,.²³ ()+−×÷]*?) = ([\d,.]*\d)/);
  if (m) near(calc(m[1]), num(m[2]), `${where} step "${s}"`);
}
function check(t, solve) {
  test(t.name, () => {
    t.trick[2].forEach((s) => checkStep(s, 'trick'));
    for (let i = 0; i < 1000; i++) {
      const q = t.make();
      near(solve(q.q, q), q.a, q.q);
      assert.ok(q.a > 0, q.q);
      assert.ok(q.steps.at(-1).includes(answerText(q)), `last step gives the answer: ${q.q} ${q.steps.at(-1)}`);
      assert.ok(isRight(readAnswer(answerText(q), q.frac), q), `shown answer is accepted: ${q.q}`);
      assert.doesNotMatch(q.q + q.steps.join() + JSON.stringify(q.table || ''), /NaN|undefined|Infinity|null|\d\.\d{5}/);
      assert.ok(q.q.length <= 150, `short enough: ${q.q}`);
      q.steps.forEach((s) => checkStep(s, q.q));
    }
    for (let i = 0; i < 20; i++) assert.strictEqual(new Set(makeRound([t], 10).map((q) => q.q + JSON.stringify(q.table))).size, 10, 'ten different questions');
  });
}
module.exports = { check, calc, num };
