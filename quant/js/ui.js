/* Pieces several pages share: elements from HTML, highlighted code, results, status squares. */
import { chart } from './chart.js';
import { paper } from './content.js';
import { esc, inline, md } from './md.js';
import { LANGS } from './parse.js';
import { errorText } from './run/text.js';
import { shown } from './run/compare.js';
import * as store from './store.js';

export const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
/* Writes HTML into a place, but only when it is different from last time. */
const last = new WeakMap(); export const fill = (node, html) => { if (last.get(node) !== html) { last.set(node, html); node.innerHTML = html; } };
let ed; export const editor = () => (ed ||= import('../vendor/editor.js'));
/* HTML with colours for code in one of the languages */
export const colours = (src, lang) => (lang === 'git' ? import('./git/paint.js').then((m) => m.script(src)) : editor().then((m) => m.highlight(src, lang)));
/* Code with colours. It appears plain at once and is coloured when the highlighter has loaded. */
export function code(src, lang) { const pre = document.createElement('pre'); pre.className = `code${lang === 'git' ? ' shell' : ''}`; pre.tabIndex = 0; const c = document.createElement('code'); c.textContent = src; pre.append(c); if (LANGS[lang]) colours(src, lang).then((html) => { c.innerHTML = html; }); return pre; }

const numeric = (v) => typeof v === 'number' || (typeof v === 'string' && /^-?[\d,]*\.?\d+$/.test(v));
export function table({ columns, rows }, { bad = -1, limit = 60 } = {}) {
  const right = columns.map((_, i) => rows.length > 0 && rows.every((r) => r[i] === null || numeric(r[i])) && rows.some((r) => r[i] !== null)), box = el('<div class="scroll result"></div>');
  box.innerHTML = `<table class="grid"><thead><tr>${columns.map((c, i) => `<th${right[i] ? ' class="r"' : ''}>${esc(c || '(no name)')}</th>`).join('')}</tr></thead><tbody>${rows.slice(0, limit).map((r, k) => `<tr${k === bad ? ' class="bad"' : ''}>${r.map((v, i) => `<td class="${right[i] ? 'r' : ''}${v === null ? ' null' : ''}">${esc(shown(v))}</td>`).join('')}</tr>`).join('')}</tbody></table>${rows.length > limit ? `<p class="small">Showing ${limit} of ${rows.length} rows.</p>` : rows.length ? '' : '<p class="small">No rows.</p>'}`; return box;
}
/* One result item. onLine jumps to a line in the editor. */
export function item(x, lang, onLine) {
  if (x.type === 'git') { const b = el('<div></div>'); import('./picture.js').then((m) => b.append(m.result(x))); return b; } if (x.type === 'ci') { const b = el('<div></div>'); import('./ci/view.js').then((m) => b.append(m.story(x))); return b; } if (x.type === 'rows') return table(x); if (x.type === 'chart') return chart(x);
  if (x.type === 'error') { const b = el('<div class="err"></div>'); b.append(Object.assign(document.createElement('pre'), { textContent: errorText(x, lang) })); if (x.line && onLine) { const j = el(`<button class="link">Go to line ${x.line}</button>`); j.onclick = () => onLine(x.line); b.append(j); } return b; }
  const p = document.createElement('pre'); p.className = x.type === 'text' ? 'text' : x.type === 'err' ? 'text dim' : 'note'; p.textContent = x.text; return p;
}
/* A place results stream into. Neighbouring text is joined. */
export function outlet(box, lang, onLine) {
  let last = null; box.replaceChildren();
  return (x) => { if (x.type === 'text' && last?.classList.contains('text') && !last.classList.contains('dim')) last.textContent += x.text; else { last = item(x, lang, onLine); box.append(last); } };
}
/* The recorded output of a lesson example. Lines starting with | are tables, lines of JSON are charts. */
export function recorded(text, lang) {
  if (lang === 'git') { const p = Object.assign(document.createElement('pre'), { textContent: text }), b = el('<div class="out"></div>'); import('./git/paint.js').then((m) => { p.innerHTML = m.paint(text); }); b.append(p); return b; }
  const box = el('<div class="out"></div>'), L = text.split('\n'); let i = 0;
  while (i < L.length) {
    if (L[i].startsWith('| ')) { const rows = []; while (i < L.length && L[i].startsWith('| ')) rows.push(L[i++].slice(2, -2).split(' | ')); if (L[i] === '(no rows)') i++; box.append(table({ columns: rows[0], rows: rows.slice(1).map((r) => r.map((c) => (c === 'NULL' ? null : c))) })); continue; }
    if (L[i].startsWith('{"type":"chart"')) { box.append(chart(JSON.parse(L[i++]))); continue; }
    const t = []; while (i < L.length && !L[i].startsWith('| ') && !L[i].startsWith('{"type":"chart"')) t.push(L[i++]); const p = document.createElement('pre'), s = t.join('\n'); p.textContent = s; if (/^(ERROR|Msg \d+|Traceback|Undefined behaviour|Stopped by|terminate called|Double delete|Use after|Heap over|line \d+:|\w*Error:)/m.test(s) && lang) p.className = 'errtext'; box.append(p);
  }
  return box;
}
export const prose = (list, lang) => { const box = el('<div class="prose"></div>'); for (const b of list || []) { if (b.text) box.insertAdjacentHTML('beforeend', md(b.text)); else box.append(b.role === 'out' || b.lang === 'out' ? recorded(b.code, lang) : code(b.code, LANGS[b.lang] ? b.lang : lang)); } return box; };

export const STATUS = { '': 'Not started', tried: 'Tried', code: 'Saw the code', helped: 'Solved with help', solved: 'Solved alone' };
export const square = (q) => { const s = store.statusOf(q.id); return `<i class="sq ${paper(q)} ${s}" title="${esc(q.title)}: ${STATUS[s].toLowerCase()}"></i>`; };
export const squares = (qs) => `<span class="sqs" role="img" aria-label="${qs.filter((q) => ['solved', 'helped'].includes(store.statusOf(q.id))).length} of ${qs.length} solved">${qs.map(square).join('')}</span>`;
export const KIND = { code: '', bug: 'find the bug', trace: 'read the code', order: 'put it in order', interleave: 'break it by hand', number: 'work it out', choice: 'pick the answer', match: 'sort them', word: 'name it' };
export const facts = (q) => [q.level[0].toUpperCase() + q.level.slice(1), `${q.minutes} min`, KIND[q.kind]].filter(Boolean).join(', ');
export const langTags = (q) => (['choice', 'match', 'word'].includes(q.kind) ? [] : q.langs).map((l) => `<span class="lang ${l}">${LANGS[l]}</span>`).join('');
export const row = (q, to, extra = '') => `<li><a class="qrow" href="${to || `#/q/${q.id}`}">${square(q)}<span class="t"><b>${esc(q.title)}</b><small>${facts(q)}</small></span>${langTags(q)}${extra}</a></li>`;
export const when = (ts) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const nameOfDay = (key, opt = { weekday: 'long', day: 'numeric', month: 'long' }) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', opt); };
export { esc, inline, md };
