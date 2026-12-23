import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** 2027-01-04 is a Monday. */
const MONDAY = '2027-01-04T09:00:00+05:30';

/** A fake LanguageTool that knows one mistake. */
async function mockLanguageTool(page: Page) {
  await page.route('https://api.languagetool.org/**', async (route) => {
    const text = new URLSearchParams(route.request().postData() ?? '').get('text') ?? '';
    const at = text.indexOf('grammer');
    const matches = at < 0 ? [] : [{ message: 'Spelling', offset: at, length: 7, replacements: [{ value: 'grammar' }], rule: { id: 'MORFOLOGIK_RULE_EN_GB' } }];
    await route.fulfill({ json: { matches }, headers: { 'access-control-allow-origin': '*' } });
  });
}

async function setup(page: Page, at = MONDAY) {
  await page.clock.setFixedTime(new Date(at));
  await mockLanguageTool(page);
  await page.goto('#/today');
  await page.getByLabel('Your name').fill('Asha');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('Hello, Asha')).toBeVisible();
}

const sentences = { serene: 'The garden is serene.', gentle: 'He is a gentle man.', whisper: 'They whisper in class.', linger: 'We lingered at the gate.', glimmer: 'I see a glimmer.' };

async function finishDay(page: Page) {
  await page.goto('#/learn');
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'I said it 3 times' }).click();
  for (const [i, text] of Object.values(sentences).entries()) {
    await page.getByLabel(/Write one sentence/).fill(text);
    await page.getByRole('button', { name: 'Check my sentence' }).click();
    await page.getByRole('button', { name: 'My use matches' }).click();
    await page.getByRole('button', { name: i < 4 ? 'Next word' : 'Finish' }).click();
  }
  await expect(page.getByText('Day complete. Well done, Asha')).toBeVisible();
}

test('a full first day: 5 words, 5 checked sentences, streak of 1', async ({ page }) => {
  await setup(page);
  await expect(page.getByRole('list', { name: 'Today’s words' }).getByRole('link')).toHaveText(['serene', 'gentle', 'whisper', 'linger', 'glimmer']);
  await finishDay(page);
  await expect(page.getByText('1 day streak')).toBeVisible();
});

test('a mistake shows its rule in English and Hindi, and goes to My mistakes', async ({ page }) => {
  await setup(page);
  await page.goto('#/write');
  await page.getByLabel(/Write one sentence/).fill('I want learn grammer');
  await page.getByRole('button', { name: 'Check my sentence' }).click();
  await expect(page.getByText('The word “serene” is not in your sentence.')).toBeVisible();
  await expect(page.getByText('Grammar ends in -ar, not -er.')).toBeVisible();
  await expect(page.getByText('शब्द का अंत -ar से होता है।')).toBeVisible();
  await page.goto('#/mistakes');
  await page.getByRole('link', { name: /Grammar ends in -ar/ }).click();
  await expect(page.getByRole('heading', { name: 'Practice' })).toBeVisible();
});

test('review the next day, and the quiz on Sunday', async ({ page }) => {
  await setup(page);
  await finishDay(page);
  await page.clock.setFixedTime(new Date('2027-01-05T09:00:00+05:30'));
  await page.reload();
  await page.getByRole('link', { name: /Review old words/ }).click();
  for (let i = 0; i < 5; i++) {
    await page.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
    await page.getByRole('button', { name: /Next|See result/ }).click();
  }
  await expect(page.getByRole('heading', { name: 'Review done' })).toBeVisible();

  await page.clock.setFixedTime(new Date('2027-01-10T09:00:00+05:30'));
  await page.goto('#/today');
  await page.reload();
  await expect(page.getByText('It is Sunday.')).toBeVisible();
  await page.goto('#/quiz');
  for (let i = 0; i < 18; i++) {
    await expect(page.getByText(`${i + 1} of 18`)).toBeVisible();
    await page.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
    await page.getByRole('button', { name: /^(Next|See my score)$/ }).click();
  }
  await expect(page.getByRole('heading', { name: 'Quiz result' })).toBeVisible();
});

test('AC-03, AC-15, AC-23: after one visit the app works offline, also from a deep link', async ({ page, context }) => {
  await setup(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto('#/learn');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'serene' })).toBeVisible();
  await page.goto('#/settings');
  await page.getByLabel('Unlock poems now').check();
  await page.goto('#/poems');
  await page.getByRole('button', { name: 'Empty page' }).click();
  await page.getByPlaceholder(/Type a word/).fill('night');
  await expect(page.getByText(/light, /)).toBeVisible();
});

test('poems: check, new version, compare', async ({ page }) => {
  await setup(page);
  await page.goto('#/settings');
  await page.getByLabel('Unlock poems now').check();
  await page.goto('#/poems');
  await page.getByRole('button', { name: 'Write about this' }).click();
  const box = page.getByLabel('Your poem');
  await box.fill('The morning sun is soft and gold,\nIt warms the hands that felt the cold.\nA sparrow sings outside my door,\nAs if it’s never sung before.');
  await page.getByRole('button', { name: 'Check poem' }).click();
  await expect(page.getByRole('heading', { name: 'Version 1' })).toBeVisible();
  await expect(page.getByText('AABB', { exact: true })).toBeVisible();
  await box.fill('A very nice sun\nA serene lake');
  await page.getByRole('button', { name: 'Check poem' }).click();
  await expect(page.getByRole('heading', { name: 'Version 2' })).toBeVisible();
  await expect(page.getByText(/Line 1: nice · try serene, gentle/)).toBeVisible();
  await page.getByRole('link', { name: 'Compare versions' }).click();
  await expect(page.getByText('AABB', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Right version')).toHaveValue('1');
  // The draft was saved by itself.
  await page.goto('#/poems');
  await page.reload();
  await page.getByRole('link', { name: /A very nice sun/ }).click();
  await expect(page.getByLabel('Your poem')).toHaveValue('A very nice sun\nA serene lake');
});

test('six lessons can be finished in order', async ({ page }) => {
  await setup(page);
  await page.goto('#/settings');
  await page.getByLabel('Unlock poems now').check();
  await page.goto('#/poems/lessons/lesson-2');
  await expect(page.getByText('Finish the lesson before this one first.')).toBeVisible();
  await page.goto('#/poems/lessons/lesson-1');
  const check = page.getByRole('button', { name: 'Check', exact: true });
  await check.click();
  await expect(page.getByText('You have 1 line. Make 3.')).toBeVisible();
  await page.getByLabel('Your answer').fill('The rain came softly in the night\nand washed the dust\nfrom every leaf');
  await check.click();
  await page.getByRole('link', { name: 'Next lesson: Stanza' }).click();
  await page.getByRole('button', { name: 'Start stanza 2 after line 4' }).click();
  await check.click();
  await page.getByRole('link', { name: 'Next lesson: Rhyme' }).click();
  await page.getByRole('button', { name: 'light', exact: true }).click();
  await check.click();
  await page.getByRole('link', { name: 'Next lesson: Rhythm' }).click();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Tap', exact: true }).click();
  await check.click();
  await page.getByRole('link', { name: 'Next lesson: Imagery' }).click();
  await page.getByLabel('Your answer').fill('My tea went cold beside the phone');
  await check.click();
  await page.getByRole('link', { name: 'Next lesson: Steps to write' }).click();
  // The last two lessons both have an answer box, so wait for the new one.
  await expect(page.getByRole('heading', { name: 'Steps to write', level: 1 })).toBeVisible();
  await page.getByLabel('Your answer').fill('one\ntwo\nthree\nfour');
  await check.click();
  await page.getByRole('button', { name: 'Open it in the poem editor' }).click();
  await expect(page.getByLabel('Your poem')).toHaveValue('one\ntwo\nthree\nfour');
});

test('AC-20, AC-21: backup, restore in a fresh browser, and the calendar file', async ({ page, browser }) => {
  await setup(page);
  await page.goto('#/learn');
  await page.getByRole('button', { name: 'I said it 3 times' }).click();
  await page.goto('#/settings');
  const [ics] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /daily reminder/ }).click()]);
  expect(await readFile(await ics.path(), 'utf8')).toContain('RRULE:FREQ=DAILY');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup file' }).click()]);
  expect(file.suggestedFilename()).toBe('poetry-path-backup-2027-01-04.json');

  const fresh = await (await browser.newContext({ baseURL: 'http://localhost:4173/aptitude/english/' })).newPage();
  await fresh.clock.setFixedTime(new Date(MONDAY));
  await fresh.goto('#/today');
  await fresh.getByRole('button', { name: 'Start' }).click();
  await fresh.goto('#/settings');
  await fresh.getByLabel('Restore from a file').setInputFiles(await file.path());
  await fresh.getByRole('button', { name: 'Replace my data' }).click();
  await expect(fresh.getByText('Restored 5 words and 0 poems.')).toBeVisible();
  await fresh.goto('#/today');
  await expect(fresh.getByText('Hello, Asha')).toBeVisible();
  await expect(fresh.getByText('1 of 5 said aloud')).toBeVisible();
});

test('sync: two devices show the same progress and the same poem', async ({ page, browser }) => {
  test.slow();
  // A fake GitHub that both devices share.
  let content = '', rev = 0;
  const github = async (p: Page) => {
    await p.route('https://api.github.com/**', async (route) => {
      const req = route.request(), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'etag' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (req.headers().authorization !== 'Bearer ghp_test') return route.fulfill({ status: 401, json: {}, headers });
      const body = req.postDataJSON();
      if (body) { content = body.files['poetry-path-sync.json'].content; rev++; }
      const gist = { id: 'g1', created_at: '2027-01-01T00:00:00Z', files: { 'poetry-path-sync.json': { content } } };
      if (new URL(req.url()).pathname === '/gists' && req.method() === 'GET') return route.fulfill({ json: content ? [gist] : [], headers });
      if (req.headers()['if-none-match'] === `"${rev}"`) return route.fulfill({ status: 304, headers });
      return route.fulfill({ json: gist, headers: { ...headers, etag: `"${rev}"` } });
    });
  };
  await github(page);
  await setup(page);
  await page.goto('#/learn');
  await page.getByRole('button', { name: 'I said it 3 times' }).click();
  await page.goto('#/settings');
  await page.getByLabel('Unlock poems now').check();
  await page.getByLabel('GitHub key').fill('wrong');
  await page.getByRole('button', { name: 'Connect this device' }).click();
  await expect(page.getByText('GitHub did not accept this key.')).toBeVisible();
  await page.getByLabel('GitHub key').fill('ghp_test');
  await page.getByRole('button', { name: 'Connect this device' }).click();
  await expect(page.getByText('Sync is on.')).toBeVisible();

  const other = await (await browser.newContext({ baseURL: 'http://localhost:4173/aptitude/english/', serviceWorkers: 'block' })).newPage();
  await other.clock.setFixedTime(new Date(MONDAY));
  await github(other);
  await other.goto('#/today');
  await other.getByText('I already use Poetry Path on another device').click();
  await other.getByLabel('GitHub key').fill('ghp_test');
  await other.getByRole('button', { name: 'Connect this device' }).click();
  await expect(other.getByText('Hello, Asha')).toBeVisible();
  await expect(other.getByText('1 of 5 said aloud')).toBeVisible();

  // A poem started on one device opens on the other, and new words appear while it is open.
  await page.goto('#/poems');
  await page.getByRole('button', { name: 'Empty page' }).click();
  await page.getByLabel('Your poem').fill('The rain is late');
  await other.goto('#/poems');
  await other.getByRole('link', { name: /The rain is late/ }).click({ timeout: 25_000 });
  await other.getByLabel('Your poem').fill('The rain is late\nand so am I');
  await expect(page.getByLabel('Your poem')).toHaveValue('The rain is late\nand so am I', { timeout: 25_000 });
});

test('add a correction with a new rule', async ({ page }) => {
  await setup(page);
  await page.goto('#/mistakes/add');
  await page.getByLabel('What I wrote').fill('good in maths');
  await page.getByLabel('Correct version').fill('good at maths');
  await page.getByRole('combobox', { name: 'Rule' }).selectOption('new');
  await page.getByLabel('Name of the new rule').fill('Good at');
  await page.getByLabel(/one short sentence/).fill('Say “good at”.');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: /Good at/ }).click();
  await page.getByRole('button', { name: 'good at maths' }).click();
  await expect(page.getByText('1 of 1 right')).toBeVisible();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`every screen is accessible and fits the screen (${colorScheme})`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme });
    await page.clock.setFixedTime(new Date(MONDAY));
    await mockLanguageTool(page);
    const audit = async (name: string) => {
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} does not scroll sideways`).toBeLessThanOrEqual(0);
    };
    await page.goto('#/today');
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
    await audit('setup');
    await page.getByText('I already use Poetry Path').click();
    await audit('setup with sync');
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('list', { name: 'Today’s words' })).toBeVisible();
    for (const path of ['today', 'learn', 'write', 'review', 'quiz', 'words', 'words/serene', 'mistakes', 'mistakes/add', 'mistakes/a-an', 'progress', 'settings', 'poems']) {
      await page.goto(`#/${path}`);
      await page.locator('main h1').waitFor();
      await audit(path);
    }
    await page.goto('#/settings');
    await page.getByLabel('Unlock poems now').check();
    for (const path of ['poems', 'poems/lessons', 'poems/lessons/lesson-1']) {
      await page.goto(`#/${path}`);
      await page.locator('main h1').waitFor();
      await audit(path);
    }
    await page.goto('#/poems');
    await page.getByRole('button', { name: 'Empty page' }).click();
    await page.getByLabel('Your poem').fill('A nice grammer sun\nwhispers');
    await page.getByRole('button', { name: 'Check poem' }).click();
    await expect(page.getByRole('heading', { name: 'Version 1' })).toBeVisible();
    await audit('editor');
  });
}
