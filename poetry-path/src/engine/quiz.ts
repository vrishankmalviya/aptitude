import { db, fresh } from '../db/db';
import { QUIZ_RULE_QUESTIONS, QUIZ_WORD_QUESTIONS } from '../shared/constants';
import { addDays, dayOf } from '../shared/dates';
import { attempt, fail, type Result } from '../shared/result';
import type { Question, Quiz, Word } from '../shared/schemas';
import { summary } from './mistakes';
import { settle } from './progress';
import { ruleQuestions, wordQuestion, wordTypes } from './questions';
import { seeded, shuffle } from './random';
import * as settings from './settings';

/** The new words of a week, without words marked as known. */
export async function weekWordIds(start: string): Promise<string[]> {
  const sets = await db.daily_sets.where('date').between(start, addDays(start, 6), true, true).toArray();
  const ids = [...new Set(sets.flatMap((s) => s.word_ids))];
  const known = new Set((await db.user_words.where('status').equals('known').toArray()).map((w) => w.word_id));
  return ids.filter((id) => !known.has(id));
}

/** The Sunday quiz: 15 word questions and 3 on the rules broken most that week. Made once, then kept. */
export function getWeekly(start: string, { canListen = false, now = new Date() } = {}): Promise<Result<Quiz>> {
  return attempt(async () => {
    const old = await db.quizzes.where('week_start').equals(start).first();
    if (old) return old;

    const s = await settings.get();
    const all = await db.words.toArray();
    const ids = new Set(await weekWordIds(start));
    const words = shuffle(all.filter((w) => ids.has(w.id)), seeded(start));
    if (!words.length) throw new Error('No words this week');
    const types = wordTypes(canListen);
    const questions: Question[] = Array.from({ length: QUIZ_WORD_QUESTIONS }, (_, i) => {
      const round = Math.floor(i / words.length);
      const q = wordQuestion(words[i % words.length] as Word, types[((i % words.length) + round) % types.length]!, all, start, s.hindi_support);
      return { ...q, id: `${i}:${q.id}` };
    });

    // One question for each of the worst rules first. Fill any gap with other rules.
    const broken = (await summary({ from: start, to: addDays(start, 6) })).map((x) => x.rule_id);
    const rules = await db.grammar_rules.toArray();
    const rest = shuffle(rules.map((r) => r.rule_id).filter((id) => !broken.includes(id)), seeded(start));
    const picked: Question[] = [];
    for (const id of [...broken, ...rest]) {
      if (picked.length === QUIZ_RULE_QUESTIONS) break;
      const logged = await db.mistakes.where('rule_id').equals(id).toArray();
      const [q] = ruleQuestions(id, rules.find((r) => r.rule_id === id), logged, start);
      if (q) picked.push(q);
    }

    const questions_json = [...questions, ...picked];
    const quiz: Quiz = { ...fresh(now), week_start: start, questions_json, score: null, total: questions_json.length, completed_at: null };
    return db.transaction('rw', db.quizzes, async () => {
      const made = await db.quizzes.where('week_start').equals(start).first();
      if (!made) await db.quizzes.add(quiz);
      return made ?? quiz;
    });
  });
}

/** Saves the score. Missed words are due the next day, at the front of the queue. */
export async function submit(quizId: string, answers: Record<string, string>, now = new Date()): Promise<Result<Quiz>> {
  const quiz = await db.quizzes.get(quizId);
  if (!quiz) {
    // Sync replaced it: the same quiz was finished on another device first.
    const other = await db.quizzes.orderBy('week_start').last();
    return other?.completed_at ? { ok: true, value: other } : fail('not_found', 'This quiz was not found.');
  }
  if (quiz.completed_at) return { ok: true, value: quiz };
  return attempt(() =>
    db.transaction('rw', [db.quizzes, db.user_words, db.daily_sets, db.streaks, db.settings], async () => {
      const day = dayOf(now, (await settings.get()).timezone);
      const questions_json = quiz.questions_json.map((q) => ({ ...q, given: answers[q.id] ?? '' }));
      const missed = new Set(questions_json.filter((q) => q.given !== q.answer && q.word_id).map((q) => q.word_id!));
      for (const id of missed) {
        const w = await db.user_words.where('word_id').equals(id).first();
        if (w) await db.user_words.put({ ...w, status: w.status === 'hard' ? 'hard' : 'learning', next_review_on: addDays(day, 1), front: true });
      }
      const done: Quiz = {
        ...quiz, questions_json, score: questions_json.filter((q) => q.given === q.answer).length, completed_at: now.toISOString(),
      };
      await db.quizzes.put(done);
      await settle(day, now);
      return done;
    }),
  );
}
