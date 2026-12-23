import { db, defaultSettings, ONE } from '../db/db';
import { attempt, type Result } from '../shared/result';
import type { Settings } from '../shared/schemas';

export async function get(): Promise<Settings> {
  return (await db.settings.get(ONE)) ?? defaultSettings();
}

export function update(patch: Partial<Omit<Settings, 'id' | 'created_at'>>): Promise<Result<Settings>> {
  return attempt(() =>
    db.transaction('rw', db.settings, async () => {
      const next = { ...(await get()), ...patch };
      await db.settings.put(next);
      return next;
    }),
  );
}
