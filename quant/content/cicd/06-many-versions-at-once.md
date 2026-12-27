---
title: Many versions at once
about: One job for several versions and systems, leaving out combinations, and splitting slow tests
minutes: 25
---
Your library is used with Python 3.12 and 3.13. Your C++ code has to run with two compilers. Do you copy the job for each one? No: you describe it once, and give it a list.

## A matrix

```ci run push to main
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python: ["3.12", "3.13", "3.14"]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: ${{ matrix.python }}
      - run: pip install -r requirements.txt
      - run: pytest
```
```out
push to main: success in 1:40
  test (3.12): success, 0:00 to 1:40
    ok      actions/checkout@v7
    ok      actions/setup-python@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
  test (3.13): success, 0:00 to 1:40
    ok      actions/checkout@v7
    ok      actions/setup-python@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
  test (3.14): success, 0:00 to 1:40
    ok      actions/checkout@v7
    ok      actions/setup-python@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
```

One job became three, each with its own computer. `python` is a name that you choose, and `matrix.python` is the value of this one. With two lists you get **every combination**: three versions and two systems make six jobs.

Everything that waits with `needs: test` waits for all of them.

## Leave out, add, stop early

| Key | Meaning |
|---|---|
| `exclude` | Take these combinations out again |
| `include` | Add single combinations, or give existing ones an additional value |
| `fail-fast: false` | Do not stop the others when one fails |
| `max-parallel: 2` | At most two at the same time |

`fail-fast` is **on** if you write nothing. As soon as one is red, GitHub stops all the others:

```ci run push to main, pytest fails on 3.12
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python: ["3.12", "3.13"]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: ${{ matrix.python }}
      - run: pip install -r requirements.txt
      - run: pytest
```
```out
push to main, pytest fails on 3.12: failure in 1:10
  test (3.12): failure, 0:00 to 1:10
    ok      actions/checkout@v7
    ok      actions/setup-python@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    failed  Run pytest
            FAILED tests/test_fees.py::test_round_trip - assert 2.4 == 2.5
            1 failed, 41 passed in 29.10s
            Error: Process completed with exit code 1.
  test (3.13): cancelled, 0:00 to 1:10, another one of the group failed
    ok      actions/checkout@v7
    ok      actions/setup-python@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    stopped Run pytest
```

That saves minutes, but you do not learn whether 3.13 works. For versions you usually want to know that, so `fail-fast: false` is the better choice there.

## Split slow tests

A matrix does not have to be about versions. If the tests take 20 minutes, let four computers do a quarter each. The list is then simply `[1, 2, 3, 4]`:

```ci
strategy:
  matrix:
    part: [1, 2, 3, 4]
steps:
  - run: python scripts/run_part.py ${{ matrix.part }} 4
```

The question is how to split them fairly. If you go by the number of files, one computer gets all the slow ones. Better: remember how long each file took, begin with the longest, and always give the next one to the computer that has the least to do. That is a **greedy** method, and with a heap it is fast.

# Practice

## Three versions
easy | 9 | matrix
part: A matrix

Write a workflow for every push with a job `test` that runs for the Python versions `"3.12"`, `"3.13"` and `"3.14"`: checkout, setup-python with the version, install `requirements.txt`, `pytest`.

```ci tests
push to main: group of test == 3.12, 3.13, 3.14
push to main: test == success
push to main: log of test has "CPython (3.14)" == yes
push to main: log of test has "CPython (3.12)" == yes
```

### Question
What is the same in all three, and which single value is different?

### Logic
1. `strategy:` and below it `matrix:` stand at the job.
2. The list gets a name, for example `python`.
3. Where the version is needed, you write `${{ matrix.python }}`.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python: ["3.12", "3.13", "3.14"]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: ${{ matrix.python }}
      - run: pip install -r requirements.txt
      - run: pytest
```
Without quotation marks, 3.10 would turn into 3.1 again. In a matrix this happens most often.

## Count the jobs
medium | 5 | matrix, exclude, include
kind: choice
part: Leave out, add, stop early

```ci
strategy:
  matrix:
    os: [ubuntu-latest, windows-latest]
    python: ["3.12", "3.13", "3.14"]
    exclude:
      - os: windows-latest
        python: "3.12"
    include:
      - os: macos-latest
        python: "3.14"
```

How many jobs start?

```choices
+ 6 | 2 times 3 are 6, one is taken out, one is added
- 7 | The excluded one still has to be taken away
- 5 | The one with macOS comes on top
- 8 | include adds only this one combination, not a whole system
```

### Question
First all combinations, then take out, then add. What do you get?

### Logic
1. 2 x 3 = 6.
2. `exclude` removes Windows with 3.12: 5.
3. `include` adds macOS with 3.14: 6.

### Code
`include` adds a new combination here, because macOS is not in the list. If the values fit an existing combination, it would only get additional values.

## Two compilers for the order book
medium | 10 | matrix, exclude
part: Leave out, add, stop early

Write a workflow for every push with a job `build` for the C++ order book. The matrix has `compiler` with `gcc` and `clang`, and `mode` with `debug` and `release`. The combination of `clang` and `debug` is not needed. After the checkout, one step runs `bash scripts/build.sh <compiler> <mode>`. If one of them fails, the others must go on.

```ci given
scripts/build.sh: build the order book with $1 in mode $2
```

```ci tests
push to main: group of build == gcc, debug, gcc, release, clang, release
push to main: build ran "build.sh clang release" == yes
push to main: build ran "build.sh clang debug" == no
push to main, build.sh fails on gcc: result == failure
push to main, build.sh fails on gcc: build (clang, release) == success
```

### Question
Which three things stand below `strategy`?

### Logic
1. `matrix` with the two lists.
2. `exclude` inside `matrix`, a list with one combination.
3. `fail-fast: false` stands next to `matrix`, not inside it.

### Code
```ci
on: push

jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        compiler: [gcc, clang]
        mode: [debug, release]
        exclude:
          - compiler: clang
            mode: debug
    steps:
      - uses: actions/checkout@v7
      - run: bash scripts/build.sh ${{ matrix.compiler }} ${{ matrix.mode }}
```
Real order books are built in at least two ways: fast for production, and with a sanitizer to find mistakes with memory. A matrix is made for that.

## Which one is really broken
medium | 6 | fail-fast
kind: bug
part: Leave out, add, stop early

The team wants to know every time which versions work. But after a failure, the other ones are always "cancelled". Click the line that is responsible, then repair it.

```ci buggy
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: true #!bug
      matrix:
        python: ["3.12", "3.13", "3.14"]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: ${{ matrix.python }}
      - run: pip install -r requirements.txt
      - run: pytest
```
```ci tests
push to main, pytest fails on 3.12: test (3.12) == failure
push to main, pytest fails on 3.12: test (3.13) == success
push to main, pytest fails on 3.12: test (3.14) == success
push to main: test == success
```

### Question
What does `fail-fast` do when one of the group is red?

### Logic
1. With `true`, one failure stops the rest.
2. With `false`, all of them run to the end.
3. Deleting the line is not enough, because `true` is the default.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        python: ["3.12", "3.13", "3.14"]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: ${{ matrix.python }}
      - run: pip install -r requirements.txt
      - run: pytest
```
The whole run is still red, and the merge is still blocked. You only learn more.

## Deploy once, not three times
medium | 8 | matrix, needs
part: A matrix

Write a workflow for every push. The job `test` runs for `"3.12"` and `"3.13"`: checkout, setup-python with this version, `pip install pytest`, `pytest`. The job `deploy` runs `echo "Deploying"` exactly once, after all of them went well.

```ci tests
push to main: jobs == test (3.12), test (3.13), deploy
push to main: group of deploy == deploy
push to main, pytest fails on 3.13: deploy == skipped
```

### Question
Does `deploy` belong into the matrix job or next to it?

### Logic
1. A step in the matrix job would run once per version.
2. A job of its own runs once.
3. `needs: test` waits for the whole group.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python: ["3.12", "3.13"]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: ${{ matrix.python }}
      - run: pip install pytest
      - run: pytest

  deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - run: echo "Deploying"
```
Publishing from inside a matrix is a classic mistake: three jobs upload the same version, and two of them fail with "already exists".

## Fair parts
hard | 15 | greedy, heap
part: Split slow tests

Write `split(times, parts)`. `times` gives the seconds of each test file. Distribute the files over `parts` computers: longest file first, always to the computer with the smallest sum so far (if equal, the one with the lower number). The result is a list with one list of file names per computer. Files with the same time go in the order of their names.

```py tests
split({"a": 9, "b": 5, "c": 4, "d": 1}, 2) == [["a", "d"], ["b", "c"]]
split({"x": 3, "y": 3, "z": 3}, 3) == [["x"], ["y"], ["z"]]
split({"x": 3}, 2) == [["x"], []]
split({}, 2) == [[], []]
max(sum(range(1000)[int(n)] for n in part) for part in split({str(i): i for i in range(1000)}, 4)) <= 124876
```

### Question
In which order do you hand out the files, and how do you find the computer with the least to do?

### Logic
1. Sort by time, longest first, and then by name.
2. A heap with `(sum so far, number of the computer)` gives the least busy one at once.
3. Take it out, give it the file, and put it back with the new sum.

### Code
```py
import heapq

def split(times, parts):
    result = [[] for _ in range(parts)]
    heap = [(0, i) for i in range(parts)]
    for name in sorted(times, key=lambda n: (-times[n], n)):
        total, i = heapq.heappop(heap)
        result[i].append(name)
        heapq.heappush(heap, (total + times[name], i))
    return result
```
The result is not always the best possible one, but never more than a third worse. For the best one you would have to try all possibilities.

## When does it pay off
medium | 5 | cost, time
kind: choice
part: Split slow tests

Preparing a computer takes 1 minute, the tests take 12. What do you get if you split them over 12 computers instead of 4?

```choices
+ 2 minutes instead of 4, and 24 paid minutes instead of 16 | 1 + 12/12 against 1 + 12/4, times the number of computers
- 1 minute instead of 4, for the same price | The preparation stays, on every computer
- Nothing, because the tests are the same | They run side by side, so the wait gets shorter
- A third of the time and a third of the price | The price goes up, because each computer prepares itself again
```

### Question
How long does each computer work? How many minutes are paid together?

### Logic
1. With 4: each one works 1 + 3 = 4 minutes, together 16.
2. With 12: each one works 1 + 1 = 2 minutes, together 24.
3. You buy time with money, and each doubling brings less than the one before.

### Code
The preparation is the fixed cost. Making it smaller, for example with a cache, helps every one of the computers.
