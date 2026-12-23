---
title: Statistics for returns
about: Volatility, correlation, beta, and how sure you may be of any of them
minutes: 45
---
A backtest gives you one number from one history. Statistics tells you how much that number could have been luck. In returns, luck is large: the noise of a single day is often thirty times bigger than the average daily gain.

## Mean and volatility

```py run
import numpy as np

r = np.array([0.012, -0.008, 0.004, -0.015, 0.010, 0.006])
mean, vol = r.mean(), r.std(ddof=1)
print(round(mean, 5), round(vol, 5))
print("per year:", round(mean * 252, 3), round(vol * np.sqrt(252), 3))
```
```out
0.0015 0.01069
per year: 0.378 0.17
```

Volatility is the standard deviation of returns. `ddof=1` divides by `n - 1`, the usual choice for a sample. NumPy uses `ddof=0` by default and pandas uses `ddof=1`, so the same data can give two answers.

Means grow with time, and volatility grows with the **square root** of time. That is why 252 trading days multiply the mean by 252 and the volatility by about 15.9. The rule assumes that days are independent of each other.

## Sharpe ratio, and its error

The Sharpe ratio is the average excess return divided by its volatility, normally per year. A rough standard error for a yearly Sharpe ratio is one divided by the square root of the number of years.

```py run
import numpy as np

def sharpe(r, periods=252):
    return r.mean() / r.std(ddof=1) * np.sqrt(periods)

rng = np.random.default_rng(1)
lucky = [sharpe(rng.normal(0, 0.01, 252)) for _ in range(1000)]
print("spread of one-year Sharpe ratios with no skill:", round(float(np.std(lucky)), 2))
print("best of 1000:", round(max(lucky), 2))
```
```out
spread of one-year Sharpe ratios with no skill: 1.01
best of 1000: 3.16
```

These thousand strategies are pure coin flips. After one year their Sharpe ratios spread by about 1, and the best one shows more than 3. If you tried many ideas and kept the best, its Sharpe ratio tells you how many you tried.

## Is the mean different from zero?

The t-statistic is the mean divided by its standard error, which is the volatility divided by the square root of `n`. Above 2 in size is unusual for pure noise: it happens about once in twenty tries.

```py run
import numpy as np

def t_stat(r):
    return r.mean() / (r.std(ddof=1) / np.sqrt(len(r)))

rng = np.random.default_rng(3)
r = rng.normal(0.0004, 0.01, 252 * 4)
print(round(t_stat(r), 2))
print("years needed for t = 2 at a true Sharpe ratio of 0.5:", (2 / 0.5) ** 2)
```
```out
2.35
years needed for t = 2 at a true Sharpe ratio of 0.5: 16.0
```

For a yearly Sharpe ratio `S` over `T` years, `t` is about `S` times the square root of `T`. A true Sharpe ratio of 0.5 needs 16 years of data before you can tell it from zero.

## Correlation

Correlation measures how two series move together, from -1 to 1. Always take it from **returns**, never from prices.

```py run
import numpy as np

def corr(a, b):
    return np.corrcoef(a, b)[0, 1]

rng = np.random.default_rng(5)
pairs = rng.normal(0, 1, (300, 2, 1000))        # 300 pairs of unrelated series
steps = [abs(corr(a, b)) for a, b in pairs]
levels = [abs(corr(a.cumsum(), b.cumsum())) for a, b in pairs]
print("typical correlation of the steps: ", round(float(np.mean(steps)), 2))
print("typical correlation of the levels:", round(float(np.mean(levels)), 2))
```
```out
typical correlation of the steps:  0.02
typical correlation of the levels: 0.41
```

No pair has anything in common. The steps show that, while the running sums look related, because both wander. A well-known paper made the point by "explaining" the S&P 500 with butter production in Bangladesh.

## Beta: a line through the cloud

Beta says how much a stock moves when the market moves by 1. It is the slope of the best line, which equals covariance divided by the variance of the market.

```py run
import numpy as np

rng = np.random.default_rng(11)
market = rng.normal(0.0003, 0.01, 750)
stock = 0.0001 + 1.3 * market + rng.normal(0, 0.012, 750)

beta = np.cov(stock, market)[0, 1] / market.var(ddof=1)
X = np.column_stack([np.ones_like(market), market])
alpha_ls, beta_ls = np.linalg.lstsq(X, stock, rcond=None)[0]
rest = stock - X @ [alpha_ls, beta_ls]
print(round(beta, 3), round(beta_ls, 3))
print("share explained:", round(1 - rest.var() / stock.var(), 3))
```
```out
1.381 1.381
share explained: 0.552
```

To hedge a position of 1 million dollars with a beta of 1.3, sell 1.3 million of the index. The part the line does not explain is what you are left holding.

## Returns are not normal

Large moves come far more often than a normal distribution allows, and quiet and wild days come in clusters.

```py run
import numpy as np

rng = np.random.default_rng(2)
normal = rng.normal(size=100_000)
fat = rng.standard_t(3, size=100_000)
fat = fat / fat.std()
for name, x in [("normal", normal), ("fat tails", fat)]:
    print(f"{name:10} days beyond 5 sigma per 100,000: {(np.abs(x) > 5).sum()}")
```
```out
normal     days beyond 5 sigma per 100,000: 0
fat tails  days beyond 5 sigma per 100,000: 278
```

Real daily returns look more like the second line. A model that says "a once in ten thousand years event" three times per decade is wrong about the tails, not unlucky.

## When you have no formula, resample

The bootstrap answers "how much could this number move?" for almost any statistic. Draw days with replacement, compute the statistic, repeat.

```py run
import numpy as np

rng = np.random.default_rng(4)
r = rng.normal(0.0006, 0.01, 500)
picks = rng.integers(0, len(r), (2000, len(r)))
means = r[picks].mean(axis=1) * 252
low, high = np.percentile(means, [2.5, 97.5])
print(f"yearly mean {r.mean() * 252:.1%}, 95% range {low:.1%} to {high:.1%}")
```
```out
yearly mean 16.1%, 95% range -6.5% to 38.1%
```

Two years of data, and the honest answer is a range that is wider than the number itself. Drawing single days destroys clusters, so for strategies with memory draw blocks of days instead.

| Quantity | Formula | Grows with time |
|---|---|---|
| mean return | sum / n | T |
| volatility | sample standard deviation | √T |
| Sharpe ratio | mean / volatility | √T |
| t-statistic | Sharpe per period × √n | √n |
| beta | cov(stock, market) / var(market) | |

> A favourite question: "Your strategy has a Sharpe ratio of 1.5 over one year. Do you believe it?" The t-statistic is about 1.5, so noise alone gets there about one time in fifteen. Then ask how many versions were tried.

# Practice

## The Sharpe ratio
easy | 7 | Sharpe ratio, volatility

Write `sharpe(returns, risk_free=0.0, periods=252)`. `risk_free` is a **yearly** rate. Take it off each period's return as `risk_free / periods`. Use the sample standard deviation. Return `nan` when the volatility is zero or there are fewer than two returns.

```py starter
import numpy as np

def sharpe(returns, risk_free=0.0, periods=252):
    ...
```
```py tests
import numpy as np
near(sharpe([0.01, -0.01, 0.02, 0.0]), 6.1482, 1e-4)
near(sharpe([0.03, 0.01, 0.02], risk_free=0.12, periods=12), 3.4641, 1e-4)
np.isnan(sharpe([0.01])) == True
np.isnan(sharpe([0.0, 0.0, 0.0])) == True  # no movement, no ratio
```

### Question
For the second check, 12 percent per year is 1 percent per month. The excess returns are 2, 0 and 1 percent, with a mean of 1 percent and a deviation of 1 percent. That is 1 per month, or √12 = 3.46 per year.

### Logic
1. Turn the input into an array and take off the risk-free rate per period.
2. With fewer than two values there is no sample deviation. Return `nan`.
3. Compute the standard deviation with `ddof=1`. If it is 0, return `nan`.
4. Divide the mean by it and multiply by the square root of the number of periods per year.

### Code
```py
import numpy as np

def sharpe(returns, risk_free=0.0, periods=252):
    excess = np.asarray(returns, dtype=float) - risk_free / periods
    if len(excess) < 2:
        return float("nan")
    vol = excess.std(ddof=1)
    if vol == 0:
        return float("nan")
    return float(excess.mean() / vol * np.sqrt(periods))
```
Common slips: multiplying by 252 when it should be the square root, and forgetting that monthly data needs `periods=12`.

## How many years
easy | 5 | t-statistic, mental maths
kind: number
answer: 4
tolerance: 0.05
unit: years

A strategy has a true yearly Sharpe ratio of 1.0. How many years of returns do you need before you can expect a t-statistic of 2?

### Question
The t-statistic grows with the square root of time. At one year it equals the yearly Sharpe ratio.

### Logic
`t = S × √T`. You want `t = 2` with `S = 1`. Solve for `T` by squaring both sides: `T = (t / S)²`.

### Code
```py
print((2 / 1.0) ** 2)
```
At a Sharpe ratio of 0.5 it takes 16 years, at 2 it takes one. Half the quality needs four times the data. This single formula answers a whole family of interview questions.

## Hedge with beta
medium | 10 | beta, hedging

`stock` and `market` are lists of returns for the same days. Write `hedge(stock, market, position)` that returns a tuple: the beta of the stock, the dollar amount of the index to hold so that the market risk of `position` dollars of stock cancels out, and the share of the stock's variance that remains after the hedge.

```py starter
import numpy as np

def hedge(stock, market, position):
    ...
```
```py tests
import numpy as np
m = [0.01, -0.02, 0.015, 0.0, -0.005]
hedge([2 * x for x in m], m, 1000) == (2.0, -2000.0, 0.0)  # moves exactly twice as much
hedge([0.001 + x for x in m], m, -500) == (1.0, 500.0, 0.0)  # a constant extra return is not market risk
b, h, left = hedge([0.02, -0.01, 0.01, 0.01, -0.02], m, 1000)
near(b, 0.86666667, 1e-6)
near(left, 0.47839506, 1e-6)
```

### Question
A stock that always moves twice as much as the market has a beta of 2. To cancel 1000 dollars of it you sell 2000 dollars of the index, so the answer is -2000.

### Logic
1. Beta is the covariance of stock and market divided by the variance of the market. Use the same `ddof` for both.
2. The hedge is `-beta * position`.
3. The hedged return is `stock - beta * market`. Its variance divided by the variance of the stock is the share that remains.

### Code
```py
import numpy as np

def hedge(stock, market, position):
    s, m = np.asarray(stock, dtype=float), np.asarray(market, dtype=float)
    beta = np.cov(s, m)[0, 1] / m.var(ddof=1)
    rest = s - beta * m
    return float(beta), float(-beta * position), float(rest.var(ddof=1) / s.var(ddof=1))
```
Mixing `np.cov`, which uses `n - 1`, with `m.var()`, which uses `n`, makes beta wrong by a factor of `n / (n - 1)`. With 250 days nobody notices, and in the check with 5 days it is 25 percent.

## The volatility that jumps
medium | 9 | volatility, debugging
kind: bug

This function should return the yearly volatility of daily closes. The risk team says it is far too high, and that it changes when the stock price doubles. Click the line that is wrong, then fix it. Use simple returns and the sample standard deviation.

```py buggy
import numpy as np

def yearly_vol(closes, days=252):
    closes = np.asarray(closes, dtype=float)
    moves = np.diff(closes)  #!bug
    return float(moves.std(ddof=1) * np.sqrt(days))
```
```py tests
import numpy as np
near(yearly_vol([100, 101, 99.99, 100.9899]), 0.18330303, 1e-6)
near(yearly_vol([200, 202, 199.98, 201.9798]), 0.18330303, 1e-6)  # twice the price, same risk
near(yearly_vol([100, 110, 121]), 0.0, 1e-9)  # the same return every day
```

### Question
A volatility is a percentage. What unit does the number in this function have?

### Logic
`np.diff` gives moves in **dollars**. A stock at 200 moves twice as many dollars as the same stock at 100, while its risk per invested dollar is the same. Divide each move by the price before it.

### Code
```py
import numpy as np

def yearly_vol(closes, days=252):
    closes = np.asarray(closes, dtype=float)
    returns = closes[1:] / closes[:-1] - 1
    return float(returns.std(ddof=1) * np.sqrt(days))
```
Checking the unit of a number finds many bugs without running anything. If you double the input and the answer should not change, that also makes a good test.

## Volatility that reacts
medium | 11 | EWMA, risk

Risk systems often weigh recent days more. With a decay `lam`, the variance forecast after each day is `lam * old + (1 - lam) * r²`. The first forecast is the square of the first return. Write `ewma_vol(returns, lam=0.94)` that returns a list with the daily volatility (the square root) after each day.

```py starter
def ewma_vol(returns, lam=0.94):
    ...
```
```py tests
ewma_vol([0.01, 0.01, 0.01]) == [0.01, 0.01, 0.01]
near(ewma_vol([0.01, 0.05])[1], (0.94 * 0.01**2 + 0.06 * 0.05**2) ** 0.5, 1e-12)  # a shock moves it at once
near(ewma_vol([0.0, 0.10, 0.0], lam=0.5)[2], 0.05, 1e-12)
ewma_vol([]) == []
```

### Question
After the returns 0, 10 percent and 0 with a decay of one half, the variance goes 0, 0.005, 0.0025. The square root of the last is 5 percent: the shock fades and does not disappear.

### Logic
1. Keep one number, the variance.
2. On the first day set it to the square of the return.
3. On every other day mix the old variance and the new square with the weights `lam` and `1 - lam`.
4. Append the square root each day.

### Code
```py
def ewma_vol(returns, lam=0.94):
    out, variance = [], None
    for r in returns:
        variance = r * r if variance is None else lam * variance + (1 - lam) * r * r
        out.append(variance ** 0.5)
    return out
```
It uses squared returns without subtracting the mean, because the daily mean is tiny next to the noise. The value 0.94 for daily data became popular through RiskMetrics in the 1990s. A day from 11 days ago counts about half as much as today.

## Block bootstrap
hard | 16 | bootstrap, simulation, interview

Write `sharpe_range(returns, block, draws, seed)`. It estimates how much a yearly Sharpe ratio could vary. For each draw, build a series as long as the original from blocks of `block` consecutive days, with random starting days, and cut it to the right length. Compute the yearly Sharpe ratio of each draw (252 days, `ddof=1`). Return the 5th and 95th percentile. Use `np.random.default_rng(seed)`. Blocks may wrap around from the last day to the first.

```py starter
import numpy as np

def sharpe_range(returns, block, draws, seed):
    ...
```
```py tests
import numpy as np
rng = np.random.default_rng(0)
noise = rng.normal(0.0005, 0.01, 1000)
low, high = sharpe_range(noise, 5, 1000, 1)
true = noise.mean() / noise.std(ddof=1) * np.sqrt(252)
low < true < high
near(high - low, 3.29 / np.sqrt(1000 / 252), 0.25)  # four years of data: about 1.65 wide
sharpe_range(noise, 5, 200, 7) == sharpe_range(noise, 5, 200, 7)  # the same seed gives the same answer
runs = np.repeat(rng.normal(0.0005, 0.01, 100), 10)
one, ten = sharpe_range(runs, 1, 1000, 2), sharpe_range(runs, 50, 1000, 2)
(ten[1] - ten[0]) > 2 * (one[1] - one[0])  # single days hide the clusters
within(5, lambda: sharpe_range(noise, 20, 2000, 3))
```

### Question
If good days come in runs, then drawing single days breaks the runs apart and makes the result look more certain than it is. Drawing whole blocks keeps the runs.

### Logic
1. One draw needs `ceil(n / block)` blocks.
2. Choose random starting days for all blocks of all draws at once.
3. Add 0, 1, 2 … `block - 1` to each start to get the days of a block. Take the result modulo `n`, so that blocks wrap around.
4. Line up the blocks of a draw and cut to `n` days.
5. Use the days as positions into the returns. You get a table with one draw per row. Compute mean, deviation and Sharpe ratio along the rows.
6. Return the two percentiles.

### Code
```py
import numpy as np

def sharpe_range(returns, block, draws, seed):
    r = np.asarray(returns, dtype=float)
    n, rng = len(r), np.random.default_rng(seed)
    starts = rng.integers(0, n, (draws, -(-n // block)))
    days = (starts[:, :, None] + np.arange(block)) % n
    sample = r[days.reshape(draws, -1)[:, :n]]
    ratios = sample.mean(axis=1) / sample.std(axis=1, ddof=1) * np.sqrt(252)
    low, high = np.percentile(ratios, [5, 95])
    return float(low), float(high)
```
`-(-n // block)` rounds up. A reasonable block is longer than the memory of the strategy, for example the typical holding time. If the range includes zero, say so before you say the Sharpe ratio.
