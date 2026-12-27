---
title: Images and versions
about: Build an image once, give it a name that never lies, and test against a real database
minutes: 30
---
What exactly goes to the server? If it is "the code from main", then nobody can say afterwards what was running. The answer today is usually an **image**: a package with your program, Python, all the libraries and the system files that it needs. It runs the same way everywhere.

If you have not met Docker yet: the lesson on containers in the backend course explains how to write a `Dockerfile`. Here it is about what the pipeline does with it.

## Build and upload an image

Four steps: log in, build, name, upload. The place where images are stored is called a **registry**. `ghcr.io` belongs to GitHub, so the token of the job is enough:

```ci run push to main
on:
  push:
    branches: [main]

permissions:
  contents: read
  packages: write

jobs:
  image:
    runs-on: ubuntu-latest
    env:
      IMAGE: ghcr.io/desk/api:${{ github.sha }}
    steps:
      - uses: actions/checkout@v7
      - run: echo "$TOKEN" | docker login ghcr.io -u desk --password-stdin
        env:
          TOKEN: ${{ github.token }}
      - run: docker build -t "$IMAGE" .
      - run: docker push "$IMAGE"
```
```out
push to main: success in 1:18
  image: success, 0:00 to 1:18
    ok      actions/checkout@v7
    ok      Run echo "$TOKEN" | docker login ghcr.io -u desk --password-stdin
            Login Succeeded
    ok      Run docker build -t "$IMAGE" .
            naming to ghcr.io/desk/api:this commit
    ok      Run docker push "$IMAGE"
            this commit: pushed
```

`--password-stdin` reads the password from the input. With `-p` it would be visible in the list of processes.

There are ready-made actions for the same thing: `docker/login-action` and `docker/build-push-action`. They can also cache the layers of the image, so that only the changed parts are built again.

## A name that never lies

The part after the colon is the **tag**. You can move it: today `latest` is this image, tomorrow another one. That is comfortable, and dangerous:

| Tag | Can it change? | Good for |
|---|---|---|
| `latest` | Every day | Trying something out |
| `v1.4.0` | It should not | People: "we are on 1.4.0" |
| the commit, `9f2c...` | Never | Machines: exactly this code |
| the digest, `@sha256:...` | Impossible | Proof |

If production runs `latest`, then "restart the server" can mean "install another version", and nobody notices. So deploy with the commit or the digest, and use `latest` at most as an additional name.

The second rule: **build once**. The image that was tested on staging is the same one that goes to production. If you build again, you may get newer versions of the libraries, and so something nobody has tested. For the same reason the versions in `requirements.txt` should be exact, for example `fastapi==0.128.0`. A lock file does this for all the packages behind them as well.

## A real database next to the tests

A test that only plays with a pretend database misses the mistakes in your SQL. `services` starts helpers next to the job, for example PostgreSQL:

```ci run push to main
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:18
        env:
          POSTGRES_PASSWORD: test
        ports: ["5432:5432"]
        options: >-
          --health-cmd pg_isready
          --health-interval 5s
          --health-retries 10
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest
        env:
          DATABASE_URL: postgresql://postgres:test@localhost:5432/postgres
```
```out
push to main: success in 1:37
  test: success, 0:00 to 1:37
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
```

- `ports` makes the database reachable under `localhost`.
- The `--health` options make the job **wait** until the database really answers. Without them the first test sometimes comes too early, and you have a test that fails on every tenth run.
- The password may stand there. This database lives for three minutes, and nobody else can reach it.

# Practice

## Build it on main
medium | 12 | docker, registry
part: Build and upload an image

Write a workflow for pushes to `main` with a job `image`: checkout, log in to `ghcr.io`, build `ghcr.io/desk/api` with the full commit as the tag, and push it. The job may read the code and write packages, and nothing else.

```ci tests
push to main: image == success
push to main: pushed == ghcr.io/desk/api:this commit
push to main: token of image == contents: read, packages: write
push to fees: runs == no
```

### Question
In which order: build, log in, push? And who may upload?

### Logic
1. `permissions` with `contents: read` and `packages: write`.
2. Log in: `echo "$TOKEN" | docker login ghcr.io -u desk --password-stdin`, with `TOKEN` from `github.token`.
3. `docker build -t name:tag .`, with the dot for "this folder".
4. `docker push name:tag`, with exactly the same name.

### Code
```ci
on:
  push:
    branches: [main]

permissions:
  contents: read
  packages: write

jobs:
  image:
    runs-on: ubuntu-latest
    env:
      IMAGE: ghcr.io/desk/api:${{ github.sha }}
    steps:
      - uses: actions/checkout@v7
      - run: echo "$TOKEN" | docker login ghcr.io -u desk --password-stdin
        env:
          TOKEN: ${{ github.token }}
      - run: docker build -t "$IMAGE" .
      - run: docker push "$IMAGE"
```
The name stands in one place only. If you type it three times, one of them is wrong some day.

## With ready-made actions
medium | 10 | docker, actions
part: Build and upload an image

The same with actions. On a push to `main` and on pull requests, the job `image` does a checkout, logs in with `docker/login-action@v4` (inputs `registry`, `username`, `password`) and builds with `docker/build-push-action@v7` (inputs `context: .`, `push`, `tags`). The tag is `ghcr.io/desk/api:<commit>`. In a pull request the image is only built, not uploaded.

```ci tests
push to main: pushed == ghcr.io/desk/api:this commit
pull request: image == success
pull request: pushed == nothing
```

### Question
How do you turn "this is not a pull request" into `true` or `false`?

### Logic
1. `push:` of the action accepts an expression.
2. `${{ github.event_name != 'pull_request' }}` is true on main and false in a pull request.
3. Building in the pull request is still useful: you see at once when the Dockerfile is broken.

### Code
```ci
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read
  packages: write

jobs:
  image:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ github.token }}
      - uses: docker/build-push-action@v7
        with:
          context: .
          push: ${{ github.event_name != 'pull_request' }}
          tags: ghcr.io/desk/api:${{ github.sha }}
```
You could also give the login step an `if`, so that a pull request does not log in at all.

## Which name for which purpose
easy | 4 | tags, digest
kind: match
part: A name that never lies
labels: latest | version tag | commit | digest

```pairs
Production must run exactly the image that was tested, even if somebody moves a tag => digest | It is calculated from the content. Another image has another digest
A trader asks which release is running => version tag | People can remember v1.4.0
A quick try on your own laptop => latest | If it is the wrong one, nothing happens
The pipeline builds an image for every push and needs a name without asking anybody => commit | It is unique and leads directly to the code
```

Which name fits best?

### Question
Who reads the name: a person or a machine? And what happens if it points to something else tomorrow?

### Logic
1. For proof: the digest.
2. For people: a version.
3. For the automatic chain: the commit.
4. For playing: latest.

### Code
You can give one image several names. A release often gets three: the commit, `v1.4.0`, and `latest`.

## The restart that changed the version
medium | 5 | tags
kind: choice
part: A name that never lies

A server of the desk runs `api:latest`. On Tuesday it is restarted because of a new memory module. Afterwards prices are rounded differently, although nobody has deployed anything. What happened?

```choices
+ On restart it fetched the newest image called latest | Somebody had built a new one since
- The memory module was faulty | Then there would be crashes, not a cleanly different rounding
- Python rounds differently after a restart | The same code gives the same result
- The cache of the pipeline was old | The pipeline did not run at all
```

### Question
What does the server do with the name when it starts again?

### Logic
1. The name stayed the same, but it points to another image.
2. The restart was therefore an unnoticed deployment.
3. With the commit as the tag, the same version would have come back.

### Code
It gets worse with several servers: one was restarted, the others were not, and now two versions are trading at the same time.

## Name of the next version
medium | 14 | versions, sorting
part: A name that never lies

Versions look like `v1.4.0`: large, middle, small. Write `next_version(tags, change)`. Take the highest of the tags that have exactly this form (ignore others), and raise it: `"breaking"` raises the first number, `"feature"` the second, `"fix"` the third. The numbers behind it become 0. Without any tag it starts at `v0.1.0`.

```py tests
next_version(["v1.4.0", "v1.3.9"], "fix") == "v1.4.1"
next_version(["v1.9.0", "v1.10.0", "v1.2.0"], "feature") == "v1.11.0"
next_version(["v1.4.7"], "breaking") == "v2.0.0"
next_version(["nightly", "v2", "v1.0.0-rc1", "v0.9.3"], "fix") == "v0.9.4"
next_version([], "feature") == "v0.1.0"
next_version(["test"], "breaking") == "v0.1.0"
```

### Question
Which is larger, `v1.9.0` or `v1.10.0`? And what does a comparison of texts say?

### Logic
1. As texts, "v1.9.0" is larger, because 9 comes after 1. So you need numbers.
2. `re.fullmatch(r"v(\d+)\.(\d+)\.(\d+)", tag)` takes only the right form.
3. Tuples of three numbers compare correctly, and `max` finds the highest.
4. Raise it and set the rest to 0.

### Code
```py
import re

def next_version(tags, change):
    found = [re.fullmatch(r"v(\d+)\.(\d+)\.(\d+)", t) for t in tags]
    versions = [tuple(int(x) for x in m.groups()) for m in found if m]
    if not versions:
        return "v0.1.0"
    large, middle, small = max(versions)
    if change == "breaking":
        return f"v{large + 1}.0.0"
    if change == "feature":
        return f"v{large}.{middle + 1}.0"
    return f"v{large}.{middle}.{small + 1}"
```
This scheme is called **semantic versioning**. The promise: as long as the first number stays the same, nothing breaks for the others.

## A database for the tests
medium | 10 | services
part: A real database next to the tests

Write a workflow for every push with a job `test`. Next to it runs the service `postgres` with the image `postgres:18`, the variable `POSTGRES_PASSWORD: test` and the port `5432:5432`. Steps: checkout, install `requirements.txt`, `pytest` with the variable `DATABASE_URL` set to `postgresql://postgres:test@localhost:5432/postgres`.

```ci given
pytest needs the service postgres
pytest needs DATABASE_URL
```
```ci tests
push to main: test == success
push to main: test ran "pytest" == yes
```

### Question
On which level does `services` stand: at the workflow, the job, or the step?

### Logic
1. At the job, next to `steps`.
2. Below it the name of the service, then `image`, `env` and `ports`.
3. The tests find the address in `DATABASE_URL`.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:18
        env:
          POSTGRES_PASSWORD: test
        ports: ["5432:5432"]
        options: >-
          --health-cmd pg_isready
          --health-interval 5s
          --health-retries 10
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest
        env:
          DATABASE_URL: postgresql://postgres:test@localhost:5432/postgres
```
The options for the health check were not asked for, but take them along every time.

## Every tenth run is red
medium | 5 | flaky, services
kind: choice
part: A real database next to the tests

A job with PostgreSQL next to it fails about every tenth time with "connection refused", and always at the first test. What is the right repair?

```choices
+ Give the service health options | Then the steps wait until the database really answers
- Start failed runs again by hand | Everybody gets used to ignoring red runs
- Add a step with sleep 60 before the tests | Too long most of the time, and still too short some day
- Leave the first test out | Then the second test is the first one
```

### Question
What is different on the bad runs?

### Logic
1. The database needs a few seconds to start, sometimes more.
2. The job starts the steps as soon as the container exists, not when it answers.
3. So you need a condition ("it answers") instead of a time.

### Code
The same principle applies in every program: wait for the state, not for a fixed time.

## Not the same package
hard | 6 | build once
kind: bug
part: A name that never lies

After the tests on staging everything was fine, but in production there was another version of a library. Click the line that is to blame, then repair the workflow so that production gets the image that was built and tested in the first job.

```ci given
deploy.sh needs DEPLOY_KEY
```
```ci buggy
on:
  push:
    branches: [main]

permissions:
  contents: read
  packages: write

env:
  IMAGE: ghcr.io/desk/api:${{ github.sha }}
  DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}

jobs:
  staging:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: echo "${{ github.token }}" | docker login ghcr.io -u desk --password-stdin
      - run: docker build -t "$IMAGE" .
      - run: docker push "$IMAGE"
      - run: ./scripts/deploy.sh staging "$GITHUB_SHA"

  production:
    needs: staging
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: echo "${{ github.token }}" | docker login ghcr.io -u desk --password-stdin
      - run: docker build -t "$IMAGE" . && docker push "$IMAGE" #!bug
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
```ci tests
push to main: version on production == this commit
push to main: production ran "docker build" == no
push to main: production ran "docker push" == no
push to main: staging ran "docker push" == yes
```

### Question
How often is the image built? Can two builds of the same commit differ?

### Logic
1. The second build fetches the libraries again. If one appeared in between, it is in there.
2. It is even stored under the same name, so the tested image is gone.
3. Production only has to deploy what is there.

### Code
```ci
on:
  push:
    branches: [main]

permissions:
  contents: read
  packages: write

env:
  IMAGE: ghcr.io/desk/api:${{ github.sha }}
  DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}

jobs:
  staging:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: echo "${{ github.token }}" | docker login ghcr.io -u desk --password-stdin
      - run: docker build -t "$IMAGE" .
      - run: docker push "$IMAGE"
      - run: ./scripts/deploy.sh staging "$GITHUB_SHA"

  production:
    needs: staging
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
One more thing is not nice here: the key stands at the top and is visible to everything. In a real review you would mention that, too.
