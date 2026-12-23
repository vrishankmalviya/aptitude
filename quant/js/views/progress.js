/* Progress: what is solved alone, where help is still needed, the other devices and the backup. */
import * as content from '../content.js';
import { LANGS, LEVELS, TRACKS } from '../parse.js';
import * as store from '../store.js';
import { sync } from '../sync.js';
import { $, STATUS, el, esc, squares } from '../ui.js';
import { devices } from './devices.js';

function results() {
  const qs = content.questions(), st = (q) => store.statusOf(q.id), alone = (l) => l.filter((q) => st(q) === 'solved').length, tags = {}; for (const q of qs) { const s = st(q); if (!s || s === 'tried') continue; for (const t of q.tags) { (tags[t] ||= { n: 0, h: 0 }).n++; if (s !== 'solved') tags[t].h++; } } const weak = Object.entries(tags).filter(([, v]) => v.h > 0).sort((a, b) => b[1].h / b[1].n - a[1].h / a[1].n || b[1].h - a[1].h).slice(0, 8);
  return el(`<div class="results"><header class="head"><h1>Progress</h1><p>${alone(qs)} of ${qs.length} questions solved on your own. Only those count here, because help is not in the interview room.</p></header>
    <div class="scroll"><table class="grid score"><thead><tr><th></th>${LEVELS.map((l) => `<th class="r">${l[0].toUpperCase() + l.slice(1)}</th>`).join('')}<th class="r">All</th></tr></thead><tbody>${Object.entries(LANGS).map(([l, n]) => { const own = qs.filter((q) => q.langs.includes(l)); return `<tr><th scope="row"><span class="lang ${l}">${n}</span></th>${LEVELS.map((v) => { const x = own.filter((q) => q.level === v); return `<td class="r">${alone(x)} <small>of ${x.length}</small></td>`; }).join('')}<td class="r"><b>${alone(own)}</b> <small>of ${own.length}</small></td></tr>`; }).join('')}</tbody></table></div>
    ${weak.length ? `<h2>Topics where you needed help most</h2><ul class="weak">${weak.map(([t, v]) => `<li><b>${esc(t)}</b> <span>${v.h} of ${v.n} with help</span></li>`).join('')}</ul>` : ''}
    <h2>Every question</h2><ul class="key">${['', 'tried', 'code', 'helped', 'solved'].map((s) => `<li><i class="sq py ${s}"></i>${STATUS[s]}</li>`).join('')}</ul>${TRACKS.map((t) => { const ms = content.inTrack(t.id); return ms.length ? `<section class="maps"><h3>${t.name}</h3><div>${ms.map((m) => `<a href="#/m/${m.id}" title="${esc(m.title)}">${squares(m.questions)}</a>`).join('')}</div></section>` : ''; }).join('')}</div>`);
}
export function progress(host, options) {
  const page = el(`<div class="page"><div class="results"></div><section class="own" id="devices"></section><section class="own"><h2>A copy as a file</h2><p>Loading a copy adds what is in it to what you have. Nothing gets lost.</p><div class="acts"><button class="alt" data-save>Save a copy</button><label class="alt file">Load a copy<input type="file" accept="application/json,.json"></label><button class="link end" data-clear>Clear everything</button></div><p class="said" role="status">${store.storageBlocked() ? 'This browser is blocking storage, so progress will be lost when you close the page.' : ''}</p></section></div>`), said = $('section:last-child .said', page);
  const draw = () => { const now = results(), was = $('.results', page); if (now.outerHTML !== was.outerHTML) was.replaceWith(now); }; draw(); const own = devices($('#devices', page), options); host.replaceChildren(page); if (options?.join || options?.devices) requestAnimationFrame(() => $('#devices', page).scrollIntoView());
  $('[data-save]', page).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([store.exportText()], { type: 'application/json' })); a.download = `quant-desk-${store.dayKey()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  $('input[type=file]', page).onchange = async (e) => { const f = e.target.files[0]; if (f) try { store.importText(await f.text()); said.textContent = 'Loaded.'; } catch (x) { said.textContent = x.message; } e.target.value = ''; };
  $('[data-clear]', page).onclick = async () => { const on = sync.on(); if (!confirm(on ? 'Clear all progress on all your devices? A backup is made first.' : 'Clear all progress, saved code and mock rounds in this browser? There is no way back.')) return; try { if (on) await sync.clear(); else store.clear(); said.textContent = 'Cleared.'; } catch { said.textContent = 'That needs a connection, because a backup is made first. Try again when you are online.'; } };
  return { update: draw, destroy: own.destroy };
}
