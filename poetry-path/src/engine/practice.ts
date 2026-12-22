import { db, fresh } from '../db/db';
import * as languagetool from '../services/languagetool';
import { MAX_SENTENCE } from '../shared/constants';
import { dayOf } from '../shared/dates';
import { attempt, fail, type Result } from '../shared/result';
import type { Sentence } from '../shared/schemas';
import { addAuto } from './mistakes';
import { settle } from './progress';
import { checkSentenceText, type RuleData } from './sentence';
import * as settings from './settings';

export async function ruleData(): Promise<RuleData> {
  const [map, rules, s] = await Promise.all([db.lt_rule_map.toArray(), db.grammar_rules.toArray(), settings.get()]);
  return { map, rules, ignored: s.ignored_rules };
}

/** Checks one sentence, then saves it and its mistakes. */
export async function checkSentence(wordId: string, input: string, now = new Date()): Promise<Result<Sentence>> {
  const text = input.trim();
  if (!text) return fail('empty', 'Write a sentence first.');
  if (text.length > MAX_SENTENCE) return fail('too_long', `Keep your sentence under ${MAX_SENTENCE} letters.`);
  const word = await db.words.get(wordId);
  if (!word) return fail('not_found', 'This word was not found.');

  const s = await settings.get();
  const lt = await languagetool.check(text, { language: s.lt_language, url: s.lt_url });
  const check_json = checkSentenceText(text, word, lt.ok ? lt.value : null, await ruleData());

  return attempt(async () => {
    const sentence: Sentence = { ...fresh(now), word_id: wordId, source: 'practice', text, check_json, meaning_ok: null };
    await db.sentences.add(sentence);
    await addAuto(check_json.mistakes, text, sentence.id, now);
    // A sentence counts for the day once the word is really in it.
    if (check_json.target_word.present) {
      await db.transaction('rw', [db.daily_sets, db.streaks, db.quizzes], async () => {
        const day = dayOf(now, s.timezone);
        const set = await db.daily_sets.where('date').equals(day).first();
        if (!set?.word_ids.includes(wordId) || set.written_ids.includes(wordId)) return;
        await db.daily_sets.put({ ...set, written_ids: [...set.written_ids, wordId] });
        await settle(day, now);
      });
    }
    return sentence;
  });
}

/** The learner's own tick: "My use matches" or "I need to fix it". */
export function setMeaningOk(sentenceId: string, meaningOk: boolean): Promise<Result<unknown>> {
  return attempt(() => db.sentences.update(sentenceId, { meaning_ok: meaningOk }));
}
