import { dictionary, type Dictionary } from './dictionary';
import { tokens } from './text';

/** A guess for words that are not in the dictionary: count the groups of vowels. */
export function guess(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  const groups = w.replace(/(?:[^laeiouy]|[aeiouy]l)e$/, (x) => x.slice(0, -1)).match(/[aeiouy]+/g);
  return Math.max(1, groups?.length ?? 1);
}

export const lineSyllables = (dict: Dictionary, line: string) =>
  tokens(line).reduce((sum, t) => sum + (dict.sounds(t.lower)[0]?.syllables ?? guess(t.lower)), 0);

export const count = async (line: string) => lineSyllables(await dictionary(), line);
