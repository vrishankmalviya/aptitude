/* Converts the CMU Pronouncing Dictionary into public/data/cmudict.json.

   Words are grouped by rhyme sound, so one file answers both questions:
   "what rhymes with this?" and "how many syllables is this?".

     { "OW1 L D": ["gold1 cold1 old1", "bolde1"] }
                    common words        rare words and names

   The number after a word is its syllable count. A "+" marks a second way of
   saying the word. Common words are sorted from most to least common. */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dictionary } from 'cmu-pronouncing-dictionary';
import { rhymeSound } from '../src/engine/sound';

const require = createRequire(import.meta.url);
const rank = new Map<string, number>();
for (const size of [10, 20, 35, 40, 50, 55]) {
  for (const list of ['english', 'british', 'american']) {
    for (const w of require(`wordlist-english/${list}-words-${size}.json`) as string[]) {
      if (!rank.has(w)) rank.set(w, size);
    }
  }
}

const groups = new Map<string, { word: string; text: string; rank: number }[]>();
for (const [entry, phones] of Object.entries(dictionary)) {
  const word = entry.replace(/\(\d+\)$/, '');
  if (!/^[a-z][a-z']*$/.test(word)) continue;
  const key = rhymeSound(phones);
  if (!key) continue;
  const syllables = phones.match(/\d/g)?.length ?? 1;
  const list = groups.get(key) ?? [];
  groups.set(key, list);
  if (list.some((x) => x.word === word)) continue;
  list.push({ word, text: `${word}${syllables}${entry === word ? '' : '+'}`, rank: rank.get(word) ?? 99 });
}

const out: Record<string, [string, string]> = {};
for (const [key, list] of [...groups].sort(([a], [b]) => (a < b ? -1 : 1))) {
  list.sort((a, b) => a.rank - b.rank || a.word.length - b.word.length || (a.word < b.word ? -1 : 1));
  const join = (common: boolean) => list.filter((x) => x.rank < 99 === common).map((x) => x.text).join(' ');
  out[key] = [join(true), join(false)];
}
const json = JSON.stringify(out);
writeFileSync('public/data/cmudict.json', json);
console.log(`${groups.size} rhyme sounds, ${(json.length / 1024).toFixed(0)} KB`);
