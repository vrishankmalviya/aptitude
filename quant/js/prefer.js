/* The language somebody likes to read and write in, where there is a choice. */
const KEY = 'quantdesk.prefer'; let now = ''; try { now = localStorage.getItem(KEY) || ''; } catch { /* asked again next time */ }
export const preferred = () => now;
export function prefer(l) { now = l; try { localStorage.setItem(KEY, l); } catch { /* it lasts for this visit */ } }
