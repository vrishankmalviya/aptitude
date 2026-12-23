import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { dictionary, type Dictionary } from '../engine/dictionary';
import * as progress from '../engine/progress';
import * as settings from '../engine/settings';
import { getToday, readToday } from '../engine/today';
import * as sync from '../services/sync';

export const useSettings = () => useLiveQuery(() => settings.get(), []);
export const useProgress = () => useLiveQuery(() => progress.get(), []);

/** Today's plan. Checks the clock every minute, so a new day starts while the app is open. */
export function useToday() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    const refresh = async () => {
      if (document.hidden) return;
      // Another device may have started this day already.
      if (!(await readToday()).set) await sync.ready();
      if (!live) return;
      await getToday();
      setTick((n) => n + 1);
    };
    const run = () => void refresh();
    run();
    const timer = setInterval(run, 60_000);
    document.addEventListener('visibilitychange', run);
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', run); };
  }, []);
  const today = useLiveQuery(() => readToday(), [tick]);
  return tick ? today : undefined;
}

export function useOnline() {
  return useSyncExternalStore((f) => {
    addEventListener('online', f);
    addEventListener('offline', f);
    return () => { removeEventListener('online', f); removeEventListener('offline', f); };
  }, () => navigator.onLine);
}

/** The pronouncing dictionary: undefined while it loads, null if it cannot load. */
export function useDictionary() {
  const [dict, setDict] = useState<Dictionary | null>();
  useEffect(() => { dictionary().then(setDict, () => setDict(null)); }, []);
  return dict;
}
