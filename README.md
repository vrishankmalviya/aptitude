# Aptitude

The home screen has three subjects:

- **Math** (this folder): mental maths, aptitude and finance.
- **English** (`english/`): Poetry Path, made from the source in [`poetry-path/`](poetry-path/README.md). Do not edit `english/` by hand.
- **Quant** (`quant/`): Python, SQL, T-SQL and C++ on the way to a job as a quant developer, and a course that turns a website for one person into one for many users. It has [its own README](quant/README.md). It is still being made, so the home screen shows only its name, and the tab "Code" in Math opens it. To open it from the home screen, change its `div` in `homePage` in `js/app.js` to a link.

Each subject keeps its progress under its own name in the browser. The site installs as one app and opens without internet after one visit.

## Math

Mental maths and aptitude practice in the browser. 126 topics in three tracks, taken in order:

1. **Calculate**: sums, shortcuts, fractions, roots, percentages
2. **Aptitude**: number system, ratio, profit and loss, time and work, speed, algebra, probability, shapes, reasoning
3. **Finance**: margins, EBITDA, ROE, valuation

There are also times tables from 1 to 19 and a Learn tab with formulas and worked examples.

- Answers are typed, never multiple choice.
- A wrong answer only says "Wrong". After three wrong tries the app shows the answer and how to work it out quickly.
- The trick for each topic is behind the **i** button. Press anywhere to close it.
- 8 of 10 right on the first try passes a topic.
- Scores are saved in the browser. They can be the same on all your devices: see below.

## Hosting on GitHub Pages

It is a static site with no build step. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, pick the branch and `/ (root)`, and save.

## Sync between devices

Press **Use on all my devices** at the bottom of a practice page, make a GitHub key with only the `gist` scope, and paste it. Do the same on each device with the same GitHub account.

- Scores go into one secret Gist in your account. It is not listed, but anyone who has its link can read it. The key stays in the browser.
- Each topic keeps the best score from any device. It works offline and joins the scores later.
- **Clear my scores** clears them on every connected device.

The code is in `js/sync.js`.

## Working on it

Open `index.html` in a browser. Quant desk needs a small web server, see its README. To check the maths:

    node --test tests/*.test.js

Topics live in `js/topics.js`, `js/percent.js`, `js/aptitude.js` and `js/finance.js`. The guide is in `js/guide.js`. Each topic has a trick with an example, a target time and a `make()` that returns a question, its answer and its steps.

## Poetry Path

`poetry-path/` is a separate app for learning English words and writing poems. See its [README](poetry-path/README.md).
