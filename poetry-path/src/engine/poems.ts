import { db, fresh } from '../db/db';
import * as languagetool from '../services/languagetool';
import { MAX_POEM } from '../shared/constants';
import { attempt, fail, type Result } from '../shared/result';
import type { Poem, PoemVersion, Word } from '../shared/schemas';
import { dictionary } from './dictionary';
import { bury } from './merge';
import { addAuto } from './mistakes';
import { checkPoemText, POEM_DISABLED_RULES } from './poemCheck';
import { ruleData } from './practice';
import * as settings from './settings';

export function create(prompt = '', now = new Date()): Promise<Result<Poem>> {
  return attempt(async () => {
    const poem: Poem = { ...fresh(now), title: '', prompt, draft: '', current_version_id: null, updated_at: now.toISOString() };
    await db.poems.add(poem);
    return poem;
  });
}

/** Autosaves the draft. */
export async function save(id: string, text: string, title?: string, now = new Date()): Promise<Result<unknown>> {
  if (text.length > MAX_POEM) return fail('too_long', `Keep your poem under ${MAX_POEM} letters.`);
  return attempt(() => db.poems.update(id, { draft: text, updated_at: now.toISOString(), ...(title !== undefined && { title }) }));
}

/** The words the learner has met, for highlights and stronger options. */
export async function myWords(): Promise<Word[]> {
  const mine = new Set((await db.user_words.toArray()).map((w) => w.word_id));
  return (await db.words.orderBy('sort_order').toArray()).filter((w) => mine.has(w.id));
}

/** Checks the draft and saves it as a new version. */
export async function check(id: string, checklist: Record<string, boolean>, now = new Date()): Promise<Result<PoemVersion>> {
  const poem = await db.poems.get(id);
  if (!poem) return fail('not_found', 'This poem was not found.');
  if (!poem.draft.trim()) return fail('empty', 'Write a line first.');
  const s = await settings.get();
  const text = poem.draft;
  return attempt(async () => {
    const [dict, mine, data] = await Promise.all([dictionary(), myWords(), ruleData()]);
    // One request for the whole poem: the free server limits how many you may send.
    const lt = await languagetool.check(text, { language: s.lt_language, url: s.lt_url, disabledRules: POEM_DISABLED_RULES });
    const checks_json = checkPoemText(text, dict, mine, lt.ok ? lt.value : null, data);
    const version = await db.transaction('rw', [db.poems, db.poem_versions], async () => {
      const last = await db.poem_versions.where('poem_id').equals(id).count();
      const v: PoemVersion = {
        ...fresh(now), poem_id: id, version_no: last + 1, text, checks_json, checklist_json: checklist, words_used: checks_json.learned_words_used,
      };
      await db.poem_versions.add(v);
      await db.poems.update(id, { current_version_id: v.id });
      return v;
    });
    await addAuto(checks_json.grammar, text, undefined, now);
    return version;
  });
}

export const versions = (id: string) => db.poem_versions.where('poem_id').equals(id).sortBy('version_no');

export const titleOf = (poem: Pick<Poem, 'title' | 'draft'>) =>
  poem.title.trim() || poem.draft.split('\n').find((l) => l.trim())?.trim().replace(/[,.;:]$/, '') || 'New poem';

export async function list(): Promise<{ poem: Poem; versions: number; words: string[] }[]> {
  const poems = await db.poems.orderBy('updated_at').reverse().toArray();
  return Promise.all(poems.map(async (poem) => {
    const all = await versions(poem.id);
    return { poem, versions: all.length, words: all.at(-1)?.words_used ?? [] };
  }));
}

export function remove(id: string): Promise<Result<void>> {
  return attempt(() => db.transaction('rw', [db.poems, db.poem_versions, db.tombstones], async () => {
    await db.poem_versions.where('poem_id').equals(id).delete();
    await db.poems.delete(id);
    await bury([id]);
  }));
}
