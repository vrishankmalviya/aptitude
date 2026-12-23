/* Questions answered with a tap or a word: pick the right answer, sort lines into groups, name it.
   Each gets the same tools from question.js: where to draw, what was saved, and what to tell when the answer is right or wrong. */
import { shuffled } from '../content.js';
import { $, $$, el, esc, inline } from '../ui.js';

const seed = (q) => q.id.length * 7919 + q.id.charCodeAt(q.id.length - 1);
const because = (li, why) => { if (!$('.because', li)) li.append(el(`<p class="because">${inline(why)}</p>`)); };

export function choice({ q, stage, mock, saved, report, finish, wrong, slip }) {
  const list = shuffled(q.choices.map((c, i) => ({ ...c, i })), seed(q)), many = q.choices.filter((c) => c.ok).length > 1, box = el(`<div class="pick"><p class="label">${many ? 'Pick every one that is right' : 'Pick one'}</p><ul class="options">${list.map((c, k) => `<li><button data-k="${k}" aria-pressed="false">${inline(c.text)}</button></li>`).join('')}</ul>${many || mock ? `<div class="acts"><button class="go">${mock ? 'Submit' : 'Check'}</button></div>` : ''}<p class="said" role="status"></p></div>`), on = new Set(), said = $('.said', box), show = () => $$('[data-k]', box).forEach((b, k) => b.setAttribute('aria-pressed', on.has(k))); stage.replaceChildren(box);
  if (saved?.code) { saved.code.split(',').forEach((i) => { const k = list.findIndex((c) => c.i === Number(i)); if (k >= 0) on.add(k); }); show(); }
  const right = () => list.every((c, k) => c.ok === on.has(k)), end = () => { said.className = 'said yes'; said.textContent = 'Right.'; $$('.options li', box).forEach((li, k) => { const c = list[k], b = $('button', li); b.disabled = true; b.classList.toggle('hit', c.ok); if (c.ok || many) because(li, c.why); }); finish(); };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.k === undefined) { if (!on.size) { said.className = 'said'; said.textContent = many ? 'Pick at least one first.' : 'Pick one first.'; return; } const ok = right(); report(ok, [...on].map((k) => list[k].i).join(',')); if (mock) { said.textContent = 'Submitted.'; return; } if (ok) { end(); return; } const missing = list.filter((c, k) => c.ok && !on.has(k)).length, extra = list.filter((c, k) => !c.ok && on.has(k)).length; said.className = 'said no'; said.textContent = [missing && `${missing === 1 ? 'One right answer is' : `${missing} right answers are`} missing`, extra && `${extra === 1 ? 'one of yours does' : `${extra} of yours do`} not belong`].filter(Boolean).join(', and ').replace(/^o/, 'O') + '.'; wrong(); return; }
    const k = Number(b.dataset.k); if (many || mock) { if (on.has(k)) on.delete(k); else { if (!many) on.clear(); on.add(k); } show(); said.textContent = ''; return; }
    on.clear(); on.add(k); show(); const ok = list[k].ok; report(ok, String(list[k].i)); if (ok) { end(); return; } b.disabled = true; b.classList.add('miss'); because(b.parentNode, list[k].why); said.className = 'said no'; said.textContent = 'Not that one. Read why, then pick again.'; slip(); wrong();
  });
}

export function match({ q, stage, mock, saved, report, finish, wrong, slip }) {
  const labels = q.labels ? q.labels.split('|').map((l) => l.trim()) : [...new Set(q.pairs.map((p) => p.label))], list = shuffled(q.pairs.map((p, i) => ({ ...p, i })), seed(q)), chips = labels.length < 6 && labels.join('').length < 60, had = saved?.code ? saved.code.split('\u0001') : [];
  const field = (p, k) => (chips ? `<span class="labels" role="radiogroup" aria-label="Group">${labels.map((l) => `<label class="tick"><input type="radio" name="p${k}" value="${esc(l)}"${had[p.i] === l ? ' checked' : ''}><span>${inline(l)}</span></label>`).join('')}</span>` : `<select name="p${k}" aria-label="Group"><option value="">Choose</option>${labels.map((l) => `<option${had[p.i] === l ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`);
  const box = el(`<form class="match"><ul class="pairs">${list.map((p, k) => `<li><span class="what">${inline(p.text)}</span>${field(p, k)}</li>`).join('')}</ul><div class="acts"><button class="go">${mock ? 'Submit' : 'Check'}</button></div><p class="said" role="status"></p></form>`), said = $('.said', box); stage.replaceChildren(box);
  box.addEventListener('input', (e) => { e.target.closest('li').classList.remove('no', 'yes'); said.textContent = ''; });
  box.addEventListener('submit', (e) => {
    e.preventDefault(); const d = new FormData(box), got = list.map((_, k) => d.get(`p${k}`) || ''), open = got.filter((g) => !g).length; said.className = 'said'; if (open && !mock) { said.textContent = open === list.length ? 'Choose a group for every line.' : `${open === 1 ? 'One line is' : `${open} lines are`} still open.`; return; }
    const good = list.map((p, k) => got[k] === p.label), n = good.filter(Boolean).length, ok = n === list.length; report(ok, q.pairs.map((_, i) => got[list.findIndex((p) => p.i === i)]).join('\u0001'), n, list.length); if (mock) { said.textContent = 'Submitted.'; return; }
    $$('.pairs li', box).forEach((li, k) => { li.classList.toggle('yes', good[k]); li.classList.toggle('no', !good[k]); if (ok) { because(li, list[k].why); $$('input, select', li).forEach((x) => { x.disabled = true; }); } }); if (ok) { said.className = 'said yes'; said.textContent = 'All of them are right.'; $('.go', box).disabled = true; finish(); return; } said.className = 'said no'; said.textContent = `${n} of ${list.length} are right. Look at the marked ones again.`; slip(); wrong();
  });
}

const plain = (s) => s.trim().toLowerCase().replace(/^[`"'“”‘’]+|[`"'“”‘’.]+$/g, '').replace(/\s+/g, ' ');
export function word({ q, stage, mock, saved, report, finish, wrong }) {
  const box = el(`<div class="answer"><label>Your answer<span class="field"><input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></span></label><div class="acts"><button class="go">${mock ? 'Submit' : 'Check'}</button></div><p class="said" role="status"></p></div>`), field = $('input', box), said = $('.said', box); stage.replaceChildren(box); if (saved?.code) field.value = saved.code;
  const go = () => { const v = plain(field.value); if (!v) { said.className = 'said'; said.textContent = 'Type your answer first.'; return; } const ok = q.answer.split(' | ').some((a) => plain(a) === v); report(ok, field.value); if (mock) { said.textContent = 'Submitted.'; return; } said.className = `said ${ok ? 'yes' : 'no'}`; said.textContent = ok ? 'Right.' : 'Not that. Try again.'; if (ok) finish(); else wrong(); }; $('.go', box).onclick = go; field.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
}
