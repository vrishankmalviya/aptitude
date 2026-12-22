import { z } from 'zod';
import { fail, ok, type Result } from '../shared/result';

const Schema = z.array(z.object({ word: z.string() }));

/** Online rhymes, for words that are not in the dictionary. */
export async function rhymes(word: string): Promise<Result<string[]>> {
  if (!navigator.onLine) return fail('offline', 'This word is not in the offline dictionary. Go online to look it up.');
  try {
    const res = await fetch(`https://api.datamuse.com/words?rel_rhy=${encodeURIComponent(word)}&max=40`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return fail('checker_unavailable', 'Rhymes could not be loaded.');
    return ok(Schema.parse(await res.json()).map((x) => x.word));
  } catch {
    return fail('checker_unavailable', 'Rhymes could not be loaded.');
  }
}
