import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useOnline, useSettings, useToday } from '../components/hooks';
import { MistakeList } from '../components/Mistakes';
import { Empty, Loading, Note, Page, PlayButton, Steps } from '../components/ui';
import { WordDetails } from '../components/WordDetails';
import * as practice from '../engine/practice';
import * as words from '../engine/words';
import { MAX_SENTENCE } from '../shared/constants';
import type { Sentence, Word } from '../shared/schemas';

export function NewWordsScreen() {
  const today = useToday(), settings = useSettings(), navigate = useNavigate();
  const [at, setAt] = useState<number>();
  const [error, setError] = useState('');
  if (!today || !settings) return <Loading />;
  const list = today.words, said = today.set?.said_ids ?? [];
  if (!list.length) return <Page title="New words" back="/today"><Empty text="There are no new words today." to="/today" action="Go to Today" /></Page>;
  // Start at the first word that has not been said yet.
  const first = list.findIndex((w) => !said.includes(w.id));
  const i = Math.min(at ?? Math.max(0, first), list.length - 1), word = list[i]!;
  const forward = () => { if (i + 1 < list.length) { setAt(i + 1); window.scrollTo(0, 0); } else void navigate('/write'); };
  return (
    <Page title="New words" back="/today">
      <Steps at={i} of={list.length} />
      <WordDetails key={word.id} word={word} hindi={settings.hindi_support} />
      <div className="mt-8 grid gap-2">
        {error && <Note tone="bad">{error}</Note>}
        <button className="btn" onClick={async () => {
          const r = await words.markSaid(word.id);
          if (r.ok) forward(); else setError(r.error.message);
        }}>{said.includes(word.id) ? 'Next' : 'I said it 3 times'}</button>
        <div className="flex justify-between">
          <button className="btn-text" disabled={i === 0} style={{ visibility: i ? 'visible' : 'hidden' }} onClick={() => setAt(i - 1)}>Word before</button>
          <button className="btn-text" onClick={async () => {
            setAt(i);
            const r = await words.markKnown(word.id);
            if (!r.ok) setError(r.error.message); else window.scrollTo(0, 0);
          }}>I already know this</button>
        </div>
      </div>
    </Page>
  );
}

function Writer({ word, hindi, last, onNext }: { word: Word; hindi: boolean; last: boolean; onNext: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<Sentence>();
  const [match, setMatch] = useState<boolean>();
  const online = useOnline();
  const check = saved?.check_json;
  async function run() {
    setBusy(true); setError(''); setMatch(undefined);
    const r = await practice.checkSentence(word.id, text);
    if (r.ok) setSaved(r.value); else setError(r.error.message);
    setBusy(false);
  }
  const changed = !!saved && text.trim() !== saved.text;
  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-verse text-5xl leading-none">{word.word}</h2>
          <p className="mt-2 text-lg text-soft">{hindi && <span lang="hi">{word.meaning_hi} · </span>}{word.meaning_en}</p>
        </div>
        <PlayButton text={word.word} label={`Play “${word.word}”`} />
      </div>
      <form className="mt-6" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <label className="grid gap-1.5 font-semibold">Write one sentence with “{word.word}”
          <textarea className="field font-normal" rows={3} maxLength={MAX_SENTENCE} value={text} lang="en" onChange={(e) => setText(e.target.value)}
            autoCorrect="off" spellCheck={false} />
        </label>
        <button className={`mt-3 w-full ${saved && !changed ? 'btn-line' : 'btn'}`} disabled={busy || !text.trim()}>{busy ? 'Checking…' : saved ? 'Check again' : 'Check my sentence'}</button>
      </form>
      <div aria-live="polite" className="mt-5 grid gap-4">
        {error && <Note tone="bad">{error}</Note>}
        {check && (
          <>
            {!check.target_word.present && <Note tone="bad">The word “{word.word}” is not in your sentence. Add it and check again.</Note>}
            <section className="card px-4 py-2" aria-label="Check result">
              <MistakeList key={saved.id} items={check.mistakes} hindi={hindi} />
              {check.good.length > 0 && <ul className={`py-3 ${check.mistakes.length ? 'border-t border-line' : ''}`}>{check.good.map((g) => <li key={g}><span aria-hidden="true">✅ </span>{g}</li>)}</ul>}
              {!check.grammar_checked && <p className="border-t border-line py-3 text-soft">Grammar not checked: {online ? 'try again later' : 'you are offline'}.</p>}
            </section>
            <section>
              <p className="text-soft">Compare with the model sentence:</p>
              <p className="mt-1 font-verse text-2xl leading-snug">{check.model_sentence}</p>
              <p className="mt-4 font-semibold">Did you use “{word.word}” with the same meaning?</p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                {([[true, 'My use matches'], [false, 'I need to fix it']] as const).map(([value, label]) => (
                  <button key={label} aria-pressed={match === value} className={match === value ? 'btn' : 'btn-line'}
                    onClick={async () => { const r = await practice.setMeaningOk(saved.id, value); if (r.ok) setMatch(value); else setError(r.error.message); }}>{label}</button>
                ))}
              </div>
              {match === false && <p className="mt-3 text-soft">Change your sentence above and check it again.</p>}
            </section>
            {check.target_word.present && !changed && match && <button className="btn" onClick={onNext}>{last ? 'Finish' : 'Next word'}</button>}
          </>
        )}
      </div>
    </>
  );
}

export function SentencesScreen() {
  const today = useToday(), settings = useSettings();
  if (!today || !settings) return <Loading />;
  if (!today.words.length) return <Page title="Sentences" back="/today"><Empty text="There are no sentences to write today." to="/today" action="Go to Today" /></Page>;
  return <SentenceRun list={today.words} written={today.set?.written_ids ?? []} hindi={settings.hindi_support} />;
}

function SentenceRun({ list, written, hindi }: { list: Word[]; written: string[]; hindi: boolean }) {
  // The place is kept here, because checking a sentence changes the list of finished words.
  const [i, setI] = useState(() => list.findIndex((w) => !written.includes(w.id)));
  const navigate = useNavigate();
  const word = list[i];
  if (!word) return <Page title="Sentences" back="/today"><Empty text="You wrote a sentence for every word today." to="/today" action="Go to Today" /></Page>;
  const next = list.findIndex((w) => w.id !== word.id && !written.includes(w.id));
  return (
    <Page title="Sentences" back="/today">
      <Steps at={i} of={list.length} />
      <Writer key={word.id} word={word} hindi={hindi} last={next < 0} onNext={() => { if (next < 0) void navigate('/today'); else { setI(next); window.scrollTo(0, 0); } }} />
      <Link to="/learn" className="btn-text mt-6 text-soft">See the word cards again</Link>
    </Page>
  );
}
