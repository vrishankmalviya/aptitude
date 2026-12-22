import { describe, expect, test, vi } from 'vitest';
import { db } from '../db/db';
import { ist, mockLanguageTool, value } from '../test-tools';
import * as lessons from './lessons';
import * as poems from './poems';
import * as pronunciation from './pronunciation';
import * as rhymes from './rhymes';
import * as syllables from './syllables';
import { getToday, newUserWord } from './today';

const EXAMPLE = 'The morning sun is soft and gold,\nIt warms the hands that felt the cold.\nA sparrow sings outside my door,\nAs if it’s never sung before.';
const NOW = ist('2027-01-04');

async function checked(text: string) {
  const p = value(await poems.create('', NOW));
  await poems.save(p.id, text);
  return value(await poems.check(p.id, {}, NOW)).checks_json;
}

describe('F7 helpers', () => {
  test('AC-15: “night” rhymes with “light” offline, learned words first', async () => {
    await db.user_words.add(newUserWord('delight', '2027-01-05', NOW));
    const r = value(await rhymes.find('night'));
    expect(r.learned).toEqual(['delight']);
    expect(r.others).toContain('light');
    expect(r.others).not.toContain('night');
    expect(fetch).not.toHaveBeenCalled();
  });

  test('unknown words ask Datamuse, and say so when it cannot be reached', async () => {
    expect((await rhymes.find('zzyzxq')).ok).toBe(false);
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify([{ word: 'fizzy' }])));
    expect(value(await rhymes.find('zzyzxq')).others).toEqual(['fizzy']);
  });

  test('syllables, with a guess for unknown words', async () => {
    expect(await syllables.count('The morning sun is soft and gold,')).toBe(8);
    expect(syllables.guess('chaiwala')).toBe(3);
    expect(syllables.guess('gulmohar')).toBe(3);
    expect(syllables.guess('rhyme')).toBe(1);
  });

  test('rhyme schemes', async () => {
    expect(await rhymes.scheme(['the night', 'a door', 'the light', 'before'])).toBe('ABAB');
    expect(await rhymes.scheme(['gulmohar', 'tree', 'manohar'])).toBe('ABA');
  });
});

describe('F8 poem checks', () => {
  test('AC-16: the example poem is AABB with a syllable count for each line', async () => {
    const lt = mockLanguageTool();
    const c = await checked(EXAMPLE);
    expect(c.rhyme_scheme).toBe('AABB');
    expect(c.lines).toMatchObject([
      { line: 1, last_word: 'gold', rhyme_sound: 'OW1 L D', syllables: 8 }, { line: 2, last_word: 'cold', rhyme_sound: 'OW1 L D', syllables: 8 },
      { line: 3, last_word: 'door', syllables: 8 }, { line: 4, last_word: 'before', syllables: 8 },
    ]);
    expect(c.long_or_short_lines).toEqual([]);
    expect((lt.mock.calls[0]![1]!.body as URLSearchParams).get('disabledRules')).toContain('UPPERCASE_SENTENCE_START');
  });

  test('AC-17: weak words get options from the learner’s words', async () => {
    await getToday(NOW);
    const c = await checked('A very nice lake');
    expect(c.weak_words).toEqual([
      { line: 1, word: 'very', options: ['serene', 'gentle'] }, { line: 1, word: 'nice', options: ['serene', 'gentle'] },
    ]);
  });

  test('marks repeated words, uneven lines and words used, and maps grammar to a line', async () => {
    await getToday(NOW);
    mockLanguageTool([{ wrong: 'skyy', id: 'MORFOLOGIK_RULE_EN_GB', fix: 'sky' }]);
    const c = await checked('The sun, the sun, the sun\nwhispers up\n\nin the skyy tonight my love');
    expect(c.repeated_words).toEqual(['sun']);
    expect(c.learned_words_used).toEqual(['whisper']);
    expect(c.grammar).toMatchObject([{ line: 3, wrong: 'skyy', rule_id: 'spelling' }]);
    expect((await checked('a\na\none two three four five six')).long_or_short_lines).toEqual([3]);
  });

  test('works offline and says that grammar was not checked', async () => {
    expect((await checked('A bird')).grammar_checked).toBe(false);
  });
});

describe('F9 my poems', () => {
  test('AC-18: every check saves a new version', async () => {
    const p = value(await poems.create('A prompt', NOW));
    await poems.save(p.id, 'One line');
    value(await poems.check(p.id, { moment: true }, NOW));
    await poems.save(p.id, 'One line\nTwo lines');
    value(await poems.check(p.id, {}, NOW));
    const all = await poems.versions(p.id);
    expect(all.map((v) => [v.version_no, v.text])).toEqual([[1, 'One line'], [2, 'One line\nTwo lines']]);
    expect(all[0]!.checklist_json).toEqual({ moment: true });
    expect(await poems.list()).toMatchObject([{ versions: 2, poem: { current_version_id: all[1]!.id } }]);
    expect(poems.titleOf({ title: '', draft: '\nThe sun,\nthe sky' })).toBe('The sun');
    value(await poems.remove(p.id));
    expect(await db.poem_versions.count()).toBe(0);
  });

  test('an empty or very long poem is refused', async () => {
    const p = value(await poems.create());
    expect(await poems.check(p.id, {})).toMatchObject({ ok: false, error: { code: 'empty' } });
    expect(await poems.save(p.id, 'a'.repeat(2001))).toMatchObject({ ok: false, error: { code: 'too_long' } });
  });
});

describe('F6 lessons', () => {
  test('AC-14: six lessons in order; completing one saves the answer and opens the next', async () => {
    const before = await lessons.list();
    expect(before.map((l) => [l.lesson.number, l.open])).toEqual([[1, true], [2, false], [3, false], [4, false], [5, false], [6, false]]);
    value(await lessons.complete('lesson-1', 'my answer'));
    const after = await lessons.list();
    expect(after[0]!.progress!.exercise_answer).toBe('my answer');
    expect(after[1]!.open).toBe(true);
  });

  test('exercise answers are checked', async () => {
    const ex = (await lessons.list()).map((l) => l.lesson.exercise_json);
    expect(lessons.exerciseHint(ex[0]!, 'The rain came softly in the night\nand washed the dust\nfrom every leaf')).toBeNull();
    expect(lessons.exerciseHint(ex[0]!, 'The rain came softly')).toMatch(/Keep all the words/);
    expect(lessons.exerciseHint(ex[1]!, '4')).toBeNull();
    expect(lessons.exerciseHint(ex[2]!, 'light')).toBeNull();
    expect(lessons.exerciseHint(ex[2]!, 'next')).not.toBeNull();
    expect(lessons.exerciseHint(ex[3]!, '4')).toBeNull();
    expect(lessons.exerciseHint(ex[3]!, '7')).toMatch(/7 times/);
    expect(lessons.exerciseHint(ex[4]!, 'I was so sad that day')).toMatch(/sad/);
    expect(lessons.exerciseHint(ex[4]!, 'The tea went cold in my hands')).toBeNull();
    expect(lessons.exerciseHint(ex[5]!, 'one\ntwo')).toMatch(/2 of 4/);
  });
});

describe('F2 pronunciation', () => {
  test('AC-05: the word scores good and a different word scores retry', async () => {
    expect(value(await pronunciation.score('whisper', 'whisper'))).toMatchObject({ score: 'good', heard_text: 'whisper' });
    expect(pronunciation.scoreHeard('whisper', 'Whisper.')).toBe('good');
    expect(pronunciation.scoreHeard('whisper', 'whiskers')).toBe('almost');
    expect(pronunciation.scoreHeard('whisper', 'elephant')).toBe('retry');
    expect(pronunciation.scoreHeard('dew', '')).toBe('retry');
    value(await pronunciation.score('serene', 'elephant', new Date(Date.now() + 5)));
    expect(await pronunciation.practiceAgain()).toEqual(['serene']);
  });

  test('tips for Hindi speakers', () => {
    expect(pronunciation.tipsFor({ word: 'whisper', respelling: 'WIS-per' })[0]).toMatch(/sounds like “w”/);
    expect(pronunciation.tipsFor({ word: 'velvet', respelling: 'VEL-vit' })[0]).toMatch(/top teeth/);
    expect(pronunciation.tipsFor({ word: 'serene', respelling: 'suh-REEN' })).toEqual(['Say “REEN” louder and longer than the rest.']);
  });
});
