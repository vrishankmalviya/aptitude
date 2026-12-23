import type { GrammarRule, Mistake, Question, Word } from '../shared/schemas';
import { seeded, shuffle } from './random';
import { findWord } from './text';

export type WordQuestionType = 'meaning_to_word' | 'word_to_meaning' | 'fill_blank' | 'listen';

export const wordTypes = (canListen: boolean): WordQuestionType[] =>
  canListen ? ['meaning_to_word', 'word_to_meaning', 'fill_blank', 'listen'] : ['meaning_to_word', 'word_to_meaning', 'fill_blank'];

export function wordQuestion(word: Word, type: WordQuestionType, pool: Word[], seed: string, hindi = true): Question {
  const random = seeded(`${seed}:${word.id}:${type}`);
  const others = shuffle(pool.filter((w) => w.id !== word.id), random);
  // Words of the same kind make better wrong answers.
  others.sort((a, b) => Number(b.part_of_speech === word.part_of_speech) - Number(a.part_of_speech === word.part_of_speech));
  const wrong = others.slice(0, 3);
  const meaning = (w: Word) => (hindi ? w.meaning_hi : w.meaning_en);
  const options = (show: (w: Word) => string) => shuffle([word, ...wrong].map(show), random);
  const base = { id: `${word.id}:${type}`, type, word_id: word.id };
  switch (type) {
    case 'word_to_meaning':
      return { ...base, prompt: word.word, options: options(meaning), answer: meaning(word) };
    case 'fill_blank': {
      const hit = findWord(word.example, word.word);
      const prompt = hit ? `${word.example.slice(0, hit.offset)}_____${word.example.slice(hit.offset + hit.text.length)}` : word.meaning_en;
      return { ...base, prompt, options: options((w) => w.word), answer: word.word };
    }
    case 'listen':
      return { ...base, prompt: word.word, options: options((w) => w.word), answer: word.word };
    default:
      return { ...base, prompt: word.meaning_en, options: options((w) => w.word), answer: word.word };
  }
}

/** Practice questions for a rule. A rule without its own questions uses the learner's logged mistakes. */
export function ruleQuestions(ruleId: string, rule: GrammarRule | undefined, logged: Mistake[], seed: string): Question[] {
  const random = seeded(`${seed}:${ruleId}`);
  const own = shuffle(rule?.practice_questions ?? [], random).map((q) => ({ prompt: q.question, options: shuffle(q.options, random), answer: q.answer }));
  const used = new Set<string>();
  const fromLog = logged.flatMap((m) => {
    if (!m.wrong_text || !m.correct_text || m.wrong_text === m.correct_text || used.has(m.wrong_text)) return [];
    used.add(m.wrong_text);
    return [{ prompt: 'Which one is right?', options: shuffle([m.wrong_text, m.correct_text], random), answer: m.correct_text }];
  });
  return [...own, ...fromLog].map((q, i) => ({ ...q, id: `rule:${ruleId}:${i}`, type: 'rule' as const, rule_id: ruleId }));
}
