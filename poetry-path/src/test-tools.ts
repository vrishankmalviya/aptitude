import { vi } from 'vitest';
import * as practice from './engine/practice';
import { getToday } from './engine/today';
import * as words from './engine/words';
import * as reviews from './engine/reviews';
import type { Result } from './shared/result';

/** A time on a day in India. 2027-01-04 is a Monday and 2027-01-10 is a Sunday. */
export const ist = (day: string, time = '09:00') => new Date(`${day}T${time}:00+05:30`);

export const value = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.value;
};

export interface Hit { wrong: string; id: string; fix?: string; message?: string }

/** Makes the fake LanguageTool report these mistakes when the text contains them. */
export function mockLanguageTool(hits: Hit[] = []) {
  const mock = vi.fn(async (_url: string, init?: RequestInit) => {
    const text = (init?.body as URLSearchParams).get('text')!;
    const matches = hits.filter((h) => text.includes(h.wrong)).map((h) => ({
      message: h.message ?? 'Message', offset: text.indexOf(h.wrong), length: h.wrong.length,
      replacements: h.fix ? [{ value: h.fix }] : [], rule: { id: h.id },
    }));
    return new Response(JSON.stringify({ matches }), { status: 200 });
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

/** Does everything a normal day asks for. */
export async function finishDay(day: string) {
  const now = ist(day);
  const today = await getToday(now);
  for (const w of today.reviewsLeft) value(await reviews.answer(w.id, true, now));
  for (const w of today.words) {
    value(await words.markSaid(w.id, now));
    value(await practice.checkSentence(w.id, w.example, now));
  }
  return getToday(now);
}
