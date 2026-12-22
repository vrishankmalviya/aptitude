import { describe, expect, test } from 'vitest';
import { db } from '../db/db';
import { loadSeed } from '../db/seed';
import { readData } from '../test-setup';
import { finishDay, ist, value } from '../test-tools';
import * as progress from './progress';
import * as reviews from './reviews';
import * as settings from './settings';
import { getToday } from './today';
import * as words from './words';

const MON = '2027-01-04', TUE = '2027-01-05', WED = '2027-01-06', THU = '2027-01-07';

describe('F1 daily words', () => {
  test('AC-01: nothing before the reminder time, then the same 5 new words all day', async () => {
    const early = await getToday(ist(MON, '05:59'));
    expect(early.open).toBe(false);
    expect(early.set).toBeNull();
    const first = await getToday(ist(MON, '06:00'));
    expect(first.words.map((w) => w.word)).toEqual(['serene', 'gentle', 'whisper', 'linger', 'glimmer']);
    expect((await getToday(ist(MON, '23:30'))).set).toEqual(first.set);
    const next = await getToday(ist(TUE));
    expect(next.words.map((w) => w.sort_order)).toEqual([6, 7, 8, 9, 10]);
  });

  test('AC-01: two calls at the same moment make one set', async () => {
    const [a, b] = await Promise.all([getToday(ist(MON)), getToday(ist(MON))]);
    expect(a.set?.id).toBe(b.set?.id);
    expect(await db.user_words.count()).toBe(5);
  });

  test('AC-02: a known word is replaced by the next unseen word', async () => {
    await getToday(ist(MON));
    expect(value(await words.markKnown('gentle', ist(MON)))?.word).toBe('glow');
    const today = await getToday(ist(MON));
    expect(today.words.map((w) => w.word)).toEqual(['serene', 'glow', 'whisper', 'linger', 'glimmer']);
    expect((await words.list({ status: 'known' })).map((x) => x.word.word)).toEqual(['gentle']);
    expect((await getToday(ist(TUE))).words[0]?.word).toBe('hush');
  });

  test('when the list ends, the day has no new words and still works', async () => {
    const all = await db.words.toArray();
    await db.words.bulkDelete(all.slice(5).map((w) => w.id));
    await finishDay(MON);
    const today = await getToday(ist(TUE));
    expect(today.words).toEqual([]);
    expect(today.reviewsLeft).toHaveLength(5);
  });

  test('my words can be searched in English and Hindi', async () => {
    await getToday(ist(MON));
    expect((await words.list({ q: 'शांत' })).map((x) => x.word.word)).toEqual(['serene']);
    expect((await words.list({ q: 'softly' })).map((x) => x.word.word)).toEqual(['whisper']);
  });
});

describe('F5 spaced review', () => {
  test('AC-12: right goes up a step, wrong goes down, three wrong answers make it hard', async () => {
    await finishDay(MON);
    expect((await reviews.due(TUE)).map((w) => w.word_id)).toHaveLength(5);
    await getToday(ist(TUE));
    const up = value(await reviews.answer('serene', true, ist(TUE)));
    expect(up).toMatchObject({ review_step: 1, next_review_on: '2027-01-08', times_correct: 1 });
    const down = value(await reviews.answer('gentle', false, ist(TUE)));
    expect(down).toMatchObject({ review_step: 0, next_review_on: WED, times_wrong: 1, status: 'learning' });
    expect(reviews.nextReview(up, false, THU).review_step).toBe(0);
    const third = reviews.nextReview(reviews.nextReview(down, false, WED), false, THU);
    expect(third).toMatchObject({ status: 'hard', times_wrong: 3, review_step: 0 });
  });

  test('AC-12: steps are 1, 3, 7, 14 and 30 days, then the word is learned', async () => {
    await finishDay(MON);
    let w = (await db.user_words.where('word_id').equals('serene').first())!;
    const dates = [w.next_review_on];
    for (let i = 0; i < 5; i++) { w = reviews.nextReview(w, true, w.next_review_on); dates.push(w.next_review_on); }
    expect(dates).toEqual(['2027-01-05', '2027-01-08', '2027-01-15', '2027-01-29', '2027-02-28', '']);
    expect(w.status).toBe('learned');
  });

  test('one review counts once, and at most 10 are due', async () => {
    await finishDay(MON);
    await getToday(ist(TUE));
    await reviews.answer('serene', true, ist(TUE));
    expect(value(await reviews.answer('serene', true, ist(TUE))).review_step).toBe(1);
    for (const w of await db.user_words.toArray()) await db.user_words.put({ ...w, next_review_on: MON });
    await getToday(ist(WED));
    for (const w of await db.user_words.toArray()) await db.user_words.put({ ...w, next_review_on: MON });
    expect(await reviews.due(THU)).toHaveLength(10);
  });
});

describe('streak', () => {
  test('AC-19: goes up on each completed day and back to 0 after a missed day', async () => {
    expect((await finishDay(MON)).done).toBe(true);
    expect((await progress.get(ist(MON))).current).toBe(1);
    await finishDay(TUE);
    expect((await progress.get(ist(TUE))).current).toBe(2);
    // Wednesday is not over yet, so the streak is still alive.
    expect((await progress.get(ist(WED))).current).toBe(2);
    expect((await progress.get(ist(THU))).current).toBe(0);
    await finishDay(THU);
    expect(await progress.get(ist(THU))).toMatchObject({ current: 1, longest: 2 });
  });

  test('AC-19: the day changes at midnight in India', async () => {
    await finishDay(MON);
    expect((await progress.get(new Date('2027-01-05T18:29:00Z'))).current).toBe(1);
    expect((await progress.get(new Date('2027-01-05T18:31:00Z'))).current).toBe(0);
  });

  test('opening the app is not enough to complete a day', async () => {
    expect((await getToday(ist(MON))).done).toBe(false);
    expect((await progress.get(ist(MON))).current).toBe(0);
  });
});

test('poems unlock after 21 days, 100 learned words, or by a setting', async () => {
  expect((await progress.get()).poemsUnlocked).toBe(false);
  await settings.update({ poems_unlocked: true });
  expect((await progress.get()).poemsUnlocked).toBe(true);
  await settings.update({ poems_unlocked: false });
  const all = await db.words.toArray();
  const { newUserWord } = await import('./today');
  await db.user_words.bulkAdd(all.slice(0, 100).map((w) => ({ ...newUserWord(w.id, MON, ist(MON)), review_step: 2 })));
  expect((await progress.get()).poemsUnlocked).toBe(true);
});

test('loading a new seed version keeps the learner’s progress', async () => {
  await finishDay(MON);
  await settings.update({ seed_version: 0 });
  await loadSeed(readData);
  expect(await db.user_words.count()).toBe(5);
  expect((await settings.get()).seed_version).toBe(1);
});

test('a record that does not match its schema is refused', async () => {
  const bad = await settings.update({ reminder_time: '25:99' });
  expect(bad.ok).toBe(false);
  expect((await settings.get()).reminder_time).toBe('06:00');
});
