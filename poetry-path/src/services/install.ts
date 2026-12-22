/* Chrome offers to install the site once. Keep the offer for the button in Settings. */
interface InstallEvent extends Event { prompt(): Promise<unknown> }

let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();
const set = (next: InstallEvent | null) => { offer = next; listeners.forEach((f) => f()); };

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set(e as InstallEvent); });
window.addEventListener('appinstalled', () => set(null));

export const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const canInstall = () => !!offer;
export async function install() { await offer?.prompt(); set(null); }
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches;
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
