/* node --test tests/content.test.mjs   checks that the files, the index and the learning route fit together. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TRACKS, parseModule } from '../js/parse.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const modules = TRACKS.flatMap((t) => { const d = `${root}content/${t.id}`; return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.md')).sort().map((f) => ({ ...parseModule(fs.readFileSync(`${d}/${f}`, 'utf8'), t.id, f), file: `${t.id}/${f}` })) : []; });
const questions = modules.flatMap((m) => m.questions.map((q) => ({ ...q, module: m.id })));
const route = [...fs.readFileSync(`${root}js/route.js`, 'utf8').matchAll(/modules: \[(.*?)\]/g)].flatMap((x) => [...x[1].matchAll(/'([^']+)'/g)].map((y) => y[1]));

const WRITING = ['multi']; // courses that go online module by module: their route may name a module that has no file yet
test('every module has exactly one place in the route', () => {
  assert.deepEqual(route.filter((id, i) => route.indexOf(id) !== i), [], 'listed twice');
  assert.deepEqual(modules.map((m) => m.id).filter((id) => !route.includes(id)), [], 'has a file but no place');
  assert.deepEqual(route.filter((id) => !modules.some((m) => m.id === id) && !WRITING.includes(id.split('/')[0])), [], 'has a place but no file');
});
test('the index matches the files', () => {
  const index = JSON.parse(fs.readFileSync(`${root}content/index.json`, 'utf8'));
  const line = (id, q) => `${id}/${q.id.split('/').pop()} ${q.title} ${q.level} ${q.minutes} ${q.langs}`;
  assert.deepEqual(index.modules.flatMap((m) => [m.file, m.title, m.about, ...m.questions.map((q) => line(m.id, q))]), modules.flatMap((m) => [m.file, m.title, m.about, ...m.questions.map((q) => line(m.id, q))]), 'run node tools/index.mjs');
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
