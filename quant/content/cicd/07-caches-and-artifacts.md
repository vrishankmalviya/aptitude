---
title: Caches and artifacts
about: Do not download the same thing a hundred times, and hand files from job to job safely
minutes: 30
---
A runner forgets everything. There are two ways to keep files, and they are mixed up all the time:

| | Cache | Artifact |
|---|---|---|
| What for | To be **faster** next time | To **hand on** a result |
| Example | Downloaded packages | The built package, a report |
| If it is missing | Slower, but still correct | The next job cannot work |
| Who gets it | Later runs | Later jobs of this run, and you by download |

## A cache for packages

The simplest way is one line, because `setup-python` has a cache built in:

```ci run push to main / push to main, again
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: "3.13"
          cache: pip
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
push to main, again: success in 1:16
  test: success, 0:00 to 1:16
    ok      actions/checkout@v7
    ok      actions/setup-python@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff (from the cache)
    ok      Run pytest
            42 passed in 58.21s
```

"Again" means: the same thing a second time. Then installing is much faster, because pip finds its downloads in the cache.

Note the order: checkout has to come **first**. The cache looks at `requirements.txt` to find out whether it still fits.

## The key decides

With `actions/cache` you do it by hand, for any folder:

```ci run push to main / push to main, again
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/cache@v5
        with:
          path: ~/.cache/pip
          key: pip-${{ hashFiles('requirements.txt') }}
          restore-keys: pip-
      - run: pip install -r requirements.txt
```
```out
push to main: success in 0:38
  test: success, 0:00 to 0:38
    ok      actions/checkout@v7
    ok      actions/cache@v5
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
push to main, again: success in 0:14
  test: success, 0:00 to 0:14
    ok      actions/checkout@v7
    ok      actions/cache@v5
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff (from the cache)
```

The **key** is the name under which the folder is stored. `hashFiles` turns the content of the file into a short text: if one letter changes, the key is a different one.

1. Is there a cache with exactly this key? Then take it, and store nothing at the end.
2. If not: is there one whose name begins with one of the `restore-keys`? Take the newest. It is a little old, but better than nothing.
3. At the end of a successful job, the folder is stored under the new key.

A cache under one key never changes again. This explains the most frequent mistake: with `key: pip` you store once, and from then on you get the state of the first day.

> **For results that must be right**, a cache is a danger. Never put into a cache what decides about correctness, for example computed prices with a key that does not contain the date and the code.

## Hand files on with artifacts

`build` makes a package, `check` needs it. Both have their own computer:

```ci run push to main
on: push

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install build
      - run: python -m build
      - uses: actions/upload-artifact@v7
        with:
          name: package
          path: dist/
          if-no-files-found: error

  check:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v8
        with:
          name: package
          path: dist
      - run: ls dist
```
```out
push to main: success in 0:55
  build: success, 0:00 to 0:47
    ok      actions/checkout@v7
    ok      Run pip install build
            Successfully installed build
    ok      Run python -m build
            Successfully built desk-1.0-py3-none-any.whl
    ok      actions/upload-artifact@v7
  check: success, 0:47 to 0:55
    ok      actions/download-artifact@v8
    ok      Run ls dist
            desk-1.0-py3-none-any.whl
```

Three details that cost time:

- If you upload the folder `dist/`, the files are in the artifact **without** the folder. So say where they should go when you download: `path: dist`.
- If nothing was found, there is only a warning, and the step is green. `if-no-files-found: error` makes it honest.
- Two jobs may not upload under the same name. In a matrix, put the value into the name: `report-${{ matrix.python }}`.

A test report is most interesting when the tests **failed**. So its upload needs `if: always()`.

# Practice

## Cache or artifact
easy | 4 | cache, artifact
kind: match
part: Hand files on with artifacts
labels: cache | artifact | neither

What do you use?

```pairs
The wheel that deploy will put on the server => artifact | The next job needs exactly this file
pip's downloaded packages => cache | Without them it only takes longer
The coverage report that you want to look at => artifact | You can download it from the page of the run
The password for the server => neither | That is a secret. Anybody who can read the project can download artifacts
Compiled parts of a C++ project, to build faster next time => cache | If they are missing, everything is compiled again
```

### Question
What happens if the file is suddenly missing: slower, or broken?

### Logic
1. Slower: cache.
2. Broken: artifact.
3. Nobody may see it: neither.

### Code
Caches can be deleted by GitHub at any time, for example after 7 days without use. If your workflow only works with a full cache, it is broken already.

## Faster the second time
easy | 7 | cache
part: A cache for packages

Write a workflow for every push with a job `test`: checkout, Python `"3.13"` with the cache for pip switched on, install `requirements.txt`, `pytest`.

```ci tests
push to main: test == success
push to main, again: test == success
push to main, again: under 1:20 == yes
push to main, again: log of test has "from the cache" == yes
```

### Question
Which single line below `with:` switches the cache on?

### Logic
1. It is an input of `setup-python`: `cache: pip`.
2. The action has to find `requirements.txt`, so checkout comes first.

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
          cache: pip
      - run: pip install -r requirements.txt
      - run: pytest
```
You still need `pip install`. The cache holds the downloaded files, not the installed packages.

## Matched to nothing
easy | 5 | cache, checkout
kind: bug
part: A cache for packages

The step `setup-python` fails: "No file matched to requirements.txt, make sure you have checked out the target repository". Click the step that stands at the wrong place, then repair it.

```ci buggy
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/setup-python@v7
        with:
          python-version: "3.13"
          cache: pip
      - uses: actions/checkout@v7 #!bug
      - run: pip install -r requirements.txt
      - run: pytest
```
```ci tests
push to main: test == success
push to main, again: log of test has "from the cache" == yes
```

### Question
What does the cache need to look at before it can decide?

### Logic
1. The cache depends on the content of `requirements.txt`.
2. Before the checkout, this file is not there.
3. So the checkout has to come first.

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
          cache: pip
      - run: pip install -r requirements.txt
      - run: pytest
```
Without `cache: pip` the wrong order would work. The mistake appears only when somebody wants to make things faster.

## The cache that never changes
medium | 8 | cache key
kind: bug
part: The key decides

A new package was added to `requirements.txt` weeks ago. Since then the cache has been of no use for it, and every run downloads it again. Click the line, then repair it so that the key follows the content of `requirements.txt` and still begins with `pip-`.

```ci buggy
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/cache@v5
        with:
          path: ~/.cache/pip
          key: pip-packages #!bug
      - run: pip install -r requirements.txt
```
```ci tests
push to main: cache keys == pip-<hash of requirements.txt>
push to main, again: log of test has "from the cache" == yes
```

### Question
When is a cache stored anew, and when is it not?

### Logic
1. If the key exists already, nothing is stored.
2. `pip-packages` has existed since the first day.
3. The key has to change exactly when the content should change: with the list of packages.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/cache@v5
        with:
          path: ~/.cache/pip
          key: pip-${{ hashFiles('requirements.txt') }}
      - run: pip install -r requirements.txt
```
For every cache, in every program, ask the same question: what does the content depend on? All of that belongs into the key.

## What belongs in the key
medium | 5 | cache key
kind: choice
part: The key decides

You store compiled parts of a C++ project. Which key is the best one?

```choices
+ System, compiler, hash of the build files | Everything that decides about the content
- The date of the day, for example 2026-03-02 | Changes every day, although nothing has changed, and not when the compiler changes at noon
- The number of the run | It is new every time, so there is never an exact hit
- Only the name of the project, nothing else | It never changes, so the content gets old
```

### Question
Which changes make the old files useless?

### Logic
1. Another system or another compiler: the files do not fit.
2. Other settings of the build: they do not fit either.
3. Date and number of the run have nothing to do with the content.

### Code
In practice: `key: build-${{ runner.os }}-gcc14-${{ hashFiles('CMakeLists.txt') }}`, with `restore-keys: build-${{ runner.os }}-gcc14-` for the next best one.

## Hand over the package
medium | 10 | artifacts
part: Hand files on with artifacts

Write a workflow for every push. The job `build`: checkout, `pip install build`, `python -m build`, then upload the folder `dist/` as the artifact `package`. The job `ship` waits for it, downloads the artifact into the folder `dist`, and runs `ls dist`. If there is nothing to upload, `build` must fail.

```ci tests
push to main: artifacts == package
push to main: files in package == desk-1.0-py3-none-any.whl
push to main: log of ship has "desk-1.0-py3-none-any.whl" == yes
push to main: order == build > ship
push to main, build prints "nothing to do": build == failure
```

### Question
Which name do both jobs have to use? What tells the upload to be strict?

### Logic
1. `upload-artifact` with `name: package`, `path: dist/` and `if-no-files-found: error`.
2. `ship` has `needs: build`, otherwise it looks for the artifact too early.
3. `download-artifact` with the same `name` and `path: dist`.

### Code
```ci
on: push

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install build
      - run: python -m build
      - uses: actions/upload-artifact@v7
        with:
          name: package
          path: dist/
          if-no-files-found: error

  ship:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v8
        with:
          name: package
          path: dist
      - run: ls dist
```
`ship` needs no checkout. It should work with the built package and not with the code. That way you ship exactly what was built.

## The report of the bad days
medium | 9 | artifacts, always()
part: Hand files on with artifacts

Write a workflow for every push with a job `test`: checkout, install `requirements.txt`, `pytest --junitxml report.xml`, and then the upload of `report.xml` as the artifact `report`, **also** when a test fails.

```ci tests
push to main: test == success
push to main: artifacts == report
push to main, pytest fails: test == failure
push to main, pytest fails: artifacts == report
push to main, pytest fails: files in report == report.xml
```

### Question
What happens to a step after a failed one? Which condition changes that?

### Logic
1. After the failure of `pytest`, the upload would be skipped.
2. `if: always()` runs it in every case.
3. The job stays red, as it should.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest --junitxml report.xml
      - uses: actions/upload-artifact@v7
        if: always()
        with:
          name: report
          path: report.xml
```
Without the condition you would have a report for every run that nobody needs to look at, and none for the others.

## Two reports, one name
medium | 8 | matrix, artifacts
kind: bug
part: Hand files on with artifacts

The first version uploads its package, the second one fails with "an artifact with this name already exists". Click the line, then repair it so that the artifacts are called `package-3.12` and `package-3.13`.

```ci buggy
on: push

jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python: ["3.12", "3.13"]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: ${{ matrix.python }}
      - run: pip install build
      - run: python -m build
      - uses: actions/upload-artifact@v7
        with:
          name: package #!bug
          path: dist/
```
```ci tests
push to main: build == success
push to main: artifacts == package-3.12, package-3.13
```

### Question
What is different between the two jobs, and how do you get it into the name?

### Logic
1. All jobs of a run share the same space for artifacts.
2. A name may appear only once.
3. The value of the matrix makes it unique.

### Code
```ci
on: push

jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python: ["3.12", "3.13"]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: ${{ matrix.python }}
      - run: pip install build
      - run: python -m build
      - uses: actions/upload-artifact@v7
        with:
          name: package-${{ matrix.python }}
          path: dist/
```
To get all of them at once: `download-artifact` with `pattern: package-*` and `merge-multiple: true`.

## A cache of your own
medium | 14 | hashing, cache key
part: The key decides

Write what `actions/cache` does. `find(store, key, prefixes)`: `store` is a list of `(name, content)` in the order in which they were stored. If `key` is there, return `(content, True)`. Otherwise go through `prefixes` in their order, and for the first one that fits a name, return `(content of the newest one that fits, False)`. If nothing fits, return `(None, False)`.

```py tests
find([("pip-aa", 1), ("pip-bb", 2)], "pip-aa", ["pip-"]) == (1, True)
find([("pip-aa", 1), ("pip-bb", 2)], "pip-cc", ["pip-"]) == (2, False)
find([("pip-aa", 1), ("npm-bb", 2)], "pip-cc", ["pip-", "npm-"]) == (1, False)
find([("npm-bb", 2)], "pip-cc", ["pip-", "npm-"]) == (2, False)
find([], "pip-cc", ["pip-"]) == (None, False)
find([("pip-aa", 1)], "pip", []) == (None, False)
```

### Question
Why does the result say whether the hit was exact?

### Logic
1. First look for the exact name.
2. Then go through the prefixes. The order of the prefixes counts more than the age.
3. Within a prefix, the newest wins: search the list from behind.
4. Only after an inexact hit must something be stored at the end. That is why the caller has to know.

### Code
```py
def find(store, key, prefixes):
    for name, content in store:
        if name == key:
            return content, True
    for prefix in prefixes:
        for name, content in reversed(store):
            if name.startswith(prefix):
                return content, False
    return None, False
```
The rule "an exact hit is final" is what makes a wrong key so persistent.
