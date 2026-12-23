---
title: Tests, types and profiling
about: Prove that it works, say what it expects, and measure before you make it faster
minutes: 40
---
More and more code on a desk is written by a machine and checked by you. That makes tests the part you own. A good test fails when the code is wrong. That sounds obvious, and many tests never could.

## A test is a small program

```py run
def mid(bid, ask):
    return (bid + ask) / 2

def test_mid_is_between_bid_and_ask():
    assert mid(190.0, 190.1) == 190.05

def test_mid_of_a_locked_market():
    assert mid(190.0, 190.0) == 190.0

for test in [test_mid_is_between_bid_and_ask, test_mid_of_a_locked_market]:
    test()
    print("ok", test.__name__)
```
```out
ok test_mid_is_between_bid_and_ask
ok test_mid_of_a_locked_market
```

In a project you put such functions into files named `test_*.py` and run `pytest`, which finds them, runs them and shows what differed. Name a test after the behaviour, not after the function. The list of names then reads like a specification.

## What to test

Take the inputs from the edges, because that is where code breaks:

- nothing: an empty list, no trades that day
- one element, where "previous" does not exist
- equal values, where sorting and ranking get interesting
- zero and negative numbers, `None` and `nan`
- the exact limit: 100 when the rule says "at most 100"

Floats need a tolerance: `pytest.approx(0.3)` or `math.isclose`. Amounts of money as integers do not.

## Tests that need no expected value

Often you do not know the right answer, but you know what must hold.

```py run
import random

def split_order(qty, max_slice):
    full, rest = divmod(qty, max_slice)
    return [max_slice] * full + ([rest] if rest else [])

random.seed(1)
for _ in range(10_000):
    qty, limit = random.randint(1, 5000), random.randint(1, 700)
    slices = split_order(qty, limit)
    assert sum(slices) == qty, (qty, limit)
    assert all(0 < s <= limit for s in slices), (qty, limit)
print("10,000 random orders: nothing lost, nothing too large")
```
```out
10,000 random orders: nothing lost, nothing too large
```

Such properties are gold in finance: cash plus positions is unchanged by a trade except for costs, put-call parity holds, parsing what you formatted gives the original back. The library Hypothesis generates the inputs for you and shrinks a failure to the smallest example.

## Hand in the clock

Code that reads the clock, the network or random numbers by itself is hard to test. Pass such things in.

```py run
import time

class Quote:
    def __init__(self, price, clock=time.monotonic):
        self.price, self._clock, self._at = price, clock, clock()

    def is_stale(self, limit):
        return self._clock() - self._at > limit

now = 100.0
q = Quote(190.25, clock=lambda: now)
print(q.is_stale(5))
now = 106.0
print(q.is_stale(5))
```
```out
False
True
```

The test takes no time and gives the same result every time. This is called dependency injection, a big word for "pass it as an argument".

## Types say what you expect

```py run
from collections.abc import Iterable, Sequence

def vwap(fills: Iterable[tuple[float, int]]) -> float | None:
    value = volume = 0.0
    for price, qty in fills:
        value += price * qty
        volume += qty
    return value / volume if volume else None

print(vwap([(190.0, 100), (191.0, 300)]), vwap([]))
print(vwap.__annotations__["return"])
```
```out
190.75 None
float | None
```

Python ignores these hints when it runs. A checker such as `mypy` or `pyright` reads them and tells you before the program starts that `vwap(...) * 2` fails when there were no fills, because the result may be `None`. Annotate the edges of your code: what goes into a function and what comes out.

## Measure first

People guess wrong about what is slow. `timeit` compares two small pieces. `cProfile` shows where a whole program spends its time.

```py run varies
import cProfile, io, pstats

def parse(line):
    symbol, price = line.split(",")
    return symbol, float(price)

def total(lines):
    seen = []
    for line in lines:
        symbol, price = parse(line)
        if symbol not in seen:
            seen.append(symbol)
    return len(seen)

lines = [f"S{i % 2000},{i}" for i in range(8000)]
prof = cProfile.Profile()
prof.runcall(total, lines)
out = io.StringIO()
pstats.Stats(prof, stream=out).strip_dirs().sort_stats("tottime").print_stats(4)
print(out.getvalue()[:700])
```
```out df2ff3
         18003 function calls in 0.127 seconds

   Ordered by: internal time
   List reduced from 6 to 4 due to restriction <4>

   ncalls  tottime  percall  cumtime  percall filename:lineno(function)
        1    0.114    0.114    0.127    0.127 your code:7(total)
     8000    0.008    0.000    0.012    0.000 your code:3(parse)
     8000    0.004    0.000    0.004    0.000 {method 'split' of 'str' objects}
     2000    0.001    0.000    0.001    0.000 {method 'append' of 'list' objects}
```

`tottime` is the time spent in the function itself, `cumtime` includes everything it calls. Here `total` itself is at the top and not the parsing: the search through a growing list is hidden in `symbol not in seen`.

Then change **one** thing, measure again, and run the tests again. A program that is fast and wrong has no value.

> Interviewers may hand you a function and ask for test cases before you may change it. Go through the edges in the list above aloud. Naming five good cases impresses more than a clever rewrite.

# Practice

## Write the checks yourself
medium | 13 | test design

`spread_bps(bid, ask)` should return the spread divided by the mid price in basis points. When a price is missing (`None`), when it is not above zero, or when the bid is above the ask, it should return `None`. A locked market (bid equals ask) has a spread of 0. Write `check(fn)`. It gets an implementation and returns `True` if the implementation is right, and `False` if it is wrong. Your checks will be tried on a correct version and on six broken ones. An implementation that raises an error is wrong too.

```py starter
def check(fn):
    return fn(99, 101) == 200
```
```py tests
def good(b, a):
    if b is None or a is None or b <= 0 or a <= 0 or b > a: return None
    return (a - b) / ((a + b) / 2) * 10_000
def by_bid(b, a): return None if b is None or a is None or b <= 0 or a <= 0 or b > a else (a - b) / b * 10_000
def percent(b, a): return None if good(b, a) is None else good(b, a) / 100
def crossed(b, a): return None if b is None or a is None or b <= 0 or a <= 0 else (a - b) / ((a + b) / 2) * 10_000
def locked(b, a): return good(b, a) or None
def no_none(b, a): return None if b <= 0 or a <= 0 or b > a else (a - b) / ((a + b) / 2) * 10_000
def zero_bid(b, a): return None if b is None or a is None or b > a else (a - b) / ((a + b) / 2) * 10_000
check(good) == True  # the correct version must pass
check(by_bid) == False  # divides by the bid
check(percent) == False  # wrong unit
check(crossed) == False  # accepts a bid above the ask
check(locked) == False  # says None for a spread of 0
check(no_none) == False  # fails on a missing price
check(zero_bid) == False  # accepts a bid of 0
```

### Question
You are the examiner. Find inputs on which a right and a wrong version give different answers. In the starter, `fn(99, 101) == 200` finds only some of the faults.

### Logic
Go through the description sentence by sentence and write one check for each rule:

1. A normal case with an easy result: 99 and 101 have a mid of 100 and a spread of 2, so 200 basis points. Compare with a tolerance.
2. Bid equals ask gives 0 and **not** `None`. `0 == None` is false in Python, but `not 0` is true, so be exact here.
3. A bid above the ask gives `None`.
4. A missing bid and a missing ask give `None`, without an error.
5. A price of zero gives `None`.

Wrap the calls so that an error counts as "wrong".

### Code
```py
import math

def check(fn):
    try:
        normal, locked = fn(99, 101), fn(100, 100)
        nothing = [fn(101, 99), fn(None, 101), fn(99, None), fn(0, 101), fn(-1, 101)]
    except Exception:
        return False
    return (
        normal is not None and math.isclose(normal, 200)
        and locked is not None and locked == 0
        and all(x is None for x in nothing)
    )
```
Trying your tests on broken code is called mutation testing. Ask of any test: "Which mistake would this catch?" If you cannot name one, delete it.

## The test that cannot fail
easy | 6 | testing, debugging
kind: bug

This is meant to test a function that cuts an order into slices. It has been green for a year, also in the week when the last slice was lost. Click the line that makes it useless, then fix it. `check(split)` must return `True` for a correct function and raise `AssertionError` for a wrong one.

```py buggy
def check(split):
    slices = split(250, 100)
    assert max(slices) <= 100
    assert (sum(slices) == 250, "shares were lost")  #!bug
    return True
```
```py tests
check(lambda q, m: [m] * (q // m) + ([q % m] if q % m else [])) == True
raises(AssertionError, lambda: check(lambda q, m: [m] * (q // m)))  # the last slice is missing
raises(AssertionError, lambda: check(lambda q, m: [q]))
```

### Question
`assert` checks whether something is true. What exactly stands behind the word in each line?

### Logic
With the brackets, `(sum(slices) == 250, "shares were lost")` is a tuple with two elements. A tuple that is not empty is always true, so the test passes whatever the sum is. The form without brackets is `assert condition, message`.

### Code
```py
def check(split):
    slices = split(250, 100)
    assert max(slices) <= 100
    assert sum(slices) == 250, "shares were lost"
    return True
```
Python warns about this one when it reads the file, but warnings get lost. The habit that helps: see every new test fail once, by breaking the code on purpose.

## A rate limiter you can test
medium | 13 | clock, dependency injection

An exchange accepts at most `n` messages in any period of `window` seconds. Write a class `RateLimiter(n, window, clock)` with a method `allow()`. It returns `True` and counts the message if it may be sent now, and `False` otherwise. `clock()` returns the time in seconds. A message sent exactly `window` seconds ago no longer counts. Refused messages do not count.

```py starter
class RateLimiter:
    def __init__(self, n, window, clock):
        ...

    def allow(self):
        ...
```
```py tests
now = 0.0
r = RateLimiter(2, 1.0, lambda: now)
[r.allow(), r.allow(), r.allow()] == [True, True, False]
now = 0.9
r.allow() == False
now = 1.0
[r.allow(), r.allow(), r.allow()] == [True, True, False]  # the first two are a full second old
now = 1.5
r.allow() == False
now = 50.0
r.allow() == True
```

### Question
Look back over the last second from **now**. If fewer than two messages were sent in it, the next one is allowed. This is a sliding window, not a counter that is reset every full second.

### Logic
1. Keep the times of the messages that were sent, oldest first.
2. On each call remove times from the front that are `window` or more seconds old.
3. If `n` or more are left, answer `False`.
4. Otherwise store the current time and answer `True`.

A queue with fast removal at the front fits best: `collections.deque`.

### Code
```py
from collections import deque

class RateLimiter:
    def __init__(self, n, window, clock):
        self._n, self._window, self._clock = n, window, clock
        self._sent = deque()

    def allow(self):
        now = self._clock()
        while self._sent and now - self._sent[0] >= self._window:
            self._sent.popleft()
        if len(self._sent) >= self._n:
            return False
        self._sent.append(now)
        return True
```
A counter that is reset every second would let through `2n` messages around the reset. The exchange measures with a sliding window and disconnects you.

## Round trip
medium | 11 | property tests, formatting

`parse` turns text such as `"AAPL 100@190.25"` into `(symbol, qty, price)`. Write the opposite, `render(symbol, qty, price)`, so that `parse(render(*order)) == order` for every order. Prices can have any number of decimals.

```py given
def parse(text):
    symbol, rest = text.split(" ")
    qty, price = rest.split("@")
    return symbol, int(qty), float(price)
```
```py starter
def render(symbol, qty, price):
    return f"{symbol} {qty}@{price:.2f}"
```
```py tests
render("AAPL", 100, 190.25) == "AAPL 100@190.25"
def survives(*order): return parse(render(*order)) == order
survives("XOM", -5, 105.125)  # three decimals
survives("BRK", 1, 0.1 + 0.2)
survives("DOGE", 10**9, 1e-7)
import random; random.seed(3)
all(survives("X", random.randint(-9999, 9999), random.uniform(0, 1e6)) for _ in range(5000))
```

### Question
The starter prints two decimals. For which prices does the text then no longer hold the price that went in?

### Logic
`:.2f` rounds, so 105.125 comes back as 105.12 or 105.13. You need a text that identifies the float exactly. Python's `repr` gives the shortest text that reads back as the same number, and an f-string without a format does the same.

### Code
```py
def render(symbol, qty, price):
    return f"{symbol} {qty}@{price!r}"
```
The random check would have found this in the first ten tries, without anybody thinking of three decimals. Test for the round trip whenever you write something that saves data and reads it back.

## Find the slow line
hard | 14 | profiling, big O

This works, but with a full day of trades it takes forever. It returns, for every trade, the highest price seen **before** it for the same symbol, or `None` for the first trade of a symbol. Make it fast without changing the result.

```py starter
def previous_high(trades):
    """trades is a list of (symbol, price) in time order."""
    out = []
    for i, (symbol, _) in enumerate(trades):
        earlier = [p for s, p in trades[:i] if s == symbol]
        out.append(max(earlier) if earlier else None)
    return out
```
```py tests
previous_high([("A", 5), ("B", 7), ("A", 3), ("A", 9), ("B", 8), ("A", 1)]) == [None, None, 5, 5, 7, 9]
previous_high([]) == []
previous_high([("A", -1), ("A", -2)]) == [None, -1]
many = [(f"S{i % 50}", (i * 7919) % 1000) for i in range(6000)]
within(0.2, lambda: previous_high(many))
previous_high(many)[-1] == max(p for s, p in many[:-1] if s == many[-1][0])
```

### Question
For each trade the function copies and searches everything before it. What would you have to **remember** to avoid that?

### Logic
The highest price before trade `i` needs only one number per symbol: the highest price so far.

1. Keep a dictionary from symbol to its highest price so far.
2. For each trade, first read the entry. That is the answer, because it does not contain the current trade yet.
3. Then update the entry with the current price.

The order of these two steps is the whole point. Updating first would include the current trade, which is a small look-ahead.

### Code
```py
def previous_high(trades):
    """trades is a list of (symbol, price) in time order."""
    high, out = {}, []
    for symbol, price in trades:
        best = high.get(symbol)
        out.append(best)
        high[symbol] = price if best is None else max(best, price)
    return out
```
Before you replace the slow version, keep it in the tests. Run both on random inputs and compare. A slow function that is right is the best reference there is.
