---
title: Jobs that wait for each other
about: Side by side or one after the other, what a red job does to the rest, and how to be fast
minutes: 25
---
So far everything was in one job. With several jobs you can do things at the same time, and decide what has to be finished before something else may start.

## Side by side

Jobs run **at the same time**, each on its own computer. Without anything else, there is no order:

```ci run push to main
on: push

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
```
```out
push to main: success in 1:37
  lint: success, 0:00 to 0:39
    ok      actions/checkout@v7
    ok      Run pip install ruff
            Successfully installed ruff
    ok      Run ruff check .
            All checks passed!
  test: success, 0:00 to 1:37
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
```

Look at the bars: both start at zero. The whole run takes as long as the longest job, not as long as the sum.

The price: each job starts on an empty computer. Checkout and installation have to be in both. That costs some seconds, and it is the reason why you do not make a job of its own out of every little command.

## One after the other

`needs` says which jobs have to be finished first:

```ci run push to main / push to main, pytest fails
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest

  build:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install build
      - run: python -m build
```
```out
push to main: success in 2:22
  test: success, 0:00 to 1:37
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
  build: success, 1:37 to 2:22
    ok      actions/checkout@v7
    ok      Run pip install build
            Successfully installed build
    ok      Run python -m build
            Successfully built desk-1.0-py3-none-any.whl
push to main, pytest fails: failure in 1:07
  test: failure, 0:00 to 1:07
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    failed  Run pytest
            FAILED tests/test_fees.py::test_round_trip - assert 2.4 == 2.5
            1 failed, 41 passed in 29.10s
            Error: Process completed with exit code 1.
  build: skipped, test was not successful
```

`needs` does two things at once:

1. It **waits** until the other job has finished.
2. It **checks** that the other job went well. If not, this job is skipped, and so is everything that waits for it.

Several at once: `needs: [lint, test]`. The job waits for all of them.

## The shape of a pipeline

With `needs` you draw a graph. A common shape for a service:

```
lint  ─┐
types ─┼─> build ─> staging ─> production
test  ─┘
```

Checks side by side, then one after the other what builds on them. The time of the whole is the time of the **longest path** through the graph. If you want to be faster, only the jobs on that path matter. Making `lint` faster is useless while `test` takes ten minutes.

You can write that as a small calculation, and it is a good exercise in graphs as well:

```py run
jobs = {"lint": 40, "test": 600, "build": 90, "staging": 60}
needs = {"build": ["lint", "test"], "staging": ["build"]}

def done(job):
    return max((done(n) for n in needs.get(job, [])), default=0) + jobs[job]

print(max(done(j) for j in jobs))
```
```out
750
```

# Practice

## Two at once
easy | 8 | jobs
part: Side by side

Write a workflow for every push with two jobs that run at the same time. `lint`: checkout, `pip install ruff`, `ruff check .`. `test`: checkout, install `requirements.txt`, `pytest`.

```ci tests
push to main: order == lint + test
push to main: result == success
push to main, ruff fails: lint == failure
push to main, ruff fails: test == success
```

### Question
What must be in each of the two jobs, although the other one has it already?

### Logic
1. Two keys below `jobs:`, on the same level.
2. Each one has its own computer, so each one needs a checkout and its own packages.
3. No `needs`, so they start together.

### Code
```ci
on: push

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
```
Even if `lint` is red, you still learn whether the tests pass. In a single job you would not.

## It was there a moment ago
medium | 7 | fresh runner
kind: bug
part: Side by side

Somebody wants to save time and installs the packages only once, in a job of their own. Now `test` fails with "pytest: command not found". Click the job that is the wrong idea, then repair the workflow so that only the job `test` is left.

```ci buggy
on: push

jobs:
  install: #!bug
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt

  test:
    needs: install
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pytest
```
```ci tests
push to main: jobs == test
push to main: test == success
push to main: test ran "pytest" == yes
```

### Question
On which computer were the packages installed, and what happened to it?

### Logic
1. `install` runs on a computer that is thrown away afterwards.
2. `test` gets a new, empty one.
3. So installing belongs into the job that needs the packages.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest
```
If installing takes too long, a cache is the right answer. It comes in the lesson after next.

## First test, then build
easy | 8 | needs
part: One after the other

Write a workflow for every push with the jobs `lint`, `test` and `build`. `lint` (`pip install ruff`, `ruff check .`) and `test` (install `requirements.txt`, `pytest`) run side by side. `build` (`pip install build`, `python -m build`) starts only when both went well. Each job begins with a checkout.

```ci tests
push to main: order == lint + test > build
push to main: build == success
push to main, pytest fails: build == skipped
push to main, ruff fails: build == skipped
push to main, ruff fails: test == success
```

### Question
Which job waits, and for whom?

### Logic
1. `lint` and `test` stay as they are.
2. `build` gets `needs: [lint, test]`.
3. If one of them fails, `build` is skipped on its own. You need no condition.

### Code
```ci
on: push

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

  build:
    needs: [lint, test]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install build
      - run: python -m build
```
The order in the file does not matter. `build` could stand at the top. Only `needs` counts.

## What happens to the rest
medium | 5 | needs
kind: trace
part: One after the other

The style check fails. How does each job end?

```ci setup
push to main, ruff fails
```
```ci trace
on: push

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
      - run: echo "tests pass"
  build:
    needs: [lint, test]
    runs-on: ubuntu-latest
    steps:
      - run: echo "build"
  deploy:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - run: echo "deploy"
  report:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - run: echo "report"
```
```out
lint: failure
test: success
build: skipped
deploy: skipped
report: success
```

### Question
Which jobs depend on `lint`, directly or through another one?

### Logic
1. `lint` fails, `test` does not care and passes.
2. `build` needs both, so it is skipped.
3. `deploy` needs `build`. A skipped job counts as "not successful", so it is skipped, too.
4. `report` needs only `test`, so it runs.

### Code
Skipping spreads through the whole chain. That is exactly what you want in front of a deployment.

## The longest path
medium | 12 | graphs, recursion
part: The shape of a pipeline

Write `minutes(jobs, needs)`. `jobs` gives the duration of each job, `needs` gives the list of jobs that it waits for (it may be missing). The result is the time from the start until everything has finished, when any number of jobs can run at the same time.

```py tests
minutes({"lint": 1, "test": 8, "build": 2}, {"build": ["lint", "test"]}) == 10
minutes({"a": 3, "b": 4}, {}) == 4
minutes({"a": 1, "b": 2, "c": 3}, {"b": ["a"], "c": ["b"]}) == 6
minutes({"a": 5, "b": 1, "c": 1, "d": 1}, {"b": ["a"], "c": ["a"], "d": ["b", "c"]}) == 7
minutes({}, {}) == 0
minutes({f"j{i}": 1 for i in range(60)}, {f"j{i}": [f"j{k}" for k in range(max(0, i - 2), i)] for i in range(60)}) == 60
```

### Question
When can a job start? When does it end?

### Logic
1. A job starts when the last one of the jobs it needs has ended. Without any, it starts at 0.
2. It ends at start + its own duration.
3. That is a recursion: `end(job) = max(end(n)) + duration`.
4. Remember the results, otherwise shared jobs are calculated again and again.

### Code
```py
from functools import cache

def minutes(jobs, needs):
    @cache
    def end(job):
        return max((end(n) for n in needs.get(job, [])), default=0) + jobs[job]

    return max((end(j) for j in jobs), default=0)
```
Without `@cache`, the last check would need longer than you live. This is the "critical path" from project planning.

## Where to save time
medium | 5 | critical path
kind: choice
part: The shape of a pipeline

`lint` takes 1 minute, `types` 2, `test` 12. All three run side by side. Then `build` takes 3 minutes. Everybody complains that it takes 15 minutes. What helps most?

```choices
+ Split the tests over three jobs | The longest path shrinks to about 4 + 3 minutes
- Drop the types check | It runs next to a job that takes 12 minutes, so nothing changes
- Put all the checks into one job | Then the times add up, and it gets slower
- Run lint before all others | A minute more on the longest path
```

### Question
Which jobs are on the longest path?

### Logic
1. The path is `test` and then `build`: 12 + 3.
2. Everything else is finished long before.
3. Only a shorter `test` or a shorter `build` helps.

### Code
It is the same law as with threads (Amdahl's law): speeding up what is not in the way brings nothing. Measure first, then look at the longest bar.

## The diamond
hard | 12 | needs
part: The shape of a pipeline

Write a workflow for every push. `test` runs first. Then `image` and `docs` start at the same time. When both are finished, `release` starts. Every job has a single step `echo "<name of the job>"`. If `docs` fails, there must be no release.

```ci tests
push to main: order == test > docs + image > release
push to main: result == success
push to main: log of release has "release" == yes
push to main: time == 0:18
```

### Question
Who waits for whom? Write down for each job only its direct neighbours.

### Logic
1. `image` and `docs` each need `test`.
2. `release` needs `image` and `docs`.
3. That `release` needs `test`, too, follows from this. You do not have to write it.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "test"

  image:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - run: echo "image"

  docs:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - run: echo "docs"

  release:
    needs: [image, docs]
    runs-on: ubuntu-latest
    steps:
      - run: echo "release"
```
A graph without circles. If you accidentally let `test` wait for `release`, GitHub refuses the file.
