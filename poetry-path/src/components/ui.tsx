import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Word } from '../shared/schemas';
import { isSpeechSupported, speak } from '../services/speech';

type P = { className?: string };
const icon = (d: string, fill = false) =>
  function Icon({ className = 'size-6' }: P) {
    return (
      <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true" fill={fill ? 'currentColor' : 'none'}
        stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
    );
  };
export const BackIcon = icon('M15 5l-7 7 7 7');
export const SpeakerIcon = icon('M4 9.5v5h3.5L13 19V5L7.5 9.5zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11');
export const CheckIcon = icon('M5 12.5l4.5 4.5L19 7.5');
/** Back to the first screen of the site, where the subjects are. */
export const HomeLink = () => (
  <a href="../" aria-label="All subjects" className="-ml-3 grid size-12 place-items-center"><HomeIcon /></a>
);
const HomeIcon = icon('M3 11.5 12 4l9 7.5M6 9.5V20h12V9.5');
export const GearIcon = icon('M4 7h9M18 7h2M4 17h2M11 17h9M15.5 4.5v5M8.5 14.5v5');
export const TodayIcon = icon('M4 18h16M6.5 14a5.500 5.500 0 0111 0M12 4v2M4.500 8.500l1.500 1.200M19.500 8.500L18 9.700');
export const WordsIcon = icon('M5 4.500h10a4 4 0 014 4v11H9a4 4 0 01-4-4zM9 9h6M9 13h4');
export const PoemsIcon = icon('M20 4C11 4 6 9 5 19M5 19c7 1 13-3 15-15M9 14h5');
export const MistakesIcon = icon('M4 20l1-4L16 5l3 3L8 19zM13.500 7.500l3 3');
export const ProgressIcon = icon('M4 20h16M7 16v-4M12 16V6M17 16v-7');

/** A page with a title. Pass `back` for a step inside a task: it hides the tabs. */
export function Page({ title, back, action, children }: { title: string; back?: string; action?: ReactNode; children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    document.title = `${title} · Poetry Path`;
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [title]);
  return (
    <main ref={main} tabIndex={-1} className={`mx-auto max-w-2xl px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 ${back ? 'pb-10' : 'pb-28 sm:pb-12'}`}>
      <header className="mb-5 flex min-h-12 items-center gap-2">
        {back && (
          <button aria-label="Back" className="-ml-3 grid size-12 place-items-center" onClick={() => navigate(back)}><BackIcon /></button>
        )}
        <h1 className={`flex-1 font-verse leading-tight ${back ? 'text-2xl' : 'text-4xl'}`}>{title}</h1>
        {action}
      </header>
      {children}
    </main>
  );
}

export function Loading() {
  return <p role="status" className="mx-auto max-w-2xl px-6 py-10 text-soft">Loading…</p>;
}

export function Note({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'bad' | 'good' }) {
  const look = { plain: 'bg-card border border-line', bad: 'bg-penbg text-pen', good: 'bg-leafbg text-leaf' }[tone];
  return <div role="status" className={`rounded-xl px-4 py-3 ${look}`}>{children}</div>;
}

export function Empty({ text, to, action }: { text: string; to?: string; action?: string }) {
  return (
    <div className="card px-5 py-8 text-center">
      <p className="mx-auto max-w-sm text-soft">{text}</p>
      {to && <Link to={to} className="btn mt-5">{action}</Link>}
    </div>
  );
}

export function PlayButton({ text, label, big }: { text: string; label: string; big?: boolean }) {
  if (!isSpeechSupported()) return null;
  return (
    <button type="button" aria-label={label} onClick={() => speak(text)}
      className={`grid shrink-0 place-items-center rounded-full border-[1.5px] border-current ${big ? 'size-14' : 'size-11'}`}>
      <SpeakerIcon className={big ? 'size-7' : 'size-5'} />
    </button>
  );
}

/** suh-REEN, with the strong part in bold. */
export function Respelling({ word }: { word: Pick<Word, 'respelling'> }) {
  return (
    <span>
      {word.respelling.split('-').map((part, i) => (
        <span key={i}>{i > 0 && '-'}{part === part.toUpperCase() ? <strong className="underline decoration-2 underline-offset-4">{part}</strong> : part}</span>
      ))}
    </span>
  );
}

export function Steps({ at, of }: { at: number; of: number }) {
  return (
    <div className="mb-6 flex items-center gap-3 text-sm text-soft">
      <div className="flex h-1.5 flex-1 gap-1" aria-hidden="true">
        {Array.from({ length: of }, (_, i) => <span key={i} className={`flex-1 rounded-full ${i < at ? 'bg-btn' : 'bg-line'}`} />)}
      </div>
      <span className="tabular-nums">{Math.min(at + 1, of)} of {of}</span>
    </div>
  );
}
