/* Keeps this device and the learner's other devices the same.

   Each sync reads the Gist, joins it with this device's data, saves the result
   here, and writes it back if the Gist was missing something. If two devices
   write at the same moment, one write can be lost; that device sees this at its
   next check and writes again. */
import Dexie, { type Table } from 'dexie';
import { db, markMerge, onChange, ONE } from '../db/db';
import { canon, merge, shared } from '../engine/merge';
import { settle } from '../engine/progress';
import * as settings from '../engine/settings';
import { dayOf } from '../shared/dates';
import { attempt, fail, ok, type Result } from '../shared/result';
import type { Settings, Snapshot, SyncState, UserData } from '../shared/schemas';
import * as gist from './gist';

const CHECK_EVERY = 15_000, PUSH_AFTER = 2_500;

const KEYS: Record<keyof UserData, string> = {
  settings: 'id', daily_sets: 'id', user_words: 'id', sentences: 'id', mistakes: 'id', grammar_rules: 'rule_id', quizzes: 'id',
  pronunciation_attempts: 'id', lesson_progress: 'id', poems: 'id', poem_versions: 'id', streaks: 'id',
};
const NAMES = Object.keys(KEYS) as (keyof UserData)[];
const stores = () => [...NAMES.map((n) => db.table(n)), db.tombstones, db.sync];

/* ---------- Status for the screens ---------- */
export interface Status { busy: boolean; error: { code: string; message: string } | null }
let status: Status = { busy: false, error: null };
const watchers = new Set<() => void>();
const setStatus = (next: Status) => { status = next; watchers.forEach((f) => f()); };
export const getStatus = () => status;
export const watchStatus = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };

/* ---------- This device's data ---------- */
export async function readLocal(reset_at: string): Promise<Snapshot> {
  const data: Record<string, unknown[]> = {};
  for (const name of NAMES) data[name] = await db.table(name).toArray();
  return {
    reset_at,
    tombstones: await db.tombstones.toArray(),
    data: {
      ...(data as unknown as UserData),
      settings: (data.settings as Settings[]).map(shared),
      grammar_rules: (data.grammar_rules as UserData['grammar_rules']).filter((r) => (r.origin as string) === 'user'),
      // A quiz that is not finished stays on the device where it is open.
      quizzes: (data.quizzes as UserData['quizzes']).filter((q) => q.completed_at),
    },
  };
}

/** Saves only what differs, so screens do not redraw for nothing. */
async function writeLocal(from: Snapshot, to: Snapshot): Promise<void> {
  for (const name of NAMES) {
    const key = KEYS[name];
    const id = (r: unknown) => (r as Record<string, string>)[key]!;
    const before = new Map((from.data[name] as unknown[]).map((r) => [id(r), canon(r)]));
    const rows = to.data[name] as unknown[];
    const keep = new Set(rows.map(id));
    const put = rows.filter((r) => before.get(id(r)) !== canon(r));
    const table = db.table(name) as Table<unknown, string>;
    if (name === 'settings') {
      const mine = await settings.get();
      if (put[0]) await db.settings.put({ ...(put[0] as Settings), voice: mine.voice, seed_version: mine.seed_version, last_export_at: mine.last_export_at });
      continue;
    }
    // An unfinished quiz here makes way for the finished one.
    if (name === 'quizzes') for (const q of put as UserData['quizzes']) await db.quizzes.where('week_start').equals(q.week_start).delete();
    await table.bulkDelete([...before.keys()].filter((k) => !keep.has(k)));
    await table.bulkPut(put);
  }
  await db.tombstones.clear();
  await db.tombstones.bulkPut(to.tombstones);
}

/* ---------- One sync ---------- */
// The Gist as this visit last saw it.
let seen: { snapshot: Snapshot; etag: string | undefined } | null = null;

async function once(): Promise<Result<void>> {
  const state = await db.sync.get(ONE);
  if (!state) return ok(undefined);
  let remote = await gist.read(state.token, state.gist_id, seen?.etag);
  if (!remote.ok && remote.error.code === 'not_found') {
    // The Gist was deleted. Use another device's new one, or make one.
    seen = null;
    const id = await locate(state.token, state.reset_at);
    if (!id.ok) return id;
    await db.sync.update(ONE, { gist_id: id.value });
    state.gist_id = id.value;
    remote = await gist.read(state.token, id.value);
  }
  if (!remote.ok) return remote;
  if (remote.value) seen = remote.value;
  const theirs = seen!.snapshot;

  const joined = await attempt(() =>
    db.transaction('rw', stores(), async (tx) => {
      markMerge(tx);
      const now = await db.sync.get(ONE);
      if (!now) return null;
      const local = await readLocal(now.reset_at);
      const all = merge(local, theirs);
      await writeLocal(local, all);
      await db.sync.update(ONE, { reset_at: all.reset_at });
      return all;
    }),
  );
  if (!joined.ok) return joined;
  if (!joined.value) return ok(undefined);

  // Steps done on two devices together may complete the day.
  const now = new Date();
  await db.transaction('rw', [db.daily_sets, db.streaks, db.quizzes, db.settings], async () => settle(dayOf(now, (await settings.get()).timezone), now));

  if (canon(joined.value) !== canon(theirs)) {
    const sent = await gist.write(state.token, state.gist_id, joined.value);
    if (!sent.ok) return sent;
    seen = { snapshot: joined.value, etag: undefined };
  }
  await db.sync.update(ONE, { last_synced_at: now.toISOString() });
  return ok(undefined);
}

let running: Promise<Result<void>> | null = null;
let again = false;
let lastRun = 0;

/** Syncs now. Calls made during a sync share one more run after it. */
export function syncNow(): Promise<Result<void>> {
  if (running) { again = true; return running; }
  running = (async () => {
    if (!(await db.sync.get(ONE))) return ok(undefined);
    setStatus({ ...status, busy: true });
    let result: Result<void>;
    do {
      again = false;
      // Only one tab at a time.
      result = await (navigator.locks ? navigator.locks.request('poetry-path-sync', once) : once());
    } while (again && result.ok);
    lastRun = Date.now();
    setStatus({ busy: false, error: result.ok ? null : result.error });
    return result;
  })().catch((e): Result<void> => {
    console.error(e);
    const r = fail('storage_error', 'Sync stopped because of a problem. The app will try again.');
    setStatus({ busy: false, error: r.ok ? null : r.error });
    return r;
  }).finally(() => { running = null; });
  return running;
}

/** Before a new day starts here, see if another device has started it. Never waits long. */
export async function ready(maxMs = 5000): Promise<void> {
  if (!navigator.onLine || Date.now() - lastRun < CHECK_EVERY || !(await db.sync.get(ONE))) return;
  await Promise.race([syncNow(), new Promise((r) => setTimeout(r, maxMs))]);
}

/* ---------- Connect and disconnect ---------- */
async function locate(token: string, reset_at: string): Promise<Result<string>> {
  const found = await gist.find(token);
  if (!found.ok) return found;
  if (found.value) return ok(found.value);
  return gist.create(token, await readLocal(reset_at));
}

/** Connects this device. If the account already has progress, both are joined. */
export async function connect(input: string): Promise<Result<{ found: boolean }>> {
  const token = input.trim();
  if (!/^[\x21-\x7e]+$/.test(token)) return fail('bad_key', 'Paste the whole key from GitHub.');
  const known = await gist.find(token);
  if (!known.ok) return known;
  let id = known.value, reset_at = '';
  if (id) {
    const remote = await gist.read(token, id);
    if (!remote.ok) return remote;
    reset_at = remote.value!.snapshot.reset_at;
    // The account's settings win over the ones just typed on a new device.
    if (remote.value!.snapshot.data.settings[0]?.setup_done) {
      await db.transaction('rw', db.settings, async (tx) => { markMerge(tx); await db.settings.update(ONE, { updated_at: new Date(0).toISOString() }); });
    }
  } else {
    const made = await gist.create(token, await readLocal(''));
    if (!made.ok) return made;
    id = made.value;
  }
  seen = null;
  const state: SyncState = { id: ONE, token, gist_id: id, reset_at, last_synced_at: null };
  const saved = await attempt(() => db.sync.put(state));
  if (!saved.ok) return saved;
  const first = await syncNow();
  return first.ok ? ok({ found: !!known.value }) : first;
}

/** Stops syncing here. The data stays on this device and on GitHub. */
export async function disconnect(): Promise<void> {
  await db.sync.clear();
  seen = null;
  setStatus({ busy: false, error: null });
}

/** Checks often while the app is open, and soon after every change. */
export function startSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => { if (navigator.onLine && status.error?.code !== 'bad_key') void syncNow(); };
  const soon = (ms: number) => { clearTimeout(timer); timer = setTimeout(run, ms); };
  const every = setInterval(() => { if (!document.hidden) run(); }, CHECK_EVERY);
  // When the app is left, send the last change without waiting.
  const visible = () => soon(document.hidden ? 300 : 0);
  const online = () => soon(0);
  const stop = onChange(() => Dexie.ignoreTransaction(() => soon(PUSH_AFTER)));
  document.addEventListener('visibilitychange', visible);
  addEventListener('online', online);
  run();
  return () => {
    clearTimeout(timer); clearInterval(every); stop();
    document.removeEventListener('visibilitychange', visible); removeEventListener('online', online);
  };
}
