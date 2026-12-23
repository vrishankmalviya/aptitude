export type ErrorCode =
  | 'checker_unavailable' | 'offline' | 'invalid_backup' | 'storage_full' | 'storage_error'
  | 'bad_key' | 'busy' | 'app_too_old' | 'not_found' | 'not_supported' | 'not_allowed' | 'nothing_heard' | 'too_long' | 'empty';

export type Result<T> = { ok: true; value: T } | { ok: false; error: { code: ErrorCode; message: string } };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = (code: ErrorCode, message: string): Result<never> => ({ ok: false, error: { code, message } });

/** Runs a database action and turns a thrown error into a Result. */
export async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    const err = e as { name?: string; inner?: { name?: string } };
    if (err.name === 'QuotaExceededError' || err.inner?.name === 'QuotaExceededError') {
      return fail('storage_full', 'This phone has no space left. Delete some files and try again.');
    }
    console.error(e);
    return fail('storage_error', 'This could not be saved. Please try again.');
  }
}
