# Aptitude

Two apps that share one site:

- **Aptitude** (this folder): mental maths and aptitude practice
- **Quant desk** (the folder `quant/`, the tab "Code"): Python, SQL, T-SQL and C++ on the way to a job as a quant developer. It has [its own README](quant/README.md).

## Aptitude

Practice in the browser. 126 topics in three tracks, taken in order:

1. **Calculate**: sums, shortcuts, fractions, roots, percentages
2. **Aptitude**: number system, ratio, profit and loss, time and work, speed, algebra, probability, shapes, reasoning
3. **Finance**: margins, EBITDA, ROE, valuation

There are also times tables from 1 to 19 and a Learn tab with formulas and worked examples.

- Answers are typed, never multiple choice.
- A wrong answer only says "Wrong". After three wrong tries the app shows the answer and how to work it out quickly.
- The trick for each topic is behind the **i** button. Press anywhere to close it.
- 8 of 10 right on the first try passes a topic.
- Scores are saved in the browser.

## Hosting on GitHub Pages

It is a static site with no build step. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, pick the branch and `/ (root)`, and save.

## Working on it

Open `index.html` in a browser. Quant desk needs a small web server, see its README. To check the maths:

    node --test tests/*.test.js

Topics live in `js/topics.js`, `js/percent.js`, `js/aptitude.js` and `js/finance.js`. The guide is in `js/guide.js`. Each topic has a trick with an example, a target time and a `make()` that returns a question, its answer and its steps.
