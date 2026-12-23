import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { db, later, markMerge, ONE } from '../db/db';
import { loadSeed } from '../db/seed';
import { canon, merge } from '../engine/merge';
import * as mistakes from '../engine/mistakes';
import * as poems from '../engine/poems';
import * as progress from '../engine/progress';
import * as quiz from '../engine/quiz';
import * as settings from '../engine/settings';
import { getToday } from '../engine/today';
import * as words from '../engine/words';
import { SnapshotSchema, type Snapshot } from '../shared/schemas';
import { readData } from '../test-setup';
import { finishDay, ist, value } from '../test-tools';
import * as backup from './backup';
import * as gist from './gist';
import * as sync from './sync';

const MON = '2027-01-04', TUE = '2027-01-05', WED = '2027-01-06';

/** GitHub, as far as this app uses it. LanguageTool is not reachable. */
function fakeGitHub() {
  const gists = new Map<string, { id: string; created_at: string; content: string; rev: number }>();
  const gh = { gists, key: 'ghp_good', writes: 0, down: false, truncate: false };
  const show = (g: { id: string; created_at: string; content: string }) => ({
    id: g.id, created_at: g.created_at, files: { [gist.FILE]: gh.truncate ? { content: g.content.slice(0, 20), truncated: true, raw_url: `https://raw.test/${g.id}` } : { content: g.content, truncated: false } },
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (gh.down) throw new TypeError('down');
    if (url.startsWith('https://raw.test/')) return new Response(gists.get(url.split('/').pop()!)!.content);
    if (!url.startsWith('https://api.github.com')) throw new TypeError('no network');
    const headers = init.headers as Record<string, string>;
    if (headers.Authorization !== `Bearer ${gh.key}`) return new Response('{}', { status: 401 });
    const path = new URL(url).pathname, id = path.split('/')[2], body = init.body ? JSON.parse(init.body as string) : null;
    if (init.method === 'POST') {
      const g = { id: `g${gists.size + 1}`, created_at: new Date().toISOString(), content: body.files[gist.FILE].content, rev: 1 };
      expect(body.public).toBe(false);
      gists.set(g.id, g);
      return Response.json(show(g), { status: 201 });
    }
    if (!id) return Response.json([{ id: 'other', created_at: '2020-01-01T00:00:00Z', files: { 'notes.txt': {} } }, ...[...gists.values()].map((g) => ({ ...show(g), files: { [gist.FILE]: {} } }))]);
    const g = gists.get(id);
    if (!g) return new Response('{}', { status: 404 });
    if (init.method === 'PATCH') { gh.writes++; g.content = body.files[gist.FILE].content; g.rev++; }
    if (headers['If-None-Match'] === `"${g.rev}"`) return new Response(null, { status: 304 });
    return Response.json(show(g), { headers: { etag: `"${g.rev}"` } });
  }));
  return gh;
}

/** Each device is a copy of all stores. Only one is in the database at a time. */
type Device = Record<string, unknown[]>;
const save = async (): Promise<Device> => Object.fromEntries(await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()] as const)));
async function switchTo(device?: Device) {
  await db.transaction('rw', db.tables, async (tx) => {
    markMerge(tx);
    for (const t of db.tables) { await t.clear(); if (device) await t.bulkPut(device[t.name]!); }
  });
  if (!device) await loadSeed(readData);
}
const remote = async (gh: ReturnType<typeof fakeGitHub>) => value(await gist.unpack([...gh.gists.values()][0]!.content));
const start = async (name: string) => { await settings.update({ name, setup_done: true }); };

let gh: ReturnType<typeof fakeGitHub>;
beforeEach(async () => { gh = fakeGitHub(); await sync.disconnect(); });
afterEach(async () => { await sync.disconnect(); });

/** Two connected devices with Monday finished on A. */
async function pair() {
  await start('Asha');
  await finishDay(MON);
  expect(value(await sync.connect('ghp_good')).found).toBe(false);
  const a = await save();
  await switchTo();
  expect(value(await sync.connect(' ghp_good ')).found).toBe(true);
  return { a, b: await save() };
}

describe('sync', () => {
  test('a second device gets the same progress, words and settings', async () => {
    await pair();
    expect(await settings.get()).toMatchObject({ name: 'Asha', setup_done: true });
    expect(await progress.get(ist(MON))).toMatchObject({ current: 1, completed: [MON] });
    expect((await getToday(ist(MON))).done).toBe(true);
    expect((await getToday(ist(TUE))).words[0]!.word).toBe('glow');
  });

  test('work goes both ways, and a quiet sync writes nothing', async () => {
    const { a, b } = await pair();
    await switchTo(b);
    await finishDay(TUE);
    value(await sync.syncNow());
    await switchTo(a);
    value(await sync.syncNow());
    expect(await progress.get(ist(TUE))).toMatchObject({ current: 2, completed: [MON, TUE] });
    const writes = gh.writes;
    value(await sync.syncNow());
    value(await sync.syncNow());
    expect(gh.writes).toBe(writes);
  });

  test('steps done on two offline devices add up to a finished day', async () => {
    const now = ist(TUE);
    const { b } = await pair();
    await switchTo(b);
    const today = await getToday(now);
    value(await sync.syncNow());
    const both = await save();
    for (const w of today.words) await words.markSaid(w.id, now);
    const a = await save();
    await switchTo(both);
    const { answer } = await import('../engine/reviews');
    for (const w of today.reviewsLeft) await answer(w.id, true, now);
    value(await sync.syncNow());
    await switchTo(a);
    value(await sync.syncNow());
    const t = await getToday(now);
    expect(t.set).toMatchObject({ said_ids: today.words.map((w) => w.id) });
    expect(t.reviewsLeft).toEqual([]);
    expect(t.done).toBe(false);
    expect((await db.user_words.where('word_id').equals('serene').first())!.review_step).toBe(1);
  });

  test('two offline devices that both open the same new day keep one set, the one with work in it', async () => {
    const { a, b } = await pair();
    await switchTo(a);
    await finishDay(TUE);
    const a2 = await save();
    await switchTo(b);
    await getToday(ist(TUE));
    value(await sync.syncNow());
    await switchTo(a2);
    value(await sync.syncNow());
    expect(await db.daily_sets.count()).toBe(2);
    expect(await db.user_words.count()).toBe(10);
    expect((await getToday(ist(TUE))).done).toBe(true);
    expect((await finishDay(WED)).done).toBe(true);
    expect((await progress.get(ist(WED))).current).toBe(3);
  });

  test('“I already know this” is not undone by the other device', async () => {
    const { a } = await pair();
    await getToday(ist(TUE));
    await words.markSaid('glow', ist(TUE));
    value(await sync.syncNow());
    const b = await save();
    await switchTo(a);
    value(await sync.syncNow());
    await words.markKnown('glow', ist(TUE));
    value(await sync.syncNow());
    await switchTo(b);
    value(await sync.syncNow());
    const set = (await getToday(ist(TUE))).set!;
    expect(set.word_ids).not.toContain('glow');
    expect(set.said_ids).toEqual([]);
    expect((await words.list({ status: 'known' })).map((x) => x.word.word)).toEqual(['glow']);
  });

  test('poems, versions and deletes reach the other device', async () => {
    const { a, b } = await pair();
    await switchTo(a);
    const p = value(await poems.create()), q = value(await poems.create());
    await poems.save(p.id, 'One');
    await poems.check(p.id, {});
    value(await sync.syncNow());
    const a2 = await save();
    await switchTo(b);
    value(await sync.syncNow());
    expect(await db.poems.count()).toBe(2);
    await poems.save(p.id, 'Two');
    await poems.check(p.id, {});
    await poems.remove(q.id);
    value(await sync.syncNow());
    const b2 = await save();
    await switchTo(a2);
    await poems.check(p.id, {});
    value(await sync.syncNow());
    expect(await db.poems.toArray()).toMatchObject([{ id: p.id, draft: 'Two' }]);
    expect((await poems.versions(p.id)).map((v) => v.version_no)).toEqual([1, 2, 3]);
    await switchTo(b2);
    value(await sync.syncNow());
    expect(await db.poems.count()).toBe(1);
  });

  test('an ignored mistake does not come back', async () => {
    const { a, b } = await pair();
    await switchTo(a);
    await mistakes.addAuto([{ wrong: 'Bhopal', suggestions: [], source: 'languagetool', lt_rule_id: 'MORFOLOGIK_RULE_EN_GB', rule_id: 'spelling', rule: 'x' }], 'Bhopal');
    value(await sync.syncNow());
    await switchTo(b);
    value(await sync.syncNow());
    expect(await db.mistakes.count()).toBe(1);
    await mistakes.ignore({ wrong: 'Bhopal', suggestions: [], source: 'languagetool', lt_rule_id: 'MORFOLOGIK_RULE_EN_GB', rule_id: 'spelling', rule: 'x' });
    value(await sync.syncNow());
    await switchTo(a);
    value(await sync.syncNow());
    expect(await db.mistakes.count()).toBe(0);
    expect((await settings.get()).ignored_rules).toHaveLength(1);
  });

  test('the Sunday quiz counts once, and voice stays on its device', async () => {
    const { a, b } = await pair();
    await switchTo(b);
    const open = value(await quiz.getWeekly(MON));
    await settings.update({ voice: 'phone' });
    value(await sync.syncNow());
    expect((await remote(gh)).data.quizzes).toEqual([]);
    const b2 = await save();
    await switchTo(a);
    await settings.update({ voice: 'laptop' });
    const mine = value(await quiz.getWeekly(MON));
    await quiz.submit(mine.id, Object.fromEntries(mine.questions_json.map((x) => [x.id, x.answer])));
    value(await sync.syncNow());
    await switchTo(b2);
    value(await sync.syncNow());
    expect(await db.quizzes.toArray()).toMatchObject([{ id: mine.id, score: 18 }]);
    expect(value(await quiz.submit(open.id, {})).score).toBe(18);
    expect((await settings.get()).voice).toBe('phone');
  });

  test('a write lost to another device is sent again', async () => {
    const { a, b } = await pair();
    await switchTo(b);
    await finishDay(TUE);
    value(await sync.syncNow());
    const b2 = await save();
    // A read the Gist before B's write, then wrote over it.
    await switchTo(a);
    [...gh.gists.values()][0]!.content = await gist.pack(await sync.readLocal(''));
    [...gh.gists.values()][0]!.rev++;
    await switchTo(b2);
    value(await sync.syncNow());
    expect((await remote(gh)).data.daily_sets.map((s) => s.date)).toEqual([MON, TUE]);
  });

  test('restoring a backup replaces the data on every device', async () => {
    const { a, b } = await pair();
    await switchTo(a);
    const file = value(await backup.exportAll()).json;
    await finishDay(TUE);
    value(await sync.syncNow());
    await switchTo(b);
    value(await sync.syncNow());
    const b2 = await save();
    await switchTo(a);
    value(await backup.importAll(new Blob([file])));
    value(await sync.syncNow());
    expect((await progress.get(ist(TUE))).completed).toEqual([MON]);
    await switchTo(b2);
    value(await sync.syncNow());
    expect((await progress.get(ist(TUE))).completed).toEqual([MON]);
  });

  test('problems are reported and never damage the data', async () => {
    expect(await sync.connect('ghp_bad')).toMatchObject({ ok: false, error: { code: 'bad_key' } });
    expect(await db.sync.count()).toBe(0);
    await pair();
    const before = canon((await sync.readLocal('')).data);
    gh.down = true;
    expect(await sync.syncNow()).toMatchObject({ ok: false, error: { code: 'offline' } });
    gh.down = false;
    const g = [...gh.gists.values()][0]!, good = g.content;
    g.content = 'broken'; g.rev++;
    expect(await sync.syncNow()).toMatchObject({ ok: false, error: { code: 'invalid_backup' } });
    expect(g.content).toBe('broken');
    g.content = JSON.stringify({ app: 'poetry-path', format_version: 9, gzip: '' }); g.rev++;
    expect(await sync.syncNow()).toMatchObject({ ok: false, error: { code: 'app_too_old' } });
    g.content = good; g.rev++;
    value(await sync.syncNow());
    expect(sync.getStatus().error).toBeNull();
    expect(canon((await sync.readLocal('')).data)).toBe(before);
  });

  test('a deleted Gist is made again, and a large file is read in full', async () => {
    await pair();
    gh.gists.clear();
    value(await sync.syncNow());
    expect(gh.gists.size).toBe(1);
    gh.truncate = true;
    [...gh.gists.values()][0]!.rev++;
    value(await sync.syncNow());
  });

  test('the key is not in the backup file or the Gist', async () => {
    await pair();
    expect(value(await backup.exportAll()).json).not.toContain('ghp_good');
    expect(JSON.stringify(await remote(gh))).not.toContain('ghp_good');
    expect((await db.sync.get(ONE))!.token).toBe('ghp_good');
  });
});

test('joining gives the same result in any order, and joining twice changes nothing', async () => {
  await start('A');
  await finishDay(MON);
  const shot = async (): Promise<Snapshot> => SnapshotSchema.parse(await sync.readLocal(''));
  const base = await save();
  const p = value(await poems.create());
  await poems.save(p.id, 'x');
  await finishDay(TUE);
  const a = await shot();
  await switchTo(base);
  await getToday(ist(TUE));
  await words.markKnown('hush', ist(TUE));
  await settings.update({ name: 'B' });
  const b = await shot();
  await switchTo(base);
  await finishDay(WED);
  const c = await shot();
  const ab = merge(a, b);
  expect(canon(merge(b, a))).toBe(canon(ab));
  expect(canon(merge(ab, a))).toBe(canon(ab));
  expect(canon(merge(ab, b))).toBe(canon(ab));
  expect(canon(merge(ab, ab))).toBe(canon(ab));
  const all = merge(merge(a, b), c);
  expect(canon(merge(merge(c, all), a))).toBe(canon(merge(all, a)));
  expect(() => SnapshotSchema.parse(all)).not.toThrow();
});

test('a change is always later than the copy it replaces', () => {
  expect(later('2027-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')).toBe('2027-01-01T00:00:00.001Z');
  expect(later(undefined, '2026-01-01T00:00:00.000Z')).toBe('2026-01-01T00:00:00.000Z');
});
