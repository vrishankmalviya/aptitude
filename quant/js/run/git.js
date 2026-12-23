/* git in the page: plays scripts, writes down what a terminal shows, and judges the state a repository was left in.
   There is nothing to download and nothing runs in the background. The repository is plain data in this page.
   A script has a command per line. Below it stand "  | text" for what is saved in an editor it opens and "  > y" for an answer at a prompt. */
import { scene } from '../git/scene.js';
import { Session, steps as split } from '../git/world.js';

/* Phones like to make quotes and dashes prettier. A shell does not. */
const plain = (t) => t.replace(/[\u201c\u201d\u201e]/g, '"').replace(/[\u2018\u2019\u201a]/g, "'").replace(/\u2014/g, '--').replace(/\u2013/g, '-').replace(/\u00a0/g, ' ');
export const steps = (text) => split(plain(text));

/* Plays a script in a session. then(step, result) hears about every command. */
export async function play(script, s = new Session(), then = () => {}) { for (const x of typeof script === 'string' ? steps(script) : script) then(x, await s.run(x)); return s; }

const saved = (t) => (t === '' ? [] : t.replace(/\n$/, '').split('\n').map((l) => (l ? `  | ${l}` : '  |')));
const inEditors = (edits = []) => (edits.length === 1 && edits[0] === '' ? ['  ---'] : edits.flatMap((t, i) => [...(i ? ['  ---'] : []), ...saved(t)]));
/* A step as a script writes it down. */
export const written = ({ cmd, edits, answers = [] }) => [cmd, ...inEditors(edits), ...answers.map((a) => `  > ${a}`)].join('\n');
/* A step as a terminal shows it. */
export const shown = ({ cmd, edits }, { out }) => `${[`$ ${cmd.replace(/\n/g, '\n> ')}`, ...inEditors(edits)].join('\n')}\n${out && !out.endsWith('\n') ? `${out}\n` : out}`;
/* A whole script as a terminal shows it. */
export async function transcript(script, s) { let text = ''; await play(script, s, (x, r) => { text += shown(x, r); }); return text.trimEnd(); }

/* "What is checked: command" compares with what the model answer leaves behind, "what is checked: command == text" with that text. */
export const tests = (text) => (text || '').split('\n').filter((l) => l.trim()).map((l) => { const m = /^(.+?): (.+?)(?: == (.*))?$/.exec(l); if (!m) throw new Error(`A check is "what: command", not "${l}"`); return { label: m[1], cmd: m[2], want: m[3]?.replaceAll('\\n', '\n') }; });
/* The session a question starts with. home is the folder the checks run in. */
export async function begin(q) { const s = await play(q?.setup || ''); s.home = s.shell.cwd; return s; }
/* What a command would say, without leaving a trace. */
export async function peek(s, cmd, home) { const c = s.copy(); await c.run('as you'); c.shell.cwd = home; c.shell.env.set('PWD', home); return (await c.run(cmd)).out.trimEnd(); }
const right = new Map();
/* The session after the model answer. */
export function solved(q) { const k = JSON.stringify([q.setup, q.code.git]); if (!right.has(k)) { if (right.size > 20) right.clear(); right.set(k, begin(q).then((s) => play(q.code.git, s))); } return right.get(k); }

export async function judge(s, q) {
  const model = await solved(q), checks = []; for (const t of tests(q.tests?.git)) { const want = t.want ?? await peek(model, t.cmd, model.home), got = await peek(s, t.cmd, model.home); checks.push({ ok: want === got, label: t.label, want: want || '(nothing)', got: got || '(nothing)' }); }
  return { out: [], checks, error: null };
}
/* An editor that opened without a text to save. A message git has ready, as for a merge, is fine as it is. */
const unanswered = (x, r) => (r.opened.length > (x.edits?.length || 0) && (/^(?:nano|vim?|emacs|code)\b|rebase\b.*(?: -\w*i|--interactive)/.test(x.cmd) || /due to empty commit message|no tag message/.test(r.out)) ? r.opened.at(-1) : undefined);
export async function run(code, q) { const s = await begin(q), start = scene(s), list = []; await play(code, s, (x, r) => list.push({ ...x, out: r.out, opened: unanswered(x, r) })); return { out: list.length ? [{ type: 'git', list, start, end: scene(s) }] : [], checks: [], error: null }; }
export const check = async (code, q) => judge(await play(code, await begin(q)), q);
/* What the last command of a script prints. */
export async function last(code, q) { let out = ''; await play(code, await begin(q), (x, r) => { out = r.out; }); return out.trimEnd(); }
/* The examples of a lesson. A setup starts from nothing, and every example goes on where the last one ended. */
export function chapters(blocks) {
  let prior = []; return blocks.filter((b) => b.lang === 'git' && /^(setup|run)\b/.test(b.role)).map((b) => {
    const own = steps(b.code), who = /\b(mia|ben|bot)\b/.exec(b.role)?.[1]; if (b.role.startsWith('setup')) { prior = own; return { block: b, own, after: prior }; }
    const before = who ? [...prior, { cmd: `as ${who}` }] : prior; prior = [...before, ...own, ...(who ? [{ cmd: 'as you' }] : [])]; return { block: b, who: who || 'you', own, before, after: prior, out: b.out };
  });
}
