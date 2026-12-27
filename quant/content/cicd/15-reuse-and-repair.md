---
title: Reuse and repair
about: One workflow for many projects, tests that fail by chance, and finding causes fast
minutes: 30
---
After half a year you have twelve repositories with twelve nearly identical workflows, and every tenth run is red for no reason. This lesson is about living with pipelines.

## Write it once

A workflow can be called by others, like a function. It gets the event `workflow_call`, with `inputs` and `secrets` as its parameters:

```ci given
.github/workflows/deploy.yml:
  on:
    workflow_call:
      inputs:
        place:
          type: string
          required: true
      secrets:
        DEPLOY_KEY:
          required: true

  jobs:
    deploy:
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v7
        - run: ./scripts/deploy.sh ${{ inputs.place }} "$GITHUB_SHA"
          env:
            DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
        - run: ./scripts/smoke.sh ${{ inputs.place }}
```

Whoever calls it has no `steps`, only `uses` at the job:

```ci run push to main
on:
  push:
    branches: [main]

jobs:
  staging:
    uses: ./.github/workflows/deploy.yml
    with:
      place: staging
    secrets:
      DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}

  production:
    needs: staging
    uses: ./.github/workflows/deploy.yml
    with:
      place: production
    secrets:
      DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
```
```out
push to main: success in 1:04
  staging / deploy: success, 0:00 to 0:32
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh staging "$GITHUB_SHA"
            this commit is live on staging
    ok      Run ./scripts/smoke.sh staging
            GET https://staging.desk.example/health answered 200
  production / deploy: success, 0:32 to 1:04
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh production "$GITHUB_SHA"
            this commit is live on production
    ok      Run ./scripts/smoke.sh production
            GET https://production.desk.example/health answered 200
  live now: staging this commit, production this commit
```

Staging and production now go exactly the same way. That is worth more than the lines you save: if the steps for production are different from those for staging, then staging tests nothing.

From another repository: `uses: desk/pipelines/.github/workflows/deploy.yml@v2`. Secrets are not handed on automatically. Name them one by one, or write `secrets: inherit` for all.

For a few steps that you always need, such as checkout, Python and packages, there is the smaller form, a **composite action**. It is a file `action.yml` with steps, and it is used within a job like any other action.

## Tests that fail by chance

A **flaky** test is sometimes green and sometimes red with the same code. Its damage is not the lost time. It teaches everybody that red means nothing. Then one day, the real failure is clicked away as well.

The usual causes:

| Cause | Repair |
|---|---|
| Waiting for a fixed time | Wait until the state is there, with an upper limit |
| The clock and the time zone | Hand the time in as a parameter |
| Random numbers | A fixed seed |
| Order of the tests: one leaves something behind | Each test makes its own data and cleans up |
| A real service in the network | A stand-in, or a separate job that does not block |
| The order of a set or of threads | Sort before comparing |

Repeating is allowed where the cause lies **outside**, for example a download. For your own tests it only hides the problem. If you really must: put the test into quarantine, write down who repairs it and by when, and keep the list visible.

## Find the cause fast

1. **Look at what changed.** Was the last run on main green? Then it is your change. Is main red as well? Then it is not.
2. **Make it small.** Run only the one failing test, not all.
3. **Rebuild the situation.** Same version of Python, a fresh environment (`python -m venv`), the same command as in the log.
4. **Ask for more.** Start the run again with "Enable debug logging", or print what you suspect: `pwd`, `ls -la`, `python --version`, `pip list`.
5. **If it is slow:** the list of steps shows the seconds. Look at the longest one first.

```ci run push to main
on: push

jobs:
  look:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - name: Where am I?
        run: |
          pwd
          ls
          python --version
```
```out
push to main: success in 0:08
  look: success, 0:00 to 0:08
    ok      actions/checkout@v7
    ok      Where am I?
            /home/runner/work
            Dockerfile
            README.md
            app
            docs
            pyproject.toml
            requirements.txt
            scripts
            tests
            Python 3.12
```

Such a step costs one second. Leave it in while you are searching, and take it out afterwards.

# Practice

## Call it twice
medium | 10 | workflow_call
part: Write it once

There is a workflow `.github/workflows/check.yml` that can be called. It has the input `python` (text). Write a workflow for every push with two jobs, `old` and `new`, which call it with `"3.12"` and `"3.14"`. A third job `done` waits for both and runs `echo "Both fine"`.

```ci given
.github/workflows/check.yml:
  on:
    workflow_call:
      inputs:
        python:
          type: string
          required: true

  jobs:
    test:
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v7
        - uses: actions/setup-python@v7
          with:
            python-version: ${{ inputs.python }}
        - run: pip install -r requirements.txt
        - run: pytest
```
```ci tests
push to main: result == success
push to main: log of old / test has "CPython (3.12)" == yes
push to main: log of new / test has "CPython (3.14)" == yes
push to main: log of done has "Both fine" == yes
push to main, pytest fails on 3.14: done == skipped
```

### Question
What replaces `runs-on` and `steps` in a job that calls another workflow?

### Logic
1. `uses:` with the path, beginning with `./`.
2. `with:` hands over the inputs.
3. Such a job has neither `runs-on` nor `steps`.
4. `needs: [old, new]` works as always.

### Code
```ci
on: push

jobs:
  old:
    uses: ./.github/workflows/check.yml
    with:
      python: "3.12"

  new:
    uses: ./.github/workflows/check.yml
    with:
      python: "3.14"

  done:
    needs: [old, new]
    runs-on: ubuntu-latest
    steps:
      - run: echo "Both fine"
```
In the list of runs, the jobs are called `old / test` and `new / test`. This also works with a matrix: a single job with `python: ${{ matrix.python }}`.

## The function without its key
medium | 8 | workflow_call, secrets
kind: bug
part: Write it once

`deploy.sh` says "DEPLOY_KEY is not set", although the secret exists and the called workflow uses the right name. Click the line of the job that is missing something, then repair it.

```ci given
deploy.sh needs DEPLOY_KEY
.github/workflows/deploy.yml:
  on:
    workflow_call:
      inputs:
        place:
          type: string
          required: true

  jobs:
    deploy:
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v7
        - run: ./scripts/deploy.sh ${{ inputs.place }} "$GITHUB_SHA"
          env:
            DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
```
```ci buggy
on:
  push:
    branches: [main]

jobs:
  staging:
    uses: ./.github/workflows/deploy.yml #!bug
    with:
      place: staging
```
```ci tests
push to main: result == success
push to main: version on staging == this commit
```

### Question
What does the called workflow know of the secrets of the caller?

### Logic
1. Nothing. They are not handed on by themselves.
2. `secrets: inherit` hands on all of them.
3. Naming them is stricter, but then the called workflow has to declare them.

### Code
```ci
on:
  push:
    branches: [main]

jobs:
  staging:
    uses: ./.github/workflows/deploy.yml
    with:
      place: staging
    secrets: inherit
```
Like a function in a program: what you do not pass in is not there. That is annoying once, and good for safety always.

## Wait until it is up
hard | 12 | retry, shell
part: Tests that fail by chance

After the deployment, the new version needs some seconds before it answers. The smoke test comes too early and fails by chance. Write a workflow for pushes to `main` with a job `production`: checkout, `./scripts/deploy.sh production "$GITHUB_SHA"`, and then up to 5 attempts of `./scripts/smoke.sh production`, with 5 seconds of pause after each failure. If all 5 fail, the job must fail.

```ci tests
push to main: production == success
push to main, smoke.sh fails twice: production == success
push to main, smoke.sh fails 4 times: production == success
push to main, smoke.sh fails: production == failure
push to main, smoke.sh fails twice: time == 0:48
```

### Question
How does the loop end with success, and how does it end with a failure?

### Logic
1. A loop over `1 2 3 4 5`.
2. If the smoke test succeeds: `exit 0`, and the step is finished and green.
3. Otherwise wait and go on.
4. After the loop, nobody was successful: `exit 1`. Without this line, the step would be green.

### Code
```ci
on:
  push:
    branches: [main]

jobs:
  production:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
      - name: Wait until it answers
        run: |
          for attempt in 1 2 3 4 5; do
            if ./scripts/smoke.sh production; then
              exit 0
            fi
            sleep 5
          done
          exit 1
```
This is not hiding a failure. You wait for a state, and there is an upper limit. `curl` can do it by itself: `--retry 5 --retry-delay 5 --retry-all-errors --fail`.

## Find the flaky ones
medium | 13 | flaky, grouping
part: Tests that fail by chance

Write `flaky(runs)`. Each entry is `(commit, test, ok)`. A test is flaky if it was both green and red **with the same commit**. Return a list `(test, number of such commits)`, the most frequent one first, and then by name.

```py tests
flaky([("c1", "a", True), ("c1", "a", False), ("c1", "b", True)]) == [("a", 1)]
flaky([("c1", "a", True), ("c2", "a", False)]) == []
flaky([("c1", "a", True), ("c1", "a", False), ("c2", "a", False), ("c2", "a", True), ("c1", "b", False), ("c1", "b", True)]) == [("a", 2), ("b", 1)]
flaky([("c1", "z", True), ("c1", "z", False), ("c1", "b", False), ("c1", "b", True)]) == [("b", 1), ("z", 1)]
flaky([]) == []
flaky([("c1", "a", False), ("c1", "a", False)]) == []
```

### Question
Why does the commit matter? What does it mean if a test is red in one commit and green in the next?

### Logic
1. Different commit, different result: somebody broke or repaired something. That is normal.
2. Same commit, different result: chance.
3. Collect the results per pair of commit and test in a set. If it contains two values, it was both.

### Code
```py
from collections import Counter, defaultdict

def flaky(runs):
    results = defaultdict(set)
    for commit, test, ok in runs:
        results[commit, test].add(ok)
    counts = Counter(test for (_, test), seen in results.items() if len(seen) == 2)
    return sorted(counts.items(), key=lambda x: (-x[1], x[0]))
```
Run every night the same commit twenty times. In the morning you have a list that shows where the time is best spent.

## Repeat or repair
medium | 5 | flaky
kind: match
part: Tests that fail by chance
labels: repeating is fine | repair the cause

```pairs
pip cannot reach the package server for a moment => repeating is fine | The cause lies outside, and it passes
A test compares list(set(...)) with a fixed list => repair the cause | The order of a set is not fixed. Sort first
A test fails only on the last day of the month => repair the cause | Hand in the date. The program itself may be wrong on that day
The new version needs four seconds until it answers => repeating is fine | Wait for the state, with an upper limit
Two threads count, and now and then one is missing => repair the cause | That is a real error in the program, and the test has found it
```

Is it all right to simply try again?

### Question
Does the cause lie in your code or outside?

### Logic
1. Outside and short: repeat, with a limit.
2. In the test: repair the test.
3. In the program: be glad that the test found it.

### Code
The last pair is the most important one. "Flaky" tests with threads are often the only sign of a race that will one day happen in production.

## Which one was it
medium | 13 | binary search
part: Find the cause fast

The nightly run is red, and since yesterday 300 commits have come in. Write `first_bad(commits, is_bad)`. `commits` are in order, the last one is bad, and after the first bad one all are bad. Return the first bad one. `is_bad` is expensive: for 1,000 commits it may be called at most 10 times.

```py tests
first_bad(list("abcdef"), lambda c: c >= "d") == "d"
first_bad([7], lambda c: True) == 7
first_bad(list(range(1000)), lambda c: c >= 0) == 0
first_bad(list(range(1000)), lambda c: c >= 999) == 999
(lambda calls: (first_bad(list(range(1000)), lambda c: calls.append(c) or c >= 617), len(calls) <= 10))([]) == (617, True)
```

### Question
What do you know when a commit in the middle is good? And when it is bad?

### Logic
1. Good: the first bad one comes after it. Bad: it is this one or an earlier one.
2. Halve each time. 1,000 commits need 10 steps.
3. You know that the last one is bad, so you never have to test it.

### Code
```py
def first_bad(commits, is_bad):
    low, high = 0, len(commits) - 1
    while low < high:
        middle = (low + high) // 2
        if is_bad(commits[middle]):
            high = middle
        else:
            low = middle + 1
    return commits[low]
```
That is exactly what `git bisect run pytest tests/test_fees.py` does. It only works if each commit runs on its own, one more reason for small, complete commits.

## Where do the minutes go
medium | 5 | speed
kind: choice
part: Find the cause fast

A run takes 14 minutes, in a single job: checkout 2 s, installing 3 min, building the image 5 min, tests 6 min. The tests do not need the image. What do you do first?

```choices
+ Two jobs side by side: image and tests | About 9 minutes remain, for ten lines of YAML
- Rewrite the tests | That can help later, and costs days
- Rent a computer that is twice as fast for all jobs | It costs more every month, and downloads do not get faster
- Leave the tests out in pull requests | Fast, and worthless
```

### Question
Which parts do not depend on each other?

### Logic
1. Image: 5 minutes. Tests with installation: 9 minutes. They are independent.
2. Side by side, the longer one counts: 9.
3. After that, a cache for the packages: about 6 to 7.

### Code
A good order for speed: first side by side, then caches, then split the tests, and only then better computers. The goal is under 10 minutes. Above that, people begin something else in the meantime, and a red run is noticed an hour later.
