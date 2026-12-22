---
title: Comprehensions and generators
about: Say what you want in one line, and stream what does not fit in memory
minutes: 30
---
A comprehension builds a container from another one. A generator hands out values one at a time, so a file with a hundred million ticks needs no more memory than a file with ten.

## Comprehensions

```py run
prices = {"AAPL": 190.25, "MSFT": 412.0, "XOM": 105.0}
qty = {"AAPL": 100, "XOM": -40}

print([p for p in prices.values() if p > 150])
print({s: qty[s] * prices[s] for s in qty})
print(sorted({s[0] for s in prices}))
```
```out
[190.25, 412.0]
{'AAPL': 19025.0, 'XOM': -4200.0}
['A', 'M', 'X']
```

Read it as: *this value*, `for` each item, `if` it passes. Square brackets make a list, curly brackets a dictionary or a set.

A comprehension is for building something. Once it needs two `if`s and a nested loop, write a normal loop. Short is not the goal, clear is.

## Generator expressions

Swap the square brackets for round ones and nothing is built. Values are produced when somebody asks.

```py run
fills = [(100, 190.25), (50, 412.0), (40, 105.0)]

print(sum(q * p for q, p in fills))
print(any(q > 90 for q, _ in fills), all(p > 100 for _, p in fills))
print(max(fills, key=lambda f: f[0] * f[1]))
```
```out
43825.0
True True
(50, 412.0)
```

`any` stops at the first true value and `all` at the first false one, so they often look at only a few items.

## Functions that yield

`yield` hands a value to the caller and pauses the function right there. The next request continues after the `yield`.

```py run
def running_total(values):
    total = 0
    for v in values:
        total += v
        yield total

pnl = running_total([5, -2, 4])
print(next(pnl))
print(next(pnl))
print(list(pnl))
print(list(pnl))
```
```out
5
3
[7]
[]
```

The last line is empty. A generator can be walked **once**. If you need the values twice, keep them in a list.

## Pipelines

Generators plug into each other. Each stage does one job, and only one item travels through the pipe at a time.

```py run
lines = ["AAPL,190.25,100", "bad line", "MSFT,412.00,50", "AAPL,190.40,10"]

def parse(lines):
    for number, line in enumerate(lines, start=1):
        parts = line.split(",")
        if len(parts) != 3:
            print(f"skipped line {number}")
            continue
        yield parts[0], float(parts[1]), int(parts[2])

def only(symbol, trades):
    return (t for t in trades if t[0] == symbol)

for trade in only("AAPL", parse(lines)):
    print(trade)
```
```out
('AAPL', 190.25, 100)
skipped line 2
('AAPL', 190.4, 10)
```

Notice when "skipped line 2" appears: in the middle, because the stages take turns. A generator does nothing at all until something asks it for a value. That also means an error inside it shows up far away from the line that created it.

## The itertools you will use

```py run
from itertools import accumulate, batched, groupby, islice, pairwise

prices = [100, 103, 101, 106]
print(list(pairwise(prices)))
print(list(accumulate(prices, max)))
print(list(batched(prices, 3)))
print(list(islice(prices, 2)))

ticks = [("09:30", 100), ("09:30", 101), ("09:31", 99), ("09:30", 98)]
for minute, group in groupby(ticks, key=lambda t: t[0]):
    print(minute, [p for _, p in group])
```
```out
[(100, 103), (103, 101), (101, 106)]
[100, 103, 103, 106]
[(100, 103, 101), (106,)]
[100, 103]
09:30 [100, 101]
09:31 [99]
09:30 [98]
```

`accumulate(prices, max)` is the highest price so far, which is half of a drawdown. `groupby` starts a new group every time the key **changes**. The last line shows 09:30 twice, because the input was not sorted. It is not the `GROUP BY` of SQL.

> A question you may get: "How would you process a 200 GB file on a laptop?" The start of the answer is this module. Read it line by line, keep only running state, and never call `read()` or `list()`.

# Practice

## Notional of the limit orders
easy | 6 | comprehensions

Orders are tuples `(symbol, qty, limit)`, and `limit` is `None` for a market order. Write `limit_notional(orders)` that returns a dictionary from symbol to `qty * limit` for the limit orders. Each symbol appears at most once.

```py starter
def limit_notional(orders):
    ...
```
```py tests
limit_notional([("AAPL", 100, 190.5), ("MSFT", 50, None), ("XOM", 10, 105.0)]) == {"AAPL": 19050.0, "XOM": 1050.0}
limit_notional([("CL", 5, 0.0)]) == {"CL": 0.0}  # a limit of zero is still a limit
limit_notional([]) == {}
```

### Question
Keep the orders that have a limit, and multiply quantity by limit for each one.

### Logic
1. Go through the orders and unpack each into three names.
2. Keep it when the limit `is not None`. Testing `if limit` would throw away a limit of zero.
3. Build a dictionary with the symbol as key and the product as value.

### Code
```py
def limit_notional(orders):
    return {symbol: qty * limit for symbol, qty, limit in orders if limit is not None}
```
Unpacking in the `for` part gives every piece a name. `o[1] * o[2]` does the same and tells the reader nothing.

## The generator that ran dry
easy | 5 | generators, reading code
kind: trace

Type exactly what this prints.

```py trace
g = (x * x for x in [1, 2, 3, 4])
print(next(g))
print(sum(g))
print(sum(g))
print(3 in (x for x in [1, 2, 3, 4]))
```
```out
1
29
0
True
```

### Question
There are two generators. Keep track of how much of the first one has been used up at each line.

### Logic
`next` takes one value. The first `sum` takes everything that is left. After that the generator is empty, and an empty sum is 0. No error is raised, which is what makes this bug quiet.

### Code
- `next(g)` gives 1.
- The rest is 4, 9 and 16, which add up to 29.
- Nothing is left, so the next sum is 0.
- `in` walks the second generator until it finds 3 and gives `True`.

## Cut a stream into batches
medium | 9 | yield, streams

Databases like inserts in batches. Write a generator `batches(items, size)` that yields lists of up to `size` items. `items` can be any iterable, including a generator that never ends, so you must not collect it first. Write it without `itertools.batched`.

```py starter
def batches(items, size):
    ...
```
```py tests
list(batches([1, 2, 3, 4, 5], 2)) == [[1, 2], [3, 4], [5]]
list(batches(iter("abcd"), 2)) == [["a", "b"], ["c", "d"]]  # no empty batch at the end
list(batches([], 3)) == []
from itertools import count
stream = batches(count(), 3)
next(stream) == [0, 1, 2]  # an endless stream
next(stream) == [3, 4, 5]
```

### Question
For `[1, 2, 3, 4, 5]` and size 2, the batches are `[1, 2]`, `[3, 4]` and `[5]`. The last one may be short, but it is never empty.

### Logic
1. Start with an empty batch.
2. Put each item into it.
3. When it has reached the size, yield it and start a **new** list. Clearing the old one would change what the caller is already holding.
4. After the loop, yield what is left, if anything is left.

### Code
```py
def batches(items, size):
    batch = []
    for item in items:
        batch.append(item)
        if len(batch) == size:
            yield batch
            batch = []
    if batch:
        yield batch
```
Forgetting the last two lines loses the final partial batch. In production that looks like "the last few trades of the day are sometimes missing".

## Worst fall from a peak
medium | 10 | accumulate, drawdown

Write `max_drawdown(equity)` that returns the largest fall from an earlier peak, as a positive fraction of that peak. For `[100, 120, 90, 130]` that is 0.25. Return 0.0 for a list that never falls or is empty.

```py starter
def max_drawdown(equity):
    ...
```
```py tests
max_drawdown([100, 120, 90, 130]) == 0.25
max_drawdown([100, 110, 120]) == 0.0
max_drawdown([100, 50, 100, 40]) == 0.6  # the second fall is deeper
max_drawdown([]) == 0.0
```

### Question
At 90 the account is 30 below its peak of 120, and 30 / 120 is 0.25. The later rise to 130 does not undo that.

### Logic
1. Walk forward and keep the highest value so far.
2. At each step the fall is `(peak - value) / peak`.
3. The answer is the largest of these.

The peak must come from the past. Taking the overall maximum first would compare 90 with 130, a peak that had not happened yet.

### Code
```py
def max_drawdown(equity):
    peak, worst = float("-inf"), 0.0
    for value in equity:
        peak = max(peak, value)
        worst = max(worst, (peak - value) / peak)
    return worst
```
```py alt
from itertools import accumulate

def max_drawdown(equity):
    return max(((peak - v) / peak for peak, v in zip(accumulate(equity, max), equity)), default=0.0)
```
One pass, two numbers of memory. The nested version that compares every pair gives the same result and takes a million times longer on a long history.

## Build a bar maker
medium | 10 | generators, bars
kind: order

These lines form a generator that turns ticks into one-minute bars. Ticks are `(minute, price)` in time order, and a bar is `(minute, open, high, low, close)`. Tap the lines in the right order. Two of them do not belong.

```py extra
        yield bar
    yield bar
```
```py tests
list(bars([("09:30", 100), ("09:30", 103), ("09:30", 101), ("09:31", 99)])) == [("09:30", 100, 103, 100, 101), ("09:31", 99, 99, 99, 99)]
list(bars([])) == []
```

### Question
While the minute stays the same, the bar is updated. When a new minute starts, the old bar is finished and goes out. The last bar goes out after the loop, and only if there was one.

### Logic
1. Start with no bar.
2. For each tick: if a bar exists and its minute is different, yield it and forget it.
3. If there is no bar, open one with the price in all four places. Otherwise update high, low and close.
4. After the loop, yield the bar that is still open, if there is one.

### Code
```py
def bars(ticks):
    bar = None
    for minute, price in ticks:
        if bar and bar[0] != minute:
            yield bar
            bar = None
        if bar is None:
            bar = (minute, price, price, price, price)
        else:
            _, o, h, l, _ = bar
            bar = (minute, o, max(h, price), min(l, price), price)
    if bar:
        yield bar
```
Yielding without the check at the end would send out `None` for an empty input. Forgetting the last yield would lose the final minute of the day.

## Merge two sorted feeds
hard | 16 | generators, merge, interview
avoid: heapq, sorted

Two exchanges send ticks as `(time, exchange, price)`, each feed in time order. Write a generator `merge(a, b)` that yields all ticks in time order. On equal times, `a` goes first. Both inputs may be endless, so read only as far as you need. Do not use `heapq.merge` or `sorted`.

```py starter
def merge(a, b):
    ...
```
```py tests
list(merge([(1, "N", 10), (4, "N", 11)], [(2, "Q", 12), (3, "Q", 13)])) == [(1, "N", 10), (2, "Q", 12), (3, "Q", 13), (4, "N", 11)]
list(merge([(1, "N", 10)], [(1, "Q", 11)])) == [(1, "N", 10), (1, "Q", 11)]  # a first on ties
list(merge([], [(5, "Q", 1), (6, "Q", 2)])) == [(5, "Q", 1), (6, "Q", 2)]
list(merge(iter([]), iter([]))) == []
from itertools import count, islice
both = merge(((t, "N", 1) for t in count(0, 2)), ((t, "Q", 2) for t in count(1, 2)))
[t for t, _, _ in islice(both, 6)] == [0, 1, 2, 3, 4, 5]
```

### Question
Picture two queues of tickets. Look at the front ticket of each and take the earlier one. When one queue runs out, take the rest from the other.

### Logic
1. Turn both inputs into iterators and take the first tick of each. Use a marker such as `None` for "empty".
2. While both have a front tick, yield the earlier one and fetch the next tick from **that** side only.
3. On a tie take `a`, so the comparison is `<=`.
4. When one side is empty, yield the front tick of the other and then the rest of it.

### Code
```py
def merge(a, b):
    a, b = iter(a), iter(b)
    x, y = next(a, None), next(b, None)
    while x is not None and y is not None:
        if x[0] <= y[0]:
            yield x
            x = next(a, None)
        else:
            yield y
            y = next(b, None)
    if x is not None:
        yield x
        yield from a
    if y is not None:
        yield y
        yield from b
```
Compare `x[0]` and `y[0]`, not whole tuples. Whole tuples would compare the exchange names on a tie. This is the merge step of merge sort, and with a heap in place of two variables it handles any number of feeds.
