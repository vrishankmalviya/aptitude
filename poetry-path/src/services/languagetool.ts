import { config } from '../shared/config';
import { fail, ok, type Result } from '../shared/result';
import { LtResponseSchema, type LtMatch } from '../shared/schemas';

interface Options { language: string; url?: string; disabledRules?: string[] }

/** Sends only the text being checked. Never throws. */
export async function check(text: string, { language, url = config.ltUrl, disabledRules = [] }: Options): Promise<Result<LtMatch[]>> {
  if (!navigator.onLine) return fail('offline', 'You are offline.');
  try {
    const body = new URLSearchParams({ text, language });
    if (disabledRules.length) body.set('disabledRules', disabledRules.join(','));
    const res = await fetch(`${url.replace(/\/+$/, '')}/check`, { method: 'POST', body, signal: AbortSignal.timeout(config.ltTimeoutMs) });
    if (!res.ok) return fail('checker_unavailable', `The grammar checker answered ${res.status}.`);
    return ok(LtResponseSchema.parse(await res.json()).matches);
  } catch {
    return fail('checker_unavailable', 'The grammar checker could not be reached.');
  }
}
