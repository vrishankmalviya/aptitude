/* node --test tests/content.test.mjs   checks that the files, the index and the learning route fit together. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TRACKS, parseModule } from '../js/parse.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const modules = TRACKS.flatMap((t) => { const d = `${root}content/${t.id}`; return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.md')).sort().map((f) => ({ ...parseModule(fs.readFileSync(`${d}/${f}`, 'utf8'), t.id, f), file: `${t.id}/${f}` })) : []; });
const questions = modules.flatMap((m) => m.questions.map((q) => ({ ...q, module: m.id })));
const courses = fs.readFileSync(`${root}js/route.js`, 'utf8').split(/^export const /m).map((part) => [...part.matchAll(/modules: \[(.*?)\]/g)].flatMap((x) => [...x[1].matchAll(/'([^']+)'/g)].map((y) => y[1]))).filter((l) => l.length), route = courses.flat(); // the way through everything, the two backend courses and DSA

const WRITING = ['oop', 'cpp', 'cs', 'dsa']; // courses that go online module by module: their route may name a module that has no file yet
test('every module has its place in the route', () => {
  assert.equal(courses.length, 4); for (const c of courses) assert.deepEqual(c.filter((id, i) => c.indexOf(id) !== i), [], 'listed twice'); assert.deepEqual(courses[0].filter((id) => [...courses[1], ...courses[2], ...courses[3]].includes(id)), [], 'only the two backend courses share modules');
  assert.deepEqual(modules.map((m) => m.id).filter((id) => !route.includes(id)), [], 'has a file but no place');
  assert.deepEqual(route.filter((id) => !modules.some((m) => m.id === id) && !WRITING.includes(id.split('/')[0])), [], 'has a place but no file');
});
test('the index matches the files', () => {
  const index = JSON.parse(fs.readFileSync(`${root}content/index.json`, 'utf8'));
  const line = (id, q) => `${id}/${q.id.split('/').pop()} ${q.title} ${q.level} ${q.minutes} ${q.langs}`;
  assert.deepEqual(index.modules.flatMap((m) => [m.file, m.title, m.about, ...m.questions.map((q) => line(m.id, q))]), modules.flatMap((m) => [m.file, m.title, m.about, ...m.questions.map((q) => line(m.id, q))]), 'run node tools/index.mjs');
});
test('an open page can see that there is something newer', () => {
  const read = (f) => JSON.parse(fs.readFileSync(`${root}content/${f}`, 'utf8')).version; assert.match(read('version.json'), /^[0-9a-f]{10}$/); assert.equal(read('index.json'), read('version.json'));
});
/* Progress is kept under the name of a question. A name that was ever published has to stay, or what was solved there is gone. */
test('no question that was ever published disappears', () => {
  const file = `${root}tests/published.txt`, ever = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean), now = new Set([...questions.map((q) => q.id), ...modules.map((m) => m.id)]);
  assert.deepEqual(ever.filter((id) => !now.has(id)), [], 'the title or the file name was changed: progress would be lost');
  if (process.env.PUBLISH) fs.writeFileSync(file, `${[...new Set([...ever, ...now])].sort().join('\n')}\n`); else assert.ok(ever.length > 1600);
});
test('ids are unique and stay the same in every file system', () => {
  const ids = questions.map((q) => q.id); assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
  for (const id of [...ids, ...modules.map((m) => m.id)]) assert.match(id, /^[a-z0-9]+(?:[-/][a-z0-9]+)*$/);
});
test('every question explains itself before it shows code', () => {
  for (const q of questions) { for (const part of ['explain', 'logic']) assert.ok((q[part] || []).map((b) => b.text || b.code || '').join('').length > 20, `${q.id} has no ${part}`); assert.ok(['trace', 'choice', 'match', 'word'].includes(q.kind) || q.steps || Object.keys(q.code).length, `${q.id} has no solution`); assert.ok(['easy', 'medium', 'hard'].includes(q.level), q.id); assert.ok(q.minutes > 0, q.id); assert.ok(q.tags.length, `${q.id} has no tags`); }
});
test('the texts use plain punctuation', () => {
  for (const m of modules) { const src = fs.readFileSync(`${root}content/${m.file}`, 'utf8'); assert.doesNotMatch(src, /[—–]/, `${m.file} has a long dash`); assert.doesNotMatch(src, /\p{Extended_Pictographic}/u, `${m.file} has an emoji`); }
});
