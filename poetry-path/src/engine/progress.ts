import { db, ONE } from '../db/db';
import { LEARNED_AFTER_REVIEWS, UNLOCK_DAYS, UNLOCK_WORDS } from '../shared/constants';
import { addDays, dayOf, weekStart } from '../shared/dates';
import type { DailySet, Quiz, Streak, UserWord } from '../shared/schemas';
import * as settings from './settings';

/** Learned means the word passed 2 reviews. Words marked "I already know this" do not count. */
export const isLearned = (w: UserWord) =>
  w.status === 'learned' || (w.status === 'learning' && w.review_step >= LEARNED_AFTER_REVIEWS);

export const setIsDone = (set: DailySet, quizDone: boolean) =>
  set.review_ids.every((id) => set.reviewed_ids.includes(id)) &&
  (set.kind === 'quiz' ? quizDone : set.word_ids.every((id) => set.said_ids.includes(id) && set.written_ids.includes(id)));

export function nextStreak(streak: Streak, day: string): Streak {
  if (streak.last_active_date === day) return streak;
  const current = streak.last_active_date === addDays(day, -1) ? streak.current + 1 : 1;
  return { ...streak, current, longest: Math.max(streak.longest, current), last_active_date: day };
}

/** The streak goes up once per completed day. */
export async function completeDay(day: string, now = new Date()): Promise<Streak> {
  return db.transaction('rw', [db.daily_sets, db.streaks], async () => {
    const set = await db.daily_sets.where('date').equals(day).first();
    if (set && !set.completed_at) await db.daily_sets.put({ ...set, completed_at: now.toISOString() });
    const old = (await db.streaks.get(ONE)) ?? { id: ONE, created_at: now.toISOString(), current: 0, longest: 0, last_active_date: '' };
    const next = nextStreak(old, day);
    await db.streaks.put(next);
    return next;
  });
}

/** Completes the day if nothing is left to do. Called after every step. */
export async function settle(day: string, now: Date): Promise<void> {
  const set = await db.daily_sets.where('date').equals(day).first();
  if (!set || set.completed_at) return;
  const quiz = await db.quizzes.where('week_start').equals(weekStart(day)).first();
  if (setIsDone(set, !!quiz?.completed_at)) await completeDay(day, now);
}

export interface Progress {
  today: string;
  current: number;
  longest: number;
  learned: number;
  completed: string[];
  wordsPerDay: { day: string; count: number }[];
  quizzes: Quiz[];
  poemsUnlocked: boolean;
}

export async function get(now = new Date()): Promise<Progress> {
  const s = await settings.get();
  const today = dayOf(now, s.timezone);
  const [streak, sets, words, quizzes] = await Promise.all([
    db.streaks.get(ONE), db.daily_sets.orderBy('date').toArray(), db.user_words.toArray(), db.quizzes.orderBy('week_start').toArray(),
  ]);
  // A missed day breaks the streak, even before the next day is completed.
  const alive = !!streak && streak.last_active_date >= addDays(today, -1);
  const learned = words.filter(isLearned).length;
  const completed = sets.filter((x) => x.completed_at).map((x) => x.date);
  return {
    today,
    current: alive ? streak.current : 0,
    longest: streak?.longest ?? 0,
    learned,
    completed,
    wordsPerDay: Array.from({ length: 14 }, (_, i) => {
      const day = addDays(today, i - 13);
      return { day, count: sets.find((x) => x.date === day)?.said_ids.length ?? 0 };
    }),
    quizzes: quizzes.filter((q) => q.completed_at),
    poemsUnlocked: s.poems_unlocked || learned >= UNLOCK_WORDS || completed.length >= UNLOCK_DAYS,
  };
}
