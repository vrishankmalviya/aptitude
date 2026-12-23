import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router';
import { useProgress } from '../components/hooks';
import { GearIcon, Loading, Page } from '../components/ui';
import * as mistakes from '../engine/mistakes';
import * as rules from '../engine/rules';
import { addDays, showDay, weekday } from '../shared/dates';

/** New words said on each of the last 14 days. */
function WordsChart({ days }: { days: { day: string; count: number }[] }) {
  const [hover, setHover] = useState<number>();
  const max = Math.max(5, ...days.map((d) => d.count)), W = 560, H = 130, slot = W / days.length;
  const shown = days[hover ?? days.length - 1]!;
  return (
    <figure>
      <figcaption className="flex justify-between gap-3"><span className="font-semibold">New words each day</span><span className="text-soft">{showDay(shown.day, { weekday: 'short', day: 'numeric', month: 'short' })}: {shown.count}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H + 1}`} className="mt-2 w-full" role="img" aria-label={`New words on the last 14 days: ${days.map((d) => `${showDay(d.day)} ${d.count}`).join(', ')}`} onPointerLeave={() => setHover(undefined)}>
        {days.map((d, i) => {
          const h = (d.count / max) * (H - 6), x = i * slot + slot * 0.2, w = slot * 0.6;
          return (
            <g key={d.day} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" />
              {d.count > 0 && <path d={`M${x} ${H}v${-(h - 4)}q0-4 4-4h${w - 8}q4 0 4 4v${h - 4}z`} className="fill-btn" opacity={hover === undefined || hover === i ? 1 : 0.45} />}
            </g>
          );
        })}
        <line x1="0" x2={W} y1={H} y2={H} className="stroke-line" />
      </svg>
      <p aria-hidden="true" className="flex justify-between text-sm text-soft"><span>{showDay(days[0]!.day)}</span><span>Today</span></p>
    </figure>
  );
}

/** The last 5 weeks, Monday first. */
function StreakCalendar({ today, completed }: { today: string; completed: string[] }) {
  const monday = addDays(today, -((weekday(today) + 6) % 7) - 28);
  const done = new Set(completed);
  return (
    <div>
      <h2 className="font-semibold">Completed days</h2>
      <ol className="mt-2 grid grid-cols-7 gap-1.5 text-center text-sm">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <li key={`h${i}`} aria-hidden="true" className="text-soft">{d}</li>)}
        {Array.from({ length: 35 }, (_, i) => addDays(monday, i)).map((day) => (
          <li key={day} aria-label={`${showDay(day)}${done.has(day) ? ', completed' : ''}`}
            className={`grid h-10 place-items-center rounded-lg tabular-nums ${done.has(day) ? 'bg-btn font-bold text-btnink' : day > today ? 'text-soft' : 'bg-card'} ${day === today ? 'outline-2 outline-offset-1 outline-btn' : ''}`}>{Number(day.slice(8))}</li>
        ))}
      </ol>
    </div>
  );
}

export function ProgressScreen() {
  const p = useProgress();
  const top = useLiveQuery(async () => {
    const all = await rules.list();
    return (await mistakes.summary()).slice(0, 5).map((m) => ({ ...m, title: all.find((r) => r.rule_id === m.rule_id)?.title ?? m.last.note }));
  }, []);
  if (!p || !top) return <Loading />;
  return (
    <Page title="My progress" action={<Link to="/settings" aria-label="Settings" className="-mr-3 grid size-12 place-items-center"><GearIcon /></Link>}>
      <dl className="mb-8 grid grid-cols-3 gap-3">
        {([[p.current, 'day streak'], [p.longest, 'longest streak'], [p.learned, 'words learned']] as const).map(([n, label]) => (
          <div key={label} className="flex flex-col-reverse"><dt className="leading-tight text-soft">{label}</dt><dd className="font-verse text-5xl leading-none">{n}</dd></div>
        ))}
      </dl>
      <div className="grid gap-9">
        <StreakCalendar today={p.today} completed={p.completed} />
        <WordsChart days={p.wordsPerDay} />
        <section>
          <h2 className="font-semibold">Weekly quiz</h2>
          {p.quizzes.length ? (
            <ul className="rows mt-1">{p.quizzes.slice(-6).reverse().map((q) => <li key={q.id} className="flex justify-between py-2.5"><span>Week of {showDay(q.week_start)}</span><strong>{q.score} of {q.total}</strong></li>)}</ul>
          ) : <p className="mt-1 text-soft">Your first quiz is on Sunday.</p>}
        </section>
        <section>
          <h2 className="font-semibold">Most common mistakes</h2>
          {top.length ? (
            <ul className="rows mt-1">{top.map((m) => <li key={m.rule_id}><Link to={`/mistakes/${encodeURIComponent(m.rule_id)}`} className="flex min-h-12 items-center justify-between gap-4 py-2"><span className="underline underline-offset-4">{m.title}</span><strong>{m.count}</strong></Link></li>)}</ul>
          ) : <p className="mt-1 text-soft">None yet.</p>}
        </section>
      </div>
    </Page>
  );
}
