/* Practice: every question, filtered, or a mixed set in random order. */
import * as content from '../content.js';
import { LANGS, LEVELS } from '../parse.js';
import * as store from '../store.js';
import { $, el, esc, fill, row } from '../ui.js';

const KEY = 'quantdesk.filter', SET = 'quantdesk.set'; let f = { langs: ['py', 'sql', 'tsql', 'cpp'], levels: [...LEVELS], show: 'new', find: '', n: 8 }; try { f = { ...f, ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { /* first visit */ }
export const currentSet = () => { try { return JSON.parse(sessionStorage.getItem(SET)) || []; } catch { return []; } };
export function practice(host) {
  const page = el(`<div class="page"><header class="head"><h1>Mixed practice</h1><p>All four languages, shuffled. Not knowing which kind of question comes next is what an interview feels like.</p></header>
    <form class="filters"><fieldset><legend>Language</legend>${Object.entries(LANGS).map(([l, n]) => `<label class="tick ${l}"><input type="checkbox" name="langs" value="${l}" ${f.langs.includes(l) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</fieldset><fieldset><legend>Level</legend>${LEVELS.map((l) => `<label class="tick"><input type="checkbox" name="levels" value="${l}" ${f.levels.includes(l) ? 'checked' : ''}><span>${l[0].toUpperCase() + l.slice(1)}</span></label>`).join('')}</fieldset>
    <fieldset><legend>Show</legend><select name="show" aria-label="Which questions">${[['new', 'Not solved yet'], ['all', 'All'], ['helped', 'Needed help'], ['solved', 'Solved alone']].map(([v, n]) => `<option value="${v}" ${f.show === v ? 'selected' : ''}>${n}</option>`).join('')}</select><input type="search" name="find" placeholder="Topic, such as window or heap" aria-label="Find a topic" value="${esc(f.find)}"></fieldset></form>
    <div class="acts start"><button class="go" data-start></button><select data-n aria-label="How many questions">${[4, 8, 12, 20].map((n) => `<option value="${n}" ${n === f.n ? 'selected' : ''}>${n} questions</option>`).join('')}</select></div><ul class="list"></ul><p class="small more"></p></div>`), form = $('form', page), list = $('.list', page); let found = [], limit = 40;
  const pick = () => { const words = f.find.toLowerCase().split(/\s+/).filter(Boolean); return content.questions().filter((q) => q.langs.some((l) => f.langs.includes(l)) && f.levels.includes(q.level) && (f.show === 'all' || (f.show === 'new' ? !['solved', 'helped'].includes(store.statusOf(q.id)) : f.show === 'solved' ? store.statusOf(q.id) === 'solved' : ['helped', 'code'].includes(store.statusOf(q.id)))) && words.every((w) => `${q.title} ${q.tags.join(' ')} ${q.module.title} ${q.kind}`.toLowerCase().includes(w))); };
  const draw = () => { found = pick(); const n = Math.min(f.n, found.length); $('[data-start]', page).disabled = !n; $('[data-start]', page).textContent = n ? 'Start a mixed set' : 'Nothing matches'; fill(list, found.slice(0, limit).map((q) => row(q)).join('')); $('.more', page).innerHTML = found.length > limit ? `<button class="link" data-more>Show ${Math.min(40, found.length - limit)} more of ${found.length}</button>` : `${found.length} question${found.length === 1 ? '' : 's'}`; };
  const read = () => { const d = new FormData(form); f = { ...f, langs: d.getAll('langs'), levels: d.getAll('levels'), show: d.get('show'), find: d.get('find') }; sessionStorage.setItem(KEY, JSON.stringify(f)); limit = 40; draw(); };
  form.addEventListener('input', read); form.addEventListener('submit', (e) => e.preventDefault()); $('[data-n]', page).onchange = (e) => { f.n = Number(e.target.value); sessionStorage.setItem(KEY, JSON.stringify(f)); draw(); };
  page.addEventListener('click', (e) => { if (e.target.closest('[data-more]')) { limit += 40; draw(); } if (e.target.closest('[data-start]')) { const set = mix(found, f.n); sessionStorage.setItem(SET, JSON.stringify(set)); location.hash = `#/q/${set[0]}?in=set`; } }); draw(); host.replaceChildren(page); return { update: draw };
}
/* A set that moves between languages and warms up from easy to hard. */
export function mix(from, n) {
  const by = {}; for (const q of content.shuffled(from)) (by[q.langs.length > 1 ? content.shuffled(q.langs.filter((l) => f.langs.includes(l)))[0] : q.langs[0]] ||= []).push(q); const lanes = content.shuffled(Object.values(by)), out = []; while (out.length < n && lanes.some((l) => l.length)) for (const l of lanes) if (l.length && out.length < n) out.push(l.shift()); return out.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)).map((q) => q.id);
}
