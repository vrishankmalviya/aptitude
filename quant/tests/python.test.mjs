/* node --test tests/python.test.mjs   programs that share one Python must not get in each other's way. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { python } from '../tools/engines.mjs';

const text = (out) => out.map((x) => (x.type === 'text' ? x.text : `${x.type}!`)).join('').trim(); // an error quotes the program, so its text must not count
test('a token with a public key works after one without', async () => {
  const r = await python();
  const first = await r.run({ code: "import jwt\nprint(jwt.decode(jwt.encode({'sub': '2'}, 'k' * 32, algorithm='HS256'), 'k' * 32, algorithms=['HS256']))" });
  assert.equal(text(first.out), "{'sub': '2'}");
  const second = await r.run({ code: "import jwt\nfrom cryptography.hazmat.primitives.asymmetric import ec\nkey = ec.generate_private_key(ec.SECP256R1())\nprint(jwt.decode(jwt.encode({'sub': '3'}, key, algorithm='ES256'), key.public_key(), algorithms=['ES256']))" });
  assert.equal(text(second.out), "{'sub': '3'}");
  const third = await r.run({ code: "import jwt\nprint(jwt.decode(jwt.encode({'sub': '4'}, 'k' * 32, algorithm='HS256'), 'k' * 32, algorithms=['HS256']))" });
  assert.equal(text(third.out), "{'sub': '4'}");
});
test('a program that sets up logging does not change the next one', async () => {
  const r = await python(), quiet = { code: "import logging\nlogging.getLogger('desk').info('hidden')\nlogging.getLogger('desk.fills').error('seen')\nprint('end')" };
  const before = text((await r.run(quiet)).out); assert.doesNotMatch(before, /hidden/); assert.match(before, /end/);
  await r.run({ code: "import logging, sys\nlogging.basicConfig(level=logging.DEBUG, stream=sys.stdout, format='LOG %(message)s', force=True)\nlogging.getLogger('desk').addHandler(logging.StreamHandler(sys.stdout))\nlogging.getLogger('desk.fills').propagate = False\nlogging.info('on')" });
  assert.equal(text((await r.run(quiet)).out), before);
  await r.run({ code: "import logging\nlogging.disable(logging.CRITICAL)" });
  assert.equal(text((await r.run(quiet)).out), before);
});
test('a variable of the environment does not reach the next program', async () => {
  const r = await python(); await r.run({ code: "import os\nos.environ['WORKERS'] = 'many'\nos.environ.pop('HOME', None)" });
  assert.equal(text((await r.run({ code: "import os\nprint(os.environ.get('WORKERS'), 'HOME' in os.environ)" })).out), 'None True');
});
test('a setter that calls itself ends with a message, not with a broken page', async () => {
  const deep = `class R:\n    @property\n    def x(self): return 1\n    @x.setter\n    def x(self, v): self.x = v\nr = R()\nr.x = 5`;
  const run = await (await python()).run({ code: deep }); assert.match(run.out.at(-1).message, /^RecursionError/); assert.equal(run.broken, true);
  const r = await (await python()).check({ code: deep, q: { tests: { py: 'r.x == 1' } } }); assert.match(r.error.message, /^RecursionError/); assert.equal(r.broken, true);
  const plain = await (await python()).run({ code: 'def f(n): return f(n + 1)\nf(1)' }); assert.match(plain.out.at(-1).message, /^RecursionError/); assert.ok(!plain.broken);
});
