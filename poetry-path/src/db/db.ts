import Dexie, { type EntityTable, type Table, type Transaction } from 'dexie';
import type { ZodType } from 'zod';
import { config } from '../shared/config';
import * as s from '../shared/schemas';

type Stamped = { updated_at?: string };

/** Fields that do not make this copy the newer one: settings of one device, and the version that
    Check poem made. A check is not an edit, so it must not win over new words from another device. */
const QUIET = ['voice', 'seed_version', 'last_export_at', 'current_version_id'];

/** Marks a transaction that writes another device's data, so its dates stay as they are. */
const merges = new WeakSet<object>();
export const markMerge = (tx: Transaction) => { merges.add(tx); };
const isMerge = (tx: Transaction) => merges.has(tx);

/** A change always gets a later date than the copy it replaces, even if this device's clock is slow. */
export function later(old: string | undefined, now: string): string {
  return old && now <= old ? new Date(Date.parse(old) + 1).toISOString() : now;
}

/** Dexie reports every list as changed, so compare the values. */
const differs = (record: unknown, changes: object) =>
  Object.entries(changes).some(([path, value]) => !QUIET.includes(path) && JSON.stringify(Dexie.getByKeyPath(record as object, path)) !== JSON.stringify(value));

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
/** Calls back when the learner's data changes on this device. */
export const onChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export class PoetryDb extends Dexie {
  settings!: EntityTable<s.Settings, 'id'>;
  words!: EntityTable<s.Word, 'id'>;
  grammar_rules!: EntityTable<s.GrammarRule, 'rule_id'>;
  lt_rule_map!: EntityTable<s.LtRuleMap, 'lt_rule_id'>;
  poem_lessons!: EntityTable<s.PoemLesson, 'id'>;
  daily_sets!: EntityTable<s.DailySet, 'id'>;
  user_words!: EntityTable<s.UserWord, 'id'>;
  sentences!: EntityTable<s.Sentence, 'id'>;
  mistakes!: EntityTable<s.Mistake, 'id'>;
  quizzes!: EntityTable<s.Quiz, 'id'>;
  pronunciation_attempts!: EntityTable<s.PronunciationAttempt, 'id'>;
  lesson_progress!: EntityTable<s.LessonProgress, 'id'>;
  poems!: EntityTable<s.Poem, 'id'>;
  poem_versions!: EntityTable<s.PoemVersion, 'id'>;
  streaks!: EntityTable<s.Streak, 'id'>;
  tombstones!: EntityTable<s.Tombstone, 'id'>;
  sync!: EntityTable<s.SyncState, 'id'>;

  constructor(name = 'poetry-path') {
    super(name);
    this.version(1).stores({
      settings: 'id',
      words: 'id, sort_order',
      grammar_rules: 'rule_id, origin',
      lt_rule_map: 'lt_rule_id',
      poem_lessons: 'id, number',
      daily_sets: 'id, &date',
      user_words: 'id, &word_id, status, next_review_on',
      sentences: 'id, word_id, created_at',
      mistakes: 'id, sentence_id, rule_id, created_at',
      quizzes: 'id, &week_start',
      pronunciation_attempts: 'id, word_id, created_at',
      lesson_progress: 'id, &lesson_id',
      poems: 'id, updated_at',
      poem_versions: 'id, poem_id, [poem_id+version_no]',
      streaks: 'id',
    });
    this.version(2).stores({ tombstones: 'id', sync: 'id' });
    // No record is stored unless it matches its schema.
    const guard = <T>(table: Table<T, string, T>, schema: ZodType, stamped = false) => {
      table.hook('creating', (_key, record, tx) => {
        const row = record as Stamped;
        if (stamped && !isMerge(tx)) row.updated_at ??= new Date().toISOString();
        schema.parse(record);
        if (!isMerge(tx)) changed();
      });
      table.hook('updating', (changes, _key, record, tx) => {
        const next = applyChanges(record, changes) as Stamped;
        if (isMerge(tx)) { schema.parse(next); return; }
        if (stamped && differs(record, changes)) {
          const own = (changes as Stamped).updated_at;
          next.updated_at = later((record as Stamped).updated_at, own ?? new Date().toISOString());
        }
        schema.parse(next);
        changed();
        return next.updated_at ? { updated_at: next.updated_at } : undefined;
      });
      table.hook('deleting', (_key, _record, tx) => { if (!isMerge(tx)) changed(); });
    };
    guard(this.settings, s.SettingsSchema, true);
    guard(this.daily_sets, s.DailySetSchema, true);
    guard(this.user_words, s.UserWordSchema, true);
    guard(this.sentences, s.SentenceSchema, true);
    guard(this.mistakes, s.MistakeSchema);
    guard(this.quizzes, s.QuizSchema);
    guard(this.pronunciation_attempts, s.PronunciationSchema);
    guard(this.lesson_progress, s.LessonProgressSchema);
    guard(this.poems, s.PoemSchema, true);
    guard(this.poem_versions, s.PoemVersionSchema);
    guard(this.streaks, s.StreakSchema);
    guard(this.tombstones, s.TombstoneSchema);
  }
}

function applyChanges(record: unknown, changes: object): unknown {
  const next = Dexie.deepClone(record) as object;
  for (const [path, value] of Object.entries(changes)) Dexie.setByKeyPath(next, path, value);
  return next;
}

export const db = new PoetryDb();

/** The id and created_at that every new record needs. */
export const fresh = (now = new Date()) => ({ id: crypto.randomUUID(), created_at: now.toISOString() });

export const ONE = 'main';

export const defaultSettings = (now = new Date()): s.Settings => ({
  id: ONE,
  created_at: now.toISOString(),
  name: '',
  timezone: config.timezone,
  reminder_time: config.reminderTime,
  voice: '',
  hindi_support: true,
  poems_unlocked: false,
  lt_url: config.ltUrl,
  lt_language: config.ltLanguage,
  seed_version: 0,
  last_export_at: null,
  ignored_rules: [],
  setup_done: false,
});
