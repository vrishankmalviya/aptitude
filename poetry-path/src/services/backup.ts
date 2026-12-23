import { db, markMerge, ONE } from '../db/db';
import { config } from '../shared/config';
import { dayOf } from '../shared/dates';
import { attempt, fail, type Result } from '../shared/result';
import { BackupSchema, type Backup } from '../shared/schemas';
import * as settings from '../engine/settings';

const FULL = ['settings', 'daily_sets', 'user_words', 'sentences', 'mistakes', 'quizzes', 'pronunciation_attempts', 'lesson_progress', 'poems', 'poem_versions', 'streaks'] as const;
const stores = () => [...FULL.map((name) => db.table(name)), db.grammar_rules, db.tombstones, db.sync];

/** Everything except the seed data, as one JSON file. */
export function exportAll(now = new Date()): Promise<Result<{ filename: string; json: string }>> {
  return attempt(async () => {
    const { timezone } = await settings.get();
    const data = await db.transaction('r', stores(), async () => {
      const out: Record<string, unknown> = {};
      for (const name of FULL) out[name] = await db.table(name).toArray();
      out.grammar_rules = await db.grammar_rules.where('origin').equals('user').toArray();
      return out;
    });
    const file = BackupSchema.parse({ app: 'poetry-path', format_version: 1, exported_at: now.toISOString(), data });
    await settings.update({ last_export_at: now.toISOString() });
    return { filename: `poetry-path-backup-${dayOf(now, timezone)}.json`, json: JSON.stringify(file, null, 1) };
  });
}

/** Replaces all user data with the file's. Nothing changes if the file is not valid. */
export async function importAll(file: Pick<Blob, 'text'>): Promise<Result<{ words: number; poems: number }>> {
  let backup: Backup;
  try {
    backup = BackupSchema.parse(JSON.parse(await file.text()));
  } catch {
    return fail('invalid_backup', 'This is not a Poetry Path backup file. Nothing was changed.');
  }
  return attempt(() =>
    db.transaction('rw', stores(), async (tx) => {
      markMerge(tx);
      for (const name of FULL) {
        if (name === 'settings' && !backup.data.settings.length) continue;
        await db.table(name).clear();
        await db.table(name).bulkAdd(backup.data[name]);
      }
      await db.grammar_rules.where('origin').equals('user').delete();
      await db.grammar_rules.bulkPut(backup.data.grammar_rules);
      // The seed data belongs to this app version, not to the file.
      await db.settings.update(ONE, { seed_version: config.seedVersion });
      // With sync on, the file also replaces what the other devices have.
      await db.tombstones.clear();
      await db.sync.update(ONE, { reset_at: new Date().toISOString() });
      return { words: backup.data.user_words.length, poems: backup.data.poems.length };
    }),
  );
}
