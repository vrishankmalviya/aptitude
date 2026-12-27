---
title: Secrets and permissions
about: Where passwords belong, how they still get out, and why a job should be allowed very little
minutes: 30
---
A pipeline can do a lot: change code, publish packages, put a new version on the trading server. Whoever controls it controls all of that. So it is a target, and mistakes here are more expensive than anywhere else.

## Where a password belongs

Never into a file of the repository. Not even for a minute: git keeps every version, and there are programs that search public repositories for keys within seconds. If it has happened, there is only one repair: **make a new key** and switch the old one off. Deleting the line is not enough.

GitHub stores passwords under **Settings, Secrets**. A workflow reads them like this:

```ci run push to main
on: push

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh staging "$GITHUB_SHA"
        env:
          DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
```
```out
push to main: success in 0:27
  deploy: success, 0:00 to 0:27
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh staging "$GITHUB_SHA"
            this commit is live on staging
  live now: staging this commit, production v1
```

Three habits:

1. **Hand it over through `env`**, not inside the command line. Other programs on the computer can see command lines.
2. **Only at the step that needs it.** If it stands at the top of the file, every action of every job can read it.
3. A secret with the wrong name is not an error. It is simply **empty**.

GitHub replaces secrets in the log with `***`:

```ci run push to main
on: push

jobs:
  show:
    runs-on: ubuntu-latest
    steps:
      - run: echo "The key is $KEY"
        env:
          KEY: ${{ secrets.DEPLOY_KEY }}
```
```out
push to main: success in 0:06
  show: success, 0:00 to 0:06
    ok      Run echo "The key is $KEY"
            The key is ***
```

This is a net and not a wall. It only finds the exact text. Written backwards, cut into pieces, or encoded, the secret passes through.

## The token of the job

Besides your own secrets, every job gets a key from GitHub: `GITHUB_TOKEN`. It is new for each job and ends with it. With it a job can write a comment or upload a package, without a password of a person.

What it may do is written under `permissions`:

```ci run pull request
on: pull_request

permissions:
  contents: read

jobs:
  comment:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
    steps:
      - run: gh pr comment 7 --body "Tests are fine"
        env:
          GH_TOKEN: ${{ github.token }}
          GH_REPO: ${{ github.repository }}
```
```out
pull request: success in 0:07
  comment: success, 0:00 to 0:07
    ok      Run gh pr comment 7 --body "Tests are fine"
            gh pr comment: done
```

`gh` is GitHub's own command line program. It reads the key from `GH_TOKEN`. Normally it finds out from the code around it which repository is meant. There was no checkout here, so `GH_REPO` tells it.

The rule is **as little as possible**. At the top of the file `contents: read`, and more only for the one job that needs it. And note: as soon as you write **one** permission, all the others that you do not name are off.

| Permission | What for |
|---|---|
| `contents: read` | Get the code. Nearly every job needs it |
| `contents: write` | Push commits, make releases |
| `pull-requests: write` | Write comments on pull requests |
| `packages: write` | Upload images to ghcr.io |
| `id-token: write` | Ask for an identity, see below |

## No password at all

The safest password is one that does not exist. With **OIDC** a job proves who it is: GitHub signs a small document that says "I am the workflow deploy.yml of the repository desk/api, on the branch main". The cloud checks the signature and gives out an access that ends after an hour.

```ci run push to main
on: push

permissions:
  id-token: write
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: aws-actions/configure-aws-credentials@v6
        with:
          role-to-assume: arn:aws:iam::123456789012:role/desk-deploy
          aws-region: eu-west-1
```
```out
push to main: success in 0:06
  deploy: success, 0:00 to 0:06
    ok      aws-actions/configure-aws-credentials@v6
```

Compare: a stored key works for years, for anybody who has it, from everywhere. This one works for an hour, and only for this workflow. On the side of the cloud you have to state exactly **which** repository and branch may use the role. If you leave that open, any repository on GitHub can.

# Practice

## The key at the right place
easy | 8 | secrets, env
part: Where a password belongs

Write a workflow for pushes to `main` with a job `deploy`: checkout, then `./scripts/deploy.sh production "$GITHUB_SHA"`. The script reads the variable `DEPLOY_KEY`, which comes from the secret of the same name. Only this step may see it.

```ci given
deploy.sh needs DEPLOY_KEY
```
```ci tests
push to main: deploy == success
push to main: version on production == this commit
push to main: leaked == nothing
push to fees: runs == no
```

### Question
How does the value of a secret get into a variable of a single step?

### Logic
1. `env:` at the step, on the same level as `run:`.
2. `DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}`.
3. Checkout first, because the script is part of the code.

### Code
```ci
on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
        env:
          DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
```
If the variable were set at the job, the action in the first step could read it as well. The fewer eyes, the better.

## It says the key is missing
easy | 5 | secrets
kind: bug
part: Where a password belongs

`deploy.sh` says "DEPLOY_KEY is not set". In the settings, the secret is there. Click the line, then repair it.

```ci given
deploy.sh needs DEPLOY_KEY
```
```ci buggy
on: push

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh staging "$GITHUB_SHA"
        env:
          DEPLOY_KEY: ${{ secrets.DEPLOYKEY }} #!bug
```
```ci tests
push to main: deploy == success
push to main: version on staging == this commit
```

### Question
What does an expression return for a name that does not exist?

### Logic
1. The secret is called `DEPLOY_KEY`, with the underscore.
2. A wrong name gives an empty text and no error.
3. So the variable exists, but it is empty.

### Code
```ci
on: push

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh staging "$GITHUB_SHA"
        env:
          DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
```
In your own scripts, write `: "${DEPLOY_KEY:?is missing}"` at the top. Then the script stops at once with a clear message.

## The key was in a commit
medium | 5 | secrets, git
kind: order
part: Where a password belongs

Somebody has pushed the key of the broker to the repository. What do you do, and in which order?

```steps
Switch the key off at the broker and make a new one
Look in the broker's log whether somebody has used the old one
Store the new key as a secret and use it from there
Remove the key from the code
Add a check that stops commits with keys in them
```

### Question
What is the only step that really stops an attacker?

### Logic
1. As long as the old key works, everything else is decoration. So it comes first.
2. Then find out whether damage has been done.
3. Then get production working again, with the new key.
4. Tidying up and prevention come at the end.

### Code
Many people begin with deleting the line or rewriting the history. In that time, the key still works, and copies of the repository exist already. Programs for the last step are called gitleaks or trufflehog, and GitHub has "push protection".

## Read is enough
medium | 8 | permissions
part: The token of the job

Write a workflow for pull requests with two jobs. `test`: checkout, `pip install pytest`, `pytest`. `comment` starts after `test`, gets no code, and runs `gh pr comment 7 --body "Ready for review"`. `gh` needs `GH_TOKEN` and `GH_REPO`, as in the lesson. At the top of the file, only reading the code is allowed. `comment` may write to pull requests and nothing else.

```ci tests
pull request: test == success
pull request: messages == Ready for review
pull request: token of test == contents: read
pull request: token of comment == pull-requests: write
pull request, pytest fails: comment == skipped
```

### Question
What does a job get when it has its own `permissions`: those in addition to the ones at the top, or instead of them?

### Logic
1. `permissions:` at the top with `contents: read`.
2. The `permissions` of a job **replace** those at the top.
3. `comment` does not get the code, so it needs no `contents`.

### Code
```ci
on: pull_request

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install pytest
      - run: pytest

  comment:
    needs: test
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write
    steps:
      - run: gh pr comment 7 --body "Ready for review"
        env:
          GH_TOKEN: ${{ github.token }}
          GH_REPO: ${{ github.repository }}
```
`test` runs code that anybody can propose. That is exactly the job that should be allowed the least.

## Why is the checkout failing
medium | 7 | permissions
kind: bug
part: The token of the job

Since somebody made the job "safer", even the checkout fails: "repository not found". Click the line below which something is missing, then repair it.

```ci buggy
on: push

jobs:
  image:
    runs-on: ubuntu-latest
    permissions: #!bug
      packages: write
    steps:
      - uses: actions/checkout@v7
      - run: echo "$TOKEN" | docker login ghcr.io -u desk --password-stdin
        env:
          TOKEN: ${{ github.token }}
      - run: docker build -t ghcr.io/desk/api:$GITHUB_SHA .
      - run: docker push ghcr.io/desk/api:$GITHUB_SHA
```
```ci tests
push to main: image == success
push to main: pushed == ghcr.io/desk/api:this commit
push to main: token of image == contents: read, packages: write
```

### Question
What happens to all the permissions that you do not name?

### Logic
1. As soon as one is written, the others are off.
2. The checkout needs `contents: read`.
3. So both have to stand there.

### Code
```ci
on: push

jobs:
  image:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v7
      - run: echo "$TOKEN" | docker login ghcr.io -u desk --password-stdin
        env:
          TOKEN: ${{ github.token }}
      - run: docker build -t ghcr.io/desk/api:$GITHUB_SHA .
      - run: docker push ghcr.io/desk/api:$GITHUB_SHA
```
For a public repository the checkout would even work without the permission. That is why this mistake often shows up only at work.

## Hidden, but not safe
medium | 5 | log masking
kind: choice
part: Where a password belongs

GitHub hides secrets in the log. Which line would still show enough to use the key?

```choices
+ echo "$KEY" \| rev | It prints the text backwards. That is not the text GitHub looks for
- echo "$KEY" | Exactly the case that is replaced with ***
- echo "key: $KEY" | The secret inside a longer text is found as well
- curl -v with the key in the address | The address in the log contains the exact text, so it is replaced
```

### Question
What does GitHub look for when it hides something?

### Logic
1. It compares with the exact text of the secret.
2. Everything that changes this text slips through: backwards, base64, one letter per line.

### Code
So the protection helps against carelessness, and not against somebody who wants the key. Whoever may run code in a job that has the secret, has the secret.

## Ask for an identity
medium | 9 | oidc, permissions
part: No password at all

Write a workflow for pushes to `main` with a job `deploy`. It uses `aws-actions/configure-aws-credentials@v6` with the role `arn:aws:iam::123456789012:role/desk-deploy` and the region `eu-west-1`, and then `./scripts/deploy.sh production "$GITHUB_SHA"`. No stored key. The job is allowed exactly what it needs.

```ci given
deploy.sh needs AWS_SESSION_TOKEN
```
```ci tests
push to main: deploy == success
push to main: version on production == this commit
push to main: token of deploy == contents: read, id-token: write
```

### Question
Which permission lets a job prove who it is? And which one does the checkout need?

### Logic
1. `id-token: write` allows the job to ask for its identity.
2. `contents: read` for the checkout.
3. The action exchanges the identity for an access that lasts an hour, and sets the variables for the following steps.

### Code
```ci
on:
  push:
    branches: [main]

permissions:
  id-token: write
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: aws-actions/configure-aws-credentials@v6
        with:
          role-to-assume: arn:aws:iam::123456789012:role/desk-deploy
          aws-region: eu-west-1
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
`id-token: write` sounds dangerous, but it only means "may ask for its own identity card". It cannot change anything in the repository.

## Who may use the role
hard | 6 | oidc, trust
kind: choice
part: No password at all

In the cloud, the role `desk-deploy` checks the `sub` of the identity. Which condition is right for a role that may change production?

```choices
+ repo:desk/api:environment:production | Only this repository, and only jobs that have passed the rules of production
- repo:desk/api:* | Every branch and every pull request of the repository, also one that was opened a minute ago
- repo:desk/*:ref:refs/heads/main | Every repository of the firm, also a forgotten test project
- repo:*:environment:production | Every repository on GitHub that has a place called production
```

### Question
Who could get in with each of the conditions?

### Logic
1. Read each star as "anybody".
2. A star behind the repository allows all branches.
3. A star in front of the name allows strangers.

### Code
The condition is the lock, and the star is a hole in it. An open star on this side is one of the most frequent findings in security checks of pipelines.
