---
title: When a workflow runs
about: Pushes, pull requests, tags, the clock and a button, and how to leave out what is not needed
minutes: 30
---
`on:` decides what starts a workflow. Too little, and broken code gets through. Too much, and everybody waits for runs that nobody needs, and the firm pays for the minutes.

## Pushes and pull requests

A **pull request** asks: "May this branch go into main?" That is the best moment for tests, because the answer can still be no. The usual pair is:

```ci run push to main / push to fees / pull request
on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Testing"
```
```out
push to main: success in 0:06
  test: success, 0:00 to 0:06
    ok      Run echo "Testing"
            Testing
push to fees: no run, fees is not among its branches
pull request: success in 0:06
  test: success, 0:00 to 0:06
    ok      Run echo "Testing"
            Testing
```

Why not simply `on: [push, pull_request]`? A branch with an open pull request would then run everything twice for each push. With `branches: [main]` it runs once.

In a pull request, GitHub does not test your branch alone. It tests the **result of the merge** with main. That way you find out that your change and somebody else's change do not fit together, before it matters.

A pull request that only shows a red cross can still be merged. To prevent this, there is a setting in the repository: **branch rules** for main with "require status checks to pass". Then the button stays grey until the job is green.

## Tags and patterns

A **tag** marks a commit as a version, for example `v1.4.0`. Many teams build and release whenever a tag is pushed:

```ci run tag v1.4.0 / tag test-7 / push to main
on:
  push:
    tags: ["v*"]

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Releasing $GITHUB_REF_NAME"
```
```out
tag v1.4.0: success in 0:06
  release: success, 0:00 to 0:06
    ok      Run echo "Releasing $GITHUB_REF_NAME"
            Releasing v1.4.0
tag test-7: no run, no pattern fits this tag
push to main: no run, it only listens to tags
```

Patterns work for branches, tags and paths:

| Pattern | Fits | Does not fit |
|---|---|---|
| `v*` | `v1`, `v1.4.0` | `test-7` |
| `release/*` | `release/may` | `release/may/fix` |
| `release/**` | both | `main` |
| `docs/**` | every file below docs | `README.md` |
| `!docs/**` | takes them out again | |

With `paths:` a run starts only when one of these files was changed. With `paths-ignore:` it does not start when **only** these files were changed:

```ci run push to main, changing docs/guide.md / push to main, changing docs/guide.md app/fees.py
on:
  push:
    branches: [main]
    paths-ignore: ["docs/**", "*.md"]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Testing"
```
```out
push to main, changing docs/guide.md: no run, it ignores all the changed files
push to main, changing docs/guide.md app/fees.py: success in 0:06
  test: success, 0:00 to 0:06
    ok      Run echo "Testing"
            Testing
```

Be careful in combination with branch rules: if a check is required and never starts, the pull request waits for it forever.

## The clock and the button

`schedule` starts at fixed times. The five fields of **cron** are minute, hour, day of the month, month, day of the week:

| Cron | Meaning |
|---|---|
| `30 6 * * *` | Every day at 06:30 |
| `0 7 * * 1-5` | 07:00, Monday to Friday |
| `*/15 * * * *` | Every 15 minutes |
| `0 22 * * 5` | Friday 22:00 |

Three things to know: the time is **UTC**, the run uses the file on the **main branch**, and it can be some minutes late when GitHub is busy. For the market open at 09:30 it is therefore the wrong tool.

`workflow_dispatch` adds a button. It can ask for values, the **inputs**:

```ci run by hand with target=staging / by hand / clock monday 06:30
on:
  schedule:
    - cron: "30 6 * * 1-5"
  workflow_dispatch:
    inputs:
      target:
        type: choice
        options: [staging, production]
        default: staging

jobs:
  smoke:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Checking ${{ inputs.target || 'production' }}"
```
```out
by hand with target=staging: success in 0:06
  smoke: success, 0:00 to 0:06
    ok      Run echo "Checking staging"
            Checking staging
by hand: success in 0:06
  smoke: success, 0:00 to 0:06
    ok      Run echo "Checking staging"
            Checking staging
clock monday 06:30: success in 0:06
  smoke: success, 0:00 to 0:06
    ok      Run echo "Checking production"
            Checking production
```

When the clock starts the run, there is no input. `||` gives the value for that case.

# Practice

## The usual pair
easy | 7 | push, pull request
part: Pushes and pull requests

Write a workflow with a job `test` that runs `echo "Testing"`. It starts on every pull request and on pushes to `main`, but not on pushes to other branches.

```ci tests
push to main: test == success
pull request: test == success
pull request to release: test == success
push to fees: runs == no
```

### Question
Which event gets a condition, and which one does not?

### Logic
1. `on:` holds two keys: `push` and `pull_request`.
2. `push` gets `branches: [main]`.
3. `pull_request:` stays empty, with the colon. That means all of them.

### Code
```ci
on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Testing"
```
Below `pull_request`, `branches: [main]` would mean the **target** of the pull request, not the branch it comes from.

## What starts here
medium | 5 | events
kind: match
part: Pushes and pull requests
labels: starts | does not start

```ci
on:
  push:
    branches: [main, "release/*"]
  pull_request:
    branches: [main]
```

Does this workflow start?

```pairs
A push to release/may => starts | The pattern fits
A push to release/may/fix => does not start | One star stays inside a part between the slashes
A pull request from release/may to main => starts | The target counts, and that is main
A pull request from fees to release/may => does not start | The target is not main
A push to the branch fees that has no pull request => does not start | Not in the list
```

### Question
Which branch counts for a push, and which one for a pull request?

### Logic
1. Push: the branch that was pushed to.
2. Pull request: the branch it wants to go into.
3. `*` does not cross a slash, `**` does.

### Code
A push to a branch with an open pull request starts the `pull_request` event as well, because the pull request has changed.

## Test the result, not the branch
medium | 4 | pull request, merge
kind: choice
part: Pushes and pull requests

Mia renames a function on main. Your branch still uses the old name in a new file. git merges both without a conflict. When do you notice the problem?

```choices
+ In the pull request, because it tests the merged code | GitHub builds the merge for the test, so the missing name shows up
- On your branch, because its tests fail | On its own, your branch is perfectly fine
- Only in production | The run on the pull request comes long before that
- When git shows a conflict | The changes are in different files, so there is no conflict
```

### Question
Which code does the run of a pull request look at?

### Logic
1. Alone, both sides are fine.
2. Together, a name is missing.
3. The run of a pull request tests both together.

### Code
There is a small gap: if main moves on **after** the run, the result is old. A merge queue closes this gap. It tests each change on top of the ones before it, just before the merge.

## Release on a tag
easy | 7 | tags
part: Tags and patterns

Write a workflow with a job `release` that starts only when a tag is pushed that begins with `v`. Its step runs `echo "Releasing $GITHUB_REF_NAME"`.

```ci tests
tag v2.0.1: release == success
tag v2.0.1: log of release has "Releasing v2.0.1" == yes
tag nightly: runs == no
push to main: runs == no
```

### Question
Below which event do tags stand?

### Logic
1. A tag is pushed, so it belongs to `push`.
2. `tags: ["v*"]` is the pattern. The quotation marks are needed because `*` means something in YAML.
3. If a push only names tags, branches do not start it.

### Code
```ci
on:
  push:
    tags: ["v*"]

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Releasing $GITHUB_REF_NAME"
```
`GITHUB_REF_NAME` is set in every run: the name of the branch or of the tag.

## Only when it matters
medium | 8 | paths
part: Tags and patterns

The backtest is expensive. Write a workflow with a job `backtest` that runs `echo "Backtest"`. It starts on pull requests only when something in `strategies/` (at any depth) or the file `requirements.txt` was changed.

```ci tests
pull request, changing strategies/momentum.py: backtest == success
pull request, changing strategies/fx/carry.py: backtest == success
pull request, changing requirements.txt: backtest == success
pull request, changing app/main.py README.md: runs == no
pull request, changing app/main.py strategies/momentum.py: backtest == success
```

### Question
Is it easier to list what should start it, or what should not?

### Logic
1. `paths:` lists what should start it.
2. One star would miss `strategies/fx/carry.py`. Two stars go deeper.
3. A single hit is enough.

### Code
```ci
on:
  pull_request:
    paths:
      - "strategies/**"
      - requirements.txt

jobs:
  backtest:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Backtest"
```
Do not forget the file with the package versions. A new version of pandas can change results as much as a change in your own code.

## Every working day
easy | 6 | cron
part: The clock and the button

Write a workflow with a job `check` that runs `echo "Checking the data"`. It runs Monday to Friday at 05:45 UTC.

```ci tests
clock monday 05:45: check == success
clock friday 05:45: check == success
clock saturday 05:45: runs == no
clock monday 06:45: runs == no
clock tuesday 05:44: runs == no
```

### Question
In which order do the five fields stand?

### Logic
1. Minute first, then the hour: `45 5`.
2. Every day of the month and every month: `* *`.
3. Monday to Friday: `1-5`.

### Code
```ci
on:
  schedule:
    - cron: "45 5 * * 1-5"

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Checking the data"
```
The usual mistake is to write the hour first. `5 45 * * 1-5` is not even valid, because there is no hour 45.

## A button with a question
medium | 9 | workflow_dispatch, inputs
part: The clock and the button

Write a workflow that is only started by hand. It asks for `version` (a text, required) and for `place` (a choice of `staging` and `production`, with `staging` as the default). The job `deploy` runs `echo "Deploying <version> to <place>"` with the two values.

```ci tests
by hand with version=v7 place=production: log of deploy has "Deploying v7 to production" == yes
by hand with version=v7: log of deploy has "Deploying v7 to staging" == yes
by hand: runs == no
by hand with version=v7 place=moon: runs == no
push to main: runs == no
```

### Question
What belongs to an input: a type, whether it is required, and a default. Which of them does each one need?

### Logic
1. `workflow_dispatch:` with `inputs:` below it.
2. `version` has `type: string` and `required: true`.
3. `place` has `type: choice`, `options` and `default`.
4. In the step, the values are `${{ inputs.version }}` and `${{ inputs.place }}`.

### Code
```ci
on:
  workflow_dispatch:
    inputs:
      version:
        type: string
        required: true
      place:
        type: choice
        options: [staging, production]
        default: staging

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Deploying ${{ inputs.version }} to ${{ inputs.place }}"
```
A choice is safer than a free text. Nobody can deploy to `prodcution` by a slip of the finger.

## Why does it not start
medium | 5 | debugging
kind: choice
part: The clock and the button

You write a new workflow with `schedule` on your branch `nightly` and push it. The next morning nothing has happened. Why?

```choices
+ The clock only looks at the main branch, so merge it first | Schedules on other branches are ignored
- Cron runs in your local time | It is UTC. That would move the start, but not prevent it
- A schedule needs workflow_dispatch as well | They do not depend on each other
- The first run comes after 24 hours | A schedule needs no time to warm up
```

### Question
Which version of the file does the clock look at?

### Logic
1. A push has a branch. The clock has none.
2. So GitHub takes the default branch, usually main.
3. There, the file does not exist yet.

### Code
That is why most people add `workflow_dispatch` to a schedule: then you can also start it by hand and do not have to wait until morning to see whether it works. The button, too, only appears once the file is on main.
