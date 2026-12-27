/* The app in a real browser. Needs Playwright with Chromium; without it these tests are skipped. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SUBJECTS, TRACKS, parseModule } from '../js/parse.js';
import { open, playwright } from './browser.mjs';

const content = fileURLToPath(new URL('../content/', import.meta.url)), modules = JSON.parse(fs.readFileSync(`${content}index.json`)).modules;
const full = (id) => { const [track, slug, short] = id.split('/'), m = modules.find((x) => x.id === `${track}/${slug}`), parsed = parseModule(fs.readFileSync(content + m.file, 'utf8'), track, m.file.split('/')[1]); return parsed.questions.find((q) => q.id === id || q.id === short || q.id.endsWith(`/${short}`)); };
/* The first question that fits, those of the multi-user course first. */
const OLD_TEXT = "from fastapi import FastAPI\n\napp = FastAPI()\nALERTS = [\n    {\"id\": 55, \"symbol\": \"AAPL\"},\n    {\"id\": 56, \"symbol\": \"MSFT\"},\n    {\"id\": 57, \"symbol\": \"AAPL\"},\n]\n\n@app.get(\"/alerts\")\ndef alerts():\n    return ALERTS"; // what this question opened with before the editors were empty
const some = (test) => [...modules].sort((a, b) => b.id.startsWith('multi/') - a.id.startsWith('multi/')).flatMap((m) => parseModule(fs.readFileSync(content + m.file, 'utf8'), m.id.split('/')[0], m.file.split('/')[1]).questions.map((q) => ({ ...q, id: q.id.includes('/') ? q.id : `${m.id}/${q.id}` }))).find(test);
const app = (name, options, body) => test(name, { timeout: 240000 }, async () => {
  const t = await open({ timeout: 90000, ...options }), { page } = t;
  t.say = async (s) => (await page.locator(s).first().textContent()).trim(); t.shown = (s) => page.locator(s).first().isVisible(); t.at = (time) => page.clock.setFixedTime(new Date(time));
  t.write = async (code) => { await page.click('.cm-content'); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(code); };
  t.check = async () => { await page.click('[data-check]'); await page.waitForSelector('.bench:not(.busy) .verdict'); return t.say('.verdict'); };
  try { await body(t); assert.deepEqual(t.errors, [], 'the page complained'); assert.deepEqual(t.missing, [], 'files nobody could deliver'); } finally { await t.close(); }
});

describe('the app', { skip: !playwright && 'Playwright is not installed', concurrency: 3 }, () => {
  app('solves a question in every language', {}, async (t) => {
    for (const [lang, id] of [['py', 'python/values-loops-functions/longest-losing-streak'], ['sql', 'sql/select-filter-sort/orders-of-the-first-week'], ['tsql', 'tsql/from-sql-to-tsql/top-three-sells-ties-included'], ['cpp', 'cpp/types-control-flow-functions/count-the-up-days'], ['cs', 'cs/values-and-methods/count-the-up-days']]) {
      await t.go(`/q/${id}`); await t.page.waitForSelector('.cm-content'); await t.check(); assert.ok(!(await t.shown('.stamp')), `${id}: nothing must not pass`);
      await t.write(full(id).code[lang]); assert.match(await t.check(), /sql/.test(lang) ? /^Your query is right\.$/ : /pass/, id); assert.match(await t.say('.stamp'), /^Filled/); assert.match(await t.say('.done p'), /^Solved on your own\.$/);
    }
  });

  app('leaves the writing to the reader', {}, async (t) => {
    const { page } = t, id = 'multi/first-endpoints/complete-the-form', text = () => page.locator('.cm-content').innerText(), open = async (x) => { await page.goto('about:blank'); await t.go(`/q/${x}`); await page.waitForSelector('.cm-content'); };
    await open(id); assert.match(await text(), /^\s*Write your code here\s*$/); const around = await page.locator('details.given').allInnerTexts(); assert.equal(around.length, 2); assert.match(around[0], /before your code[\s\S]*app = FastAPI/); assert.match(around[1], /after your code[\s\S]*def add/); assert.doesNotMatch(await page.locator('body').innerText(), /class NewItem/, 'the answer is nowhere to be seen');
    assert.equal(await t.check(), 'It does not run yet.'); assert.match(await t.say('.out'), /comes after yours uses NewItem/); await t.write(full(id).code.py); assert.match(await t.check(), /pass/); await page.waitForSelector('.stamp');
    const old = 'multi/first-endpoints/alerts-for-one-symbol'; await open(old); await t.write(OLD_TEXT); await open(old); assert.match(await text(), /^\s*Write your code here\s*$/, 'what the editor used to open with is not an answer'); await t.write(`${OLD_TEXT}\n# mine`); await open(old); assert.match(await text(), /# mine/, 'what somebody has typed stays');
    await open('cpp/types-control-flow-functions/count-the-up-days'); assert.match(await text(), /^\s*Write your code here\s*$/); assert.match(await page.locator('.told').first().innerText(), /Write this\s+int up_days\(const std::vector<double>& closes\)\s*$/);
    await open('dsa/tries-and-text-search/the-piece-that-comes-twice'); assert.match(await page.locator('.told', { hasText: 'For example' }).innerText(), /repeated\("BUYSELLBUY", 3\) == 7/);
    const twice = 'dsa/hash-tables/volume-per-symbol-and-side', given = full(twice).given.cpp; assert.match(given, /struct Trade/); await open(twice); await page.click('.langs [data-l="cpp"]'); await page.waitForSelector('.bench.cpp .cm-content'); await t.write(`${given}\n\nint mine() { return 1; }`); await open(twice); await page.waitForSelector('.bench.cpp .cm-content'); assert.match(await text(), /int mine/); assert.doesNotMatch(await text(), /struct Trade/, 'an older answer does not define the given struct a second time');
    const now = 'multi/the-whole-change/from-somebody-to-ben'; await open(now); assert.match(await text(), /^\s*Write your code here\s*$/); await page.click('[data-take]'); assert.match(await text(), /def login/, 'the code of today comes only on request'); await page.click('[data-reset]'); assert.match(await text(), /^\s*Write your code here\s*$/);
  });

  app('shows the line of a C# mistake and comes back after a crash', {}, async (t) => {
    const { page } = t, run = async (code) => { await t.write(code); await page.click('[data-run]'); await page.waitForSelector('.bench:not(.busy) .out > *'); return t.say('.out'); }; await t.go('/q/cs/values-and-methods/count-the-up-days');
    assert.match(await run('int a = 1;\nint b = "x";'), /line 2: Cannot implicitly convert type 'string' to 'int'\. \(CS0029\)/); assert.match(await run('int F(int n) => 1 + F(n);\nConsole.WriteLine(F(1));'), /Stack overflow/); assert.equal(await run('await Task.Delay(1);\nConsole.WriteLine(6 * 7);'), '42');
    await t.write('while (true) { }'); await page.click('[data-run]'); await page.waitForSelector('[data-stop]'); await page.waitForTimeout(300); await page.click('[data-stop]'); await page.waitForSelector('.bench:not(.busy) .out > *'); assert.match(await t.say('.out'), /Stopped/); assert.equal(await run('Console.WriteLine("again");'), 'again'); t.errors.length = 0;
  });

  app('checks git commands written in the editor', { timeout: 15000 }, async (t) => {
    const { page } = t, id = 'git/first-commit/two-ideas-two-commits', run = async () => { await page.click('[data-run]'); await page.waitForSelector('.bench:not(.busy) .out .graph'); return page.locator('.bench .out').innerText(); };
    await t.go(`/q/${id}`); await page.waitForSelector('.extra .graph'); assert.match(await t.say('.extra .places'), /fees\.py changed.*borrow\.py new/s, 'shows the repository at the start'); await page.waitForSelector('.cm-content'); assert.equal(await t.check(), '0 of 4 checks pass.'); assert.ok(!(await t.shown('.stamp')));
    await t.write('git add .\ngit commit -m "Everything"'); assert.match(await run(), /\$ git add \.\s+\$ git commit -m "Everything"\s+\[main \w{7}\] Everything\s+2 files changed/); assert.equal(await page.locator('.bench .out .graph li').count(), 2); await t.check(); assert.match(await page.locator('.bench > .out').innerText(), /Expected\s+Add borrow costs/);
    await t.write('git add fees.py\ngit commit'); assert.match(await run(), /Git opened an editor here, and nothing was written for it/); await t.write('git add fees.py\ngit commit\n  | Correct the fee\ngit add borrow.py\ngit commit -m “Add borrow costs”'); assert.equal(await t.check(), 'All 4 checks pass.', 'a message for the editor, and quotes a phone made pretty'); assert.match(await t.say('.stamp'), /^Filled/);
    await page.reload(); await page.waitForSelector('.cm-content'); assert.match(await page.locator('.cm-content').innerText(), /Correct the fee/, 'the commands are still there');
  });

  app('plays a workflow and shows its jobs', { timeout: 15000 }, async (t) => {
    const { page } = t, id = 'cicd/jobs-that-wait/first-test-then-build', run = async () => { await page.click('[data-run]'); await page.waitForSelector('.bench:not(.busy) .out > *'); await page.waitForTimeout(150); return page.locator('.bench .out').innerText(); };
    await t.go(`/q/${id}`); await page.waitForSelector('.cm-content'); assert.ok(await page.locator('header.bar, .bar').first().evaluate((e) => e.offsetHeight) > 40, 'the header keeps its height'); await t.check(); assert.ok(!(await t.shown('.stamp')), 'nothing must not pass'); await t.write('on: push\njobs:\n  lint:\n    run-on: ubuntu-latest\n    steps:\n      - run: echo 1'); assert.match(await run(), /Line 4: Unexpected value 'run-on'/);
    await t.write(full(id).code.ci); await run(); const jobs = page.locator('.bench .out .play').first().locator('.job'); assert.equal(await jobs.count(), 3); assert.ok(await page.locator('.bench .out .play .job.skipped').count() >= 2, 'with a red test there is no build'); assert.match(await page.locator('.bench .out .play .job.failure .done-steps .failure').first().innerText(), /Run pytest failed[\s\S]*1 failed, 41 passed/); assert.match(await t.check(), /pass/);
    await t.go('/q/cicd/jobs-that-wait/what-happens-to-the-rest'); assert.match(await t.say('.ci-start .events'), /push to main, ruff fails/); await t.go('/m/cicd/first-workflow'); const box = page.locator('.snip').first(); await page.waitForSelector('.snip .play'); assert.match(await box.innerText(), /No such file or directory: 'requirements.txt'/); await box.locator('[data-edit]').click(); await box.locator('.cm-content').waitFor(); await t.write('on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v7\n      - run: pip install -r requirements.txt'); await box.locator('[data-run]').click(); await box.locator('.out .play .story .success').waitFor();
  });

  app('goes from a git lesson to its exercises and back', { timeout: 15000 }, async (t) => {
    const { page } = t; await t.go('/m/git/first-commit'); await page.waitForSelector('.snip .graph'); const box = page.locator('.snip').nth(1); assert.match(await box.innerText(), /\$ git status\s+On branch main/); await box.locator('[data-edit]').click(); await page.waitForSelector('.snip .cm-content'); await t.write('git status --short'); await page.click('.snip [data-run]'); await page.waitForSelector('.snip .out .screen'); assert.match(await page.locator('.snip .out').innerText(), /No commits yet/, 'an example starts where the one before it ended');
    await page.locator('.try a').first().click(); await page.waitForSelector('.cm-content'); assert.match(page.url(), /in=part$/); await t.write('git init research'); assert.match(await t.check(), /pass/); await page.click('.done .go');
    await page.waitForSelector('.answer textarea'); const said = () => t.say('.said'); await page.fill('.answer textarea', ' A fees.py\n?? tax.py'); await page.click('.answer .go'); assert.match(await said(), /mind the spaces/); await page.fill('.answer textarea', 'A  fees.py\n?? tax.py\n'); await page.click('.answer .go'); assert.match(await said(), /exactly/); assert.equal(await t.say('.done .go'), 'Go on with the lesson');
    await page.click('.done .go'); await page.waitForSelector('.lesson .try'); assert.equal(await page.locator('.try').first().locator('.sq.solved').count(), 2);
  });

  app('finds the wrong command and fixes it, on a phone', { phone: true, timeout: 15000 }, async (t) => {
    const { page } = t; await t.go('/q/git/first-commit/the-key-that-must-not-get-in'); await page.click('[data-n="1"]'); assert.match(await t.say('.said'), /is fine\. Look again/); await page.click('[data-n="2"]'); await page.waitForSelector('.cm-content'); assert.match(await t.say('.found'), /Now fix it/); await t.check(); assert.ok(!(await t.shown('.stamp')), 'still the wrong commands');
    await t.write('git add strategy.py sizing.py\ngit commit -m "Add the strategy"'); assert.match(await t.check(), /pass/);
  });

  app('leads from the multi-user tab into the course and back', {}, async (t) => {
    const { page } = t, first = modules.filter((m) => m.id.startsWith('multi/'))[0], tab = 'nav [aria-current="page"]'; await t.go('/'); await page.click('nav a[href="#/multi"]'); await page.waitForSelector('.stages'); assert.equal(await t.say(tab), 'Multi-user'); assert.equal(await t.say('h1'), 'From one user to many');
    assert.equal(await page.locator('.stages .mod').count(), modules.filter((m) => m.id.startsWith('multi/')).length, 'every module that has a file'); assert.equal(await t.say('.acts .go'), `Start: ${first.title}`); await page.click('.acts .go'); await page.waitForSelector('.lesson'); assert.equal(await t.say('h1'), first.title); assert.equal(await t.say(tab), 'Multi-user');
    await page.locator('.lesson a[href="#/multi"]').first().click(); await page.waitForSelector('.stages'); await t.go('/learn'); await page.waitForSelector('.stages'); assert.equal(await page.locator('.mod.multi').count(), 0, 'the course stays in its own tab');
  });

  app('a module that two courses share stays in the course it was opened from', {}, async (t) => {
    const { page } = t, tab = 'nav [aria-current="page"]', open = () => page.locator('.stages .mod', { hasText: 'The database from zero' }).click();
    for (const [id, name] of [['backend', 'Backend'], ['multi', 'Multi-user'], ['backend', 'Backend']]) { await t.go('/'); await page.click(`nav a[href="#/${id}"]`); await page.waitForSelector('.stages'); assert.equal(await t.say(tab), name); await open(); await page.waitForSelector('.lesson'); assert.equal(await t.say(tab), name); assert.equal(await t.say('.lesson .crumb a'), name); assert.equal(await page.getAttribute('.lesson .crumb a', 'href'), `#/${id}`); await page.waitForSelector('.practice a[href^="#/m/"]'); const next = await page.getAttribute('.practice a[href^="#/m/"]', 'href'); assert.match(next, id === 'multi' ? /multi\/from-one-to-many/ : /m\/(backend\/|multi\/cookies)/); }
    await t.go('/m/multi/roles'); await page.reload(); await page.waitForSelector('.lesson'); assert.equal(await t.say(tab), 'Multi-user', 'opened from a link: the course it was written for');
  });

  app('takes answers with a tap: pick one, and sort lines into groups', { phone: true }, async (t) => {
    const { page } = t, said = () => t.say('.said'); let q = some((x) => x.kind === 'choice' && x.choices.filter((c) => c.ok).length === 1); await t.go(`/q/${q.id}`); await page.waitForSelector('.pick'); const tap = (c) => page.locator('.options button', { hasText: c.text.replaceAll('`', '') }).click();
    await tap(q.choices.find((c) => !c.ok)); assert.match(await said(), /Not that one/); assert.equal(await page.locator('.because').count(), 1, 'says why'); assert.ok(!(await t.shown('.stamp'))); await tap(q.choices.find((c) => c.ok)); assert.equal(await said(), 'Right.'); await page.waitForSelector('.stamp'); assert.match(await t.say('.done p'), /^Solved/);
    q = some((x) => x.kind === 'match'); await t.go(`/q/${q.id}`); await page.waitForSelector('.match'); await page.click('.match .go'); assert.equal(await said(), 'Choose a group for every line.');
    const put = async (pick) => { for (const p of q.pairs) await page.locator('.pairs li', { hasText: p.text.replaceAll('`', '') }).locator('.tick', { hasText: pick(p) }).click(); await page.click('.match .go'); }, wrong = q.pairs.filter((p) => p.label !== q.pairs[0].label).length;
    await put(() => q.pairs[0].label); assert.equal(await said(), `${q.pairs.length - wrong} of ${q.pairs.length} are right. Look at the marked ones again.`); assert.equal(await page.locator('.pairs li.no').count(), wrong); await put((p) => p.label); assert.equal(await said(), 'All of them are right.'); await page.waitForSelector('.stamp');
    await page.reload(); await page.waitForSelector('.match'); assert.ok(await t.shown('.stamp'), 'it stays solved'); assert.equal(await page.locator('.match input:checked').count(), 0, 'and can be tried once more from the start');
  });

  app('takes a word, and steps in the right order', {}, async (t) => {
    const { page } = t, w = some((x) => x.kind === 'word'), s = some((x) => x.steps); await t.go(`/q/${w.id}`); await page.fill('.answer input', 'something else'); await page.click('.answer .go'); assert.match(await t.say('.said'), /Not that/); await page.fill('.answer input', ` ${w.answer.split(' | ')[0].toUpperCase()} `); await page.keyboard.press('Enter'); assert.equal(await t.say('.said'), 'Right.'); await page.waitForSelector('.stamp');
    assert.ok(s, 'the course has a question with steps'); await t.go(`/q/${s.id}`); await page.waitForSelector('.arrange'); const put = async (list) => { for (const x of list) await page.locator('.arrange [data-in]', { hasText: x.replaceAll('`', '') }).first().click(); await page.click('.arrange .go'); await page.waitForSelector('.arrange .verdict'); };
    await put([s.steps[1], s.steps[0], ...s.steps.slice(2)]); assert.match(await t.say('.arrange .verdict'), /Not yet/); while (await page.locator('.arrange [data-out]').count()) await page.locator('.arrange [data-out]').first().click(); await put(s.steps); assert.match(await t.say('.arrange .verdict'), /This order works/); await page.waitForSelector('.stamp');
  });

  app('runs FastAPI in the page', {}, async (t) => {
    const { page } = t, id = some((x) => (x.kind || 'code') === 'code' && /fastapi/.test(x.given?.py))?.id; assert.ok(id, 'the course has a question with FastAPI'); await t.go(`/q/${id}`); await page.waitForSelector('.cm-content'); await page.evaluate(() => { window.told = new Set(); new MutationObserver(() => { const s = document.querySelector('.bench')?.innerText.match(/Getting [^\n]+/); if (s) window.told.add(s[0]); }).observe(document.body, { subtree: true, childList: true, characterData: true }); });
    await t.check(); assert.ok(!(await t.shown('.stamp')), 'nothing must not pass'); assert.ok((await page.evaluate(() => [...window.told])).some((s) => /Getting FastAPI/.test(s)), 'says what takes so long the first time'); await t.write(full(id).code.py); assert.match(await t.check(), /pass/); await page.waitForSelector('.stamp');
    await t.write('import sqlite3\nfrom fastapi import FastAPI\nfrom fastapi.testclient import TestClient\napp = FastAPI()\n\n@app.get("/hi")\ndef hi(name: str = "you"):\n    return f"hi {name}"\n\nprint(TestClient(app).get("/hi?name=Ben").json())'); await page.click('[data-run]'); await page.waitForSelector('.bench:not(.busy) .out > *'); assert.match(await page.locator('.bench .out').innerText(), /hi Ben/);
  });

  app('says once and plainly that a name is missing', {}, async (t) => {
    const id = 'python/values-loops-functions/longest-losing-streak'; await t.go(`/q/${id}`); await t.write(full(id).code.py.replaceAll('losing_streak', 'streak')); assert.equal(await t.check(), 'It does not run yet.');
    const text = await t.page.locator('.out').innerText(); assert.equal(text.split('losing_streak').length, 2, text); assert.match(text, /your code has nothing with that name/); assert.doesNotMatch(text, /Traceback/);
  });

  app('opens help one step at a time, and asks again after 2, 5 and 12 days', {}, async (t) => {
    const id = 'python/values-loops-functions/longest-losing-streak', { page } = t, answer = full(id).code.py; await t.at('2026-03-02T09:00'); await t.go(`/q/${id}`);
    assert.ok(await page.locator('[data-step="3"]').isDisabled(), 'the code is locked at first'); await page.click('[data-step="1"]'); assert.ok(await t.shown('[data-panel="1"]')); assert.ok(await page.locator('[data-step="3"]').isDisabled(), 'the code stays locked until the logic is read');
    await page.click('[data-step="2"]'); assert.equal(await page.locator('.ladder pre.code').count(), 0, 'no code before the third step'); await page.click('[data-step="3"]'); assert.equal((await t.say('[data-panel="3"] pre.code')), answer.trim());
    await t.write(answer); await t.check(); assert.match(await t.say('.stamp'), /^Partial/); assert.match(await t.say('.done p'), /with help. It comes back in two days/);
    await t.go('/'); assert.match(await t.say('.pair section:nth-child(2)'), /comes back on Wednesday,? 4 March/);
    for (const [day, why, then] of [['04', /you saw the code last time/, /once more on Monday,? 9 March/], ['09', /whether it stuck/, /once more on Saturday,? 21 March/], ['21', /whether it stuck/, /^Solved on your own\.$/]]) {
      await t.at(`2026-03-${day}T09:00`); await t.go('/'); await page.reload(); assert.equal(await t.say('.count'), '1', `due on March ${day}`); await page.click('.pair section:nth-child(2) .qrow'); assert.match(await t.say('.flag'), why); await page.waitForSelector('.cm-content');
      assert.doesNotMatch(await page.locator('.cm-content').innerText(), /best = max|return best/, 'starts from the empty function again'); await t.write(answer); await t.check(); assert.match(await t.say('.done p'), then);
    }
    await t.go('/progress'); assert.match(await t.say('.head p'), /^1 of \d+ questions solved on your own/);
  });

  app('reading the help of a solved question costs nothing', {}, async (t) => {
    await t.go('/q/logic/words-to-steps/by-hand-first'); const q = full('logic/words-to-steps/by-hand-first'), solve = async () => { await t.page.fill('.answer input', String(q.answer)); await t.page.click('.answer .go'); };
    await solve(); assert.match(await t.say('.stamp'), /^Filled/); await t.page.reload(); await t.page.click('[data-step="1"]'); await t.page.click('[data-step="2"]'); await solve(); assert.match(await t.say('.stamp'), /^Filled/); assert.equal(await t.say('.done p'), 'Solved on your own.');
  });

  app('gives one question per subject every day, without repeats', {}, async (t) => {
    const cards = async () => { await t.page.waitForSelector('.slip-card'); return t.page.$$eval('.slip-card', (l) => l.map((a) => [a.classList[1], a.getAttribute('href')])); }, seen = new Set(), few = new Set(SUBJECTS.filter((x) => modules.filter((m) => m.id.startsWith(`${x.home}/`)).flatMap((m) => m.questions).length < 14).map((x) => x.id)); let before; // a course that has just begun may have to repeat itself
    for (let d = 1; d <= 14; d++) { await t.at(`2026-04-${String(d).padStart(2, '0')}T08:00`); await t.go('/'); await t.page.reload(); const now = await cards(); assert.deepEqual(now.map(([l]) => l), SUBJECTS.filter((s) => modules.some((m) => m.id.startsWith(`${s.home}/`))).map((s) => s.id)); for (const [l, href] of now) { assert.ok(!seen.has(href) || few.has(l), `${href} came twice`); seen.add(href); } assert.notDeepEqual(now, before); before = now; }
    await t.at('2026-04-14T23:00'); await t.page.reload(); assert.deepEqual(await cards(), before, 'the same all day'); assert.ok(await t.shown('.cal'), 'shows the past days');
    const id = before[0][1].replace('#/q/', '').split('?')[0]; await t.page.evaluate((i) => { const s = JSON.parse(localStorage['quantdesk.v1']); s.q[i] = { s: 'solved', done: Date.now(), at: Date.now() }; localStorage['quantdesk.v1'] = JSON.stringify(s); }, id); await t.page.reload(); assert.match(await t.say('.head p'), new RegExp(`^${SUBJECTS.length - 1} of today`)); assert.match(await t.say('.slip-card.py .stamp'), /^Filled/);
  });

  app('keeps the progress when the browser loses it, and says when there is a newer version', {}, async (t) => {
    const { page } = t, q = some((x) => x.kind === 'choice' && x.choices.filter((c) => c.ok).length === 1), KEY = 'quantdesk.v1', solved = () => page.evaluate((k) => Object.values(JSON.parse(localStorage[k] || '{}').q || {}).filter((x) => x.s === 'solved').length, KEY);
    await t.go('/'); assert.match(await page.locator('.head .saved').innerText(), /Have you used Quant desk before/); await t.go(`/q/${q.id}`); await page.waitForSelector('[data-k]'); for (const b of await page.$$('[data-k]')) if (await b.isEnabled()) await b.click(); assert.equal(await solved(), 1); await page.waitForTimeout(1800);
    for (const broken of [undefined, '{"v":1,"q":{"py']) { await page.evaluate(([k, v]) => { if (v) localStorage[k] = v; else localStorage.removeItem(k); }, [KEY, broken]); await t.go('/'); await page.reload(); await page.waitForSelector('.slip-card'); assert.equal(await solved(), 1, 'the copy puts it back'); assert.match(await page.locator('.head .saved').innerText(), /has put one question back/); }
    page.on('dialog', (d) => d.accept()); await t.go('/progress'); await page.click('[data-clear]'); await page.waitForFunction(() => /Cleared/.test(document.body.innerText)); assert.equal(await solved(), 0); await page.locator('[data-copy]').first().click(); await page.waitForFunction(() => /It is back/.test(document.body.innerText)); assert.equal(await solved(), 1);
    assert.equal(await t.shown('.news'), false); await page.route('**/content/version.json', (r) => r.fulfill({ json: { version: 'newer' } })); await page.evaluate(() => { const now = Date.now(); Date.now = () => now + 120000; document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForSelector('.news'); await page.click('.news button'); await page.waitForFunction(() => !document.querySelector('.news')); await page.waitForSelector('[data-copies] li'); assert.equal(await solved(), 1);
  });

  app('checks every kind of question', { phone: true }, async (t) => {
    const { page } = t, said = () => t.say('.said'), trace = full('logic/words-to-steps/follow-the-loop');
    await t.go('/q/logic/words-to-steps/follow-the-loop'); await page.fill('.answer textarea', '12345'); await page.click('.answer .go'); assert.match(await said(), /not right|more line/); await page.fill('.answer textarea', `  ${trace.out.replaceAll(' ', '   ')}\n\n`); await page.click('.answer .go'); assert.match(await said(), /exactly what it prints/); assert.match(await t.say('.stamp'), /^Filled/);
    await t.go('/q/reliable/shipping-safely/no-error-so-far'); await page.fill('.answer input', 'no idea'); await page.click('.answer .go'); assert.match(await said(), /Type a number/); await page.fill('.answer input', '5'); await page.keyboard.press('Enter'); assert.match(await said(), /Try again/); await page.fill('.answer input', '1/2'); await page.keyboard.press('Enter'); assert.equal(await said(), 'Right.');
    await t.go('/q/systems/race-conditions/two-orders-one-limit'); const steps = async (l) => { for (const i of l) await page.click(`[data-t="${i}"]`); }; await steps([0, 0, 1, 1]); assert.match(await said(), /works out fine/); await page.click('[data-again]'); await steps([0, 1, 0, 1]); assert.match(await said(), /You broke it/);
    const order = full('logic/words-to-steps/count-the-up-days'), lines = order.code.py.split('\n').filter((l) => l.trim()), tap = async (list) => { for (const l of list) await page.locator('.pool button:not([disabled])').filter({ hasText: new RegExp(`^${l.trim().replace(/[^\w\s]/g, '\\$&')}$`) }).first().click(); };
    await t.go('/q/logic/words-to-steps/count-the-up-days'); await tap([...lines].reverse()); await page.click('.arrange .go'); await page.waitForSelector('.arrange .verdict.no'); await page.click('[data-clear]'); await tap(lines); await page.click('.arrange .go'); await page.waitForSelector('.arrange .verdict.yes'); assert.match(await t.say('.stamp'), /^Filled/);
    const bug = full('python/values-loops-functions/the-missing-mark'), wrong = bug.buggy.split('\n').findIndex((l, i) => l.trim() && !bug.bugLines.includes(i + 1)) + 1; await t.go('/q/python/values-loops-functions/the-missing-mark'); await page.click(`[data-n="${wrong}"]`); assert.match(await said(), /is fine\. Look again/); await page.click(`[data-n="${bug.bugLines[0]}"]`); await page.waitForSelector('.found'); await page.waitForSelector('.cm-content'); await t.check(); assert.ok(!(await t.shown('.stamp')), 'the bug is still in there'); await t.write(bug.code.py); assert.match(await t.check(), /pass/);
  });

  app('keeps the code of each language apart', {}, async (t) => {
    const { page } = t; await t.go('/q/logic/counting-and-hash-maps/the-busiest-symbol'); await t.write('# python side'); await page.click('.langs [data-l="cpp"]'); await page.waitForSelector('.bench.cpp .cm-content'); assert.doesNotMatch(await page.locator('.cm-content').innerText(), /python side/); await t.write('// cpp side'); await page.click('.langs [data-l="py"]'); await page.waitForSelector('.bench.py .cm-content'); assert.match(await page.locator('.cm-content').innerText(), /python side/);
    await page.reload(); await page.waitForSelector('.cm-content'); assert.match(await page.locator('.cm-content').innerText(), /python side/, 'still there after closing the page'); await page.click('.langs [data-l="cpp"]'); await page.waitForSelector('.bench.cpp .cm-content'); assert.match(await page.locator('.cm-content').innerText(), /cpp side/); await page.click('[data-reset]'); assert.doesNotMatch(await page.locator('.cm-content').innerText(), /cpp side/);
  });

  app('checks SQL queries and never saves them', {}, async (t) => {
    const { page } = t, MARK = 'only_in_my_head', text = () => page.locator('.cm-content').innerText(), saved = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])), nowhere = async (when) => assert.ok(!(await saved()).includes(MARK), `saved ${when}`);
    for (const [lang, id] of [['sql', 'sql/select-filter-sort/orders-of-the-first-week'], ['tsql', 'tsql/from-sql-to-tsql/top-three-sells-ties-included']]) {
      const open = async () => { await t.go(`/q/${id}`); await page.waitForSelector(`.bench.${lang} .cm-content`); }; await open(); await t.write(`SELECT 1 AS ${MARK}`); await nowhere('while typing'); assert.equal(await t.check(), 'Your query is not right yet.'); await nowhere('after a wrong answer');
      await t.go('/learn'); await page.waitForSelector('.stages'); await open(); assert.match(await text(), new RegExp(MARK), 'still there after a look at a lesson'); await t.write(`${full(id).code[lang]}\n-- ${MARK}`); assert.equal(await t.check(), 'Your query is right.'); await nowhere('after a right answer');
      await page.reload(); await page.waitForSelector(`.bench.${lang} .cm-content`); assert.doesNotMatch(await text(), new RegExp(MARK), 'gone after closing the page'); assert.match(await t.say('.stamp'), /^Filled/, 'the result stays');
    }
    await t.go('/mock'); await page.click('[data-r="data"]'); await page.waitForSelector('.exam .bench.sql .cm-content'); await t.write(`SELECT 2 AS ${MARK}`); await t.check(); await page.click('[data-i="1"]'); await page.waitForFunction((m) => !document.querySelector('.cm-content')?.innerText.includes(m), MARK); await page.click('[data-i="0"]'); await page.waitForFunction((m) => document.querySelector('.cm-content')?.innerText.includes(m), MARK); await nowhere('in a running round');
    page.on('dialog', (d) => d.accept()); await page.click('[data-end]'); await page.waitForSelector('.page h1'); await nowhere('after the round'); await t.go('/progress'); const [file] = await Promise.all([page.waitForEvent('download'), page.click('[data-save]')]); assert.ok(!fs.readFileSync(await file.path(), 'utf8').includes(MARK), 'not in the backup either');
  });

  app('stops an endless loop and goes on working', {}, async (t) => {
    const { page } = t; await t.go('/q/python/values-loops-functions/longest-losing-streak'); await t.write('while True:\n    pass'); await page.click('[data-run]'); await page.waitForSelector('[data-stop]'); await page.click('[data-stop]'); await page.waitForSelector('.bench:not(.busy) .err'); assert.match(await t.say('.err'), /Stopped/);
    await t.write('print(6 * 7)'); await page.click('[data-run]'); await page.waitForSelector('.out pre.text'); assert.equal(await t.say('.out pre.text'), '42');
    await t.write('class A:\n    def __repr__(self): return f"{self}"\nprint(A())'); await page.click('[data-run]'); await page.waitForSelector('.bench:not(.busy) .err'); assert.match(await t.say('.err'), /RecursionError/);
    await t.write('print(6 * 9)'); await page.click('[data-run]'); await page.waitForSelector('.bench:not(.busy) .out pre.text'); assert.equal(await t.say('.out pre.text'), '54', 'a new Python after the old one broke'); assert.ok(t.errors.splice(0).every((e) => /fatal error|call stack/.test(e)), 'only Pyodide says why it stopped');
  });

  app('runs a mock round against the clock', {}, async (t) => {
    const { page } = t; await page.clock.install({ time: new Date('2026-05-04T10:00') }); await t.go('/mock'); await page.click('[data-r="every"]'); await page.waitForSelector('.exam .cm-content'); assert.equal(await page.locator('.exam-bar nav button').count(), 5); assert.equal(await page.locator('.ladder, .plan').count(), 0, 'no help in a round');
    for (const [i, lang] of ['py', 'sql', 'tsql', 'cpp', 'cs'].entries()) { await page.click(`[data-i="${i}"]`); await page.waitForSelector(`.exam .work.${lang} .bench.${lang} .cm-content`); assert.equal(await page.locator('.langs button').count(), 0, 'the language is given'); }
    const m = () => page.evaluate(() => JSON.parse(localStorage['quantdesk.v1']).round), first = (await m()).qs[0]; await page.click('[data-i="0"]'); await page.waitForSelector('.bench.py .cm-content'); await t.write(full(first).code.py); assert.match(await t.check(), /pass/); await page.waitForSelector('[data-i="0"].ok'); assert.equal(await page.locator('.checks').count(), 0, 'a round does not say what failed');
    await page.clock.runFor(60000); assert.match(await t.say('.clock'), /^8[89]:\d\d$/); await page.clock.fastForward(90 * 60000); await page.waitForSelector('.page h1'); assert.equal(await t.say('h1'), '1 of 5 solved'); assert.match(page.url(), /#\/mock\/m\d+$/); assert.equal(await page.evaluate(() => JSON.parse(localStorage['quantdesk.v1']).round), null);
    await page.clock.setFixedTime(new Date('2026-05-06T10:00')); await t.go('/'); await page.reload(); assert.equal(await t.say('.count'), '4', 'what was missed comes back'); await page.click('.pair section:nth-child(2) .qrow'); assert.match(await t.say('.flag'), /missed it in a mock round/);
  });

  app('keeps both languages of a question in a mock round', {}, async (t) => {
    const { page } = t; await t.go('/mock'); await page.click('[data-r="oa"]'); await page.waitForSelector('.exam .cm-content'); const at = await page.evaluate(() => { const m = JSON.parse(localStorage['quantdesk.v1']).round; return m.qs; }), i = at.findIndex((id) => full(id).langs.length > 1), text = () => page.locator('.cm-content').innerText(), tab = async (l) => { await page.click(`.langs [data-l="${l}"]`); await page.waitForSelector(`.bench.${l} .cm-content`); };
    await page.click(`[data-i="${i}"]`); await page.waitForSelector('.langs button'); await tab('py'); await t.write('# mine'); await tab('cpp'); await t.write('// also mine'); await tab('py'); assert.match(await text(), /# mine/); await tab('cpp'); assert.match(await text(), /also mine/); await page.click(`[data-i="${(i + 1) % 3}"]`); await page.waitForFunction(() => !/also mine/.test(document.querySelector('.cm-content')?.innerText || '')); await page.click(`[data-i="${i}"]`); await page.waitForSelector('.bench.cpp .cm-content'); assert.match(await text(), /also mine/); await tab('py'); assert.match(await text(), /# mine/);
  });

  app('gives nothing away in a code review round, and keeps what is half done', {}, async (t) => {
    const { page } = t; await t.go('/mock'); await page.click('[data-r="review"]'); await page.waitForSelector('.exam .cm-content'); assert.equal(await page.locator('.exam-bar nav button').count(), 5); assert.equal(await page.locator('.spot').count(), 0, 'nobody says which line is fine');
    const id = await page.evaluate(() => JSON.parse(localStorage['quantdesk.v1']).round.qs[0]), q = full(id); assert.equal((await page.locator('.cm-content').innerText()).split('\n')[0].trim(), q.buggy.split('\n')[0].trim()); await t.check(); assert.match(await t.say('.verdict'), /^\d+ of \d+ checks pass\.$/); assert.ok(await page.locator('[data-i="0"].part').count());
    await t.write('# half'); await page.click('[data-i="1"]'); await page.waitForSelector('.bench.sql .cm-content'); await page.click('[data-i="0"]'); await page.waitForSelector('.bench.py .cm-content'); assert.match(await page.locator('.cm-content').innerText(), /# half/); await t.write(q.code.py); await t.check(); await page.waitForSelector('[data-i="0"].ok');
    page.on('dialog', (d) => d.accept()); await page.click('[data-end]'); await page.waitForSelector('.page h1'); assert.equal(await t.say('h1'), '1 of 5 solved');
  });

  app('builds a mixed set across languages and levels', {}, async (t) => {
    const { page } = t; await t.go('/practice'); assert.match(await t.say('.more'), new RegExp(`of ${modules.flatMap((m) => m.questions).length}`)); await page.uncheck('[value="cpp"]', { force: true }); await page.uncheck('[value="hard"]', { force: true }); const all = await page.$$eval('.list .qrow', (l) => l.map((a) => a.textContent)); assert.ok(all.length && all.every((x) => !/Hard/.test(x)));
    await page.click('[data-start]'); await page.waitForSelector('.work'); assert.match(await t.say('.crumb'), /Mixed set, 1 of 8/); const set = await page.evaluate(() => JSON.parse(sessionStorage['quantdesk.set'])), qs = set.map((id) => modules.flatMap((m) => m.questions.map((q) => ({ ...q, id: `${m.id}/${q.id}` }))).find((q) => q.id === id)); assert.equal(new Set(set).size, 8); assert.ok(new Set(qs.flatMap((q) => q.langs.filter((l) => l !== 'cpp'))).size >= 4); const L = qs.map((q) => ['easy', 'medium', 'hard'].indexOf(q.level)); assert.deepEqual(L, [...L].sort(), 'easy ones first'); await page.click('.skip'); await page.waitForFunction(() => /2 of 8/.test(document.querySelector('.crumb')?.textContent));
    await t.go('/practice'); await page.fill('[name=find]', 'heap'); assert.ok(await page.locator('.list .qrow').count() > 2); await page.fill('[name=find]', 'zzzz'); assert.equal(await t.say('[data-start]'), 'Nothing matches');
  });

  app('switches an example between languages, and remembers which', { phone: true }, async (t) => {
    const { page } = t, now = () => page.$$eval('.both', (l) => l.map((b) => [...b.querySelectorAll('.snip')].filter((x) => x.offsetHeight > 0).map((x) => x.dataset.l).join())); // what the eye sees, not what the page says about itself
    await t.go('/m/oop/class-and-object'); await page.waitForSelector('.both .langs'); const first = await now(); assert.ok(first.length > 2 && first.every((l) => l === 'cpp'), first.join()); await page.click('.both .langs [data-l="cs"]'); assert.ok((await now()).every((l) => l === 'cs'), 'all examples change together'); await page.click('.both .langs [data-l="py"]'); assert.ok((await now()).every((l) => l === 'py'), 'OOP is there in Python too'); await page.click('.both .langs [data-l="cs"]');
    await t.go('/m/dsa/think-in-steps'); await page.waitForSelector('.both .langs'); assert.ok((await now()).every((l) => l === 'cs'), 'the next lesson remembers it');
    await t.go('/q/oop/class-and-object/your-first-class'); await page.waitForSelector('.work'); assert.match(await page.locator('.work').innerText(), /public class Turnstile/, 'and so does a question');
  });

  app('starts a mixed set of ten from one stage of the route', {}, async (t) => {
    const { page } = t; await t.go('/learn'); const button = page.locator('.stage', { hasText: 'Think in objects' }).locator('[data-set]').first(), mods = (await button.getAttribute('data-set')).split(' '); assert.ok(mods.includes('oop/class-and-object')); await button.click(); await page.waitForSelector('.work'); assert.match(await t.say('.crumb'), /1 of 10/);
    const set = await page.evaluate(() => JSON.parse(sessionStorage['quantdesk.set'])); assert.equal(new Set(set).size, 10); assert.ok(set.every((q) => mods.includes(q.split('/').slice(0, 2).join('/'))), set.join());
  });

  app('saves and loads a backup', {}, async (t) => {
    const { page } = t; await t.go('/q/reliable/shipping-safely/no-error-so-far'); await page.fill('.answer input', '0.5'); await page.click('.answer .go'); await t.go('/progress'); assert.match(await t.say('.head p'), /^1 of/); const [file] = await Promise.all([page.waitForEvent('download'), page.click('[data-save]')]), where = await file.path(); assert.match(file.suggestedFilename(), /^quant-desk-\d{4}-\d\d-\d\d\.json$/);
    page.on('dialog', (d) => d.accept()); await page.click('[data-clear]'); await page.waitForFunction(() => /^0 of/.test(document.querySelector('.head p').textContent)); await page.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') }); await page.waitForFunction(() => /not a Quant desk backup/.test(document.querySelector('section:last-child > .said').textContent)); await page.setInputFiles('input[type=file]', where); await page.waitForFunction(() => /^1 of/.test(document.querySelector('.head p').textContent)); assert.equal(await t.say('section:last-child > .said'), 'Loaded.');
  });

  app('shows a chart with its numbers, and lets you change an example', {}, async (t) => {
    const { page } = t; await t.go('/m/python/a-backtest-from-scratch'); const c = page.locator('.snip:has(.chart)').first(); await c.scrollIntoViewIfNeeded(); assert.equal(await c.locator('.legend li').count(), 2); assert.equal(await c.locator('path.line').count(), 2); await c.locator('svg').hover({ position: { x: 200, y: 80 } }); assert.ok(await c.locator('.tip').isVisible()); await c.locator('.data summary').click(); assert.ok(await c.locator('.data tbody tr').count() > 10);
    await c.locator('[data-run]').click(); await page.waitForFunction(() => [...document.querySelectorAll('.snip')].some((s) => /Run again/.test(s.textContent) && s.querySelector('.res .out .chart path.line')));
  });

  app('takes the engines from the npm registry when the CDNs refuse the big files', { refuse: (url, size) => size > 5e6 && !/pyodide/.test(url) }, async (t) => {
    const asked = []; t.page.on('request', (r) => { if (/npm/.test(r.url())) asked.push(r.url()); });
    for (const [lang, id] of [['sql', 'sql/select-filter-sort/orders-of-the-first-week'], ['cpp', 'cpp/types-control-flow-functions/count-the-up-days']]) { await t.go(`/q/${id}`); await t.write(full(id).code[lang]); assert.match(await t.check(), /pass|is right/, id); }
    for (const name of ['pglite', 'clang']) assert.ok(asked.some((u) => u.includes(`registry.npmjs.org`) && u.includes(name)), `${name} came from the registry`); assert.ok(t.errors.splice(0).every((e) => /403/.test(e)));
  });

  app('works without internet after one visit', { context: { serviceWorkers: 'allow' } }, async (t) => {
    const { page, context } = t, run = async (code) => { await t.write(code); await page.click('[data-run]'); await page.waitForSelector('.bench:not(.busy) .out > *'); return t.say('.out'); }; await t.go('/');
    await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); if (!navigator.serviceWorker.controller) await new Promise((d) => navigator.serviceWorker.addEventListener('controllerchange', d)); }); await page.reload(); await t.go('/m/python/values-loops-functions'); await t.go('/q/python/values-loops-functions/longest-losing-streak'); assert.equal(await run('import numpy as np\nprint(np.arange(4).sum())'), '6');
    await page.waitForFunction(async () => (await (await caches.open('quant-desk-engines-1')).keys()).length >= 6); await context.setOffline(true); await context.unrouteAll(); await page.reload(); assert.equal(await run('import numpy as np\nprint(np.arange(5).sum())'), '10'); await page.evaluate(() => { location.hash = '#/m/cpp/order-book'; }); await page.waitForFunction(() => /not on your device yet/.test(document.querySelector('.head')?.textContent)); t.errors.length = 0;
  });

  app('puts the symbols a phone keyboard hides next to the code', { phone: true, width: 360 }, async (t) => {
    const { page } = t; await t.go('/q/cpp/types-control-flow-functions/count-the-up-days'); await t.write('int x'); await page.click('.keys [data-c="{"]'); await page.click('.keys [data-c="}"]'); await page.click('.keys [data-c=";"]'); assert.match(await page.locator('.cm-content').innerText(), /int x\{\}?\}?;/); await page.click('.keys [data-k="undo"]');
    const box = async (s) => page.locator(s).first().boundingBox(), keys = await box('.keys'), run = await box('[data-run]'); assert.ok(keys.y + keys.height <= run.y, 'the symbols do not cover the buttons'); assert.ok(run.y + run.height <= 780, 'the buttons are on the screen');
  });

  for (const part of [0, 1, 2]) app(`every page opens and fits on a small phone, part ${part + 1} of 3`, { phone: true, width: 360 }, async (t) => {
    const { page } = t, pages = ['/', '/learn', '/backend', '/multi', '/dsa', ...TRACKS.map((x) => `/learn/${x.id}`), '/practice', '/logic', '/mock', '/progress', ...modules.flatMap((m) => [`/m/${m.id}`, ...m.questions.map((q) => `/q/${m.id}/${q.id}`)])].filter((x) => new RegExp(process.env.PAGES || '').test(x)).filter((_, i) => i % 3 === part), bad = []; await t.go('/nowhere');
    for (const p of pages) {
      const work = p.startsWith('/q/'); await page.evaluate((h) => { document.querySelector('#app').replaceChildren(); location.hash = h; }, p); await page.waitForSelector(work ? '.work :is(.cm-content, .spot, .answer, .arrange, .race, .pick, .match)' : ':is(.page, .lesson) h1');
      const found = await page.evaluate(() => { for (const n of [1, 2, 3]) document.querySelector(`[data-step="${n}"]`)?.click(); document.querySelectorAll('#app details').forEach((d) => { d.open = true; });
        const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('the page is too wide'); if (/did not load|Nothing here/.test(document.querySelector('h1').textContent)) out.push('it did not load');
        for (const e of document.querySelectorAll('#app *')) { if (e.closest('svg, .stamp') || (e.children.length && !['BUTTON', 'A', 'PRE', 'CODE', 'TABLE'].includes(e.tagName))) continue; const b = e.getBoundingClientRect(); if (!b.width || !b.height) continue; let a = e.parentElement, cut = b.right > innerWidth + 1; while (a && a !== document.body) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll') { cut = false; break; } if (o !== 'visible' && b.right > a.getBoundingClientRect().right + 1) { cut = true; break; } a = a.parentElement; } if (cut) out.push(`cut off: ${e.tagName} ${e.textContent.slice(0, 40)}`); } return out.slice(0, 3); });
      if (found.length || t.errors.length) bad.push(`${p}: ${[...found, ...t.errors.splice(0)].join(', ')}`);
    }
    assert.deepEqual(bad, []);
  });
});
