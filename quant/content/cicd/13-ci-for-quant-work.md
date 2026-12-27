---
title: CI for quant work
about: Guard backtests, data and models with pipelines, not only the code
minutes: 35
---
With a normal website, "the tests pass" is nearly everything. With research code it is not. The program can run perfectly and still be wrong: the data has a gap, the backtest looks into the future, the result changed and nobody saw it. So the pipeline has to check **results** as well.

## A backtest as a test

A backtest over ten years takes hours. One over three months with ten symbols takes a minute, and that is enough as a guard. The trick is called a **golden result**: you store what came out last time, and compare.

```py run
golden = {"trades": 412, "pnl": 18250.40, "sharpe": 1.31}

def differences(new, golden, allowed=1e-6):
    out = []
    for name, old in golden.items():
        if abs(new[name] - old) > allowed * max(1, abs(old)):
            out.append(f"{name}: {old} -> {new[name]}")
    return out

print(differences({"trades": 412, "pnl": 18250.40, "sharpe": 1.31}, golden))
print(differences({"trades": 415, "pnl": 18911.75, "sharpe": 1.38}, golden))
```
```out
[]
['trades: 412 -> 415', 'pnl: 18250.4 -> 18911.75', 'sharpe: 1.31 -> 1.38']
```

The second result is **better**, and still it is a failure. That is the point. If somebody only wanted to tidy up the code, no number may change. If the change was intended, the new golden result is committed together with the code, and the reviewer sees the difference in black and white.

For this to work, the backtest must give the same result every time:

- fixed data, for example a file with a hash, and not "the last three months";
- fixed random numbers: `random.seed(7)`;
- fixed versions of the libraries;
- no dependency on the date of today or on the order of a set.

## Checks every pull request needs

```ci given
scripts/backtest.py
scripts/check_data.py
```
```ci run pull request, changing strategies/carry.py / pull request, changing strategies/carry.py, backtest.py fails with "sharpe: 1.31 -> 1.38"
on:
  pull_request:
    paths: ["strategies/**", "app/**", "requirements.txt"]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest

  backtest:
    needs: test
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - run: python scripts/backtest.py --compare golden.json
```
```out
pull request, changing strategies/carry.py: success in 5:44
  test: success, 0:00 to 1:37
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
  backtest: success, 1:37 to 5:44
    ok      actions/checkout@v7
    ok      Run python scripts/backtest.py --compare golden.json
            backtest.py --compare golden.json: done
pull request, changing strategies/carry.py, backtest.py fails with "sharpe: 1.31 -> 1.38": failure in 3:44
  test: success, 0:00 to 1:37
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
  backtest: failure, 1:37 to 3:44
    ok      actions/checkout@v7
    failed  Run python scripts/backtest.py --compare golden.json
            sharpe: 1.31 -> 1.38
            Error: Process completed with exit code 1.
```

What else is worth a check, because a machine is better at it than a person:

| Check | Finds |
|---|---|
| Shuffle the future: change all prices after day t. The signals up to t must stay the same | Looking into the future |
| Double the costs. The strategy may lose, but not turn over more | Forgotten or wrong costs |
| Run the same backtest twice | Hidden randomness |
| Split by symbol, compute in another order | Errors with grouping |

The first one is the most valuable of all. One test finds every form of look-ahead, no matter how it got in.

## Data by the clock

Data goes bad without anybody changing code. So a schedule looks at it every morning, before anyone relies on it:

```ci given
secret DATA_KEY
check_data.py needs DATA_KEY
```
```ci run clock tuesday 05:15 / clock tuesday 05:15, check_data.py fails with "prices: 3 symbols missing for 2026-03-02"
on:
  schedule:
    - cron: "15 5 * * 1-5"
  workflow_dispatch:

jobs:
  data:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v7
      - run: python scripts/check_data.py
        env:
          DATA_KEY: ${{ secrets.DATA_KEY }}
      - if: failure()
        run: curl -d "The data check failed" "$SLACK_URL"
        env:
          SLACK_URL: ${{ secrets.SLACK_URL }}
```
```out
clock tuesday 05:15: success in 0:17
  data: success, 0:00 to 0:17
    ok      actions/checkout@v7
    ok      Run python scripts/check_data.py
            check_data.py: done
    skipped Run curl -d "The data check failed" "$SLACK_URL"
clock tuesday 05:15, check_data.py fails with "prices: 3 symbols missing for 2026-03-02": failure in 0:13
  data: failure, 0:00 to 0:13
    ok      actions/checkout@v7
    failed  Run python scripts/check_data.py
            prices: 3 symbols missing for 2026-03-02
            Error: Process completed with exit code 1.
    ok      Run curl -d "The data check failed" "$SLACK_URL"
            ok
```

Typical questions: Are there prices for all symbols? Is the newest time stamp recent? Are there jumps of more than 40% without a split? Is the number of rows similar to yesterday?

A schedule has a weak point: if it **does not run at all**, everything looks quiet. So there has to be something that misses it, a so-called dead man's switch. The job reports to a second service after each success. If the report does not come by 06:00, that service raises the alarm.

And one warning: GitHub's schedule is not made for trading. It can start half an hour late or drop out. Use it for checks, and a real scheduler for what must happen on time.

# Practice

## Did the result change
medium | 14 | golden result
part: A backtest as a test

Write `compare(new, golden, allowed)`. Both are dictionaries with numbers. Return a sorted list of texts: `"name missing"` if it is only in `golden`, `"name new"` if it is only in `new`, and `"name changed"` if the relative difference is greater than `allowed`. Relative to the golden value; if that is 0, every difference counts that is greater than `allowed`. A `nan` in `new` always counts as changed.

```py tests
compare({"pnl": 100.0}, {"pnl": 100.0}, 0.001) == []
compare({"pnl": 100.05}, {"pnl": 100.0}, 0.001) == []
compare({"pnl": 101.0}, {"pnl": 100.0}, 0.001) == ["pnl changed"]
compare({"pnl": -99.0}, {"pnl": -100.0}, 0.001) == ["pnl changed"]
compare({"a": 1}, {"b": 1}, 0) == ["a new", "b missing"]
compare({"x": 0.5}, {"x": 0}, 0.1) == ["x changed"]
compare({"x": 0.05}, {"x": 0}, 0.1) == []
compare({"x": float("nan")}, {"x": 1.0}, 0.5) == ["x changed"]
```

### Question
What is `abs(nan - 1) > 0.5`? What does that mean for your check?

### Logic
1. Missing and new names with the help of sets.
2. The limit is `allowed * abs(golden)`, or `allowed` if the golden value is 0.
3. Every comparison with `nan` is false. `diff > limit` would let it pass. `not diff <= limit` catches it.

### Code
```py
def compare(new, golden, allowed):
    out = [f"{n} missing" for n in golden.keys() - new.keys()]
    out += [f"{n} new" for n in new.keys() - golden.keys()]
    for n in golden.keys() & new.keys():
        limit = allowed * abs(golden[n]) if golden[n] else allowed
        if not abs(new[n] - golden[n]) <= limit:
            out.append(f"{n} changed")
    return sorted(out)
```
The line with `not ... <=` looks clumsy and is written that way on purpose. A `nan` that slips through all checks is a classic in research code.

## Better is also a failure
easy | 4 | golden result, review
kind: choice
part: A backtest as a test

A colleague tidies up the code of a strategy. The pull request says "no change in behaviour". The backtest check is red: the Sharpe ratio rose from 1.31 to 1.38. What do you do?

```choices
+ Find out why it changed before anything is merged | "No change in behaviour" is not true
- Merge, because the result is better | A better number after tidying up is often a new look into the future
- Store the new result as golden and go on | That switches off the alarm without looking at the fire
- Allow bigger differences in the check | Then the check does not find the next one either
```

### Question
What should tidying up do to the result?

### Logic
1. Nothing at all.
2. So something has changed that nobody intended.
3. If the numbers rise by accident, look for data from the future first.

### Code
A typical cause: while tidying up, a `shift(1)` was lost. The signal now uses the price of the same day.

## Guard the strategies
medium | 11 | paths, timeout
part: Checks every pull request needs

Write a workflow for pull requests that change something below `strategies/`. The job `test`: checkout, install `requirements.txt`, `pytest`. The job `backtest` waits for it: checkout, `python scripts/backtest.py --compare golden.json`, and it is stopped after 10 minutes at the latest.

```ci given
scripts/backtest.py
```
```ci tests
pull request, changing strategies/fx/carry.py: order == test > backtest
pull request, changing README.md: runs == no
pull request, changing strategies/a.py, backtest.py fails: result == failure
pull request, changing strategies/a.py, backtest.py takes 60 min: time of backtest == 10:00
pull request, changing strategies/a.py, pytest fails: backtest == skipped
```

### Question
What happens without a limit if the backtest hangs?

### Logic
1. `paths: ["strategies/**"]` below `pull_request`.
2. `needs: test`, because there is no point in a long backtest with broken code.
3. `timeout-minutes: 10` at the job. Without it, GitHub waits up to six hours.

### Code
```ci
on:
  pull_request:
    paths: ["strategies/**"]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest

  backtest:
    needs: test
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7
      - run: python scripts/backtest.py --compare golden.json
```
Set a limit for every job, about three times the usual duration. A job that hangs costs money, and with `concurrency` it blocks everybody else.

## Change the future
hard | 16 | look-ahead, testing
part: Checks every pull request needs

Write `looks_ahead(signal, prices)`. `signal` is a function that makes a list of the same length from a list of prices. Find out whether a signal at day `t` depends on prices **after** `t`: for each `t`, replace all prices after `t` with other values and compare the signals up to and including `t`. Return the first `t` at which a signal changes, or `None`.

```py tests
looks_ahead(lambda p: [0] + [1 if b > a else -1 for a, b in zip(p, p[1:])], [10, 11, 9, 12, 13]) is None
looks_ahead(lambda p: [1 if b > a else -1 for a, b in zip(p, p[1:])] + [0], [10, 11, 9, 12, 13]) == 0
looks_ahead(lambda p: [x > sum(p) / len(p) for x in p], [10, 11, 9, 12, 13]) is not None
looks_ahead(lambda p: list(p), [1, 2, 3]) is None
looks_ahead(lambda p: [x / max(p) for x in p], [3, 1, 2]) is not None
looks_ahead(lambda p: [], []) is None
```

### Question
How do you change the future so that a dependency on it certainly shows up?

### Logic
1. Compute the signal once with the real prices.
2. For each `t`, make a copy in which everything after `t` is different. One replacement is not enough: `max(p)` does not notice smaller values. So try very large and very small ones.
3. Compare the first `t + 1` signals.

### Code
```py
def looks_ahead(signal, prices):
    real = signal(list(prices))
    for t in range(len(prices)):
        for factor in (100, 0.01):
            other = prices[:t + 1] + [p * factor for p in prices[t + 1:]]
            if signal(other)[:t + 1] != real[:t + 1]:
                return t
    return None
```
You do not have to understand the strategy to test it, and that makes this check so strong. It also works for code that an AI has written.

## Every morning at a quarter past five
medium | 11 | schedule, notification
part: Data by the clock

Write a workflow that runs Monday to Friday at 05:15 UTC and can also be started by hand. The job `data`: checkout, `python scripts/check_data.py` with `DATA_KEY` from the secret of the same name. If something fails, send a message: `curl -d "The data check failed" "$SLACK_URL"`, with `SLACK_URL` from the secret.

```ci given
scripts/check_data.py
check_data.py needs DATA_KEY
```
```ci tests
clock monday 05:15: data == success
clock sunday 05:15: runs == no
by hand: data == success
clock monday 05:15: messages == nothing
clock monday 05:15, check_data.py fails: messages == The data check failed
clock monday 05:15, check_data.py fails: result == failure
```

### Question
Which two events are below `on`? Which step only runs on bad days?

### Logic
1. `schedule` with `cron: "15 5 * * 1-5"`, and `workflow_dispatch:`.
2. Each step gets only the secret that it needs.
3. The message has `if: failure()`.

### Code
```ci
on:
  schedule:
    - cron: "15 5 * * 1-5"
  workflow_dispatch:

jobs:
  data:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: python scripts/check_data.py
        env:
          DATA_KEY: ${{ secrets.DATA_KEY }}
      - if: failure()
        run: curl -d "The data check failed" "$SLACK_URL"
        env:
          SLACK_URL: ${{ secrets.SLACK_URL }}
```
Who tells you if the workflow itself never starts? That is what the next question is about.

## Silence is not good news
medium | 5 | monitoring
kind: choice
part: Data by the clock

The data check has not sent an alarm for three weeks. Then you find out that it has not run for three weeks: GitHub switches off schedules in public repositories after 60 days without activity. How do you prevent this?

```choices
+ Report each success, and let a second service miss it | Silence becomes the alarm
- Send a message for each failure | That exists already. Nothing failed, because nothing ran
- Start the check twice a day | Both are switched off at the same time
- Look at the list of runs every now and then | People stop doing that after a week
```

### Question
Which signal do you get if nothing happens at all?

### Logic
1. "No alarm" can mean "all is well" or "nobody is looking".
2. You can only tell them apart if success makes a sound, too.
3. Somebody else has to listen for that sound, on another system.

### Code
On trains there is a button that the driver has to press regularly. If the press does not come, the train brakes. That is where the name dead man's switch comes from.

## Is the data in order
medium | 14 | data checks
part: Data by the clock

Write `problems(rows, symbols, today, usual)`. `rows` is a list of `(symbol, day, price)`. Return a list of texts in this order: first, for each symbol from `symbols` (in their order) without a row for `today`: `"no price for X"`. Then for each row of `today` with a price of 0 or below: `"bad price for X"`. Then `"too few rows"` if the number of rows for `today` is below 80% of `usual`.

```py tests
problems([("A", 5, 10.0), ("B", 5, 20.0)], ["A", "B"], 5, 2) == []
problems([("A", 5, 10.0), ("B", 4, 20.0)], ["A", "B"], 5, 2) == ["no price for B", "too few rows"]
problems([("A", 5, 0.0), ("B", 5, 20.0)], ["A", "B"], 5, 2) == ["bad price for A"]
problems([], ["A"], 5, 10) == ["no price for A", "too few rows"]
problems([("A", 5, 1.0), ("C", 5, -2.0)], ["A"], 5, 2) == ["bad price for C"]
problems([("A", 5, 1.0)] * 8, ["A"], 5, 10) == []
```

### Question
Why is it better to return all the problems than to stop at the first one?

### Logic
1. First take only the rows of today.
2. Three checks in a row, each adds its messages.
3. Count the rows, not the symbols: there can be several rows per symbol.

### Code
```py
def problems(rows, symbols, today, usual):
    now = [(s, p) for s, day, p in rows if day == today]
    seen = {s for s, _ in now}
    out = [f"no price for {s}" for s in symbols if s not in seen]
    out += [f"bad price for {s}" for s, p in now if p <= 0]
    if len(now) < 0.8 * usual:
        out.append("too few rows")
    return out
```
In the script, `sys.exit(1)` follows if the list is not empty. Without it, everything is printed nicely, and the step is still green.
