/* Our git against the answers of the real one: what is printed, exit codes, what the editor shows, and with that all hashes. */
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import zlib from 'node:zlib';
import { Session, steps } from '../js/git/world.js'; import { KEPT, allSessions, differences, tell } from './git/compare.mjs';

const { version, runs } = JSON.parse(zlib.gunzipSync(fs.readFileSync(KEPT)));
test(`${runs.length} sessions say the same as ${version}`, async () => {
  const bad = []; let same = 0; for (const r of runs) { const d = await differences(r, r.seen); same += d.same; if (d.bad.length) bad.push(tell(r.name, d.bad[0])); }
  assert.deepEqual(bad, []); assert.ok(same > 8000, `${same} steps`);
});
test('the kept answers belong to the sessions in the folder', () => { const kept = new Map(runs.map((r) => [r.name, JSON.stringify(r.steps)])); for (const s of allSessions()) assert.equal(kept.get(s.name), JSON.stringify(s.steps), `${s.name}: run node tests/git/compare.mjs --record`); });

/* Runs a script and returns what the last command printed. */
const play = async (text, s = new Session()) => { let r; for (const x of steps(text)) r = await s.run(x); return { ...r, s }; };
const START = 'git init -q desk\ncd desk\necho 1 > a.txt\ngit add .\ngit commit -q -m "One"\n';
test('a copy of a session goes its own way', async () => {
  const { s } = await play(START), twin = s.copy(); await play('echo 2 > a.txt\ngit commit -q -am "Two"', twin); await play('git switch -q -c side\necho 3 > b.txt\ngit add .', s);
  assert.equal((await play('git log --format=%s', twin)).out, 'Two\nOne\n'); assert.equal((await play('git log --format=%s', s)).out, 'One\n'); assert.equal((await play('git branch', twin)).out, '* main\n'); assert.equal((await play('git status -s', s)).out, 'A  b.txt\n'); assert.equal((await play('cat a.txt', s)).out, '1\n');
});
test('says clearly what this terminal does not have', async () => {
  const a = await play(`${START}git svn info`); assert.match(a.out, /This terminal does not have "git svn"/); assert.notEqual(a.code, 0);
  const b = await play(`${START}git log --dirstat`); assert.match(b.out, /unknown option `dirstat'\nThis terminal does not know every option of git/); assert.equal(b.code, 129);
  const c = await play(`${START}git comit`); assert.match(c.out, /'comit' is not a git command/); const d = await play(`${START}docker ps`); assert.equal(d.code, 127); assert.match(d.out, /docker/);
});
test('help is short and points to the full pages', async () => { for (const c of ['git help', 'git commit --help', 'git help rebase', 'git rebase -h']) { const r = await play(c); assert.ok(r.out.length > 40 && r.out.length < 4000, c); } assert.match((await play('git help rebase')).out, /git-scm\.com/); });
test('no command breaks down, whatever is typed', async () => {
  const { s } = await play(START); const words = ['', '-', '--', '-x', '--nope', 'HEAD', 'HEAD~9', 'main..side', '@{u}', ':/x', 'a.txt', '../..', '-m', '"', "'open", '$(', '`', '|', '> ', '<<X', '-1', '0', '^', ':', '*'];
  for (const c of ['add', 'am', 'apply', 'bisect', 'blame', 'branch', 'cat-file', 'checkout', 'cherry-pick', 'clean', 'clone', 'commit', 'config', 'describe', 'diff', 'fetch', 'grep', 'log', 'ls-files', 'ls-tree', 'merge', 'merge-base', 'mv', 'pull', 'push', 'rebase', 'reflog', 'remote', 'reset', 'restore', 'rev-parse', 'revert', 'rm', 'shortlog', 'show', 'stash', 'status', 'switch', 'tag', 'worktree']) for (const w of words) {
    const t = s.copy(), r = await t.run({ cmd: `git ${c} ${w}`, answers: ['n', 'n', 'q'] }).catch((e) => ({ out: `git ${c} ${w}: ${e.stack}`, code: -1 })); assert.ok(typeof r.out === 'string' && !/\bat \S+ \(?file:|TypeError|ReferenceError|undefined|\[object/.test(r.out), `git ${c} ${w}\n${r.out}`);
  }
});
