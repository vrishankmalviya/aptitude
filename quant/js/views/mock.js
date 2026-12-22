/* Mock rounds: a clock, no help, no detail about what failed, then a debrief. */
import * as content from '../content.js';

import * as store from '../store.js';
import { $, el, esc, facts, langTags, nameOfDay } from '../ui.js';
import { mountQuestion } from './question.js';

const KEY = 'quantdesk.mock'; const code = (l, ...lv) => ({ l, lv, kinds: ['code'] });
export const ROUNDS = [
  { id: 'oa', name: 'Online assessment', minutes: 60, about: 'Three coding problems in Python or C++. The usual first filter.', slots: [code('py', 'easy', 'medium'), code('py', 'medium'), code('py', 'hard')], prefer: 'logic' },
  { id: 'data', name: 'Data round', minutes: 45, about: 'Two SQL queries and one T-SQL query on trades and prices, and a pandas or Python task.', slots: [code('sql', 'medium'), code('sql', 'hard', 'medium'), code('tsql', 'medium', 'hard'), code('py', 'medium')] },
  { id: 'cpp', name: 'C++ round', minutes: 50, about: 'Read code, find a bug, then write something small that has to be right.', slots: [{ l: 'cpp', lv: ['easy', 'medium'], kinds: ['trace', 'bug'] }, { l: 'cpp', lv: ['medium', 'hard'], kinds: ['bug', 'trace'] }, code('cpp', 'medium'), code('cpp', 'hard', 'medium')], home: 'cpp' },
  { id: 'review', name: 'Code review round', minutes: 35, about: 'Five pieces of code that look fine. Find what is wrong and fix it.', slots: ['py', 'sql', 'cpp', 'py', 'tsql'].map((l) => ({ l, lv: ['medium', 'hard', 'easy'], kinds: ['bug'] })) },
  { id: 'four', name: 'All four languages', minutes: 75, about: 'One medium or hard problem in each language, back to back.', slots: ['py', 'sql', 'tsql', 'cpp'].map((l) => code(l, 'medium', 'hard')) },
];
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, keep = (m) => { try { if (m) localStorage.setItem(KEY, JSON.stringify(m)); else localStorage.removeItem(KEY); } catch { /* the round lasts for this visit */ } };
let live = null, tick = 0; export const running = () => live || (live = load());
function draw(round) { // questions for a round: unseen first, one per slot
  const used = new Set(), seen = new Set(store.mocks().flatMap((m) => m.qs)); return round.slots.map((s) => { const all = content.shuffled(content.questions()).filter((q) => q.langs.includes(s.l) && s.kinds.includes(q.kind) && !used.has(q.id) && (!round.home || q.module.track === round.home)); const score = (q) => (seen.has(q.id) ? 8 : 0) + (store.statusOf(q.id) ? 4 : 0) + (s.lv.indexOf(q.level) < 0 ? 20 : s.lv.indexOf(q.level) * 2) + (round.prefer && q.module.track !== round.prefer ? 6 : 0); const q = all.sort((a, b) => score(a) - score(b))[0]; if (q) used.add(q.id); return q?.id; }).filter(Boolean);
}
const clock = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const left = (m) => m.start + m.minutes * 60000 - Date.now();
export function mockHome(host) {
  const past = store.mocks(), on = running(); host.replaceChildren(el(`<div class="page"><header class="head"><h1>Mock rounds</h1><p>A clock and no help. After you submit you see how many checks pass, not which ones, like most online assessments.</p></header>${on ? `<p class="flag">A round is still running: ${esc(on.name)}, ${clock(left(on))} left. <a href="#/mock/run">Go back to it</a></p>` : ''}
    <ul class="rounds">${ROUNDS.map((r) => `<li><div><h2>${r.name}</h2><p>${r.about}</p><p class="small">${r.slots.length} questions, ${r.minutes} minutes</p></div><button class="go" data-r="${r.id}">Start</button></li>`).join('')}</ul>${past.length ? `<h2>Earlier rounds</h2><ul class="list">${past.map((m) => { const n = m.qs.filter((q) => m.a[q]?.ok).length; return `<li><a class="qrow" href="#/mock/${m.id}"><span class="t"><b>${esc(m.name)}</b><small>${nameOfDay(store.dayKey(new Date(m.start)))}, ${clock(m.end - m.start)} used</small></span><strong>${n} of ${m.qs.length}</strong></a></li>`; }).join('')}</ul>` : ''}</div>`));
  $('.rounds', host).onclick = (e) => { const r = ROUNDS.find((x) => x.id === e.target.closest('[data-r]')?.dataset.r); if (!r) return; if (running() && !confirm('A round is still running. End it and start a new one?')) return; live = { id: `m${Date.now()}`, round: r.id, name: r.name, minutes: r.minutes, start: Date.now(), qs: draw(r), a: {}, at: 0 }; keep(live); location.hash = '#/mock/run'; };
}
export async function mockRun(host) {
  const m = running(); if (!m) { location.hash = '#/mock'; return; } if (left(m) <= 0) return finish(m); const page = el(`<div class="exam"><div class="exam-bar"><b class="clock" role="timer"></b><nav aria-label="Questions">${m.qs.map((id, i) => `<button data-i="${i}">${i + 1}</button>`).join('')}</nav><button class="alt" data-end>Finish round</button></div><div class="here"></div></div>`); host.replaceChildren(page); let mounted = null, since = Date.now();
  const spend = () => { const a = (m.a[m.qs[m.at]] ||= {}); a.ms = (a.ms || 0) + Date.now() - since; since = Date.now(); }; const marks = () => m.qs.forEach((id, i) => { const b = $(`[data-i="${i}"]`, page), a = m.a[id]; b.className = a?.total ? (a.ok ? 'ok' : 'part') : ''; b.setAttribute('aria-current', i === m.at); b.title = a?.total ? `${a.passed} of ${a.total} checks pass` : 'Not submitted'; });
  const show = async (i) => { mounted?.destroy(); m.at = i; keep(m); marks(); const id = m.qs[i], q = await content.fullQuestion(id); mounted = mountQuestion($('.here', page), q, { mode: 'mock', saved: m.a[id], onAnswer: (a) => { m.a[id] = { ...m.a[id], ...a, ...(a.total && m.a[id]?.ok && !a.ok ? { ok: true, passed: m.a[id].passed, total: m.a[id].total } : {}) }; keep(m); marks(); } }); };
  page.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { spend(); show(Number(b.dataset.i)); } if (e.target.closest('[data-end]') && confirm('Finish this round? You cannot come back to it.')) { spend(); finish(m); } });
  clearInterval(tick); const beat = () => { if (!page.isConnected) { clearInterval(tick); if (live === m) { spend(); keep(m); } return; } const t = left(m), c = $('.clock', page); c.textContent = clock(t); c.classList.toggle('low', t < 5 * 60000); if (t <= 0) { spend(); finish(m); } }; tick = setInterval(beat, 1000); await show(m.at); beat();
}
function finish(m) { clearInterval(tick); m.end = Math.min(Date.now(), m.start + m.minutes * 60000); live = null; keep(null); store.saveMock(m); for (const id of m.qs) { const a = m.a[id]; if (a?.ok) store.solved(id, 0); else if (!store.statusOf(id)) store.tried(id, a?.code, a?.lang || content.question(id)?.langs[0]); } location.hash = `#/mock/${m.id}`; }
export function mockResult(host, id) {
  const m = store.mocks().find((x) => x.id === id); if (!m) { location.hash = '#/mock'; return; } const n = m.qs.filter((q) => m.a[q]?.ok).length;
  host.replaceChildren(el(`<div class="page"><header class="head"><h1>${n} of ${m.qs.length} solved</h1><p>${esc(m.name)}, ${clock(m.end - m.start)} of ${m.minutes}:00 used. ${n === m.qs.length ? 'Clean round.' : 'Open what you missed. Help is unlocked now, and it will come back in your Try again list.'}</p></header><ul class="list">${m.qs.map((qid) => { const q = content.question(qid), a = m.a[qid] || {}; return q ? `<li><a class="qrow" href="#/q/${qid}?in=mock"><span class="t"><b>${esc(q.title)}</b><small>${facts(q)}. You used ${clock(a.ms || 0)}</small></span>${langTags(q)}<strong class="${a.ok ? 'yes' : 'no'}">${a.ok ? 'Solved' : a.total ? `${a.passed} of ${a.total} checks` : 'Not submitted'}</strong></a></li>` : ''; }).join('')}</ul><div class="acts"><a class="go" href="#/mock">Another round</a></div></div>`));
}

