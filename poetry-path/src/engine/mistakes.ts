import { bury } from './merge';
import { db, fresh } from '../db/db';
import { dayOf } from '../shared/dates';
import { attempt, fail, type Result } from '../shared/result';
import type { Mistake, MistakeItem } from '../shared/schemas';
import { ignoreCode } from './sentence';
import * as settings from './settings';

type NewMistake = Pick<Mistake, 'wrong_text' | 'correct_text' | 'rule_id'> & { note?: string };

/** Adds a correction by hand, for example from a teacher or a book. */
export async function add(m: NewMistake, now = new Date()): Promise<Result<Mistake>> {
  if (!m.wrong_text.trim() || !m.correct_text.trim() || !m.rule_id) {
    return fail('empty', 'Fill in what you wrote, the correct version and a rule.');
  }
  return attempt(async () => {
    const record: Mistake = {
      ...fresh(now), source: 'manual', rule_id: m.rule_id, wrong_text: m.wrong_text.trim(), correct_text: m.correct_text.trim(), note: m.note?.trim() ?? '',
    };
    await db.mistakes.add(record);
    return record;
  });
}

/** What to store for a mistake. A missing full stop has no wrong word, so keep the end of the text. */
function logged(item: MistakeItem, text: string): NewMistake {
  const note = item.rule;
  if (item.rule_id === 'end-full-stop' && !item.wrong) {
    const end = text.trim().split(/\s+/).slice(-3).join(' ');
    return { rule_id: item.rule_id, wrong_text: end, correct_text: `${end}.`, note };
  }
  return { rule_id: item.rule_id, wrong_text: item.wrong, correct_text: item.suggestions[0] ?? '', note };
}

/** Saves the mistakes a check found. Checking the same text again on the same day does not count twice. */
export async function addAuto(items: MistakeItem[], text: string, sentenceId?: string, now = new Date()): Promise<void> {
  const { timezone } = await settings.get();
  const day = dayOf(now, timezone);
  await db.transaction('rw', db.mistakes, async () => {
    for (const item of items) {
      const m = logged(item, text);
      const same = await db.mistakes.where('rule_id').equals(m.rule_id)
        .filter((x) => x.source === 'auto' && x.wrong_text === m.wrong_text && dayOf(new Date(x.created_at), timezone) === day).first();
      if (!same) await db.mistakes.add({ ...fresh(now), source: 'auto', ...m, note: m.note ?? '', ...(sentenceId && { sentence_id: sentenceId }) });
    }
  });
}

/** "Ignore this": stops showing a LanguageTool rule (or one spelling) and removes it from the log. */
export async function ignore(item: MistakeItem): Promise<Result<unknown>> {
  if (!item.lt_rule_id) return fail('not_found', 'This check cannot be ignored.');
  const code = ignoreCode(item.lt_rule_id, item.wrong);
  const { ignored_rules } = await settings.get();
  const saved = await settings.update({ ignored_rules: [...new Set([...ignored_rules, code])] });
  if (!saved.ok) return saved;
  return attempt(() => db.transaction('rw', [db.mistakes, db.tombstones], async () => {
    const ids = await db.mistakes.where('rule_id').equals(item.rule_id).filter((m) => m.source === 'auto' && m.wrong_text === item.wrong).primaryKeys();
    await db.mistakes.bulkDelete(ids);
    await bury(ids);
  }));
}

export interface RuleCount { rule_id: string; count: number; last: Mistake }

/** Rules sorted by how often each was broken. Days are included at both ends. */
export async function summary(range: { from?: string; to?: string } = {}): Promise<RuleCount[]> {
  const { timezone } = await settings.get();
  const counts = new Map<string, RuleCount>();
  for (const m of await db.mistakes.orderBy('created_at').toArray()) {
    const day = dayOf(new Date(m.created_at), timezone);
    if ((range.from && day < range.from) || (range.to && day > range.to)) continue;
    counts.set(m.rule_id, { rule_id: m.rule_id, count: (counts.get(m.rule_id)?.count ?? 0) + 1, last: m });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || b.last.created_at.localeCompare(a.last.created_at));
}
