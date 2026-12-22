import { db } from '../db/db';
import * as datamuse from '../services/datamuse';
import { ok, type Result } from '../shared/result';
import { dictionary, type Dictionary } from './dictionary';
import { formsOf, plain, tokens } from './text';

/** Same sounds from the last stressed vowel. Unknown words compare their last 3 letters. */
export function rhymesWith(dict: Dictionary, a: string, b: string): boolean {
  if (a === b) return true;
  const x = dict.sounds(a), y = dict.sounds(b);
  if (x.length && y.length) return x.some((s) => y.some((t) => t.rhyme === s.rhyme));
  return a.length >= 3 && a.slice(-3) === b.slice(-3);
}

export const lastWord = (line: string) => tokens(line).at(-1)?.lower ?? '';

/** The rhyme scheme of a poem's lines, such as AABB. */
export function schemeOf(dict: Dictionary, lines: string[]): string {
  const seen: { word: string; letter: string }[] = [];
  let next = 0;
  return lines.map((line) => {
    const word = lastWord(line);
    const letter = (word && seen.find((s) => rhymesWith(dict, s.word, word))?.letter) || String.fromCharCode(next < 26 ? 65 + next : 71 + next);
    if (!seen.some((s) => s.letter === letter)) next++;
    seen.push({ word, letter });
    return letter;
  }).join('');
}

export const scheme = async (lines: string[]) => schemeOf(await dictionary(), lines);

export interface Rhymes { learned: string[]; others: string[] }

/** Rhymes for a word, the learner's own words first. Datamuse helps only when the dictionary has nothing. */
export async function find(input: string): Promise<Result<Rhymes>> {
  const word = plain(input).trim().toLowerCase();
  const dict = await dictionary();
  const mine = (await db.user_words.toArray()).map((w) => w.word_id);
  const found = [...new Set(dict.sounds(word).flatMap((s) => dict.common(s.rhyme)))];
  let others = found.filter((w) => !formsOf(word).has(w) && !w.includes("'"));
  if (!others.length) {
    const online = await datamuse.rhymes(word);
    if (!online.ok) return online;
    others = online.value;
  }
  const learned = mine.filter((w) => w !== word && (others.includes(w) || rhymesWith(dict, w, word)));
  return ok({ learned, others: others.filter((w) => !learned.includes(w)).slice(0, 40) });
}
