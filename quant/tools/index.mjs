/* Writes content/index.json, the list of modules and questions the page loads first, and content/version.json, which tells a page that is open that there is something newer. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LANGS, TRACKS, parseModule, slug } from '../js/parse.js';

const root = fileURLToPath(new URL('../content/', import.meta.url)); const modules = [];
for (const t of TRACKS) { if (!fs.existsSync(root + t.id)) continue; for (const f of fs.readdirSync(root + t.id).filter((x) => x.endsWith('.md')).sort()) {
  const m = parseModule(fs.readFileSync(`${root}${t.id}/${f}`, 'utf8'), t.id, f);
  modules.push({ id: m.id, file: `${t.id}/${f}`, title: m.title, about: m.about, minutes: m.minutes, questions: m.questions.map((q) => ({ id: q.id.slice(m.id.length + 1), title: q.title, level: q.level, minutes: q.minutes, kind: q.kind === 'code' ? undefined : q.kind, part: q.part ? slug(q.part) : undefined, langs: q.langs, tags: q.tags })) });
} }
const base = fileURLToPath(new URL('../', import.meta.url)), sum = createHash('sha1'); for (const f of ['index.html', ...['css', 'js', 'content'].flatMap((d) => fs.readdirSync(base + d, { recursive: true }).map((x) => `${d}/${x}`)).filter((x) => /\.(js|css|md)$/.test(x)).sort()]) sum.update(fs.readFileSync(base + f)); const version = sum.digest('hex').slice(0, 10);
fs.writeFileSync(`${root}index.json`, `${JSON.stringify({ version, modules })}\n`); fs.writeFileSync(`${root}version.json`, `${JSON.stringify({ version })}\n`); const n = modules.flatMap((m) => m.questions);
console.log(`${modules.length} modules, ${n.length} questions`); for (const l of Object.keys(LANGS)) console.log(l, ['easy', 'medium', 'hard'].map((v) => `${v} ${n.filter((q) => q.langs.includes(l) && q.level === v).length}`).join(', '));
