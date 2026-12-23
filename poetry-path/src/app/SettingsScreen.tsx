import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { ReminderButton, VoicePicker } from '../components/SettingsFields';
import { useProgress, useSettings } from '../components/hooks';
import { SyncSettings, useSync } from '../components/SyncPanel';
import { Loading, Note, Page } from '../components/ui';
import * as engine from '../engine/settings';
import { config } from '../shared/config';
import { UNLOCK_DAYS, UNLOCK_WORDS } from '../shared/constants';
import { dayOf, showDay } from '../shared/dates';
import type { Settings } from '../shared/schemas';
import * as backup from '../services/backup';
import { download } from '../services/files';
import { syncNow } from '../services/sync';
import * as installer from '../services/install';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="grid gap-4 border-t border-line py-6"><h2 className="text-xl font-bold">{title}</h2>{children}</section>;
}

function Toggle({ label, note, checked, onChange }: { label: ReactNode; note?: string; checked: boolean; onChange: (on: boolean) => void }) {
  // Show the change at once. The saved value follows a moment later.
  const [now, setNow] = useState({ saved: checked, on: checked });
  if (now.saved !== checked) setNow({ saved: checked, on: checked });
  return (
    <label className="flex min-h-11 items-start gap-3">
      <input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-btn" checked={now.on} onChange={(e) => { setNow({ ...now, on: e.target.checked }); onChange(e.target.checked); }} />
      <span><span className="font-semibold">{label}</span>{note && <span className="block text-soft">{note}</span>}</span>
    </label>
  );
}

export function SettingsScreen() {
  const s = useSettings(), progress = useProgress(), synced = useSync();
  const canInstall = useSyncExternalStore(installer.subscribe, installer.canInstall);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string }>();
  const [url, setUrl] = useState<string>();
  const [file, setFile] = useState<File>();
  if (!s || !progress) return <Loading />;
  const save = async (patch: Partial<Settings>, text = '') => {
    const r = await engine.update(patch);
    setMessage(r.ok ? (text ? { tone: 'good', text } : undefined) : { tone: 'bad', text: r.error.message });
  };
  const status = message && <Note tone={message.tone}>{message.text}</Note>;
  return (
    <Page title="Settings" back="/today">
      <div className="grid gap-5 pb-6">
        <label className="grid gap-1.5 font-semibold">Your name<input className="field font-normal" maxLength={60} defaultValue={s.name} onBlur={(e) => void save({ name: e.target.value.trim() })} /></label>
        <Toggle label={<>Show Hindi meanings <span lang="hi">(हिंदी)</span></>} checked={s.hindi_support} onChange={(on) => void save({ hindi_support: on })} />
        <VoicePicker value={s.voice} onChange={(voice) => void save({ voice })} />
      </div>
      <Section title="Reminder">
        <label className="grid gap-1.5 font-semibold">New words are ready at<input type="time" className="field font-normal" defaultValue={s.reminder_time} onChange={(e) => { if (e.target.value) void save({ reminder_time: e.target.value }); }} /></label>
        <ReminderButton time={s.reminder_time} />
        <p className="text-soft">This makes a calendar file. Open it to add a daily event. If you change the time, delete the old event first.</p>
      </Section>
      <Section title="Use on all my devices"><SyncSettings /></Section>
      <Section title="Backup file">
        <p className="text-soft">{synced ? 'Your progress is also on GitHub. A file is an extra copy. ' : 'Your data is only in this browser. Save a file every week, and keep it somewhere safe. '}{s.last_export_at ? `Last backup: ${showDay(dayOf(new Date(s.last_export_at), s.timezone))}.` : 'You have not made a backup yet.'}</p>
        <button className="btn justify-self-start" onClick={async () => {
          const r = await backup.exportAll();
          if (!r.ok) return setMessage({ tone: 'bad', text: r.error.message });
          download(r.value.filename, r.value.json, 'application/json');
          setMessage({ tone: 'good', text: 'Backup file saved.' });
        }}>Save a backup file</button>
        <label className="grid gap-1.5 font-semibold">Restore from a file<input type="file" accept=".json,application/json" className="field font-normal" onChange={(e) => { setFile(e.target.files?.[0]); setMessage(undefined); }} /></label>
        {file && (
          <div className="grid gap-3 rounded-xl bg-penbg px-4 py-3">
            <p className="text-pen">This replaces everything {synced ? 'on all your synced devices' : 'in this browser'} with “{file.name}”.</p>
            <div className="flex flex-wrap gap-3">
              <button className="btn" onClick={async () => {
                const r = await backup.importAll(file);
                setFile(undefined);
                if (r.ok) void syncNow();
                setMessage(r.ok ? { tone: 'good', text: `Restored ${r.value.words} words and ${r.value.poems} poems.` } : { tone: 'bad', text: r.error.message });
              }}>Replace my data</button>
              <button className="btn-line" onClick={() => setFile(undefined)}>Cancel</button>
            </div>
          </div>
        )}
        {status}
      </Section>
      {!installer.isInstalled() && (canInstall || installer.isIos()) && (
        <Section title="Put it on your home screen">
          {canInstall
            ? <button className="btn-line justify-self-start" onClick={() => void installer.install()}>Install the app</button>
            : <p className="text-soft">In Safari, tap Share, then “Add to Home Screen”. iPhone keeps the Home Screen app and Safari apart. Turn on sync in both to see the same progress.</p>}
        </Section>
      )}
      <Section title="Poems">
        <Toggle label="Unlock poems now" checked={s.poems_unlocked} onChange={(on) => void save({ poems_unlocked: on })}
          note={`They open by themselves after ${UNLOCK_WORDS} learned words or ${UNLOCK_DAYS} completed days. You have ${progress.learned} words and ${progress.completed.length} days.`} />
      </Section>
      <Section title="Grammar checker">
        <p className="text-soft">Your sentences and poems are sent to LanguageTool to check them. Nothing else is sent. It is a free service that uses rules, not AI.</p>
        <label className="grid gap-1.5 font-semibold">English
          <select className="field font-normal" value={s.lt_language} onChange={(e) => void save({ lt_language: e.target.value as Settings['lt_language'] })}><option value="en-GB">British</option><option value="en-US">American</option></select>
        </label>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void save({ lt_url: (url ?? s.lt_url).trim() || config.ltUrl }, 'Server address saved.'); setUrl(undefined); }}>
          <label className="grid gap-1.5 font-semibold">Server address<input type="url" className="field font-normal" value={url ?? s.lt_url} placeholder={config.ltUrl} onChange={(e) => setUrl(e.target.value)} /></label>
          {url !== undefined && url !== s.lt_url && <button className="btn-line justify-self-start">Save the address</button>}
        </form>
        {s.ignored_rules.length > 0 && (
          <div>
            <h3 className="font-semibold">Mistakes you ignore</h3>
            <ul className="rows">{s.ignored_rules.map((code) => (
              <li key={code} className="flex items-center justify-between gap-3"><span>{code.split(':')[1] ?? code}</span>
                <button className="btn-text" onClick={() => void save({ ignored_rules: s.ignored_rules.filter((c) => c !== code) })}>Show again</button></li>
            ))}</ul>
          </div>
        )}
      </Section>
    </Page>
  );
}
