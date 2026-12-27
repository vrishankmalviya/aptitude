/* How a run of a workflow looks in the page: a line per job with its time, and below it the steps with their log. */
import { el } from '../ui.js';
import { esc } from '../md.js';
import { PROJECT, SECRETS, project } from './project.js';

const time = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`, SAYS = { success: 'success', failure: 'failed', skipped: 'skipped', cancelled: 'cancelled', waiting: 'waiting' };
const mark = (s) => `<svg class="ci-mark" viewBox="0 0 16 16" aria-hidden="true">${{ success: '<path d="M3 8.5l3.2 3.2L13 4.8"/>', failure: '<path d="M4 4l8 8M12 4l-8 8"/>', skipped: '<path d="M4 8h8"/>', cancelled: '<path d="M5 5h6v6H5z"/>', waiting: '<path d="M8 4v4.5l3 1.8"/>' }[s] || ''}</svg>`;
const step = (s) => `<li class="${s.status}">${mark(s.status)}<div><p>${esc(s.name)}${s.status === 'success' ? '' : ` <small>${SAYS[s.status]}${s.calm ? ', and the job goes on' : ''}</small>`}</p>${s.log ? `<pre>${esc(s.log)}</pre>` : ''}</div>${s.secs ? `<span class="t">${time(s.secs)}</span>` : ''}</li>`;
function job(j, all, open) {
  const ran = !['skipped', 'waiting'].includes(j.status), left = (100 * j.from) / all, wide = Math.max(1.5, (100 * (j.to - j.from)) / all), head = `${mark(j.status)}<b>${esc(j.name)}</b>${ran ? `<span class="ci-bar"><i style="left:${left.toFixed(1)}%;width:${Math.min(wide, 100 - left).toFixed(1)}%"></i></span>` : `<span class="why">${esc(j.why || '')}</span>`}<span class="t">${j.status === 'success' ? '' : `${SAYS[j.status]} `}${ran ? time(j.to - j.from) : ''}</span>`;
  return j.steps.length ? `<li class="job ${j.status}"><details${open ? ' open' : ''}><summary>${head}</summary>${j.why ? `<p class="why">${esc(j.why)}</p>` : ''}<ol class="done-steps">${j.steps.map(step).join('')}</ol></details></li>` : `<li class="job ${j.status}"><div class="flat">${head}</div></li>`;
}
/* x: { when, why, runs } from run/ci.js. alone: nothing else is shown, so everything can be open. */
export function story(x) {
  if (x.why) return el(`<section class="play"><p class="story"><span>${esc(x.when)}</span><b class="none">no run</b></p><p class="why">Nothing starts: ${esc(x.why)}.</p></section>`); const few = x.runs.length === 1 && x.runs[0].jobs.length === 1;
  return el(`<section class="play">${x.runs.map((r, i) => `<p class="story"><span>${esc(x.when)}${x.runs.length > 1 ? `, ${i ? 'second' : 'first'} run` : ''}</span><b class="${r.result}">${SAYS[r.result] || r.result}</b><span class="t">${time(r.seconds)}</span></p><ol class="jobs">${r.jobs.map((j) => job(j, r.seconds || 1, few || j.status === 'failure')).join('')}</ol>${r.summary ? `<div class="sum"><p class="label">Summary of the run</p><pre>${esc(r.summary)}</pre></div>` : ''}`).join('')}${x.live ? `<p class="why">Live now: ${esc(x.live)}</p>` : ''}${x.lost ? `<p class="leak"><b>This got out:</b> ${esc(x.lost)}</p>` : ''}</section>`);
}
/* What a question starts from: the events of a "what happens" question, and the project with what is different today. */
export function atStart(q) {
  const box = el('<div class="given ci-start"></div>'), own = (q.given?.ci || '').split('\n'), p = project(q.given?.ci); if (q.setup) box.append(el(`<div><p class="label">What happens</p><ul class="events">${q.setup.split('\n').filter(Boolean).map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>`));
  if (q.given?.ci) box.append(el(`<div><p class="label">In this project</p><pre class="code">${esc(own.join('\n').trim())}</pre></div>`)); const extra = Object.keys(p.files).filter((f) => !(f in PROJECT));
  box.append(el(`<details><summary>The files of the project</summary><p class="small">${Object.keys(p.files).sort().map((f) => (extra.includes(f) ? `<b>${esc(f)}</b>` : esc(f))).join(', ')}</p><p class="small">Secrets: ${Object.keys(p.secrets).map((s) => `${s}${p.secrets[s].place ? ` (only in ${p.secrets[s].place})` : ''}`).join(', ') || Object.keys(SECRETS).join(', ')}. requirements.txt lists ${esc((p.files['requirements.txt'] || 'nothing').trim().split('\n').join(', '))}.</p></details>`)); return box;
}
