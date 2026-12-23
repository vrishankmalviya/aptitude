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
