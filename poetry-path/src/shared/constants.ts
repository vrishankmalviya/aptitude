/** Days until the next review, by review step. A word at step 5 is learned. */
export const REVIEW_DAYS = [1, 3, 7, 14, 30] as const;
export const LAST_STEP = REVIEW_DAYS.length;
export const HARD_AFTER_WRONG = 3;
/** The success metric in the spec counts a word as learned after 2 passed reviews. */
export const LEARNED_AFTER_REVIEWS = 2;

export const WORDS_A_DAY = 5;
export const REVIEWS_A_DAY = 10;
export const QUIZ_WORD_QUESTIONS = 15;
export const QUIZ_RULE_QUESTIONS = 3;

export const UNLOCK_WORDS = 100;
export const UNLOCK_DAYS = 21;

export const MAX_SENTENCE = 500;
export const MAX_POEM = 2000;
export const RUN_ON_WORDS = 30;
export const RUN_ON_ANDS = 3;
export const LINE_SPREAD = 3;
export const REPEAT_LIMIT = 3;
export const EXPORT_REMINDER_DAYS = 7;

/** Weak words, each with stronger seed words to offer first. */
export const WEAK_WORDS: Record<string, string[]> = {
  very: ['radiant', 'endless', 'ancient'],
  really: ['radiant', 'endless', 'wild'],
  so: ['endless', 'tender', 'still'],
  nice: ['serene', 'gentle', 'tender'],
  good: ['gentle', 'tender', 'golden'],
  bad: ['bitter', 'rough', 'hollow'],
  happy: ['radiant', 'content', 'eager'],
  sad: ['wistful', 'weary', 'lonely'],
  beautiful: ['serene', 'radiant', 'golden'],
  thing: ['relic', 'secret', 'trace'],
};

/** Small words that may repeat without being marked. */
export const COMMON_WORDS = new Set(
  `a an the and or but so if of to in on at by for from with as is am are was were be been it its it's he she
   they we you i me my your his her their our us them him this that these those not no do does did have has had
   will would can could then than when where who what how all up down out into over`.split(/\s+/),
);

export const CHECKLIST = [
  { id: 'moment', text: 'Is it about one small moment?' },
  { id: 'senses', text: 'Did I use at least 2 senses (see, hear, smell, taste, touch)?' },
  { id: 'lines', text: 'Does each line end where I want the reader to pause?' },
  { id: 'cut', text: 'Did I cut extra words?' },
  { id: 'show', text: 'Did I show feelings instead of naming them?' },
  { id: 'aloud', text: 'Did I read it aloud?' },
] as const;

export const PROMPTS = [
  'Write 6 lines about the last thing you ate. Do not use “tasty” or “delicious”.',
  'Write 4 lines about your morning. Use the rhyme scheme AABB.',
  'Write 5 lines about a sound you can hear right now.',
  'Write 4 lines about a door. Who is behind it?',
  'Write 6 lines about rain, but do not use the word “rain”.',
  'Write 4 lines that each start with “I remember”.',
  'Write 5 lines about your mother’s or father’s hands.',
  'Write 4 lines about a colour. Do not name the colour.',
  'Write 6 lines about something you lost.',
  'Write 4 lines about the night. Use the rhyme scheme ABAB.',
  'Write 5 lines about a street you know well.',
  'Write a poem of 3 short lines about one leaf.',
  'Write 6 lines about waiting. Do not say who you wait for.',
  'Write 4 lines about a smell that takes you back in time.',
];

export const POETS = ['Gulzar', 'Mary Oliver', 'Rumi (in translation)'];
