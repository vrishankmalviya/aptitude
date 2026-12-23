---
title: Overfitting
about: Why the best of many tries looks brilliant, and how much of it you may believe
minutes: 45
---
If you try enough ideas, one of them will look great. That is not talent, it is arithmetic. This module is about the distance between the result you see and the result you may believe.

## The best of 200 coins

Here are 200 strategies that do nothing at all. Their daily profit is pure chance. We test them on two years and take the best one:

```py run
import numpy as np

rng = np.random.default_rng(2026)
def sharpe(pnl):
    return pnl.mean(axis=-1) / pnl.std(axis=-1) * 252 ** 0.5

two_years = sharpe(rng.normal(0, 0.01, (200, 504)))
print("best Sharpe ratio of the 200:   ", two_years.max().round(2))
print("the same one in the years after:", sharpe(rng.normal(0, 0.01, 504)).round(2))
```
```out
best Sharpe ratio of the 200:    1.88
the same one in the years after: -0.52
```

A Sharpe ratio of almost 2, from nothing. In a presentation it would look excellent. The years after are new chance, and they know nothing of the past.

## How good must the best one be

You can compute what luck alone gives you. It depends on the number of tries and on the length of the data:

```py run
from math import e
from statistics import NormalDist

def best_by_luck(tries, years):
    z, g = NormalDist().inv_cdf, 0.5772                          # g is Euler's constant
    largest = (1 - g) * z(1 - 1 / tries) + g * z(1 - 1 / (tries * e))
    return largest / years ** 0.5                                # a yearly Sharpe ratio is known to 1 / sqrt(years)

for tries in (10, 100, 1000, 10_000):
    print(f"{tries:6d} tries:", *(f"{best_by_luck(tries, y):5.2f}" for y in (2, 5, 10)), "  with 2, 5 and 10 years of data")
```
```out
    10 tries:  1.11  0.70  0.50   with 2, 5 and 10 years of data
   100 tries:  1.79  1.13  0.80   with 2, 5 and 10 years of data
  1000 tries:  2.30  1.46  1.03   with 2, 5 and 10 years of data
 10000 tries:  2.73  1.73  1.22   with 2, 5 and 10 years of data
```

Read it as a hurdle. If you tried 1,000 variants on 5 years, then a Sharpe ratio of about 1.5 is what you would expect from **useless** strategies. Yours has to be clearly better.

The numbers assume that the tries are independent. Twenty windows of the same moving average are not twenty tries, but they are also more than one.

## Count your tries

Count every run. Also the ones you would rather forget, and the ones of your colleagues on the same data. "We only tested this one idea" is rarely true: the idea came from a paper, and the paper shows the best of many as well.

Keep a small table for it: when, which idea, which parameters, which data, which result. It takes a minute per run, and it is the only way to know the size of the hurdle later.

## Data that you look at once

Put the last part of your data away before you begin. Choose with the first part. At the very end, look at the last part, **once**:

```py run
import numpy as np

rng = np.random.default_rng(12)
def sharpe(pnl):
    return pnl.mean(axis=-1) / pnl.std(axis=-1) * 252 ** 0.5

honest, second_look = [], []
for _ in range(200):
    first, last = rng.normal(0, 0.01, (50, 756)), rng.normal(0, 0.01, (50, 252))     # 50 useless strategies each time
    honest.append(sharpe(last[sharpe(first).argmax()]))                              # choose on the first part
    second_look.append(sharpe(last).max())                                           # try again until the last part looks good
print("chosen on the first part, seen on the last:", round(np.mean(honest), 2))
print("chosen on the last part:                   ", round(np.mean(second_look), 2))
```
```out
chosen on the first part, seen on the last: -0.02
chosen on the last part:                    2.26
```

The honest way shows zero, which is the truth. If you go back, change something and look again, the last part has become part of the training. After a few rounds you are in the second line.

## A hill, not a needle

```py run
result = {10: 0.4, 15: 0.9, 20: 1.1, 25: 1.0, 30: 0.8, 35: 0.2, 40: 1.6, 45: 0.1, 50: 0.3}
for window, sharpe in result.items():
    print(f"window {window}: {sharpe:4.1f} {'#' * round(sharpe * 20)}")
```
```out
window 10:  0.4 ########
window 15:  0.9 ##################
window 20:  1.1 ######################
window 25:  1.0 ####################
window 30:  0.8 ################
window 35:  0.2 ####
window 40:  1.6 ################################
window 45:  0.1 ##
window 50:  0.3 ######
```

A window of 40 days gives the best result. But 35 and 45 are bad, and no real effect cares about five days more or less. Around 20 all the neighbours are good as well. Take the middle of the hill, even if its peak is lower.

## Compare with shifted copies

This test needs no formula. Take your signal and shift it by many days against the returns. A shifted signal keeps all its habits: how often it trades, how long it holds. It only no longer fits the days. If many shifted copies earn as much as yours, then yours is nothing special:

```py run
import numpy as np

rng = np.random.default_rng(3)
returns = rng.normal(0, 0.01, 1000)
habit = np.repeat(rng.choice([-1.0, 1.0], 200), 5)                 # holds each position for five days
skill = np.where(rng.random(1000) < 0.56, np.sign(returns), -np.sign(returns))    # right on 56 percent of the days

for name, signal in (("chance", habit), ("skill", skill)):
    copies = np.array([np.roll(signal, k) @ returns for k in range(1000)])
    print(f"{name}: earns {copies[0]:+.2f}, and {np.mean(copies >= copies[0]):.1%} of the shifted copies earn at least as much")
```
```out
chance: earns +0.24, and 23.2% of the shifted copies earn at least as much
skill: earns +1.05, and 0.1% of the shifted copies earn at least as much
```

A small percentage means: hard to explain by chance. But the number is only valid for a **single** strategy. If you tested a hundred, the best one will have a small percentage too.

## How much to believe

| You found it by | Believe |
|---|---|
| one idea, a reason first, then one test | the result, minus its error |
| one idea with a few parameters | the middle of the hill, not the peak |
| hundreds of variants | only what is far above the hurdle |
| looking at the last part several times | nothing yet. Wait for new data |

Three habits help more than statistics. Write down **why** it should work before you test. Use few parameters. And be suspicious of rules with odd numbers in them, such as "buy on Tuesdays after 13 down days".

> "How do you know that it is not overfitted?" comes in every interview with a backtest in it. Say how many variants you tried, how long the data are, what luck would have given you, and what happened on data you had not touched.

# Practice

## One of twenty
easy | 5 | multiple testing, probability
kind: number
answer: 64.15
tolerance: 0.1
unit: percent

You test 20 useless signals. For each one, the chance to look "significant at 5 percent" by pure luck is 5 percent. The tests are independent. How likely is it, in percent, that **at least one** of them looks significant?

### Question
"At least one" is awkward to count directly. What is the opposite of it?

### Logic
1. The opposite is: none of them looks significant.
2. One signal does not look significant with probability 0.95. All 20 with 0.95 to the power of 20, which is 0.3585.
3. So at least one does with 1 - 0.3585 = 0.6415.

### Code
```py
print(round(100 * (1 - 0.95 ** 20), 2))
```
So a single significant result out of twenty is what you should **expect**. A simple cure is to divide the limit by the number of tests: 5 percent divided by 20 is 0.25 percent.

## Chosen by the exam
easy | 6 | train and test, debugging
kind: bug

`train` and `test` map each parameter to its result. The function should choose a parameter and return it together with an honest estimate of what it will earn. Click the line that makes the estimate too good, then fix it.

```py buggy
def choose(train, test):
    """Returns (parameter, expected result)."""
    best = max(test, key=test.get)  #!bug
    return best, test[best]
```
```py tests
choose({10: 0.8, 20: 1.5, 30: 1.1}, {10: 0.9, 20: 0.2, 30: 0.4}) == (20, 0.2)
choose({5: 1.0}, {5: -0.3}) == (5, -0.3)
choose({"a": 0.1, "b": 0.2}, {"a": 3.0, "b": 0.0}) == ("b", 0.0)  # an honest zero
```

### Question
Which data should make the choice, and which data should judge it?

### Logic
If the test data choose the winner, the winner is the one that was luckiest **on the test data**. Its result there is then no estimate for the future any more. It is the maximum of several tries.

Let the training data choose. Then look up the result of exactly this choice in the test data, whatever it is.

### Code
```py
def choose(train, test):
    """Returns (parameter, expected result)."""
    best = max(train, key=train.get)
    return best, test[best]
```
In real code this mistake is rarely so visible. It looks like a loop over parameters, a table of test results, and somebody who picks the best line of it.

## The middle of the hill
medium | 8 | robustness, sliding window

`results[i]` is the result with the parameter number `i`, and neighbours are similar parameters. Write `stable_choice(results)`, which returns the position whose average over itself and its two neighbours is largest. The first and the last position have only one neighbour, so they cannot be chosen. If two are equal, take the first. There are at least three results.

```py starter
def stable_choice(results):
    return results.index(max(results))
```
```py tests
stable_choice([0.4, 0.9, 1.1, 1.0, 0.8, 0.2, 1.6, 0.1, 0.3]) == 2  # the hill, not the needle
stable_choice([5, 1, 1]) == 1
stable_choice([1, 1, 1, 1]) == 1
stable_choice([0, 0, 0, 3, 3, 3]) == 4
stable_choice([-5, -1, -2, -9]) == 1
```
```cpp starter
#include <algorithm>
#include <vector>

std::size_t stable_choice(const std::vector<double>& results) {
    return std::max_element(results.begin(), results.end()) - results.begin();
}
```
```cpp tests
stable_choice({0.4, 0.9, 1.1, 1.0, 0.8, 0.2, 1.6, 0.1, 0.3}) == 2  // the hill, not the needle
stable_choice({5, 1, 1}) == 1
stable_choice({1, 1, 1, 1}) == 1
stable_choice({0, 0, 0, 3, 3, 3}) == 4
stable_choice({-5, -1, -2, -9}) == 1
```

### Question
The largest number is 1.6, but its neighbours are 0.2 and 0.1. The group 0.9, 1.1, 1.0 has the best average, and its middle is position 2.

### Logic
1. Go through all positions except the first and the last.
2. For each, add up the value and its two neighbours. You do not need to divide by 3, because that does not change the order.
3. Remember the position with the largest sum. Only replace it if the new sum is **larger**, so that the first one wins a tie.

### Code
```py
def stable_choice(results):
    return max(range(1, len(results) - 1), key=lambda i: sum(results[i - 1:i + 2]))
```
```cpp
#include <vector>

std::size_t stable_choice(const std::vector<double>& results) {
    std::size_t best = 1;
    double best_sum = results[0] + results[1] + results[2];
    for (std::size_t i = 2; i + 1 < results.size(); ++i) {
        const double sum = results[i - 1] + results[i] + results[i + 1];
        if (sum > best_sum) {
            best_sum = sum;
            best = i;
        }
    }
    return best;
}
```
With two parameters the hill has two dimensions: average over the 3 by 3 neighbours. If the best region lies at the edge of what you tried, your range was too small.

## Which signals survive
medium | 11 | multiple testing, false discovery

You tested many signals and have a p-value for each: the chance to see such a result by luck. Write `survivors(p, q)` with the method of Benjamini and Hochberg. Sort the p-values. Find the **largest** rank `k` (counted from 1) whose p-value is at most `q * k / n`. All signals up to this rank survive. Return their positions in the original list, sorted.

```py starter
def survivors(p, q):
    return [i for i, x in enumerate(p) if x <= q]
```
```py tests
survivors([0.01, 0.04, 0.03, 0.005], 0.05) == [0, 1, 2, 3]
survivors([0.01, 0.2, 0.03, 0.8], 0.05) == [0]
survivors([0.04] * 20, 0.05) == list(range(20))
survivors([0.04] + [0.9] * 19, 0.05) == []  # one of twenty
survivors([0.02, 0.021, 0.022], 0.022) == [0, 1, 2]  # the first two only pass because of the third
survivors([], 0.05) == []
```
```cpp starter
#include <vector>

std::vector<int> survivors(const std::vector<double>& p, double q) {
    std::vector<int> out;
    for (int i = 0; i < static_cast<int>(p.size()); ++i)
        if (p[i] <= q) out.push_back(i);
    return out;
}
```
```cpp tests
survivors({0.01, 0.04, 0.03, 0.005}, 0.05) == {0, 1, 2, 3}
survivors({0.01, 0.2, 0.03, 0.8}, 0.05) == {0}
survivors(std::vector<double>(20, 0.04), 0.05).size() == 20
std::vector<double> one(20, 0.9);
one[0] = 0.04;
survivors(one, 0.05).empty()  // one of twenty
survivors({0.02, 0.021, 0.022}, 0.022) == {0, 1, 2}  // the first two only pass because of the third
survivors({}, 0.05).empty()
```

### Question
Four p-values, `q` is 0.05. Sorted they are 0.005, 0.01, 0.03, 0.04, and the limits are 0.0125, 0.025, 0.0375, 0.05. Even the largest one is below its limit, so all four survive. In the second check, 0.03 has the limit 0.025 and fails.

### Logic
1. Sort the positions by their p-value.
2. Go through the ranks 1 to `n`. For each, compare the p-value with `q * rank / n`.
3. Remember the **last** rank that passes. Do not stop at the first one that fails, because a later rank may pass again, and then everything before it passes too.
4. Return the positions of all ranks up to the remembered one, sorted.

### Code
```py
def survivors(p, q):
    order = sorted(range(len(p)), key=lambda i: p[i])
    last = 0
    for rank, i in enumerate(order, 1):
        if p[i] <= q * rank / len(p):
            last = rank
    return sorted(order[:last])
```
```cpp
#include <algorithm>
#include <numeric>
#include <vector>

std::vector<int> survivors(const std::vector<double>& p, double q) {
    std::vector<int> order(p.size());
    std::iota(order.begin(), order.end(), 0);
    std::sort(order.begin(), order.end(), [&](int a, int b) { return p[a] < p[b]; });
    std::size_t last = 0;
    for (std::size_t rank = 1; rank <= order.size(); ++rank)
        if (p[order[rank - 1]] <= q * rank / p.size()) last = rank;
    order.resize(last);
    std::sort(order.begin(), order.end());
    return order;
}
```
The promise is: among the survivors, at most a fraction `q` is expected to be luck. That is weaker than "no mistake at all", and for research it is usually what you want.

## Which idea was tested to death
medium | 10 | aggregation, multiple testing
lang: sql

The team logs every test in `runs`: the idea, the yearly Sharpe ratio and the years of data. For each idea return `idea`, `tries`, `best` (the largest Sharpe ratio), `luck`, and `verdict`. `luck` is `sqrt(2 * ln(tries)) / sqrt(years)`, rounded to two digits, a rough limit for the best of many useless tries. All runs of an idea use the same number of years. The verdict is `'look closer'` if `best` is above the rounded `luck`, otherwise `'luck'`. Sort by `idea`.

```sql setup
CREATE TABLE runs (run_id integer PRIMARY KEY, idea varchar(20) NOT NULL, sharpe numeric(5,2) NOT NULL, years integer NOT NULL);
INSERT INTO runs (run_id, idea, sharpe, years)
SELECT n, 'moving average', ROUND((0.2 + 0.9 * SIN(n))::numeric, 2), 4 FROM generate_series(1, 60) AS n;
INSERT INTO runs VALUES (61, 'earnings drift', 0.95, 9), (62, 'earnings drift', 0.70, 9), (63, 'earnings drift', 0.81, 9), (64, 'full moon', 0.40, 4), (65, 'full moon', -0.10, 4), (66, 'full moon', 0.20, 4), (67, 'full moon', 0.35, 4), (68, 'spread trade', 0.30, 4);
```
```sql hidden
INSERT INTO runs VALUES (80, 'coin flip', 0.00, 4);
```

### Question
The moving average was tested 60 times on 4 years. The best run has 1.10, but the best of 60 useless runs would reach about 1.43. For an idea that was tested only once, `ln(1)` is 0, so the limit is 0.

### Logic
1. Make one group per idea.
2. Count the runs and take the largest Sharpe ratio.
3. The years are the same within an idea, so take `MAX` of them.
4. Compute the limit from the count. `sqrt` and `ln` return floating point numbers, and `ROUND` with digits needs `numeric`, so cast.
5. Compare. To avoid writing the formula twice, compute it in a CTE.

### Code
```sql
WITH per_idea AS (
    SELECT idea, COUNT(*) AS tries, MAX(sharpe) AS best,
           ROUND((SQRT(2 * LN(COUNT(*))) / SQRT(MAX(years)))::numeric, 2) AS luck
    FROM runs
    GROUP BY idea
)
SELECT idea, tries, best, luck,
       CASE WHEN best > luck THEN 'look closer' ELSE 'luck' END AS verdict
FROM per_idea
ORDER BY idea;
```
An idea with a single run always passes this check, because there is nothing to correct for. Its own error remains: one run on 4 years is known to about half a point.

## Shift and compare
hard | 13 | permutation test, p-value

Write `shift_p(signal, returns)`. It compares the total profit of the signal, the sum of `signal[t] * returns[t]`, with that of all `n` circular shifts of the signal, the unshifted one included. Return the fraction of shifts whose profit is **at least** as large. Treat a difference below `1e-12` as equal.

```py starter
def shift_p(signal, returns):
    return 1.0
```
```py tests
shift_p([1, 0, 0, 0], [0.04, 0.01, 0.02, 0.03]) == 0.25  # the best of four
shift_p([1, 0, 0, 0], [0.01, 0.04, 0.02, 0.03]) == 1.0  # the worst of four
shift_p([1, 1, 1], [0.1, -0.2, 0.3]) == 1.0  # always long: every shift is the same
shift_p([1, -1, 1, -1], [0.01, -0.01, 0.01, -0.01]) == 0.5
near(shift_p([1, 1, -1, -1, 1], [0.02, 0.01, -0.03, -0.01, 0.0]), 0.2)
import random
rng = random.Random(1)
s = [rng.choice((-1, 1)) for _ in range(1000)]; r = [rng.gauss(0, 0.01) for _ in range(1000)];
0 < shift_p(s, r) <= 1
```
```cpp starter
#include <vector>

double shift_p(const std::vector<double>& signal, const std::vector<double>& returns) {
    return 1.0;
}
```
```cpp tests
shift_p({1, 0, 0, 0}, {0.04, 0.01, 0.02, 0.03}) == 0.25  // the best of four
shift_p({1, 0, 0, 0}, {0.01, 0.04, 0.02, 0.03}) == 1.0  // the worst of four
shift_p({1, 1, 1}, {0.1, -0.2, 0.3}) == 1.0  // always long: every shift is the same
shift_p({1, -1, 1, -1}, {0.01, -0.01, 0.01, -0.01}) == 0.5
near(shift_p({1, 1, -1, -1, 1}, {0.02, 0.01, -0.03, -0.01, 0.0}), 0.2)
within(1500, [] { shift_p(std::vector<double>(4000, 1.0), std::vector<double>(4000, 0.5)); })
```

### Question
The signal is long on the first day only, and the first day is the best one. The three shifted copies are long on a worse day. So only 1 of 4 is at least as good: 0.25.

### Logic
1. Compute the profit of the signal as it is.
2. For each shift `k` from 0 to `n - 1`, pair the signal of day `t` with the return of day `t + k`, and start again at the beginning when you pass the end. The remainder operator does that.
3. Count the shifts whose profit is at least the original one, with a tiny tolerance.
4. Divide by `n`. The unshifted signal always counts, so the result is never 0.

That is `n` times `n` multiplications, which is fine for a few thousand days.

### Code
```py
def shift_p(signal, returns):
    n = len(signal)
    twice = list(returns) + list(returns)
    profit = [sum(map(lambda s, r: s * r, signal, twice[k:k + n])) for k in range(n)]
    return sum(x >= profit[0] - 1e-12 for x in profit) / n
```
```cpp
#include <vector>

double shift_p(const std::vector<double>& signal, const std::vector<double>& returns) {
    const std::size_t n = signal.size();
    double actual = 0;
    std::size_t as_good = 0;
    for (std::size_t k = 0; k < n; ++k) {
        double profit = 0;
        for (std::size_t t = 0; t < n; ++t) profit += signal[t] * returns[t + k < n ? t + k : t + k - n];
        if (k == 0) actual = profit;
        as_good += profit >= actual - 1e-12;
    }
    return static_cast<double>(as_good) / n;
}
```
"At least as large" matters. A signal that is always long gets 1.0: whatever it earned, it earned by being long and not by timing. For very long series, all shifts can be computed at once with a Fourier transform.
