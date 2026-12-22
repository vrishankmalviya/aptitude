import { db } from '../db/db';
import { addDays, dayOf } from '../shared/dates';
import { attempt, type Result } from '../shared/result';
import type { UserWord, Word } from '../shared/schemas';
import { isLearned, settle } from './progress';
import * as settings from './settings';
import { newUserWord, unseen } from './today';

const stores = [db.user_words, db.daily_sets, db.words, db.settings, db.streaks, db.quizzes];

/** "I already know this": swaps the word for the next one in the list. */
export function markKnown(id: string, now = new Date()): Promise<Result<Word | null>> {
  return attempt(() =>
    db.transaction('rw', stores, async () => {
      const day = dayOf(now, (await settings.get()).timezone);
      const mine = await db.user_words.where('word_id').equals(id).first();
      if (mine) await db.user_words.put({ ...mine, status: 'known', next_review_on: '', front: false });
      else await db.user_words.add({ ...newUserWord(id, '', now), status: 'known' });

      const set = await db.daily_sets.where('date').equals(day).first();
      if (!set?.word_ids.includes(id)) return null;
      const [next] = await unseen(1);
      if (next) await db.user_words.add(newUserWord(next.id, addDays(day, 1), now));
      const without = (ids: string[]) => ids.filter((x) => x !== id);
      await db.daily_sets.put({
        ...set,
        word_ids: set.word_ids.flatMap((x) => (x === id ? (next ? [next.id] : []) : [x])),
        said_ids: without(set.said_ids),
        written_ids: without(set.written_ids),
      });
      await settle(day, now);
      return next ?? null;
    }),
  );
}

/** "I said it 3 times". */
export function markSaid(id: string, now = new Date()): Promise<Result<void>> {
  return attempt(() =>
    db.transaction('rw', stores, async () => {
      const day = dayOf(now, (await settings.get()).timezone);
      const set = await db.daily_sets.where('date').equals(day).first();
      if (!set?.word_ids.includes(id) || set.said_ids.includes(id)) return;
      await db.daily_sets.put({ ...set, said_ids: [...set.said_ids, id] });
      await settle(day, now);
    }),
  );
}

export type WordState = 'learning' | 'learned' | 'hard' | 'known';
export interface MyWord { word: Word; user: UserWord; state: WordState }

export async function list({ status, q = '' }: { status?: WordState; q?: string } = {}): Promise<MyWord[]> {
  const [mine, all] = await Promise.all([db.user_words.toArray(), db.words.orderBy('sort_order').toArray()]);
  const byId = new Map(mine.map((u) => [u.word_id, u]));
  const find = q.trim().toLowerCase();
  return all
    .flatMap((word) => {
      const user = byId.get(word.id);
      return user ? [{ word, user, state: (isLearned(user) ? 'learned' : user.status) as WordState }] : [];
    })
    .filter((x) => !status || x.state === status)
    .filter((x) => !find || [x.word.word, x.word.meaning_en, x.word.meaning_hi].some((t) => t.toLowerCase().includes(find)));
}
