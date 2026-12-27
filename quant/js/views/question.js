/* One question: the ticket on the left, the bench on the right, help in three steps. */
import { bench, verdict } from '../bench.js';
import { paper, shuffled } from '../content.js';
import { describe, preview } from '../market.js';
import { LANGS } from '../parse.js';
import * as engines from '../run/index.js';
import { parseThreads, Machine } from '../run/threads.js';
import { prefer, preferred } from '../prefer.js';
import * as store from '../store.js';
import * as picks from './picks.js';
import { OLD, mark } from '../old.js';
import { $, $$, KIND, code, colours, el, esc, facts, inline, item, nameOfDay, prose, table, when } from '../ui.js';

/* Kinds that are answered with a tap or a word, so there is no code to write or to show. */
const TAPS = Object.keys(picks), SAY = { solved: 'Filled', helped: 'Partial', code: 'Partial' };
export const stamp = (s, at, fresh) => el(`<div class="stamp ${s}${fresh ? ' fresh' : ''}" role="img" aria-label="${s === 'solved' ? 'Solved alone' : 'Solved with help'}"><b>${SAY[s]}</b><span>${when(at)}</span></div>`);

function tables(q, lang) {
  if (!q.tables?.length) return null; const box = el(`<div class="tables"><p class="label">Tables</p></div>`);
  for (const t of q.tables) { const d = describe(lang === 'tsql' ? 'tsql' : 'sql', t); const x = el(`<details><summary><b>${t}</b> <span>${esc(d.about)}</span></summary><ul class="cols">${d.cols.map((c) => `<li><code>${c.name}</code> <small>${c.type.toLowerCase()}${c.key ? ', key' : ''}${c.optional ? ', can be NULL' : ''}</small></li>`).join('')}</ul></details>`); x.addEventListener('toggle', () => { if (x.open && !$('.result', x)) x.append(table(preview(t), { limit: 12 })); }); box.append(x); }
  return box;
}
/* What there is before the learner starts: tables, the repository, code that is given. */
const before = (q, lang) => { const box = lang === 'git' && q.kind !== 'trace' && (q.setup || !TAPS.includes(q.kind)) ? el('<div></div>') : null; if (box) import('../picture.js').then((m) => m.atStart(q)).then((x) => box.append(x)); const at = lang === 'ci' ? el('<div></div>') : null; if (at) import('../ci/view.js').then((m) => at.append(m.atStart(q))); return [tables(q, lang), box, at, ...pieces(q, lang)].filter(Boolean); };
/* The code around the answer, only to read. It runs together with the answer, so nobody has to type it. */
const named = (t) => [...new Set([...t.matchAll(/^(?:(?:async )?def|class) (\w+)|^(\w+)(?:: [^=]+)? = /gm)].map((m) => m[1] || m[2]))], long = (t) => t.split('\n').length > 16;
/* The first check, when it stands on its own: it shows what goes in and what must come out. */
export function example(q, l) {
  const first = (q.tests?.[l] || '').split('\n')[0].replace(l === 'py' ? /\s{2,}#.*$/ : /\s{2,}\/\/.*$/, '').trim(), call = first.replace(/^near\(|^output\(/, ''); if (first.length > 170 || /;$|^(def|class|import|from|for|with|async|const|auto|var) |TestClient|raises\(|^near\((\w+\()?\)/.test(first) || !/ == |^near\(/.test(first) || !new RegExp(`\\b(${(q.code[l] || '').match(/[A-Za-z_]\w*/g)?.filter((x, i, a) => a.indexOf(x) === i && x.length > 1).join('|') || 'no'})\\(`).test(call)) return '';
  if (q.ask.some((b) => (b.text || b.code || '').includes(first.split(' == ')[0]))) return ''; if (!first.startsWith('near(')) return first;
  const parts = ['']; let deep = 0; for (const c of first.slice(5, -1)) { if ('([{'.includes(c)) deep++; if (')]}'.includes(c)) deep--; if (c === ',' && !deep) parts.push(''); else parts[parts.length - 1] += c; } return `${parts[0]}  ${l === 'py' ? '#' : '//'} about ${parts[1].trim()}`;
}
function pieces(q, lang) {
  const part = (t, say, shut) => { if (!t) return null; const n = lang === 'py' && shut ? named(t) : [], d = el(`<details class="given"${shut ? '' : ' open'}><summary>${say}${n.length ? ` <span>${n.slice(0, 8).map((x) => `<code>${esc(x)}</code>`).join(' ')}</span>` : ''}</summary></details>`); d.append(code(t, lang)); return d; };
  const head = q.head?.[lang] ? el('<div class="given told"><p class="label">Write this</p></div>') : null; head?.append(code(q.head[lang], lang)); const g = lang === 'ci' ? '' : q.given?.[lang], a = q.after?.[lang];
  const now = q.now?.[lang] ? part(q.now[lang], 'The code today, only to read', false) : null; now?.append(el('<button class="link" data-take>Copy it into the editor</button>'));
  const one = q.kind === 'code' ? example(q, lang) : '', eg = one ? el('<div class="given told"><p class="label">For example</p></div>') : null; eg?.append(code(one, lang));
  return [now, head, eg, part(g, 'Already there. It runs before your code', long(g || '')), part(a, 'Already there. It runs after your code', long(a || ''))];
}

/* The answer of a question without code. */
const solution = (q) => el(q.kind === 'choice' ? `<ul class="options shown">${q.choices.filter((c) => c.ok).map((c) => `<li><p class="hit">${inline(c.text)}</p><p class="because">${inline(c.why)}</p></li>`).join('')}</ul>` : q.kind === 'match' ? `<ul class="pairs shown">${q.pairs.map((p) => `<li class="yes"><span class="what">${inline(p.text)}</span><b>${inline(p.label)}</b><p class="because">${inline(p.why)}</p></li>`).join('')}</ul>` : q.kind === 'word' ? `<p class="hit"><b>${esc(q.answer.split(' | ')[0])}</b></p>` : `<ol class="built shown">${q.steps.map((s) => `<li>${inline(s)}</li>`).join('')}</ol>`);
/* Editors used to open with half an answer in them. Whoever only pressed Check there has that text stored as an answer: it does not count. */
const own = (q, codes) => Object.fromEntries(Object.entries(codes || {}).filter(([l, t]) => !(q.kind === 'code' && OLD.has(mark(`${q.id} ${l} ${t.trim()}`)))).map(([l, t]) => [l, q.kind === 'code' && l === 'cpp' && q.given?.cpp ? without(t, q.given.cpp) : t]));
/* C++ allows a struct only once. What now stands above the answer leaves an older one, whatever the spaces in it. */
export function without(text, given) {
  const L = given.split('\n').filter((x) => !/^\s*#include/.test(x)), at = [...text].flatMap((c, i) => (/\s/.test(c) ? [] : [i])), bare = at.map((i) => text[i]).join('');
  for (let k = 0; k < L.length; k++) { if (!/^(struct|enum|class|template)\b/.test(L[k])) continue; const want = L.slice(k).join('').replace(/\s/g, ''), i = bare.indexOf(want); if (i >= 0) return (text.slice(0, at[i]) + text.slice(at[i + want.length - 1] + 1).replace(/^\s*\n/, '')).trimStart(); } return text;
}
/* mode: 'practice' (help, stamps) or 'mock' (no help, no detail). next: { href, label } */
export function mountQuestion(host, q, { mode = 'practice', next = null, saved = null, onAnswer = () => {}, note = '' } = {}) {
  const mock = mode === 'mock', past = store.get(q.id), back = !mock && past.due && past.due <= store.dayKey(); const last = mock ? saved?.lang : back ? '' : past.lang, kept = own(q, mock ? saved?.codes : back ? {} : past.code); const codeAt = () => ({ ...store.get(q.id).codeAt }); let at = codeAt(), help = 0, misses = 0, lang = [last, preferred()].find((l) => q.langs.includes(l)) || q.langs[0], live = null, done = false, slipped = false; const taps = TAPS.includes(q.kind), last3 = taps || q.steps || ['trace', 'number'].includes(q.kind) ? 'answer' : 'code';
  const page = el(`<article class="work ${paper(q, lang)}">
    <section class="ticket">
      <header class="slip"><div><h1>${esc(q.title)}</h1><p class="facts">${facts(q)}</p></div><div class="stamp-at"></div></header>
      <div class="body"><div class="ask"></div><div class="extra"></div>${mock ? '' : `
        ${taps ? '' : `<details class="plan"${past.plan && !back ? ' open' : ''}><summary>Write your plan first</summary><textarea rows="4" aria-label="Your plan" placeholder="In your own words: what goes in, what comes out, and the steps between.">${esc((!back && past.plan) || '')}</textarea></details>`}
        <div class="ladder"><button data-step="1" aria-expanded="false">Explain the question</button><div class="panel" data-panel="1" hidden></div><button data-step="2" aria-expanded="false">Explain the logic</button><div class="panel" data-panel="2" hidden></div><button data-step="3" aria-expanded="false" disabled>Show the ${last3}<small>Read the logic first</small></button><div class="panel" data-panel="3" hidden></div></div>`}
      </div>
    </section>
    <section class="side"><div class="langs"></div><div class="work-area"></div><div class="after" hidden></div></section></article>`);
  host.replaceChildren(page); const stage = $('.work-area', page), after = $('.after', page), extra = $('.extra', page);
  const WHY = { code: 'Back again because you saw the code last time. Try it without help.', helped: 'Back again because you needed help last time. Try it on your own.', solved: 'Back once more to see whether it stuck.', tried: 'Back again because you missed it in a mock round.' };
  $('.ask', page).append(prose(q.ask, q.lang)); if (note || back) $('.ask', page).before(el(`<p class="flag">${esc(note || WHY[past.s])}</p>`));
  if (!mock && past.done && !back) $('.stamp-at', page).append(stamp(past.s === 'solved' ? 'solved' : past.s === 'code' ? 'code' : 'helped', past.done));

  /* ---- help, one step at a time ---- */
  const fill = { 1: () => prose(q.explain, q.lang), 2: () => { const b = prose(q.logic, q.lang), mine = $('.plan textarea', page)?.value.trim(); if (mine) { const two = el(`<div class="compare"><div><h4>Your plan</h4><p class="mine">${esc(mine)}</p></div><div><h4>The logic</h4></div></div>`); two.children[1].append(b); return two; } return b; },
    3: () => { const b = el('<div class="model"></div>'); if (taps || q.steps) b.append(solution(q)); if (q.code[lang]) b.append(code(q.code[lang], lang)); if (q.notes?.length) b.append(prose(q.notes, lang)); (q.alt?.[lang] || []).forEach((a) => b.append(el('<h4>Another way</h4>'), code(a, lang))); return b; } };
  const open = (n) => {
    const b = $(`[data-step="${n}"]`, page), p = $(`[data-panel="${n}"]`, page), on = p.hidden; if (on) p.replaceChildren(fill[n]()); p.hidden = !on; b.setAttribute('aria-expanded', on); b.classList.remove('nudge'); if (!on) return; if (!done) { help = Math.max(help, n); if (n === 3) store.sawCode(q.id); }
    if (n === 2) unlock(); if (n === 3 && !done && (taps || ['trace', 'number', 'interleave'].includes(q.kind))) finish(false);
  };
  const unlock = () => { const b = $('[data-step="3"]', page); if (b) { b.disabled = false; $('small', b)?.remove(); } };
  const nudge = () => { if (mock || done) return; const b = $(`[data-step="${$('[data-panel="1"]', page).hidden && misses < 2 ? 1 : $('[data-panel="2"]', page).hidden ? 2 : 3}"]`, page); if (b && !b.disabled) { $$('.nudge', page).forEach((x) => x.classList.remove('nudge')); b.classList.add('nudge'); } };
  $('.ladder', page)?.addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) open(Number(b.dataset.step)); });
  $('.plan textarea', page)?.addEventListener('input', (e) => store.setPlan(q.id, e.target.value));

  function finish(ok = true) {
    if (done) return; done = true; unlock(); if (mock) return; const r = ok ? store.solved(q.id, help) : store.get(q.id), alone = r.s === 'solved'; if (ok) $('.stamp-at', page).replaceChildren(stamp(alone ? 'solved' : 'helped', Date.now(), true));
    const says = !ok ? (alone ? 'You solved this one before, so it stays solved.' : 'You have seen the answer, so this one comes back in two days.') : !alone ? slipped && help < 2 ? 'Right in the end. It comes back in two days, to see whether it stuck.' : 'Solved with help. It comes back in two days, and then you do it alone.' : r.due ? `Solved on your own. It comes back once more on ${nameOfDay(r.due)}.` : 'Solved on your own.';
    after.hidden = false; after.innerHTML = `<div class="done"><p>${says}</p>${next ? `<a class="go" href="${next.href}">${esc(next.label)}</a>` : ''}${ok && help < 3 ? `<button class="alt" data-model>${taps ? 'Read more about it' : 'Compare with the model answer'}</button>` : ''}</div>`;
    $('[data-model]', after)?.addEventListener('click', () => { if ($('[data-panel="3"]', page).hidden) open(3); $('[data-panel="3"]', page).scrollIntoView({ block: 'start' }); });
  }
  const wrong = () => { misses++; nudge(); };

  /* ---- code ---- */
  const start = (l) => (q.kind === 'bug' ? q.buggy : '');
  extra.addEventListener('click', (e) => { if (e.target.closest('[data-take]') && live) { live.ed.value = q.now[lang]; live.ed.focus(); } });
  async function write(doc, opts = {}) {
    live?.destroy(); live = await bench(stage, { lang, doc, q, reset: start(lang), onChange: (v) => { kept[lang] = v; if (!mock) { store.setCode(q.id, lang, v); at = codeAt(); } else onAnswer({ code: v, codes: { ...kept }, lang }); }, check: true, checkLabel: mock ? 'Submit' : 'Check',
      onResult: (r, src, out, { jump }) => { const ok = verdict(r, lang, out, { jump, brief: mock }); if (mock) { onAnswer({ code: src, lang, ok, passed: r.checks.filter((c) => c.ok).length, total: r.checks.length }); return; } store.tried(q.id, src, lang); if (ok) finish(); else if (!r.stopped) wrong(); }, ...opts }); return live;
  }
  const kinds = {
    code() {
      extra.replaceChildren(...before(q, lang)); const doc = (l) => kept[l] ?? start(l);
      if (q.langs.length > 1) { const bar = $('.langs', page); bar.innerHTML = q.langs.map((l) => `<button class="${l}" aria-pressed="${l === lang}" data-l="${l}">${LANGS[l]}</button>`).join(''); bar.onclick = (e) => { const l = e.target.dataset?.l; if (!l || l === lang) return; lang = l; prefer(l); if (mock) onAnswer({ lang }); else store.setLang(q.id, l); page.className = `work ${paper(q, lang)}`; $$('button', bar).forEach((b) => b.setAttribute('aria-pressed', b.dataset.l === l)); extra.replaceChildren(...before(q, lang)); const p = $('[data-panel="3"]', page); if (p && !p.hidden) p.replaceChildren(fill[3]()); write(doc(l)); }; }
      write(doc(lang));
    },
    bug() {
      extra.replaceChildren(...before(q, lang)); const fixable = lang === 'sql' || lang === 'tsql' || q.tests?.[lang], mend = () => write(kept[lang] ?? q.buggy);
      if (mock && fixable) { mend().then((w) => w.box.before(el('<p class="label">In a round there is no clicking first. Find the mistake and fix it</p>'))); return; }
      const L = q.buggy.split('\n'), box = el(`<div class="spot"><p class="label">Click the line with the bug</p><ol>${L.map((l, i) => `<li><button data-n="${i + 1}"${l.trim() ? '' : ' disabled'}><code>${esc(l) || ' '}</code></button></li>`).join('')}</ol><p class="said" role="status"></p></div>`); stage.replaceChildren(box);
      colours(q.buggy, lang).then((html) => { const H = html.split('\n'); $$('code', box).forEach((c, i) => { if (L[i]) c.innerHTML = H[i]; }); }); engines.warm(lang);
      box.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-n]'); if (!b) return; const n = Number(b.dataset.n), said = $('.said', box); if (!q.bugLines.includes(n)) { b.disabled = true; b.classList.add('fine'); said.textContent = `Line ${n} is fine. Look again.`; misses++; if (misses > 1) nudge(); return; }
        if (!fixable) { b.classList.add('hit'); said.textContent = `Yes, line ${n}.`; onAnswer({ ok: true, passed: 1, total: 1 }); store.tried(q.id, undefined, lang); finish(); return; }
        const w = await mend(); w.box.before(el(`<p class="found">Yes, line ${n}. Now fix it.</p>`)); if (w.ed.value === q.buggy) w.ed.markLine(n);
      });
    },
    trace() {
      const n = q.out.split('\n').length, box = el(`<div class="answer"><div class="src"></div><label>${lang === 'ci' ? 'Type a line for each job, in the order of the file, for example <code>test: success</code>. The others are failure, skipped, cancelled and waiting' : 'Type what it prints'}<textarea rows="${Math.min(8, Math.max(3, n + 1))}" spellcheck="false" autocapitalize="off" autocorrect="off"></textarea></label><div class="acts"><button class="go">${mock ? 'Submit' : 'Check'}</button></div><p class="said" role="status"></p></div>`); extra.replaceChildren(...before(q, lang)); $('.src', box).append(code(q.trace, lang)); stage.replaceChildren(box); const area = $('textarea', box), loose = (s) => s.trim().split('\n').map((l) => l.trim().replace(/\s+/g, ' ')), columns = lang === 'git' && /^[ MADRCU?!]{2} \S/m.test(q.out), clean = columns ? (s) => s.replace(/^\n+|\s+$/g, '').split('\n').map((l) => l.trimEnd()) : loose; if (saved?.code) area.value = saved.code;
      $('.go', box).onclick = () => { const got = clean(area.value), want = clean(q.out), i = want.findIndex((l, k) => l !== got[k]), ok = i < 0 && got.length === want.length, said = $('.said', box); store.tried(q.id, undefined, lang); if (mock) { onAnswer({ code: area.value, lang, ok, passed: ok ? 1 : 0, total: 1 }); said.textContent = 'Submitted.'; return; }
        if (ok) { said.className = 'said yes'; said.textContent = lang === 'ci' ? 'Exactly right.' : 'That is exactly what it prints.'; finish(); } else { said.className = 'said no'; said.textContent = !area.value.trim() ? 'Type the output first.' : columns && `${loose(area.value)}` === `${loose(q.out)}` ? 'The letters are right. Now mind the spaces: which column does each one stand in?' : i >= 0 && i < got.length ? `Line ${i + 1} is not right.` : got.length < want.length ? `There ${want.length - got.length === 1 ? 'is one more line' : `are ${want.length - got.length} more lines`}.` : 'Too many lines.'; wrong(); } };
    },
    number() {
      const box = el(`<div class="answer"><label>Your answer<span class="field"><input inputmode="decimal" autocomplete="off" spellcheck="false">${q.unit ? `<em>${esc(q.unit)}</em>` : ''}</span></label><div class="acts"><button class="go">${mock ? 'Submit' : 'Check'}</button></div><p class="said" role="status"></p><details class="pad"><summary>${lang === 'git' ? 'Try it out' : 'Work it out in Python'}</summary><div></div></details></div>`); stage.replaceChildren(box); const field = $('input', box); if (saved?.code) field.value = saved.code; const pad = $('.pad', box);
      pad.addEventListener('toggle', () => { if (!pad.open || $('.bench', pad)) return; bench($('div', pad), lang === 'git' ? { lang, doc: '', q } : { lang: 'py', doc: '', q: {} }); }); const go = () => { const t = field.value.replace(/[,\s%$]/g, ''), f = /^(-?[\d.]+)\/([\d.]+)$/.exec(t), v = f ? f[1] / f[2] : Number(t), said = $('.said', box); if (!t || !Number.isFinite(v)) { said.textContent = 'Type a number. A fraction such as 1/3 also works.'; return; } const ok = Math.abs(v - Number(q.answer)) <= Number(q.tolerance || 0) + 1e-9; store.tried(q.id, undefined, lang); if (mock) { onAnswer({ code: field.value, lang, ok, passed: ok ? 1 : 0, total: 1 }); said.textContent = 'Submitted.'; return; }
        said.className = `said ${ok ? 'yes' : 'no'}`; said.textContent = ok ? 'Right.' : 'Not that. Try again.'; if (ok) finish(); else wrong(); }; $('.go', box).onclick = go; field.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    },
    order() {
      const lines = q.steps || q.code[lang].split('\n').filter((l) => l.trim()), all = shuffled([...lines, ...(q.extra ? q.extra.split('\n').filter((l) => l.trim()) : [])].map((t, i) => ({ t, i })), q.id.length * 7919), placed = []; extra.replaceChildren(...before(q, lang));
      const box = el(`<div class="arrange"><p class="label">${q.steps ? 'Tap the steps in the right order' : 'Tap lines in the order they should run'}${q.extra ? '. Some do not belong' : ''}</p><ol class="built"></ol><ul class="pool"></ul><div class="acts"><button class="go">${mock ? 'Submit' : 'Check'}</button><button class="link end" data-clear>Clear</button></div><div class="out" aria-live="polite"></div></div>`); stage.replaceChildren(box); if (!q.steps) engines.warm(lang); else $('.arrange', stage).classList.add('words'); let paint = new Map(); if (q.steps) paint = new Map(all.map((x) => [x.t, inline(x.t)])); else Promise.all([...new Set(all.flatMap((x) => [x.t, x.t.trim()]))].map(async (t) => [t, await colours(t, lang)])).then((l) => { paint = new Map(l); draw(); });
      const draw = () => { $('.built', box).innerHTML = placed.map((x, k) => `<li><button data-out="${k}"><code>${paint.get(x.t) ?? esc(x.t)}</code></button></li>`).join('') || `<li class="none">${q.steps ? 'Tap the first step below' : 'Nothing yet'}</li>`; $('.pool', box).innerHTML = all.map((x, k) => `<li><button data-in="${k}"${placed.includes(x) ? ' disabled' : ''}><code>${paint.get(x.t.trim()) ?? esc(x.t.trim())}</code></button></li>`).join(''); }; draw();
      box.addEventListener('click', async (e) => {
        const b = e.target.closest('button'); if (!b) return; if (b.dataset.in) { placed.push(all[b.dataset.in]); draw(); } else if (b.dataset.out) { placed.splice(b.dataset.out, 1); draw(); } else if (b.hasAttribute('data-clear')) { placed.length = 0; draw(); }
        else if (b.classList.contains('go')) { const src = placed.map((x) => x.t).join('\n'), out = $('.out', box); if (!placed.length) return; b.disabled = true; out.innerHTML = '<p class="small"><i class="spin"></i>Checking</p>'; const r = src === lines.join('\n') ? { checks: [{ ok: true, label: '' }], out: [] } : q.steps ? { checks: [{ ok: false }], out: [] } : await engines.check(lang, src, q); b.disabled = false; const bad = r.checks.find((c) => !c.ok), ok = !r.error && !bad && r.checks.length > 0; store.tried(q.id, undefined, lang); if (mock) { onAnswer({ code: src, lang, ok, passed: ok ? 1 : 0, total: 1 }); out.innerHTML = '<p class="small">Submitted.</p>'; return; }
          out.innerHTML = `<p class="verdict ${ok ? 'yes">This order works.' : 'no">Not yet.'}</p>`; if (ok) { finish(); return; } const k = placed.findIndex((x, j) => x.t !== lines[j]); out.append(el(`<p>${k >= lines.length || k < 0 ? 'Something is missing at the end.' : k === 0 ? 'Look at how it starts.' : `The first ${k === 1 ? (q.steps ? 'step is' : 'line is') : `${k} ${q.steps ? 'steps' : 'lines'} are`} right.`}</p>`)); if (r.error) out.append(item(r.error, lang)); else if (bad?.error || /error/.test(bad?.why)) out.append(el(`<p class="small">${esc(bad.error || bad.why)}</p>`)); wrong(); }
      });
    },
    interleave() {
      const m = parseThreads(q.threads), x = new Machine(m), box = el(`<div class="race"><p class="goal">${inline(m.goal)}</p><div class="shared"></div><div class="lanes">${m.threads.map((t, i) => `<div class="lane"><button class="alt" data-t="${i}">Run next step of ${esc(t.name)}</button><ol>${t.steps.map((s) => `<li>${inline(s.says)}</li>`).join('')}</ol></div>`).join('')}</div><p class="said" role="status"></p><div class="acts"><button class="link" data-again>Start over</button></div></div>`); stage.replaceChildren(box);
      const draw = () => { $('.shared', box).innerHTML = m.shared.map(([k]) => `<span><code>${esc(k)}</code> <b>${esc(JSON.stringify(x.s[k]))}</b></span>`).join(''); $$('.lane', box).forEach((l, i) => { $$('li', l).forEach((li, k) => { li.className = k < x.at[i] ? 'ran' : k === x.at[i] ? 'now' : ''; const at = x.log.findIndex(([a, b]) => a === i && b === k); li.dataset.at = at < 0 ? '' : at + 1; }); const b = $('button', l), end = x.at[i] >= m.threads[i].steps.length; b.disabled = !x.can(i); b.textContent = end ? `${m.threads[i].name} is finished` : x.can(i) ? `Run next step of ${m.threads[i].name}` : `${m.threads[i].name} has to wait`; }); }; draw();
      box.addEventListener('click', (e) => { const b = e.target.closest('button'), said = $('.said', box); if (!b) return; if (b.hasAttribute('data-again')) { x.reset(); said.textContent = ''; draw(); return; } x.step(Number(b.dataset.t)); draw(); if (!x.over) return; store.tried(q.id, undefined, 'py'); if (x.broken) { said.className = 'said yes'; said.textContent = x.deadlock ? 'Both are waiting for each other. You found the deadlock.' : 'You broke it. This order can happen for real.'; onAnswer({ ok: true, passed: 1, total: 1 }); finish(); } else { said.className = 'said no'; said.textContent = 'This order works out fine. Start over and find one that does not.'; wrong(); } });
    },
  };
  /* Something changed on another device: show its code, unless something newer was typed here, and its result. */
  function update() {
    if (mock) return; const s = store.get(q.id), was = at, plan = $('.plan textarea', page); at = codeAt(); for (const l of Object.keys(at)) if (at[l] > (was[l] || 0)) { kept[l] = own(q, { [l]: s.code[l] })[l] ?? ''; if (l === lang && live && live.ed.value !== kept[l]) live.ed.value = kept[l]; }
    if (plan && document.activeElement !== plan && plan.value !== (s.plan || '') && !back) plan.value = s.plan || ''; if (!done && s.done && s.done !== past.done) $('.stamp-at', page).replaceChildren(stamp(s.s === 'solved' ? 'solved' : 'helped', s.done));
  }
  if (taps) { extra.replaceChildren(...before(q, lang)); picks[q.kind]({ q, stage, mock, saved, finish, wrong, slip: () => { slipped = true; help = Math.max(help, 1); }, report: (ok, value, passed = ok ? 1 : 0, total = 1) => { store.tried(q.id, undefined, lang); if (mock) onAnswer({ code: value, lang, ok, passed, total }); } }); } else kinds[q.kind](); return { update, destroy: () => { live?.destroy(); } };
}
