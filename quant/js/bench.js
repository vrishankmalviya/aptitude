/* The bench: an editor, Run and Check, and what came out. Used by questions, lesson examples and mock rounds. */
import { TABLES } from './market.js';
import { LANGS } from './parse.js';
import * as engines from './run/index.js';
import { $, el, editor, esc, item, outlet, table } from './ui.js';

const KEYS = { cs: ['(', ')', '{', '}', ';', '=', '.', '<', '>', '[', ']', '"', ',', '$', '?', '_', ':', '+', '-', '*', '/', '!', '&', '|', '%'], py: ['(', ')', '[', ']', ':', '=', '_', '"', '.', ',', '{', '}', '+', '-', '*', '/', '<', '>', '%', '#'], cpp: ['(', ')', '{', '}', ';', ':', '<', '>', '=', '&', '*', '[', ']', '"', '.', ',', '_', '-', '+', '!', '|', '/', '#'], sql: ['(', ')', ',', '.', "'", '=', '*', '_', '<', '>', ';', '+', '-', '/', ':', '%'], tsql: ['(', ')', ',', '.', "'", '=', '*', '_', '@', '#', '<', '>', ';', '[', ']', '+', '-', '/', '%'], git: ['-', '.', '/', '"', '~', '^', '|', '>', '_', '*', '=', ':', '@', '#', '&'], ci: [':', '-', '"', '[', ']', '$', '{', '}', '.', '_', '/', '@', '|', "'", '*', '=', '>', '!', '&', '#', '(', ')'] };
export const schema = (tables) => Object.fromEntries((tables || []).map((t) => [t, Object.keys(TABLES[t].cols)]));
export const hintFor = (lang) => ({ sql: 'Write your query here', tsql: 'Write your query here', py: 'Write your code here', cpp: 'Write your code here', cs: 'Write your code here', git: 'Write your commands here, one per line', ci: 'Write your workflow here' })[lang];

/* check: null hides the button. onResult gets the graded result. */
export async function bench(host, { lang, doc, q = {}, onChange = () => {}, check = null, onResult = () => {}, quiet = false, reset = null, checkLabel = 'Check' }) {
  const box = el(`<div class="bench ${lang}">
    <div class="editor"></div>
    <div class="dock"><div class="keys" role="toolbar" aria-label="Symbols"><button data-k="tab">Tab</button><button data-k="undo">Undo</button>${KEYS[lang].map((k) => `<button data-c="${esc(k)}">${esc(k)}</button>`).join('')}</div>
    <div class="acts"><button class="alt" data-run>Run</button>${check ? `<button class="go" data-check>${checkLabel}</button>` : ''}<span class="engine" role="status"></span>${reset === null ? '' : '<button class="link end" data-reset>Start again</button>'}</div></div>
    <div class="out" aria-live="polite"></div></div>`);
  host.replaceChildren(box); const m = await editor(); const status = $('.engine', box), out = $('.out', box); let busy = false;
  const ed = m.createEditor({ parent: $('.editor', box), doc, lang, schema: schema(q.tables), label: `${LANGS[lang]} code`, hint: doc ? '' : hintFor(lang), onChange: (v) => { ed.markLine(0); onChange(v); }, onRun: () => go('run'), onCheck: () => check && go('check') });
  const say = () => { const s = engines.state(lang); status.innerHTML = !busy ? (s.name === 'loading' ? `${esc(s.text)}` : '') : s.name === 'loading' ? `<i class="spin"></i>${esc(s.text)}` : '<i class="spin"></i>Running <button class="link" data-stop>Stop</button>'; }; const off = engines.watch(() => (box.isConnected ? say() : off()));
  const jump = (n) => { ed.markLine(n); ed.focus(); };
  async function go(what) {
    if (busy) return; if (matchMedia('(pointer: coarse)').matches) document.activeElement?.blur(); busy = true; box.classList.add('busy'); const code = ed.value, write = outlet(out, lang, jump); say(); ed.markLine(0); const live = lang !== 'cpp' && what === 'run'; const r = await engines[what](lang, code, q, live ? write : () => {});
    busy = false; box.classList.remove('busy'); say(); if (!box.isConnected && what === 'run') return; const err = r.error || r.out.find((x) => x.type === 'error'); if (err?.line) ed.markLine(err.line);
    if (what === 'run') { const again = outlet(out, lang, jump); r.out.forEach(again); if (!r.out.length) out.append(el('<p class="small">It ran and printed nothing.</p>')); } else { out.replaceChildren(); onResult(r, code, out, { write, jump }); }
    if (matchMedia('(max-width: 899px)').matches) out.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c) ed.insert(b.dataset.c); else if (b.dataset.k === 'tab') ed.indent(); else if (b.dataset.k === 'undo') ed.undo(); else if (b.hasAttribute('data-run')) go('run'); else if (b.hasAttribute('data-check')) go('check'); else if (b.hasAttribute('data-stop')) engines.stop(lang); else if (b.hasAttribute('data-reset')) { ed.value = reset; out.replaceChildren(); ed.focus(); } });
  $('.dock', box).addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); }); // the focus stays, so the phone keyboard stays open and nothing moves away under the finger
  say(); if (!quiet) engines.warm(lang); return { box, ed, out, go, destroy: () => { off(); ed.destroy(); box.remove(); } };
}

/* What a check found, in the learner's words. Returns true when everything passed. */
export function verdict(r, lang, out, { jump, brief = false } = {}) {
  const bad = r.checks.filter((c) => !c.ok), ok = !r.error && !bad.length && r.checks.length > 0, query = (lang === 'sql' || lang === 'tsql') && !brief;
  if (r.error) { out.append(el(`<p class="verdict no">${r.stopped ? 'It did not finish.' : 'It does not run yet.'}</p>`), item(r.error, lang, jump)); return false; }
  if (ok) out.append(el(`<p class="verdict yes">${query ? 'Your query is right.' : r.checks.length === 1 ? 'The check passes.' : `All ${r.checks.length} checks pass.`}</p>`)); else out.append(el(`<p class="verdict no">${query ? (r.checks.length > bad.length && bad[0].label !== 'How it is written' ? 'Right for the rows you see, wrong when the rows change.' : 'Your query is not right yet.') : `${r.checks.length - bad.length} of ${r.checks.length} checks pass.`}</p>`)); if (brief) return ok;
  const note = r.checks.find((c) => c.ok && c.note && !['py', 'cpp', 'cs'].includes(lang))?.note; if (note) out.append(el(`<p class="small">${esc(note)}</p>`));
  if (lang === 'sql' || lang === 'tsql') {
    for (const c of bad) { out.append(el(`<p class="why">${esc(c.why || c.error || '')}</p>`)); if (c.wantSet) { const two = el('<div class="two"><div><h4>Expected</h4></div><div><h4>Yours</h4></div></div>'); two.children[0].append(table(c.wantSet, { bad: c.row ?? -1, limit: 20 })); two.children[1].append(c.gotSet ? table(c.gotSet, { bad: c.row ?? -1, limit: 20 }) : el('<p class="small">Nothing.</p>')); out.append(two); } else if (c.want) out.append(el(`<div class="two"><div><h4>Expected</h4><pre class="text">${esc(c.want)}</pre></div><div><h4>Yours</h4><pre class="text">${esc(c.got)}</pre></div></div>`)); }
    if (!bad.length) r.out.filter((x) => x.type !== 'count').slice(-3).forEach((x) => out.append(item(x, lang, jump))); return ok;
  }
  const list = el('<ul class="checks"></ul>'); for (const c of r.checks) {
    const li = el(`<li class="${c.ok ? 'yes' : 'no'}">${lang === 'git' ? `<span>${esc(c.label)}</span>` : lang === 'ci' ? `<span>${esc(c.label.replace(/ == (?!.* == )/, ': '))}</span>` : `<code>${esc(c.label)}</code>`}${c.note ? `<span class="small">${esc(c.note)}</span>` : ''}</li>`);
    if (!c.ok) { const d = el('<div class="more"></div>'); if (c.why) d.append(el(`<p>${esc(c.why)}</p>`)); else if (c.error) { d.append(Object.assign(document.createElement('pre'), { className: 'errtext', textContent: c.trace || c.error })); if (c.line && jump) { const b = el(`<button class="link">Go to line ${c.line}</button>`); b.onclick = () => jump(c.line); d.append(b); } } else d.append(el(`<dl><dt>Expected</dt><dd>${esc(c.want)}</dd><dt>Yours</dt><dd>${esc(c.got)}</dd></dl>`)); if (c.printed) d.append(el(`<details><summary>What it printed</summary><pre class="text">${esc(c.printed)}</pre></details>`)); li.append(d); } list.append(li);
  }
  out.append(list); if (bad.length) $('li.no', list)?.scrollIntoView({ block: 'nearest' }); return ok;
}
