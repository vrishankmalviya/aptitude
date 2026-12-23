/* Stores one file in a secret Gist of the learner's own GitHub account. */
import { z } from 'zod';
import { fail, ok, type Result } from '../shared/result';
import { SnapshotSchema, type Snapshot } from '../shared/schemas';

const API = 'https://api.github.com';
export const FILE = 'poetry-path-sync.json';
const FORMAT = 1;

const GistSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  files: z.record(z.string(), z.object({ content: z.string().optional(), truncated: z.boolean().optional(), raw_url: z.string().optional() }).nullable()),
});
type Gist = z.infer<typeof GistSchema>;
const FileSchema = z.object({ app: z.literal('poetry-path'), format_version: z.number(), gzip: z.string() });

/* The data is packed, because GitHub returns only the first 1 MB of a file directly. */
export async function pack(snapshot: Snapshot): Promise<string> {
  const zipped = new Response(JSON.stringify(snapshot)).body!.pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(zipped).arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return JSON.stringify({ app: 'poetry-path', format_version: FORMAT, gzip: btoa(text) });
}

export async function unpack(content: string): Promise<Result<Snapshot>> {
  try {
    const file = FileSchema.parse(JSON.parse(content));
    if (file.format_version > FORMAT) return fail('app_too_old', 'Another device has a newer version of this app. Close and open the app here to update it.');
    const bytes = Uint8Array.from(atob(file.gzip), (c) => c.charCodeAt(0));
    const json = await new Response(new Response(bytes).body!.pipeThrough(new DecompressionStream('gzip'))).text();
    return ok(SnapshotSchema.parse(JSON.parse(json)));
  } catch {
    return fail('invalid_backup', 'The synced file on GitHub cannot be read. Nothing was changed.');
  }
}

async function call(token: string, path: string, init: RequestInit = {}): Promise<Result<Response>> {
  if (!navigator.onLine) return fail('offline', 'You are offline. This device will sync when it is online.');
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init, cache: 'no-store', signal: AbortSignal.timeout(20_000),
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...init.headers },
    });
  } catch {
    return fail('offline', 'GitHub could not be reached. The app will try again.');
  }
  if (res.ok || res.status === 304) return ok(res);
  if (res.status === 401) return fail('bad_key', 'GitHub did not accept this key. It may be wrong or too old. Make a new one.');
  if (res.status === 429 || (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0')) return fail('busy', 'GitHub is busy. The app will try again.');
  if (res.status === 403) return fail('bad_key', 'This key may not use Gists. Make a new one with the “gist” box ticked.');
  if (res.status === 404) return fail('not_found', 'The synced file was not found.');
  return fail('busy', `GitHub answered ${res.status}. The app will try again.`);
}

async function gistFrom(res: Response): Promise<Result<Gist>> {
  const parsed = GistSchema.safeParse(await res.json().catch(() => null));
  return parsed.success ? ok(parsed.data) : fail('busy', 'GitHub sent an answer the app cannot read.');
}

/** Looks for the file in the learner's Gists. If two devices each made one, all devices use the oldest. */
export async function find(token: string): Promise<Result<string | null>> {
  const found: Gist[] = [];
  for (let page = 1; page <= 30; page++) {
    const res = await call(token, `/gists?per_page=100&page=${page}`);
    if (!res.ok) return res;
    const list = z.array(GistSchema).safeParse(await res.value.json().catch(() => null));
    if (!list.success) return fail('busy', 'GitHub sent an answer the app cannot read.');
    found.push(...list.data.filter((g) => FILE in g.files));
    if (list.data.length < 100) break;
  }
  found.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  return ok(found[0]?.id ?? null);
}

export async function create(token: string, snapshot: Snapshot): Promise<Result<string>> {
  const body = JSON.stringify({ description: 'Poetry Path: my progress. Do not edit.', public: false, files: { [FILE]: { content: await pack(snapshot) } } });
  const res = await call(token, '/gists', { method: 'POST', body });
  // GitHub answers "not found" when a key has no permission to write.
  if (!res.ok) return res.error.code === 'not_found' ? fail('bad_key', 'This key may not use Gists. Make a new one with the “gist” box ticked.') : res;
  const gist = await gistFrom(res.value);
  return gist.ok ? ok(gist.value.id) : gist;
}

/** Returns null when the file has not changed since `etag`. */
export async function read(token: string, id: string, etag?: string): Promise<Result<{ snapshot: Snapshot; etag: string | undefined } | null>> {
  const res = await call(token, `/gists/${encodeURIComponent(id)}`, etag ? { headers: { 'If-None-Match': etag } } : {});
  if (!res.ok) return res;
  if (res.value.status === 304) return ok(null);
  const gist = await gistFrom(res.value);
  if (!gist.ok) return gist;
  const file = gist.value.files[FILE];
  if (!file) return fail('not_found', 'The synced file was not found.');
  let content = file.content ?? '';
  if (file.truncated && file.raw_url) {
    try {
      const raw = await fetch(file.raw_url, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
      if (!raw.ok) return fail('busy', 'GitHub is busy. The app will try again.');
      content = await raw.text();
    } catch { return fail('offline', 'GitHub could not be reached. The app will try again.'); }
  }
  const snapshot = await unpack(content);
  return snapshot.ok ? ok({ snapshot: snapshot.value, etag: res.value.headers.get('etag') ?? undefined }) : snapshot;
}

export async function write(token: string, id: string, snapshot: Snapshot): Promise<Result<void>> {
  const res = await call(token, `/gists/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content: await pack(snapshot) } } }) });
  return res.ok ? ok(undefined) : res;
}
