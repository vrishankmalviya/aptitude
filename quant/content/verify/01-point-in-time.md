---
title: What did you know, and when
about: Give every value a second date, and never let a backtest read tomorrow's newspaper
minutes: 45
tables: fundamentals, prices, splits
---
A backtest puts you on a day in the past and asks: what would you have done? The answer only counts if you use nothing that was unknown on that day. Reading tomorrow's newspaper by accident is the most common mistake in this field, and it nearly always makes the result look better. That is why nobody notices.

## Every value has two dates

The earnings of the fourth quarter belong to 31 December. But on 31 December nobody outside the company knew them:

```sql run
SELECT symbol, period_end, reported_on, reported_on - period_end AS days_later, eps
FROM fundamentals
ORDER BY reported_on;
```
```out
| symbol | period_end | reported_on | days_later | eps |
| AAPL | 2025-06-30 | 2025-07-31 | 31 | 1.40 |
| MSFT | 2025-09-30 | 2025-10-24 | 24 | 3.30 |
| AAPL | 2025-09-30 | 2025-10-30 | 30 | 1.46 |
| XOM | 2025-09-30 | 2025-10-31 | 31 | 1.92 |
| NVDA | 2025-10-31 | 2025-11-20 | 20 | 0.78 |
| AAPL | 2025-12-31 | 2026-01-15 | 15 | 2.18 |
| MSFT | 2025-12-31 | 2026-01-22 | 22 | 3.42 |
| AAPL | 2025-09-30 | 2026-01-28 | 120 | 1.31 |
| XOM | 2025-12-31 | 2026-02-02 | 33 | 1.67 |
| XOM | 2025-12-31 | 2026-02-05 | 36 | 1.60 |
```

`period_end` says what the number is **about**. `reported_on` says when you could **know** it. A backtest may only look at the second date. This holds for everything, and the delay is different each time:

| Value | It is about | You know it |
|---|---|---|
| a trade on the exchange | this moment | when the message reaches you |
| the one-minute bar 09:30 | 09:30 to 09:31 | after 09:31 |
| the daily close | the day | after the closing auction |
| earnings | the quarter | weeks later, and they can be corrected |
| inflation, jobs | the month | weeks later, and they are often revised |
| data you buy | the day | when the file arrives, often the next morning |

## A bar is named after its start

```py run
import pandas as pd

ticks = pd.Series([100.0, 100.4, 101.0, 100.7], index=pd.to_datetime(
    ["2026-01-05 09:30:05", "2026-01-05 09:30:50", "2026-01-05 09:31:10", "2026-01-05 09:31:55"]))
bars = ticks.resample("1min").last().to_frame("close")
bars["known_at"] = bars.index + pd.Timedelta(minutes=1)
print(bars)
```
```out
                     close            known_at
2026-01-05 09:30:00  100.4 2026-01-05 09:31:00
2026-01-05 09:31:00  100.7 2026-01-05 09:32:00
```

The bar called 09:30 holds the price of 09:30:50. A program that uses it "at 09:30" sees 50 seconds into the future. Add a column that says when the bar was complete, and join on that one.

## The newest version you could know

Published numbers get corrected later. So for a day in the past, take what was published **before** that day, and of this the newest version:

```py run
reports = [("2025-09-30", "2025-10-30", 1.46), ("2025-12-31", "2026-01-15", 2.18), ("2025-09-30", "2026-01-28", 1.31)]

def known(day):
    seen = {}
    for period, published, eps in sorted(reports, key=lambda r: r[1]):
        if published < day:
            seen[period] = eps                      # a later version replaces the earlier one
    return seen

for day in ("2026-01-10", "2026-01-20", "2026-02-01"):
    print(day, known(day))
```
```out
2026-01-10 {'2025-09-30': 1.46}
2026-01-20 {'2025-09-30': 1.46, '2025-12-31': 2.18}
2026-02-01 {'2025-09-30': 1.31, '2025-12-31': 2.18}
```

On 20 January the third quarter stood at 1.46. A database that overwrites old numbers will tell you 1.31 for that day, which nobody knew until a week later. Ask your provider for "point-in-time" or "as reported" data. If there is none, begin to keep your own: store every file as it arrives, with the date of arrival.

## Before the day, or on the day

A report dated 15 January may have come out at 7 in the morning or at 5 in the afternoon. If all you have is the date, assume the afternoon. The safe rule is `published < day`: use the number from the next trading day on.

The same goes for exact times. If a quote and your order carry the same time stamp, you cannot know which one came first. In a backtest, take the one **before**.

## Prices from the future

Adjusted prices are made for returns. Each old price has been divided by all splits that came **later**:

```sql run
SELECT p.trade_date, p.close_px AS adjusted,
       p.close_px * CASE WHEN p.trade_date < s.ex_date THEN s.ratio ELSE 1 END AS on_the_screen
FROM prices p
JOIN splits s ON s.symbol = p.symbol
WHERE p.symbol = 'NVDA' AND p.trade_date BETWEEN '2026-01-12' AND '2026-01-15'
ORDER BY p.trade_date;
```
```out
| trade_date | adjusted | on_the_screen |
| 2026-01-12 | 130.81 | 523.24 |
| 2026-01-13 | 131.63 | 526.52 |
| 2026-01-14 | 130.72 | 130.72 |
| 2026-01-15 | 129.56 | 129.56 |
```

Now imagine the rule "only buy shares that cost less than 200 dollars". On the adjusted prices it buys this one on 12 January, although the screen showed more than 500. Companies split their shares after the price has risen a lot. So this rule quietly picks future winners.

Use adjusted prices for returns. For everything that depends on the **level** use the price of that day: filters on the price, the number of shares to buy, fees per share.

## Let the machine look for it

You can test a signal for look-ahead without reading its code. Compute it once. Then replace everything after day `t` with nonsense and compute it again. Up to day `t`, nothing may change:

```py run
import numpy as np

def centred(prices):                                # the mean of the day before, today and tomorrow
    return np.convolve(prices, np.ones(3) / 3, mode="same")

def trailing(prices):                               # the mean of the last three days
    out = np.full(len(prices), np.nan)
    out[2:] = np.convolve(prices, np.ones(3) / 3, mode="valid")
    return out

def first_leak(signal, prices):
    full = signal(prices)
    for t in range(len(prices)):
        poisoned = prices.copy()
        poisoned[t + 1:] = 1e6
        if not np.allclose(signal(poisoned)[:t + 1], full[:t + 1], equal_nan=True):
            return t
    return None

prices = np.array([100.0, 102.0, 101.0, 105.0, 104.0])
print(first_leak(centred, prices), first_leak(trailing, prices))
```
```out
0 None
```

Run this against every signal function, also against code that you did not write. It finds a mistake that hides in a hundred lines.

Know its limits too. It only sees what passes through `prices`. If the function reads another table by itself, or if the data were overwritten before you got them, the test stays silent.

| Ask this | The mistake behind it |
|---|---|
| At what time is this number complete? | bars named after their start, a daily close used during the day |
| When could I know it? | joined on the period instead of the publication |
| Is this the version of that day? | later corrections, revised statistics |
| Is this the price of that day? | price levels taken from adjusted data |
| What if both happen at the same moment? | `<=` where `<` is needed |

> When somebody shows you a backtest, ask two questions first: "At what time do you decide? At what time do you trade?" A clear answer names two different times, and the data in between.

# Practice

## The first day you can act
easy | 7 | dates, binary search
tables:

You trade once a day, at the close. `days` is the sorted list of trading days. A number is published on the day `published`. If `after_close` is false, it came out before the close, so you can use it on that day. Otherwise you need the next trading day. Write `first_trade_day(days, published, after_close)`. If the list has no such day, return nothing (`None`, `std::nullopt`).

```py starter
def first_trade_day(days, published, after_close):
    return published
```
```py tests
D = ["2026-01-15", "2026-01-16", "2026-01-20", "2026-01-21"];
first_trade_day(D, "2026-01-15", False) == "2026-01-15"
first_trade_day(D, "2026-01-15", True) == "2026-01-16"
first_trade_day(D, "2026-01-16", True) == "2026-01-20"  # a long weekend
first_trade_day(D, "2026-01-17", False) == "2026-01-20"  # published on a Saturday
first_trade_day(D, "2026-01-21", True) == None  # not in the data any more
first_trade_day([], "2026-01-21", False) == None
```
```cpp starter
#include <optional>
#include <string>
#include <vector>

std::optional<std::string> first_trade_day(const std::vector<std::string>& days, const std::string& published, bool after_close) {
    return published;
}
```
```cpp tests
const std::vector<std::string> D{"2026-01-15", "2026-01-16", "2026-01-20", "2026-01-21"};
first_trade_day(D, "2026-01-15", false).value_or("none") == "2026-01-15"
first_trade_day(D, "2026-01-15", true).value_or("none") == "2026-01-16"
first_trade_day(D, "2026-01-16", true).value_or("none") == "2026-01-20"  // a long weekend
first_trade_day(D, "2026-01-17", false).value_or("none") == "2026-01-20"  // published on a Saturday
first_trade_day(D, "2026-01-21", true).value_or("none") == "none"  // not in the data any more
first_trade_day({}, "2026-01-21", false).value_or("none") == "none"
```

### Question
A number that comes out on Friday 16 January after the close can be traded on Tuesday 20 January, because Monday is a holiday. Days written as year, month, day can be compared as text.

### Logic
1. If the number was out before the close, you look for the first trading day that is **the same or later**.
2. If it came after the close, you look for the first trading day that is **strictly later**.
3. The list is sorted, so both are a binary search. The library has one for each: `bisect_left` and `bisect_right`, or `lower_bound` and `upper_bound`.
4. If the search ends behind the last day, there is no answer.

### Code
```py
from bisect import bisect_left, bisect_right

def first_trade_day(days, published, after_close):
    i = bisect_right(days, published) if after_close else bisect_left(days, published)
    return days[i] if i < len(days) else None
```
```cpp
#include <algorithm>
#include <optional>
#include <string>
#include <vector>

std::optional<std::string> first_trade_day(const std::vector<std::string>& days, const std::string& published, bool after_close) {
    const auto day = after_close ? std::upper_bound(days.begin(), days.end(), published)
                                 : std::lower_bound(days.begin(), days.end(), published);
    if (day == days.end()) return std::nullopt;
    return *day;
}
```
Adding one calendar day instead lands on weekends and holidays. Always step through a list of real trading days.

## The nearest quote
medium | 8 | as-of join, look-ahead, pandas
kind: bug
tables:

This function puts the mid price at the time of the trade next to each trade. The costs it leads to look far too good. Click the line that is wrong, then fix the function.

```py buggy
import pandas as pd

def with_mid(trades, quotes):
    out = pd.merge_asof(
        trades.sort_values("time"),
        quotes.sort_values("time"),
        on="time",
        by="symbol",
        direction="nearest",  #!bug
    )
    out["mid"] = (out["bid"] + out["ask"]) / 2
    return out[["symbol", "time", "price", "mid"]]
```
```py tests
import pandas as pd
at = lambda s: pd.Timestamp(f"2026-01-05 {s}")
quotes = pd.DataFrame({"symbol": ["AAPL", "AAPL", "XOM"], "time": [at("10:00:00"), at("10:00:06"), at("10:00:04")], "bid": [99.0, 109.0, 49.0], "ask": [101.0, 111.0, 51.0]});
trades = pd.DataFrame({"symbol": ["AAPL", "XOM", "AAPL"], "time": [at("10:00:05"), at("10:00:05"), at("10:00:07")], "price": [101.0, 51.0, 111.0]});
with_mid(trades, quotes).query("symbol == 'AAPL'")["mid"].tolist() == [100.0, 110.0]  # at 10:00:05 the quote of 10:00:06 did not exist
with_mid(trades, quotes).query("symbol == 'XOM'")["mid"].tolist() == [50.0]
early = pd.DataFrame({"symbol": ["AAPL"], "time": [at("09:59:59")], "price": [100.0]});
bool(with_mid(early, quotes)["mid"].isna().all()) == True  # no quote yet, so no mid
```

### Question
A trade happens at 10:00:05. There is a quote at 10:00:00 and one at 10:00:06. Which one is nearer? Which one could you see?

### Logic
"Nearest" sounds reasonable, and that is what makes it dangerous. The quote of 10:00:06 is only one second away, but it lies **after** the trade. Your own purchase may even have caused it. A price that already contains the effect of your trade makes the trade look cheap.

Only look backwards in time.

### Code
```py
import pandas as pd

def with_mid(trades, quotes):
    out = pd.merge_asof(
        trades.sort_values("time"),
        quotes.sort_values("time"),
        on="time",
        by="symbol",
        direction="backward",
    )
    out["mid"] = (out["bid"] + out["ask"]) / 2
    return out[["symbol", "time", "price", "mid"]]
```
`"backward"` is the default, so somebody typed `"nearest"` on purpose. If a quote and a trade carry the same time stamp, add `allow_exact_matches=False` to be on the safe side, and `tolerance=` so that a quote from yesterday is not used.

## The breakout that never breaks out
medium | 8 | streaming, order of steps, debugging
kind: bug
lang: cpp
tables:

`on_close` should return true when a close is above **every one of the `n` closes before it**. In live trading it has never returned true. Click the line that stands in the wrong place, then fix the class.

```cpp buggy
#include <algorithm>
#include <cstddef>
#include <deque>

class Breakout {
public:
    explicit Breakout(std::size_t n) : n_(n) {}

    bool on_close(double price) {
        window_.push_back(price);  //!bug
        if (window_.size() > n_) window_.pop_front();
        if (window_.size() < n_) return false;
        return price > *std::max_element(window_.begin(), window_.end());
    }

private:
    std::size_t n_;
    std::deque<double> window_;
};
```
```cpp tests
Breakout b(3);
b.on_close(10) == false
b.on_close(11) == false
b.on_close(12) == false  // only two closes came before this one
b.on_close(13) == true
b.on_close(13) == false  // equal is not above
b.on_close(12) == false
b.on_close(12.5) == false  // the 13 is still among the three before
b.on_close(12.6) == false
b.on_close(12.7) == true  // now the three before are 12, 12.5 and 12.6
```

### Question
After the first line of `on_close`, which prices are in the window? Can a price be larger than the largest of a group to which it belongs?

### Logic
The function first adds the new price and then compares it with everything in the window, itself included. No number is larger than itself, so the answer is always false.

The rule for every streaming signal: **first decide with what you knew, then learn the new value.** So the comparison comes first, and adding the price comes last.

### Code
```cpp
#include <algorithm>
#include <cstddef>
#include <deque>

class Breakout {
public:
    explicit Breakout(std::size_t n) : n_(n) {}

    bool on_close(double price) {
        const bool above = window_.size() == n_ && price > *std::max_element(window_.begin(), window_.end());
        window_.push_back(price);
        if (window_.size() > n_) window_.pop_front();
        return above;
    }

private:
    std::size_t n_;
    std::deque<double> window_;
};
```
Here the wrong order made the strategy silent, and somebody noticed. With an average instead of a maximum the same mistake gives numbers that are only a little too good, and nobody does.

## First print and last print
medium | 10 | restatements, window functions
lang: tsql
tables: fundamentals

Some periods in `dbo.fundamentals` were reported more than once. For each symbol and period with at least two versions return `symbol`, `period_end`, `first_eps`, `last_eps`, `change` (last minus first) and `days_between` the first and the last report. Sort by symbol and period.

### Question
Apple reported 1.46 for the third quarter on 30 October and corrected it to 1.31 on 28 January. That is one row: 1.46, 1.31, a change of -0.15, and 90 days.

### Logic
1. Number the versions of each symbol and period by the day of the report.
2. Count how many versions there are, on every row.
3. Keep only periods with more than one.
4. Make one row out of each period: the value where the number is 1, and the value where the number equals the count.
5. The days between are the difference between the smallest and the largest report day.

### Code
```tsql
WITH versions AS (
    SELECT symbol, period_end, reported_on, eps,
           ROW_NUMBER() OVER (PARTITION BY symbol, period_end ORDER BY reported_on) AS n,
           COUNT(*) OVER (PARTITION BY symbol, period_end) AS total
    FROM dbo.fundamentals
)
SELECT symbol, period_end,
       MAX(CASE WHEN n = 1 THEN eps END) AS first_eps,
       MAX(CASE WHEN n = total THEN eps END) AS last_eps,
       MAX(CASE WHEN n = total THEN eps END) - MAX(CASE WHEN n = 1 THEN eps END) AS change,
       DATEDIFF(day, MIN(reported_on), MAX(reported_on)) AS days_between
FROM versions
WHERE total > 1
GROUP BY symbol, period_end
ORDER BY symbol, period_end;
```
Taking `MIN(eps)` and `MAX(eps)` would be wrong: the first value need not be the smaller one. A report like this one tells you how much a backtest on overwritten data can be off.

## The price on the screen
hard | 13 | splits, adjusted prices
lang: sql
tables: prices, splits

The closes in `prices` are adjusted: each one has been divided by the ratios of **all** splits with an `ex_date` after that day. Undo this. For every symbol that has at least one split return `symbol`, `trade_date`, `close_px` and `screen_px`, the price that people saw on that day, rounded to two digits. Sort by symbol and day.

### Question
The bars of Nvidia before 14 January were divided by 4. So 130.81 in the table on 12 January was 523.24 on the screen. From 14 January on, both are the same. A symbol can have two splits: a day before both of them needs both ratios, multiplied.

### Logic
1. For each bar find the splits of this symbol with an `ex_date` **after** the day of the bar.
2. Multiply their ratios. SQL has a sum but no product. Use the trick with logarithms: the exponential of the sum of the logarithms is the product. Round it, because logarithms are not exact.
3. Without any later split the factor is 1.
4. Multiply the close by the factor.
5. Only return symbols that occur in `splits`.

### Code
```sql
SELECT p.symbol, p.trade_date, p.close_px,
       ROUND(p.close_px * f.factor, 2) AS screen_px
FROM prices p
CROSS JOIN LATERAL (
    SELECT COALESCE(ROUND(EXP(SUM(LN(s.ratio::numeric)))), 1) AS factor
    FROM splits s
    WHERE s.symbol = p.symbol AND s.ex_date > p.trade_date
) f
WHERE EXISTS (SELECT 1 FROM splits s WHERE s.symbol = p.symbol)
ORDER BY p.symbol, p.trade_date;
```
On the day of the split itself the price is already the new one, so the condition is `>` and not `>=`. Dividends work the same way, with factors slightly above 1.

## Keep every version
hard | 15 | classes, binary search, versions
tables:

Write a class `History` for numbers that get corrected. `record(period, known_at, value)` stores a version, in any order. `value(period, when)` returns the version that was known at `when` (a `known_at` equal to `when` counts), or nothing. `latest(when)` returns the newest period that had any value at that time, together with this value, or nothing. All periods and dates are text such as `2026-01-15`.

```py starter
class History:
    def record(self, period, known_at, value):
        ...

    def value(self, period, when):
        return None

    def latest(self, when):
        return None
```
```py tests
h = History()
h.record("2025-Q3", "2025-10-30", 1.46)
h.record("2025-Q3", "2026-01-28", 1.31)
h.record("2025-Q4", "2026-01-15", 2.18)
h.value("2025-Q3", "2025-10-29") == None
h.value("2025-Q3", "2026-01-20") == 1.46  # the correction is still unknown
h.value("2025-Q3", "2026-01-28") == 1.31
h.value("2024-Q1", "2026-01-28") == None
h.latest("2026-01-10") == ("2025-Q3", 1.46)
h.latest("2026-02-01") == ("2025-Q4", 2.18)
h.latest("2020-01-01") == None
h.record("2025-Q4", "2026-01-10", 2.10)  # an earlier version arrives late
h.latest("2026-01-12") == ("2025-Q4", 2.10)
```
```cpp starter
#include <optional>
#include <string>
#include <utility>

class History {
public:
    void record(const std::string& period, const std::string& known_at, double value) {}
    std::optional<double> value(const std::string& period, const std::string& when) const { return std::nullopt; }
    std::optional<std::pair<std::string, double>> latest(const std::string& when) const { return std::nullopt; }
};
```
```cpp tests
History h;
h.record("2025-Q3", "2025-10-30", 1.46);
h.record("2025-Q3", "2026-01-28", 1.31);
h.record("2025-Q4", "2026-01-15", 2.18);
h.value("2025-Q3", "2025-10-29").has_value() == false
h.value("2025-Q3", "2026-01-20").value_or(0) == 1.46  // the correction is still unknown
h.value("2025-Q3", "2026-01-28").value_or(0) == 1.31
h.value("2024-Q1", "2026-01-28").has_value() == false
h.latest("2026-01-10").value_or(std::pair<std::string, double>{}).first == "2025-Q3"
h.latest("2026-02-01").value_or(std::pair<std::string, double>{}).first == "2025-Q4"
h.latest("2020-01-01").has_value() == false
h.record("2025-Q4", "2026-01-10", 2.10);  // an earlier version arrives late
h.latest("2026-01-12").value_or(std::pair<std::string, double>{}).second == 2.10
```

### Question
On 20 January the third quarter is 1.46, because the correction comes on 28 January. The newest period on 10 January is still the third quarter, because the fourth was published five days later.

### Logic
1. Two levels: for each period, keep a list of versions sorted by the day they became known.
2. To store a version, insert it at the right place. It may arrive late.
3. To read, search the list for the last version that is not later than `when`. That is a binary search. If there is none, the period was unknown.
4. For the newest period, go through the periods from the newest to the oldest and take the first one that has a value.

### Code
```py
from bisect import bisect_right, insort

class History:
    def __init__(self):
        self.versions = {}

    def record(self, period, known_at, value):
        insort(self.versions.setdefault(period, []), (known_at, value))

    def value(self, period, when):
        rows = self.versions.get(period, [])
        i = bisect_right(rows, when, key=lambda row: row[0])
        return rows[i - 1][1] if i else None

    def latest(self, when):
        for period in sorted(self.versions, reverse=True):
            value = self.value(period, when)
            if value is not None:
                return period, value
        return None
```
```cpp
#include <iterator>
#include <map>
#include <optional>
#include <string>
#include <utility>

class History {
public:
    void record(const std::string& period, const std::string& known_at, double value) { versions_[period][known_at] = value; }

    std::optional<double> value(const std::string& period, const std::string& when) const {
        const auto p = versions_.find(period);
        if (p == versions_.end()) return std::nullopt;
        const auto later = p->second.upper_bound(when);
        if (later == p->second.begin()) return std::nullopt;
        return std::prev(later)->second;
    }

    std::optional<std::pair<std::string, double>> latest(const std::string& when) const {
        for (auto p = versions_.rbegin(); p != versions_.rend(); ++p)
            if (const auto v = value(p->first, when)) return std::pair{p->first, *v};
        return std::nullopt;
    }

private:
    std::map<std::string, std::map<std::string, double>> versions_;
};
```
Nothing is ever overwritten or deleted. This is the rule for all data that a backtest will read: add rows, never change them.
