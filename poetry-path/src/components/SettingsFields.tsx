import { useEffect, useState } from 'react';
import { reminderIcs } from '../services/calendar';
import { download } from '../services/files';
import { englishVoices, isSpeechSupported, setVoice, speak } from '../services/speech';

export function VoicePicker({ value, onChange }: { value: string; onChange: (uri: string) => void }) {
  const [voices, setVoices] = useState(englishVoices);
  useEffect(() => {
    if (!isSpeechSupported()) return;
    const load = () => setVoices(englishVoices());
    load();
    speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => speechSynthesis.removeEventListener?.('voiceschanged', load);
  }, []);
  if (!voices.length) return null;
  return (
    <label className="grid gap-1.5 font-semibold">Voice
      <select className="field" value={value} onChange={(e) => { onChange(e.target.value); setVoice(e.target.value); speak('The lake looked serene in the morning.'); }}>
        <option value="">Choose for me (Indian or British)</option>
        {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
      </select>
    </label>
  );
}

export function ReminderButton({ time }: { time: string }) {
  return (
    <button type="button" className="btn-line justify-self-start" onClick={() => {
      const url = `${location.origin}${import.meta.env.BASE_URL}#/today`;
      download('poetry-path-reminder.ics', reminderIcs(time, url), 'text/calendar');
    }}>Add a daily reminder to my calendar</button>
  );
}
