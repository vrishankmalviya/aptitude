import { useLiveQuery } from 'dexie-react-hooks';
import { useState, useSyncExternalStore } from 'react';
import { db, ONE } from '../db/db';
import * as sync from '../services/sync';
import { Note } from './ui';

const KEY_PAGE = 'https://github.com/settings/tokens/new?scopes=gist&description=Poetry%20Path';

/** Whether this device syncs: undefined while loading. */
export const useSync = () => useLiveQuery(async () => (await db.sync.get(ONE)) ?? null, []);
export const useSyncStatus = () => useSyncExternalStore(sync.watchStatus, sync.getStatus);

export function SyncConnect({ onDone }: { onDone?: (found: boolean) => void }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="grid gap-4">
      <ol className="grid list-decimal gap-2 pl-5">
        <li><a className="font-semibold underline underline-offset-4" href={KEY_PAGE} target="_blank" rel="noreferrer">Make a key on GitHub</a>. Sign in with the same account on every device.</li>
        <li>For Expiration, choose “No expiration”. Leave only “gist” ticked. Tap “Generate token”.</li>
        <li>Copy the key and paste it here.</li>
      </ol>
      <form className="grid gap-3" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError('');
        const r = await sync.connect(key);
        setBusy(false);
        if (r.ok) onDone?.(r.value.found); else setError(r.error.message);
      }}>
        <label className="grid gap-1.5 font-semibold">GitHub key
          <input className="field font-normal" type="password" required autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="ghp_…" value={key} onChange={(e) => setKey(e.target.value)} />
        </label>
        {error && <Note tone="bad">{error}</Note>}
        <button className="btn-line justify-self-start" disabled={busy || !key.trim()}>{busy ? 'Connecting…' : 'Connect this device'}</button>
      </form>
    </div>
  );
}

export function SyncSettings() {
  const state = useSync(), status = useSyncStatus();
  const [found, setFound] = useState<boolean>();
  if (state === undefined) return null;
  const last = state?.last_synced_at && new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(state.last_synced_at));
  if (!state) {
    return (
      <>
        <p className="text-soft">See the same words, streak and poems on every device. Your progress is kept in a secret Gist in your own GitHub account. It is not listed anywhere, but anyone who has its link can read it.</p>
        <SyncConnect onDone={setFound} />
        <p className="text-sm text-soft">The key stays in this browser. It can use only your Gists. Do not share it.</p>
      </>
    );
  }
  return (
    <>
      <p role="status">{status.busy ? 'Syncing…' : status.error ? <span className="text-pen">{status.error.message}</span> : <><strong>Sync is on.</strong> {found === true && 'Your progress is here now. '}{found === false && 'Connect your other devices in the same way. '}{last && `Last sync: ${last}.`}</>}</p>
      <p className="text-soft">Changes reach your other open devices in about 20 seconds.</p>
      {status.error?.code === 'bad_key' && <SyncConnect onDone={setFound} />}
      <div className="flex flex-wrap gap-3">
        <button className="btn" disabled={status.busy} onClick={() => void sync.syncNow()}>Sync now</button>
        <button className="btn-line" onClick={() => void sync.disconnect()}>Stop on this device</button>
      </div>
    </>
  );
}
