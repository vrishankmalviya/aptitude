# Poetry Path

Learn 5 English words a day, then write poems with them. A static web app with no server, no account and no AI: every check is rule-based and gives the same result for the same text.

- **English:** daily words with Hindi meanings and audio, sentence checks, a mistake log, spaced review and a Sunday quiz.
- **Poems:** six lessons, and an editor with rhyme, syllable, weak word and grammar checks. Opens after 100 learned words or 21 completed days, or in Settings.

All data stays in the browser (IndexedDB). Settings can save it to a file and restore it.

## Put it online

1. Create a repository named `poetry-path` with the contents of this folder at its root. The name matters: it is the `base` in `vite.config.ts`.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main`. `deploy.yml` runs the tests, builds the site and publishes it at `https://<username>.github.io/poetry-path/`.

The workflows do not run while this folder is inside another repository.

On Android, open the site in Chrome and choose **Add to Home screen**. On iPhone, open it in Safari, tap **Share**, then **Add to Home Screen**. iPhone keeps separate data for Safari and the Home Screen app, so use one of them.

## Commands

| Command | Does |
| --- | --- |
| `pnpm install` | Install dependencies |
| `pnpm dev` | Start the local server |
| `pnpm build` / `pnpm preview` | Build into `dist/` / serve the build |
| `pnpm lint`, `pnpm typecheck` | Check the code |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | Browser tests (once: `pnpm exec playwright install chromium`) |
| `pnpm data:cmudict` | Make `public/data/cmudict.json` again |

## Where things are

- `public/data/`: words, grammar rules, LanguageTool rule map, lessons, rhyme dictionary. After changing a seed file, raise `seedVersion` in `src/shared/config.ts`. Progress is kept.
- `src/engine/`: the logic (daily set, review, quiz, checks, rhymes, poems). `src/services/`: LanguageTool, Datamuse, speech, backup, calendar. `src/db/`: database and seed loader. `src/app/`: screens.

## How some rules work

- **Learned** means a word passed 2 reviews. Reviews still go on until the 30-day step.
- **Your words** in the poem tools are all the words you have met, so they help from the first day.
- A sentence counts for the day when it contains the word. Mistakes in it do not stop the day.
- On Sunday the quiz replaces new words. If you had no words that week, you get new words instead.
- A poem is sent to LanguageTool in one request, not line by line, because the free server limits requests.
- **Ignore this** on a spelling mistake ignores that word only.

## Outside services

Only the text being checked goes to LanguageTool. Datamuse gets one word, and only when the offline dictionary does not have it. In some browsers, listening to your voice uses the browser maker's own online service.

Rhymes and syllables come from the [CMU Pronouncing Dictionary](http://www.speech.cs.cmu.edu/cgi-bin/cmudict). Fonts: Tiro Devanagari Hindi and Mukta (SIL Open Font License).
