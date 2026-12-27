---
title: Your first real workflow
about: Get the code, install, check the style, run the tests, and read what went wrong
minutes: 30
---
The project in this course is the small service of a trading desk. It is a normal Python project:

- `app/` holds the code, `tests/` the tests.
- `requirements.txt` lists the packages: fastapi, pytest, ruff, mypy, build.
- `pyproject.toml` and `Dockerfile` say how to pack it.
- `scripts/` has small helpers, for example `deploy.sh`. You need them later.

## An empty computer

A runner has Linux, a shell, git, Python, Docker and many other tools. It does **not** have your code. That surprises everybody once:

```ci run push to main
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: pip install -r requirements.txt
```
```out
push to main: failure in 0:06
  test: failure, 0:00 to 0:06
    failed  Run pip install -r requirements.txt
            ERROR: Could not open requirements file: [Errno 2] No such file or directory: 'requirements.txt'
            Error: Process completed with exit code 1.
```

The first step of nearly every job is therefore `actions/checkout`, which gets the code. The second one sets up the language in the version you want:

```ci run push to main
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: "3.13"
      - run: pip install -r requirements.txt
      - run: pytest
```
```out
push to main: success in 1:40
  test: success, 0:00 to 1:40
    ok      actions/checkout@v7
    ok      actions/setup-python@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
```

There are two kinds of steps:

- `run:` is a command, just as you type it.
- `uses:` is an **action**, a ready-made step from somebody else. `actions/checkout` is the name of its repository, `@v7` the version. With `with:` you hand it settings.

New versions of actions appear about once a year. Before you copy a number, look at the page of the action.

## Pass or fail

How does GitHub know that `pytest` failed? Every program ends with a number, the **exit code**. 0 means success, everything else means failure. When a step fails, the remaining steps are skipped, and the job is red.

```ci run push to main, pytest fails
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest
      - run: echo "All good"
```
```out
push to main, pytest fails: failure in 1:07
  test: failure, 0:00 to 1:07
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    failed  Run pytest
            FAILED tests/test_fees.py::test_round_trip - assert 2.4 == 2.5
            1 failed, 41 passed in 29.10s
            Error: Process completed with exit code 1.
    skipped Run echo "All good"
```

A step with several lines stops at the first command that fails. So this pattern is dangerous, because it hides the number:

| You write | What happens |
|---|---|
| `pytest` | Fails when a test fails |
| `pytest \|\| true` | **Never** fails. The step is always green |
| `pytest; echo done` | Fails when a test fails, because GitHub stops at the first failing command |
| `pytest \| tee log.txt` | The number of `tee` counts, so it does **not** fail |

The last one is a real trap. With `shell: bash` in the step, GitHub adds `pipefail`, and then the first failure in the chain counts.

## Reading a red run

When a run is red, go in this order. It takes one minute:

1. **Which job?** The first red one. Jobs behind it are only skipped.
2. **Which step?** The one with the cross.
3. **The last lines of its log.** There is the reason, for example `1 failed, 41 passed`.
4. **Can you see it on your own computer?** Run the same command there.
5. **If not: what is different?** Version of the language, a package, a file that you never committed, the time zone.

| The log says | The usual reason |
|---|---|
| `No such file or directory: 'requirements.txt'` | No checkout, or the wrong folder |
| `command not found`, exit code 127 | Not installed in **this** job |
| `Permission denied`, exit code 126 | The script may not be executed |
| `No module named ...` | Missing in requirements.txt |
| `exit code 1` | The program itself says no. Read the lines above |

# Practice

## The four steps
easy | 8 | checkout, setup, install, test
part: An empty computer

Write a workflow for every push with one job `test` on `ubuntu-latest`. It gets the code with `actions/checkout@v7`, sets up Python `"3.13"` with `actions/setup-python@v7`, installs `requirements.txt`, and runs `pytest`.

```ci tests
push to main: test == success
push to main: test ran "pytest" == yes
push to main: log of test has "CPython (3.13)" == yes
push to main, pytest fails: test == failure
```

### Question
Which step needs which other step before it?

### Logic
1. Checkout first, because `requirements.txt` is part of the code.
2. Then the right Python. If you install first, the packages end up in the wrong one.
3. Install, then test.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: "3.13"
      - run: pip install -r requirements.txt
      - run: pytest
```
You will write these four steps again and again. After this lesson you should know them by heart.

## Not the version you meant
medium | 5 | yaml, versions
kind: bug
part: An empty computer

The job fails with "The version '3.1' was not found". Nobody wrote 3.1 anywhere. Click the line, then repair it.

```ci buggy
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: 3.10 #!bug
      - run: python --version
```
```ci tests
push to main: test == success
push to main: log of test has "Python 3.10" == yes
```

### Question
What does YAML make of `3.10` without quotation marks?

### Logic
1. `3.10` looks like a number, so YAML reads a number.
2. As a number, 3.10 and 3.1 are the same.
3. In quotation marks it stays a text.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: "3.10"
      - run: python --version
```
Get used to quotation marks around every version. `3.12` works without them only by luck.

## Style and types, too
easy | 8 | ruff, mypy
part: Pass or fail

Write a workflow for every push with a job `check`. After checkout and the installation of `requirements.txt` it runs three commands, each as a step of its own and in this order: `ruff check .`, `mypy app`, `pytest`.

```ci tests
push to main: check == success
push to main: step "Run ruff check ." of check == success
push to main: step "Run mypy app" of check == success
push to main, ruff fails: check == failure
push to main, ruff fails: check ran "pytest" == no
push to main, mypy fails: check ran "pytest" == no
```

### Question
Why should the fast checks come before the tests?

### Logic
1. Checkout, install, then the three checks.
2. `ruff` needs two seconds and `pytest` a minute. If the style is wrong, you know it at once.
3. As steps of their own, you see in the overview which one failed.

### Code
```ci
on: push

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: ruff check .
      - run: mypy app
      - run: pytest
```
`ruff` finds unused imports and typical mistakes, `mypy` finds a text where a number is expected. Both do that without running the program.

## Always green
medium | 7 | exit code
kind: bug
part: Pass or fail

The desk is proud: the tests have been green for four months. Then somebody notices that a test has been failing for weeks. Click the line that hides it, then repair the workflow.

```ci buggy
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest || true #!bug
      - run: echo "Tests are done"
```
```ci tests
push to main: test == success
push to main, pytest fails: test == failure
```

### Question
Which exit code does the step have when a test fails?

### Logic
1. `a || b` means: run b if a fails.
2. `true` always succeeds, so the whole line always ends with 0.
3. Without `|| true`, the number of `pytest` counts.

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
      - run: echo "Tests are done"
```
Such a line is usually added "only for today", so that a red run stops being annoying. When you review code written by an AI, look for `|| true` and `continue-on-error` first.

## Keep the log and the failure
hard | 8 | pipefail
part: Pass or fail

Write a workflow for every push with a job `test`: checkout, install `requirements.txt`, then `pytest | tee log.txt` as one step, so that the output is also in a file. When a test fails, the job must fail. Do it with one setting of the step.

```ci tests
push to main: test == success
push to main: test ran "pytest" == yes
push to main, pytest fails: test == failure
```

### Question
Whose exit code counts in `pytest | tee log.txt`? What does GitHub change when you name the shell?

### Logic
1. In a chain with `|`, the last program decides, and `tee` always succeeds.
2. `set -o pipefail` changes that.
3. If a step says `shell: bash`, GitHub switches this on for you. Without the line it does not, although the shell is bash in both cases.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest | tee log.txt
        shell: bash
```
For a whole file you can set it once at the top:
`defaults:` with `run:` and `shell: bash` below it. Many teams have this in every workflow.

## What does the log mean
easy | 5 | debugging
kind: match
part: Reading a red run
labels: no checkout | not installed | the code is wrong | script not executable

What is the most likely reason?

```pairs
bash: ruff: command not found => not installed | Exit code 127 always means that the program does not exist here
Could not open requirements file: No such file or directory => no checkout | The file is in the repository, but the runner does not have it
1 failed, 41 passed => the code is wrong | Everything was there, and a test said no
./scripts/deploy.sh: Permission denied => script not executable | Exit code 126. git has to know that the file may be run
python: can't open file 'app/main.py' => no checkout | Again a file that is part of the code
```

### Question
Is something missing on the computer, or did a program run and say no?

### Logic
1. A missing file of the project: the code is not there.
2. A missing command: it was not installed in this job.
3. Numbers of tests: the tools work, and the code does not.

### Code
For `Permission denied`, run `git update-index --chmod=+x scripts/deploy.sh` once and commit it. On Windows this happens to nearly everybody.

## Repair it from the log
medium | 9 | debugging
kind: bug
part: Reading a red run

The step `Style` fails with "ruff: command not found", although ruff is in the list. Click the line that comes too early, then repair the workflow without installing anything twice.

```ci buggy
on: push

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - name: Style #!bug
        run: ruff check .
      - name: Install
        run: pip install -r requirements.txt
      - name: Tests
        run: pytest
```
```ci tests
push to main: check == success
push to main: step "Style" of check == success
push to main: step "Tests" of check == success
push to main, ruff fails: step "Install" of check == success
push to main, ruff fails: step "Tests" of check == skipped
push to main: time == 1:39
```

### Question
In which order do the steps run? What does the computer have at the moment when `Style` starts?

### Logic
1. Steps run strictly from top to bottom.
2. When `Style` runs, only the code is there.
3. Move `Install` above it.

### Code
```ci
on: push

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - name: Install
        run: pip install -r requirements.txt
      - name: Style
        run: ruff check .
      - name: Tests
        run: pytest
```
With `name:` the overview shows short words instead of commands. Use it as soon as a job has more than three steps.

## Who wins the race
medium | 5 | exit code, steps
kind: trace
part: Pass or fail

Three jobs, and in all three a test fails. How does each job end?

```ci setup
push to main, pytest fails
```
```ci trace
on: push

jobs:
  one:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install pytest
      - run: |
          pytest
          echo "finished"
  two:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install pytest
      - run: pytest | tee log.txt
  three:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install pytest
      - run: |
          if pytest; then
            echo "good"
          else
            echo "bad"
          fi
```
```out
one: failure
two: success
three: success
```

### Question
For each job: which command decides about the exit code of the step?

### Logic
1. In `one`, the script stops at `pytest`. The `echo` never runs.
2. In `two`, `tee` decides, and it succeeds.
3. In `three`, `if` has looked at the failure. For the shell that is dealt with, and the last `echo` succeeds.

### Code
Two of three jobs are green although a test failed. If you want to say something and still fail, add `exit 1` after the `echo "bad"`.
