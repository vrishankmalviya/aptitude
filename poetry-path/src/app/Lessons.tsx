import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useProgress } from '../components/hooks';
import { CheckIcon, Empty, Loading, Note, Page, PlayButton } from '../components/ui';
import { db } from '../db/db';
import * as lessons from '../engine/lessons';
import * as poems from '../engine/poems';
import type { Exercise } from '../shared/schemas';
import { speak } from '../services/speech';
import { Locked } from './Poems';

export function LessonsScreen() {
  const list = useLiveQuery(() => lessons.list(), []);
  const progress = useProgress();
  if (!list || !progress) return <Loading />;
  if (!progress.poemsUnlocked) return <Page title="Poem lessons" back="/poems"><Locked progress={progress} /></Page>;
  return (
    <Page title="Poem lessons" back="/poems">
      <p className="mb-4 text-soft">Six short lessons. One a day is enough.</p>
      <LessonList list={list} />
    </Page>
  );
}

export function LessonList({ list }: { list: lessons.LessonRow[] }) {
  return (
    <ol className="card rows px-4">
      {list.map(({ lesson, progress, open }) => {
        const inside = (
          <>
            <span className="w-6 font-verse text-2xl text-soft">{lesson.number}</span>
            <span className="flex-1 text-lg font-semibold">{lesson.title}</span>
            {progress ? <span className="flex items-center gap-1 text-leaf"><CheckIcon className="size-5" />Done</span> : !open && <span className="text-sm text-soft">After lesson {lesson.number - 1}</span>}
          </>
        );
        return <li key={lesson.id}>{open ? <Link to={`/poems/lessons/${lesson.id}`} className="flex min-h-14 items-center gap-3 py-2">{inside}</Link> : <div className="flex min-h-14 items-center gap-3 py-2 text-soft">{inside}</div>}</li>;
      })}
    </ol>
  );
}

function ExerciseBox({ ex, answer, setAnswer }: { ex: Exercise; answer: string; setAnswer: (a: string) => void }) {
  switch (ex.type) {
    case 'choice':
      return (
        <div className="grid grid-cols-2 gap-2.5">{ex.options.map((o) => (
          <button type="button" key={o} aria-pressed={answer === o} className={answer === o ? 'btn' : 'btn-line'} onClick={() => setAnswer(o)}>{o}</button>
        ))}</div>
      );
    case 'group':
      return (
        <div className="card px-4 py-3 font-verse text-lg">{ex.lines.map((line, i) => (
          <div key={line}>
            <p>{line}</p>
            {i < ex.lines.length - 1 && (
              <button type="button" aria-pressed={answer === String(i + 1)} aria-label={`Start stanza 2 after line ${i + 1}`} onClick={() => setAnswer(String(i + 1))}
                className={`my-0.5 flex h-7 w-full items-center gap-2 font-sans text-sm ${answer === String(i + 1) ? 'font-semibold text-leaf' : 'text-soft'}`}>
                <span className="h-px flex-1 bg-current opacity-50" />{answer === String(i + 1) ? 'Stanza 2 starts here' : 'break here'}<span className="h-px flex-1 bg-current opacity-50" />
              </button>
            )}
          </div>
        ))}</div>
      );
    case 'beat':
      return (
        <div className="grid justify-items-center gap-4">
          <p className="font-verse text-2xl">{ex.text}</p>
          <div className="flex items-center gap-3">
            <button type="button" className="btn-line" onClick={() => { setAnswer(''); speak(ex.text, { rate: 0.6 }); }}>Play the line</button>
            <button type="button" className="btn-text" onClick={() => setAnswer('')}>Start again</button>
          </div>
          <button type="button" className="grid size-32 place-items-center rounded-full bg-btn text-xl font-semibold text-btnink active:scale-95" onClick={() => setAnswer(String(Number(answer) + 1))}>Tap</button>
          <p aria-live="polite">{Number(answer)} {Number(answer) === 1 ? 'beat' : 'beats'}</p>
        </div>
      );
    default:
      return (
        <textarea aria-label="Your answer" className="field font-verse !text-xl" rows={ex.type === 'rewrite' ? 3 : 6} maxLength={1000} value={answer} onChange={(e) => setAnswer(e.target.value)} />
      );
  }
}

export function LessonScreen() {
  const { id = '' } = useParams();
  const row = useLiveQuery(async () => (await lessons.list()).find((l) => l.lesson.id === id) ?? null, [id]);
  const progress = useProgress();
  // While the next lesson loads, the query still holds the one before it.
  if (row === undefined || (row && row.lesson.id !== id) || !progress) return <Loading />;
  if (!progress.poemsUnlocked) return <Page title="Lesson" back="/poems"><Locked progress={progress} /></Page>;
  if (!row?.open) return <Page title="Lesson" back="/poems/lessons"><Empty text="Finish the lesson before this one first." to="/poems/lessons" action="See the lessons" /></Page>;
  return <Lesson key={id} row={row} />;
}

function Lesson({ row: { lesson, progress } }: { row: lessons.LessonRow }) {
  const ex = lesson.exercise_json;
  const start = ex.type === 'split' ? ex.text : '';
  const [answer, setAnswer] = useState(ex.type === 'beat' ? '' : (progress?.exercise_answer ?? start));
  const [hint, setHint] = useState<string | null>();
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const done = hint === null;
  return (
    <Page title={`${lesson.number}. ${lesson.title}`} back="/poems/lessons">
      <div className="grid gap-3 text-lg">
        {lesson.content_md.split('\n\n').map((part) => /^\d+\. /.test(part)
          ? <ol key={part} className="list-decimal pl-6">{part.split('\n').map((l) => <li key={l}>{l.replace(/^\d+\. /, '')}</li>)}</ol>
          : <p key={part}>{part}</p>)}
      </div>
      <figure className="mt-6 flex items-start justify-between gap-3 rounded-xl bg-deep px-5 py-5 text-white">
        <blockquote className="font-verse text-xl leading-relaxed whitespace-pre-line">{lesson.example_poem}</blockquote>
        <PlayButton text={lesson.example_poem} label="Play the poem" />
      </figure>
      <section className="mt-8">
        <h2 className="text-2xl font-bold">Try it</h2>
        <p className="mt-1 mb-4">{ex.instruction}</p>
        <ExerciseBox ex={ex} answer={answer} setAnswer={(a) => { setAnswer(a); setHint(undefined); }} />
        <div className="mt-4 grid gap-3" aria-live="polite">
          {hint && <Note>{hint}</Note>}
          {error && <Note tone="bad">{error}</Note>}
          {done && <Note tone="good">Lesson done. Your answer is saved.</Note>}
          {!done ? (
            <button className="btn" disabled={!answer.trim()} onClick={async () => {
              const h = lessons.exerciseHint(ex, answer);
              if (h === null) { const r = await lessons.complete(lesson.id, answer); if (!r.ok) return setError(r.error.message); }
              setHint(h);
            }}>Check</button>
          ) : ex.type === 'poem' ? (
            <button className="btn" onClick={async () => {
              const made = await poems.create();
              if (!made.ok) return setError(made.error.message);
              await poems.save(made.value.id, answer);
              void navigate(`/poems/${made.value.id}`);
            }}>Open it in the poem editor</button>
          ) : <NextLesson number={lesson.number + 1} />}
        </div>
      </section>
    </Page>
  );
}

function NextLesson({ number }: { number: number }) {
  const next = useLiveQuery(() => db.poem_lessons.where('number').equals(number).first(), [number]);
  return next ? <Link className="btn" to={`/poems/lessons/${next.id}`}>Next lesson: {next.title}</Link> : <Link className="btn" to="/poems">Go to Poems</Link>;
}
