import 'fake-indexeddb/auto';
import { readFile } from 'node:fs/promises';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { db } from './db/db';
import { loadSeed } from './db/seed';
import { setDictionaryLoader } from './engine/dictionary';

export const readData = async (file: string) => JSON.parse(await readFile(`public/data/${file}`, 'utf8'));

setDictionaryLoader(() => readData('cmudict.json'));

beforeEach(async () => {
  // LanguageTool and Datamuse are never called for real in unit tests.
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('no network in tests'); }));
  await db.delete();
  await db.open();
  await loadSeed(readData);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
