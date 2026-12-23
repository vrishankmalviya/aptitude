import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useSettings } from '../components/hooks';
import { Empty, Loading, Page } from '../components/ui';
import { WordDetails } from '../components/WordDetails';
import { db } from '../db/db';
import * as pronunciation from '../engine/pronunciation';
import * as words from '../engine/words';
import { showDay } from '../shared/dates';

type Filter = words.WordState | 'all' | 'again';
const FILTERS: [Filter, string][] = [['all', 'All'], ['learning', 'Learning'], ['learned', 'Learned'], ['hard', 'Hard'], ['known', 'Knew before'], ['again', 'Say again']];
const LABEL = { learning: 'Learning', learned: 'Learned', hard: 'Hard', known: 'Knew before' };

export function WordsScreen() {
  const settings = useSettings();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const data = useLiveQuery(async () => ({ all: await words.list({ q }), again: await pronunciation.practiceAgain() }), [q]);
  if (!data || !settings) return <Loading />;
  const list = data.all.filter((x) => filter === 'all' || (filter === 'again' ? data.again.includes(x.word.id) : x.state === filter));
  return (
    <Page title="My words">
      <label className="sr-only" htmlFor="find">Search in English or Hindi</label>
      <input id="find" type="search" className="field" placeholder="Search in English or Hindi" value={q} onChange={(e) => setQ(e.target.value)} />
      <div role="group" aria-label="Show" className="my-4 flex flex-wrap gap-2">
        {FILTERS.map(([id, name]) => (
          <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}
            className={`min-h-11 rounded-lg border-[1.5px] px-3.5 ${filter === id ? 'border-btn bg-btn font-semibold text-btnink' : 'border-line bg-card'}`}>{name}</button>
        ))}
      </div>
      {list.length ? (
        <ul className="card rows px-4">
          {list.map(({ word, state, user }) => (
            <li key={word.id}>
              <Link to={`/words/${word.id}`} className="flex min-h-16 items-center justify-between gap-4 py-2.5">
                <span><span className="block font-verse text-2xl leading-tight">{word.word}</span><span className="text-soft">{settings.hindi_support ? <span lang="hi">{word.meaning_hi}</span> : word.meaning_en}</span></span>
                <span className="shrink-0 text-right text-sm text-soft"><span className={state === 'hard' ? 'text-pen' : state === 'learned' ? 'text-leaf' : ''}>{LABEL[state]}</span>{user.next_review_on && <><br />Review {showDay(user.next_review_on)}</>}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : q || filter !== 'all'
        ? <Empty text={filter === 'again' && !q ? 'Words you record and do not say well yet will be here.' : 'No words match.'} />
        : <Empty text="Words appear here once you meet them." to="/today" action="See today’s words" />}
    </Page>
  );
}

export function WordScreen() {
  const { id = '' } = useParams();
  const settings = useSettings();
  const data = useLiveQuery(async () => ({
    word: await db.words.get(id),
    sentences: (await db.sentences.where('word_id').equals(id).sortBy('created_at')).reverse().slice(0, 5),
  }), [id]);
  if (!data || !settings) return <Loading />;
  if (!data.word) return <Page title="Word" back="/words"><Empty text="This word was not found." to="/words" action="See my words" /></Page>;
  return (
    <Page title="Word card" back="/words">
      <WordDetails word={data.word} hindi={settings.hindi_support} />
      {data.sentences.length > 0 && (
        <section className="mt-8 border-t border-line pt-5">
          <h2 className="text-xl font-bold">Your sentences</h2>
          <ul className="mt-2 grid gap-2">{data.sentences.map((s) => <li key={s.id}>{s.text}</li>)}</ul>
        </section>
      )}
    </Page>
  );
}
