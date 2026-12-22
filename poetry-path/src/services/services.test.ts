import { describe, expect, test, vi } from 'vitest';
import { db } from '../db/db';
import * as mistakes from '../engine/mistakes';
import * as poems from '../engine/poems';
import * as rules from '../engine/rules';
import * as settings from '../engine/settings';
import { finishDay, ist, value } from '../test-tools';
import * as backup from './backup';
import { reminderIcs } from './calendar';
import { pickVoice } from './speech';

describe('backup', () => {
  test('AC-20: a fresh browser gets everything back', async () => {
    await finishDay('2027-01-04');
    await settings.update({ name: 'आशा', reminder_time: '07:30' });
    const rule = value(await rules.create({ title: 'Mine', explanation_en: 'My rule' }));
    await mistakes.add({ wrong_text: 'a', correct_text: 'b', rule_id: rule.rule_id });
    const p = value(await poems.create());
    await poems.save(p.id, 'A line');
    await poems.check(p.id, {});
    const read = async () => Object.fromEntries(await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()] as const)));
    const { filename, json } = value(await backup.exportAll(ist('2027-01-04')));
    expect(filename).toBe('poetry-path-backup-2027-01-04.json');
    expect(json).not.toContain('"poem_lessons"');
    const before = await read();

    await db.delete();
    await db.open();
    const { loadSeed } = await import('../db/seed');
    const { readData } = await import('../test-setup');
    await loadSeed(readData);
    expect(value(await backup.importAll(new Blob([json])))).toEqual({ words: 5, poems: 1 });
    const after = await read();
    // The export date is saved after the file is made.
    before.settings![0].last_export_at = null;
    expect(after).toEqual(before);
  });

  test('a bad file changes nothing', async () => {
    await finishDay('2027-01-04');
    for (const text of ['not json', '{}', JSON.stringify({ app: 'poetry-path', format_version: 2, data: {} })]) {
      expect(await backup.importAll(new Blob([text]))).toMatchObject({ ok: false, error: { code: 'invalid_backup' } });
    }
    expect(await db.user_words.count()).toBe(5);
  });
});

test('AC-21: the reminder is a daily event at the chosen time that links to the site', () => {
  const ics = reminderIcs('07:30', 'https://example.github.io/poetry-path/#/today', new Date(2027, 0, 4));
  expect(ics).toContain('DTSTART:20270104T073000\r\n');
  expect(ics).toContain('RRULE:FREQ=DAILY');
  expect(ics).toContain('URL:https://example.github.io/poetry-path/#/today');
  expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
});

test('AC-04: an Indian voice is used first, then a British one', () => {
  const voice = (lang: string) => ({ lang, voiceURI: lang }) as SpeechSynthesisVoice;
  const all = [voice('en-US'), voice('en-GB'), voice('en_IN')];
  expect(pickVoice(all)!.lang).toBe('en_IN');
  expect(pickVoice(all.slice(0, 2))!.lang).toBe('en-GB');
  expect(pickVoice(all, 'en-US')!.lang).toBe('en-US');
  expect(pickVoice([])).toBeUndefined();
});

test('AC-05: the browser says if it can listen', async () => {
  const { isRecognitionSupported } = await import('./speech');
  expect(isRecognitionSupported()).toBe(false);
  vi.stubGlobal('webkitSpeechRecognition', class {});
  expect(isRecognitionSupported()).toBe(true);
});
