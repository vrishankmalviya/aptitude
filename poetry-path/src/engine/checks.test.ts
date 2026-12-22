import { describe, expect, test, vi } from 'vitest';
import { db } from '../db/db';
import { ist, mockLanguageTool, value } from '../test-tools';
import * as mistakes from './mistakes';
import * as practice from './practice';
import * as rules from './rules';
import { isRunOn } from './sentence';
import * as settings from './settings';
import { findWord } from './text';
import { getToday } from './today';

const NOW = ist('2027-01-04');
const check = async (word: string, text: string) => value(await practice.checkSentence(word, text, NOW)).check_json;

describe('F3 sentence checks', () => {
  test('AC-06: “grammer” is a spelling mistake with the app’s own rule', async () => {
    const lt = mockLanguageTool([{ wrong: 'grammer', id: 'MORFOLOGIK_RULE_EN_GB', fix: 'grammar' }]);
    const r = await check('serene', 'I want learn grammer');
    expect(r.mistakes[0]).toMatchObject({
      wrong: 'grammer', suggestions: ['grammar'], offset: 13, length: 7, source: 'languagetool',
      lt_rule_id: 'MORFOLOGIK_RULE_EN_GB', rule_id: 'spelling-grammar', rule: 'Grammar ends in -ar, not -er.', rule_hi: 'शब्द का अंत -ar से होता है।',
    });
    expect(r.mistakes[1]).toMatchObject({ rule_id: 'end-full-stop', source: 'app' });
    expect(lt.mock.calls[0]![0]).toBe('https://api.languagetool.org/v2/check');
    expect((lt.mock.calls[0]![1]!.body as URLSearchParams).get('language')).toBe('en-GB');
  });

  test('other spelling mistakes get the general spelling rule, and unknown codes keep their message', async () => {
    mockLanguageTool([{ wrong: 'lakke', id: 'MORFOLOGIK_RULE_EN_GB', fix: 'lake' }, { wrong: 'more', id: 'NEW_RULE', message: 'Too much.' }]);
    const r = await check('serene', 'The lakke is more serene.');
    expect(r.mistakes.map((m) => m.rule_id)).toEqual(['spelling', 'lt:NEW_RULE']);
    expect(r.mistakes[1]!.rule).toBe('Too much.');
  });

  test('AC-07: finds the word in its common forms only', async () => {
    mockLanguageTool();
    expect((await check('linger', 'I went home.')).target_word).toEqual({ word: 'linger', present: false });
    expect((await check('linger', 'The smell lingered.')).target_word.present).toBe(true);
    expect(findWord('Two memories stay.', 'memory')?.lower).toBe('memories');
    expect(findWord('He gazed up.', 'gaze')?.lower).toBe('gazed');
    expect(findWord('He is calmly here.', 'calm')).toBeUndefined();
    expect(findWord('A malingerer.', 'linger')).toBeUndefined();
  });

  test('AC-08: a correct sentence has no mistakes and at least one good note', async () => {
    mockLanguageTool();
    const r = await check('serene', 'The garden is serene.');
    expect(r.mistakes).toEqual([]);
    expect(r.good).toEqual(['You used “serene” in your sentence.', 'Starts with a capital letter.', 'Ends with a full stop.', 'No spelling mistakes.']);
    expect(r.model_sentence).toBe('The lake looked serene in the morning.');
  });

  test('AC-09: without LanguageTool the app checks still run', async () => {
    const r = await check('serene', 'the garden is serene');
    expect(r.grammar_checked).toBe(false);
    expect(r.mistakes.map((m) => m.rule_id)).toEqual(['capital-letter', 'end-full-stop']);
    expect(r.good).not.toContain('No spelling mistakes.');
    vi.stubGlobal('fetch', async () => new Response('busy', { status: 429 }));
    expect((await check('serene', 'It is serene.')).grammar_checked).toBe(false);
  });

  test('the same capital letter mistake is not shown twice', async () => {
    mockLanguageTool([{ wrong: 'the', id: 'UPPERCASE_SENTENCE_START', fix: 'The' }]);
    expect((await check('serene', 'the garden is serene.')).mistakes).toHaveLength(1);
  });

  test('run-on sentences', () => {
    expect(isRunOn('I ate and I ran and I slept and I woke.')).toBe(true);
    expect(isRunOn('I ate and I ran.')).toBe(false);
    expect(isRunOn(Array(31).fill('word').join(' '))).toBe(true);
    expect(isRunOn(Array(30).fill('word').join(' '))).toBe(false);
  });

  test('empty and long text is refused', async () => {
    expect(await practice.checkSentence('serene', '  ')).toMatchObject({ ok: false, error: { code: 'empty' } });
    expect(await practice.checkSentence('serene', 'a'.repeat(501))).toMatchObject({ ok: false, error: { code: 'too_long' } });
  });

  test('the sentence counts for the day only when it has the word', async () => {
    mockLanguageTool();
    await getToday(NOW);
    await check('serene', 'I went home.');
    expect((await getToday(NOW)).set!.written_ids).toEqual([]);
    await check('serene', 'It is serene.');
    expect((await getToday(NOW)).set!.written_ids).toEqual(['serene']);
  });

  test('the learner’s own tick is saved', async () => {
    mockLanguageTool();
    const s = value(await practice.checkSentence('serene', 'It is serene.', NOW));
    await practice.setMeaningOk(s.id, true);
    expect((await db.sentences.get(s.id))!.meaning_ok).toBe(true);
  });
});

describe('F4 mistake log', () => {
  const wrong = { wrong_text: 'You correct me', correct_text: 'Please correct me', rule_id: 'polite-request' };

  test('AC-10: a correction added by hand is logged and counted', async () => {
    expect(value(await mistakes.add({ ...wrong, note: 'from my teacher' }, NOW))).toMatchObject({ source: 'manual', note: 'from my teacher' });
    expect(await mistakes.summary()).toMatchObject([{ rule_id: 'polite-request', count: 1 }]);
    expect((await mistakes.add({ ...wrong, correct_text: '' })).ok).toBe(false);
  });

  test('checking the same text twice in a day counts once', async () => {
    await check('serene', 'the garden is serene.');
    await check('serene', 'the garden is serene.');
    expect((await mistakes.summary())[0]).toMatchObject({ rule_id: 'capital-letter', count: 1 });
    await practice.checkSentence('serene', 'the garden is serene.', ist('2027-01-05'));
    expect((await mistakes.summary())[0]).toMatchObject({ rule_id: 'capital-letter', count: 2 });
  });

  test('the summary is sorted by count and can be limited to a week', async () => {
    await mistakes.add({ ...wrong, rule_id: 'a-an' }, NOW);
    await mistakes.add(wrong, NOW);
    await mistakes.add(wrong, ist('2027-01-12'));
    expect((await mistakes.summary()).map((x) => [x.rule_id, x.count])).toEqual([['polite-request', 2], ['a-an', 1]]);
    expect((await mistakes.summary({ from: '2027-01-11', to: '2027-01-17' })).map((x) => x.rule_id)).toEqual(['polite-request']);
  });

  test('“Ignore this” hides one spelling, not all spelling', async () => {
    mockLanguageTool([{ wrong: 'Bhopal', id: 'MORFOLOGIK_RULE_EN_GB' }, { wrong: 'lakke', id: 'MORFOLOGIK_RULE_EN_GB' }]);
    const before = await check('serene', 'Bhopal has a serene lakke.');
    expect(before.mistakes).toHaveLength(2);
    value(await mistakes.ignore(before.mistakes[0]!));
    expect((await settings.get()).ignored_rules).toEqual(['MORFOLOGIK_RULE_EN_GB:bhopal']);
    expect((await check('serene', 'Bhopal has a serene lakke.')).mistakes.map((m) => m.wrong)).toEqual(['lakke']);
    expect((await mistakes.summary())[0]!.count).toBe(1);
  });

  test('new rules can be created', async () => {
    const a = value(await rules.create({ title: 'Say “good at”', explanation_en: 'Use “at” after good.' }));
    const b = value(await rules.create({ title: 'Say “good at”', explanation_en: 'Again.' }));
    expect([a.rule_id, b.rule_id]).toEqual(['my-say-good-at', 'my-say-good-at-2']);
    expect((await rules.get(a.rule_id))!.origin).toBe('user');
    expect(await rules.list()).toHaveLength(18);
  });
});
