import { z, type ZodType } from 'zod';
import { config } from '../shared/config';
import { GrammarRuleSchema, LtRuleMapSchema, PoemLessonSchema, WordSchema } from '../shared/schemas';
import { db, defaultSettings, ONE } from './db';

export type ReadJson = (file: string) => Promise<unknown>;

const fetchJson: ReadJson = async (file) => {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return res.json();
};

/** Fills the seed stores on first run and when the seed version changes. User data is never touched. */
export async function loadSeed(read: ReadJson = fetchJson): Promise<void> {
  const settings = await db.settings.get(ONE);
  if (settings?.seed_version === config.seedVersion && (await db.words.count()) > 0) return;

  const list = async <T>(file: string, schema: ZodType<T>) => z.array(schema).parse(await read(file));
  const [words, rules, map, lessons] = await Promise.all([
    list('words.json', WordSchema),
    list('grammar_rules.json', GrammarRuleSchema),
    list('lt_rule_map.json', LtRuleMapSchema),
    list('poem_lessons.json', PoemLessonSchema),
  ]);

  await db.transaction('rw', [db.settings, db.words, db.grammar_rules, db.lt_rule_map, db.poem_lessons], async () => {
    await db.words.clear();
    await db.words.bulkPut(words);
    await db.grammar_rules.where('origin').equals('seed').delete();
    await db.grammar_rules.bulkPut(rules);
    await db.lt_rule_map.clear();
    await db.lt_rule_map.bulkPut(map);
    await db.poem_lessons.clear();
    await db.poem_lessons.bulkPut(lessons);
    const current = (await db.settings.get(ONE)) ?? defaultSettings();
    await db.settings.put({ ...current, seed_version: config.seedVersion });
  });
}
