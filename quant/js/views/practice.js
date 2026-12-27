/* Practice: every question, filtered, or a mixed set in random order. */
import * as content from '../content.js';
import { LEVELS, SUBJECTS } from '../parse.js';
import * as store from '../store.js';
import { $, el, esc, fill, row } from '../ui.js';

const KEY = 'quantdesk.filter', SET = 'quantdesk.set', FROM = 'quantdesk.set.from'; let f = { of: SUBJECTS.map((s) => s.id), levels: [...LEVELS], show: 'new', find: '', n: 8 }; try { f = { ...f, ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { /* first visit */ }
export const currentSet = () => { try { return JSON.parse(sessionStorage.getItem(SET)) || []; } catch { return []; } };
export const setFrom = () => sessionStorage.getItem(FROM) || '#/practice';
export function startSet(ids, from = '#/practice') { if (!ids.length) return; sessionStorage.setItem(SET, JSON.stringify(ids)); sessionStorage.setItem(FROM, from); location.hash = `#/q/${ids[0]}?in=set`; }
export function practice(host) {
  const page = el(`<div class="page"><header class="head"><h1>Mixed practice</h1><p>Every subject, shuffled. Not knowing which kind of question comes next is what an interview feels like.</p></header>
    <form class="filters"><fieldset><legend>Subject</legend>${content.subjects().map(({ id, name }) => `<label class="tick ${id}"><input type="checkbox" name="of" value="${id}" ${f.of.includes(id) ? 'checked' : ''}><span>${name}</span></label>`).join('')}</fieldset><fieldset><legend>Level</legend>${LEVELS.map((l) => `<label class="tick"><input type="checkbox" name="levels" value="${l}" ${f.levels.includes(l) ? 'checked' : ''}><span>${l[0].toUpperCase() + l.slice(1)}</span></label>`).join('')}</fieldset>
    <fieldset><legend>Show</legend><select name="show" aria-label="Which questions">${[['new', 'Not solved yet'], ['all', 'All'], ['helped', 'Needed help'], ['solved', 'Solved alone']].map(([v, n]) => `<option value="${v}" ${f.show === v ? 'selected' : ''}>${n}</option>`).join('')}</select><input type="search" name="find" placeholder="Topic, such as window or heap" aria-label="Find a topic" value="${esc(f.find)}"></fieldset></form>
    <div class="acts start"><button class="go" data-start></button><select data-n aria-label="How many questions">${[4, 8, 12, 20].map((n) => `<option value="${n}" ${n === f.n ? 'selected' : ''}>${n} questions</option>`).join('')}</select></div><ul class="list"></ul><p class="small more"></p></div>`), form = $('form', page), list = $('.list', page); let found = [], limit = 40;
  const pick = () => { const words = f.find.toLowerCase().split(/\s+/).filter(Boolean); return content.questions().filter((q) => content.subjectsOf(q).some((l) => f.of.includes(l)) && f.levels.includes(q.level) && (f.show === 'all' || (f.show === 'new' ? !['solved', 'helped'].includes(store.statusOf(q.id)) : f.show === 'solved' ? store.statusOf(q.id) === 'solved' : ['helped', 'code'].includes(store.statusOf(q.id)))) && words.every((w) => `${q.title} ${q.tags.join(' ')} ${q.module.title} ${q.kind}`.toLowerCase().includes(w))); };
  const draw = () => { found = pick(); const n = Math.min(f.n, found.length); $('[data-start]', page).disabled = !n; $('[data-start]', page).textContent = n ? 'Start a mixed set' : 'Nothing matches'; fill(list, found.slice(0, limit).map((q) => row(q)).join('')); $('.more', page).innerHTML = found.length > limit ? `<button class="link" data-more>Show ${Math.min(40, found.length - limit)} more of ${found.length}</button>` : `${found.length} question${found.length === 1 ? '' : 's'}`; };
  const read = () => { const d = new FormData(form); f = { ...f, of: d.getAll('of'), levels: d.getAll('levels'), show: d.get('show'), find: d.get('find') }; sessionStorage.setItem(KEY, JSON.stringify(f)); limit = 40; draw(); };
  form.addEventListener('input', read); form.addEventListener('submit', (e) => e.preventDefault()); $('[data-n]', page).onchange = (e) => { f.n = Number(e.target.value); sessionStorage.setItem(KEY, JSON.stringify(f)); draw(); };
  page.addEventListener('click', (e) => { if (e.target.closest('[data-more]')) { limit += 40; draw(); } if (e.target.closest('[data-start]')) startSet(mix(found, f.n)); }); draw(); host.replaceChildren(page); return { update: draw };
}
/* A set that moves between subjects and warms up from easy to hard. */
export function mix(from, n) {
  const by = {}; for (const q of content.shuffled(from)) (by[content.shuffled(content.subjectsOf(q).filter((l) => f.of.includes(l)))[0] || q.module.track] ||= []).push(q); const lanes = content.shuffled(Object.values(by)), out = []; while (out.length < n && lanes.some((l) => l.length)) for (const l of lanes) if (l.length && out.length < n) out.push(l.shift()); return out.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)).map((q) => q.id);
}
