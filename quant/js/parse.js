/* Reads a lesson file: a short header, the lesson, then "# Practice" and its questions. Used by the page and by tools/check.mjs. */

export const TRACKS = [
  { id: 'python', name: 'Python', lang: 'py', about: 'From the first loop to a tested backtest' },
  { id: 'sql', name: 'SQL', lang: 'sql', about: 'Postgres on trades, quotes and prices' },
  { id: 'tsql', name: 'T-SQL', lang: 'tsql', about: 'SQL Server the way trading firms use it' },
  { id: 'cpp', name: 'C++', lang: 'cpp', about: 'From the first line to an order book and lock-free code' },
  { id: 'cs', name: 'C#', lang: 'cs', about: 'C# on .NET, from the first line to an order gateway' },
  { id: 'oop', name: 'OOP', lang: 'cpp', about: 'Object-oriented programming in Python, C++ and C#, from the first class to design rounds' },
  { id: 'git', name: 'Git', lang: 'git', about: 'From the first commit to rescuing a broken branch' },
  { id: 'cicd', name: 'CI/CD', lang: 'ci', about: 'Workflows that test, build and release on their own' },
  { id: 'backend', name: 'Backend', lang: 'py', about: 'From the first request to a service that holds', own: true },
  { id: 'multi', name: 'Multi-user', lang: 'py', about: 'Turn a website for one person into one for many', own: true },
  { id: 'dsa', name: 'DSA', lang: 'py', about: 'Data structures and algorithms, from counting steps to a fast order book', own: true },
  { id: 'logic', name: 'Logic gym', lang: 'py', about: 'Turn a problem into steps, then into code' },
  { id: 'systems', name: 'Systems', lang: 'py', about: 'Concurrency, memory, profiling, recovery' },
  { id: 'verify', name: 'Backtest checks', lang: 'py', about: 'Find the look-ahead, the missing cost, the leak' },
  { id: 'reliable', name: 'Reliable AI', lang: 'py', about: 'Checks, monitoring and safe fallbacks around models' },
];
export const LANGS = { py: 'Python', sql: 'SQL', tsql: 'T-SQL', cpp: 'C++', cs: 'C#', git: 'Git', ci: 'CI/CD' };
/* What gets a question of the day and a filter: every language, and every course marked with "alone", whatever language its questions are in. */
export const SUBJECTS = [
  { id: 'py', name: 'Python', home: 'python' }, { id: 'sql', name: 'SQL', home: 'sql' }, { id: 'tsql', name: 'T-SQL', home: 'tsql' }, { id: 'cpp', name: 'C++', home: 'cpp' }, { id: 'cs', name: 'C#', home: 'cs' }, { id: 'git', name: 'Git', home: 'git' }, { id: 'ci', name: 'CI/CD', home: 'cicd' },
  { id: 'api', name: 'Backend', home: 'multi', more: ['backend'], alone: true }, { id: 'oop', name: 'OOP', home: 'oop', alone: true }, { id: 'dsa', name: 'DSA', home: 'dsa', alone: true },
];
export const LEVELS = ['easy', 'medium', 'hard'];
export const slug = (s) => s.toLowerCase().replace(/c\+\+/g, 'cpp').replace(/c#/g, 'csharp').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* The parts of a question that an engine needs to run and judge code. */
const NEEDED = ['tables', 'given', 'after', 'setup', 'hidden', 'verify', 'tests', 'code', 'uses', 'avoid', 'order', 'output', 'stops'];
export const forEngine = (q) => (q ? Object.fromEntries(NEEDED.map((k) => [k, q[k]])) : {});

/* Splits text into prose and fenced blocks. */
export function blocks(src) {
  const out = []; let prose = [], fence = null;
  const flush = () => { const t = prose.join('\n').trim(); if (t) out.push({ text: t }); prose = []; };
  for (const line of src.split('\n')) {
    if (fence) { if (line.trim() === '```') { out.push({ lang: fence.lang, role: fence.role, code: fence.lines.join('\n') }); fence = null; } else fence.lines.push(line); continue; }
    const m = /^```(\S*)\s*(.*)$/.exec(line);
    if (m) { flush(); fence = { lang: m[1], role: m[2].trim(), lines: [] }; } else prose.push(line);
  }
  if (fence) throw new Error(`Code block is never closed: ${fence.lines[0]}`);
  flush();
  return out;
}

const ROLES = new Set(['tests', 'given', 'after', 'head', 'now', 'setup', 'hidden', 'verify', 'alt', 'buggy', 'trace', 'extra', 'threads', 'out', 'choices', 'pairs', 'steps']);
function question(src, mod) {
  const nl = src.indexOf('\n'), title = src.slice(0, nl).trim(); let rest = src.slice(nl + 1);
  const q = { id: `${mod.id}/${slug(title)}`, title, track: mod.track, module: mod.slug, kind: 'code', lang: mod.lang, tables: mod.tables, code: {}, tests: {}, given: {}, after: {}, head: {}, now: {}, alt: {}, notes: [] };
  const head = /^\s*(easy|medium|hard)\s*\|\s*(\d+)\s*(?:\|\s*(.*))?\n/.exec(rest); if (!head) throw new Error(`${q.id}: the first line must be "level | minutes | tags"`);
  Object.assign(q, { level: head[1], minutes: Number(head[2]), tags: (head[3] || '').split(',').map((t) => t.trim()).filter(Boolean) }); rest = rest.slice(head[0].length);
  for (let m; (m = /^(kind|lang|part|tables|uses|avoid|answer|tolerance|unit|order|output|stops|labels): *(.*)\n/.exec(rest));) { q[m[1]] = m[1] === 'tables' ? m[2].split(',').map((t) => t.trim()).filter(Boolean) : m[2].trim(); rest = rest.slice(m[0].length); }
  const parts = rest.split(/^### /m); const take = (b, where) => {
    const l = LANGS[b.lang] ? b.lang : q.lang, role = LANGS[b.lang] ? b.role : b.role || b.lang;
    if (['tests', 'given', 'after', 'head', 'now', 'alt'].includes(role)) { if (role === 'alt') (q.alt[l] ||= []).push(b.code); else q[role][l] = b.code; return true; }
    if (role === 'buggy') { const lines = b.code.split('\n'); q.bugLines = lines.flatMap((x, i) => (/\s*(#|--|\/\/)!bug\s*$/.test(x) ? [i + 1] : [])); q.buggy = lines.map((x) => x.replace(/\s*(#|--|\/\/)!bug\s*$/, '')).join('\n'); q.lang = l; return true; }
    if (role === 'trace') { q.trace = b.code; q.lang = l; return true; }
    if (role === 'choices') { q.choices = b.code.split('\n').filter((x) => x.trim()).map((x) => { const m = /^([+-]) (.*?) \| (.*)$/.exec(x); if (!m) throw new Error(`${q.id}: write a choice as "+ text | why" or "- text | why": ${x}`); return { ok: m[1] === '+', text: m[2], why: m[3] }; }); return true; }
    if (role === 'pairs') { q.pairs = b.code.split('\n').filter((x) => x.trim()).map((x) => { const m = /^(.*?) => (.*?) \| (.*)$/.exec(x); if (!m) throw new Error(`${q.id}: write a pair as "text => label | why": ${x}`); return { text: m[1], label: m[2], why: m[3] }; }); return true; }
    if (role === 'steps') { q.steps = b.code.split('\n').filter((x) => x.trim()); return true; }
    if (role === 'hidden') { (q.hidden ||= []).push(b.code); return true; }
    if (role === 'setup' || role === 'verify' || role === 'extra' || role === 'threads' || role === 'out') { q[role] = role === 'verify' && q.verify ? `${q.verify}\n${b.code}` : b.code; return true; }
    if (where === 'code' && LANGS[b.lang] && !b.role) { q.code[l] = b.code; return true; }
    if (b.role && !ROLES.has(b.role) && b.role !== 'run') throw new Error(`${q.id}: unknown block "${b.lang} ${b.role}"`);
    return false;
  };
  q.ask = blocks(parts[0]).filter((b) => b.text || !take(b, 'ask'));
  for (const p of parts.slice(1)) {
    const i = p.indexOf('\n'), name = p.slice(0, i).trim().toLowerCase(), body = blocks(p.slice(i + 1));
    if (name === 'question') q.explain = body.filter((b) => b.text || !take(b, 'explain')); else if (name === 'logic') q.logic = body.filter((b) => b.text || !take(b, 'logic')); else if (name === 'code') q.notes = body.filter((b) => b.text || !take(b, 'code')); else throw new Error(`${q.id}: unknown section "${name}"`);
  }
  q.langs = Object.keys(q.code).length ? Object.keys(q.code) : [q.lang]; if (q.kind === 'code' && !q.langs.includes(q.lang)) q.lang = q.langs[0];
  return q;
}

export function parseModule(src, track, file) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(src); if (!m) throw new Error(`${file}: missing header`);
  const head = Object.fromEntries(m[1].split('\n').map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
  const t = TRACKS.find((x) => x.id === track), s = file.replace(/^\d+-|\.md$/g, '');
  const mod = { id: `${track}/${s}`, track, slug: s, file, lang: head.lang || t.lang, title: head.title, about: head.about, minutes: Number(head.minutes) || 20, tables: (head.tables || '').split(',').map((x) => x.trim()).filter(Boolean) };
  const body = src.slice(m[0].length), at = body.search(/^# Practice\s*$/m);
  mod.lesson = blocks(at < 0 ? body : body.slice(0, at));
  mod.questions = at < 0 ? [] : body.slice(at).replace(/^# Practice\s*\n/, '').split(/^## /m).slice(1).map((q) => question(q, mod));
  return mod;
}
