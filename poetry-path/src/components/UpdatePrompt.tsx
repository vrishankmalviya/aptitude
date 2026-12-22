import { useRegisterSW } from 'virtual:pwa-register/react';

export function UpdatePrompt() {
  const { needRefresh: [ready, setReady], updateServiceWorker } = useRegisterSW();
  if (!ready) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-3 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-btn px-4 py-2 text-btnink shadow-lg">
      <button className="min-h-11 text-left font-semibold underline underline-offset-4" onClick={() => void updateServiceWorker(true)}>
        New version ready, tap to refresh
      </button>
      <button className="min-h-11 px-2" onClick={() => setReady(false)}>Later</button>
    </div>
  );
}
