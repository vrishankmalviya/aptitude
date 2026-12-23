/* The rule-based sentence check. The same text always gives the same result. */
import { RUN_ON_ANDS, RUN_ON_WORDS } from '../shared/constants';
import type { GrammarRule, LtMatch, LtRuleMap, MistakeItem, SentenceCheck, Word } from '../shared/schemas';
import { findWord, tokens } from './text';

const isSpelling = (code: string) => code.startsWith('MORFOLOGIK_RULE');

/** Ignoring a spelling mistake ignores that word only, not all spelling. */
export const ignoreCode = (code: string, wrong: string) => (isSpelling(code) ? `${code}:${wrong.toLowerCase()}` : code);

export interface RuleData { map: LtRuleMap[]; rules: GrammarRule[]; ignored: string[] }

/** Turns LanguageTool matches into the app's format, with the app's own rules where one fits. */
export function mapMatches(text: string, matches: LtMatch[], { map, rules, ignored }: RuleData): MistakeItem[] {
  const codes = new Map(map.map((m) => [m.lt_rule_id, m.rule_id]));
  return matches.flatMap((m) => {
    const wrong = text.slice(m.offset, m.offset + m.length);
    const code = m.rule.id;
    if (ignored.includes(ignoreCode(code, wrong))) return [];
    const rule = rules.find((r) => r.rule_id === (codes.get(`${code}:${wrong.toLowerCase()}`) ?? codes.get(code)));
    return [{
      wrong, suggestions: m.replacements.slice(0, 3).map((r) => r.value), offset: m.offset, length: m.length, source: 'languagetool' as const, lt_rule_id: code,
      // A code with no rule of ours keeps LanguageTool's own message.
      rule_id: rule?.rule_id ?? `lt:${code}`, rule: rule?.explanation_en ?? m.message, ...(rule?.explanation_hi && { rule_hi: rule.explanation_hi }),
    }];
  });
}

function appItem(rules: GrammarRule[], rule_id: string, rest: Pick<MistakeItem, 'wrong' | 'suggestions' | 'offset' | 'length'>): MistakeItem {
  const rule = rules.find((r) => r.rule_id === rule_id);
  return { ...rest, source: 'app', rule_id, rule: rule?.explanation_en ?? '', ...(rule?.explanation_hi && { rule_hi: rule.explanation_hi }) };
}

export function isRunOn(sentence: string): boolean {
  const words = tokens(sentence);
  return words.length > RUN_ON_WORDS || words.filter((w) => w.lower === 'and').length >= RUN_ON_ANDS;
}

/** Pass matches as null when LanguageTool could not be reached. */
export function checkSentenceText(text: string, word: Pick<Word, 'word' | 'example'>, matches: LtMatch[] | null, data: RuleData): SentenceCheck {
  const mistakes: MistakeItem[] = [];
  const good: string[] = [];
  const found = findWord(text, word.word);
  if (found) good.push(`You used “${found.lower}” in your sentence.`);

  const first = tokens(text)[0];
  if (first && first.text[0] !== first.text[0]!.toUpperCase()) {
    mistakes.push(appItem(data.rules, 'capital-letter', {
      wrong: first.text, suggestions: [first.text[0]!.toUpperCase() + first.text.slice(1)], offset: first.offset, length: first.text.length,
    }));
  } else if (first) good.push('Starts with a capital letter.');

  if (/[.!?…]["'”’)]*$/.test(text.trim())) good.push('Ends with a full stop.');
  else mistakes.push(appItem(data.rules, 'end-full-stop', { wrong: '', suggestions: ['Add a full stop at the end.'] }));

  for (const part of text.split(/(?<=[.!?…])\s+/)) {
    if (isRunOn(part)) {
      mistakes.push(appItem(data.rules, 'run-on-sentence', {
        wrong: part, suggestions: ['Split this into two or three sentences.'], offset: text.indexOf(part), length: part.length,
      }));
    }
  }

  if (matches) {
    const items = mapMatches(text, matches, data)
      // The app already reported these two itself.
      .filter((m) => !mistakes.some((x) => x.rule_id === m.rule_id && (m.rule_id === 'end-full-stop' || (m.rule_id === 'capital-letter' && x.offset === m.offset))));
    mistakes.push(...items);
    if (!items.some((m) => m.lt_rule_id && isSpelling(m.lt_rule_id))) good.push('No spelling mistakes.');
  }
  mistakes.sort((a, b) => (a.offset ?? Infinity) - (b.offset ?? Infinity) || 0);
  return {
    text, target_word: { word: word.word, present: !!found }, mistakes, good, model_sentence: word.example, grammar_checked: matches !== null,
  };
}
