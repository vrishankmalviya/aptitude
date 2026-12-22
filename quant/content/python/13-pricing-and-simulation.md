---
title: Pricing and simulation
about: Black-Scholes, implied volatility, Monte Carlo and trees, written by hand
minutes: 50
---
You will rarely write an option pricer from zero at work, and you will be asked to in interviews. Writing each method once also teaches you what its answers are worth.

## Money later is worth less

One dollar in a year is worth `exp(-r)` dollars today at a continuous rate `r`. Every price below is an average of future payments, discounted to today.

## Black-Scholes

A European call pays `max(S - K, 0)` at expiry. Under the Black-Scholes assumptions its price has a formula. `N` is the normal distribution function, `S` the spot, `K` the strike, `t` the time in years, `r` the rate and `vol` the volatility.

```py run
from math import exp, log, sqrt
from statistics import NormalDist

N = NormalDist().cdf

def call(S, K, t, r, vol):
    d1 = (log(S / K) + (r + vol * vol / 2) * t) / (vol * sqrt(t))
    d2 = d1 - vol * sqrt(t)
    return S * N(d1) - K * exp(-r * t) * N(d2)

print(round(call(100, 100, 1, 0.05, 0.20), 4))
print(round(call(100, 100, 1 / 12, 0.0, 0.20), 4), "against", round(0.4 * 100 * 0.20 * sqrt(1 / 12), 4))
```
```out
10.4506
2.303 against 2.3094
```

The second line shows a rule for mental maths: an option at the money costs about `0.4 × S × vol × √t`. Traders use it to check systems, and interviewers to check you.

`N(d2)` is the chance that the option ends in the money, in the risk-neutral world. `N(d1)` is the delta: how many shares hedge one call.

## Put-call parity

A call minus a put with the same strike is a forward. This holds without any model:

`C - P = S - K × exp(-r t)` for a stock without dividends.

If quotes break this rule by more than the cost of trading, something is wrong: with the market, or far more often with your data.

## Greeks by bumping

A Greek is a slope. You can always measure it: move one input a little both ways, and divide the change in price by the change in input.

```py run
from math import exp, log, sqrt
from statistics import NormalDist

N = NormalDist().cdf

def call(S, K, t, r, vol):
    d1 = (log(S / K) + (r + vol * vol / 2) * t) / (vol * sqrt(t))
    return S * N(d1) - K * exp(-r * t) * N(d1 - vol * sqrt(t))

h = 0.01
up, mid, down = (call(100 + d, 100, 0.5, 0.03, 0.25) for d in (h, 0, -h))
print("delta", round((up - down) / (2 * h), 4))
print("gamma", round((up - 2 * mid + down) / h**2, 4))
print("vega per point", round((call(100, 100, 0.5, 0.03, 0.26) - call(100, 100, 0.5, 0.03, 0.24)) / 2, 4))
```
```out
delta 0.5688
gamma 0.0222
vega per point 0.2779
```

Too large a bump misses the slope, and too small a one drowns in rounding error. For double precision something like 0.01 percent of the spot works well.

## Implied volatility: solve backwards

The market gives a price, and the desk wants the volatility that produces it. There is no formula, but the price rises with volatility, so you can search. Halving an interval always works:

```py run
def bisect_root(f, low, high, steps=60):
    for _ in range(steps):
        mid = (low + high) / 2
        if f(mid) < 0:
            low = mid
        else:
            high = mid
    return (low + high) / 2

print(round(bisect_root(lambda x: x * x - 2, 0, 2), 6))
```
```out
1.414214
```

Sixty halvings shrink the interval by a factor of about a billion billion. Newton's method needs five or six steps, but it can run away when the slope is almost flat, as it is far from the money.

## Monte Carlo

Simulate many futures, pay out in each, average, discount. It works for payoffs that have no formula. Always report the **standard error**, because a simulated price without one is a guess.

```py run
import numpy as np

rng = np.random.default_rng(42)
S, K, t, r, vol, n = 100, 100, 1, 0.05, 0.20, 200_000

z = rng.standard_normal(n)
end = S * np.exp((r - vol**2 / 2) * t + vol * np.sqrt(t) * z)
pay = np.exp(-r * t) * np.maximum(end - K, 0)
print(f"{pay.mean():.3f} +/- {pay.std(ddof=1) / np.sqrt(n):.3f}   (formula 10.451)")

both = np.exp(-r * t) * np.maximum(S * np.exp((r - vol**2 / 2) * t + vol * np.sqrt(t) * np.array([z, -z])) - K, 0)
pairs = both.mean(axis=0)
print(f"{pairs.mean():.3f} +/- {pairs.std(ddof=1) / np.sqrt(n):.3f}   with mirrored paths")
```
```out
10.463 +/- 0.033   (formula 10.451)
10.472 +/- 0.017   with mirrored paths
```

The error shrinks with the square root of the number of paths: one more digit costs a hundred times the work. The term `- vol**2 / 2` keeps the average of the simulated price at the forward. Forget it and every option is too expensive. The second line uses each random number twice, once with the sign flipped, which cancels part of the noise.

## Trees

A binomial tree lets the price go up by a factor `u` or down by `1 / u` in each small step. Walk backwards from the end: the value at a node is the discounted average of the two after it. At each node you can also ask "would I exercise now?", which the formula cannot do. That is how American options are priced. You will build one below.

| Method | Good for | Weak spot |
|---|---|---|
| Formula | speed, millions of prices | only simple payoffs |
| Tree | early exercise | many underlyings |
| Monte Carlo | complex and path-dependent payoffs | slow, noisy |

> Most asked in this area: write Black-Scholes, explain delta in one sentence, find the implied volatility, and "how would you make the Monte Carlo faster?". For the last one have three answers ready: vectorise, reduce variance, run in parallel.

# Practice

## Call and put
easy | 9 | Black-Scholes

Write `price(S, K, t, r, vol, kind)` for a European option without dividends, with `kind` as `"C"` or `"P"`. When `t` or `vol` is 0, return the discounted value of the payoff at the forward price, for a call `max(S - K * exp(-r * t), 0)`.

```py starter
from math import exp, log, sqrt
from statistics import NormalDist

def price(S, K, t, r, vol, kind):
    ...
```
```py tests
from math import exp
near(price(100, 100, 1, 0.05, 0.20, "C"), 10.450584, 1e-5)
near(price(100, 100, 1, 0.05, 0.20, "P"), 5.573526, 1e-5)
near(price(42, 40, 0.5, 0.10, 0.20, "C") - price(42, 40, 0.5, 0.10, 0.20, "P"), 42 - 40 * exp(-0.05), 1e-9)  # put-call parity
price(105, 100, 0, 0.05, 0.2, "C") == 5.0  # at expiry
price(105, 100, 0, 0.05, 0.2, "P") == 0.0
near(price(100, 100, 1, 0.05, 0, "C"), 100 - 100 * exp(-0.05), 1e-9)  # no uncertainty
```

### Question
You know the formula for the call. For the put you can write a second formula or use parity.

### Logic
1. Compute the discounted strike `K * exp(-r * t)` once.
2. If time or volatility is 0, the formula divides by zero. Return the payoff against the discounted strike.
3. Otherwise compute `d1` and `d2`.
4. Call: `S * N(d1) - discounted strike * N(d2)`. Put: `discounted strike * N(-d2) - S * N(-d1)`.

### Code
```py
from math import exp, log, sqrt
from statistics import NormalDist

def price(S, K, t, r, vol, kind):
    N, sign = NormalDist().cdf, 1 if kind == "C" else -1
    pv = K * exp(-r * t)
    if t <= 0 or vol <= 0:
        return float(max(sign * (S - pv), 0.0))
    d1 = (log(S / K) + (r + vol * vol / 2) * t) / (vol * sqrt(t))
    d2 = d1 - vol * sqrt(t)
    return sign * (S * N(sign * d1) - pv * N(sign * d2))
```
With `sign` as +1 or -1, one formula covers both. The parity check in the tests needs no reference values, which makes it a test you can always write.

## Quick option price
easy | 4 | mental maths, options
kind: number
answer: 8
tolerance: 0.1
unit: dollars

A stock trades at 200. Volatility is 20 percent, interest is zero, and the option at the money expires in three months. Use the rule `0.4 × S × vol × √t`. What does it cost?

### Question
Three months are a quarter of a year. Take the square root first.

### Logic
√0.25 is 0.5. Then 200 × 0.20 is 40, half of that is 20, and 0.4 × 20 is the answer.

### Code
```py
print(0.4 * 200 * 0.20 * 0.25 ** 0.5)
```
The exact formula gives 7.98. The 0.4 is 1 / √(2π), which is 0.3989. The rule works for options at the money and gets worse as you move away.

## Implied volatility
medium | 14 | root finding, interview

Write `implied_vol(target, S, K, t, r)` that returns the volatility at which a European **call** costs `target`, accurate to one millionth. Search between 0.0001 and 5. If the target lies below the price at the lower end or above the price at the upper end, return `None`.

```py given
from math import exp, log, sqrt
from statistics import NormalDist

def call(S, K, t, r, vol):
    N = NormalDist().cdf
    d1 = (log(S / K) + (r + vol * vol / 2) * t) / (vol * sqrt(t))
    return S * N(d1) - K * exp(-r * t) * N(d1 - vol * sqrt(t))
```
```py starter
def implied_vol(target, S, K, t, r):
    ...
```
```py tests
near(implied_vol(10.450584, 100, 100, 1, 0.05), 0.20, 1e-5)
near(implied_vol(call(100, 150, 0.1, 0.0, 0.9), 100, 150, 0.1, 0.0), 0.9, 1e-5)  # far from the money
near(implied_vol(call(100, 90, 2, 0.02, 0.05), 100, 90, 2, 0.02), 0.05, 1e-4)
implied_vol(1.0, 100, 50, 1, 0.0) == None  # less than the option is worth when exercised
implied_vol(101.0, 100, 100, 1, 0.0) == None  # more than the stock itself
```

### Question
You know the price and look for the volatility. `call` is given. The higher the volatility, the higher the price, without exception. That makes the search easy.

### Logic
1. Check the ends of the range. If the target is outside of the two prices, no volatility fits, so return `None`.
2. Try the middle of the range. If the price there is too low, the answer is in the upper half, otherwise in the lower half.
3. Repeat until the range is small enough. From 5 down to a millionth takes 23 halvings. Do 60 and stop thinking about it.

### Code
```py
def implied_vol(target, S, K, t, r):
    low, high = 1e-4, 5.0
    if not call(S, K, t, r, low) <= target <= call(S, K, t, r, high):
        return None
    for _ in range(60):
        mid = (low + high) / 2
        if call(S, K, t, r, mid) < target:
            low = mid
        else:
            high = mid
    return (low + high) / 2
```
Be ready for the follow-up: "Make it faster." Newton's method divides the price error by vega and needs about five steps. Keep bisection as the fallback for options where vega is almost zero.

## The simulated price that is too high
medium | 9 | Monte Carlo, debugging
kind: bug

This simulation of a European call always comes out higher than the formula, with any number of paths. Click the line that is wrong, then fix it.

```py buggy
import numpy as np

def mc_call(S, K, t, r, vol, n, seed=0):
    z = np.random.default_rng(seed).standard_normal(n)
    end = S * np.exp(r * t + vol * np.sqrt(t) * z)  #!bug
    pay = np.maximum(end - K, 0)
    return float(np.exp(-r * t) * pay.mean())
```
```py tests
near(mc_call(100, 100, 1, 0.05, 0.20, 400_000), 10.4506, 0.08)
near(mc_call(100, 0.0001, 1, 0.05, 0.40, 400_000), 100.0, 0.5)  # a strike of almost zero is the stock itself
near(mc_call(100, 120, 0.5, 0.0, 0.30, 400_000, seed=3), 2.504, 0.06)
```

### Question
The second check is a hint. A call with a strike of zero is just the stock, so its price must be 100. What does this version give?

### Logic
The average of `exp(vol * √t * z)` is not 1. It is `exp(vol² * t / 2)`, because a curve that bends upward gains more from high values than it loses from low ones. Without a correction the simulated stock grows faster than the interest rate, and every call is too expensive. Subtract `vol² / 2` from the rate in the exponent.

### Code
```py
import numpy as np

def mc_call(S, K, t, r, vol, n, seed=0):
    z = np.random.default_rng(seed).standard_normal(n)
    end = S * np.exp((r - vol**2 / 2) * t + vol * np.sqrt(t) * z)
    pay = np.maximum(end - K, 0)
    return float(np.exp(-r * t) * pay.mean())
```
Before you trust any simulation, let it price something you already know, such as the stock itself or a forward. That test takes one line and finds this bug every time.

## Asian option with an honest error
medium | 13 | Monte Carlo, vectorising

An Asian call pays `max(average - K, 0)`, where the average is taken over the closing prices of `days` equal steps up to expiry (without the starting price). Write `asian_call(S, K, t, r, vol, days, paths, seed)` that returns the price and its standard error. Use `np.random.default_rng(seed)` and no Python loop over paths.

```py starter
import numpy as np

def asian_call(S, K, t, r, vol, days, paths, seed):
    ...
```
```py tests
p, e = asian_call(100, 100, 1, 0.05, 0.20, 12, 200_000, 1)
near(p, 6.17, 0.08)
0.015 < e < 0.025
one, _ = asian_call(100, 100, 1, 0.05, 0.20, 1, 200_000, 1)
near(one, 10.4506, 0.12)  # an average over one day is a normal call
_, few = asian_call(100, 100, 1, 0.05, 0.20, 12, 5_000, 2)
_, many = asian_call(100, 100, 1, 0.05, 0.20, 12, 80_000, 2)
near(few / many, 4.0, 0.4)  # 16 times the paths, a quarter of the error
```

### Question
For each simulated path you need the price on every day, then their average, then the payoff. The average moves less than the final price, so this option is cheaper than a normal call.

### Logic
1. Draw a table of random numbers with one row per path and one column per day.
2. One step of length `dt = t / days` adds `(r - vol²/2) dt + vol √dt z` to the **logarithm** of the price.
3. The running sum along each row gives the log price on every day. `exp` turns it into prices.
4. Average along the row, take the payoff, discount.
5. The price is the mean over all paths. The standard error is the sample deviation divided by the square root of the number of paths.

### Code
```py
import numpy as np

def asian_call(S, K, t, r, vol, days, paths, seed):
    dt = t / days
    z = np.random.default_rng(seed).standard_normal((paths, days))
    steps = (r - vol**2 / 2) * dt + vol * np.sqrt(dt) * z
    prices = S * np.exp(np.cumsum(steps, axis=1))
    pay = np.exp(-r * t) * np.maximum(prices.mean(axis=1) - K, 0)
    return float(pay.mean()), float(pay.std(ddof=1) / np.sqrt(paths))
```
Watch the memory: a million paths with 252 days are 2 GB. Work in batches and add up the sums. A good way to cut the error is a control variate: price the same option on the geometric average, which has a formula, and correct by how far the simulation missed it.

## American put on a tree
hard | 18 | trees, early exercise, interview

Write `american_put(S, K, t, r, vol, steps)` with a binomial tree: `u = exp(vol * √dt)`, `d = 1 / u`, probability of an up move `p = (exp(r * dt) - d) / (u - d)`. At every node the holder may exercise and receive `K - price`. Keep memory proportional to `steps`.

```py starter
import numpy as np

def american_put(S, K, t, r, vol, steps):
    ...
```
```py tests
near(american_put(50, 50, 5 / 12, 0.10, 0.40, 5), 4.49, 0.01)  # a well-known textbook example
near(american_put(100, 100, 1, 0.05, 0.20, 1000), 6.090, 0.005)
american_put(100, 100, 1, 0.05, 0.20, 500) > 5.5735  # worth more than the European put
near(american_put(100, 100, 1, 0.0, 0.20, 500), 7.9656, 0.01)  # without interest, waiting costs nothing
american_put(10, 100, 1, 0.05, 0.20, 100) == 90.0  # exercise at once
within(2, lambda: american_put(100, 100, 1, 0.05, 0.2, 2000))
```

### Question
Think of a grid. After `n` steps there are `n + 1` possible prices, from all down to all up. You know the payoff on the last day. Work back towards today, and at each node take the better of waiting and exercising.

### Logic
1. Compute the prices on the last day: `S * u^(ups - downs)` with 0 to `steps` ups.
2. The option values there are the payoffs `max(K - price, 0)`.
3. Go back one step at a time. The value of waiting is the discounted average of the two neighbours: `disc * (p * up + (1 - p) * down)`.
4. Compute the prices of that earlier step and compare with `K - price`. Keep the larger.
5. After all steps one value is left.

One array that gets shorter by one each time is enough. With array operations each step is one line.

### Code
```py
import numpy as np

def american_put(S, K, t, r, vol, steps):
    dt = t / steps
    u = np.exp(vol * np.sqrt(dt))
    p = (np.exp(r * dt) - 1 / u) / (u - 1 / u)
    disc = np.exp(-r * dt)
    price = S * u ** (2.0 * np.arange(steps + 1) - steps)
    value = np.maximum(K - price, 0.0)
    for _ in range(steps):
        price = price[1:] / u
        value = np.maximum(disc * (p * value[1:] + (1 - p) * value[:-1]), K - price)
    return float(value[0])
```
`price[1:] / u` gives the prices one step earlier: the node with `j` ups is one down move away from the later node with `j + 1`. The result jumps a little between even and odd numbers of steps, so people average two neighbouring sizes.
