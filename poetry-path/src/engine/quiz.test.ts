import { describe, expect, test } from 'vitest';
import { db } from '../db/db';
import { addDays } from '../shared/dates';
import { finishDay, ist, value } from '../test-tools';
import * as mistakes from './mistakes';
import * as progress from './progress';
import { ruleQuestions, wordQuestion, wordTypes } from './questions';
import * as quiz from './quiz';
import * as reviews from './reviews';
import { getToday } from './today';

const MON = '2027-01-04', SUN = '2027-01-10';
async function week() { for (let i = 0; i < 6; i++) await finishDay(addDays(MON, i)); }

describe('Sunday quiz', () => {
  test('AC-13: Sunday has 18 questions; missed words are due the next day, first in line', async () => {
    await week();
    const sunday = await getToday(ist(SUN));
    expect(sunday.set).toMatchObject({ kind: 'quiz', word_ids: [] });
    const q = value(await quiz.getWeekly(MON, { canListen: true, now: ist(SUN) }));
    expect(q.questions_json).toHaveLength(18);
    expect(q.questions_json.filter((x) => x.type === 'rule')).toHaveLength(3);
    expect(new Set(q.questions_json.map((x) => x.id)).size).toBe(18);
    expect(value(await quiz.getWeekly(MON)).id).toBe(q.id);

    for (const w of sunday.reviewsLeft) await reviews.answer(w.id, true, ist(SUN));
    expect((await getToday(ist(SUN))).done).toBe(false);
    const answers = Object.fromEntries(q.questions_json.map((x) => [x.id, x.answer]));
    const miss = q.questions_json[4]!;
    answers[miss.id] = 'wrong';
    const done = value(await quiz.submit(q.id, answers, ist(SUN)));
    expect(done).toMatchObject({ score: 17, total: 18 });
    expect((await reviews.due(addDays(SUN, 1)))[0]!.word_id).toBe(miss.word_id);
    expect((await getToday(ist(SUN))).done).toBe(true);
    expect((await progress.get(ist(SUN))).current).toBe(7);
    // A second submit changes nothing.
    expect(value(await quiz.submit(q.id, {}, ist(SUN))).score).toBe(17);
  });

  test('AC-11: a rule broken 3 times in the week is in the quiz', async () => {
    await finishDay(MON);
    for (let i = 0; i < 3; i++) await mistakes.add({ wrong_text: 'in', correct_text: 'into', rule_id: 'divided-into' }, ist(addDays(MON, i)));
    await mistakes.add({ wrong_text: 'a', correct_text: 'an', rule_id: 'a-an' }, ist('2027-01-02'));
    const q = value(await quiz.getWeekly(MON, { now: ist(SUN) }));
    expect(q.questions_json[15]).toMatchObject({ type: 'rule', rule_id: 'divided-into' });
    expect(q.questions_json).toHaveLength(18);
  });

  test('one day of words is enough for 15 different questions', async () => {
    await finishDay('2027-01-09');
    const q = value(await quiz.getWeekly(MON, { now: ist(SUN) }));
    expect(new Set(q.questions_json.slice(0, 15).map((x) => x.id.replace(/^\d+:/, ''))).size).toBe(15);
  });

  test('a learner who starts on Sunday gets new words', async () => {
    expect((await getToday(ist(SUN))).set).toMatchObject({ kind: 'words' });
  });
});

test('every word makes a clear question of every type', async () => {
  const all = await db.words.toArray();
  for (const word of all) {
    for (const type of wordTypes(true)) {
      for (const hindi of [true, false]) {
        const q = wordQuestion(word, type, all, 'x', hindi);
        expect(q.options, q.id).toHaveLength(4);
        expect(new Set(q.options).size, q.id).toBe(4);
        expect(q.options.filter((o) => o === q.answer), q.id).toHaveLength(1);
        if (type === 'fill_blank') expect(q.prompt, q.id).toContain('_____');
      }
    }
  }
  expect(wordQuestion(all[0]!, 'fill_blank', all, 'x')).toEqual(wordQuestion(all[0]!, 'fill_blank', all, 'x'));
});

test('a rule made by hand gets questions from the log', async () => {
  await mistakes.add({ wrong_text: 'good in maths', correct_text: 'good at maths', rule_id: 'my-rule' });
  const [q] = ruleQuestions('my-rule', undefined, await db.mistakes.toArray(), 'x');
  expect(q).toMatchObject({ answer: 'good at maths', type: 'rule' });
});
