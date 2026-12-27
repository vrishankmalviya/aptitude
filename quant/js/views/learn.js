/* Learn: the route in stages, or one subject at a time. The two backend courses, DSA and the logic gym have a page of their own. */
import * as content from '../content.js';
import { TRACKS } from '../parse.js';
import { COURSES, STAGES, begun, finished, nextUp } from '../route.js';
import * as store from '../store.js';
import { el, esc, squares } from '../ui.js';
import { mix, startSet } from './practice.js';

const stages = (list, next) => list.filter((s) => s.mock || s.modules.some(content.module)).map((s) => { const ms = s.modules.map(content.module).filter(Boolean), n = ms.filter(finished).length; return `<section class="stage"><div class="what"><h2>${esc(s.name)}</h2><p>${esc(s.goal)}</p><p class="small">${n === ms.length && n ? 'Done' : ms.length === 1 ? 'Not finished yet' : `${n} of ${ms.length} modules done`}, ${hours(ms)}</p><button class="alt" data-set="${ms.map((m) => m.id).join(' ')}">Mixed practice of this stage</button></div><ol class="mods">${ms.map((m) => line(m, m === next)).join('')}${s.mock ? MOCKS : ''}</ol></section>`; }).join('');
const MOCKS = '<li><a class="mod" href="#/mock"><span class="t"><b>Mock rounds</b><small>Timed sets with no help, the way coding rounds are run</small></span></a></li><li><a class="mod" href="../#/calc"><span class="t"><b>Mental maths</b><small>Fast sums without a calculator, which many first rounds also ask for. In the part Math of this site</small></span></a></li>';
const line = (m, here) => `<li class="${here ? 'here' : ''}"><a class="mod ${content.track(m.track).lang} ${m.track}" href="#/m/${m.id}"><span class="t"><b>${esc(m.title)}</b><small>${esc(m.about)}</small></span><span class="meta"><small>${esc(content.track(m.track).name)}${store.lessonRead(m.id) ? ', read' : ''}</small>${squares(m.questions)}</span></a></li>`;
const hours = (ms) => { const t = ms.reduce((n, m) => n + m.minutes + m.questions.reduce((a, q) => a + q.minutes, 0), 0) / 60; return t < 1.5 ? 'about an hour' : `about ${Math.round(t)} hours`; };
/* A set of ten from some lessons: what is not solved yet first, and only from lessons that were opened, if there are any. */
const sets = (host, back) => { host.onclick = (e) => {
  const b = e.target.closest('[data-set]'); if (!b) return; const mods = b.dataset.set.split(' ').map(content.module), open = mods.filter((m) => store.lessonRead(m.id) || m.questions.some((q) => store.statusOf(q.id))), all = (open.length ? open : mods).flatMap((m) => m.questions), rank = (q) => ({ '': 0, tried: 0, code: 1, helped: 1, solved: 2 })[store.statusOf(q.id)];
  const n = 10, [fresh, ...known] = [0, 1, 2].map((r) => all.filter((q) => rank(q) === r)), pick = mix(fresh, n); for (const l of known) pick.push(...mix(l, n - pick.length)); startSet(pick, back);
}; };
export function learn(host, only) {
  const t = only && content.track(only), next = nextUp(); const nav = `<nav class="chips" aria-label="Subjects"><a href="#/learn" ${t ? '' : 'aria-current="page"'}>Whole route</a>${TRACKS.filter((x) => !x.own && content.inTrack(x.id).length).map((x) => `<a class="${x.lang} ${x.id}" href="#/learn/${x.id}" ${t === x ? 'aria-current="page"' : ''}>${x.name}</a>`).join('')}</nav>`;
  if (t) { const ms = content.inTrack(t.id), qs = ms.flatMap((m) => m.questions); host.replaceChildren(el(`<div class="page"><header class="head"><h1>${esc(t.name)}</h1><p>${esc(t.about)}. ${ms.length} modules and ${qs.length} questions, ${hours(ms)}.</p></header>${nav}<p class="acts"><button class="alt" data-set="${ms.map((m) => m.id).join(' ')}">Mixed practice in ${esc(t.name)}</button></p><ol class="mods">${ms.map((m) => line(m, m === next)).join('')}</ol></div>`)); sets(host, `#/learn/${t.id}`); return; }
  host.replaceChildren(el(`<div class="page"><header class="head"><h1>The route</h1><p>${STAGES.length} stages from your first loop to interview rounds, ${hours(content.modules.filter((m) => !content.track(m.track).own))} in all. Go in order, or jump to what you need.</p></header>${nav}<div class="stages">${stages(STAGES, next)}</div></div>`)); sets(host, '#/learn');
}
export function logic(host) {
  const ms = content.inTrack('logic'), qs = ms.flatMap((m) => m.questions), next = ms.find((m) => !finished(m));
  host.replaceChildren(el(`<div class="page"><header class="head"><h1>Logic gym</h1><p>If you understand the code but cannot start it, train here. The examples are in Python, and you can write your answers in Python or C++.</p></header>
    <section class="routine"><h2>The routine, every time</h2><ol><li><b>Say it back.</b> What goes in, what comes out, in one sentence.</li><li><b>Do one by hand.</b> Take the smallest example that is not trivial and write down each move.</li><li><b>Name the state.</b> What did you have to remember between moves? Those are your variables.</li><li><b>Write the plan in words.</b> Three to six lines. No code yet.</li><li><b>Break it.</b> Empty input, one item, all equal, negative numbers.</li><li><b>Then type.</b> Check, and compare your plan with ours.</li></ol></section>
    <ol class="mods">${ms.map((m) => line(m, m === next)).join('')}</ol><p class="small">${ms.length} modules and ${qs.length} questions.</p></div>`));
}
const ABOUT = {
  multi: ['From one user to many', 'Your website works for one person. This course turns it into one that many people sign in to, where everybody sees their own data and only an admin can manage it.'],
  dsa: ['Data structures and algorithms', 'From zero: how to think in steps, then loops, the ready-made structures and recursion. After that you build the structures behind every fast program, from counting steps to an order book, always on trading examples. You write your answers in Python, C++ or C#. For patterns such as windows and simple dynamic programming, the Logic tab has more to practise.'],
  backend: ['Backend from zero to advanced', 'What happens behind a website, from the first request to a service that many people rely on: APIs with FastAPI, databases, security, background work, speed and running it. The beginning and the part about signing in are the same modules as in Multi-user, so what you have done there counts here.'],
};
export function course(host, id) {
  const topics = COURSES[id], [title, about] = ABOUT[id], next = nextUp(topics), all = topics.flatMap((s) => s.modules), ms = all.map(content.module).filter(Boolean), qs = ms.flatMap((m) => m.questions), more = all.length - ms.length;
  host.replaceChildren(el(`<div class="page"><header class="head"><h1>${title}</h1><p>${about} ${ms.length} modules and ${qs.length} questions, ${hours(ms)}.</p></header>${next ? `<p class="acts"><a class="go" href="#/m/${next.id}">${begun(topics) ? 'Go on' : 'Start'}: ${esc(next.title)}</a></p>` : ''}<div class="stages">${stages(topics, next)}</div>${more ? `<p class="small">${more === 1 ? 'One more module is' : `${more} more modules are`} being written. Each one appears here as soon as it is ready.</p>` : ''}</div>`)); sets(host, `#/${id}`);
}
