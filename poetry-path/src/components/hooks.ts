import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { dictionary, type Dictionary } from '../engine/dictionary';
import * as progress from '../engine/progress';
import * as settings from '../engine/settings';
import { getToday, readToday } from '../engine/today';

export const useSettings = () => useLiveQuery(() => settings.get(), []);
export const useProgress = () => useLiveQuery(() => progress.get(), []);

/** Today's plan. Checks the clock every minute, so a new day starts while the app is open. */
export function useToday() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const refresh = () => { if (!document.hidden) void getToday().then(() => setTick((n) => n + 1)); };
    refresh();
    const timer = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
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
