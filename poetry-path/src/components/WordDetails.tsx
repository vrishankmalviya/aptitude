import { useState } from 'react';
import * as pronunciation from '../engine/pronunciation';
import type { Word } from '../shared/schemas';
import { isRecognitionSupported, listen } from '../services/speech';
import { PlayButton, Respelling } from './ui';

const SCORE = { good: 'Good', almost: 'Almost', retry: 'Try again' };

/** Record the word and see how close it was. Hidden where the browser cannot listen. */
function Record({ word }: { word: Word }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ score: keyof typeof SCORE; heard: string }>();
  const [error, setError] = useState('');
  if (!isRecognitionSupported()) return null;
  async function run() {
    setBusy(true); setError(''); setResult(undefined);
    const heard = await listen();
    if (!heard.ok) setError(heard.error.message);
    else {
      // Of the browser's guesses, keep the one closest to the word.
      const rank = { good: 0, almost: 1, retry: 2 };
      const best = [...heard.value].sort((a, b) => rank[pronunciation.scoreHeard(word.word, a)] - rank[pronunciation.scoreHeard(word.word, b)])[0] ?? '';
      const r = await pronunciation.score(word.id, best);
      if (r.ok) setResult({ score: r.value.score, heard: r.value.heard_text }); else setError(r.error.message);
    }
    setBusy(false);
  }
  return (
    <div className="mt-4">
      <button className="btn-line" onClick={() => void run()} disabled={busy}>{busy ? 'Listening… say the word' : 'Record myself'}</button>
      <div role="status" className="mt-2">
        {result && <p className={`font-semibold ${result.score === 'good' ? 'text-leaf' : 'text-pen'}`}>{SCORE[result.score]}{result.score !== 'good' && `. I heard “${result.heard}”.`}</p>}
        {error && <p className="text-pen">{error}</p>}
      </div>
    </div>
  );
}

export function WordDetails({ word, hindi }: { word: Word; hindi: boolean }) {
  return (
    <article>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-verse text-6xl leading-none">{word.word}</h2>
          <p className="mt-3 text-xl"><Respelling word={word} /></p>
          <p className="text-soft">{word.ipa} · {word.part_of_speech}</p>
        </div>
        <PlayButton big text={word.word} label={`Play “${word.word}”`} />
      </div>
      <div className="mt-6">
        {hindi && <p lang="hi" className="font-verse text-3xl leading-snug">{word.meaning_hi}</p>}
        <p className="text-xl">{word.meaning_en}</p>
      </div>
      <div className="mt-6 flex items-center justify-between gap-4 border-t border-line pt-5">
        <p className="text-lg">{word.example}</p>
        <PlayButton text={word.example} label="Play the example" />
      </div>
      <p className="mt-4 text-soft"><strong className="text-ink">In a poem:</strong> {word.poetic_use}</p>
      <ul className="mt-5 list-disc border-t border-line pt-5 pl-5">
        {pronunciation.tipsFor(word).map((t) => <li key={t}>{t}</li>)}
      </ul>
      <Record word={word} />
    </article>
  );
}
