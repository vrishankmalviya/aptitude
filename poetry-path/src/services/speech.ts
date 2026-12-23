/* The browser's own speech. Listening is not available everywhere. */
import { fail, ok, type Result } from '../shared/result';

interface Recognition extends EventTarget {
  lang: string; maxAlternatives: number; interimResults: boolean;
  start(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionClass = new () => Recognition;

const recognitionClass = () => {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const isRecognitionSupported = () => !!recognitionClass();
export const isSpeechSupported = () => 'speechSynthesis' in window;

export const englishVoices = () =>
  isSpeechSupported() ? speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang)) : [];

/** The chosen voice, or an Indian or British English one. */
export function pickVoice(voices: SpeechSynthesisVoice[], chosen = ''): SpeechSynthesisVoice | undefined {
  const lang = (code: string) => voices.find((v) => v.lang.replace('_', '-').toLowerCase() === code);
  return voices.find((v) => v.voiceURI === chosen) ?? lang('en-in') ?? lang('en-gb') ?? voices[0];
}

let chosenVoice = '';
export const setVoice = (uri: string) => { chosenVoice = uri; };

export function speak(text: string, { rate = 0.85 } = {}): void {
  if (!isSpeechSupported()) return;
  speechSynthesis.cancel();
  const say = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(englishVoices(), chosenVoice);
  if (voice) say.voice = voice;
  say.lang = voice?.lang ?? 'en-GB';
  say.rate = rate;
  speechSynthesis.speak(say);
}

/** Records one word. Returns what the browser may have heard, best guess first. */
export function listen(): Promise<Result<string[]>> {
  const Class = recognitionClass();
  if (!Class) return Promise.resolve(fail('not_supported', 'This browser cannot listen.'));
  if (isSpeechSupported()) speechSynthesis.cancel();
  return new Promise((resolve) => {
    const rec = new Class();
    rec.lang = 'en-IN';
    rec.maxAlternatives = 5;
    rec.interimResults = false;
    rec.onresult = (e) => resolve(ok(Array.from(e.results[0] ?? [], (a) => a.transcript)));
    rec.onerror = ({ error }) =>
      resolve(
        error === 'not-allowed' || error === 'service-not-allowed' ? fail('not_allowed', 'Allow the microphone in your browser settings. On iPhone, use Safari, not the Home Screen app.')
        : error === 'network' ? fail('offline', 'Recording needs the internet.')
        : fail('nothing_heard', 'I did not hear a word. Try again, a little louder.'));
    rec.onend = () => resolve(fail('nothing_heard', 'I did not hear a word. Try again, a little louder.'));
    try { rec.start(); } catch { resolve(fail('nothing_heard', 'The microphone is busy. Try again.')); }
  });
}
