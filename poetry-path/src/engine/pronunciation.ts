import { db, fresh } from '../db/db';
import { attempt, type Result } from '../shared/result';
import type { PronunciationAttempt, Word } from '../shared/schemas';
import { tokens } from './text';

/** How many letters must change to turn one word into the other. */
export function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length]!;
}

export function scoreHeard(target: string, heard: string): PronunciationAttempt['score'] {
  const word = target.toLowerCase();
  const said = tokens(heard).map((t) => t.lower);
  if (said.includes(word)) return 'good';
  // "whisperer" or "wisper" is close. A different word is not.
  const best = Math.min(...[...said, said.join('')].map((w) => distance(word, w) / Math.max(word.length, w.length)));
  return best <= 0.34 ? 'almost' : 'retry';
}

/** Scores what the browser heard and saves the attempt. */
export function score(wordId: string, heardText: string, now = new Date()): Promise<Result<PronunciationAttempt>> {
  return attempt(async () => {
    const word = await db.words.get(wordId);
    const record: PronunciationAttempt = { ...fresh(now), word_id: wordId, heard_text: heardText, score: scoreHeard(word?.word ?? wordId, heardText) };
    await db.pronunciation_attempts.add(record);
    return record;
  });
}

/** Words whose last attempt was not good. */
export async function practiceAgain(): Promise<string[]> {
  const last = new Map<string, string>();
  for (const a of await db.pronunciation_attempts.orderBy('created_at').toArray()) last.set(a.word_id, a.score);
  return [...last].filter(([, s]) => s !== 'good').map(([id]) => id);
}

const SILENT: [RegExp, string][] = [
  [/^wr/, 'The “w” is silent. Start with “r”.'],
  [/lm/, 'The “l” is silent.'],
  [/ght/, 'The “gh” is silent.'],
  [/stle$/, 'The “t” is silent.'],
  [/mn$/, 'The “n” at the end is silent.'],
  [/dge$/, 'The “d” is silent.'],
];

/** Tips for sounds that Hindi speakers often find hard. */
export function tipsFor(word: Pick<Word, 'word' | 'respelling'>): string[] {
  const w = word.word;
  const tips: string[] = [];
  if (/^wh/.test(w)) tips.push('The “wh” sounds like “w”. Make your lips round. Do not touch them with your teeth.');
  else if (/^w[^r]/.test(w)) tips.push('For “w”, make your lips round. Do not touch them with your teeth.');
  if (w.includes('v')) tips.push('For “v”, your top teeth touch your bottom lip.');
  if (w.includes('th')) tips.push('For “th”, put the tip of your tongue between your teeth and blow gently.');
  for (const [pattern, tip] of SILENT) if (pattern.test(w)) tips.push(tip);
  const strong = word.respelling.split('-').find((p) => p === p.toUpperCase());
  if (strong && word.respelling.includes('-')) tips.push(`Say “${strong}” louder and longer than the rest.`);
  return tips;
}
