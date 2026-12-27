---
title: Deploying
about: Staging and production, approvals, and why two deployments must never overlap
minutes: 30
---
Everything so far was checking. Now something in the world changes: a new version goes live. From here on, a mistake costs money and not only time.

## From staging to production

**Staging** is a copy of production in which nobody trades. A new version goes there first. If it is well there, the same version goes to production.

```ci run push to main / push to main, pytest fails
on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest

  staging:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh staging "$GITHUB_SHA"
      - run: ./scripts/smoke.sh staging

  production:
    needs: staging
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
```out
push to main: success in 2:36
  test: success, 0:00 to 1:37
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
  staging: success, 1:37 to 2:09
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh staging "$GITHUB_SHA"
            this commit is live on staging
    ok      Run ./scripts/smoke.sh staging
            GET https://staging.desk.example/health answered 200
  production: success, 2:09 to 2:36
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh production "$GITHUB_SHA"
            this commit is live on production
  live now: staging this commit, production this commit
push to main, pytest fails: failure in 1:07
  test: failure, 0:00 to 1:07
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    failed  Run pytest
            FAILED tests/test_fees.py::test_round_trip - assert 2.4 == 2.5
            1 failed, 41 passed in 29.10s
            Error: Process completed with exit code 1.
  staging: skipped, test was not successful
  production: skipped, staging was skipped
```

`smoke.sh` is a **smoke test**: a single question to the running version, "Are you alive?" The name comes from electronics: switch it on and see whether smoke comes out. It finds what no test before could find: a wrong setting, a missing password, a port that is taken.

## A person says yes

An **environment** is a named place in the settings of the repository. A job says that it works there:

```ci
production:
  environment: production
```

With this one line, three things become possible:

1. **Approval.** The job waits until one of the named people has pressed the button.
2. **Only from certain branches.** A workflow on somebody's branch does not get in.
3. **Secrets of its own.** The key for production exists only for jobs in this environment. A job without this line gets nothing.

```ci given
production needs an approval
```
```ci run push to main / push to main, approved
on:
  push:
    branches: [main]

jobs:
  staging:
    environment: staging
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh staging "$GITHUB_SHA"

  production:
    needs: staging
    environment: production
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
```out
push to main: waiting in 0:27
  staging: success, 0:00 to 0:27
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh staging "$GITHUB_SHA"
            this commit is live on staging
  production: waiting, production waits for an approval
  live now: staging this commit, production v1
push to main, approved: success in 0:54
  staging: success, 0:00 to 0:27
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh staging "$GITHUB_SHA"
            this commit is live on staging
  production: success, 0:27 to 0:54
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh production "$GITHUB_SHA"
            this commit is live on production
  live now: staging this commit, production this commit
```
```out
```

The button is only worth something if the person can decide something. So the run should show what is coming: which changes, what the tests said, how staging is doing. And a second person should press it, not the one who wrote the change. In trading this rule has a name: the **four eyes principle**.

## Never two at once

Two people merge within a minute. Two runs start, and both deploy. What if the first one is slower at the end? Then the **older** version is live, although everything is green.

`concurrency` puts runs into a group. Only one of a group works at a time:

```ci run push to main, another push after 10 s
on:
  push:
    branches: [main]

concurrency:
  group: production
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
```out
push to main, another push after 10 s, run 1: success in 0:27
  deploy: success, 0:00 to 0:27
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh production "$GITHUB_SHA"
            the first commit is live on production
push to main, another push after 10 s, run 2: success in 0:27
  deploy: success, 0:00 to 0:27
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh production "$GITHUB_SHA"
            the second commit is live on production
  live now: staging v1, production the second commit
```

| `cancel-in-progress` | Meaning | Good for |
|---|---|---|
| `false` | The new run waits | Deployments. Stopping in the middle would leave half a version |
| `true` | The old run is stopped | Tests of a branch. Nobody needs the result of the old commit |

For tests the group should contain the branch, `group: tests-${{ github.ref }}`. Otherwise Mia's push stops Ben's tests.

# Practice

## The whole way
medium | 12 | deploy, needs
part: From staging to production

Write a workflow for pushes to `main` with three jobs, one after the other. `test`: checkout, install `requirements.txt`, `pytest`. `staging`: checkout, `./scripts/deploy.sh staging "$GITHUB_SHA"`, `./scripts/smoke.sh staging`. `production`: checkout, `./scripts/deploy.sh production "$GITHUB_SHA"`.

```ci tests
push to main: order == test > staging > production
push to main: version on production == this commit
push to main, pytest fails: version on staging == v1
push to main, the new version is broken: version on staging == this commit
push to main, the new version is broken: version on production == v1
```

### Question
What must have happened before each step may start?

### Logic
1. `staging` needs `test`, `production` needs `staging`.
2. If the smoke test fails, the job `staging` fails.
3. Then `production` is skipped on its own.

### Code
```ci
on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest

  staging:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh staging "$GITHUB_SHA"
      - run: ./scripts/smoke.sh staging

  production:
    needs: staging
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
Look at the last two checks: the broken version reached staging and stopped there. That is what staging is for.

## Live before the test was done
medium | 6 | needs
kind: bug
part: From staging to production

Production got a version although its tests failed. Click the line that allows it, then repair it.

```ci buggy
on:
  push:
    branches: [main]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install ruff
      - run: ruff check .

  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest

  deploy:
    needs: lint #!bug
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
```ci tests
push to main: version on production == this commit
push to main, pytest fails: version on production == v1
push to main, ruff fails: version on production == v1
```

### Question
Which jobs does `deploy` wait for?

### Logic
1. It only waits for `lint`, and `test` runs next to it.
2. `lint` is finished after half a minute, long before the tests.
3. `needs: [lint, test]` waits for both.

### Code
```ci
on:
  push:
    branches: [main]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install ruff
      - run: ruff check .

  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest

  deploy:
    needs: [lint, test]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
This often happens when somebody adds a new check later and forgets the `needs` at the end of the chain.

## Behind the button
medium | 9 | environments, secrets
part: A person says yes

The key for production is only given to jobs in the environment `production`, and that needs an approval. Write a workflow for pushes to `main`. The job `test` runs `echo "Testing"`. The job `production` waits for it, works in the environment, and runs, after a checkout, `./scripts/deploy.sh production "$GITHUB_SHA"` with `DEPLOY_KEY` from the secret of the same name.

```ci given
secret DEPLOY_KEY only in production
production needs an approval
deploy.sh needs DEPLOY_KEY
```
```ci tests
push to main: production == waiting
push to main: version on production == v1
push to main, approved: production == success
push to main, approved: version on production == this commit
```

### Question
Which line connects the job with the place in the settings?

### Logic
1. `environment: production` at the job.
2. Without this line the secret would be empty, and the script would complain.
3. The approval is a setting in GitHub, not a line in the file. So nobody can remove it with a commit.

### Code
```ci
on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Testing"

  production:
    needs: test
    environment: production
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
        env:
          DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
```
Remember the difference: rules in the file can be changed by anybody who may push. Rules in the settings cannot.

## What the button should show
medium | 5 | approval
kind: choice
part: A person says yes

Asha has to approve twenty deployments a day and presses "yes" every time without looking. What improves safety most?

```choices
+ Ask only for risky changes, and show the diff | A rare question with the facts next to it gets a real answer
- Ask three people instead of one, every time | Three people who press without looking
- Send a mail to everybody with every request | More messages, and even less attention
- Remove the button and trust the tests | Risky changes would then go live without anybody having seen them
```

### Question
What does Asha need in order to decide, and how often can a person really do that?

### Logic
1. A check that always says yes checks nothing.
2. It needs information and must be rare.
3. The easy cases belong to the machine: tests, smoke tests, automatic way back.

### Code
How do you find out which changes are risky? By the files that changed: `strategies/`, `risk/`, `migrations/`. A small step can decide that and set an output.

## The older one wins
hard | 9 | concurrency
part: Never two at once

Two pushes come shortly after each other. Write a workflow for pushes to `main` with a job `deploy` (checkout, `./scripts/deploy.sh production "$GITHUB_SHA"`). Make sure that two deployments never overlap, and that one that has started is never stopped.

```ci given
deploy.sh takes 60 s
```
```ci tests
push to main, another push after 20 s: version on production == the second commit
push to main, another push after 20 s: first result == success
push to main, another push after 20 s: result == success
push to main, another push after 20 s: time of deploy == 1:07
```

### Question
What do the two runs have to have in common so that they wait for each other?

### Logic
1. The same group, for example `production`. It must not contain the commit.
2. `cancel-in-progress: false`, because half a deployment is worse than a late one.
3. At the top of the file it holds for the whole run.

### Code
```ci
on:
  push:
    branches: [main]

concurrency:
  group: production
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
If a third push arrives while the second one waits, GitHub drops the second one. That is fine here: the third one contains everything from the second one.

## Save minutes on branches
medium | 8 | concurrency
part: Never two at once

Somebody pushes three small corrections in two minutes, and each time all tests run to the end. Write a workflow for every push with a job `test` (checkout, install `requirements.txt`, `pytest`). A new push to the **same** branch stops the old run. Other branches are not touched.

```ci tests
push to fees, another push after 20 s: first result == cancelled
push to fees, another push after 20 s: result == success
push to main: test == success
```

### Question
What has to be in the name of the group so that Ben's push does not stop Mia's tests?

### Logic
1. The branch: `group: tests-${{ github.ref }}`.
2. `cancel-in-progress: true`, because nobody needs the old result.

### Code
```ci
on: push

concurrency:
  group: tests-${{ github.ref }}
  cancel-in-progress: true

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest
```
If the workflow also deploys from main, you want to stop runs only on other branches: `cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}`.

## Stopped in the middle
hard | 6 | concurrency
kind: bug
part: Never two at once

After a busy afternoon, half of the servers run the old version and half the new one. Click the line that is to blame, then repair it.

```ci given
deploy.sh takes 60 s
```
```ci buggy
on:
  push:
    branches: [main]

concurrency:
  group: deploy
  cancel-in-progress: true #!bug

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
```ci tests
push to main, another push after 20 s: first result == success
push to main, another push after 20 s: result == success
push to main, another push after 20 s: version on production == the second commit
```

### Question
What is the state of the servers when a deployment is stopped after half of the time?

### Logic
1. `true` stops the run that is in the middle of its work.
2. For tests that is harmless, because they change nothing.
3. A deployment changes something. It has to finish, or be taken back.

### Code
```ci
on:
  push:
    branches: [main]

concurrency:
  group: deploy
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
The question to ask of every step in a pipeline: may it be stopped at any moment? If not, protect it.
