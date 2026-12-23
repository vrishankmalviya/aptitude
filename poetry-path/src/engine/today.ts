import { db, fresh } from '../db/db';
import { WORDS_A_DAY } from '../shared/constants';
import { addDays, dayOf, isSunday, timeOf, weekStart } from '../shared/dates';
import type { DailySet, Quiz, UserWord, Word } from '../shared/schemas';
import { setIsDone, settle } from './progress';
import { due } from './reviews';
import * as settings from './settings';
import { weekWordIds } from './quiz';

export interface Today {
  day: string;
  /** False before the reminder time. */
  open: boolean;
  set: DailySet | null;
  words: Word[];
  reviewsLeft: Word[];
  quiz: Quiz | null;
  done: boolean;
}

/** The next words the learner has not seen, in list order. */
export async function unseen(count: number): Promise<Word[]> {
  const seen = new Set((await db.user_words.toArray()).map((w) => w.word_id));
  const out: Word[] = [];
  await db.words.orderBy('sort_order').until(() => out.length >= count).each((w) => { if (!seen.has(w.id)) out.push(w); });
  return out.slice(0, count);
}

/** A new word is due for its first review the next day. */
export const newUserWord = (wordId: string, next: string, now: Date): UserWord => ({
  ...fresh(now), word_id: wordId, status: 'learning', review_step: 0, next_review_on: next, times_correct: 0, times_wrong: 0, front: false,
});

/** Reads today without changing anything. */
export async function readToday(now = new Date()): Promise<Today> {
  const s = await settings.get();
  const day = dayOf(now, s.timezone);
  const set = (await db.daily_sets.where('date').equals(day).first()) ?? null;
  const pick = async (ids: string[]) => (await db.words.bulkGet(ids)).filter((w): w is Word => !!w);
  const quiz = (set?.kind === 'quiz' && (await db.quizzes.where('week_start').equals(weekStart(day)).first())) || null;
  return {
    day,
    open: !!set || timeOf(now, s.timezone) >= s.reminder_time,
    set,
    words: set ? await pick(set.word_ids) : [],
    reviewsLeft: set ? await pick(set.review_ids.filter((id) => !set.reviewed_ids.includes(id))) : [],
    quiz,
    done: !!set && (!!set.completed_at || setIsDone(set, !!quiz?.completed_at)),
  };
}

/** Today's set. The first call on or after the reminder time creates it; later calls return the same one. */
export async function getToday(now = new Date()): Promise<Today> {
  const s = await settings.get();
  const day = dayOf(now, s.timezone);
  if (timeOf(now, s.timezone) >= s.reminder_time) {
    await db.transaction('rw', [db.daily_sets, db.user_words, db.words, db.quizzes, db.streaks, db.settings], async () => {
      if (await db.daily_sets.where('date').equals(day).first()) return;
      const reviews = await due(day);
      // On Sunday the quiz replaces new words, if there were words this week to ask about.
      const quizDay = isSunday(day) && (await weekWordIds(weekStart(day))).length >= WORDS_A_DAY;
      const words = quizDay ? [] : await unseen(WORDS_A_DAY);
      await db.user_words.bulkAdd(words.map((w) => newUserWord(w.id, addDays(day, 1), now)));
      await db.daily_sets.add({
        ...fresh(now), date: day, kind: quizDay ? 'quiz' : 'words', word_ids: words.map((w) => w.id),
        said_ids: [], written_ids: [], review_ids: reviews.map((r) => r.word_id), reviewed_ids: [], completed_at: null,
      });
      await settle(day, now);
    });
  }
  return readToday(now);
}
