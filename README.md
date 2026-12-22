# Aptitude

Mental maths practice in the browser. 35 topics in five levels, from two-digit sums to cube roots and compound interest.

- Answers are typed, never multiple choice.
- A wrong answer only says "Wrong". After three wrong tries the app shows the answer and how to work it out quickly.
- The trick for each topic is behind the **i** button. Press anywhere to close it.
- 8 of 10 right on the first try passes a topic.
- Scores are saved in the browser.

## Hosting on GitHub Pages

It is a static site with no build step. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, pick the branch and `/ (root)`, and save.

## Working on it

Open `index.html` in a browser. To check the maths:

    node --test tests/*.test.js

Topics live in `js/topics.js`. Each one has a trick with an example, a target time and a `make()` that returns a question, its answer and its steps.
