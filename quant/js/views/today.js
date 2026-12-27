/* Today: one question per subject, and what to pick up again. */
import * as content from '../content.js';
import { SUBJECTS } from '../parse.js';
import { rescued } from '../copies.js';
import { COURSES, nextUp, stageOf, started } from '../route.js';
import * as store from '../store.js';
import { sync } from '../sync.js';
import { el, esc, facts, nameOfDay, row, squares, when } from '../ui.js';

const DONE = ['solved', 'helped', 'code'], nameOf = Object.fromEntries(SUBJECTS.map((s) => [s.id, s.name]));
export function streak(days, today = store.dayKey()) { let n = 0, d = days[today] ? today : store.addDays(today, -1); while (days[d]) { n++; d = store.addDays(d, -1); } return n; }
const slipFor = (id, q) => { const s = store.get(q.id), filled = s.done && store.dayKey(new Date(s.done)) === store.dayKey(); return `<a class="slip-card ${id}" href="#/q/${q.id}?in=daily"><span class="lang ${id}">${nameOf[id]}</span><b>${esc(q.title)}</b><dl><div><dt>Level</dt><dd>${q.level}</dd></div><div><dt>Time</dt><dd>${q.minutes} min</dd></div><div><dt>From</dt><dd>${esc(q.module.title)}</dd></div></dl>${filled || DONE.includes(s.s) ? `<span class="stamp ${s.s}"><b>${s.s === 'solved' ? 'Filled' : 'Partial'}</b>${s.done ? `<span>${filled ? when(s.done) : nameOfDay(store.dayKey(new Date(s.done)), { day: 'numeric', month: 'short' })}</span>` : ''}</span>` : `<span class="open">${s.s === 'tried' && Object.keys(s.code || {}).length ? 'Carry on' : 'Open'}</span>`}</a>`; };

function calendar() { // the daily questions of the last weeks, one row per subject
  const today = store.dayKey(), picks = store.allDaily(), n = matchMedia('(max-width: 640px)').matches ? 21 : 42; const cols = Array.from({ length: n }, (_, i) => store.addDays(today, i - n + 1)); const any = Object.keys(picks).length > 1; if (!any) return '';
  return `<section class="history"><h2>Daily questions so far</h2><div class="cal" role="img" aria-label="Daily questions solved over the last ${n} days">${content.subjects().map(({ id: l, name }) => `<div class="week"><span>${name}</span>${cols.map((d) => { const id = picks[d]?.[l], q = id && store.get(id), s = !id ? 'gone' : q.s || ''; return `<i class="sq ${l} ${s}" title="${nameOfDay(d, { day: 'numeric', month: 'short' })}"></i>`; }).join('')}</div>`).join('')}</div></section>`;
}
const card = (m) => `<a class="next ${content.track(m.track).lang} ${m.track}" href="#/m/${m.id}"><small>${esc(stageOf(m.id)?.name || '')}</small><b>${esc(m.title)}</b><span>${esc(m.about)}</span>${squares(m.questions)}</a>`;
export function today(host) {
  const key = store.dayKey(), picks = content.dailyPicks(key), due = store.due(key).map(content.question).filter(Boolean), own = [...new Set(Object.keys(COURSES).filter(started).map((id) => nextUp(COURSES[id])))].filter(Boolean), next = nextUp(), run = streak(store.days()), fresh = !Object.keys(store.all()).length, langs = Object.keys(picks), left = langs.filter((l) => !DONE.includes(store.statusOf(picks[l]))).length;
  host.replaceChildren(el(`<div class="page"><header class="head"><h1>${nameOfDay(key)}</h1><p>${left === langs.length ? 'One question in each subject. New ones at midnight.' : left ? `${left} of today’s questions left.` : 'All done for today. New ones at midnight.'}${run > 1 ? ` You have solved something ${run} days in a row.` : ''}</p>${rescued() ? `<p class="saved">Your progress was missing in this browser. The copy has put ${rescued() === 1 ? 'one question' : `${rescued()} questions`} back.</p>` : ''}${fresh && !sync.on() ? '<p class="saved">Have you used Quant desk before? Your progress is in the browser you used then. Open this page there, or <a href="#/progress/devices">bring it here</a>.</p>' : ''}</header>
    <div class="slips">${langs.map((l) => slipFor(l, content.question(picks[l]))).join('')}</div>
    <div class="pair"><section><h2>${fresh ? 'Start here' : 'Keep learning'}</h2>${own.map(card).join('')}${next ? `${card(next)}<p class="small"><a href="#/learn">See the whole route</a></p>` : '<p>You have been through every module. Keep sharp with <a href="#/mock">mock rounds</a>.</p>'}</section>
    <section><h2>Try again${due.length ? ` <span class="count">${due.length}</span>` : ''}</h2>${due.length ? `<ul class="list">${due.slice(0, 6).map((q) => row(q, `#/q/${q.id}?in=redo`)).join('')}</ul>${due.length > 6 ? `<p class="small">And ${due.length - 6} more.</p>` : ''}` : `<p>${fresh ? 'Questions you needed help with come back here after two days, until you solve them alone.' : store.upcoming(key).length ? `Nothing today. The next one comes back on ${nameOfDay(store.upcoming(key)[0].due)}.` : 'Nothing waiting. Questions you need help with come back here after two days.'}</p>`}</section></div>${calendar()}${sync.on() || fresh ? '' : '<p class="small">Your progress is in this browser only. If you open the page in another app or browser, it starts empty there. <a href="#/progress/devices">Have it everywhere</a></p>'}</div>`));
}
