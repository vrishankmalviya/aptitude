---
title: CI/CD in interviews
about: The questions that are asked, a whole pipeline on a blank page, and a review with traps
minutes: 40
---
In interviews for developers near trading, CI/CD comes up in three forms: short questions on terms, "Design a pipeline for ...", and a file with mistakes in it. All three are here.

## Short answers

Say one sentence that answers the question, and then one that shows that you have done it.

**What is the difference between continuous delivery and continuous deployment?** With delivery, every good version is ready, and a person decides when it goes live. With deployment, it goes live by itself. For a trading system I would take delivery with an approval, and automatic deployment for internal tools.

**What do you do when a deployment goes wrong?** First put the old version back, then look for the cause. For that, the old image must still exist, and the database must still fit the old code. That is why I separate a migration from the code that needs it.

**How do you keep secrets safe in a pipeline?** Best of all, there are none: short-lived access through OIDC. Otherwise as a secret of the environment, only at the step that needs it, and never in a job that runs code from strangers.

**The pipeline takes 40 minutes. What do you do?** Measure first. Then run what is independent side by side, use a cache for packages and layers of the image, split the tests, and run the slowest ones only on main or at night.

**A test is red now and then. What do you do?** I do not repeat it blindly. I check whether the same commit gives both results, find the cause, most of the time waiting, order or time, and put it in quarantine with a date if it cannot be done today.

**Why build only once?** Because otherwise you test one thing and ship another. One image, named after the commit, goes through all the stages.

## Design a pipeline

Take the question apart in this order. It works for nearly every system:

1. **What starts it?** Pull request, push to main, tag, the clock.
2. **What must be checked, from cheap to expensive?** Style, types, unit tests, tests with a database, backtest.
3. **What is built, and what is it called?** One image, named after the commit.
4. **How does it get to production?** Staging, smoke test, approval, small steps.
5. **How does it get back?** Automatically, and tested.
6. **What can go wrong with the pipeline itself?** Secrets, rights, two at once, schedules that stop.

Then say what is special about **trading**: no deployments while the market is open, a way to switch a strategy off without a deployment, and a record of who approved what.

```ci run pull request / push to main, approved
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: "3.13"
          cache: pip
      - run: pip install -r requirements.txt
      - run: ruff check .
      - run: mypy app
      - run: pytest

  staging:
    if: github.event_name == 'push'
    needs: check
    environment: staging
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh staging "$GITHUB_SHA"
      - run: ./scripts/smoke.sh staging

  production:
    needs: staging
    environment: production
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
      - id: smoke
        run: ./scripts/smoke.sh production
      - if: failure() && steps.smoke.outcome == 'failure'
        run: ./scripts/rollback.sh production
```
```out
pull request: success in 1:52
  check: success, 0:00 to 1:52
    ok      actions/checkout@v7
    ok      actions/setup-python@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run ruff check .
            All checks passed!
    ok      Run mypy app
            Success: no issues found in 2 source files
    ok      Run pytest
            42 passed in 58.21s
  staging: skipped, its condition is false
  production: skipped, staging was skipped
push to main, approved: success in 2:56
  check: success, 0:00 to 1:52
    ok      actions/checkout@v7
    ok      actions/setup-python@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run ruff check .
            All checks passed!
    ok      Run mypy app
            Success: no issues found in 2 source files
    ok      Run pytest
            42 passed in 58.21s
  staging: success, 1:52 to 2:24
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh staging "$GITHUB_SHA"
            this commit is live on staging
    ok      Run ./scripts/smoke.sh staging
            GET https://staging.desk.example/health answered 200
  production: success, 2:24 to 2:56
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh production "$GITHUB_SHA"
            this commit is live on production
    ok      Run ./scripts/smoke.sh production
            GET https://production.desk.example/health answered 200
    skipped Run ./scripts/rollback.sh production
  live now: staging this commit, production this commit
```

If you can write this on a blank page and give a reason for every line, you are better prepared than most.

# Practice

## Say it in one line
easy | 5 | terms
kind: match
part: Short answers
labels: canary | rollback | artifact | smoke test | concurrency

```pairs
One quick question to the new version: are you alive? => smoke test | It finds wrong settings, not wrong logic
The new version gets 1% of the traffic first => canary | Few people see a mistake
Only one deployment at a time => concurrency | Otherwise the older one can win
The version before is live again => rollback | It needs the old image and a fitting database
The built file that all later stages use => artifact | Built once, never again
```

Which term is meant?

### Question
Which of the five words fits?

### Logic
1. Think about what each word is for, not how it is translated.
2. Smoke test and canary are often mixed up: the first one asks, the second one splits the traffic.

### Code
In the interview, always add an example from your own work to such a term. "We had that when ..." is worth more than the definition.

## Order of the checks
easy | 4 | pipeline
kind: order
part: Design a pipeline

A pull request for a trading service. In which order do you check, so that people learn quickly when something is wrong?

```steps
Style and unused imports (2 seconds)
Types (10 seconds)
Unit tests (1 minute)
Tests with a real database (4 minutes)
Backtest over three months (10 minutes)
```

### Question
Which check costs the least, and finds something often?

### Logic
1. Cheap ones first: most mistakes are found in seconds.
2. Expensive ones only when the cheap ones are green.

### Code
As separate jobs, the first three can also run side by side. The order then matters only for the expensive ones, with `needs`.

## The whole pipeline
hard | 25 | design
part: Design a pipeline

Write the pipeline from an empty file. It starts on pull requests and on pushes to `main`. `test`: checkout, install `requirements.txt`, `pytest`. `staging`: only for a push, after `test`, in the environment `staging`: checkout, deploy with `./scripts/deploy.sh staging "$GITHUB_SHA"`, `./scripts/smoke.sh staging`. `production`: after `staging`, in the environment `production`: checkout, deploy, `./scripts/smoke.sh production`, and `./scripts/rollback.sh production` if something failed. The token may only read. Deployments never overlap and are never stopped. The key `DEPLOY_KEY` belongs to the environments.

```ci given
production needs an approval
deploy.sh needs DEPLOY_KEY
deploy.sh takes 60 s
```
```ci tests
pull request: test == success
pull request: jobs == test
push to main: version on staging == this commit
push to main: production == waiting
push to main, approved: version on production == this commit
push to main, approved, pytest fails: version on staging == v1
push to main, approved, smoke.sh production fails: version on production == v1
push to main, approved, the new version is broken: version on production == v1
push to main, approved, another push after 20 s: version on production == the second commit
push to main, approved, another push after 20 s: first result == success
push to main, approved: token of production == contents: read
```

### Question
Write down the jobs first, and for each one: when does it run, what does it wait for, what does it need?

### Logic
1. `on` with `push` (only `main`) and `pull_request`.
2. `permissions: contents: read` at the top.
3. `concurrency` with a group and `cancel-in-progress: false`.
4. `staging` has `if: github.event_name == 'push'`. `production` follows from that: if staging is skipped, it is skipped as well.
5. The key only at the step that deploys.

### Code
```ci
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

concurrency:
  group: pipeline-${{ github.ref }}
  cancel-in-progress: false

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest

  staging:
    if: github.event_name == 'push'
    needs: test
    environment: staging
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh staging "$GITHUB_SHA"
        env:
          DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
      - run: ./scripts/smoke.sh staging

  production:
    needs: staging
    environment: production
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
        env:
          DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
      - run: ./scripts/smoke.sh production
      - if: failure()
        run: ./scripts/rollback.sh production
```
Do this exercise again in a week, without looking. It is the one that comes closest to a real interview.

## No deployments during trading
hard | 14 | time, conditions
part: Design a pipeline

Write `may_deploy(now, urgent)`. `now` is a `datetime` in UTC. Deployments are allowed Monday to Friday outside of 07:30 to 16:45 (the end does not count as trading any more), and not on Friday from 15:00 on. On weekends they are not allowed. If `urgent` is true, everything is allowed.

```py tests
may_deploy(datetime(2026, 3, 2, 6, 0), False) is True
may_deploy(datetime(2026, 3, 2, 7, 30), False) is False
may_deploy(datetime(2026, 3, 2, 16, 44), False) is False
may_deploy(datetime(2026, 3, 2, 16, 45), False) is True
may_deploy(datetime(2026, 3, 6, 18, 0), False) is False
may_deploy(datetime(2026, 3, 6, 6, 0), False) is True
may_deploy(datetime(2026, 3, 7, 6, 0), False) is False
may_deploy(datetime(2026, 3, 7, 6, 0), True) is True
```
```py now
from datetime import datetime, time

def may_deploy(now, urgent):
    ...
```

### Question
Which rules are independent of each other? Which one do you ask first?

### Logic
1. Urgent beats everything.
2. `weekday()` gives 0 for Monday and 6 for Sunday: from 5 on it is the weekend.
3. Friday is 4: from 15:00 on, no.
4. Otherwise: not between 07:30 and 16:45.

### Code
```py
from datetime import datetime, time

def may_deploy(now, urgent):
    if urgent:
        return True
    if now.weekday() >= 5:
        return False
    if now.weekday() == 4 and now.time() >= time(15):
        return False
    return not time(7, 30) <= now.time() < time(16, 45)
```
`now` comes in as a parameter, and the function does not look at the clock itself. That is why these tests give the same result on every day. In summer, the trading hours move by an hour in UTC: ask about it before you are asked.

## Review with five traps
hard | 12 | review
part: Design a pipeline

"What would you say in the review?" The file runs and is green. Write a better version with the same jobs: only for pushes to `main`. No failure may be hidden, `deploy` waits for `test`, the token may only read, nothing gets into the shell unprotected, and the key is only visible where it is needed.

```ci given
deploy.sh needs DEPLOY_KEY
```
```ci now
on: push

permissions: write-all

env:
  DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest || true

  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: echo "Deploying ${{ github.event.head_commit.message }}"
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
```ci tests
push to main: version on production == this commit
push to fees: runs == no
push to main, pytest fails: test == failure
push to main, pytest fails: version on production == v1
push to main: token of deploy == contents: read
push to main: token of test == contents: read
push to main: order == test > deploy
push to main: log of deploy has "Deploying " == yes
```

### Question
Go through it from top to bottom: when, with which rights, who sees the key, what may fail, who waits for whom?

### Logic
1. `on: push` without a branch deploys every branch.
2. `write-all` becomes `contents: read`.
3. The key moves from the top to the one step.
4. `|| true` goes away.
5. `deploy` gets `needs: test`.
6. The message of the commit comes in through a variable, because its author chooses it.

### Code
```ci
on:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest

  deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: echo "Deploying $MESSAGE"
        env:
          MESSAGE: ${{ github.event.head_commit.message }}
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
        env:
          DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
```
What you could also mention: `concurrency` against two deployments at once, a smoke test with a way back, an environment with an approval, and a time limit for each job.

## Everything is green, and it is still wrong
medium | 6 | review
kind: choice
part: Short answers

"All checks on this pull request are green. Can it be merged?" Which answer is the best one in an interview?

```choices
+ Green says that the checks found nothing. I look at what they do not cover | Then name one example
- Yes, that is what the checks are for | They only know the mistakes that somebody has thought of
- No, a person always has to run all tests by hand as well | That repeats what the machine has done already
- Only if at least 90% of the lines are covered | A covered line has been run, not checked
```

### Question
What does green prove, and what does it not prove?

### Logic
1. Green proves that the existing checks have passed.
2. It does not prove that the right things were checked.
3. An example: the backtest is green, but its costs are zero.

### Code
A sentence that is remembered: "Green is the beginning of the review, not its end."

## Who is allowed to press
medium | 5 | approval, audit
kind: choice
part: Short answers

At a bank, the auditors ask how you prevent one person alone from changing the trading system. What is the strongest answer?

```choices
+ Settings that demand a second person | Review for main, approval for production. They hold even if somebody changes the file
- A rule in the handbook that says so | Nobody notices if it is broken
- A step in the workflow that checks the name | Whoever may change the file can remove the step
- Only one person has access to production | Then this one person can do everything alone
```

### Question
Who could get around the rule, and would anybody notice?

### Logic
1. What stands in the file can be changed with a commit.
2. What stands in the settings can only be changed by administrators, and that is recorded.
3. Two different people are needed: one writes, another one approves.

### Code
Then show the proof: the list of runs says who approved which commit and when. Auditors like it when evidence comes about by itself and nobody has to keep a list.
