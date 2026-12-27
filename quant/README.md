# Quant desk

Learn Python, SQL, T-SQL, C++, C#, object-oriented programming, DSA, git and CI/CD on trading examples, and train until you can pass a coding round for quant developers. A second course teaches backends from zero to advanced, and a third turns a website for one person into one for many users. Everything runs in the browser: you write code, press **Check**, and it is run and tested on your own device.

## What is in it

| Page | What it does |
|---|---|
| Today | One question per language, new every day. Below it the next lesson, and the questions you needed help with. They come back after 2, 5 and 12 days, until you solve them alone |
| Learn | 156 lessons with 1142 questions, as one route in 18 stages or by subject. C++, C# and OOP start from zero. Every example can be run and changed, and each stage has a button for a mixed set |
| Backend | From zero to advanced: 27 lessons with 253 questions of its own on HTTP, REST, FastAPI, databases, security, background work, speed and running a service. It shares nine lessons with Multi-user |
| Multi-user | From one user to many: 22 lessons with 218 questions on backends, signing in, roles, whose row is it, tables, FastAPI, live updates, the admin panel, attacks and going live |
| DSA | Data structures and algorithms on trading examples: 24 lessons with 238 questions, from "what is an algorithm" to graphs and streams, answers in Python, C++ or C# |
| Practice | All questions, filtered by language, level and topic, or a mixed set in random order |
| Logic | 12 modules for "I understand the code, but I cannot start it": from words to steps, windows, stacks, search, recursion, dynamic programming, graphs |
| Mock | Twelve kinds of timed rounds without help, with a review at the end |
| Progress | What you solve alone, by language and level, the topics where you needed help, your other devices and the backups |

Thirteen subjects: Python (16 modules), SQL (14), T-SQL (11), C++ (21), C# (18), object-oriented programming in Python, C++ and C# (13), git (16), CI/CD (16: from the first workflow to safe releases, attacks and interview questions), DSA (a tab of its own), logic (12), systems (7: races, locks, memory, profiling, recovery, clocks, reviewing AI code), backtest checks (6: point in time, costs, leaks, survivorship, overfitting, an audit) and reliability around AI (6: data contracts, monitoring, drift, kill switches, wrapping a model, releases).

The solution to a question is hidden. Help opens in steps: **Explain the question**, then **Explain the logic**, and only after that **Show the code**. If you used the logic or the code, the question counts as "with help" and comes back.

SQL and T-SQL queries are only checked, never saved: the page says whether a query is right, and when you reload it the editor is empty again. Python, C++, C#, git and CI/CD answers are kept.

## The same progress on every device

Without any setup, progress stays in the browser you use. An update of the app never touches it:

- Every save first merges what is stored, so an old tab or a page behind the Back button cannot write over newer progress.
- A second copy is kept in the database of the browser. When the first one is missing or damaged, the page puts it back by itself. **Progress**, **Copies in this browser** has one more for each day.
- A page that has been open for a while says when there is a newer version, and loading it keeps everything.
- `tests/published.txt` lists every question and lesson that was ever published. A test fails when one of them disappears, because progress is kept under that name. `PUBLISH=1 node --test tests/content.test.mjs` adds the new ones.

Another browser, or the one inside a chat app, has a storage of its own and starts empty. To have it on all your devices, open **Progress**, **All your devices**:

1. **Open GitHub** leads to a page that makes a key. It is filled in already, and the key can only write gists. Press Generate token and copy the key.
2. Paste it into the app and press **Connect**.
3. For the next device, press **Add a device** and point the camera of your phone at the code. For a computer, copy the code and paste it there.

From then on every device shows what the others did, usually within five seconds: solved questions, lessons you read, Python, C++, C#, git and CI/CD answers as you type them, plans, the questions of the day, and a mock round that is still running. A device without a connection keeps its changes and sends them later. When two devices changed something while they were apart, both keep their work: only for the same answer to the same question the newer one counts.

The first time you use the app on a day it makes a backup of everything. **Backups** lists them, and **Go back to this** brings one back on all devices. **Save a copy** still gives you a file.

Your progress is stored in two secret gists of your own GitHub account. A secret gist is not listed anywhere, but whoever has its address can read it. The key stays in the browser, and the code for the next device contains it, so treat that code like a password. SQL and T-SQL queries are never saved anywhere.

## How the languages run

| | Runs as | Good to know |
|---|---|---|
| Python | Python 3.14 with numpy, pandas and FastAPI ([Pyodide](https://pyodide.org)) | Threads cannot start in a page. Those examples show recorded output. There is no network either, so FastAPI's test client plays the browser |
| SQL | PostgreSQL 19 ([PGlite](https://pglite.dev)) | The real database, in memory |
| T-SQL | An own T-SQL engine on top of the same database | Its results were compared with SQL Server 2022, see below. It covers what the lessons use, not every command |
| C++ | Clang 22 with C++23 ([YoWASP](https://yowasp.org)) | 32-bit addresses, no threads, and undefined behaviour is reported. Not a place to measure nanoseconds |
| C# | C# 14 on .NET 10: Microsoft's own compiler and runtime, built for the browser | It runs on one thread. `Task.Run`, `await` and channels work, `new Thread` does not, and those examples show recorded output |
| Git | An own version of git, written for this page | Commands go into the editor and run in a repository that exists only in the page. Its output was compared with git 2.43 |
| CI/CD | Workflow files for GitHub Actions, read by GitHub's own parser and played by a simulator written for this page | It shows which jobs start, what fails, how long it takes and what goes live. Nothing leaves the page. Tools such as pytest and docker are only pretended, and the steps run in a small bash that was compared with the real one |

The page needs a browser from the middle of 2024 or newer: Chrome 123, Firefox 120, Safari 17.5. It was tested in Chromium.

The first run of a language downloads it: Python and its packages from jsDelivr, SQL and C++ from jsDelivr, unpkg or the npm registry, whichever delivers. C# (about 8 MB), git and CI/CD come with the page. After that it is kept on the device, and lessons you have opened work without internet.

## How a query is checked

Your query and the model answer run on the same tables, and the results are compared. This happens twice: on the rows you see, and on hidden rows with values that sit exactly on a limit, ties, gaps and missing partners, stored in another order. So a query that is right by luck does not pass. That includes a missing `ORDER BY`, or one that leaves open which of two rows comes first. Names of columns and the way a query is written do not matter.

## Working on it

There is no build step. The page needs a web server, because browsers do not load modules from plain files. In the folder above this one:

    python3 -m http.server 8000

Then open <http://localhost:8000/quant/>.

The tests need Node 22 or newer:

    npm install
    npx playwright install chromium
    npm run check              # runs every example and every solution
    npm run check -- sql/      # only the files whose path contains sql/
    npm test                   # content rules, T-SQL against SQL Server, sync, the app in a browser

`npm run check` makes sure that each solution passes its own tests, that an empty answer and each planted bug fail them, and that each printed output in a lesson is what the code really prints. It keeps what it has already checked in `node_modules/.cache`. `--fresh` runs everything again, `--write` updates the outputs in the lessons.

When [actionlint](https://github.com/rhysd/actionlint) is installed (or `ACTIONLINT` holds its path), `npm run check` also lets it read every workflow. `vendor/editor.js` and `vendor/ci.js` are built by `tools/build-editor.mjs` and `tools/build-ci.mjs`.

`node tools/mutants.mjs` measures how well wrong queries are noticed. It plants typical mistakes in every SQL and T-SQL answer, one at a time, and lists those that still count as right. Of 1,410 it finds 1,242 to be wrong. Most of the others change nothing, for example a `LEFT JOIN` where every row has a partner.

The sync is in three files. `js/merge.js` says what is kept and how the states of two devices become one, `js/store.js` keeps the state of this device, and `js/sync.js` talks to GitHub. A device writes only files of its own, so two devices never overwrite each other. The tests let three simulated devices with wrong clocks and a bad connection work at random, and check that all end up the same and that nothing is missing. `tests/github.mjs` stands in for GitHub there. If you add something to what is kept, raise `VERSION` in `js/merge.js`: a device with an older version of the app then asks for a reload instead of dropping what it does not know.

`tests/tsql/sqlserver-2022.json` holds the answers of a real SQL Server 2022 to 364 small scripts. `npm test` compares the T-SQL engine of the page with them.

## Adding a question

Lessons are text files in `content/`. After the lesson comes the line `# Practice`, then one block per question:

    ## Total of the buys
    easy | 5 | lists, sums

    Write `bought(trades)`, which adds up the quantities of all trades with side `"B"`.

    ```py tests
    bought([("B", 100), ("S", 40), ("B", 10)]) == 110
    bought([]) == 0
    ```

    ### Question
    What it means, with one example by hand.

    ### Logic
    1. The steps in words, without code.

    ### Code
    ```py
    def bought(trades):
        return sum(qty for side, qty in trades if side == "B")
    ```

An example that exists in several languages is written as run blocks directly below each other, where the second and third say `run same`, for example ` ```cs run same `. The page shows one of them with buttons for the languages and remembers the choice.

The editor is empty at the start, so the question has to say every name that the tests use. Blocks before the tests show what belongs to it: `py given` is code that runs before the answer (data, imports, helpers), `py after` runs after it, `py head` shows a signature, and `py now` shows the present code of a question that asks for a better version. It is only read, and not run.

A workflow is written in `ci` blocks. ` ```ci run push to main / pull request ` plays it for these two events. Its tests are lines such as `push to main, pytest fails: deploy == skipped`, and `ci given` changes the project, for example `production needs an approval` or `deploy.sh needs DEPLOY_KEY`. The top of `js/run/ci.js` and `js/ci/project.js` say what else is understood.

Below the line with level, minutes and topics there can be more settings, for example `order: qty` (only this column decides the order, so ties may come in any order), `kind: bug`, `kind: trace`, `kind: number`, `kind: order`, `kind: interleave`, `kind: choice`, `kind: match`, `kind: word` or `tables: orders, fills`. With `part: Name of a heading` a question belongs to that part of the lesson, and the lesson leads to it there. A block `sql hidden` or `tsql hidden` adds a case to the hidden rows. The existing files show each kind. Afterwards run `npm run check` and `npm run index`, which updates `content/index.json`.

## Licences

The editor, the fonts, some Python packages the C++ runtime and .NET in `vendor/` come from other people. Their licences are in `vendor/LICENSES.txt`, `vendor/cpp/LICENSE-LLVM.txt` and `vendor/cs/`.
