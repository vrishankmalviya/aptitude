/* Two devices side by side in a real browser, with a stand-in for GitHub. Needs Playwright with Chromium; without it these tests are skipped. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { open, playwright } from './browser.mjs';
import { GitHub, OTHER, TOKEN } from './github.mjs';

const PY = 'python/values-loops-functions/longest-losing-streak', SQL = 'sql/select-filter-sort/orders-of-the-first-week', NUMBER = 'reliable/shipping-safely/no-error-so-far';
const pair = (name, body) => test(name, { timeout: 120000 }, async () => {
  const hub = new GitHub(), a = await open({ hub, timeout: 20000 }), b = await open({ hub, phone: true, timeout: 20000 });
  for (const t of [a, b]) { t.say = async (s) => (await t.page.locator(s).first().textContent()).trim(); t.sees = (s, re) => t.page.waitForFunction(([x, y]) => [...document.querySelectorAll(x)].some((n) => new RegExp(y).test(n.textContent)), [s, re.source]); t.write = async (code) => { await t.page.click('.cm-content'); await t.page.keyboard.press('ControlOrMeta+a'); await t.page.keyboard.insertText(code); }; t.is = (state) => t.page.waitForSelector(`.bar .sync[data-s="${state}"]`); t.page.on('dialog', (d) => d.accept()); }
  a.connect = async () => { await a.go('/progress/devices'); await a.page.fill('#key', TOKEN); await a.page.click('.steps .go'); await a.page.click('[data-begin]'); await a.is('ok'); return a.page.evaluate(async () => (await import('./js/sync.js')).sync.code()); }; b.join = async (code) => { await b.page.goto(`${b.url}#/join/${code}`); await b.page.click('[data-join]'); await b.is('ok'); };
  a.solve = b.solve = null; for (const t of [a, b]) t.solve = async (id = NUMBER) => { await t.go(`/q/${id}`); await t.page.fill('.answer input', '0.5'); await t.page.click('.answer .go'); await t.page.waitForSelector('.stamp'); };
  try { await body(a, b, hub); for (const t of [a, b]) assert.deepEqual(t.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|status of 4/.test(e)), [], 'the page complained'); } finally { await a.close(); await b.close(); }
});

describe('two devices', { skip: !playwright && 'Playwright is not installed', concurrency: 2 }, () => {
  pair('show the same progress and go on where the other one stopped', async (a, b, hub) => {
    await a.solve(); const code = await a.connect(); await b.join(code); assert.ok(!b.page.url().includes('github_pat'), 'the key does not stay in the address'); assert.match(await b.say('.results .head p'), /^1 of/); await b.sees('.devices', /Chrome on Linux/); await a.sees('.devices', /Android phone/);
    await a.go(`/q/${PY}`); await a.page.waitForSelector('.cm-content'); await b.go(`/q/${PY}`); await b.page.waitForSelector('.cm-content'); await b.write('# typed on the phone'); await a.sees('.cm-content', /typed on the phone/); await a.write('# finished on the computer'); await b.sees('.cm-content', /finished on the computer/);
    await b.go('/'); await b.page.waitForSelector('.slip-card'); const cards = (t) => t.page.$$eval('.slip-card', (l) => l.map((x) => x.getAttribute('href'))); const hers = await cards(b); await a.go('/'); await a.page.waitForSelector('.slip-card'); assert.deepEqual(await cards(a), hers, 'the same questions of the day');
    await a.go('/m/python/values-loops-functions'); await b.go('/m/python/values-loops-functions'); await a.page.click('[data-read]'); await b.sees('[data-read]', /Lesson read/); await a.go(`/q/${SQL}`); await a.page.waitForSelector('.bench.sql .cm-content'); await a.write('SELECT only_here'); await a.page.waitForTimeout(5000); assert.ok(!JSON.stringify([...hub.gists.values()]).includes('only_here'), 'queries stay on the page');
  });
  pair('go on with a mock round that was started elsewhere', async (a, b) => {
    await b.join(await a.connect()); await a.go('/mock'); await a.page.click('[data-r="oa"]'); await a.page.waitForSelector('.exam .cm-content'); await a.write('# half done'); await b.go('/mock'); await b.sees('.flag', /A round is still running/); await b.page.click('.flag a'); await b.sees('.exam .cm-content', /half done/); await b.write('# done on the phone'); await a.sees('.exam .cm-content', /done on the phone/);
    await b.page.click('[data-end]'); await b.sees('h1', /of 3 solved/); await a.sees('h1', /of 3 solved/); assert.match(a.page.url(), /#\/mock\/m\d+$/);
  });
  pair('go back to a backup together, and clear together', async (a, b) => {
    await a.solve(); await b.join(await a.connect()); await b.solve('logic/words-to-steps/by-hand-first').catch(() => {}); await a.go('/progress/devices'); await a.page.click('[data-panel="back"]'); await a.page.waitForSelector('.backups li'); await b.go('/progress'); await a.page.click('[data-clear]'); await a.sees('.results .head p', /^0 of/); await b.sees('.results .head p', /^0 of/);
    await a.page.click('[data-panel="back"]'); await a.page.click('[data-panel="back"]'); await a.page.waitForSelector('.backups li:nth-child(2)'); await a.page.click('.backups li:first-child [data-version]'); await a.sees('.results .head p', /^1 of/); await b.sees('.results .head p', /^1 of/); assert.match(await a.say('#devices > .said'), /^Done/);
  });
  pair('say plainly what is wrong and carry on afterwards', async (a, b, hub) => {
    await a.go('/progress/devices'); const tell = async (v, re) => { await a.page.fill('#key', v); await a.page.click('.steps .go'); await a.sees('#devices > .said', re); }; await tell('hello', /not a key/); await tell(`${TOKEN.slice(0, -2)}xy`, /does not know this key/); await b.join(await a.connect());
    hub.down = true; await a.solve(); await a.is('offline'); hub.down = false; await a.page.evaluate(() => dispatchEvent(new Event('online'))); await a.is('ok'); await b.go('/progress'); await b.sees('.results .head p', /^1 of/);
    hub.people.delete(TOKEN); await a.is('key'); await a.go('/progress/devices'); await a.sees('.line', /no longer takes the key/); hub.people.set(OTHER, 'learner'); await a.page.fill('#key', OTHER); await a.page.click('.steps .go'); await a.is('ok'); assert.equal(hub.gists.size, 2, 'the same gists as before');
    hub.gists.delete(hub.main.id); await a.sees('.line', /no longer on GitHub/); await a.page.click('[data-begin]'); await a.is('ok'); assert.ok(hub.main); await a.page.click('[data-leave]'); await a.page.waitForSelector('#key'); assert.equal(await a.page.evaluate(() => localStorage['quantdesk.sync']), undefined); assert.match(await a.say('.results .head p'), /^1 of/, 'the progress stays');
  });
});
