---
title: Drift and stale data
about: Notice when the world no longer looks like the training data, and when old numbers pretend to be new
minutes: 45
tables:
---
A model learns from the past and is asked about today. That works as long as today looks like the past. When it stops, the model does not say so. It gives its answers with the same confidence as before. So you have to notice it from the outside.

## The model does not know

Here a straight line has learned from inputs between 0 and 1. There it is a good approximation:

```py run
import numpy as np

rng = np.random.default_rng(1)
x = rng.uniform(0, 1, 500)
slope, start = np.polyfit(x, x ** 2, 1)                # the truth is a curve
for value in (0.2, 0.9, 1.5, 3.0):
    print(f"input {value}: model {start + slope * value:5.2f}   truth {value ** 2:5.2f}")
```
```out
input 0.2: model  0.03   truth  0.04
input 0.9: model  0.73   truth  0.81
input 1.5: model  1.33   truth  2.25
input 3.0: model  2.83   truth  9.00
```

Inside the range it has seen, the error is small. Outside, it is wild, and nothing in the output warns you. There are two different ways to get into this trouble:

- **The inputs change.** Volatility doubles, a new kind of company enters the list, a supplier changes a unit. You can see this at once, without waiting for results.
- **The connection changes.** The inputs look as always, but they no longer lead to the same outcome, because others have found the same signal. This you see only in the results, and late.

## Compare two distributions

For the first kind, compare the inputs of today with those of the training. A common measure is the **population stability index**. Cut the reference into ten equal parts, look at which share of today's values falls into each part, and add up:

> PSI = sum over all parts of (share today - share before) x ln(share today / share before)

```py run
import math, random
from bisect import bisect_right

def psi(before, edges, today):
    counts = [0] * len(before)
    for v in today:
        counts[bisect_right(edges, v)] += 1
    now = [max(c / len(today), 0.0001) for c in counts]             # no logarithm of zero
    return sum((t - r) * math.log(t / r) for r, t in zip(before, now))

rng = random.Random(1)
reference = sorted(rng.gauss(0, 1) for _ in range(20_000))
edges = [reference[2000 * i] for i in range(1, 10)]                 # ten parts with a tenth each
before = [0.1] * 10
for shift in (0, 0.25, 0.5, 1):
    print(f"mean moved by {shift}: PSI {psi(before, edges, [rng.gauss(shift, 1) for _ in range(5000)]):.3f}")
for n in (1000, 200, 50):
    runs = [psi(before, edges, [rng.gauss(0, 1) for _ in range(n)]) for _ in range(200)]
    print(f"nothing moved, but only {n:4} values: PSI {sum(runs) / len(runs):.3f} on average")
```
```out
mean moved by 0: PSI 0.005
mean moved by 0.25: PSI 0.070
mean moved by 0.5: PSI 0.250
mean moved by 1: PSI 0.959
nothing moved, but only 1000 values: PSI 0.010 on average
nothing moved, but only  200 values: PSI 0.047 on average
nothing moved, but only   50 values: PSI 0.231 on average
```

Many people use the limits 0.1 ("have a look") and 0.25 ("something has changed"). They are a habit, [without much theory behind them](https://www.risk.net/journal-of-risk-model-validation/7725371/statistical-properties-of-the-population-stability-index), and the last line shows the problem: with 50 values, chance alone gives you around 0.2. So use enough values, or find out with your own old data how large the number is on normal days.

## Compare with the training, not with last week

If a value creeps up a little every day, today always looks like last week. Only the comparison with the data the model has learned from shows how far you have come:

```py run
import random, statistics

rng = random.Random(1)
days = [[rng.gauss(0.01 * d, 1) for _ in range(500)] for d in range(251)]      # one hundredth more each day
mean = lambda d: statistics.fmean(days[d])
for d in (60, 120, 250):
    print(f"day {d}: against last week {mean(d) - mean(d - 5):+.2f}, against the training {mean(d) - mean(0):+.2f}")
```
```out
day 60: against last week +0.04, against the training +0.52
day 120: against last week +0.07, against the training +1.18
day 250: against last week +0.25, against the training +2.58
```

## Small steps in one direction

A single value that is far out is easy to see. A small shift is not, because each single value looks normal. But the deviations **add up** if they always go the same way. The CUSUM method uses exactly that. It keeps a running sum of the deviations, takes away a little slack each time, and never lets it fall below zero:

- `up = max(0, up + (x - mean - slack))`, and the same for the other direction.
- If the sum passes a limit, something has moved.

In a simulation with a shift of one standard deviation, this method needed about 10 values to notice it. Waiting for a single value beyond three standard deviations took about 44. And if nothing had moved, it was even the calmer of the two: one false alarm in 460 values, against one in 370. In the practice set you write it.

## Old is worse than missing

A missing price stops the calculation. An old price goes through every check: it is positive, it is plausible, it has the right type. Feeds die in such a way that the last value stays on the screen.

- Look at the time **inside** the data, not at the time of arrival. A cache can deliver an hour-old price a millisecond ago.
- A heartbeat says that the line is alive. It says nothing about the prices.
- A price that has not moved for 200 updates while all others move is suspicious.
- Give every value an age, and let the code that uses it say how old it may be.

```py run
from dataclasses import dataclass

@dataclass(frozen=True)
class Price:
    value: float
    at: float                                       # when the exchange made it, in seconds

    def fresh(self, now, most):
        if now - self.at > most:
            raise ValueError(f"price is {now - self.at:.0f} s old, {most} s are allowed")
        return self.value

p = Price(190.5, at=1000)
print("for the chart:", p.fresh(now=1030, most=60))
try:
    print("for an order: ", p.fresh(now=1030, most=2))
except ValueError as e:
    print("for an order: ", e)
```
```out
for the chart: 190.5
for an order:  price is 30 s old, 2 s are allowed
```

## The truth comes late

Whether a forecast for five days was right, you know after five days. For a trading strategy it is much worse. A strategy with a true yearly Sharpe ratio of 1 needs about four years of results before you can tell it from luck. The same holds in the other direction: the profit does not show you quickly that a signal has died.

So look at what you can see **early**: the inputs, the distribution of the forecasts, the share of days on which the model does what it did in the backtest, the costs per trade. The profit is the last to tell you.

## Too many alarms

A limit that is wrong on one day in 100 sounds careful. Watch 100 inputs with it, and you get a false alarm every single day, with a perfectly healthy model. So the more you watch, the stricter each single limit must be. Put inputs into groups, give the important ones their own alarm and the rest a weekly report.

## And then?

| You see | Do first | Not |
|---|---|---|
| one input is broken | switch this input off or use its last good value, if it is young | train again on broken data |
| many inputs have moved together | smaller positions, find out what happened | hope |
| inputs as always, results fade | smaller positions, compare with a simple model | wait for the big loss |
| a price does not move | treat it as missing | treat it as calm |

A model that trains itself every night learns the broken feed of last night as well. Check the data first, and let the new model prove that it is better before it takes over.

> "How do you notice that a model has stopped working?" Weak answers talk only about the profit. Good ones separate three things: the inputs (visible today), the forecasts (visible today) and the results (visible late, and noisy).

# Practice

## Thirty letters for nothing
easy | 4 | false alarms, probability
kind: number
answer: 30
tolerance: 0.01

You watch 300 inputs of a model. Even if nothing is wrong, each of them raises an alarm on 0.5 percent of the days, by pure chance. How many false alarms do you expect in a month with 20 trading days?

### Question
How many false alarms are there on one normal day?

### Logic
1. 300 inputs times 0.005 = 1.5 false alarms a day.
2. 20 days times 1.5 = 30.

### Code
```py
print(300 * 0.005 * 20)
```
After two such months nobody reads the messages any more. A limit that would be careful for one input is useless for 300.

## Measure the drift
medium | 11 | PSI, bins, logarithm

Write `psi(shares, edges, today)`. The reference was cut into parts at the sorted `edges`, and `shares` are its shares, one more than there are edges. A value belongs to part 0 if it is below the first edge, to the last part if it is at or above the last edge, and in general to part `i` if it is at or above edge `i - 1` and below edge `i`. Compute the share of `today` in each part. Raise **every** share, on both sides, to at least 0.0001. Return the sum of `(t - r) * ln(t / r)`.

```py starter
def psi(shares, edges, today):
    return 0.0
```
```py tests
near(psi([0.5, 0.5], [0], [-1, 1, -2, 2]), 0.0)
near(psi([0.5, 0.5], [0], [1, 1, 1, -1]), 0.274653, 1e-6)
near(psi([0.25, 0.5, 0.25], [-1, 1], [-1, 0, 1, 1]), 2.128516, 1e-5)  # an edge belongs to the part above it
near(psi([1.0, 0.0], [0], [-3, -2, 5, 6]), 4.604318, 1e-5)
near(psi([0.1] * 10, [i / 10 for i in range(1, 10)], [i / 1000 for i in range(1000)]), 0.0)
```
```cpp starter
#include <vector>

double psi(const std::vector<double>& shares, const std::vector<double>& edges, const std::vector<double>& today) {
    return 0;
}
```
```cpp tests
near(psi({0.5, 0.5}, {0}, {-1, 1, -2, 2}), 0.0)
near(psi({0.5, 0.5}, {0}, {1, 1, 1, -1}), 0.274653, 1e-6)
near(psi({0.25, 0.5, 0.25}, {-1, 1}, {-1, 0, 1, 1}), 2.128516, 1e-5)  // an edge belongs to the part above it
near(psi({1.0, 0.0}, {0}, {-3, -2, 5, 6}), 4.604318, 1e-5)
```

### Question
With the edge 0 the reference has half of its values on each side. Today three of four values are at or above 0: the shares are 0.25 and 0.75. The sum is (0.25 - 0.5) x ln(0.5) + (0.75 - 0.5) x ln(1.5) = 0.173 + 0.101 = 0.275.

### Logic
1. Start with one counter per part, all at zero.
2. For each value find its part: the number of edges that are not larger than the value. Because the edges are sorted, a binary search does it.
3. Divide the counters by the number of values.
4. Raise all shares to at least 0.0001, so that no division by zero and no logarithm of zero can happen.
5. Add up the terms. Each of them is positive or zero: if the share has grown, both factors are positive, and if it has shrunk, both are negative.

### Code
```py
import math
from bisect import bisect_right

def psi(shares, edges, today):
    counts = [0] * len(shares)
    for value in today:
        counts[bisect_right(edges, value)] += 1
    total = 0.0
    for before, count in zip(shares, counts):
        r, t = max(before, 0.0001), max(count / len(today), 0.0001)
        total += (t - r) * math.log(t / r)
    return total
```
```cpp
#include <algorithm>
#include <cmath>
#include <vector>

double psi(const std::vector<double>& shares, const std::vector<double>& edges, const std::vector<double>& today) {
    std::vector<double> counts(shares.size());
    for (double value : today) ++counts[std::upper_bound(edges.begin(), edges.end(), value) - edges.begin()];
    double total = 0;
    for (std::size_t i = 0; i < shares.size(); ++i) {
        const double r = std::max(shares[i], 0.0001), t = std::max(counts[i] / today.size(), 0.0001);
        total += (t - r) * std::log(t / r);
    }
    return total;
}
```
The number depends on the parts you choose and on how many values you have. So compare a PSI only with another one that was made in the same way.

## The first day it moved
medium | 10 | CUSUM, change detection

Write `first_alarm(values, mean, slack, limit)`. It keeps two sums that begin at 0. For each value:

- `up` becomes `up + (value - mean - slack)`, but never less than 0
- `down` becomes `down + (mean - slack - value)`, but never less than 0

Return the index of the first value after which one of the sums is **above** `limit`, or -1 if that never happens.

```py starter
def first_alarm(values, mean, slack, limit):
    return -1
```
```py tests
first_alarm([10, 10, 13, 13, 13, 13], 10, 1, 5) == 4
first_alarm([10, 7, 7, 7, 7], 10, 1, 5) == 3  # it also falls
first_alarm([12, 8, 12, 8, 12, 8], 10, 1, 3) == -1  # up and down is no trend
first_alarm([10, 30], 10, 1, 5) == 1
first_alarm([], 10, 1, 5) == -1
first_alarm([11.5] * 100, 10, 1, 5) == 10  # small, but always in the same direction
```
```cpp starter
#include <vector>

int first_alarm(const std::vector<double>& values, double mean, double slack, double limit) {
    return -1;
}
```
```cpp tests
first_alarm({10, 10, 13, 13, 13, 13}, 10, 1, 5) == 4
first_alarm({10, 7, 7, 7, 7}, 10, 1, 5) == 3  // it also falls
first_alarm({12, 8, 12, 8, 12, 8}, 10, 1, 3) == -1  // up and down is no trend
first_alarm({10, 30}, 10, 1, 5) == 1
first_alarm({}, 10, 1, 5) == -1
first_alarm(std::vector<double>(100, 11.5), 10, 1, 5) == 10  // small, but always in the same direction
```

### Question
In the first example the mean is 10 and the slack 1. Each 13 adds 13 - 10 - 1 = 2 to `up`. After the third 13 it is 6, which is above 5. That is index 4.

### Logic
1. Keep both sums, starting at zero.
2. For each value update both. The maximum with 0 makes sure that a long calm time does not build up a reserve that hides a later rise.
3. If one of them is above the limit, return the index.
4. After the loop return -1.

### Code
```py
def first_alarm(values, mean, slack, limit):
    up = down = 0.0
    for i, value in enumerate(values):
        up = max(0.0, up + value - mean - slack)
        down = max(0.0, down + mean - slack - value)
        if up > limit or down > limit:
            return i
    return -1
```
```cpp
#include <algorithm>
#include <vector>

int first_alarm(const std::vector<double>& values, double mean, double slack, double limit) {
    double up = 0, down = 0;
    for (std::size_t i = 0; i < values.size(); ++i) {
        up = std::max(0.0, up + values[i] - mean - slack);
        down = std::max(0.0, down + mean - slack - values[i]);
        if (up > limit || down > limit) return static_cast<int>(i);
    }
    return -1;
}
```
A common choice is a slack of half the shift you want to find, and a limit of four or five standard deviations. A smaller limit finds changes sooner and raises more false alarms. You cannot have both.

## The line is alive, the price is dead
medium | 9 | staleness, heartbeats, debugging
kind: bug

The exchange sends prices, and a heartbeat every second so that you know the line works. One morning the price channel broke, but the heartbeats kept coming. The strategy traded for twenty minutes on one old price. Click the line that makes the old price look young, then fix the class.

```py buggy
class Feed:
    def __init__(self):
        self.price = None
        self.updated = None

    def on_message(self, now, kind, value=None):
        """kind is "price" or "heartbeat"."""
        self.updated = now  #!bug
        if kind == "price":
            self.price = value

    def get(self, now, most):
        """The last price, or None if it is older than `most` seconds."""
        if self.price is None or now - self.updated > most:
            return None
        return self.price
```
```py tests
f = Feed()
f.get(0, 5) == None
f.on_message(10, "heartbeat")
f.get(10, 5) == None
f.on_message(11, "price", 190.5)
f.get(12, 5) == 190.5
for t in range(12, 60): f.on_message(t, "heartbeat")
f.get(60, 5) == None  # the line is alive, the price is 49 seconds old
f.on_message(61, "price", 188.0)
f.get(66, 5) == 188.0
f.get(67, 5) == None
```

### Question
What does `updated` stand for: the last message, or the last price? Which of them does `get` need?

### Logic
`updated` is set for every message, so each heartbeat makes the old price young again.

`get` wants to know the age of the **price**. So the time must be stored together with the price, and only then.

### Code
```py
class Feed:
    def __init__(self):
        self.price = None
        self.updated = None

    def on_message(self, now, kind, value=None):
        """kind is "price" or "heartbeat"."""
        if kind == "price":
            self.price = value
            self.updated = now

    def get(self, now, most):
        """The last price, or None if it is older than `most` seconds."""
        if self.price is None or now - self.updated > most:
            return None
        return self.price
```
The heartbeat is still useful for another question. No price for ten seconds, but heartbeats: perhaps nobody is trading. No price and no heartbeats: the line is dead. Better still, use the time that the exchange has written into the price.

## Fresh, old or not there
medium | 11 | OUTER APPLY, staleness
lang: tsql
tables: quotes

A strategy wanted to trade at the times in `signals`. For each signal find the last quote of the symbol at or before that time. Show `signal_id`, `symbol`, the `bid` of this quote, its age in whole seconds as `age_seconds`, and a `verdict`: `ok` if the quote is at most 60 seconds old, `stale` if it is older, and `missing` if there is none (then `bid` and `age_seconds` are `NULL`). Sort by `signal_id`.

```tsql setup
CREATE TABLE signals (signal_id int NOT NULL PRIMARY KEY, symbol varchar(10) NOT NULL, wanted_at datetime2(3) NOT NULL);
INSERT INTO signals
SELECT ROW_NUMBER() OVER (ORDER BY symbol, quoted_at), symbol, DATEADD(second, CASE WHEN DAY(quoted_at) % 2 = 0 THEN 45 ELSE 4000 END, quoted_at)
FROM quotes WHERE bid = (SELECT MAX(q.bid) FROM quotes AS q WHERE q.symbol = quotes.symbol AND CAST(q.quoted_at AS date) = CAST(quotes.quoted_at AS date));
INSERT INTO signals SELECT 800, symbol, MAX(quoted_at) FROM quotes GROUP BY symbol HAVING symbol = 'AAPL';
INSERT INTO signals SELECT 801, symbol, DATEADD(second, 60, MAX(quoted_at)) FROM quotes GROUP BY symbol HAVING symbol = 'AAPL';
INSERT INTO signals VALUES (900, 'AAPL', '2020-01-01 10:00:00'), (901, 'NOPE', '2030-01-01 10:00:00');
```
```tsql hidden
INSERT INTO signals SELECT 802, symbol, DATEADD(second, 61, MAX(quoted_at)) FROM quotes GROUP BY symbol HAVING symbol = 'AAPL';
```

### Question
A signal for a symbol that has no quote at all, or only later ones, must still appear in the result, with the verdict `missing`. A quote that is an hour old is a quote, but you must not trade on it.

### Logic
1. For each signal you need one row from another table: the newest quote that is not after the signal. That is `TOP (1)` with `ORDER BY quoted_at DESC` inside an `APPLY`.
2. Use `OUTER APPLY`, so that signals without a quote stay in the result.
3. The age is `DATEDIFF` in seconds between the quote and the signal.
4. For the verdict ask first whether there is a quote at all, then for its age. If you ask for the age first, `NULL` falls into the last branch.

### Code
```tsql
SELECT s.signal_id, s.symbol, q.bid,
       DATEDIFF(second, q.quoted_at, s.wanted_at) AS age_seconds,
       CASE WHEN q.quoted_at IS NULL THEN 'missing'
            WHEN DATEDIFF(second, q.quoted_at, s.wanted_at) <= 60 THEN 'ok'
            ELSE 'stale' END AS verdict
FROM signals AS s
OUTER APPLY (
    SELECT TOP (1) quoted_at, bid
    FROM quotes
    WHERE symbol = s.symbol AND quoted_at <= s.wanted_at
    ORDER BY quoted_at DESC
) AS q
ORDER BY s.signal_id;
```
Run this over your backtest once. If a tenth of your trades used a stale quote, a tenth of your profit may never have been there. `DATEDIFF` counts how often the second changes, so for exact limits compare in milliseconds.

## The largest gap between two curves
hard | 14 | Kolmogorov-Smirnov, merging, ties

For each number `x`, the **share curve** of a sample is the share of its values that are at most `x`. The Kolmogorov-Smirnov distance of two samples is the largest difference between their two curves. It is 0 if they are the same and 1 if they do not overlap at all. Write `ks(a, b)`. Neither sample is empty, they can have different sizes, and values can appear several times. The starter gives the right answer but compares every value with every other, O(n²). Make it fast enough for a day of ticks.

```py starter
def ks(a, b):
    def share(sample, x):
        return sum(v <= x for v in sample) / len(sample)
    return max(abs(share(a, x) - share(b, x)) for x in a + b)
```
```py tests
near(ks([1, 2, 3, 4], [1, 2, 3, 4]), 0.0)
near(ks([1, 2, 3], [4, 5, 6]), 1.0)
near(ks([1, 2, 3, 4], [3, 4, 5, 6]), 0.5)
near(ks([5, 5, 5, 5], [5]), 0.0)  # the same value everywhere
near(ks([1, 2, 2, 3], [2, 2, 2, 9, 9]), 0.4)
near(ks([1], [2, 2, 1, 1]), 0.5)
import random
r = random.Random(5)
many = [r.gauss(0, 1) for _ in range(2000)], [r.gauss(0.5, 1) for _ in range(2000)]
within(0.2, lambda: ks(*many))
near(ks(*many), 0.202)
```
```cpp starter
#include <algorithm>
#include <cmath>
#include <vector>

double ks(std::vector<double> a, std::vector<double> b) {
    const auto share = [](const std::vector<double>& s, double x) { return double(std::count_if(s.begin(), s.end(), [&](double v) { return v <= x; })) / s.size(); };
    double most = 0;
    for (const auto* s : {&a, &b}) for (double x : *s) most = std::max(most, std::abs(share(a, x) - share(b, x)));
    return most;
}
```
```cpp tests
near(ks({1, 2, 3, 4}, {1, 2, 3, 4}), 0.0)
near(ks({1, 2, 3}, {4, 5, 6}), 1.0)
near(ks({1, 2, 3, 4}, {3, 4, 5, 6}), 0.5)
near(ks({5, 5, 5, 5}, {5}), 0.0)  // the same value everywhere
near(ks({1, 2, 2, 3}, {2, 2, 2, 9, 9}), 0.4)
near(ks({1}, {2, 2, 1, 1}), 0.5)
std::vector<double> x, y;
for (int i = 0; i < 12000; ++i) x.push_back(i * 7919 % 12007), y.push_back(i * 7927 % 12007 + 1200.5);
within(100, [&] { ks(x, y); })
near(ks(x, y), 0.1, 0.001)
```

### Question
For `[1, 2, 3, 4]` and `[3, 4, 5, 6]` look at `x = 2`. Half of the first sample is at most 2, and nothing of the second. The difference is 0.5, and nowhere is it larger.

### Logic
1. The curves only change at values that exist in one of the samples. So it is enough to look there.
2. Sort both samples. Now walk through both at the same time, as when merging two sorted lists.
3. In each step take the smaller of the two next values. Move on in **both** samples as long as they have this same value. Only after all equal values are passed is the difference of the curves meaningful.
4. The position in each sample, divided by its size, is the value of its curve. Compare the difference with the largest so far.
5. When one sample is at its end, its curve is 1 and the other one can only come closer. So you can stop.

Step 3 is where most solutions fail: with equal values and only one step at a time, you measure a difference in the middle of a jump.

### Code
```py
def ks(a, b):
    a, b = sorted(a), sorted(b)
    i = j = 0
    most = 0.0
    while i < len(a) and j < len(b):
        x = min(a[i], b[j])
        while i < len(a) and a[i] == x:
            i += 1
        while j < len(b) and b[j] == x:
            j += 1
        most = max(most, abs(i / len(a) - j / len(b)))
    return most
```
```cpp
#include <algorithm>
#include <cmath>
#include <vector>

double ks(std::vector<double> a, std::vector<double> b) {
    std::sort(a.begin(), a.end());
    std::sort(b.begin(), b.end());
    std::size_t i = 0, j = 0;
    double most = 0;
    while (i < a.size() && j < b.size()) {
        const double x = std::min(a[i], b[j]);
        while (i < a.size() && a[i] == x) ++i;
        while (j < b.size() && b[j] == x) ++j;
        most = std::max(most, std::abs(double(i) / a.size() - double(j) / b.size()));
    }
    return most;
}
```
Compared with PSI you need no bins and no logarithms. For two large samples of sizes n and m that come from the same source, the distance stays below about 1.36 times the root of (n + m) / (n m) in 95 percent of all cases.
