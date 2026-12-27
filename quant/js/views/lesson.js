/* A lesson: text with examples that run where they stand, exercises after each part, then the whole practice set. */
import { bench } from '../bench.js';
import * as content from '../content.js';
import { describe, preview } from '../market.js';
import { LANGS, slug } from '../parse.js';
import * as engines from '../run/index.js';
import * as store from '../store.js';
import { $, $$, code, el, esc, fill, md, outlet, recorded, row, squares, table } from '../ui.js';
import { after, courseOf } from '../route.js';
import { prefer, preferred } from '../prefer.js';

/* ```ci run push to main / pull request: what the example is played for. */
const happens = (role) => role.replace(/^run( invalid)?\s*/, '').split(' / ').join('\n');
function example(b, out, ctx) {
  const native = b.role.startsWith('native'), box = el(`<figure class="snip ${b.lang}"><div class="top"><span>${LANGS[b.lang]}</span><span class="engine" role="status"></span>${native ? '' : '<button class="link" data-edit>Edit</button><button class="alt" data-run>Run</button>'}</div><div class="src"></div><div class="res"></div></figure>`), src = $('.src', box), res = $('.res', box); src.append(code(b.code, b.lang));
  if (b.lang === 'ci') ctx = { ...ctx, setup: happens(b.role) };
  const recordedOut = () => { res.replaceChildren(); if (out) res.append(recorded(out, b.lang)); }; recordedOut();
  if (native) { res.prepend(el(`<p class="small">Threads cannot start inside a browser page, so this output was recorded with ${{ py: 'Python', cs: '.NET 10' }[b.lang] || 'g++'} on Linux.</p>`)); if (b.lang === 'cpp') { const state = { sessions: [{ id: 1, language: 'c++', source: `${ctx.given.cpp || ''}\n${b.code}`.trim(), compilers: [], executors: [{ compiler: { id: 'g151', options: '-std=c++23 -O2 -pthread' } }] }] }; const json = JSON.stringify(state).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`); $('.top', box).append(el(`<a class="link" target="_blank" rel="noopener" href="https://godbolt.org/clientstate/${encodeURIComponent(btoa(json))}">Run it on Compiler Explorer</a>`)); } return box; }
  const q = { tables: ctx.tables, given: ctx.given, setup: ctx.setup }, status = $('.engine', box); $('[data-edit]', box).onclick = async () => { const b2 = await bench(box, { lang: b.lang, doc: b.code, q, reset: b.code }); b2.ed.focus(); };
  $('[data-run]', box).onclick = async (e) => { const btn = e.currentTarget; btn.disabled = true; const off = engines.watch(say); function say() { const s = engines.state(b.lang); status.innerHTML = `<i class="spin"></i>${s.name === 'loading' ? esc(s.text) : 'Running'}`; } const wait = setTimeout(say, 150); const r = await engines.run(b.lang, b.code, q); clearTimeout(wait); off(); status.textContent = ''; btn.disabled = false; btn.textContent = 'Run again'; res.replaceChildren(); const o = el('<div class="out"></div>'); res.append(o); r.out.forEach(outlet(o, b.lang)); if (!r.out.length) o.append(el('<p class="small">It ran and printed nothing.</p>')); };
  if (b.lang === 'ci') engines.run('ci', b.code, q).then((r) => { const o = el('<div class="out"></div>'); r.out.forEach(outlet(o, 'ci')); res.replaceChildren(o); }).catch(() => {}); // the picture instead of the recorded text
  return box;
}

/* ---- git: commands with their output. Every example goes on where the one before it ended. ---- */
const WHO = { you: 'Git', mia: 'Git, on Mia’s computer', ben: 'Git, on Ben’s computer', bot: 'Git, the release bot' };
const plain = (text) => { const p = document.createElement('pre'); p.textContent = text; const b = el('<div class="screen"></div>'); b.append(p); return b; };
function session(b, out) {
  const box = el(`<figure class="snip git"><div class="top"><span>${WHO[/\b(mia|ben|bot)\b/.exec(b.role)?.[1] || 'you']}</span><span class="engine"></span><button class="link" data-edit>Edit</button></div><div class="src"></div></figure>`); $('.src', box).append(plain(out)); if (/\bgraph\b/.test(b.role)) box.append(el('<div class="repo"></div>')); return box;
}
async function sessions(shown, page) {
  if (!shown.size) return; const [g, { scene }, { picture, recording }] = await Promise.all([import('../run/git.js'), import('../git/scene.js'), import('../picture.js')]); if (!page.isConnected) return; let s = await g.play('');
  for (const c of g.chapters([...shown.keys()])) {
    const box = shown.get(c.block), graph = box && $('.repo', box); if (!c.before) s = await g.play(c.own); else { if (c.who !== 'you') await s.run(`as ${c.who}`); await g.play(c.own, s); } if (graph) picture(graph, scene(s)); if (c.before && c.who !== 'you') await s.run('as you'); if (!c.before) continue;
    $('.src', box).replaceChildren(recording(c.block.code, c.out)); $('[data-edit]', box).onclick = async () => { const b = await bench(box, { lang: 'git', doc: c.block.code, q: { setup: c.before.map(g.written).join('\n') }, reset: c.block.code }); b.ed.focus(); };
  }
}

/* The same example in several languages: one is shown, and the page remembers which. */
function together(first, box) {
  let both = first.closest('.both'); if (!both) { both = el('<div class="both"><div class="langs" role="group" aria-label="Language of this example"></div></div>'); first.replaceWith(both); both.append(first); } both.append(box);
}
function choose(page) {
  const all = $$('.both', page); if (!all.length) return; const draw = () => { for (const b of all) { const boxes = $$('.snip', b), ls = boxes.map((x) => x.dataset.l), now = ls.includes(preferred()) ? preferred() : ls[0]; boxes.forEach((x) => { x.hidden = x.dataset.l !== now; }); fill($('.langs', b), ls.map((l) => `<button class="${l}" data-l="${l}" aria-pressed="${l === now}">${LANGS[l]}</button>`).join('')); } };
  page.addEventListener('click', (e) => { const l = e.target.closest('.both > .langs [data-l]'); if (!l) return; const box = l.closest('.both'), was = box.getBoundingClientRect().top; prefer(l.dataset.l); draw(); scrollBy({ top: box.getBoundingClientRect().top - was, behavior: 'instant' }); }); draw();
}

export async function lesson(host, id, still = () => true) {
  const m = await content.full(id); if (!still()) return null; const meta = content.module(id), t = content.track(meta.track), way = courseOf(id), given = {}, setup = {}, shown = new Map(); let pair = null; const page = el(`<article class="lesson ${t.lang} ${t.id}"><header class="slip"><div><p class="crumb"><a href="${way ? `#/${way}` : `#/learn/${t.id}`}">${esc(way ? content.track(way).name : t.name)}</a></p><h1>${esc(m.title)}</h1><p class="facts">${esc(m.about)}. About ${m.minutes} minutes, then ${m.questions.length} questions.</p></div></header><div class="columns"><nav class="toc" aria-label="On this page"></nav><div class="prose"></div></div></article>`), body = $('.prose', page);
  for (let i = 0; i < m.lesson.length; i++) {
    const b = m.lesson[i]; if (b.text) { pair = null; body.insertAdjacentHTML('beforeend', md(b.text)); continue; } if (b.lang === 'out' || b.role === 'out') continue; const out = m.lesson[i + 1]?.lang === 'out' ? m.lesson[i + 1].code : '';
    if (b.lang === 'git' && /^(run|setup)\b/.test(b.role)) { b.out = out; const first = b.role.startsWith('setup'), box = first ? (/\bgraph\b/.test(b.role) ? el('<figure class="snip git"><div class="repo"></div></figure>') : null) : session(b, out); shown.set(b, box); if (box) body.append(box); continue; }
    if (b.role === 'given') { given[b.lang] = [given[b.lang], b.code].filter(Boolean).join('\n'); const f = el(`<figure class="snip ${b.lang}"><div class="top"><span>${b.lang === 'ci' ? 'The project' : LANGS[b.lang]}</span><span class="engine">The examples below use this</span></div></figure>`); f.append(code(b.code, b.lang)); body.append(f); continue; }
    if (b.role === 'setup') { setup[b.lang] = [setup[b.lang], b.code].filter(Boolean).join('\n'); const d = el('<details class="given"><summary>Extra tables used below</summary></details>'); d.append(code(b.code, b.lang)); body.append(d); continue; }
    if (/^(run|native)\b/.test(b.role)) { const box = example(b, out, { tables: m.tables, given: { ...given }, setup: setup[b.lang] }); box.dataset.l = b.lang; if (pair && /\bsame\b/.test(b.role)) together(pair, box); else { body.append(box); pair = box; } } else { const f = el(`<figure class="snip still ${b.lang}"></figure>`); f.append(code(b.code, b.lang)); if (out) f.append(recorded(out)); body.append(f); }
  }
  if (m.tables.length) { const d = el('<details class="given wide"><summary>The tables in this lesson</summary></details>'); for (const n of m.tables) { const x = describe(m.lang === 'tsql' ? 'tsql' : 'sql', n); d.append(el(`<h4>${n}</h4>`), el(`<p class="small">${esc(x.about)}</p>`), table(preview(n), { limit: 8 })); } body.prepend(d); }
  const heads = $$('h2', body); heads.forEach((h) => { h.id = slug(h.textContent); }); $('.toc', page).innerHTML = `<ul>${heads.map((h) => `<li><button data-to="${h.id}">${h.innerHTML}</button></li>`).join('')}<li><button data-to="practice">Practice set</button></li></ul>`; $('.toc', page).onclick = (e) => { const b = e.target.closest('[data-to]'); if (b) document.getElementById(b.dataset.to).scrollIntoView(); };
  /* The questions about a part stand right below it. */
  const tries = heads.flatMap((h, i) => { const qs = meta.questions.filter((q) => q.part === h.id); if (!qs.length) return []; const box = el(`<section class="try" id="try-${h.id}"><h3>Now you</h3><ul class="list"></ul></section>`); if (heads[i + 1]) heads[i + 1].before(box); else body.append(box); return [[box, qs]]; });
  const next = after(id), foot = el('<section class="practice"></section>'), draw = () => { const read = store.lessonRead(id); for (const [box, qs] of tries) fill($('ul', box), qs.map((q) => row(q, `#/q/${q.id}?in=part`)).join('')); fill(foot, `<h2 id="practice">Practice set ${squares(meta.questions)}</h2><p>${tries.length ? 'All exercises of this lesson in one list. Come back to them a few days later.' : 'Do these before you move on. Help is there when you are stuck, one step at a time.'}</p><ul class="list">${meta.questions.map((q) => row(q)).join('')}</ul><div class="acts"><button class="${read ? 'alt' : 'go'}" data-read>${read ? 'Lesson read. Mark as unread' : 'Mark lesson as read'}</button>${next ? `<a class="${read ? 'go' : 'alt'}" href="#/m/${next.id}">Next: ${esc(next.title)}</a>` : ''}</div>`); };
  draw(); choose(page); foot.addEventListener('click', (e) => { if (e.target.closest('[data-read]')) { store.readLesson(id, !store.lessonRead(id)); draw(); } }); page.append(foot); host.replaceChildren(page); sessions(shown, page).catch((e) => console.error(e)); return { update: draw };
}
