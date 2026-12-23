/* The bench for git: a terminal, the picture of the repository above it, and the editor a command opens.
   What is kept is the script, meaning what was typed. Opening a question again plays it once more. */
import { command, paint } from './git/paint.js';
import { common, complete as offers } from './git/complete.js';
import { complete } from './git/shell.js';
import { scene } from './git/scene.js';
import { picture } from './picture.js';
import { begin, judge, shown, steps, written } from './run/git.js';
import { $, el, editor, esc } from './ui.js';

const KEYS = ['-', '.', '/', '"', '~', '^', '|', '>', '_', '*', '=', ':', '@'], KIND = { py: 'py', sql: 'sql', cpp: 'cpp', hpp: 'cpp', h: 'cpp', cs: 'cs' };
const ownNote = (name) => /(COMMIT_EDITMSG|MERGE_MSG|TAG_EDITMSG|SQUASH_MSG|git-rebase-todo)$/.test(name);
/* Phones like to make quotes and dashes prettier. A shell does not. */
const plain = (t) => t.replace(/[\u201c\u201d\u201e]/g, '"').replace(/[\u2018\u2019\u201a]/g, "'").replace(/\u2014/g, '--').replace(/\u2013/g, '-').replace(/\u00a0/g, ' ');

const line = (ps, cmd) => { const L = cmd.split('\n'); return el(`<div class="typed">${L.map((l, i) => `<div><b class="ps">${i ? '&gt;' : esc(ps)}</b> ${command(l)}</div>`).join('')}</div>`); };
const answerBlock = (edits) => el(`<div class="saved">${edits.map((t) => esc(t.replace(/\n$/, '')) || '<i>saved empty</i>').join('<hr>')}</div>`);
const said = (text) => { const p = document.createElement('pre'); p.innerHTML = paint(text.replace(/\n$/, '')); return p; };
/* A recorded example: commands, what was saved in editors, output. */
export function recording(code, text, ps = '$') {
  const box = el('<div class="screen still"></div>'), list = steps(code); let rest = `${text}\n`;
  for (const [i, s] of list.entries()) {
    const head = shown(s, { out: '' }); if (!rest.startsWith(head)) { box.replaceChildren(said(text)); return box; } rest = rest.slice(head.length); let to = rest.length; const next = list[i + 1] && shown(list[i + 1], { out: '' }); if (next) for (let k = rest.indexOf(next); k >= 0; k = rest.indexOf(next, k + 1)) if (!k || rest[k - 1] === '\n') { to = k; break; }
    box.append(line(ps, s.cmd)); if (s.edits) box.append(answerBlock(s.edits)); if (rest.slice(0, to).trim()) box.append(said(rest.slice(0, to))); rest = rest.slice(to);
  } return box;
}

/* start gives the terminal to begin with. guide: steps to type after, for lessons. onResult gets the graded result. */
export async function terminal(host, { q = {}, doc = '', start = () => begin(q), guide = null, check = false, checkLabel = 'Check', reset = null, onChange = () => {}, onResult = () => {} }) {
  const box = el(`<div class="bench git${guide ? ' guided' : ''}"><div class="repo" aria-label="The repository"></div>
    <div class="term"><div class="screen" role="log" aria-label="Terminal" tabindex="0"><div class="past"></div><form class="now"><label><b class="ps"></b><span class="write"><span class="ghost" aria-hidden="true"></span><textarea rows="1" aria-label="Type a command" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="send"></textarea></span></label></form></div></div>
    <div class="editing" hidden></div>
    <div class="dock"><div class="keys" role="toolbar" aria-label="Keys"><button data-k="tab">Tab</button><button data-k="up" aria-label="Previous command">↑</button><button data-k="down" aria-label="Next command">↓</button><button data-k="stop">Ctrl C</button>${KEYS.map((k) => `<button data-c="${esc(k)}">${esc(k)}</button>`).join('')}</div>
    <div class="acts">${check ? `<button class="go" data-check>${checkLabel}</button>` : ''}${guide ? '<button class="alt" data-next>Fill in the next command</button>' : ''}<button class="link" data-undo>Undo<span class="wide"> the last command</span></button>${reset === null ? '' : '<button class="link end" data-reset>Start again</button>'}</div></div>
    <div class="out" aria-live="polite"></div></div>`);
  host.replaceChildren(box); const view = $('.repo', box), screen = $('.screen', box), past = $('.past', box), form = $('.now', box), area = $('textarea', box), ps = $('.now .ps', box), ghost = $('.ghost', box), out = $('.out', box), pane = $('.editing', box);
  let s = null, typed = [], half = '', busy = true, waiting = null, before = null, at = 0, draft = '', turn = 0, todo = guide ? steps(guide) : [], pending = null;

  const script = () => typed.map(written).join('\n'), down = () => { screen.scrollTop = screen.scrollHeight; };
  const draw = () => { const now = scene(s); picture(view, now, before); before = now; ps.textContent = now.prompt; };
  const size = () => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight}px`; };
  /* The rest of the next command of the example, as long as what is typed leads there. */
  const want = () => (!guide ? '' : waiting ? pending?.answers?.[waiting.n] ?? '' : half || !todo.length ? '' : todo[0].cmd);
  const hint = () => { const w = want(), t = area.value; ghost.textContent = w.startsWith(t) ? w : ''; $('[data-next]', box)?.toggleAttribute('disabled', !w); };
  const ready = () => { ps.textContent = half ? '>' : before?.prompt || '$'; area.readOnly = false; form.hidden = false; size(); hint(); down(); };
  const put = (t) => { area.setRangeText(t, area.selectionStart, area.selectionEnd, 'end'); area.focus(); size(); hint(); };
  const set = (t) => { area.value = t; area.setSelectionRange(t.length, t.length); size(); hint(); };

  /* ---- the editor a command opens ---- */
  const lang = (name) => KIND[name.split('.').pop()] || 'text';
  async function edit(name, text, tip) {
    const m = await editor(), short = name.replace(/^.*\/\.git\//, '').replace(/^.*\//, ''); return new Promise((done) => {
      pane.innerHTML = `<div class="top"><b>${esc(short)}</b><span>${ownNote(name) ? 'Lines that start with # are left out' : ''}</span></div>${tip !== undefined && tip !== text ? `<div class="tip"><p>Write this:</p><pre>${esc(tip.replace(/\n$/, '')) || '(nothing)'}</pre><button class="link" data-fill>Fill it in</button></div>` : ''}<div class="editor"></div><div class="acts"><button class="go" data-save>Save and close</button><button class="link" data-leave>Close without saving</button></div>`;
      const close = (t) => { ed.destroy(); pane.hidden = true; pane.replaceChildren(); box.classList.remove('writing'); done(t); area.focus({ preventScroll: true }); }, save = () => { let t = ed.value; if (ownNote(name)) t = t.replace(/^# -+ >8 -+\n[\s\S]*$/m, '').split('\n').filter((l) => !l.startsWith('#')).join('\n').replace(/^\n+|\s+$/g, ''); close(t && !t.endsWith('\n') ? `${t}\n` : t); };
      const ed = m.createEditor({ parent: $('.editor', pane), doc: text, lang: lang(name), label: short, onRun: save }); pane.hidden = false; box.classList.add('writing'); ed.focus(); pane.onclick = (e) => { const b = e.target.closest('button'); if (b?.hasAttribute('data-save')) save(); else if (b?.hasAttribute('data-leave')) close(text); else if (b?.hasAttribute('data-fill')) { ed.value = tip; ed.focus(); } };
      leave = () => close(text);
    });
  }
  let leave = null;

  /* ---- running ---- */
  /* One command as typed. In a live run the editor opens and questions are asked, in a replay the script has the answers. */
  async function exec(step, live) {
    const my = turn, now = { cmd: step.cmd, edits: [], answers: [] }, pre = document.createElement('pre'); let text = ''; if (live !== 'shown') past.append(line(before?.prompt || '$', step.cmd)); if (step.edits) past.append(answerBlock(step.edits)); past.append(pre);
    const show = () => { const cut = waiting ? text.lastIndexOf('\n') + 1 : text.length; pre.innerHTML = paint(text.slice(0, cut).replace(/\n$/, '')); down(); return text.slice(cut); };
    s.open = live && !step.edits ? async (name, t) => { form.hidden = true; const v = await edit(name, t, pending ? pending.edits?.[now.edits.length] : undefined); now.edits.push(v); pre.before(answerBlock([v])); return v; } : null;
    s.answer = live && !step.answers ? (p) => new Promise((done) => { waiting = { n: now.answers.length }; waiting.done = (a) => { waiting = null; area.readOnly = true; if (a !== null) now.answers.push(a); done(a); }; ready(); ps.textContent = show() || p; down(); }) : null; s.shell.host.clear = () => { past.replaceChildren(); text = ''; };
    const r = await s.run(step, (t) => { if (my !== turn) return; text += t; if (live) show(); }); s.open = s.answer = null; if (my !== turn) return null; show(); if (!text) pre.remove(); const kept = { cmd: step.cmd, ...(step.edits || now.edits.length ? { edits: step.edits || now.edits } : {}), ...(step.answers || now.answers.length ? { answers: step.answers || now.answers } : {}) }; typed.push(kept); before = { ...before, prompt: scene(s, { limit: 1 }).prompt }; return r;
  }
  /* From the beginning, with everything typed so far. */
  async function replay(list) { const my = ++turn; busy = true; if (leave && !pane.hidden) leave(); waiting?.done(null); half = ''; typed = []; past.replaceChildren(); area.value = ''; s = await start(); if (my !== turn) return; before = null; draw(); if (guide) todo = steps(guide); for (const x of list) { await exec(x, false); if (my !== turn) return; if (guide && todo[0]?.cmd === x.cmd) todo.shift(); } draw(); busy = false; at = typed.length; ready(); }
  async function enter(text) {
    if (waiting) { const w = waiting; area.value = ''; w.done(text); return; } if (busy) return; const whole = half ? `${half}\n${text}` : text, first = half; area.value = ''; draft = '';
    if (!half && !whole.trim()) { past.append(line(before.prompt, '')); ready(); return; }
    if (!complete(whole)) { const l = line(before.prompt, first ? whole : text); if (first) past.lastChild.remove(); past.append(l); half = whole; ready(); return; }
    if (first) { past.lastChild.remove(); half = ''; } const list = first ? [{ cmd: whole }] : steps(whole); if (!list.length) { past.append(line(before.prompt, whole)); ready(); return; }
    busy = true; area.readOnly = true; const my = turn; for (const x of list) { pending = guide && todo[0]?.cmd.trim() === x.cmd.trim() ? todo[0] : null; await exec(x, true); if (my !== turn) return; if (pending) { todo.shift(); pending = null; } const now = scene(s); picture(view, now, before?.repo ? before : null); before = now; }
    busy = false; at = typed.length; if (guide && !todo.length && !box.classList.contains('through')) { box.classList.add('through'); past.append(el('<p class="end">That was the whole example. Try something of your own, or read on.</p>')); } onChange(script()); ready();
  }
  function tab() {
    const w = want(), t = area.value; if (w && w.startsWith(t) && w !== t) { set(w); return; } if (waiting || busy) return; const cut = area.selectionStart, { word, list } = offers(s, t.slice(0, cut)); if (!list.length) return; const whole = list.length === 1 ? `${list[0]}${/[/=]$/.test(list[0]) ? '' : ' '}` : common(list);
    if (whole.length > word.length) { area.setSelectionRange(cut - word.length, cut); put(whole); return; } past.append(line(before.prompt, t), said(list.slice(0, 60).join('  '))); down();
  }
  const history = (n) => { if (waiting) return; if (at === typed.length) draft = area.value; at = Math.max(0, Math.min(typed.length, at + n)); set(at === typed.length ? draft : typed[at].cmd); };
  const cancel = () => { if (waiting) { waiting.done(null); return; } if (busy) return; if (half) { past.lastChild.remove(); past.append(line(before.prompt, `${half}\n${area.value}^C`)); } else past.append(line(before.prompt, `${area.value}^C`)); half = ''; set(''); ready(); };
  async function go() { if (busy || !check) return; busy = true; box.classList.add('busy'); const r = await judge(s, q); busy = false; box.classList.remove('busy'); out.replaceChildren(); onResult(r, script(), out, { jump() {} }); if (matchMedia('(max-width: 899px)').matches) out.scrollIntoView({ block: 'nearest' }); }

  /* ---- keys, touch and paste ---- */
  form.addEventListener('submit', (e) => { e.preventDefault(); enter(plain(area.value)); });
  area.addEventListener('input', () => { size(); hint(); });
  area.addEventListener('keydown', (e) => {
    const first = !area.value.slice(0, area.selectionStart).includes('\n'), end = !area.value.slice(area.selectionEnd).includes('\n'); if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (e.ctrlKey || e.metaKey) { go(); return; } const w = want(); if (!area.value && w && !waiting) { set(w); return; } enter(plain(area.value)); } else if (e.key === 'Tab' && !e.shiftKey && (area.value || want())) { e.preventDefault(); tab(); } else if (e.key === 'ArrowUp' && first) { e.preventDefault(); history(-1); } else if (e.key === 'ArrowDown' && end) { e.preventDefault(); history(1); }
    else if (e.key === 'ArrowRight' && guide && area.selectionStart === area.value.length && want().startsWith(area.value) && want() !== area.value) { e.preventDefault(); set(want()); } else if (e.ctrlKey && e.key === 'c' && area.selectionStart === area.selectionEnd && !getSelection().toString()) { e.preventDefault(); cancel(); } else if (e.ctrlKey && e.key === 'l') { e.preventDefault(); past.replaceChildren(); } else if (e.ctrlKey && e.key === 'u') { e.preventDefault(); set(area.value.slice(area.selectionStart)); }
  });
  screen.addEventListener('click', () => { if (!getSelection().toString()) area.focus({ preventScroll: true }); });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || pane.contains(b)) return; const { c, k } = b.dataset; if (c) put(c); else if (k === 'tab') { area.focus(); tab(); } else if (k === 'up') history(-1); else if (k === 'down') history(1); else if (k === 'stop') cancel(); else if (b.dataset.put) { const a = area.value; if (!busy) put(`${a && !/[\s/=.:]$/.test(a.slice(0, area.selectionStart)) ? ' ' : ''}${b.dataset.put}`); }
    else if (b.hasAttribute('data-check')) go(); else if (b.hasAttribute('data-next')) { const w = want(); if (area.value === w && w) enter(w); else set(w); area.focus(); } else if (b.hasAttribute('data-undo')) { if (typed.length) replay(typed.slice(0, -1)).then(() => onChange(script())); } else if (b.hasAttribute('data-reset')) { replay([]).then(() => { out.replaceChildren(); onChange(script()); area.focus(); }); }
  });
  $('.keys', box).addEventListener('pointerdown', (e) => e.preventDefault()); view.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-put]')) e.preventDefault(); }); // keep the phone keyboard open
  await replay(steps(doc || ''));
  return { box, out, go, ed: { get value() { return script(); }, set value(t) { if (t !== script()) replay(steps(t || '')); }, focus: () => area.focus(), markLine() {} }, session: () => s, destroy: () => { turn++; if (leave && !pane.hidden) leave(); waiting?.done(null); box.remove(); } };
}
