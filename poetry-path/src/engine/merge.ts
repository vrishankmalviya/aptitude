/* Joins the data of two devices. The result does not depend on which side is
   which, so every device ends up with the same data. */
import { db } from '../db/db';
import type { DailySet, PoemVersion, Quiz, Settings, Snapshot, Streak, Tombstone, UserData, UserWord } from '../shared/schemas';
import { nextStreak } from './progress';

/** Remembers deleted records. Call inside a transaction that includes db.tombstones. */
export const bury = (ids: string[]) => db.tombstones.bulkPut(ids.map((id) => ({ id, deleted_at: new Date().toISOString() })));

/** Text with sorted keys, so equal data always gives equal text. */
export function canon(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
}

type Row = { created_at?: string; updated_at?: string };
const stamp = (r: Row) => r.updated_at ?? r.created_at ?? '';
/** The copy that changed last. */
const newer = <T extends Row>(a: T, b: T): T => (stamp(a) !== stamp(b) ? (stamp(a) > stamp(b) ? a : b) : canon(a) >= canon(b) ? a : b);
/** The copy that was made first. */
const first = <T extends { id: string; created_at: string }>(a: T, b: T): T => (`${a.created_at} ${a.id}` <= `${b.created_at} ${b.id}` ? a : b);

function join<T>(a: T[], b: T[], key: (r: T) => string, pick: (x: T, y: T) => T): T[] {
  const out = new Map(a.map((r) => [key(r), r]));
  for (const r of b) {
    const mine = out.get(key(r));
    out.set(key(r), mine ? pick(mine, r) : r);
  }
  return [...out].sort(([x], [y]) => (x < y ? -1 : 1)).map(([, r]) => r);
}

const mergeWord = (a: UserWord, b: UserWord): UserWord => {
  const { id, created_at } = first(a, b);
  return { ...newer(a, b), id, created_at };
};

const steps = (s: DailySet) => s.said_ids.length + s.written_ids.length + s.reviewed_ids.length;

/** Steps done on either device count. */
function mergeDay(a: DailySet, b: DailySet): DailySet {
  // Two devices that were offline may each have made a set for the same day. Keep the one with more work in it.
  const base = a.id === b.id ? newer(a, b)
    : !!a.completed_at !== !!b.completed_at ? (a.completed_at ? a : b)
    : steps(a) !== steps(b) ? (steps(a) > steps(b) ? a : b)
    : first(a, b);
  const other = base === a ? b : a;
  const both = (ids: string[], x: string[], y: string[]) => ids.filter((id) => x.includes(id) || y.includes(id));
  return {
    ...base,
    said_ids: both(base.word_ids, a.said_ids, b.said_ids),
    written_ids: both(base.word_ids, a.written_ids, b.written_ids),
    reviewed_ids: both(base.review_ids, a.reviewed_ids, b.reviewed_ids),
    completed_at: [base.completed_at, a.id === b.id ? other.completed_at : null].filter((x) => x !== null).sort()[0] ?? null,
  };
}

/** Settings of one device only are left out, so they never travel. */
export const shared = (s: Settings): Settings => ({ ...s, voice: '', seed_version: 0, last_export_at: null });

const mergeQuiz = (a: Quiz, b: Quiz): Quiz => (`${a.completed_at} ${a.id}` <= `${b.completed_at} ${b.id}` ? a : b);

/** Two devices may both save "version 2". Number them again by date. */
function renumber(list: PoemVersion[]): PoemVersion[] {
  const count = new Map<string, number>(), number = new Map<string, number>();
  for (const v of [...list].sort((a, b) => a.created_at.localeCompare(b.created_at) || (a.id < b.id ? -1 : 1))) {
    count.set(v.poem_id, (count.get(v.poem_id) ?? 0) + 1);
    number.set(v.id, count.get(v.poem_id)!);
  }
  return list.map((v) => ({ ...v, version_no: number.get(v.id)! }));
}

/** The streak is counted again from the completed days of both devices. */
function mergeStreak(a: Streak | undefined, b: Streak | undefined, sets: DailySet[]): Streak[] {
  const old = a && b ? first(a, b) : (a ?? b);
  if (!old) return [];
  const longest = Math.max(a?.longest ?? 0, b?.longest ?? 0);
  const days = sets.filter((s) => s.completed_at).map((s) => s.date).sort();
  if (!days.length) return [a && b ? newer(a, b) : old];
  return [days.reduce(nextStreak, { ...old, current: 0, longest, last_active_date: '' })];
}

export function merge(a: Snapshot, b: Snapshot): Snapshot {
  // A restored backup replaces everything, on every device.
  if (a.reset_at !== b.reset_at) return a.reset_at > b.reset_at ? a : b;

  const tombstones = join<Tombstone>(a.tombstones, b.tombstones, (t) => t.id, (x, y) => (x.deleted_at <= y.deleted_at ? x : y));
  const gone = new Set(tombstones.map((t) => t.id));
  const x = a.data, y = b.data;
  const byId = <T extends { id: string } & Row>(p: T[], q: T[]) => join(p, q, (r) => r.id, newer).filter((r) => !gone.has(r.id));

  const daily_sets = join(x.daily_sets, y.daily_sets, (r) => r.date, mergeDay);
  const poem_versions = renumber(byId(x.poem_versions, y.poem_versions).filter((v) => !gone.has(v.poem_id)));
  const latest = new Map([...poem_versions].sort((p, q) => p.version_no - q.version_no).map((v) => [v.poem_id, v.id]));
  const data: UserData = {
    settings: join(x.settings, y.settings, (r) => r.id, (p, q) => (p.setup_done !== q.setup_done ? (p.setup_done ? p : q) : newer(p, q))),
    daily_sets,
    user_words: join(x.user_words, y.user_words, (r) => r.word_id, mergeWord),
    sentences: byId(x.sentences, y.sentences),
    mistakes: byId(x.mistakes, y.mistakes),
    grammar_rules: join(x.grammar_rules, y.grammar_rules, (r) => r.rule_id, (p, q) => (canon(p) >= canon(q) ? p : q)),
    quizzes: join(x.quizzes, y.quizzes, (r) => r.week_start, mergeQuiz),
    pronunciation_attempts: byId(x.pronunciation_attempts, y.pronunciation_attempts),
    lesson_progress: join(x.lesson_progress, y.lesson_progress, (r) => r.lesson_id, (p, q) => (`${p.completed_at} ${p.id}` >= `${q.completed_at} ${q.id}` ? p : q)),
    poems: byId(x.poems, y.poems).map((p) => ({ ...p, current_version_id: latest.get(p.id) ?? null })),
    poem_versions,
    streaks: mergeStreak(x.streaks[0], y.streaks[0], daily_sets),
  };
  return { reset_at: a.reset_at, tombstones, data };
}
