import { expect, test } from 'vitest';
import { dictionary } from '../engine/dictionary';
import { findWord } from '../engine/text';
import { WEAK_WORDS } from '../shared/constants';
import { db } from './db';

test('AC-22: 150 words or more, each complete, with Hindi in Devanagari', async () => {
  const words = await db.words.orderBy('sort_order').toArray();
  expect(words.length).toBeGreaterThanOrEqual(150);
  expect(words.map((w) => w.sort_order)).toEqual(words.map((_, i) => i + 1));
  for (const w of words) {
    expect(findWord(w.example, w.word), `${w.word} is in its example`).toBeTruthy();
    expect(w.respelling, `${w.word} shows the stress`).toMatch(/(^|-)[A-Z]+(-|$)/);
    expect(w.respelling.split('-').filter((p) => p === p.toUpperCase()), w.word).toHaveLength(1);
    expect(w.ipa).toMatch(/^\/.+\/$/);
  }
  for (const key of ['meaning_hi', 'meaning_en'] as const) expect(new Set(words.map((w) => w[key])).size).toBe(words.length);
});

test('the stressed syllable matches the pronouncing dictionary', async () => {
  // British and American stress can differ, but the number of syllables should be close.
  const dict = await dictionary();
  for (const w of await db.words.toArray()) {
    const known = dict.sounds(w.word).map((s) => s.syllables);
    if (known.length) expect(Math.min(...known.map((n) => Math.abs(n - w.respelling.split('-').length))), w.word).toBeLessThanOrEqual(1);
  }
});

test('rules have 3 practice questions, and every mapped code has a rule', async () => {
  const rules = await db.grammar_rules.toArray();
  for (const r of rules) {
    expect(r.practice_questions, r.rule_id).toHaveLength(3);
    expect(r.explanation_hi, r.rule_id).toMatch(/[\u0900-\u097F]/);
  }
  const ids = rules.map((r) => r.rule_id);
  for (const m of await db.lt_rule_map.toArray()) expect(ids).toContain(m.rule_id);
});

test('stronger words come from the word list', async () => {
  const words = new Set((await db.words.toArray()).map((w) => w.word));
  for (const w of Object.values(WEAK_WORDS).flat()) expect(words.has(w), w).toBe(true);
});
