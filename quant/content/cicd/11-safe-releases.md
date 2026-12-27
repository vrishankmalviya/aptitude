---
title: Safe releases
about: Smoke tests, the way back, small steps to production, and a gate that decides by numbers
minutes: 35
---
Tests cannot find everything. Some mistakes only show up in production, with real data and real load. So the goal is not "never a bad version". The goal is: **few people notice it, and it is gone after minutes.**

Two numbers describe that. How often does a new version cause trouble? And how long does it take until everything is well again? Good teams work on the second one first.

## The way back

After a deployment you ask the new version whether it is well. If not, the pipeline puts the old one back, without waiting for a person:

```ci run push to main / push to main, the new version is broken
on:
  push:
    branches: [main]

jobs:
  production:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
      - name: Is it alive?
        id: smoke
        run: ./scripts/smoke.sh production
      - name: Back to the old version
        if: failure() && steps.smoke.outcome == 'failure'
        run: ./scripts/rollback.sh production
```
```out
push to main: success in 0:32
  production: success, 0:00 to 0:32
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh production "$GITHUB_SHA"
            this commit is live on production
    ok      Is it alive?
            GET https://production.desk.example/health answered 200
    skipped Back to the old version
  live now: staging v1, production this commit
push to main, the new version is broken: failure in 0:42
  production: failure, 0:00 to 0:42
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh production "$GITHUB_SHA"
            this commit is live on production
    failed  Is it alive?
            GET https://production.desk.example/health answered 500
            Error: Process completed with exit code 1.
    ok      Back to the old version
            v1 is live on production again
  live now: staging v1, production v1
```

Going back is called **rollback**. Three conditions so that it works:

- The old version still exists. That is why images are not deleted right away.
- The old version understands the current **database**. That is a subject of its own, and it is the next lesson.
- Somebody has practised it. A way back that was used for the first time in an emergency is usually broken.

The run stays red, and that is right: the change did not make it to production, and somebody has to look at it.

## In small steps

| Way | How it works | Good | Costs |
|---|---|---|---|
| **Rolling** | One server after the other gets the new version | Simple, usual | For a while, two versions run at once |
| **Blue-green** | A second, complete set of servers gets the new version. Then all traffic is switched over | Back in seconds | Twice the servers |
| **Canary** | 1% of the traffic goes to the new version, then 10%, then all | Few people see a mistake | You need good measurements |

The name canary comes from mining: the bird noticed the gas before the people did.

A fourth way does without a deployment: a **feature flag** is a switch in the program. The new code goes live switched off, and later you turn it on, first for one desk. If there is trouble, you turn it off again. This separates two things that sound the same: **deploying** (the code is there) and **releasing** (somebody uses it).

A trading system adds one more: **shadow mode**. The new version gets the real market data and decides, but its orders are not sent. They are written down and compared with those of the old version.

## A gate that decides

With a canary somebody has to say "go on" or "back". If a tired person looks at curves, that goes wrong. So you write the rule down before:

```py run
def verdict(old, new, least=500):
    """old, new: (requests, errors)"""
    if new[0] < least:
        return "wait"
    before, now = old[1] / old[0], new[1] / new[0]
    return "back" if now > max(2 * before, 0.01) else "go on"

print(verdict((90_000, 90), (120, 3)))
print(verdict((90_000, 90), (1_000, 4)))
print(verdict((90_000, 90), (1_000, 31)))
```
```out
wait
go on
back
```

Three thoughts are in there, and you need them in every gate:

1. **Enough data first.** With 120 requests, 3 errors can be chance.
2. **Compare with the old version at the same time**, not with yesterday. If the exchange has a problem, both get worse.
3. **A lowest limit.** Twice nearly nothing is still nearly nothing.

# Practice

## Back on its own
medium | 11 | rollback, failure()
part: The way back

Write a workflow for pushes to `main` with a job `production`: checkout, `./scripts/deploy.sh production "$GITHUB_SHA"`, `./scripts/smoke.sh production`. If something fails, `./scripts/rollback.sh production` runs.

```ci tests
push to main: version on production == this commit
push to main: production ran "rollback.sh production" == no
push to main, the new version is broken: version on production == v1
push to main, the new version is broken: result == failure
```

### Question
How does a step find out that something before it failed?

### Logic
1. Deploy, then ask.
2. The last step has `if: failure()`.
3. After a rollback the job stays red, because one step failed.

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
      - run: ./scripts/smoke.sh production
      - if: failure()
        run: ./scripts/rollback.sh production
```
One gap remains: if `deploy.sh` itself fails before it has changed anything, a rollback goes one version too far. The lesson shows how to avoid it: look at the outcome of a certain step.

## One step too far
hard | 9 | rollback, outcome
kind: bug
part: The way back

The checkout failed because GitHub had a problem. Nothing was deployed, but the pipeline rolled production back all the same. Click the line, then repair it so that it only goes back when the step with the id `smoke` failed.

```ci buggy
on:
  push:
    branches: [main]

jobs:
  production:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
      - id: smoke
        run: ./scripts/smoke.sh production
      - if: failure() #!bug
        run: ./scripts/rollback.sh production
```
```ci tests
push to main, pip fails: production ran "rollback.sh production" == no
push to main, pip fails: version on production == v1
push to main, the new version is broken: production ran "rollback.sh production" == yes
push to main, the new version is broken: version on production == v1
push to main: version on production == this commit
```

### Question
Which of the four steps may fail so that a way back makes sense?

### Logic
1. `failure()` is true after **any** failed step.
2. `steps.smoke.outcome` says how this one step ended: `success`, `failure` or `skipped`.
3. You still need `failure()`, because otherwise the invisible `success()` is added.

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
      - run: pip install -r requirements.txt
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
      - id: smoke
        run: ./scripts/smoke.sh production
      - if: failure() && steps.smoke.outcome == 'failure'
        run: ./scripts/rollback.sh production
```
Emergency code is run rarely and tested rarely. Read it twice as carefully as the rest.

## Which way fits
medium | 5 | canary, blue-green, flags
kind: match
part: In small steps
labels: canary | blue-green | feature flag | shadow mode

```pairs
A new model should decide with real market data, but not send a single order yet => shadow mode | Its decisions are only written down
A website with a million visitors, and an error should hit as few of them as possible => canary | 1% first
All must change at the same moment, and going back must take seconds => blue-green | The old set of servers still stands there
The new order form is already live, but only the desk in London should see it => feature flag | A switch in the program, no new deployment
```

Which way do you choose?

### Question
Who should see the new version, and how fast must it be gone?

### Logic
1. Nobody sees it, only its decisions: shadow.
2. A few by chance: canary.
3. All at once: blue-green.
4. Certain people: a flag.

### Code
In practice they are combined. A strategy first runs in the shadow, then with a tiny size (that is a canary for money), and has a switch that turns it off at any time.

## Deployed, but not released
easy | 4 | feature flags
kind: choice
part: In small steps

What is the biggest advantage when new code goes live behind a switch that is off?

```choices
+ Deploying and using it become two separate steps | Each can be undone on its own, and turning it off takes seconds
- The code does not have to be tested | It does. The switch only limits the damage
- The program gets faster | One more if does not make it faster
- You never have to remove old code again | On the contrary: old switches have to be removed, or nobody knows any more what is on
```

### Question
What do you have to do if the new function causes trouble: with a switch, and without one?

### Logic
1. Without: a new deployment or a rollback, which takes minutes.
2. With: turn it off, which takes seconds, and everything else stays live.

### Code
Switches have a price: with ten of them there are 1,024 combinations. In 2012 a trading firm lost over 400 million dollars in 45 minutes. A reused old switch turned on forgotten code on one server that had not got the new version.

## Go on, wait or back
medium | 14 | canary, statistics
part: A gate that decides

Write `decide(old, new)`. Each is a pair `(requests, errors)`. Rules in this order: fewer than 1,000 requests at the new one: `"wait"`. If the error rate of the new one is above 5%: `"back"`. If it is above 0.1% **and** more than twice as high as at the old one: `"back"`. Otherwise `"go on"`. The old one can have 0 requests, and then its rate is 0.

```py tests
decide((50_000, 50), (400, 40)) == "wait"
decide((50_000, 50), (1_000, 1)) == "go on"
decide((50_000, 50), (2_000, 5)) == "back"
decide((50_000, 1_500), (2_000, 90)) == "go on"
decide((50_000, 4_000), (2_000, 130)) == "back"
decide((0, 0), (1_000, 2)) == "back"
decide((50_000, 0), (10_000, 9)) == "go on"
```

### Question
Which rule protects you from chance, and which one from "both are bad today"?

### Logic
1. Too little data first. Then you know nothing yet.
2. Then the hard limit: above 5% it goes back, whatever the old one does.
3. Then the comparison with the old one, but only above the lowest limit.

### Code
```py
def decide(old, new):
    if new[0] < 1_000:
        return "wait"
    before = old[1] / old[0] if old[0] else 0
    now = new[1] / new[0]
    if now > 0.05:
        return "back"
    if now > 0.001 and now > 2 * before:
        return "back"
    return "go on"
```
"Wait" needs an end as well. If there is not enough traffic after an hour, a person has to look. Otherwise the canary hangs there for days.

## How many requests do you need
hard | 14 | statistics, canary
part: A gate that decides

The old version has an error rate `p`. The canary has `n` requests and `k` errors. How unlikely is it to see `k` **or more** errors if the new one is just as good as the old one? Write `surprise(n, k, p)`. If the value is tiny, the new one is probably worse. Use the binomial distribution, and round to 6 places.

```py tests
surprise(10, 0, 0.1) == 1.0
surprise(10, 1, 0.1) == 0.651322
surprise(1000, 4, 0.001) == 0.018927
surprise(120, 3, 0.001) == 0.000257
surprise(2000, 2, 0.001) == 0.594130
```

### Question
Is it easier to add up "k or more", or "fewer than k"?

### Logic
1. The chance of exactly `i` errors is `C(n, i) * p^i * (1 - p)^(n - i)`.
2. "k or more" is 1 minus "fewer than k", and that is a short sum.
3. `math.comb` gives the number of ways.

### Code
```py
from math import comb

def surprise(n, k, p):
    fewer = sum(comb(n, i) * p**i * (1 - p) ** (n - i) for i in range(k))
    return round(1 - fewer, 6)
```
Look at the fourth check: 3 errors in 120 requests are already very suspicious if normally only one in a thousand fails. The fixed limit of 1,000 requests from the exercise before is simple, but it wastes time. With this number you can go back earlier.

## Alarm with a cause
medium | 9 | notification, failure()
part: The way back

Write a workflow for pushes to `main` with a job `production`: checkout, `./scripts/deploy.sh production "$GITHUB_SHA"`, `./scripts/smoke.sh production`. If something fails, first `./scripts/rollback.sh production`, and then a message to the chat, also if the rollback fails: `curl -d "Rolled back $GITHUB_SHA" "$SLACK_URL"`. `SLACK_URL` comes from the secret of the same name.

```ci tests
push to main: messages == nothing
push to main, the new version is broken: version on production == v1
push to main, the new version is broken: messages == Rolled back this commit
push to main, the new version is broken, rollback.sh fails: messages == Rolled back this commit
push to main: leaked == nothing
```

### Question
Which condition do both of the last steps get?

### Logic
1. Both get `if: failure()`.
2. If the rollback itself fails, `failure()` is still true, so the message goes out.
3. The address of the chat is a secret. Whoever knows it can write into the chat.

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
      - run: ./scripts/smoke.sh production
      - if: failure()
        run: ./scripts/rollback.sh production
      - if: failure()
        run: curl -d "Rolled back $GITHUB_SHA" "$SLACK_URL"
        env:
          SLACK_URL: ${{ secrets.SLACK_URL }}
```
The message is not quite honest if the rollback failed. Give the rollback an `id`, and write its `outcome` into the message. Then the reader knows whether it is urgent.
