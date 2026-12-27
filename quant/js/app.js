/* Pages and how to get to them. */
import * as content from './content.js';
import { COURSES, after, courseOf, enter } from './route.js';
import * as copies from './copies.js';
import * as store from './store.js';
import { $, $$, el, esc } from './ui.js';
import { course, learn, logic } from './views/learn.js';
import { lesson } from './views/lesson.js';
import { mockHome, mockResult, mockRun } from './views/mock.js';
import { currentSet, practice, setFrom } from './views/practice.js';
import { progress } from './views/progress.js';
import { mountQuestion } from './views/question.js';
import { badge } from './views/devices.js';
import { today } from './views/today.js';

const app = $('#app'), again = (draw) => { draw(app); return { update() { const box = document.createElement('div'); draw(box); if (box.innerHTML !== app.innerHTML) app.replaceChildren(...box.childNodes); } }; }; let mounted = null, turn = 0, arrived = ''; const DONE = ['solved', 'helped', 'code'];
/* Where "next" goes depends on how you got here. */
function nextFrom(q, where) {
  if (where === 'daily') { const p = Object.values(content.dailyPicks()), left = p.find((id) => id !== q.id && !DONE.includes(store.statusOf(id))); return left ? { href: `#/q/${left}?in=daily`, label: 'Next question of the day' } : { href: '#/', label: 'Back to today' }; }
  if (where === 'redo') { const d = store.due().find((id) => id !== q.id && content.question(id)); return d ? { href: `#/q/${d}?in=redo`, label: 'Next one to redo' } : { href: '#/', label: 'Back to today' }; }
  if (where === 'set') { const s = currentSet(), i = s.indexOf(q.id); return s[i + 1] ? { href: `#/q/${s[i + 1]}?in=set`, label: `Next, ${i + 2} of ${s.length}` } : { href: setFrom(), label: setFrom() === '#/practice' ? 'Set finished. Back to practice' : 'Set finished. Back to the lessons' }; }
  if (where === 'part') { const l = content.module(q.module.id).questions.filter((x) => x.part === q.part), n = l[l.findIndex((x) => x.id === q.id) + 1]; return n ? { href: `#/q/${n.id}?in=part`, label: 'Next question' } : { href: `#/m/${q.module.id}?to=try-${q.part}`, label: 'Go on with the lesson' }; }
  if (where === 'mock') return { href: `#/mock/${store.mocks()[0]?.id || ''}`, label: 'Back to the round' };
  const m = content.module(q.module.id), i = m.questions.findIndex((x) => x.id === q.id), n = m.questions[i + 1]; if (n) return { href: `#/q/${n.id}`, label: 'Next question' }; const a = after(m.id); return a ? { href: `#/m/${a.id}`, label: `Next module: ${a.title}` } : courseOf(m.id) ? { href: `#/${courseOf(m.id)}`, label: 'Back to the course' } : { href: '#/learn', label: 'Back to the route' };
}
async function showQuestion(id, where, still) {
  const meta = content.question(id); if (!meta) return notFound(); const q = await content.fullQuestion(id); if (!still()) return ''; const set = where === 'set' ? currentSet() : null, crumb = where === 'daily' ? ['#/', 'Today'] : where === 'set' ? [setFrom(), `Mixed set, ${set.indexOf(id) + 1} of ${set.length}`] : where === 'redo' ? ['#/', 'Try again'] : [`#/m/${meta.module.id}${where === 'part' ? `?to=try-${meta.part}` : ''}`, meta.module.title];
  app.replaceChildren(el(`<p class="crumb wide"><a href="${crumb[0]}">${esc(crumb[1])}</a>${set ? `<a class="skip" href="${nextFrom(meta, 'set').href}">Skip</a>` : ''}</p>`), el('<div class="host"></div>')); mounted = mountQuestion($('.host', app), q, { next: nextFrom(meta, where) }); return meta.title;
}
const notFound = () => { app.replaceChildren(el('<div class="page"><header class="head"><h1>Nothing here</h1><p>That page does not exist. <a href="#/">Go to today</a></p></header></div>')); return 'Not found'; };
const tabOf = ([track, name]) => (track === 'logic' ? track : COURSES[track] && !name ? track : courseOf(`${track}/${name}`) || 'learn');
async function go() {
  const my = ++turn, still = () => my === turn; if (location.hash.startsWith('#/join/')) { const code = location.hash.slice(7); history.replaceState(null, '', '#/progress'); arrived = code; } const [path, query] = (location.hash.slice(1) || '/').split('?'), p = path.split('/').filter(Boolean), ask = new URLSearchParams(query), where = ask.get('in'); mounted?.destroy?.(); mounted = null; let title = ''; const opened = p[0] === 'learn' ? p[1] : p[0]; if (COURSES[opened]) enter(opened);
  const tab = !p[0] ? 'today' : p[0] === 'm' || p[0] === 'learn' ? tabOf(p.slice(1)) : p[0] === 'q' ? (where === 'daily' || where === 'redo' ? 'today' : where === 'set' ? 'practice' : where === 'mock' ? 'mock' : tabOf(p.slice(1))) : p[0]; $$('[data-tab]').forEach((a) => (a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); document.body.dataset.view = p[0] === 'q' || (p[0] === 'mock' && p[1] === 'run') ? 'work' : 'read';
  try {
    if (!p[0]) mounted = again(today); else if (p[0] === 'learn') { mounted = again((box) => (p[1] === 'logic' ? logic(box) : COURSES[p[1]] ? course(box, p[1]) : learn(box, p[1]))); title = 'Learn'; } else if (COURSES[p[0]]) { mounted = again((box) => course(box, p[0])); title = { multi: 'From one user to many', backend: 'Backend from zero to advanced', dsa: 'Data structures and algorithms' }[p[0]]; } else if (p[0] === 'logic') { mounted = again(logic); title = 'Logic gym'; } else if (p[0] === 'practice') { mounted = practice(app); title = 'Practice'; } else if (p[0] === 'progress') { mounted = progress(app, { join: arrived, devices: p[1] === 'devices' }); arrived = ''; title = 'Progress'; }
    else if (p[0] === 'm') { const id = p.slice(1).join('/'); if (!content.module(id)) title = notFound(); else { const page = await lesson(app, id, still); if (!still()) return; mounted = page; title = content.module(id).title; } } else if (p[0] === 'q') title = await showQuestion(p.slice(1).join('/'), where, still); else if (p[0] === 'mock') { if (p[1] === 'run') { const page = await mockRun(app); if (!still()) { page?.destroy(); return; } mounted = page; } else mounted = again((box) => (p[1] ? mockResult(box, p[1]) : mockHome(box))); title = 'Mock rounds'; } else title = notFound();
  } catch (e) { if (!still()) return; console.error(e); app.replaceChildren(el(`<div class="page"><header class="head"><h1>That did not load</h1><p>${esc(e.message)}</p></header><div class="acts"><button class="go">Try again</button></div></div>`)); $('.go', app).onclick = go; }
  if (!still()) return; document.title = title ? `${title} | Quant desk` : 'Quant desk'; const to = ask.get('to') && document.getElementById(ask.get('to')); if (to) to.scrollIntoView({ block: 'center', behavior: 'instant' }); else if (!where || p[0] === 'q') scrollTo(0, 0); app.focus({ preventScroll: true });
}
addEventListener('hashchange', go);
/* Something was done on another device: the page that is open shows it, and stays where it is. */
store.onChange((c) => { if (!c.away || !mounted?.update) return; const y = scrollY; mounted.update(); scrollTo({ top: y, behavior: 'instant' }); });
badge($('[data-tab="progress"]'));
/* The keyboard of an iPhone covers the page instead of shrinking it. What sticks to the bottom moves above it. */
const glass = window.visualViewport, lift = () => { const up = glass.scale > 1.02 ? 0 : Math.max(0, Math.round(innerHeight - glass.height - glass.offsetTop)); document.documentElement.style.setProperty('--keyboard', `${up > 80 ? up : 0}px`); }; if (glass) for (const e of ['resize', 'scroll']) glass.addEventListener(e, lift);
try { await Promise.all([content.loadIndex(), Promise.race([copies.start(), new Promise((r) => { setTimeout(r, 900); })])]); go(); } catch (e) { app.replaceChildren(el(`<div class="page"><header class="head"><h1>The lessons did not load</h1><p>${esc(e.message)} Check your connection and reload.</p></header></div>`)); }
/* A page can stay open for days. When there is a newer version it says so, and loading it keeps everything. */
let asked = Date.now(); async function news() {
  if (document.hidden || $('.news') || Date.now() - asked < 60000) return; asked = Date.now(); try { if (!store.outdated() && !(await content.outdated())) return; } catch { return; }
  const bar = el('<div class="news" role="status"><p>There is a new version of the app. Your progress stays.</p><button class="alt">Load it</button></div>'); $('button', bar).onclick = () => { store.flush(); location.reload(); }; document.body.append(bar);
}
document.addEventListener('visibilitychange', news); setInterval(news, 600000);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
