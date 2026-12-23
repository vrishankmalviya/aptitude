---
title: pandas and time
about: Bars, rolling windows, time zones, and joining trades to quotes
minutes: 45
---
Market data is indexed by time, and time is where most expensive mistakes are made: a signal that uses today's close to trade today, a join that picks a quote from the future, a clock one hour off in March. This module is the practical side. The Verify track builds on it.

## Times as an index

```py run
import pandas as pd

t = pd.to_datetime(["2026-01-05 09:30:00", "2026-01-05 09:30:20", "2026-01-05 09:31:10", "2026-01-06 09:30:00"])
px = pd.Series([190.0, 190.4, 190.2, 191.0], index=t, name="price")
print(px.loc["2026-01-05"])
print(px.loc["2026-01-05 09:31":].size)
print(px.index.is_monotonic_increasing)
```
```out
2026-01-05 09:30:00    190.0
2026-01-05 09:30:20    190.4
2026-01-05 09:31:10    190.2
Name: price, dtype: float64
2
True
```

A date string such as `"2026-01-05"` selects the whole day. Slices with times include **both** ends, unlike slices of lists. Almost everything in this module expects sorted times, so check `is_monotonic_increasing` after loading.

## Bars with resample

```py run
import pandas as pd

t = pd.to_datetime(["2026-01-05 09:30:00", "2026-01-05 09:30:20", "2026-01-05 09:30:59", "2026-01-05 09:32:10"])
ticks = pd.DataFrame({"price": [190.0, 190.4, 190.1, 190.3], "size": [100, 50, 200, 80]}, index=t)

bars = ticks["price"].resample("1min").ohlc()
bars["volume"] = ticks["size"].resample("1min").sum()
print(bars)
```
```out
                      open   high    low  close  volume
2026-01-05 09:30:00  190.0  190.4  190.0  190.1     350
2026-01-05 09:31:00    NaN    NaN    NaN    NaN       0
2026-01-05 09:32:00  190.3  190.3  190.3  190.3      80
```

`resample` cuts time into equal pieces. The minute 09:31 had no trades, so its prices are `NaN` and its volume is 0. Decide what a quiet minute means for you before you use it.

The label 09:30 means "from 09:30:00 up to, but not including, 09:31:00". That bar is **known at 09:31:00**. Joining it to something that happened at 09:30:30 uses the future. `label="right"` stamps bars with the time they are complete, which is safer.

## Rolling windows

```py run
import pandas as pd

close = pd.Series([100, 102, 101, 105, 104], index=pd.bdate_range("2026-01-05", periods=5), dtype=float)
r = close.pct_change()
print(pd.DataFrame({"close": close, "ret": r.round(4), "mean3": close.rolling(3).mean(), "high3": close.rolling(3).max()}))
print(close.ewm(span=3, adjust=False).mean().round(3).tolist())
```
```out
            close     ret       mean3  high3
2026-01-05  100.0     NaN         NaN    NaN
2026-01-06  102.0  0.0200         NaN    NaN
2026-01-07  101.0 -0.0098  101.000000  102.0
2026-01-08  105.0  0.0396  102.666667  105.0
2026-01-09  104.0 -0.0095  103.333333  105.0
[100.0, 101.0, 101.0, 103.0, 103.5]
```

`rolling(3)` looks back over the current row and the two before it. It never looks ahead unless you write `center=True`, which has no place in a backtest. `rolling("5min")` uses a time span and not a number of rows.

## Shift: the most important method here

A signal that uses today's close can only be traded **after** today's close. So today's position earns tomorrow's return.

```py run
import pandas as pd

close = pd.Series([100, 102, 101, 105, 104], index=pd.bdate_range("2026-01-05", periods=5), dtype=float)
r = close.pct_change()
signal = (close > close.rolling(2).mean()).astype(int)

wrong = signal * r
right = signal.shift(1) * r
print(pd.DataFrame({"ret": r.round(4), "signal": signal, "wrong": wrong.round(4), "right": right.round(4)}))
print("wrong", round(wrong.sum(), 4), "right", round(right.sum(), 4))
```
```out
               ret  signal   wrong   right
2026-01-05     NaN       0     NaN     NaN
2026-01-06  0.0200       1  0.0200  0.0000
2026-01-07 -0.0098       0 -0.0000 -0.0098
2026-01-08  0.0396       1  0.0396  0.0000
2026-01-09 -0.0095       0 -0.0000 -0.0095
wrong 0.0596 right -0.0193
```

The wrong version buys at yesterday's close on days that went up, after seeing them go up. Every strategy looks brilliant that way. `shift(1)` moves the signal one row down, so each return meets the signal from the day before.

## Join trades to quotes

What was the quote when this trade happened? Take the last quote **at or before** the trade. That is `merge_asof`.

```py run
import pandas as pd

trades = pd.DataFrame({"time": pd.to_datetime(["2026-01-05 09:30:01.5", "2026-01-05 09:30:07.0"]), "symbol": ["AAPL", "AAPL"], "price": [190.03, 190.10]})
quotes = pd.DataFrame({
    "time": pd.to_datetime(["2026-01-05 09:30:00", "2026-01-05 09:30:01", "2026-01-05 09:30:02"]),
    "symbol": ["AAPL"] * 3, "bid": [190.00, 190.01, 190.05], "ask": [190.02, 190.04, 190.08]})

out = pd.merge_asof(trades, quotes, on="time", by="symbol", tolerance=pd.Timedelta("3s"))
print(out)
```
```out
                     time symbol   price     bid     ask
0 2026-01-05 09:30:01.500   AAPL  190.03  190.01  190.04
1 2026-01-05 09:30:07.000   AAPL  190.10     NaN     NaN
```

Both tables must be sorted by time. `by` keeps symbols apart. `tolerance` refuses quotes that are too old: the second trade came 5 seconds after the last quote and gets `NaN`, which is better than a stale price.

## Time zones

Store UTC, show local time. New York is five hours behind UTC in winter and four in summer, and London changes on a different weekend.

```py run
import pandas as pd

open_ny = pd.DatetimeIndex(["2026-03-06 09:30", "2026-03-09 09:30"]).tz_localize("America/New_York")
print(open_ny.tz_convert("UTC").strftime("%Y-%m-%d %H:%M").tolist())
print(open_ny.tz_convert("Europe/London").strftime("%H:%M").tolist())
```
```out
['2026-03-06 14:30', '2026-03-09 13:30']
['14:30', '13:30']
```

`tz_localize` says which zone a naive time was written in. `tz_convert` shows the same moment in another zone. Mixing them up moves your data by five hours.

## Different calendars

Two markets have different holidays. Joining their closes on the date leaves gaps, and filling a gap with the last close creates a return of zero for a closed market. For correlations, use days on which both traded.

```py run
import pandas as pd

us = pd.Series([100.0, 101.0, 102.0], index=pd.to_datetime(["2026-01-16", "2026-01-20", "2026-01-21"]))
uk = pd.Series([50.0, 50.5, 50.2, 50.9], index=pd.to_datetime(["2026-01-16", "2026-01-19", "2026-01-20", "2026-01-21"]))
both = pd.concat({"us": us, "uk": uk}, axis=1, sort=True)
print(both)
print(both.dropna().pct_change().dropna().round(4))
```
```out
               us    uk
2026-01-16  100.0  50.0
2026-01-19    NaN  50.5
2026-01-20  101.0  50.2
2026-01-21  102.0  50.9
                us      uk
2026-01-20  0.0100  0.0040
2026-01-21  0.0099  0.0139
```

19 January 2026 was a holiday in the US and a normal day in London.

> "How do you know there is no look-ahead in your code?" is a question you will hear in every quant interview. A strong answer names the timestamp of each input, says when it was **available**, and mentions a test that shuffles or cuts the future and checks that past signals do not change.

# Practice

## Hourly bars
easy | 7 | resample, bars

`ticks` is a DataFrame with a sorted time index and the columns `price` and `size`. Write `bars(ticks, rule)` that returns `open`, `high`, `low`, `close` and `volume` per interval, for example with `rule="1h"`. Leave out intervals without a trade.

```py starter
import pandas as pd

def bars(ticks, rule):
    ...
```
```py tests
import pandas as pd
t = pd.to_datetime(["2026-01-05 09:30", "2026-01-05 09:45", "2026-01-05 11:05", "2026-01-05 11:59"])
x = pd.DataFrame({"price": [10.0, 12.0, 11.0, 9.0], "size": [1, 2, 3, 4]}, index=t)
b = bars(x, "1h")
list(b.columns) == ["open", "high", "low", "close", "volume"]
b.to_numpy().tolist() == [[10.0, 12.0, 10.0, 12.0, 3], [11.0, 11.0, 9.0, 9.0, 7]]
[str(i) for i in b.index] == ["2026-01-05 09:00:00", "2026-01-05 11:00:00"]  # nothing traded between 10 and 11
```

### Question
Every hour in which something traded becomes one row. Quiet hours do not appear.

### Logic
1. `resample(rule)` on the price column with `ohlc()` gives four columns.
2. Add the sum of sizes as `volume`. The two results line up by their time labels.
3. Quiet intervals have `NaN` prices. Drop those rows.

### Code
```py
import pandas as pd

def bars(ticks, rule):
    out = ticks["price"].resample(rule).ohlc()
    out["volume"] = ticks["size"].resample(rule).sum()
    return out.dropna(subset=["open"])
```
Dropping quiet bars is right for storage. For a rolling window over the last 20 bars it is a decision: 20 bars of trading are not the same as 20 minutes of clock time.

## Trading on tomorrow's news
medium | 9 | look-ahead, shift, debugging
kind: bug

This backtest buys when the close is above its average over `n` days. It reports a wonderful result. Click the line that makes it too good to be true, then fix the function. The signal of a day may only earn the return of the **next** day.

```py buggy
import pandas as pd

def backtest(close, n):
    returns = close.pct_change().fillna(0.0)
    signal = (close > close.rolling(n).mean()).astype(float)
    pnl = signal * returns  #!bug
    return pnl.sum()
```
```py tests
import pandas as pd
c = pd.Series([100.0, 110.0, 99.0, 108.9, 98.01], index=pd.bdate_range("2026-01-05", periods=5))
near(float(backtest(c, 2)), -0.2, 1e-9)  # it goes up one day and down the next, so buying strength loses
up = pd.Series([100.0, 101.0, 102.01, 103.0301], index=pd.bdate_range("2026-01-05", periods=4))
near(float(backtest(up, 2)), 0.02, 1e-9)
```

### Question
Prices jump up 10 percent, then down 10 percent, and so on. A strategy that buys after strength should lose every time. Why does the function show a profit?

### Logic
The signal of Tuesday is computed from Tuesday's **close**. The return of Tuesday is the move from Monday's close to Tuesday's close. Multiplying the two means buying on Monday evening with knowledge of Tuesday evening. Move the signal down by one row before multiplying. The first row then has no signal and counts as flat.

### Code
```py
import pandas as pd

def backtest(close, n):
    returns = close.pct_change().fillna(0.0)
    signal = (close > close.rolling(n).mean()).astype(float)
    position = signal.shift(1).fillna(0.0)
    return (position * returns).sum()
```
Give the shifted signal its own name, `position`. The code then says what was held, and the mistake is easier to spot.

## Slippage against the quote
medium | 12 | merge_asof, execution

`trades` has `time`, `symbol`, `side` (`1` for a buy, `-1` for a sell) and `price`. `quotes` has `time`, `symbol`, `bid` and `ask`. Neither is sorted. Write `slippage(trades, quotes)` that returns a Series with, for each trade **in its original order**, `side * (price - mid) / mid` in basis points. Mid is the middle of the last quote at or before the trade. Use `NaN` when that quote is older than 2 seconds or does not exist.

```py starter
import pandas as pd

def slippage(trades, quotes):
    ...
```
```py tests
import numpy as np
import pandas as pd
ts = lambda *x: pd.to_datetime([f"2026-01-05 09:30:{s}" for s in x], format="ISO8601")
q = pd.DataFrame({"time": ts("02", "00", "00", "01"), "symbol": ["A", "A", "B", "A"], "bid": [101.0, 99.0, 49.0, 99.5], "ask": [103.0, 101.0, 51.0, 100.5]})
tr = pd.DataFrame({"time": ts("01.5", "00", "01", "09"), "symbol": ["A", "B", "A", "A"], "side": [1, -1, 1, 1], "price": [100.1, 49.9, 100.2, 103.0]})
slippage(tr, q) == [10.0, 20.0, 20.0, np.nan]
slippage(tr.iloc[::-1].reset_index(drop=True), q) == [np.nan, 20.0, 20.0, 10.0]  # the order of the trades is kept
early = pd.DataFrame({"time": pd.to_datetime(["2026-01-05 09:29:59"]), "symbol": ["A"], "side": [1], "price": [100.0]})
slippage(early, q) == [np.nan]  # no quote yet
```

### Question
The first trade buys A at 100.10 at 09:30:01.5. The last quote before it is from 09:30:01, 99.5 to 100.5, so the mid is 100. Paying 0.10 more than the mid is 10 basis points. A sell below the mid is a cost too, which is why the sign is multiplied by the side.

### Logic
1. `merge_asof` needs both tables sorted by time, so sort them. Keep the original row number of each trade first.
2. Join with `on="time"`, `by="symbol"` and a tolerance of 2 seconds.
3. Compute the mid and then the slippage. Missing quotes give `NaN` by themselves.
4. Put the result back into the original order.

### Code
```py
import pandas as pd

def slippage(trades, quotes):
    left = trades.reset_index(drop=True).rename_axis("row").reset_index().sort_values("time")
    m = pd.merge_asof(left, quotes.sort_values("time"), on="time", by="symbol", tolerance=pd.Timedelta("2s"))
    mid = (m["bid"] + m["ask"]) / 2
    bps = m["side"] * (m["price"] - mid) / mid * 10_000
    return bps.set_axis(m["row"]).sort_index().rename_axis(None)
```
The default direction is `backward`, which is what you want. `direction="nearest"` may pick a quote from **after** the trade. The quote has then already reacted to your own order, and your costs look smaller than they were.

## Monthly returns
medium | 9 | resample, returns

`close` is a Series of daily closes with a time index. Write `monthly_returns(close)` that returns the return of each month from the last close of the previous month. The first month has no earlier month, so it is measured from the first close in the data.

```py starter
import pandas as pd

def monthly_returns(close):
    ...
```
```py tests
import pandas as pd
c = pd.Series([100.0, 110.0, 121.0, 108.9, 217.8], index=pd.to_datetime(["2026-01-02", "2026-01-30", "2026-02-02", "2026-02-27", "2026-03-31"]))
m = monthly_returns(c)
m.tolist() == [0.10, -0.01, 1.0]
near(float((1 + m).prod() - 1), 1.178, 1e-9)  # the months multiply up to the total return
```

### Question
February starts from the January close of 110, not from the first February price of 121. Otherwise the jump on the first trading day would belong to no month.

### Logic
1. Take the last close of each month with `resample("ME").last()`. `ME` stands for month end.
2. The return is the change from one month end to the next.
3. The first month has no predecessor. Divide it by the first close in the data.

### Code
```py
import pandas as pd

def monthly_returns(close):
    ends = close.resample("ME").last()
    out = ends.pct_change(fill_method=None)
    out.iloc[0] = ends.iloc[0] / close.iloc[0] - 1
    return out
```
The check at the end is a good habit. If the pieces multiply up to the whole, no day was lost and none was counted twice.

## What does the window see
easy | 5 | rolling, shift, reading code
kind: trace

Type exactly what this prints.

```py trace
import pandas as pd

s = pd.Series([1.0, 2.0, 4.0, 8.0, 16.0])
print(s.rolling(2).sum().tolist())
print(s.shift(1).rolling(2).sum().tolist())
print(s.shift(-1).iloc[0], s.diff().iloc[-1])
```
```out
[nan, 3.0, 6.0, 12.0, 24.0]
[nan, nan, 3.0, 6.0, 12.0]
2.0 8.0
```

### Question
Write the five numbers in a row and mark which two each window covers. `shift(1)` moves everything one place later.

### Logic
`rolling(2)` needs two values, so the first result is `nan`. After `shift(1)` the first value is missing as well, which costs one more result. `shift(-1)` brings the **next** value to the current row: that is the future.

### Code
- Sums of neighbours: `[nan, 3.0, 6.0, 12.0, 24.0]`.
- Shifted first: `[nan, nan, 3.0, 6.0, 12.0]`. Each window now stops at the row before.
- The first value of `shift(-1)` is 2.0, and the last difference is 16 - 8 = 8.0.

Search any backtest for `shift(-`. Outside of building a training label, a negative shift is a bug.

## A z-score that could have been traded
hard | 15 | rolling, look-ahead, signals

Write `zscore(close, n)`: how far each close is from the mean of the `n` closes **before** it, in units of their sample standard deviation. The current close must not be part of the mean or the deviation. Rows without `n` earlier closes are `NaN`, and a deviation of zero gives `NaN` too. Then write `holds_up(fn, close, n)` that returns `True` if the values of `fn(close, n)` do not change when the future is cut off: for every possible cut, the results up to that point must be the same as in the full run.

```py starter
import numpy as np
import pandas as pd

def zscore(close, n):
    ...

def holds_up(fn, close, n):
    ...
```
```py tests
import numpy as np
import pandas as pd
c = pd.Series([10.0, 12.0, 11.0, 14.0, 9.0], index=pd.bdate_range("2026-01-05", periods=5))
zscore(c, 3) == pd.Series([np.nan, np.nan, np.nan, 3.0, (9 - 37/3) / np.std([12, 11, 14], ddof=1)], index=c.index)
flat = pd.Series([5.0, 5.0, 5.0, 6.0], index=pd.bdate_range("2026-01-05", periods=4))
bool(zscore(flat, 3).isna().all()) == True  # no movement, no score
def whole_history(close, n): return (close - close.mean()) / close.std()
def peeks(close, n): return close.shift(-1) - close
holds_up(zscore, c, 3) == True
holds_up(whole_history, c, 3) == False  # uses the mean of all days, future ones included
holds_up(peeks, c, 3) == False
```

### Question
On the fourth day the three closes before are 10, 12 and 11 with a mean of 11 and a standard deviation of 1. The close is 14, so the score is 3.

The second function is a test for look-ahead. If a value for Monday changes when you delete Tuesday, then Monday's value used Tuesday.

### Logic
For `zscore`:

1. Shift the closes by one, so that each row sees only earlier ones.
2. Take the rolling mean and the rolling standard deviation of the shifted series.
3. Divide, after replacing a deviation of 0 with `NaN`.

For `holds_up`:

1. Compute the result on the full series.
2. For every length from 1 up to the full length, compute it on the shortened series.
3. Compare with the start of the full result. Two `NaN` in the same place count as equal, which is what `Series.equals` does. Rounding can differ in the last digits, so round first.

### Code
```py
import numpy as np
import pandas as pd

def zscore(close, n):
    past = close.shift(1).rolling(n)
    return (close - past.mean()) / past.std().replace(0.0, np.nan)

def holds_up(fn, close, n):
    full = fn(close, n)
    return all(
        fn(close.iloc[:k], n).astype(float).round(10).equals(full.iloc[:k].astype(float).round(10))
        for k in range(1, len(close) + 1)
    )
```
Keep `holds_up` and run it on every signal you write. It takes a minute and finds most look-ahead bugs. It cannot find data that was wrong when it was loaded, such as a fundamental number that was published later than its date says.
