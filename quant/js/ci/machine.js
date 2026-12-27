/* A pretend GitHub runner: a fresh computer per job, with a shell, the usual tools and the actions people use most.
   Nothing here is installed, tested or deployed. The machine only knows what each command would do to it, and how long that takes. */
import { Files } from '../git/repo.js';
import { sha1 } from '../git/text.js';
import { Leave, Shell } from '../git/shell.js';

export const HOME = '/home/runner', WORK = '/home/runner/work', PYTHONS = ['3.9', '3.10', '3.11', '3.12', '3.13', '3.14'];
export class Stop extends Error { constructor(why) { super(why); this.why = why; } } // the time is up
const ANY = (glob) => new RegExp(`^${glob.replace(/^\.\//, '').replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*\*\/?|\*|\?/g, (x) => (x === '**/' ? '(?:.*/)?' : x === '**' ? '.*' : x === '*' ? '[^/]*' : '[^/]'))}$`);
export const under = (fs, dir) => fs.under(dir).map((f) => f.slice(dir.length + 1));
export const matching = (files, glob) => { const g = glob.trim().replace(/\/$/, ''), re = ANY(g); return files.filter((f) => re.test(f) || f.startsWith(`${g.replace(/^\.\//, '')}/`) || g === '.'); };
export const HASHED = new Map(); // what a hash was made of, for people who read a key
export const hashFiles = (fs, globs) => { const all = under(fs, WORK), hit = [...new Set(globs.flatMap((g) => matching(all, g)))].sort(); if (!hit.length) return ''; const h = sha1(hit.map((f) => `${f}\n${fs.read(`${WORK}/${f}`)}`).join('\n')) + sha1(hit.join()).slice(0, 24); HASHED.set(h, hit.join(' + ')); return h; };
const text = (io, ...l) => { for (const x of l) if (x) io.out(`${x}\n`); }, base = (p) => p.split('/').pop();

/* What a tool says and how many seconds it needs: [seconds, when all is well, when it fails, exit code]. */
const SAYS = {
  pytest: [60, '42 passed in 58.21s', "FAILED tests/test_fees.py::test_round_trip - assert 2.4 == 2.5\n1 failed, 41 passed in 29.10s", 1],
  ruff: [2, 'All checks passed!', 'app/fees.py:3:8: F401 `os` imported but unused\nFound 1 error.', 1], mypy: [10, 'Success: no issues found in 2 source files', 'app/fees.py:12: error: Incompatible return value type (got "str", expected "float")\nFound 1 error in 1 file', 1],
  cmake: [20, 'Build files have been written to: build', 'CMake Error at CMakeLists.txt:4 (find_package): Could not find a package', 1], ctest: [30, '100% tests passed, 0 tests failed out of 18', '94% tests passed, 1 tests failed out of 18', 8],
  dotnet: [30, 'Passed!  - Failed: 0, Passed: 36, Total: 36', 'Failed!  - Failed: 1, Passed: 35, Total: 36', 1], 'pip-audit': [8, 'No known vulnerabilities found', 'Found 1 known vulnerability in 1 package\nName  Version ID\nhttpx 0.27.0  PYSEC-2026-11', 1],
  sleep: [0, '', '', 1], curl: [1, '', 'curl: (22) The requested URL returned error: 500', 22], docker: [1, '', 'ERROR: failed to solve: process "/bin/sh -c pip install -r requirements.txt" did not complete successfully: exit code: 1', 1], pip: [30, '', 'ERROR: Could not find a version that satisfies the requirement', 1], gh: [2, '', 'HTTP 502: Server Error', 1], build: [8, '', 'ERROR Backend subprocess exited when trying to invoke build_wheel', 1],
};
const PIP = new Set(['pytest', 'ruff', 'mypy', 'build', 'pip-audit']);
/* Programs of the project: what each does to the world. The rest of scripts/ only says that it ran. */
const SCRIPT = {
  'deploy.sh'(m, [place, version], io) { if (!place || !version) { io.err('usage: deploy.sh <place> <version>\n'); return 2; } m.spend(20); m.sim.events.push({ t: m.clock.t, place, version }); text(io, `${version} is live on ${place}`); },
  'rollback.sh'(m, [place], io) { if (!place) { io.err('usage: rollback.sh <place>\n'); return 2; } m.spend(10); const list = m.sim.events.filter((e) => e.place === place), back = list.at(-2)?.version || list.at(-1)?.version || 'v1'; m.sim.events.push({ t: m.clock.t, place, version: back }); text(io, `${back} is live on ${place} again`); },
  'smoke.sh'(m, [place = 'staging'], io) { m.spend(5); if (m.ill(place)) { io.err(`GET https://${place}.desk.example/health answered 500\n`); return 1; } text(io, `GET https://${place}.desk.example/health answered 200`); },
};
const TIME = { 'migrate.sh': 15, 'backtest.py': 240, 'check_data.py': 10 };

export class Machine extends Shell {
  /* job: { where, env, perms, service, foreign, secrets } */
  constructor(sim, facts, clock) { super({ fs: new Files(), now: 1772442000 + clock.t, tools: {} }, { user: 'runner' }); this.host = { edit: async (_, t) => t, ask: async () => null }; Object.assign(this, { sim, facts, clock, box: { python: '3.12', pip: new Set(), images: new Set(), login: null, warm: false, foreign: false }, ran: [] }); this.fs.mkdir(WORK); this.cwd = WORK; this.env = new Map(); }
  fork() { return Object.setPrototypeOf(super.fork(), Machine.prototype); }
  spend(s) { const { clock } = this; clock.t += s; if (clock.t >= clock.end) { clock.t = clock.end; throw new Stop('timeout'); } }
  ill(place) { const last = this.sim.events.filter((e) => e.place === place).at(-1)?.version; return this.facts.some((f) => f.does === 'broken') && last !== undefined && last !== 'v1'; }

  /* bash -e: the first command that fails ends the script, unless something looks at whether it worked. */
  async node(n, io) {
    const soft = async (x) => { const s = this.soft; this.soft = true; try { return await this.node(x, io); } finally { this.soft = s; } }; if (n.type !== 'run' && n.to) return super.node(n, io);
    if (n.type === '&&' || n.type === '||') { const c = await soft(n.left); if ((c === 0) !== (n.type === '&&')) { this.calm = true; return c; } return this.node(n.right, io); }
    if (n.type === 'if') { for (const [c, b] of n.parts) if ((await soft(c)) === 0) return this.node(b, io); this.code = 0; return n.other ? this.node(n.other, io) : 0; }
    if (n.type === 'pipe') { const codes = []; let feed = io.in; for (const [i, x] of n.cmds.entries()) { const end = i === n.cmds.length - 1, s = end ? this : this.fork(); let got = '', c; try { c = await s.node(x, end ? { ...io, in: i ? feed : io.in } : { ...io, in: i ? feed : io.in, out: (t) => { got += t; }, tty: false }); } catch (e) { if (!(e instanceof Leave) || end) throw e; c = e.code; } codes.push(c); feed = got; } this.code = (this.pipefail && codes.findLast((c) => c)) || codes.at(-1); if (n.not) { this.code = this.code ? 0 : 1; this.calm = true; } return this.code; }
    if (n.type === 'list') { for (const x of n.items) { this.calm = false; await this.node(x, io); if (this.code && this.strict && !this.soft && !this.calm) throw new Leave('exit', this.code); } return this.code; }
    if (n.type === 'while') return super.node({ ...n, cond: { type: 'soft', body: n.cond } }, io); if (n.type === 'soft') return soft(n.body); return super.node(n, io);
  }

  /* ---- commands ---- */
  /* The command a person means: python -m pytest is pytest, bash x.sh is x.sh. */
  plain(words) {
    let [name, ...a] = words; name = name.replace(/^(\.\/)?\.?venv\/bin\//, ''); if (/^python3?$/.test(name)) { if (a[0] === '-m' && a[1]) return { name: a[1], args: a.slice(2), module: true }; if (/\.py$/.test(a[0] || '')) return { name: a[0], args: a.slice(1), file: a[0] }; return { name: 'python', args: a }; }
    if (/^(ba)?sh$/.test(name) && /\.sh$/.test(a[0] || '')) return { name: a[0], args: a.slice(1), file: a[0] }; if (name === 'pip3') name = 'pip'; return { name, args: a, file: name.includes('/') ? name : null, direct: name.includes('/') };
  }
  fact(name, args, does) { return this.facts.find((f) => f.does === does && [name, base(name)].includes(f.words[0]) && f.words.slice(1).every((w) => args.includes(w)) && (!f.on || this.where.includes(f.on)) && (!f.times || (f.count || 0) < f.times)); }
  async command(words, io) {
    const p = this.plain(words), tool = Object.hasOwn(TOOL, p.name) ? TOOL[p.name] : null, own = p.file && this.fs.isFile(this.path(p.file)) && this.path(p.file).startsWith(WORK); if (words[0] === 'set') return this.option(words.slice(1)); if (words[0] === 'export' || (!tool && !own) || (own && !SCRIPT[base(p.name)] && this.fs.read(this.path(p.file)).startsWith('#!'))) return super.command(words, io);
    const line = [base(p.name), ...p.args].join(' '); if (p.direct && !this.fs.exec(this.path(p.file))) { io.err(`${words[0]}: Permission denied\n`); return 126; }
    if (PIP.has(p.name) && !this.box.pip.has(p.name)) { io.err(p.module ? `python: No module named ${p.name}\n` : `bash: ${p.name}: command not found\n`); return p.module ? 1 : 127; } this.ran.push(line);
    if (own || ['pytest', 'pip', 'build', 'docker', 'cmake', 'dotnet'].includes(p.name)) this.stranger(); if (own) this.sim.did.push({ t: this.clock.t, line });
    for (const f of this.facts.filter((x) => x.does === 'needs' && [p.name, base(p.name)].includes(x.words[0]) && x.words.slice(1).every((w) => p.args.includes(w)))) { if (f.service ? !this.services.includes(f.service) : !this.env.get(f.name)) { this.spend(2); io.err(f.service ? `could not connect to ${f.service}: connection refused\n` : `${base(p.name)}: ${f.name} is not set\n`); return 1; } }
    if (this.fact(p.name, p.args, 'hangs')) this.spend(1e9); const slow = this.fact(p.name, p.args, 'takes')?.seconds, bad = this.fact(p.name, p.args, 'fails'), says = this.fact(p.name, p.args, 'prints'), [secs, fine, wrong, code] = SAYS[p.name] || [TIME[base(p.name)] ?? 5, '', `${base(p.name)}: something went wrong`, 1];
    if (bad) { const xml = p.name === 'pytest' && flag(p.args, '--junitxml'); if (xml) this.fs.write(this.path(xml), '<testsuites failures="1"/>\n'); bad.count = (bad.count || 0) + 1; this.spend(Math.ceil((slow ?? secs) / 2)); io.err(`${bad.text || wrong}\n`); return code; } if (says) { this.spend(slow ?? secs); text(io, says.text); return 0; }
    const run = own ? SCRIPT[base(p.name)] : tool, was = this.clock.t; const c = run ? await run(this, p.args, io, { secs: slow ?? secs, fine }) : (this.spend(slow ?? secs), text(io, `${line}: done`), 0); if (slow !== undefined && this.clock.t - was < slow) this.spend(slow - (this.clock.t - was)); return c ?? 0;
  }
  option(a) { for (let i = 0; i < a.length; i++) { const on = a[i][0] === '-'; if (/^[-+][a-z]*o$/.test(a[i]) && a[i + 1]) { if (a[i + 1] === 'pipefail') this.pipefail = on; if (a[i + 1] === 'errexit') this.strict = on; if (a[i].includes('e')) this.strict = on; i++; } else if (/^[-+][a-z]*e/.test(a[i])) this.strict = on; } return (this.code = 0); }
  /* Code from somebody else's pull request sees everything this step sees. */
  stranger() { if (!this.box.foreign) return; for (const [name, value] of Object.entries(this.secrets)) if (value && [...this.env.values()].some((v) => String(v).includes(value))) this.sim.leaks.add(name); if (this.box.keeps && Object.values(this.perms).includes('write')) this.sim.leaks.add('a token that can write'); }
}

/* ---- tools of the machine ---- */
const say = (m, a, io, { secs, fine }) => { m.spend(secs); text(io, fine); };
const flag = (a, ...names) => { for (const [i, x] of a.entries()) for (const n of names) { if (x === n) return a[i + 1] ?? ''; if (x.startsWith(`${n}=`)) return x.slice(n.length + 1); } return undefined; };
const TOOL = {
  pytest(m, a, io, s) {
    const dirs = a.filter((x, i) => !x.startsWith('-') && !['-m', '-k', '-n', '--junitxml', '-o'].includes(a[i - 1])).map((x) => x.split('::')[0]); for (const d of dirs.length ? dirs : []) if (!m.fs.has(m.path(d))) { m.spend(1); io.err(`ERROR: file or directory not found: ${d}\n`); return 4; }
    if (!under(m.fs, WORK).some((f) => /(^|\/)test_\w+\.py$/.test(f))) { m.spend(1); text(io, 'no tests ran in 0.02s'); return 5; } const xml = flag(a, '--junitxml'), quick = /not slow/.test(flag(a, '-m') || ''); m.spend(quick ? Math.ceil(s.secs / 6) : s.secs); if (xml) m.fs.write(m.path(xml), '<testsuites/>\n'); text(io, quick ? '30 passed, 12 deselected in 9.70s' : s.fine);
  },
  ruff(m, a, io, s) { if (!['check', 'format'].includes(a[0])) { io.err('error: unrecognized subcommand\n'); return 2; } if (!under(m.fs, WORK).some((f) => f.endsWith('.py'))) { m.spend(1); text(io, 'warning: No Python files found under the given path(s)'); return 0; } m.spend(s.secs); text(io, a[0] === 'check' ? s.fine : a.includes('--check') ? '4 files already formatted' : '4 files left unchanged'); },
  mypy: say, ctest: say, 'pip-audit': say,
  cmake(m, a, io, s) { if (a.includes('--build')) { m.spend(90); text(io, '[100%] Built target book'); } else { if (!m.fs.isFile(m.path('CMakeLists.txt'))) { io.err('CMake Error: The source directory does not appear to contain CMakeLists.txt.\n'); return 1; } m.spend(s.secs); m.fs.mkdir(m.path(flag(a, '-B') || '.')); text(io, s.fine); } },
  dotnet(m, a, io, s) { m.spend(s.secs); text(io, a[0] === 'test' ? s.fine : a[0] === 'restore' ? 'Restore complete' : a[0] === 'build' ? 'Build succeeded. 0 Warning(s) 0 Error(s)' : `${a[0]} done`); },
  python(m, a, io) { if (a[0] === '--version' || a[0] === '-V') text(io, `Python ${m.box.python}`); else if (a[0] === '-c') { m.spend(1); } else if (a[0]) { io.err(`python: can't open file '${m.path(a[0])}': [Errno 2] No such file or directory\n`); return 2; } },
  build(m, a, io, s) { if (!m.fs.isFile(m.path('pyproject.toml'))) { io.err('ERROR Source . does not appear to be a Python project: no pyproject.toml or setup.py\n'); return 1; } m.spend(s.secs); m.fs.write(m.path('dist/desk-1.0-py3-none-any.whl'), 'wheel\n'); text(io, 'Successfully built desk-1.0-py3-none-any.whl'); },
  pip(m, a, io, s) {
    if (a[0] !== 'install') { m.spend(1); return 0; } const file = flag(a, '-r', '--requirement'), names = a.slice(1).filter((x, i, l) => !x.startsWith('-') && !['-r', '--requirement', '-c'].includes(l[i - 1])).map((x) => x.replace(/[=<>~![].*$/, '')); if (file !== undefined) { const t = m.fs.read(m.path(file)); if (t === undefined) { m.spend(1); io.err(`ERROR: Could not open requirements file: [Errno 2] No such file or directory: '${file}'\n`); return 1; } names.push(...t.split(/\s+/).filter((x) => /^[a-z]/i.test(x)).map((x) => x.replace(/[=<>~![].*$/, ''))); }
    if (!names.length && !a.includes('.') && !a.includes('-e')) { io.err('ERROR: You must give at least one requirement to install\n'); return 1; } if ((a.includes('.') || a.includes('-e')) && !m.fs.isFile(m.path('pyproject.toml'))) { io.err("ERROR: Directory '.' is not installable. Neither 'setup.py' nor 'pyproject.toml' found.\n"); return 1; }
    const own = names.filter((n) => n && n !== '.' && n !== 'pip'); m.spend(m.box.warm ? 6 : own.length || a.includes('.') ? s.secs : 3); own.forEach((n) => m.box.pip.add(n)); m.fs.write(`${HOME}/.cache/pip/wheels`, own.join(' ')); text(io, own.length ? `Successfully installed ${own.sort().join(' ')}${m.box.warm ? ' (from the cache)' : ''}` : 'Requirement already satisfied');
  },
  sleep(m, a) { m.spend(parseFloat(a[0]) * ({ m: 60, h: 3600 }[a[0]?.slice(-1)] || 1) || 0); },
  curl(m, a, io) {
    const url = a.find((x) => /^https?:/.test(x)); if (!url) { m.spend(1); io.err('curl: (3) URL using bad/illegal format or missing URL\n'); return 3; } m.spend(1); const host = url.replace(/^https?:\/\//, '').split(/[/?]/)[0], strict = a.some((x) => x === '--fail' || /^-[a-zA-Z]*f/.test(x)), body = flag(a, '-d', '--data', '--data-raw', '--json');
    if (host === 'hooks.chat.example') { m.sim.messages.push(chat(body)); text(io, 'ok'); return 0; } if (host.endsWith('desk.example')) { if (m.ill(host.split('.')[0])) { if (strict) { io.err('curl: (22) The requested URL returned error: 500\n'); return 22; } text(io, 'Internal Server Error'); return 0; } text(io, '{"status":"ok"}'); return 0; }
    const all = a.join(' '); for (const [name, value] of Object.entries(m.secrets)) if (value && all.includes(value)) m.sim.leaks.add(name); m.sim.sent.push(host); text(io, 'ok');
  },
  docker(m, a, io) {
    const [what] = a, tag = what === 'push' ? a[1] : flag(a, '-t', '--tag'); if (what === 'build') { if (!m.fs.isFile(m.path('Dockerfile'))) { io.err('ERROR: failed to read dockerfile: open Dockerfile: no such file or directory\n'); return 1; } m.spend(60); if (tag) m.box.images.add(tag); text(io, `naming to ${tag || 'an image without a name'}`); return 0; }
    if (what === 'login') { m.spend(1); m.box.login = { host: a.find((x) => /\./.test(x)) || 'docker.io', pass: a.includes('--password-stdin') ? (io.in || '').trim() : flag(a, '-p', '--password') }; if (!m.box.login.pass) { io.err('Error: Password Required\n'); m.box.login = null; return 1; } text(io, 'Login Succeeded'); return 0; }
    if (what === 'push') { if (!m.box.images.has(tag)) { io.err(`An image does not exist locally with the tag: ${tag}\n`); return 1; } return push(m, tag, io); } if (what === 'tag') { if (!m.box.images.has(a[1])) { io.err(`Error response from daemon: No such image: ${a[1]}\n`); return 1; } m.box.images.add(a[2]); return 0; } m.spend(5); text(io, `docker ${a.join(' ')}: done`);
  },
  gh(m, a, io) {
    if (!m.env.get('GH_TOKEN') && !m.env.get('GITHUB_TOKEN')) { io.err('gh: To use GitHub CLI in a GitHub Actions workflow, set the GH_TOKEN environment variable.\n'); return 4; } if (!m.fs.has(`${WORK}/.git-here`) && !m.env.get('GH_REPO') && flag(a, '-R', '--repo') === undefined) { m.spend(1); io.err('failed to run git: fatal: not a git repository (or any of the parent directories): .git\n'); return 1; } m.spend(2); const need = { pr: 'pull-requests', issue: 'issues', release: 'contents', workflow: 'actions' }[a[0]] || 'contents', looks = ['view', 'list', 'diff', 'checks'].includes(a[1]);
    if (!looks && m.perms[need] !== 'write') { io.err('GraphQL: Resource not accessible by integration\n'); return 1; } if (a[0] === 'release' && a[1] === 'create') m.sim.releases.push(a[2]); const body = flag(a, '--body', '-b', '--notes', '-n'); if (body) m.sim.messages.push(body); text(io, `gh ${a[0]} ${a[1] || ''}: done`.trim());
  },
  git(m, a, io) {
    if (!m.fs.has(`${WORK}/.git-here`)) { io.err('fatal: not a git repository (or any of the parent directories): .git\n'); return 128; } const sha = m.env.get('GITHUB_SHA') || ''; if (a[0] === 'rev-parse') text(io, a.includes('--short') ? sha.slice(0, 7) : sha); else if (a[0] === 'push') { if (m.perms.contents !== 'write') { io.err("remote: Permission to desk/api.git denied to github-actions[bot].\nfatal: unable to access 'https://github.com/desk/api/': The requested URL returned error: 403\n"); return 128; } m.spend(2); m.sim.did.push({ t: m.clock.t, line: `git ${a.join(' ')}` }); } else m.spend(1);
  },
};
const chat = (body = '') => { try { return JSON.parse(body).text ?? body; } catch { return body; } };
function push(m, tag, io) {
  const host = tag.includes('/') && /\./.test(tag.split('/')[0]) ? tag.split('/')[0] : 'docker.io'; m.spend(10); if (m.box.login?.host !== host) { io.err(`denied: requested access to the resource is denied. Log in to ${host} first\n`); return 1; } if (host === 'ghcr.io' && m.box.login.pass === m.token && m.perms.packages !== 'write') { io.err('denied: installation not allowed to Write organization package\n'); return 1; } m.sim.pushed.push(tag); text(io, `${tag.split(':').at(-1)}: pushed`); return 0;
}

/* ---- actions ---- */
/* with: the inputs as text. Returns nothing, or throws a Fail with what the log says. set(name, value) gives an output. */
export class Fail extends Error {}
const list = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
export const ACTIONS = {
  'actions/checkout'(m, w, log, _, job) {
    m.spend(2); if (!m.perms.contents || m.perms.contents === 'none') throw new Fail("fatal: repository 'https://github.com/desk/api/' not found\nThe token of this job may not read the code (permissions: contents)."); const at = w.path ? `${WORK}/${w.path}` : WORK; for (const [f, t] of Object.entries(job.files)) m.fs.write(`${at}/${f}`, t, /\.sh$/.test(f)); m.fs.write(`${WORK}/.git-here`, ''); const { ev } = job;
    const theirs = ev.fork && (ev.as === 'pull_request' || job.run.theirs.includes(w.ref) || /^refs\/pull\//.test(w.ref || '')); m.box.foreign = theirs && ev.stranger; m.box.keeps = w['persist-credentials'] !== 'false'; log(theirs ? 'Checking out the code of the pull request' : w.ref ? `Checking out ${w.ref}` : `Checking out ${ev.ref}`);
  },
  'actions/setup-python'(m, w, log, set, job) {
    const v = w['python-version'] || (w['python-version-file'] ? '3.13' : '3.12'), short = v.split('.').slice(0, 2).join('.'); m.spend(3); if (!PYTHONS.includes(short)) throw new Fail(`Error: The version '${v}' with architecture 'x64' was not found for Ubuntu 24.04.`); m.box.python = short; m.where.push(short); m.box.pip = new Set(); log(`Successfully set up CPython (${short})`);
    if (w.cache === 'pip') { const h = hashFiles(m.fs, ['**/requirements.txt', '**/pyproject.toml']); if (!h) throw new Fail(`Error: No file in ${WORK} matched to [**/requirements.txt or **/pyproject.toml], make sure you have checked out the target repository`); restore(m, job, { paths: ['~/.cache/pip'], key: `setup-python-${short}-${h}`, more: [] }, log, set); }
  },
  'actions/cache'(m, w, log, set, job) { m.spend(1); if (!w.key || !w.path) throw new Fail(`Error: Input required and not supplied: ${w.path ? 'key' : 'path'}`); restore(m, job, { paths: list(w.path), key: w.key, more: list(w['restore-keys']) }, log, set); },
  'actions/upload-artifact'(m, w, log, set, job) {
    m.spend(2); const name = w.name || 'artifact'; if (!w.path) throw new Fail('Error: Input required and not supplied: path'); const globs = list(w.path), all = under(m.fs, WORK), hit = [...new Set(globs.filter((g) => g[0] !== '!').flatMap((g) => matching(all, g)))].filter((f) => f !== '.git-here');
    if (!hit.length) { const t = `No files were found with the provided path: ${globs.join(', ')}. No artifacts will be uploaded.`; if (w['if-no-files-found'] === 'error') throw new Fail(`Error: ${t}`); log(`Warning: ${t}`); return; } if (job.run.artifacts[name] && w.overwrite !== 'true') throw new Fail('Error: Failed to CreateArtifact: Received non-retryable error: Failed request: (409) Conflict: an artifact with this name already exists on the workflow run');
    const dir = globs.length === 1 && !/[*?]/.test(globs[0]) && m.fs.isDir(m.path(globs[0])) ? globs[0].replace(/^\.\//, '').replace(/\/$/, '') : common(hit); job.run.artifacts[name] = Object.fromEntries(hit.map((f) => [dir && dir !== '.' ? f.slice(dir.length + 1) : f, m.fs.read(`${WORK}/${f}`)])); log(`Artifact ${name} has ${hit.length} file${hit.length === 1 ? '' : 's'}: ${Object.keys(job.run.artifacts[name]).join(', ')}`);
  },
  'actions/download-artifact'(m, w, log, set, job) {
    m.spend(2); const all = job.run.artifacts, names = w.name ? [w.name] : Object.keys(all).filter((n) => !w.pattern || ANY(w.pattern).test(n)), to = w.path ? `${w.path.replace(/^\.\//, '').replace(/\/$/, '')}/` : ''; if (w.name && !all[w.name]) throw new Fail(`Error: Unable to download artifact(s): Artifact not found for name: ${w.name}`);
    for (const n of names) for (const [f, t] of Object.entries(all[n])) { m.fs.write(`${WORK}/${to}${w.name || w['merge-multiple'] === 'true' ? '' : `${n}/`}${f}`, t); } log(names.length ? `Downloaded ${names.map((n) => `${n} (${Object.keys(all[n]).map((f) => `${to}${w.name || w['merge-multiple'] === 'true' ? '' : `${n}/`}${f}`).join(', ')})`).join(', ')}` : 'No artifacts found');
  },
  'docker/setup-buildx-action'(m, w, log) { m.spend(3); log('Buildx is ready'); }, 'docker/login-action'(m, w, log) { m.spend(1); if (!w.password) throw new Fail('Error: Username and password required'); m.box.login = { host: w.registry || 'docker.io', pass: w.password }; log('Login Succeeded!'); },
  'docker/build-push-action'(m, w, log) { const tags = String(w.tags || '').split(/[\n,]/).map((x) => x.trim()).filter(Boolean), io = { out: (t) => log(t.trimEnd()), err: (t) => { throw new Fail(t.trimEnd()); } }; if (!m.fs.isFile(`${WORK}/Dockerfile`)) throw new Fail('ERROR: failed to read dockerfile: open Dockerfile: no such file or directory'); m.stranger(); m.spend(60); if (m.fact('docker', ['build'], 'fails')) throw new Fail(SAYS.docker[2]); tags.forEach((t) => m.box.images.add(t)); if (w.push === 'true') for (const t of tags) push(m, t, io); else log('Built, not pushed'); },
  'aws-actions/configure-aws-credentials'(m, w, log) { m.spend(1); if (w['role-to-assume']) { if (m.perms['id-token'] !== 'write') throw new Fail('Error: Credentials could not be loaded, please check your action inputs: Could not load credentials from any providers\nThis job may not ask for an identity (permissions: id-token).'); log(`Assumed ${w['role-to-assume']} for 1 hour`); m.stay.set('AWS_SESSION_TOKEN', 'short-lived-token'); } else { if (!w['aws-access-key-id']) throw new Fail('Error: Credentials could not be loaded, please check your action inputs'); log('Using a key that never expires'); } },
};
for (const n of ['setup-node', 'setup-dotnet', 'setup-java', 'setup-go']) ACTIONS[`actions/${n}`] = (m, w, log) => { m.spend(3); log(`${n.slice(6)} ${Object.values(w)[0] || ''} is ready`); };
function common(files) { const dirs = files.map((f) => f.split('/').slice(0, -1)); const out = []; for (let i = 0; dirs.every((d) => d[i] !== undefined && d[i] === dirs[0][i]); i++) out.push(dirs[0][i]); return out.join('/'); }
const place = (m, p) => (p.startsWith('~') ? HOME + p.slice(1) : m.path(p)).replace(/\/$/, '');
function restore(m, job, { paths, key, more }, log, set) {
  const { caches } = m.sim, hit = caches.find((c) => c.key === key && c.t <= m.clock.t) || more.flatMap((r) => caches.filter((c) => c.key.startsWith(r) && c.t <= m.clock.t).slice(-1))[0]; set('cache-hit', hit ? String(hit.key === key) : ''); if (hit) { for (const [f, t] of hit.files) m.fs.write(f, t); if (hit.files.some(([f]) => f.includes('.cache/pip'))) m.box.warm = true; for (const n of hit.pip) m.box.pip.add(n); log(`Cache restored from key: ${hit.key.length > 60 ? `${hit.key.slice(0, 40)}...` : hit.key}`); } else log(`Cache not found for input keys: ${[key, ...more].map((k) => (k.length > 60 ? `${k.slice(0, 40)}...` : k)).join(', ')}`);
  if (hit?.key !== key) job.after.push(() => { const files = paths.flatMap((p) => { const d = place(m, p); return m.fs.isFile(d) ? [[d, m.fs.read(d)]] : m.fs.under(d).map((f) => [f, m.fs.read(f)]); }); if (files.length && !caches.some((c) => c.key === key)) caches.push({ key, files, t: m.clock.t, pip: paths.some((p) => /venv/.test(p)) ? [...m.box.pip] : [] }); });
}
/* .venv is where the packages of a project live when somebody made one. */
TOOL.venv = (m, a) => { m.spend(3); m.fs.write(m.path(`${a[0] || '.venv'}/pyvenv.cfg`), 'home = /usr/bin\n'); m.fs.write(m.path(`${a[0] || '.venv'}/bin/activate`), ''); };
