---
title: NumPy arrays
about: Whole columns at once, and the copies you did not know you made
minutes: 40
---
A Python loop looks at one number at a time and checks its type each time. NumPy stores numbers side by side in memory and runs the loop in compiled code. For numeric work that is often thirty to fifty times faster, and the code reads like the formula.

## From lists to arrays

```py run
import numpy as np

prices = np.array([190.0, 191.5, 189.0, 192.25])
print(prices.dtype, prices.shape)
print(prices * 100)
print(prices[1:] / prices[:-1] - 1)
print(prices.mean(), prices.std(ddof=1))
```
```out
float64 (4,)
[19000. 19150. 18900. 19225.]
[ 0.00789474 -0.01305483  0.01719577]
190.6875 1.4630874888399532
```

`prices[1:] / prices[:-1] - 1` is the return from each price to the next, with no loop. Shift by one, divide, subtract: you will write this line hundreds of times.

An array has one type for all elements. That has two consequences worth remembering:

```py run
import numpy as np

qty = np.array([100, 250])
qty[0] = 99.9
print(qty)
print(np.array([1, 2, None]).dtype)
```
```out
[ 99 250]
object
```

An integer array cuts the decimals off without a word. A `None` makes the array hold Python objects, which is slow and breaks the maths. Use `np.nan` for missing numbers.

## Conditions pick elements

A comparison gives an array of booleans, and that array selects.

```py run
import numpy as np

pnl = np.array([120.0, -80.0, 45.0, -200.0, 10.0])
print(pnl > 0)
print(pnl[pnl > 0].sum(), (pnl > 0).mean())
print(np.where(pnl < -100, -100, pnl))
print(pnl[(pnl > 0) & (pnl < 100)])
```
```out
[ True False  True False  True]
175.0 0.6
[ 120.  -80.   45. -100.   10.]
[45. 10.]
```

The mean of booleans is a share: 60 percent winning days. Combine conditions with `&` and `|` and put each in brackets. `and` does not work on arrays.

## Rows, columns and axis

```py run
import numpy as np

# 3 days (rows), 2 assets (columns)
returns = np.array([[0.01, 0.02], [-0.02, 0.00], [0.03, 0.01]])
print(returns.mean(axis=0))
print(returns.sum(axis=1))

weights = np.array([0.6, 0.4])
print(returns @ weights)
```
```out
[0.00666667 0.01      ]
[ 0.03 -0.02  0.04]
[ 0.014 -0.012  0.022]
```

`axis` names the direction that **disappears**. `axis=0` runs down the days and leaves one number per asset. `@` is the matrix product, here the daily return of a portfolio.

## Broadcasting

Arrays of different shapes work together when their shapes match from the right, or when one side has size 1. The smaller one is stretched, without copying.

```py run
import numpy as np

returns = np.array([[0.01, 0.02], [-0.02, 0.00], [0.03, 0.01]])
print((returns - returns.mean(axis=0)).round(4))

qty = np.array([100, 200, 300])
price = np.array([10.0, 11.0])
print((qty[:, None] * price).shape)
```
```out
[[ 0.0033  0.01  ]
 [-0.0267 -0.01  ]
 [ 0.0233  0.    ]]
(3, 2)
```

Shapes `(3, 2)` and `(2,)` fit: each column minus its own mean. `qty[:, None]` turns the shape `(3,)` into `(3, 1)`, and the product becomes a table with every combination.

It also goes wrong without an error. Shapes `(3,)` and `(3, 1)` broadcast to `(3, 3)`, and suddenly nine numbers stand where you expected three. When a result looks odd, print the shapes.

## Views and copies

A slice is a window onto the same memory. Changing it changes the original.

```py run
import numpy as np

prices = np.array([100.0, 101.0, 102.0, 103.0])
window = prices[1:3]
window[:] = 0
print(prices)

picked = prices[[0, 3]]
picked[:] = -1
print(prices)
```
```out
[100.   0.   0. 103.]
[100.   0.   0. 103.]
```

Slices such as `a[1:3]` give views. Lists of positions and conditions give copies. When you hand a slice to other code, or plan to change it, write `.copy()`.

## Missing numbers

`nan` spreads through every sum, on purpose. `np.nanmean` and its relatives skip it. Decide each time whether skipping is right.

```py run
import numpy as np

p = np.array([190.0, np.nan, 189.0])
print(p.mean(), np.nanmean(p), np.isnan(p).sum())
print(np.nan == np.nan)
```
```out
nan 189.5 1
False
```

## Running calculations

`cumsum`, `cumprod` and `maximum.accumulate` carry a result along.

```py run
import numpy as np

r = np.array([0.10, -0.20, 0.05])
equity = np.cumprod(1 + r)
peak = np.maximum.accumulate(equity)
print(equity.round(4))
print((equity / peak - 1).round(4))
```
```out
[1.1   0.88  0.924]
[ 0.   -0.2  -0.16]
```

> Interviewers like "do this without a loop". Think in whole arrays: shift, compare, accumulate, reduce. And say what it costs, because `np.where` computes both branches and every step makes a new array.

# Practice

## Log returns
easy | 6 | vectorising
avoid: \bfor\b, \bwhile\b

Write `log_returns(prices)` that takes a list or array of prices and returns an array with `ln(p[t] / p[t-1])`. Do not write a loop.

```py starter
import numpy as np

def log_returns(prices):
    ...
```
```py tests
import numpy as np
log_returns([100, 110, 99]) == np.log([1.1, 0.9])
len(log_returns([100])) == 0
near(float(log_returns([100, 120, 90, 105]).sum()), float(np.log(1.05)), 1e-12)  # log returns add up over time
```

### Question
Divide each price by the one before it and take the natural logarithm. From three prices you get two returns.

### Logic
1. Turn the input into an array, because it might be a list.
2. Take the logarithm of all prices.
3. Return the differences between neighbours: ln(a / b) is ln(a) - ln(b).

### Code
```py
import numpy as np

def log_returns(prices):
    return np.diff(np.log(np.asarray(prices, dtype=float)))
```
Log returns add up over time, simple returns add up across a portfolio. Say which one you use, and do not mix them in one sum.

## What comes out of these shapes
medium | 6 | broadcasting, reading code
kind: trace

Type exactly what this prints.

```py trace
import numpy as np

a = np.array([1, 2, 3])
b = np.array([[10], [20]])
print((a + b).shape)
print((a + b)[1, 2])
print(a[a > 1].sum())
print((a * a[:, None]).sum())
```
```out
(2, 3)
23
5
36
```

### Question
`a` has the shape `(3,)` and `b` has the shape `(2, 1)`. Work out each shape before you work out numbers.

### Logic
Line the shapes up from the right: 3 against 1 gives 3, and nothing against 2 gives 2. The result has 2 rows and 3 columns, where row 0 adds 10 and row 1 adds 20. In the last line `a[:, None]` is a column, so you get the full multiplication table.

### Code
- The shape is `(2, 3)`.
- Row 1, column 2 is 3 + 20 = `23`.
- Values above 1 are 2 and 3, together `5`.
- The sum of the multiplication table is (1 + 2 + 3) times (1 + 2 + 3) = `36`.

## Drawdown without a loop
medium | 9 | accumulate, drawdown
avoid: \bfor\b, \bwhile\b

Write `drawdowns(returns)` that takes daily simple returns and returns an array with the drawdown on each day, as a number that is zero or negative. The account starts at 1.0, and that starting value counts as the first peak. No loops.

```py starter
import numpy as np

def drawdowns(returns):
    ...
```
```py tests
import numpy as np
drawdowns([0.10, -0.20, 0.05]) == np.array([0.0, -0.20, -0.16])
drawdowns([-0.5, 1.0]) == np.array([-0.5, 0.0])  # a loss on the first day is a drawdown
drawdowns([0.1, 0.1]) == np.array([0.0, 0.0])
```

### Question
On the third day of the first example the account is worth 1.10 × 0.80 × 1.05 = 0.924. The peak was 1.10. So the drawdown is 0.924 / 1.10 - 1 = -0.16.

### Logic
1. Turn returns into the value of the account: the running product of `1 + r`.
2. The peak so far is the running maximum. It must not be lower than the starting value 1.0.
3. Drawdown is value divided by peak, minus 1.

### Code
```py
import numpy as np

def drawdowns(returns):
    equity = np.cumprod(1 + np.asarray(returns, dtype=float))
    peak = np.maximum(np.maximum.accumulate(equity), 1.0)
    return equity / peak - 1
```
Without the starting value, a strategy that loses 50 percent on its first day would show a drawdown of 0 that day.

## The window that changed history
medium | 8 | views, debugging
kind: bug

`demeaned` should return the last `n` prices with their mean taken off. After one call the price history itself is damaged. Click the line that is responsible, then fix the function.

```py buggy
import numpy as np

def demeaned(prices, n):
    window = prices[-n:]  #!bug
    window -= window.mean()
    return window
```
```py tests
import numpy as np
p = np.array([100.0, 102.0, 104.0, 106.0])
demeaned(p, 2) == np.array([-1.0, 1.0])
p == np.array([100.0, 102.0, 104.0, 106.0])  # the input is unchanged
demeaned(p, 4) == np.array([-3.0, -1.0, 1.0, 3.0])
```

### Question
The function returns the right numbers. What else does it do?

### Logic
`prices[-n:]` is a view onto the caller's memory, and `-=` writes into it. Together they overwrite the last prices in the caller's array. Either copy the slice, or compute a new array with a plain minus.

### Code
```py
import numpy as np

def demeaned(prices, n):
    window = prices[-n:]
    return window - window.mean()
```
Avoid `+=`, `-=` and `*=` on arrays you received as an argument. In a research notebook this bug is nasty, because the damage grows every time a cell is run again.

## Risk of a portfolio
medium | 10 | matrices, covariance

Write `portfolio_vol(returns, weights)`. `returns` has one row per day and one column per asset. Return the yearly volatility of the portfolio: the square root of `w · C · w`, where `C` is the sample covariance matrix of daily returns, times the square root of 252.

```py starter
import numpy as np

def portfolio_vol(returns, weights):
    ...
```
```py tests
import numpy as np
R = np.array([[0.01, 0.02], [-0.02, 0.00], [0.03, 0.01], [0.00, -0.01]])
near(portfolio_vol(R, [1, 0]), float(R[:, 0].std(ddof=1) * np.sqrt(252)), 1e-12)
near(portfolio_vol(R, [0.6, 0.4]), float((R @ np.array([0.6, 0.4])).std(ddof=1) * np.sqrt(252)), 1e-12)
opposite = np.array([[0.01, -0.01], [-0.02, 0.02], [0.03, -0.03]])
near(portfolio_vol(opposite, [0.5, 0.5]), 0.0, 1e-9)  # a perfect hedge has no risk
```

### Question
Two assets that move in opposite directions cancel each other. The covariance matrix holds that information, and the formula combines it with the weights.

### Logic
1. `np.cov` expects one **row** per variable. Your assets are columns, so pass `rowvar=False`.
2. Multiply weights, matrix and weights: `w @ C @ w` is a single number, the daily variance.
3. Take the square root and scale by the square root of 252 trading days.
4. Rounding can push a variance of zero slightly below zero. Clip it before the square root.

### Code
```py
import numpy as np

def portfolio_vol(returns, weights):
    w = np.asarray(weights, dtype=float)
    cov = np.cov(np.asarray(returns, dtype=float), rowvar=False)
    return float(np.sqrt(max(w @ cov @ w, 0.0) * 252))
```
Computing the portfolio's daily returns first and taking their standard deviation gives the same number, as the second check shows. The matrix is what you need once you ask "what if the weights change?".

## Rolling mean in one pass
hard | 14 | cumsum, vectorising, interview
avoid: \bfor\b, \bwhile\b, pandas, convolve

Write `rolling_mean(x, n)` that returns an array as long as `x`. Position `i` holds the mean of the last `n` values up to and including `i`. The first `n - 1` positions are `nan`. Use no loop and no pandas, and make the time independent of `n`.

```py starter
import numpy as np

def rolling_mean(x, n):
    ...
```
```py tests
import numpy as np
rolling_mean([1, 2, 3, 4, 5], 3) == np.array([np.nan, np.nan, 2.0, 3.0, 4.0])
rolling_mean([4.0, 8.0], 1) == np.array([4.0, 8.0])
rolling_mean([1, 2], 5) == np.array([np.nan, np.nan])  # shorter than the window
big = np.ones(300000)
within(1, lambda: rolling_mean(big, 50000))
```

### Question
For a window of 3, position 2 holds the mean of the values at 0, 1 and 2. Before that there are not enough values, so the answer is `nan`.

### Logic
1. Let `c[i]` be the sum of the first `i` values, with `c[0] = 0`. One `cumsum` gives all of them.
2. The sum of the `n` values that end at position `i` is `c[i + 1] - c[i + 1 - n]`. That is one subtraction, whatever `n` is.
3. Fill the start with `nan`.
4. When the input is shorter than the window, everything is `nan`.

### Code
```py
import numpy as np

def rolling_mean(x, n):
    x = np.asarray(x, dtype=float)
    out = np.full(len(x), np.nan)
    c = np.concatenate(([0.0], np.cumsum(x)))
    if len(x) >= n:
        out[n - 1:] = (c[n:] - c[:-n]) / n
    return out
```
Two weak spots to mention: one `nan` in the input spoils everything after it, and with very long series of large numbers the running sum loses precision.
