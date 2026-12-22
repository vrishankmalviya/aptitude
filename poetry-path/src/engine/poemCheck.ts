/* The rule-based poem check. It measures the poem; the learner judges it. */
import { COMMON_WORDS, LINE_SPREAD, REPEAT_LIMIT, WEAK_WORDS } from '../shared/constants';
import type { LtMatch, PoemCheck, Word } from '../shared/schemas';
import type { Dictionary } from './dictionary';
import { lastWord, schemeOf } from './rhymes';
import { mapMatches, type RuleData } from './sentence';
import { lineSyllables } from './syllables';
import { formsOf, poemLines, tokens } from './text';

/** LanguageTool rules about sentence starts and ends. Poem lines often do not follow them. */
export const POEM_DISABLED_RULES = ['UPPERCASE_SENTENCE_START', 'PUNCTUATION_PARAGRAPH_END'];

export const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b), mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
};

/** Up to 3 stronger words the learner has already met: close in meaning first, then other describing words. */
export function strongerWords(weak: string, mine: Word[]): string[] {
  const known = new Set(mine.map((w) => w.word));
  const close = (WEAK_WORDS[weak] ?? []).filter((w) => known.has(w));
  const kind = weak === 'thing' ? 'noun' : 'adjective';
  const rest = mine.filter((w) => w.part_of_speech === kind && !close.includes(w.word)).map((w) => w.word);
  return [...close, ...rest].slice(0, 3);
}

/** Words of the learner's list that appear in the text. */
export function wordsUsed(text: string, mine: Word[]): string[] {
  const inText = new Set(tokens(text).map((t) => t.lower));
  return mine.filter((w) => [...formsOf(w.word)].some((f) => inText.has(f))).map((w) => w.word);
}

export function checkPoemText(text: string, dict: Dictionary, mine: Word[], matches: LtMatch[] | null, data: RuleData): PoemCheck {
  const lines = poemLines(text);
  const measured = lines.map((l) => {
    const last_word = lastWord(l.text);
    return { line: l.line, last_word, rhyme_sound: dict.sounds(last_word)[0]?.rhyme ?? '', syllables: lineSyllables(dict, l.text) };
  });
  const mid = median(measured.map((l) => l.syllables));

  const counts = new Map<string, number>();
  for (const t of tokens(text)) counts.set(t.lower, (counts.get(t.lower) ?? 0) + 1);

  return {
    rhyme_scheme: schemeOf(dict, lines.map((l) => l.text)),
    lines: measured,
    long_or_short_lines: measured.filter((l) => Math.abs(l.syllables - mid) > LINE_SPREAD).map((l) => l.line),
    weak_words: lines.flatMap((l) =>
      tokens(l.text)
        .map((t) => (t.lower === 'things' ? 'thing' : t.lower))
        .filter((w) => Object.hasOwn(WEAK_WORDS, w))
        .map((word) => ({ line: l.line, word, options: strongerWords(word, mine) }))),
    repeated_words: [...counts].filter(([w, n]) => n >= REPEAT_LIMIT && !COMMON_WORDS.has(w)).map(([w]) => w),
    learned_words_used: wordsUsed(text, mine),
    grammar: matches ? mapMatches(text, matches, data).map((m) => ({ ...m, line: lines.findLast((l) => l.offset <= (m.offset ?? 0))?.line ?? 1 })) : [],
    grammar_checked: matches !== null,
  };
}
