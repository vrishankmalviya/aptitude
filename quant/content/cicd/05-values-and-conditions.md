---
title: Values and conditions
about: Variables, expressions, results handed from step to step and job to job, and if
minutes: 35
---
A workflow that always does the same is soon not enough. Deploy only from main. Write a message only when something failed. Hand the version number from one job to the next. For all of that you need values and conditions.

## Two kinds of values

There are two languages in one file, and this confuses nearly everybody at the start:

| | Written as | Filled in by | When |
|---|---|---|---|
| **Expression** | `${{ github.actor }}` | GitHub | **Before** the step starts |
| **Variable** | `$GITHUB_ACTOR` | The shell | While the step runs |

The step below gets a finished text for the first line. In the second line the shell looks the value up itself:

```ci run push to main, by mia
on: push

env:
  REGION: eu

jobs:
  show:
    runs-on: ubuntu-latest
    steps:
      - run: |
          echo "From GitHub: ${{ github.actor }}, ${{ github.ref_name }}, ${{ env.REGION }}"
          echo "From the shell: $GITHUB_ACTOR, $GITHUB_REF_NAME, $REGION"
```
```out
push to main, by mia: success in 0:06
  show: success, 0:00 to 0:06
    ok      Run echo "From GitHub: mia, main, eu"
            From GitHub: mia, main, eu
            From the shell: mia, main, eu
```

`env:` can stand at the top (for all jobs), at a job, or at a step. The closest one wins. Expressions work nearly everywhere in the file, variables only inside `run`.

What you need most often:

| Expression | Value |
|---|---|
| `github.ref` | `refs/heads/main`, `refs/tags/v1`, `refs/pull/7/merge` |
| `github.ref_name` | `main`, `v1` |
| `github.sha` | The commit, 40 characters. A perfect version number |
| `github.event_name` | `push`, `pull_request`, `schedule` |
| `github.actor` | Who started it |
| `vars.NAME` | A setting of the repository that is not secret |

## Hand a result on

Each step runs in a shell of its own. A variable from one step is gone in the next one. There are two notebooks to keep something, and both are simply files that you append to:

| Write into | Read in later steps as |
|---|---|
| `echo "VERSION=1.4" >> "$GITHUB_ENV"` | `$VERSION` |
| `echo "version=1.4" >> "$GITHUB_OUTPUT"` | `${{ steps.<id>.outputs.version }}` |

The second way needs an `id` at the step. It is the better one, because you can see where the value comes from. And only outputs can leave a job:

```ci run push to main
on: push

jobs:
  version:
    runs-on: ubuntu-latest
    outputs:
      number: ${{ steps.make.outputs.number }}
    steps:
      - id: make
        run: echo "number=1.4.$GITHUB_RUN_NUMBER" >> "$GITHUB_OUTPUT"

  build:
    needs: version
    runs-on: ubuntu-latest
    steps:
      - run: echo "Building ${{ needs.version.outputs.number }}"
```
```out
push to main: success in 0:12
  version: success, 0:00 to 0:06
    ok      Run echo "number=1.4.$GITHUB_RUN_NUMBER" >> "$GITHUB_OUTPUT"
  build: success, 0:06 to 0:12
    ok      Run echo "Building 1.4.42"
            Building 1.4.42
```

Three stations: the step writes it, the job names it under `outputs:`, and the other job reads it through `needs`. If one is missing, you get an **empty text** and no error message. That is the first thing to check when a value is missing.

## Conditions

`if:` stands at a job or a step. Here you may leave out `${{ }}`:

```ci run push to main / pull request
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Testing"

  deploy:
    needs: test
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - run: echo "Deploying"
```
```out
push to main: success in 0:12
  test: success, 0:00 to 0:06
    ok      Run echo "Testing"
            Testing
  deploy: success, 0:06 to 0:12
    ok      Run echo "Deploying"
            Deploying
pull request: success in 0:06
  test: success, 0:00 to 0:06
    ok      Run echo "Testing"
            Testing
  deploy: skipped, its condition is false
```

Texts are written in **single** quotation marks. There are `==`, `!=`, `&&`, `||`, `!`, and functions such as `startsWith(github.ref, 'refs/tags/')` and `contains(...)`.

Four functions look at how things went so far:

| Function | True when |
|---|---|
| `success()` | Everything before went well. **It is there on its own if you write nothing else** |
| `failure()` | Something before failed |
| `cancelled()` | The run was stopped |
| `always()` | Always |

```ci run push to main, pytest fails
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest
      - run: echo "Tell the team"
        if: failure()
      - run: echo "Clean up"
        if: always()
```
```out
push to main, pytest fails: failure in 1:09
  test: failure, 0:00 to 1:09
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    failed  Run pytest
            FAILED tests/test_fees.py::test_round_trip - assert 2.4 == 2.5
            1 failed, 41 passed in 29.10s
            Error: Process completed with exit code 1.
    ok      Run echo "Tell the team"
            Tell the team
    ok      Run echo "Clean up"
            Clean up
```

Without `failure()`, a step such as "tell the team" is never reached on exactly the day when you need it. For jobs, `!cancelled()` is often better than `always()`, because a stopped run then really stops.

# Practice

## Who fills it in
easy | 5 | expressions, shell
kind: match
part: Two kinds of values
labels: GitHub, before the step | the shell, while it runs

```pairs
echo "${{ github.sha }}" => GitHub, before the step | Double braces are always replaced first
echo "$GITHUB_SHA" => the shell, while it runs | An ordinary variable
if: github.ref == 'refs/heads/main' => GitHub, before the step | In if, the braces may be left out
for f in $(ls dist); do echo "$f"; done => the shell, while it runs | GitHub never sees the files
runs-on: ${{ matrix.os }} => GitHub, before the step | Outside of run there is no shell at all
```

Who puts in the value?

### Question
Is there a shell at this place, or only the file?

### Logic
1. `${{ }}` and everything in `if:` belong to GitHub.
2. `$NAME` and `$(...)` belong to the shell.

### Code
A practical consequence: `${{ env.X }}` in a step cannot see what the **same** step sets. GitHub had finished before the step began.

## A tag for the image
easy | 7 | github.sha
part: Two kinds of values

Write a workflow for every push with a job `tag`. At the top of the file, `env` sets `IMAGE` to `ghcr.io/desk/api`. A step prints `Image ghcr.io/desk/api:<commit>`, where the commit is the full hash of this push.

```ci tests
push to main: log of tag has "Image ghcr.io/desk/api:this commit" == yes
push to fees: log of tag has "Image ghcr.io/desk/api:this commit" == yes
```

### Question
Which value is different for every commit and never appears twice?

### Logic
1. `env:` at the top, at the same level as `on:`.
2. The commit is `$GITHUB_SHA` or `${{ github.sha }}`.
3. In the shell, a variable next to letters needs braces, for example `${IMAGE}`. Before a colon it works without.

### Code
```ci
on: push

env:
  IMAGE: ghcr.io/desk/api

jobs:
  tag:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Image $IMAGE:$GITHUB_SHA"
```
A version that comes from the commit answers the question "What exactly is running in production?" with a single look. (In the results of this page, the long hash is shown as "this commit".)

## From step to step
medium | 9 | outputs
part: Hand a result on

Write a workflow for every push with a job `count`. The step with the id `files` counts the test files and gives the number on as the output `number`: `ls tests | wc -l`. The next step prints `Found <number> test files`. The code has to be there first.

```ci tests
push to main: count == success
push to main: log of count has "Found 2 test files" == yes
```

### Question
How do you put the result of a command into a text, and where do you have to write this text?

### Logic
1. Checkout first.
2. `echo "number=$(ls tests | wc -l)"` makes the line `number=2`.
3. `>> "$GITHUB_OUTPUT"` appends it to the notebook.
4. The next step reads `${{ steps.files.outputs.number }}`.

### Code
```ci
on: push

jobs:
  count:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - id: files
        run: echo "number=$(ls tests | wc -l)" >> "$GITHUB_OUTPUT"
      - run: echo "Found ${{ steps.files.outputs.number }} test files"
```
Use `>>` and not `>`. A single `>` overwrites what was written before.

## The empty version
medium | 8 | outputs, needs
kind: bug
part: Hand a result on

`build` prints "Building version" and nothing after it. There is no error message. Click the line with the mistake, then repair it.

```ci buggy
on: push

jobs:
  version:
    runs-on: ubuntu-latest
    outputs:
      number: ${{ steps.version.outputs.number }} #!bug
    steps:
      - id: make
        run: echo "number=2.0" >> "$GITHUB_OUTPUT"

  build:
    needs: version
    runs-on: ubuntu-latest
    steps:
      - run: echo "Building version ${{ needs.version.outputs.number }}"
```
```ci tests
push to main: log of build has "Building version 2.0" == yes
```

### Question
What is the `id` of the step that writes the value?

### Logic
1. Follow the value: the step `make` writes it.
2. The job looks for a step called `version`, which does not exist.
3. What does not exist is empty, and nobody complains.

### Code
```ci
on: push

jobs:
  version:
    runs-on: ubuntu-latest
    outputs:
      number: ${{ steps.make.outputs.number }}
    steps:
      - id: make
        run: echo "number=2.0" >> "$GITHUB_OUTPUT"

  build:
    needs: version
    runs-on: ubuntu-latest
    steps:
      - run: echo "Building version ${{ needs.version.outputs.number }}"
```
For values that must never be empty, check them: `test -n "$VERSION"` as the first command fails when nothing arrived. Without this check, a version called "" goes live one day.

## Only from main
easy | 8 | if
part: Conditions

Write a workflow that starts on pushes (all branches) and on pull requests. The job `test` runs `echo "Testing"` always. The job `deploy` waits for `test` and runs `echo "Deploying"`, but only when somebody pushed to `main`.

```ci tests
push to main: deploy == success
push to fees: test == success
push to fees: deploy == skipped
pull request: test == success
pull request: deploy == skipped
```

### Question
What is `github.ref` for a push to main, and what is it in a pull request?

### Logic
1. For a push to main it is `refs/heads/main`.
2. In a pull request it is `refs/pull/7/merge`, so the comparison is false there.
3. `if:` stands at the job, next to `needs`.

### Code
```ci
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Testing"

  deploy:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - run: echo "Deploying"
```
A common mistake: `github.ref == 'main'` is never true. Either the long form, or `github.ref_name == 'main'`.

## Tell the team
medium | 10 | failure(), always()
part: Conditions

Write a workflow for pushes to `main` with a job `test`: checkout, install `requirements.txt`, `pytest`. Then a step with the name `Alarm` that runs only when something before it failed: `echo "Main is red"`. And a step with the name `Clean up` that runs in every case: `echo "Cleaning"`.

```ci tests
push to main: step "Alarm" of test == skipped
push to main: step "Clean up" of test == success
push to main, pytest fails: step "Alarm" of test == success
push to main, pytest fails: step "Clean up" of test == success
push to main, pytest fails: test == failure
push to main, pip fails: step "Alarm" of test == success
```

### Question
What does a step do after a failure when it has no `if`? How do you change that?

### Logic
1. Without `if` there is an invisible `success()`.
2. `if: failure()` replaces it with the opposite.
3. `if: always()` runs in both cases.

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
      - name: Alarm
        if: failure()
        run: echo "Main is red"
      - name: Clean up
        if: always()
        run: echo "Cleaning"
```
The job stays red although two steps after the failure went well. One failed step is enough.

## The alarm that never rings
hard | 8 | if, needs, failure()
kind: bug
part: Conditions

The job `alarm` should run when `test` or `deploy` fails. It never does. Click the line, then repair it.

```ci buggy
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install pytest
      - run: pytest

  deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - run: echo "Deploying"

  alarm:
    needs: [test, deploy]
    if: needs.test.result == 'failure' || needs.deploy.result == 'failure' #!bug
    runs-on: ubuntu-latest
    steps:
      - run: echo "Something is red"
```
```ci tests
push to main, pytest fails: alarm == success
push to main: alarm == skipped
```

### Question
The condition looks right. Which invisible part is still there?

### Logic
1. If a condition contains none of the four functions, GitHub adds `success() &&` in front.
2. `success()` is false as soon as `test` has failed. So the whole condition is false.
3. A condition with `failure()` gets nothing added, and here it says exactly what you want.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install pytest
      - run: pytest

  deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - run: echo "Deploying"

  alarm:
    needs: [test, deploy]
    if: failure()
    runs-on: ubuntu-latest
    steps:
      - run: echo "Something is red"
```
If you need the exact reason, write `always() && needs.deploy.result == 'failure'`. This rule about the invisible `success()` is the most frequent cause of alarms that never ring.

## Main, tag or neither
hard | 12 | conditions, outputs
part: Conditions

Write a workflow for pushes to all branches and tags (`on: push`). The job `decide` has the output `place`: `production` for a tag that begins with `v`, `staging` for the branch `main`, and otherwise nothing. The job `deploy` prints `To <place>` and runs only when there is a place.

```ci tests
tag v1.2.0: log of deploy has "To production" == yes
push to main: log of deploy has "To staging" == yes
push to fees: decide == success
push to fees: deploy == skipped
tag nightly: deploy == skipped
```

### Question
Where is it easier to decide: in three conditions in the YAML file, or in an `if` of the shell?

### Logic
1. One step looks at `$GITHUB_REF` and writes the output in two of three cases.
2. `case "$GITHUB_REF" in` would be nice, but two `if` are enough: `[[ "$GITHUB_REF" == refs/tags/v* ]]`.
3. The job hands the output on, and `deploy` checks `needs.decide.outputs.place != ''`.

### Code
```ci
on: push

jobs:
  decide:
    runs-on: ubuntu-latest
    outputs:
      place: ${{ steps.place.outputs.place }}
    steps:
      - id: place
        run: |
          if [[ "$GITHUB_REF" == refs/tags/v* ]]; then
            echo "place=production" >> "$GITHUB_OUTPUT"
          elif [[ "$GITHUB_REF" == refs/heads/main ]]; then
            echo "place=staging" >> "$GITHUB_OUTPUT"
          fi

  deploy:
    needs: decide
    if: needs.decide.outputs.place != ''
    runs-on: ubuntu-latest
    steps:
      - run: echo "To ${{ needs.decide.outputs.place }}"
```
One place decides, all others only read. If a third place comes along, you change one step and not six conditions.
