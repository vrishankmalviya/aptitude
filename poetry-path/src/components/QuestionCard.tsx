import { useEffect } from 'react';
import type { Question } from '../shared/schemas';
import { speak } from '../services/speech';
import { CheckIcon, PlayButton } from './ui';

const ASK: Record<Question['type'], string> = {
  meaning_to_word: 'Which word means this?',
  word_to_meaning: 'What does this word mean?',
  fill_blank: 'Which word fits?',
  listen: 'Listen. Which word do you hear?',
  rule: 'Choose the right answer.',
};

const isHindi = (s: string) => /[\u0900-\u097F]/.test(s);

/** One question. With `reveal`, the right answer shows as soon as one is chosen. */
export function QuestionCard({ q, given, onAnswer, reveal }: { q: Question; given?: string; onAnswer: (a: string) => void; reveal?: boolean }) {
  useEffect(() => { if (q.type === 'listen') speak(q.prompt); }, [q]);
  const shown = reveal && given !== undefined;
  return (
    <section>
      <p className="text-soft">{ASK[q.type]}</p>
      {q.type === 'listen'
        ? <div className="my-6 flex justify-center"><PlayButton big text={q.prompt} label="Play the word again" /></div>
        : <h2 className="mt-2 mb-6 font-verse text-3xl leading-snug">{q.prompt}</h2>}
      <div className="grid gap-2.5" role="group" aria-label="Answers">
        {q.options.map((o) => {
          const right = shown && o === q.answer, wrong = shown && o === given && !right;
          return (
            <button key={o} disabled={shown} aria-pressed={given === o} lang={isHindi(o) ? 'hi' : undefined} onClick={() => onAnswer(o)}
              className={`flex min-h-14 items-center justify-between gap-3 rounded-xl border-[1.5px] px-4 py-2 text-left text-lg ${
                right ? 'border-leaf bg-leafbg font-semibold text-leaf' : wrong ? 'border-pen bg-penbg text-pen line-through' : given === o ? 'border-btn bg-btn text-btnink' : 'border-line bg-card'}`}>
              {o}{right && <CheckIcon />}
            </button>
          );
        })}
      </div>
    </section>
  );
}
