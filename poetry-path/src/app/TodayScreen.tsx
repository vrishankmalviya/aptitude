import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { HomeLink, CheckIcon, GearIcon, Loading } from '../components/ui';
import { useProgress, useSettings, useToday } from '../components/hooks';
import { useSync, useSyncStatus } from '../components/SyncPanel';
import { EXPORT_REMINDER_DAYS } from '../shared/constants';
import { addDays, dayOf, showDay, showTime } from '../shared/dates';
import { useEffect } from 'react';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function Row({ to, done, next, title, note }: { to?: string; done?: boolean; next?: boolean; title: string; note: ReactNode }) {
  const inside = (
    <>
      <span className={`grid size-8 shrink-0 place-items-center rounded-full border-[1.5px] ${done ? 'border-leaf bg-leafbg text-leaf' : 'border-soft'}`}>{done && <CheckIcon className="size-5" />}</span>
      <span className="flex-1 py-3"><span className="block text-lg leading-snug font-semibold">{title}</span><span className="block text-soft">{note}</span></span>
      {next && <span className="btn">Start</span>}
    </>
  );
  return <li>{to ? <Link to={to} className="flex min-h-16 items-center gap-4 px-4">{inside}</Link> : <div className="flex min-h-16 items-center gap-4 px-4">{inside}</div>}</li>;
}

export function TodayScreen() {
  const today = useToday(), settings = useSettings(), progress = useProgress(), synced = useSync(), syncStatus = useSyncStatus();
  useEffect(() => { document.title = 'Today · Poetry Path'; }, []);
  if (!today || !settings || !progress) return <Loading />;
  const { set, words } = today;
  const said = set?.said_ids.length ?? 0, written = set?.written_ids.length ?? 0, n = words.length;
  const reviews = set?.review_ids.length ?? 0, reviewsDone = reviews - today.reviewsLeft.length;
  const quizDone = !!today.quiz?.completed_at;
  // The first unfinished step gets the button.
  const next = today.reviewsLeft.length ? 'review' : set?.kind === 'quiz' ? (quizDone ? '' : 'quiz') : said < n ? 'learn' : written < n ? 'write' : '';
  const oldBackup = synced === null && progress.completed.length > 0 &&
    dayOf(new Date(settings.last_export_at ?? settings.created_at), settings.timezone) < addDays(today.day, -EXPORT_REMINDER_DAYS);

  return (
    <main className="pb-28 sm:pb-12">
      <section className="bg-deep text-white">
        <div className="mx-auto max-w-2xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-9 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <HomeLink />
            <p className="flex-1 text-deepsoft">{showDay(today.day, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <Link to="/settings" aria-label="Settings" className="-mr-3 grid size-12 place-items-center"><GearIcon /></Link>
          </div>
          <h1 className="text-xl font-semibold">{today.done ? 'Day complete. Well done' : 'Hello'}{settings.name && `, ${settings.name}`}</h1>

          {!today.open && <p className="mt-7 font-verse text-4xl leading-tight">Your new words will be ready at {showTime(settings.reminder_time)}.</p>}
          {n > 0 && (
            // Today's words, set out like a poem.
            <ol className="mt-6 font-verse text-[2.6rem] leading-[1.22] sm:text-5xl" aria-label="Today’s words">
              {words.map((w, i) => {
                const done = set!.said_ids.includes(w.id) && set!.written_ids.includes(w.id);
                return (
                  <li key={w.id} className={['', 'pl-8', 'pl-3', 'pl-14', 'pl-6'][i % 5]}>
                    <Link to={`/words/${w.id}`} className="inline-flex items-center gap-3">{w.word}{done && <><CheckIcon className="size-6 text-deepsoft" /><span className="sr-only">done</span></>}</Link>
                  </li>
                );
              })}
            </ol>
          )}
          {set?.kind === 'quiz' && <p className="mt-7 font-verse text-4xl leading-tight">{quizDone ? `You got ${today.quiz!.score} of ${today.quiz!.total} in this week’s quiz.` : 'It is Sunday. No new words today, only the weekly quiz.'}</p>}
          {set?.kind === 'words' && n === 0 && <p className="mt-7 font-verse text-4xl leading-tight">You have met every word in the list.</p>}

          <p className="mt-7 flex flex-wrap gap-x-6 gap-y-1 text-deepsoft">
            <span><strong className="text-xl text-white">{progress.current}</strong> day streak</span>
            <span><strong className="text-xl text-white">{progress.learned}</strong> {progress.learned === 1 ? 'word' : 'words'} learned</span>
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-2xl px-4 sm:px-6">
        {set && (
          <ul className="card rows -mt-4 overflow-hidden" aria-label="Steps for today">
            {reviews > 0 && <Row to={next === 'review' ? '/review' : undefined} done={!today.reviewsLeft.length} next={next === 'review'} title="Review old words" note={`${reviewsDone} of ${reviews} done`} />}
            {set.kind === 'quiz' && <Row to={next === 'quiz' || quizDone ? '/quiz' : undefined} done={quizDone} next={next === 'quiz'} title="Weekly quiz" note={quizDone ? 'See your answers' : '18 questions'} />}
            {n > 0 && <Row to="/learn" done={said === n} next={next === 'learn'} title="Learn new words" note={`${said} of ${n} said aloud`} />}
            {n > 0 && <Row to={said ? '/write' : undefined} done={written === n} next={next === 'write'} title="Write a sentence for each" note={`${written} of ${n} written`} />}
          </ul>
        )}
        {today.done && (
          <div className="mt-6 flex flex-wrap gap-3">
            {progress.poemsUnlocked && <Link to="/poems" className="btn">Write a poem</Link>}
            <Link to="/mistakes" className={progress.poemsUnlocked ? 'btn-line' : 'btn'}>Practise my mistakes</Link>
          </div>
        )}
        <Link to="/mistakes/add" className="btn-text mt-4">Add a correction from a teacher or a book</Link>
        {oldBackup && (
          <p className="card mt-4 px-4 py-3">
            {settings.last_export_at ? 'Your last backup is more than a week old.' : `You have ${plural(progress.completed.length, 'day')} of work here and no backup.`} A browser can clear its data.{' '}
            <Link to="/settings" className="font-semibold underline underline-offset-4">Turn on sync or save a file</Link>
          </p>
        )}
        {synced && syncStatus.error && !['offline', 'busy'].includes(syncStatus.error.code) && (
          <p className="card mt-4 px-4 py-3"><span className="text-pen">Sync has stopped. {syncStatus.error.message}</span>{' '}
            <Link to="/settings" className="font-semibold underline underline-offset-4">Open Settings</Link></p>
        )}
      </div>
    </main>
  );
}
