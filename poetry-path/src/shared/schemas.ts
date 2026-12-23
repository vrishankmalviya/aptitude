import { z } from 'zod';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const stamp = z.iso.datetime();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const base = { id: z.string().min(1), created_at: stamp };
/** Set by the database on every change, so sync can tell which copy is newer. */
const changes = { updated_at: stamp.optional() };
const isTimezone = (tz: string) => {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
};

/* ---------- Seed data ---------- */
export const WordSchema = z.object({
  id: z.string().min(1),
  word: z.string().min(1),
  part_of_speech: z.enum(['noun', 'verb', 'adjective', 'adverb']),
  respelling: z.string(),
  ipa: z.string(),
  meaning_hi: z.string().regex(/[\u0900-\u097F]/, 'must be Devanagari'),
  meaning_en: z.string().min(1),
  example: z.string().min(1),
  poetic_use: z.string().min(1),
  theme: z.string().min(1),
  difficulty: z.number().int().min(1).max(5),
  sort_order: z.number().int().positive(),
});

export const PracticeQuestionSchema = z
  .object({ question: z.string(), options: z.array(z.string()).min(2), answer: z.string() })
  .refine((q) => q.options.includes(q.answer), 'answer must be one of the options');

export const GrammarRuleSchema = z.object({
  rule_id: z.string().min(1),
  title: z.string().min(1),
  explanation_en: z.string().min(1),
  explanation_hi: z.string().optional(),
  example: z.string(),
  practice_questions: z.array(PracticeQuestionSchema),
  origin: z.enum(['seed', 'user']).default('seed'),
});

/** The key is a LanguageTool rule code, or "CODE:word" for one exact mistake. */
export const LtRuleMapSchema = z.object({ lt_rule_id: z.string(), rule_id: z.string() });

export const ExerciseSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('split'), instruction: z.string(), text: z.string(), lines: z.number() }),
  z.object({ type: z.literal('group'), instruction: z.string(), lines: z.array(z.string()), break_after: z.number(), hint: z.string() }),
  z.object({ type: z.literal('choice'), instruction: z.string(), options: z.array(z.string()), answer: z.string() }),
  z.object({ type: z.literal('beat'), instruction: z.string(), text: z.string(), beats: z.number() }),
  z.object({ type: z.literal('rewrite'), instruction: z.string(), avoid: z.array(z.string()), min_words: z.number() }),
  z.object({ type: z.literal('poem'), instruction: z.string(), lines: z.number() }),
]);

export const PoemLessonSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  title: z.string(),
  content_md: z.string(),
  example_poem: z.string(),
  exercise_json: ExerciseSchema,
});

/* ---------- Checks ---------- */
export const MistakeItemSchema = z.object({
  wrong: z.string(),
  suggestions: z.array(z.string()),
  offset: z.number().int().optional(),
  length: z.number().int().optional(),
  source: z.enum(['languagetool', 'app']),
  lt_rule_id: z.string().optional(),
  rule_id: z.string(),
  rule: z.string(),
  rule_hi: z.string().optional(),
});

export const SentenceCheckSchema = z.object({
  text: z.string(),
  target_word: z.object({ word: z.string(), present: z.boolean() }),
  mistakes: z.array(MistakeItemSchema),
  good: z.array(z.string()),
  model_sentence: z.string(),
  grammar_checked: z.boolean(),
});

export const PoemCheckSchema = z.object({
  rhyme_scheme: z.string(),
  lines: z.array(z.object({ line: z.number(), last_word: z.string(), rhyme_sound: z.string(), syllables: z.number() })),
  long_or_short_lines: z.array(z.number()),
  weak_words: z.array(z.object({ line: z.number(), word: z.string(), options: z.array(z.string()) })),
  repeated_words: z.array(z.string()),
  learned_words_used: z.array(z.string()),
  grammar: z.array(MistakeItemSchema.extend({ line: z.number() })),
  grammar_checked: z.boolean(),
});

/* ---------- Questions ---------- */
export const QuestionSchema = z.object({
  id: z.string(),
  type: z.enum(['meaning_to_word', 'word_to_meaning', 'fill_blank', 'listen', 'rule']),
  prompt: z.string(),
  options: z.array(z.string()).min(2),
  answer: z.string(),
  word_id: z.string().optional(),
  rule_id: z.string().optional(),
  given: z.string().optional(),
});

/* ---------- User data ---------- */
export const SettingsSchema = z.object({
  ...base,
  ...changes,
  name: z.string().max(60),
  timezone: z.string().refine(isTimezone, 'unknown time zone'),
  reminder_time: time,
  voice: z.string(),
  hindi_support: z.boolean(),
  poems_unlocked: z.boolean(),
  lt_url: z.url({ protocol: /^https?$/ }),
  lt_language: z.enum(['en-GB', 'en-US']),
  seed_version: z.number().int(),
  last_export_at: stamp.nullable(),
  /** LanguageTool codes (or "CODE:word") the user chose to ignore. */
  ignored_rules: z.array(z.string()),
  setup_done: z.boolean(),
});

export const DailySetSchema = z.object({
  ...base,
  ...changes,
  date: day,
  kind: z.enum(['words', 'quiz']),
  word_ids: z.array(z.string()),
  said_ids: z.array(z.string()),
  written_ids: z.array(z.string()),
  review_ids: z.array(z.string()),
  reviewed_ids: z.array(z.string()),
  completed_at: stamp.nullable(),
});

export const UserWordSchema = z.object({
  ...base,
  ...changes,
  word_id: z.string(),
  status: z.enum(['learning', 'learned', 'known', 'hard']),
  review_step: z.number().int().min(0).max(5),
  next_review_on: day.or(z.literal('')),
  times_correct: z.number().int().min(0),
  times_wrong: z.number().int().min(0),
  /** Missed in the weekly quiz: goes to the front of the review queue. */
  front: z.boolean(),
});

export const SentenceSchema = z.object({
  ...base,
  ...changes,
  word_id: z.string().optional(),
  source: z.enum(['practice', 'poem']),
  text: z.string(),
  check_json: SentenceCheckSchema,
  meaning_ok: z.boolean().nullable(),
});

export const MistakeSchema = z.object({
  ...base,
  sentence_id: z.string().optional(),
  source: z.enum(['auto', 'manual']),
  rule_id: z.string(),
  wrong_text: z.string(),
  correct_text: z.string(),
  note: z.string(),
});

export const QuizSchema = z.object({
  ...base,
  week_start: day,
  questions_json: z.array(QuestionSchema),
  score: z.number().int().nullable(),
  total: z.number().int(),
  completed_at: stamp.nullable(),
});

export const PronunciationSchema = z.object({
  ...base,
  word_id: z.string(),
  heard_text: z.string(),
  score: z.enum(['good', 'almost', 'retry']),
});

export const LessonProgressSchema = z.object({
  ...base,
  lesson_id: z.string(),
  completed_at: stamp,
  exercise_answer: z.string(),
});

export const PoemSchema = z.object({
  ...base,
  title: z.string().max(120),
  prompt: z.string(),
  /** The autosaved draft. Versions are saved by Check poem. */
  draft: z.string(),
  current_version_id: z.string().nullable(),
  updated_at: stamp,
});

export const PoemVersionSchema = z.object({
  ...base,
  poem_id: z.string(),
  version_no: z.number().int().positive(),
  text: z.string(),
  checks_json: PoemCheckSchema,
  checklist_json: z.record(z.string(), z.boolean()),
  words_used: z.array(z.string()),
});

export const StreakSchema = z.object({
  ...base,
  current: z.number().int().min(0),
  longest: z.number().int().min(0),
  last_active_date: day.or(z.literal('')),
});

/** All user data: what a backup file and sync both hold. */
export const UserDataSchema = z.object({
    settings: z.array(SettingsSchema).max(1),
    daily_sets: z.array(DailySetSchema),
    user_words: z.array(UserWordSchema),
    sentences: z.array(SentenceSchema),
    mistakes: z.array(MistakeSchema),
    grammar_rules: z.array(GrammarRuleSchema.extend({ origin: z.literal('user') })),
    quizzes: z.array(QuizSchema),
    pronunciation_attempts: z.array(PronunciationSchema),
    lesson_progress: z.array(LessonProgressSchema),
    poems: z.array(PoemSchema),
    poem_versions: z.array(PoemVersionSchema),
    streaks: z.array(StreakSchema).max(1),
});

export const BackupSchema = z.object({
  app: z.literal('poetry-path'),
  format_version: z.literal(1),
  exported_at: stamp,
  data: UserDataSchema,
});

/* ---------- Sync ---------- */
/** Remembers a deleted record, so another device does not bring it back. */
export const TombstoneSchema = z.object({ id: z.string(), deleted_at: stamp });

export const SnapshotSchema = z.object({
  /** When a backup last replaced everything. The newer one wins as a whole. */
  reset_at: z.string(),
  tombstones: z.array(TombstoneSchema),
  data: UserDataSchema,
});

/** This device's link to the learner's Gist. Never exported and never synced. */
export const SyncStateSchema = z.object({
  id: z.string(),
  token: z.string().min(1),
  gist_id: z.string(),
  reset_at: z.string(),
  last_synced_at: stamp.nullable(),
});

/* ---------- LanguageTool ---------- */
export const LtResponseSchema = z.object({
  matches: z.array(
    z.object({
      message: z.string(),
      offset: z.number(),
      length: z.number(),
      replacements: z.array(z.object({ value: z.string() })),
      rule: z.object({ id: z.string() }),
    }),
  ),
});

export type Word = z.infer<typeof WordSchema>;
export type GrammarRule = z.infer<typeof GrammarRuleSchema>;
export type PracticeQuestion = z.infer<typeof PracticeQuestionSchema>;
export type LtRuleMap = z.infer<typeof LtRuleMapSchema>;
export type Exercise = z.infer<typeof ExerciseSchema>;
export type PoemLesson = z.infer<typeof PoemLessonSchema>;
export type MistakeItem = z.infer<typeof MistakeItemSchema>;
export type SentenceCheck = z.infer<typeof SentenceCheckSchema>;
export type PoemCheck = z.infer<typeof PoemCheckSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type DailySet = z.infer<typeof DailySetSchema>;
export type UserWord = z.infer<typeof UserWordSchema>;
export type Sentence = z.infer<typeof SentenceSchema>;
export type Mistake = z.infer<typeof MistakeSchema>;
export type Quiz = z.infer<typeof QuizSchema>;
export type PronunciationAttempt = z.infer<typeof PronunciationSchema>;
export type LessonProgress = z.infer<typeof LessonProgressSchema>;
export type Poem = z.infer<typeof PoemSchema>;
export type PoemVersion = z.infer<typeof PoemVersionSchema>;
export type Streak = z.infer<typeof StreakSchema>;
export type UserData = z.infer<typeof UserDataSchema>;
export type Tombstone = z.infer<typeof TombstoneSchema>;
export type Snapshot = z.infer<typeof SnapshotSchema>;
export type SyncState = z.infer<typeof SyncStateSchema>;
export type Backup = z.infer<typeof BackupSchema>;
export type LtMatch = z.infer<typeof LtResponseSchema>['matches'][number];
