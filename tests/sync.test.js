const test = require('node:test');
const assert = require('node:assert');
const { create, merge, clean, FILE } = require('../js/sync.js');

/* GitHub, as far as this app uses it. */
function github() {
  const gh = { gists: [], writes: 0, down: false };
  globalThis.fetch = async (url, init) => {
    if (gh.down) throw new TypeError('down');
    if (init.headers.Authorization !== 'Bearer good') return new Response('{}', { status: 401 });
    const id = new URL(url).pathname.split('/')[2], body = init.body && JSON.parse(init.body);
    const show = (g) => ({ id: g.id, created_at: g.id, files: { [FILE]: { content: g.content } } });
    if (init.method === 'POST') {
      assert.strictEqual(body.public, false);
      const g = { id: `g${gh.gists.length + 1}`, content: body.files[FILE].content, rev: 1 };
      gh.gists.push(g);
      return Response.json(show(g), { status: 201 });
    }
    if (!id) return Response.json([{ id: 'x', created_at: '0', files: { 'notes.txt': {} } }, ...gh.gists.map(show)]);
    const g = gh.gists.find((x) => x.id === id);
    if (!g) return new Response('{}', { status: 404 });
    if (init.method === 'PATCH') { gh.writes++; g.rev++; g.content = body.files[FILE].content; }
    if (init.headers['If-None-Match'] === `"${g.rev}"`) return new Response(null, { status: 304 });
    return Response.json(show(g), { headers: { etag: `"${g.rev}"` } });
  };
  return gh;
}
function device(scores = {}) {
  const d = { scores, link: null };
  d.cloud = create({ getScores: () => d.scores, setScores: (s) => { d.scores = s; }, store: { get: () => d.link, set: (l) => { d.link = l; } } });
  return d;
}
const s = (best, time) => ({ best, time, of: 10 });

test('sync: both devices end with the best score of each topic', async () => {
  const gh = github(), a = device({ add: s(9, 4), sub: s(5, 9) }), b = device({ add: s(9, 3), mul: s(8, 5) });
  assert.strictEqual(await a.cloud.connect(' good '), false);
  assert.strictEqual(await b.cloud.connect('good'), true);
  await a.cloud.sync();
  assert.deepStrictEqual(a.scores, { add: s(9, 3), mul: s(8, 5), sub: s(5, 9) });
  assert.deepStrictEqual(b.scores, a.scores);
  const writes = gh.writes;
  await a.cloud.sync(); await b.cloud.sync();
  assert.strictEqual(gh.writes, writes, 'a quiet sync writes nothing');
  assert.ok(!gh.gists[0].content.includes('good'), 'the key is not in the Gist');
});

test('sync: clearing scores clears every device, and new scores count again', async () => {
  github();
  const a = device({ add: s(9, 4) }), b = device();
  await a.cloud.connect('good'); await b.cloud.connect('good');
  globalThis.navigator ??= {};
  a.scores = {}; a.cloud.cleared();
  await a.cloud.sync(); await b.cloud.sync();
  assert.deepStrictEqual(b.scores, {});
  b.scores = { sub: s(3, 9) };
  await b.cloud.sync(); await a.cloud.sync();
  assert.deepStrictEqual(a.scores, { sub: s(3, 9) });
  // A new device joins its own scores. It does not lose them to the old clear.
  const c = device({ mul: s(7, 7) });
  await c.cloud.connect('good');
  assert.deepStrictEqual(c.scores, { mul: s(7, 7), sub: s(3, 9) });
});

test('sync: problems are reported and change nothing', async () => {
  const gh = github(), a = device({ add: s(9, 4) });
  await assert.rejects(a.cloud.connect('bad'), { code: 'bad_key' });
  assert.strictEqual(a.link, null);
  await a.cloud.connect('good');
  gh.down = true; await a.cloud.sync();
  assert.strictEqual(a.cloud.status.error.code, 'offline');
  gh.down = false; gh.gists[0].content = 'broken'; gh.gists[0].rev++; await a.cloud.sync();
  assert.strictEqual(a.cloud.status.error.code, 'unreadable');
  assert.strictEqual(gh.gists[0].content, 'broken');
  gh.gists.length = 0; await a.cloud.sync();
  assert.strictEqual(a.cloud.status.error, null);
  assert.strictEqual(gh.gists.length, 1, 'a deleted Gist is made again');
  assert.deepStrictEqual(a.scores, { add: s(9, 4) });
});

test('sync: joining works in any order, and only numbers come in', () => {
  const a = { reset: '', scores: { x: s(5, 2), y: s(1, 1) } }, b = { reset: '', scores: { x: s(5, 1) } };
  assert.deepStrictEqual(merge(a, b), merge(b, a));
  assert.deepStrictEqual(merge(merge(a, b), a), merge(a, b));
  assert.deepStrictEqual(clean({ ok: s(1, 2), bad: { best: '<img>', time: 1 }, '<b>': s(1, 1), n: null }), { ok: s(1, 2) });
});
