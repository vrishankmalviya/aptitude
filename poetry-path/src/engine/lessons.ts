import { db, fresh } from '../db/db';
import { attempt, type Result } from '../shared/result';
import type { Exercise, LessonProgress, PoemLesson } from '../shared/schemas';
import { poemLines, tokens } from './text';

export interface LessonRow { lesson: PoemLesson; progress?: LessonProgress; open: boolean }

/** The lessons in order. Each one opens when the one before it is done. */
export async function list(): Promise<LessonRow[]> {
  const [lessons, done] = await Promise.all([db.poem_lessons.orderBy('number').toArray(), db.lesson_progress.toArray()]);
  const byId = new Map(done.map((p) => [p.lesson_id, p]));
  return lessons.map((lesson, i) => ({
    lesson, open: i === 0 || byId.has(lesson.id) || byId.has(lessons[i - 1]!.id), ...(byId.has(lesson.id) && { progress: byId.get(lesson.id)! }),
  }));
}

export function complete(lessonId: string, answer: string, now = new Date()): Promise<Result<LessonProgress>> {
  return attempt(() =>
    db.transaction('rw', db.lesson_progress, async () => {
      const old = await db.lesson_progress.where('lesson_id').equals(lessonId).first();
      const record: LessonProgress = { ...(old ?? fresh(now)), lesson_id: lessonId, completed_at: now.toISOString(), exercise_answer: answer };
      await db.lesson_progress.put(record);
      return record;
    }),
  );
}

/** Checks an exercise answer. Returns null when it is right, or a short hint. */
export function exerciseHint(ex: Exercise, answer: string): string | null {
  const words = (s: string) => tokens(s).map((t) => t.lower).join(' ');
  switch (ex.type) {
    case 'split': {
      if (words(answer) !== words(ex.text)) return 'Keep all the words in the same order. Only add new lines.';
      const n = poemLines(answer).length;
      return n === ex.lines ? null : `You have ${n} ${n === 1 ? 'line' : 'lines'}. Make ${ex.lines}.`;
    }
    case 'group':
      return Number(answer) === ex.break_after ? null : ex.hint;
    case 'choice':
      return answer === ex.answer ? null : 'Say both words aloud. Do they end with the same sound?';
    case 'beat': {
      const n = Number(answer);
      return n === ex.beats ? null : `You tapped ${n} ${n === 1 ? 'time' : 'times'}. Listen for the ${ex.beats} strong parts and try again.`;
    }
    case 'rewrite': {
      const list = tokens(answer).map((t) => t.lower);
      const used = ex.avoid.find((w) => list.includes(w));
      if (used) return `Show the feeling without the word “${used}”.`;
      return list.length >= ex.min_words ? null : 'Write a little more. What can the reader see or hear?';
    }
    case 'poem': {
      const n = poemLines(answer).length;
      return n >= ex.lines ? null : `You have ${n} of ${ex.lines} lines.`;
    }
  }
}
