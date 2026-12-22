import { db } from '../db/db';
import { HARD_AFTER_WRONG, LAST_STEP, REVIEW_DAYS, REVIEWS_A_DAY } from '../shared/constants';
import { addDays, dayOf } from '../shared/dates';
import { attempt, type Result } from '../shared/result';
import type { UserWord } from '../shared/schemas';
import * as settings from './settings';
import { settle } from './progress';

/** The spaced review rule: right goes up one step, wrong goes down one. */
export function nextReview(w: UserWord, correct: boolean, day: string): UserWord {
  const step = correct ? Math.min(LAST_STEP, w.review_step + 1) : Math.max(0, w.review_step - 1);
  const wrong = w.times_wrong + (correct ? 0 : 1);
  const status = step === LAST_STEP ? 'learned' : !correct && wrong >= HARD_AFTER_WRONG ? 'hard' : w.status === 'learned' ? 'learning' : w.status;
  return {
    ...w,
    status,
    review_step: step,
    next_review_on: step === LAST_STEP ? '' : addDays(day, REVIEW_DAYS[step]!),
    times_correct: w.times_correct + (correct ? 1 : 0),
    times_wrong: wrong,
    front: false,
  };
}

/** Words due on a day: words missed in the quiz first, then the oldest. */
export async function due(day: string): Promise<UserWord[]> {
  const list = await db.user_words.where('next_review_on').between('0', day, true, true).toArray();
  return list
    .filter((w) => w.status === 'learning' || w.status === 'hard')
    .sort((a, b) => Number(b.front) - Number(a.front) || a.next_review_on.localeCompare(b.next_review_on) || a.created_at.localeCompare(b.created_at) || a.word_id.localeCompare(b.word_id))
    .slice(0, REVIEWS_A_DAY);
}

export function answer(wordId: string, correct: boolean, now = new Date()): Promise<Result<UserWord>> {
  return attempt(() =>
    db.transaction('rw', [db.user_words, db.daily_sets, db.settings, db.streaks, db.quizzes], async () => {
      const day = dayOf(now, (await settings.get()).timezone);
      const word = await db.user_words.where('word_id').equals(wordId).first();
      if (!word) throw new Error(`No such word: ${wordId}`);
      const set = await db.daily_sets.where('date').equals(day).first();
      // A second tap on the same review must not count twice.
      if (set?.reviewed_ids.includes(wordId)) return word;
      const next = nextReview(word, correct, day);
      await db.user_words.put(next);
      if (set) await db.daily_sets.put({ ...set, reviewed_ids: [...set.reviewed_ids, wordId] });
      await settle(day, now);
      return next;
    }),
  );
}
