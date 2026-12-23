/* How git looks in the page: commands with what they printed, and the picture of a repository with its commits, its changed files and its server. */
import { command, paint } from './git/paint.js';
import { esc } from './md.js';
import { scene } from './git/scene.js';
import { begin, shown, steps } from './run/git.js';

const H = 32, W = 20, PAD = 14, x = (c) => PAD + c * W;
/* A line leaves its commit, runs down its lane and bends into the parent. */
function path(l, y, col, high) {
  const a = [x(col.get(l.from)), y.get(l.from)], lane = x(l.lane), end = l.out ? [lane, high] : [x(col.get(l.to)), y.get(l.to)]; let d = `M${a[0]} ${a[1]}`, at = a[1];
  if (lane !== a[0]) { d += `C${a[0]} ${at + H * 0.6} ${lane} ${at + H * 0.4} ${lane} ${at + H}`; at += H; if (at >= end[1] && lane !== end[0]) return `M${a[0]} ${a[1]}C${a[0]} ${a[1] + H * 0.6} ${end[0]} ${end[1] - H * 0.6} ${end[0]} ${end[1]}`; }
  if (lane === end[0]) return `${d}V${end[1]}`; if (end[1] - at > H) d += `V${end[1] - H}`; return `${d}C${lane} ${end[1] - H * 0.4} ${end[0]} ${end[1] - H * 0.6} ${end[0]} ${end[1]}`;
}
const chip = (l, moved) => (l.kind === 'branch' && l.here ? `<span class="ref here${moved ? ' moved' : ''}"><i>HEAD</i><b>${esc(l.name)}</b></span>` : `<span class="ref ${l.kind}${moved ? ' moved' : ''}">${l.kind === 'tag' ? '<i>tag</i>' : ''}<b>${esc(l.name)}</b>${l.note ? ` <small>${esc(l.note)}</small>` : ''}</span>`);
/* The names at a commit, in as many lines as the width needs. No line when they fit in front of the message. */
const size = (l) => l.name.length * 7.6 + 20 + (l.here ? 50 : l.kind === 'tag' ? 28 : 0) + (l.note ? l.note.length * 7 + 10 : 0);
function rowsOf(names, room) { const all = names.reduce((n, l) => n + size(l), 0); if (!names.length || all + 130 <= room) return []; const out = []; let left = 0; for (const l of names) { const w = size(l); if (w > left) { out.push([]); left = room; } out.at(-1).push(l); left -= w; } return out; }
const files = (list, none) => (list.length ? `<ul>${list.slice(0, 12).map((f) => `<li class="file ${f.word}">${esc(f.path)} <small>${f.word}</small></li>`).join('')}${list.length > 12 ? `<li><small>and ${list.length - 12} more</small></li>` : ''}</ul>` : `<p>${none}</p>`);
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/* now and before are scenes from git/scene.js. What is new since before stands out for a moment. */
export function picture(box, now, before = null) {
  if (!now.repo) { box.innerHTML = `<div class="places"><section><h4>${esc(now.place)}</h4><p>${now.files?.length ? 'No repository here. ' : 'An empty folder, no repository yet.'}</p>${now.files?.length ? `<ul>${now.files.slice(0, 12).map((f) => `<li class="file">${esc(f)}</li>`).join('')}</ul>` : ''}</section></div>`; return; }
  const same = before?.repo?.root === now.repo.root, had = new Set(same ? before.commits.map((c) => c.sha) : now.commits.map((c) => c.sha)), was = new Map(same ? before.commits.flatMap((c) => c.names.map((n) => [n.kind + n.name, c.sha])) : []), wasHere = same && before.repo.branch, col = new Map(now.commits.map((c) => [c.sha, c.col])), by = new Map(now.commits.map((c) => [c.sha, c]));
  const moved = (n, c) => same && (was.get(n.kind + n.name) !== c.sha || (n.here && wasHere !== n.name)), wide = PAD * 2 + (now.wide - 1) * W, room = (box.clientWidth || Math.min(innerWidth - 56, 640)) - wide, lines = now.commits.map((c) => rowsOf(c.names, room)), y = new Map(); let rows = 0; for (const [i, c] of now.commits.entries()) { y.set(c.sha, rows * H + H / 2); rows += lines[i].length + 1; }
  const svg = `<svg width="${wide}" height="${rows * H}" aria-hidden="true">${[...now.lines].sort((a, b) => !!by.get(a.from).mine - !!by.get(b.from).mine).map((l) => { const c = by.get(l.from); return `<path class="${c.lost ? 'lost' : c.mine ? 'mine' : ''}${l.out ? ' out' : ''}" d="${path(l, y, col, rows * H)}"/>`; }).join('')}${now.commits.map((c) => `<circle class="${c.lost ? 'lost' : c.mine ? 'mine' : ''}${c.head ? ' head' : ''}" cx="${x(c.col)}" cy="${y.get(c.sha)}" r="${c.head ? 6.5 : 5}"/>`).join('')}</svg>`;
  const parts = []; if (now.folder) parts.push(`<section><h4>Changed in the folder</h4>${files(now.folder, now.repo.empty ? 'Nothing' : 'Same as the last commit')}</section>`, `<section><h4>Staged<span class="wide"> for the next commit</span></h4>${files(now.staged, 'Nothing')}</section>`);
  if (now.stash?.length) parts.push(`<section><h4>Stash</h4><ul>${now.stash.slice(0, 5).map((t) => `<li class="file">${esc(t.replace(/^(WIP on|On) /, '').replace(/: [0-9a-f]{7,} /, ': '))}</li>`).join('')}</ul></section>`);
  for (const s of now.servers) parts.push(`<section class="server"><h4>On the server${s.name === 'origin' ? '' : `, ${esc(s.name)}`}</h4>${s.branches.length ? `<ul>${s.branches.slice(0, 8).map((b) => `<li><b>${esc(b.name)}</b> <code>${b.short}</code>${b.fresh ? ` <small class="news">${count(b.fresh, 'commit')} you do not have</small>` : b.known ? '' : ' <small>moved since you last asked</small>'}</li>`).join('')}</ul>` : '<p>No commits yet</p>'}</section>`);
  box.innerHTML = `${now.busy ? `<p class="busy">${esc(now.busy)}</p>` : ''}<div class="places">${parts.join('')}</div>${rows ? `<div class="graph" style="--wide:${wide}px">${svg}<ol>${now.commits.map((c, i) => `<li${lines[i].length ? ` style="height:${(lines[i].length + 1) * H}px"` : ''} class="${had.has(c.sha) ? '' : 'fresh'}${c.lost ? ' lost' : ''}" title="${esc(`${c.short}, ${c.by}, ${c.ago}${c.lost ? '. No branch leads here any more' : ''}`)}">${(lines[i].length ? lines[i] : [c.names]).map((l) => l.map((n) => chip(n, moved(n, c))).join('')).map((t) => (lines[i].length ? `<div class="line">${t}</div>` : t)).join('')}<span class="subject">${esc(c.subject)}</span>${c.lost && !c.names.length ? '<small>no branch</small>' : ''}<code class="sha">${c.short}</code></li>`).join('')}</ol></div>${now.more ? `<p class="small">And ${count(now.more, 'older commit')}.</p>` : ''}` : '<p class="small">No commits yet.</p>'}`;
}

const make = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
const typed = (cmd) => make('typed', cmd.split('\n').map((l, i) => `<div><b class="ps">${i ? '&gt;' : '$'}</b> ${command(l)}</div>`).join(''));
const said = (text) => { const p = document.createElement('pre'); p.innerHTML = paint(text.replace(/\n$/, '')); return p; };
const saved = (edits) => make('saved', edits.map((t) => esc(t.replace(/\n$/, '')) || '<i>saved empty</i>').join('<hr>'));
/* Commands and what each of them printed. list: { cmd, edits, out, opened } */
export function screen(list) {
  const box = make('screen'); for (const s of list) {
    box.append(typed(s.cmd)); if (s.edits) box.append(saved(s.edits)); if (s.out.trim()) box.append(said(s.out));
    if (s.opened) { box.append(make('note', `<p>Git opened an editor here, and nothing was written for it. Write what you want to save right below the command, with <code>  | </code> in front of every line.${s.opened.trim() ? ' The editor showed this:' : ''}</p>`)); if (s.opened.trim()) box.lastChild.append(Object.assign(document.createElement('pre'), { textContent: s.opened.trimEnd().split('\n').map((l) => `  | ${l}`).join('\n') })); }
  } return box;
}
/* The recorded text of a lesson example, taken apart into its commands again. */
export function recording(code, text) {
  const list = steps(code), out = []; let rest = `${text}\n`; for (const [i, s] of list.entries()) {
    const head = shown(s, { out: '' }); if (!rest.startsWith(head)) { const box = make('screen'); box.append(said(text)); return box; } rest = rest.slice(head.length); let to = rest.length; const next = list[i + 1] && shown(list[i + 1], { out: '' }); if (next) for (let k = rest.indexOf(next); k >= 0; k = rest.indexOf(next, k + 1)) if (!k || rest[k - 1] === '\n') { to = k; break; }
    out.push({ ...s, out: rest.slice(0, to) }); rest = rest.slice(to);
  } return screen(out);
}
const framed = (title, now, before) => { const d = make('state', `<p class="label">${title}</p><div class="repo"></div>`); picture(d.lastChild, now, before); return d; };
/* What Run shows: the commands with their output, then the repository they leave behind. */
export function result({ list, start, end }) { const d = make('ran'); if (list.length) d.append(screen(list)); d.append(framed('The repository after your commands', end, start)); return d; }
/* The repository a question starts with. */
export const atStart = async (q) => framed('The repository at the start', scene(await begin(q)));
