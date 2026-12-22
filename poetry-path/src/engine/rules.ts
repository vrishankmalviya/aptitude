import { db } from '../db/db';
import { attempt, fail, type Result } from '../shared/result';
import type { GrammarRule } from '../shared/schemas';

export const list = () => db.grammar_rules.toCollection().sortBy('title');
export const get = (ruleId: string) => db.grammar_rules.get(ruleId);

export async function create(rule: { title: string; explanation_en: string; explanation_hi?: string; example?: string }): Promise<Result<GrammarRule>> {
  const title = rule.title.trim();
  if (!title || !rule.explanation_en.trim()) return fail('empty', 'Write a name and a short rule.');
  return attempt(() =>
    db.transaction('rw', db.grammar_rules, async () => {
      const slug = title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'rule';
      let rule_id = `my-${slug}`;
      for (let n = 2; await db.grammar_rules.get(rule_id); n++) rule_id = `my-${slug}-${n}`;
      const record: GrammarRule = {
        rule_id, title, explanation_en: rule.explanation_en.trim(), example: rule.example?.trim() ?? '', practice_questions: [], origin: 'user',
        ...(rule.explanation_hi?.trim() && { explanation_hi: rule.explanation_hi.trim() }),
      };
      await db.grammar_rules.add(record);
      return record;
    }),
  );
}
