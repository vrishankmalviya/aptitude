---
title: Audit a backtest
about: Take a brilliant result apart, one question at a time, and see what is left
minutes: 50
tables: fills, orders, prices
---
Now everything comes together. You get a backtest with a wonderful curve, from a colleague, from a paper, or from an AI. Your job is not to admire it. Your job is to find out what is left when each comfortable assumption is replaced by an honest one.

## The delivery

"Every day we buy the 30 shares that fell most. They bounce back. Sharpe ratio above 4, four years of data." Here is the data and the code. We built this market ourselves, so we know the truth: **nobody can earn anything in it**. Each step up is as likely as a step down.

```py given
import numpy as np

def market(seed=0, firms=300, days=1000):
    rng = np.random.default_rng(seed)
    value = 100 * np.exp(np.cumsum(rng.normal(-0.0002, 0.02, (days, firms)), axis=0))      # a fair game
    close = value * (1 + 0.003 * rng.choice([-1, 1], (days, firms)))                       # the last trade was at the bid or at the ask
    listed = np.minimum.accumulate(value, axis=0) >= 50                                    # whoever lost half has left the index
    return close, listed

def backtest(close, allowed, look, delay=0, cost=0.0, n=30):
    returns = np.diff(close, axis=0) / close[:-1]
    held, pnl = np.zeros(close.shape[1]), []
    for t in range(look, len(returns) - delay):
        change = np.where(allowed[t], close[t] / close[t - look], np.inf)
        want = np.zeros(close.shape[1])
        want[np.argpartition(change, n)[:n]] = 1 / n                                       # equal weight in the n worst
        pnl.append(want @ returns[t + delay] - cost * np.abs(want - held).sum())
        held = want
    return np.array(pnl)

def report(name, pnl):
    print(f"{name:42s} Sharpe {pnl.mean() / pnl.std() * 252 ** 0.5:6.2f}   {pnl.mean() * 252:7.1%} a year")

close, listed = market()
survivors = np.broadcast_to(listed[-1], listed.shape)                                      # the list of today, for all days
```
```py run
report("as delivered", backtest(close, survivors, look=1))
```
```out
as delivered                               Sharpe   4.12     24.9% a year
```

## First question: could you know it?

The signal needs the closing price. And the code buys at **the same** closing price. To do that you would have to know the close before the close. Give yourself one more day, decide today and trade tomorrow:

```py run
report("as delivered", backtest(close, survivors, look=1))
report("traded one day later", backtest(close, survivors, look=1, delay=1))
```
```out
as delivered                               Sharpe   4.12     24.9% a year
traded one day later                       Sharpe   1.94     11.6% a year
```

More than half is gone. This is the most useful test of all, and it costs one line. But why did it fall so much? The closes in this market are the last trades of the day. Some of them happened at the bid, others at the ask. The shares that "fell most" are often just the ones whose last trade was at the bid, and on the next day this difference comes back. Nobody can earn it, because to buy you pay the ask.

## Second question: who is in the list?

`survivors` is the list of today, used for all days. The strategy buys shares that have fallen, and in this list every one of them recovered, or it would not be in it. Use the list of each day instead:

```py run
report("today's list", backtest(close, survivors, look=1, delay=1))
report("the list of each day", backtest(close, listed, look=1, delay=1))
```
```out
today's list                               Sharpe   1.94     11.6% a year
the list of each day                       Sharpe   0.06      0.4% a year
```

And that was the rest of it. A result of about zero, in a market in which nothing can be earned. This is the right answer.

## Third question: what does it cost?

The strategy replaces almost its whole portfolio every day. Even if there had been something left:

```py run
report("honest, without costs", backtest(close, listed, look=1, delay=1))
report("5 basis points", backtest(close, listed, look=1, delay=1, cost=0.0005))
report("30 basis points, the half spread here", backtest(close, listed, look=1, delay=1, cost=0.003))
```
```out
honest, without costs                      Sharpe   0.06      0.4% a year
5 basis points                             Sharpe  -3.60    -21.9% a year
30 basis points, the half spread here      Sharpe -21.78   -133.3% a year
```

It pays the spread every day on most of the portfolio. (More than 100 percent a year can be lost here, because the test bets the same amount every day, whatever is left.)

## Fourth question: how many tries?

Ask for the other runs. If there are none, make them yourself:

```py run
for look in (1, 2, 3, 5, 10, 20):
    report(f"as delivered, look = {look}", backtest(close, survivors, look=look))
```
```out
as delivered, look = 1                     Sharpe   4.12     24.9% a year
as delivered, look = 2                     Sharpe   3.70     21.2% a year
as delivered, look = 3                     Sharpe   3.96     22.8% a year
as delivered, look = 5                     Sharpe   3.32     19.7% a year
as delivered, look = 10                    Sharpe   2.84     16.3% a year
as delivered, look = 20                    Sharpe   3.09     18.8% a year
```

All of them look good here, so it is not one lucky parameter. That is worth knowing, and it is **not** a proof. A mistake in the data makes every parameter look good. A stable result only tells you that you did not find it by luck.

## Fifth question: where does the money come from?

Split the profit by year, by symbol, by long and short, and look at the best days. A real effect is spread out. A mistake or a lucky event sits in one corner:

```py run
pnl = backtest(close, survivors, look=1)
years = np.array_split(pnl, 4)
print("by year:             ", *(f"{y.sum():6.1%}" for y in years))
print("without the best 10 days:", f"{np.sort(pnl)[:-10].sum():.1%}", "of", f"{pnl.sum():.1%}")
```
```out
by year:               20.0%  32.0%  27.9%  18.9%
without the best 10 days: 88.4% of 98.8%
```

## The quick checks

Do these before you read a single line of code. They need only a function that you can call:

| Check | Honest result | Suspicious |
|---|---|---|
| trade one step later | a little weaker | collapses |
| cost twice as much | a bit less profit | the profit was only in the assumption |
| turn the signal round, without costs | the exact opposite | both directions earn money |
| replace the signal by chance | minus the costs | still positive |
| cut the future off | the past stays the same | past positions change |
| leave out the best ten days | smaller, still there | gone |

Then compare with what is plausible. For a strategy that anybody could copy, a Sharpe ratio of 1 after costs is good. A 4 on daily data is a reason to search for the mistake, not a reason to celebrate.

> The best answer to "here is a backtest, what do you think?" is a list of questions in a fixed order: timing, universe, costs, tries, concentration. Then say what you would run first and why: the delay test, because it is cheap and finds the most.

# Practice

## The wrong square root
easy | 5 | annualising, Sharpe ratio
kind: number
answer: 1.5
tolerance: 0.01

A report shows a Sharpe ratio of 3.3. You look into the code: the strategy has **weekly** returns, and the program computes mean divided by standard deviation, times the square root of 252. A year has 52 weeks. What is the right Sharpe ratio?

### Question
252 is the number of trading days in a year. How many returns does this strategy have per year?

### Logic
1. Undo the wrong factor: 3.3 divided by the square root of 252 is 0.2079. This is the ratio for one week.
2. Apply the right one: times the square root of 52 is 1.499.

### Code
```py
weekly = 3.3 / 252 ** 0.5
print(round(weekly * 52 ** 0.5, 2))
```
The factor is the number of returns per year, whatever they are. For hourly returns it is the number of trading hours. AI assistants like to write 252 everywhere, because most examples use daily data.

## Take away the best days
easy | 7 | sorting, robustness
tables:

Write `without_best(daily, k)`, which returns the total profit without the `k` best days. If there are not more than `k` days, the result is 0.

```py starter
def without_best(daily, k):
    return sum(daily)
```
```py tests
without_best([1, 9, -2, 3, 7], 2) == 2
without_best([1, 2, 3], 0) == 6
without_best([1, 2, 3], 3) == 0
without_best([5], 10) == 0
without_best([-1, -2, -3], 1) == -5  # the best day can be a loss
```
```cpp starter
#include <cstddef>
#include <numeric>
#include <vector>

double without_best(std::vector<double> daily, std::size_t k) {
    return std::accumulate(daily.begin(), daily.end(), 0.0);
}
```
```cpp tests
without_best({1, 9, -2, 3, 7}, 2) == 2
without_best({1, 2, 3}, 0) == 6
without_best({1, 2, 3}, 3) == 0
without_best({5}, 10) == 0
without_best({-1, -2, -3}, 1) == -5  // the best day can be a loss
```

### Question
Without the 9 and the 7, the days 1, -2 and 3 are left. Their sum is 2.

### Logic
1. Sort the days from small to large.
2. Drop the last `k`. Be careful with `k = 0`: in Python the slice `[:-0]` is empty.
3. Add up the rest. If `k` is at least the number of days, nothing is left.

### Code
```py
def without_best(daily, k):
    return sum(sorted(daily)[:max(0, len(daily) - k)])
```
```cpp
#include <algorithm>
#include <cstddef>
#include <functional>
#include <numeric>
#include <vector>

double without_best(std::vector<double> daily, std::size_t k) {
    k = std::min(k, daily.size());
    std::nth_element(daily.begin(), daily.begin() + k, daily.end(), std::greater{});
    return std::accumulate(daily.begin() + k, daily.end(), 0.0);
}
```
`nth_element` puts the `k` largest in front without sorting everything. When you use this check, take away the worst days as well and look at both numbers. Otherwise every strategy looks weak.

## Two lists that slid apart
medium | 11 | alignment, look-ahead, pandas
kind: bug
tables:

Hold the asset on a day if it had risen over the `n` days up to the **day before**. The function reports a profit where there should be a loss. Click the line in which signals and returns stop belonging together, then fix the function.

```py buggy
import pandas as pd

def momentum(close, n):
    returns = close.pct_change().dropna()
    rising = (close / close.shift(n) - 1).dropna() > 0
    size = min(len(rising), len(returns))
    return float((rising.to_numpy()[:size] * returns.to_numpy()[:size]).sum())  #!bug
```
```py tests
import pandas as pd
days = pd.bdate_range("2026-01-05", periods=5)
zigzag = pd.Series([100.0, 110.0, 99.0, 108.9, 98.01], index=days);
near(momentum(zigzag, 1), -0.2)  # after each rise comes a fall
up = pd.Series([100.0, 101.0, 102.01, 103.0301, 104.060401], index=days);
near(momentum(up, 2), 0.02)  # the first signal is known after the third close
near(momentum(up, 1), 0.03)
```

### Question
With `n = 2`, on which day does the list `rising` begin after `dropna`? On which day does the list `returns` begin? The function pairs their first elements.

### Logic
`returns` begins on the second day, `rising` on day `n + 1`. `to_numpy()` throws the dates away, and then both lists are paired from the front. So the signal of day 3 meets the return of day 2. The backtest trades on news from the future, and nothing in the code looks like it.

Two rules. Never drop rows on each side separately. And keep the dates as long as possible: with an index, pandas pairs the rows itself. Then the shift by one day is the only thing you have to think about.

### Code
```py
import pandas as pd

def momentum(close, n):
    returns = close.pct_change()
    rising = (close / close.shift(n) - 1) > 0
    held = rising.shift(1, fill_value=False)
    return float((held * returns).sum())
```
If you have to use plain arrays, write the length check first: `assert len(signal) == len(returns)`. Code that takes the shorter of two lengths hides exactly this mistake.

## The stop that always holds
medium | 8 | stop orders, gaps, debugging
kind: bug
lang: cpp
tables:

A stop order sells as soon as the price falls to the stop. This function tells the backtest at which price a stop is executed during a bar, if at all. In the backtest no loss is ever larger than planned. Click the line that is too optimistic, then fix it.

```cpp given
struct Bar { double open, high, low, close; };
```
```cpp buggy
#include <optional>

std::optional<double> stop_fill(const Bar& bar, double stop) {
    if (bar.low > stop) return std::nullopt;
    return stop;  //!bug
}
```
```cpp tests
stop_fill(Bar{100, 101, 94, 96}, 95).value_or(0) == 95
stop_fill(Bar{80, 85, 78, 84}, 95).value_or(0) == 80  // it opened far below the stop
stop_fill(Bar{100, 101, 96, 97}, 95).has_value() == false
stop_fill(Bar{100, 101, 95, 97}, 95).value_or(0) == 95  // touched
```

### Question
The close yesterday was 100, the stop is at 95. Overnight there is bad news and the bar opens at 80. Who buys your shares at 95?

### Logic
Nobody. A stop order becomes a market order when the stop is reached. If the market opens below it, you get the opening price.

So the price is the **smaller** of the open and the stop. For a short position it is the other way round, the larger of both.

### Code
```cpp
#include <algorithm>
#include <optional>

std::optional<double> stop_fill(const Bar& bar, double stop) {
    if (bar.low > stop) return std::nullopt;
    return std::min(bar.open, stop);
}
```
Even this is friendly: within the bar the price can jump over the stop as well. Large losses are the reason for having a stop, and they are exactly the cases that the wrong version leaves out.

## A fill at a price that never was
medium | 9 | joins, data checks
lang: sql
tables: fills, orders, prices

If a fill has a price that the market did not reach on that day, then either the fill or the bar is wrong. Return `fill_id`, `symbol`, `price`, `low_px`, `high_px` for all fills whose price lies outside the low and the high of the daily bar. Fills without a bar cannot be judged and are left out. Sort by `fill_id`.

### Question
The fill has a time, the bar has a day. The symbol stands in the order.

### Logic
1. Join each fill to its order to get the symbol.
2. Join the bar of the same symbol on the day of the fill. An inner join leaves out fills without a bar, as asked.
3. Keep rows in which the price is below the low or above the high.

### Code
```sql
SELECT f.fill_id, o.symbol, f.price, p.low_px, p.high_px
FROM fills f
JOIN orders o USING (order_id)
JOIN prices p ON p.symbol = o.symbol AND p.trade_date = f.filled_at::date
WHERE f.price NOT BETWEEN p.low_px AND p.high_px
ORDER BY f.fill_id;
```
Run this on the trades of every backtest. Common causes are adjusted bars with unadjusted fills, a wrong time zone that moves the fill to another day, and a program that fills at a price nobody offered.

## Check the checker
medium | 13 | testing a backtest, higher-order functions
tables:

A backtest is a function `run(delay=0, cost=0.0, flip=False)` that returns the total profit. `delay` trades some days later, `cost` is charged per unit traded, `flip` turns every position round. Write `audit(run)`, which returns the names of the checks that **fail**, in this order:

- `"timing"`: the plain run makes a profit, and with `delay=1` less than half of it is left.
- `"costs"`: with `cost=0.001` the profit is not smaller than without costs.
- `"flip"`: the profit with `flip=True` is not the exact opposite of the plain run (allow `1e-9`).

```py starter
def audit(run):
    return []
```
```py tests
def honest(delay=0, cost=0.0, flip=False): return (0.10 - 0.02 * delay) * (-1 if flip else 1) - 50 * cost
def same_close(delay=0, cost=0.0, flip=False): return (0.90 if delay == 0 else 0.01) * (-1 if flip else 1) - 50 * cost
def forgets_costs(delay=0, cost=0.0, flip=False): return 0.10 * (-1 if flip else 1)
def always_wins(delay=0, cost=0.0, flip=False): return 0.10 - 50 * cost
def hopeless(delay=0, cost=0.0, flip=False): return (0.5 if delay == 0 else 0.1)
def loses(delay=0, cost=0.0, flip=False): return (-0.3 if delay == 0 else -0.4) * (-1 if flip else 1) - 50 * cost
audit(honest) == []
audit(same_close) == ["timing"]
audit(forgets_costs) == ["costs"]
audit(always_wins) == ["flip"]
audit(hopeless) == ["timing", "costs", "flip"]
audit(loses) == []  # a loss is allowed, it is only no success
```

### Question
You get a function and know nothing about its inside. You may call it with different arguments and compare the results.

### Logic
1. Run it once without anything special and remember the profit. All three checks compare with it.
2. Timing: run with a delay of 1. The check fails if the plain profit is above 0 and the delayed one is below half of it.
3. Costs: run with costs. More costs must mean less profit. The check fails if the result is the same or better.
4. Flip: run with the positions turned round. Without costs every gain becomes an equal loss, so the two results must add up to 0.
5. Collect the names of the failed checks in the given order.

### Code
```py
def audit(run):
    plain, failed = run(), []
    if plain > 0 and run(delay=1) < plain / 2:
        failed.append("timing")
    if run(cost=0.001) >= plain:
        failed.append("costs")
    if abs(run(flip=True) + plain) > 1e-9:
        failed.append("flip")
    return failed
```
You can run this against code that you never read, for example code that an AI wrote for you this morning. It takes seconds and catches the most expensive mistakes. A clean result does not prove that the backtest is right.

## Do the books agree
hard | 16 | accounting, reconciliation, audit
tables:

The backtest reports its equity for each day. Compute it again from the fills, without looking at its code. `fills` are `(day, symbol, qty, price)` with a negative `qty` for a sale, sorted by day. `closes[day][symbol]` is the close, and days count from 0. Write `first_difference(fills, closes, reported, cash)`, where `cash` is the money at the start. Return the first day on which cash plus positions at the close differs from `reported[day]` by more than 0.01, or -1 if all days agree.

```py starter
def first_difference(fills, closes, reported, cash):
    return -1
```
```py tests
closes = [{"A": 10.0, "B": 5.0}, {"A": 11.0, "B": 5.0}, {"A": 9.0, "B": 6.0}];
fills = [(0, "A", 100, 10.0), (1, "A", -50, 11.0), (1, "B", 20, 5.0)];
first_difference(fills, closes, [1000.0, 1100.0, 1020.0], 1000.0) == -1
first_difference(fills, closes, [1000.0, 1100.0, 1050.0], 1000.0) == 2
first_difference(fills, closes, [1000.0, 1150.0, 1020.0], 1000.0) == 1
first_difference([], closes, [500.0, 500.0, 500.0], 500.0) == -1
first_difference([(0, "A", -10, 12.0)], closes, [1020.0, 1010.0, 1030.0], 1000.0) == -1  # a short sale
first_difference([(2, "B", 1, 6.5)], closes, [0.0, 0.0, 0.0], 0.0) == 2  # bought above the close
```
```cpp given
#include <map>
#include <string>
#include <vector>

struct Fill { int day; std::string symbol; int qty; double price; };
using Closes = std::vector<std::map<std::string, double>>;      // one map per day
```
```cpp starter
int first_difference(const std::vector<Fill>& fills, const Closes& closes, const std::vector<double>& reported, double cash) {
    return -1;
}
```
```cpp tests
const Closes closes{{{"A", 10.0}, {"B", 5.0}}, {{"A", 11.0}, {"B", 5.0}}, {{"A", 9.0}, {"B", 6.0}}};
const std::vector<Fill> fills{{0, "A", 100, 10.0}, {1, "A", -50, 11.0}, {1, "B", 20, 5.0}};
first_difference(fills, closes, {1000, 1100, 1020}, 1000) == -1
first_difference(fills, closes, {1000, 1100, 1050}, 1000) == 2
first_difference(fills, closes, {1000, 1150, 1020}, 1000) == 1
first_difference({}, closes, {500, 500, 500}, 500) == -1
first_difference({{0, "A", -10, 12.0}}, closes, {1020, 1010, 1030}, 1000) == -1  // a short sale
first_difference({{2, "B", 1, 6.5}}, closes, {0, 0, 0}, 0) == 2  // bought above the close
```

### Question
Day 0: buy 100 A for 1,000 dollars. Cash 0, shares worth 1,000, together 1,000. Day 1: sell 50 for 550 and buy 20 B for 100. Cash 450, plus 50 A at 11 and 20 B at 5: 450 + 550 + 100 = 1,100. Day 2: 450 + 450 + 120 = 1,020.

### Logic
1. Keep the cash and, for each symbol, the number of shares.
2. Go through the days. First book all fills of the day: cash goes down by `qty * price`, the shares go up by `qty`. A sale has a negative quantity, so the same formula works.
3. After the last fill of the day, value everything: cash plus shares times close.
4. Compare with the report. Return the day of the first difference that is larger than the tolerance.
5. A pointer into the sorted fills is enough. You never have to go back.

### Code
```py
def first_difference(fills, closes, reported, cash):
    shares, i = {}, 0
    for day, close in enumerate(closes):
        while i < len(fills) and fills[i][0] == day:
            _, symbol, qty, price = fills[i]
            cash -= qty * price
            shares[symbol] = shares.get(symbol, 0) + qty
            i += 1
        equity = cash + sum(n * close[s] for s, n in shares.items() if n)
        if abs(equity - reported[day]) > 0.01:
            return day
    return -1
```
```cpp
#include <cmath>

int first_difference(const std::vector<Fill>& fills, const Closes& closes, const std::vector<double>& reported, double cash) {
    std::map<std::string, int> shares;
    std::size_t i = 0;
    for (int day = 0; day < static_cast<int>(closes.size()); ++day) {
        for (; i < fills.size() && fills[i].day == day; ++i) {
            cash -= fills[i].qty * fills[i].price;
            shares[fills[i].symbol] += fills[i].qty;
        }
        double equity = cash;
        for (const auto& [symbol, n] : shares)
            if (n) equity += n * closes[day].at(symbol);
        if (std::fabs(equity - reported[day]) > 0.01) return day;
    }
    return -1;
}
```
`at` throws if a held share has no close, and `close[s]` raises an error in Python. That is what you want in an audit: a missing price is a finding, not a zero.
