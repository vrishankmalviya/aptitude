import { useState } from 'react';
import { ReminderButton, VoicePicker } from '../components/SettingsFields';
import * as settings from '../engine/settings';
import { config } from '../shared/config';
import { Note } from '../components/ui';

export function SetupScreen() {
  const [name, setName] = useState('');
  const [time, setTime] = useState<string>(config.reminderTime);
  const [voice, setVoice] = useState('');
  const [hindi, setHindi] = useState(true);
  const [error, setError] = useState('');
  return (
    <main className="min-h-dvh bg-deep text-white">
      <form className="mx-auto max-w-md px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-12" onSubmit={async (e) => {
        e.preventDefault();
        const r = await settings.update({ name: name.trim(), reminder_time: time || config.reminderTime, voice, hindi_support: hindi, setup_done: true });
        if (!r.ok) setError(r.error.message);
      }}>
        <h1 className="font-verse text-5xl leading-none">Poetry Path</h1>
        <p className="mt-4 text-lg text-deepsoft">Learn 5 English words a day. In a few weeks, write poems with them.</p>
        <div className="mt-9 grid gap-6">
          <label className="grid gap-1.5 font-semibold">Your name
            <input className="field" value={name} maxLength={60} autoComplete="given-name" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="grid gap-1.5 font-semibold">When should new words be ready?
            <input className="field" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <VoicePicker value={voice} onChange={setVoice} />
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input type="checkbox" className="size-6 accent-white" checked={hindi} onChange={(e) => setHindi(e.target.checked)} />
            <span>Show Hindi meanings <span lang="hi">(हिंदी)</span></span>
          </label>
          <ReminderButton time={time} />
          {error && <Note tone="bad">{error}</Note>}
          <button className="btn !bg-white !text-[#0b4a50]">Start</button>
          <p className="text-sm text-deepsoft">No account needed. Your words and poems stay in this browser.</p>
        </div>
      </form>
    </main>
  );
}
