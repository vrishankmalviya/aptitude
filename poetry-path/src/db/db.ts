import Dexie, { type EntityTable, type Table } from 'dexie';
import type { ZodType } from 'zod';
import { config } from '../shared/config';
import * as s from '../shared/schemas';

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
    // No record is stored unless it matches its schema.
    const guard = <T>(table: Table<T, string, T>, schema: ZodType) => {
      table.hook('creating', (_key, record) => { schema.parse(record); });
      table.hook('updating', (changes, _key, record) => { schema.parse(Dexie.deepClone(applyChanges(record, changes))); });
    };
    guard(this.settings, s.SettingsSchema);
    guard(this.daily_sets, s.DailySetSchema);
    guard(this.user_words, s.UserWordSchema);
    guard(this.sentences, s.SentenceSchema);
    guard(this.mistakes, s.MistakeSchema);
    guard(this.quizzes, s.QuizSchema);
    guard(this.pronunciation_attempts, s.PronunciationSchema);
    guard(this.lesson_progress, s.LessonProgressSchema);
    guard(this.poems, s.PoemSchema);
    guard(this.poem_versions, s.PoemVersionSchema);
    guard(this.streaks, s.StreakSchema);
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
