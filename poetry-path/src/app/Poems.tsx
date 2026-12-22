import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useProgress, useSettings } from '../components/hooks';
import { PoemResult } from '../components/PoemResult';
import { Empty, Loading, Note, Page } from '../components/ui';
import { db } from '../db/db';
import * as lessons from '../engine/lessons';
import * as poems from '../engine/poems';
import type { Progress } from '../engine/progress';
import { CHECKLIST, POETS, PROMPTS, UNLOCK_DAYS, UNLOCK_WORDS } from '../shared/constants';
import { dayOf, showDay } from '../shared/dates';
import type { PoemVersion } from '../shared/schemas';
import { LessonList } from './Lessons';

export function Locked({ progress }: { progress: Progress }) {
  const bars = [['Words learned', progress.learned, UNLOCK_WORDS], ['Days completed', progress.completed.length, UNLOCK_DAYS]] as const;
  return (
    <div className="grid gap-6">
      <p className="text-lg">Poems open when you have learned {UNLOCK_WORDS} words or completed {UNLOCK_DAYS} days, whichever comes first.</p>
      {bars.map(([label, n, of]) => (
        <div key={label}>
          <p className="flex justify-between"><span className="font-semibold">{label}</span><span>{n} of {of}</span></p>
          <progress className="mt-1 h-2.5 w-full overflow-hidden rounded-full accent-btn" aria-label={label} value={n} max={of} />
        </div>
      ))}
      <Link to="/settings" className="btn-text justify-self-start">Open them early in Settings</Link>
    </div>
  );
}

/** The same prompt all day. */
const promptFor = (day: string) => PROMPTS[Math.floor(Date.parse(day) / 86_400_000) % PROMPTS.length]!;

export function PoemsScreen() {
  const progress = useProgress(), settings = useSettings(), navigate = useNavigate();
  const data = useLiveQuery(async () => ({ list: await poems.list(), lessons: await lessons.list() }), []);
  const [error, setError] = useState('');
  if (!progress || !settings || !data) return <Loading />;
  if (!progress.poemsUnlocked) return <Page title="Poems"><Locked progress={progress} /></Page>;
  const prompt = promptFor(progress.today);
  const make = async (text: string) => {
    const r = await poems.create(text);
    if (r.ok) void navigate(`/poems/${r.value.id}`); else setError(r.error.message);
  };
  const doneAll = data.lessons.every((l) => l.progress);
  return (
    <Page title="Poems">
      <section className="rounded-2xl bg-deep px-5 py-6 text-white">
        <h2 className="text-deepsoft">Today’s idea</h2>
        <p className="mt-1 font-verse text-2xl leading-snug">{prompt}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button className="btn !bg-white !text-[#0b4a50]" onClick={() => void make(prompt)}>Write about this</button>
          <button className="btn-line" onClick={() => void make('')}>Empty page</button>
        </div>
      </section>
      {error && <div className="mt-4"><Note tone="bad">{error}</Note></div>}
      {!doneAll && <section className="mt-9"><h2 className="mb-3 text-2xl font-bold">Lessons</h2><LessonList list={data.lessons} /></section>}
      <section className="mt-9">
        <h2 className="mb-3 text-2xl font-bold">My poems</h2>
        {data.list.length ? (
          <ul className="card rows px-4">
            {data.list.map(({ poem, versions, words }) => (
              <li key={poem.id}><Link to={`/poems/${poem.id}`} className="block py-3">
                <span className="block font-verse text-2xl leading-tight">{poems.titleOf(poem)}</span>
                <span className="text-soft">{showDay(dayOf(new Date(poem.updated_at), settings.timezone))} · {versions === 1 ? '1 version' : `${versions} versions`}{words.length > 0 && ` · uses ${words.join(', ')}`}</span>
              </Link></li>
            ))}
          </ul>
        ) : <Empty text="Your poems will be here." />}
      </section>
      {doneAll && <Link to="/poems/lessons" className="btn-text mt-6">Read the lessons again</Link>}
      <p className="mt-6 text-soft">Poets to read: {POETS.join(', ')}.</p>
    </Page>
  );
}

function Version({ v, zone }: { v: PoemVersion; zone: string }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-soft">{showDay(dayOf(new Date(v.created_at), zone))}</p>
      <p className="mt-2 font-verse text-lg leading-relaxed whitespace-pre-wrap">{v.text}</p>
      <div className="mt-4 border-t border-line pt-3"><PoemResult check={v.checks_json} short /></div>
      <ul className="mt-3 text-sm">{CHECKLIST.filter((c) => v.checklist_json[c.id]).map((c) => <li key={c.id}>✅ {c.text}</li>)}</ul>
    </div>
  );
}

export function ComparePoemScreen() {
  const { id = '' } = useParams();
  const settings = useSettings();
  const data = useLiveQuery(async () => ({ poem: await db.poems.get(id), all: await poems.versions(id) }), [id]);
  const [pick, setPick] = useState<[number, number]>();
  if (!data || !settings) return <Loading />;
  const { poem, all } = data;
  if (!poem || all.length < 2) return <Page title="Compare" back={poem ? `/poems/${id}` : '/poems'}><Empty text="Check your poem two times to compare versions." /></Page>;
  const at = pick ?? [all.length - 2, all.length - 1];
  return (
    <Page title={poems.titleOf(poem)} back={`/poems/${id}`}>
      <div className="grid grid-cols-2 gap-4 sm:gap-8">
        {([0, 1] as const).map((side) => (
          <div key={side} className="min-w-0">
            <select aria-label={side ? 'Right version' : 'Left version'} className="field mb-3" value={at[side]} onChange={(e) => { const next: [number, number] = [...at]; next[side] = Number(e.target.value); setPick(next); }}>
              {all.map((v, i) => <option key={v.id} value={i}>Version {v.version_no}</option>)}
            </select>
            <Version v={all[at[side]]!} zone={settings.timezone} />
          </div>
        ))}
      </div>
    </Page>
  );
}
