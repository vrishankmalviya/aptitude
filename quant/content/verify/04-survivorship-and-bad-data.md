---
title: Missing losers and bad data
about: Shares that disappeared, prices that never were, and how to clean without lying
minutes: 40
tables: index_members, prices
---
Before you test an idea, test the data. Two things go wrong again and again. The companies that failed are missing, and some of the numbers that are there are nonsense. Both make results look better than they are.

## The list of today

Take the members of an index as they are today, and test your idea on their last ten years. It sounds harmless. Here is what it does in a world in which nobody earns anything on average:

```py run
import numpy as np

rng = np.random.default_rng(11)
steps = rng.normal(-0.045, 0.30, (2000, 10))                    # 2,000 firms, 10 years, an average gain of zero
value = np.exp(np.cumsum(steps, axis=1))
alive = value.min(axis=1) > 0.3                                 # whoever lost 70 percent has left the index

print("all firms:     1.00 became", value[:, -1].mean().round(2))
print("today's list:  1.00 became", value[alive, -1].mean().round(2), "with", alive.sum(), "of 2,000 firms")
```
```out
all firms:     1.00 became 1.04
today's list:  1.00 became 1.34 with 1445 of 2,000 firms
```

Nothing was traded, nothing was predicted. Looking only at those who are still there turns an average gain of 4 percent into 34. This is **survivorship bias**. Strategies that buy after a fall profit from it most, because the shares that never came back are not in the list.

The cure is a list with dates, and with everybody who has ever been in it:

```sql run
SELECT symbol, added_on, removed_on
FROM index_members
WHERE added_on <= '2026-01-12' AND (removed_on > '2026-01-12' OR removed_on IS NULL)
ORDER BY symbol;
```
```out
| symbol | added_on | removed_on |
| AAPL | 1982-11-30 | NULL |
| JPM | 1975-06-30 | NULL |
| MSFT | 1994-06-01 | NULL |
| XOM | 1957-03-04 | 2026-01-14 |
```

## What happens at the end

When a share stops trading, the last price in the file is often not what the owner got. After a takeover it is close. After a bankruptcy it can be far too high. A backtest that sells at the last price in the file gets out of every bankruptcy just in time.

Ask your provider for the final payment, often called the delisting return. If there is none, assume a bad one, for example minus 50 percent, and see whether your result survives it.

## A ticker is not a company

Tickers change, and old ones are given to somebody else. Until the end of January 2022, `META` was [a fund](https://www.etf.com/sections/daily-etf-watch/roundhill-gives-meta-ticker). Today it is the company that used to trade as `FB`. If you join two tables by ticker, you glue the history of one to the other.

Join on the permanent number that your provider gives to each security. Treat the ticker as a label with a start date and an end date.

## Splits

When each share becomes four, the price falls to a quarter overnight. Nobody has lost anything, but a return computed from raw prices says -75 percent. Go backwards through time and divide everything before a split by its ratio:

```py run
closes = [520.0, 528.0, 131.0, 133.0]
split_before_day = {2: 4}                          # 4 for 1, before the third day

factor, adjusted = 1.0, []
for i in reversed(range(len(closes))):
    adjusted.append(closes[i] / factor)
    factor *= split_before_day.get(i, 1)
adjusted.reverse()

print(adjusted)
print([round(b / a - 1, 4) for a, b in zip(adjusted, adjusted[1:])])
```
```out
[130.0, 132.0, 131.0, 133.0]
[0.0154, -0.0076, 0.0153]
```

## Prices that never were

One wrong print is enough. This rule buys after a fall of more than 5 percent and sells on the next day:

```py run
def profit(prices):
    total = 0
    for before, now, after in zip(prices, prices[1:], prices[2:]):
        if now / before < 0.95:
            total += after - now
    return round(total, 2)

print("clean:        ", profit([190.4, 190.9, 189.8, 190.2, 191.0]))
print("one bad print:", profit([190.4, 190.9, 18.98, 190.2, 191.0]))
```
```out
clean:         0
one bad print: 171.22
```

The best trade of the whole test never happened. So sort your trades by profit and look at the largest ones by hand. Ten minutes with the twenty best trades often find a mistake that no statistic shows.

## Do not clean away the truth

It is tempting to delete every move above 10 percent. Then the crashes are gone too, and every strategy looks safe. There is a difference you can use: a wrong print **comes back at once**, with the next trade. A crash stays.

But note that "the next trade" lies in the future. When you clean history for research, that is fine. A filter for live prices has to wait, or decide without it.

## Prices that stand still

A price that is not updated has no risk. Here is the same asset, once with its real prices, and once with prices that always hang a little behind:

```py run
import numpy as np

rng = np.random.default_rng(5)
real = 100 * np.exp(np.cumsum(rng.normal(0.0004, 0.012, 2000)))
late = real.copy()
for i in range(1, len(late)):
    late[i] = 0.7 * late[i - 1] + 0.3 * real[i]

for name, prices in (("real", real), ("late", late)):
    r = np.diff(np.log(prices))
    same_as_before = np.corrcoef(r[1:], r[:-1])[0, 1]
    print(f"{name}: Sharpe ratio {r.mean() / r.std() * 252 ** 0.5:.2f}, correlation with the day before {same_as_before:+.2f}")
```
```out
real: Sharpe ratio 0.94, correlation with the day before +0.04
late: Sharpe ratio 2.20, correlation with the day before +0.70
```

The profit is the same, and the Sharpe ratio has more than doubled. The last number gives it away: each return resembles the one before. Look at this for everything that trades rarely, such as small shares, bonds and private funds.

## Units

Pence instead of pounds, percent instead of fractions, thousands instead of single shares, a price in another currency: these are errors by a fixed **factor**. Compare each value with the one before. A ratio near 100 or 1,000 is not a market move.

## Set aside, never delete

Keep the raw file as it came. Write the bad rows into a second table, each with a reason, and count them. If there are fifty times as many as on other days, the problem is not the rows. It is the file.

| What you see | Likely cause |
|---|---|
| a jump down to 1/2, 1/3, 1/4 that stays | a split that nobody adjusted |
| a jump that comes back with the next trade | a wrong print |
| the same price for days | no trading, or a broken feed |
| a factor of 100 or 1,000 | units |
| a very smooth curve | old or estimated prices |
| no bankruptcies in twenty years | only survivors |

> "Where does your data come from, and who is missing in it?" is a favourite question, because it cannot be answered from a book. Have one story ready about a data problem that you found yourself.

# Practice

## Only the survivors
easy | 5 | survivorship, weighted average
kind: number
answer: 1.625
tolerance: 0.005
unit: percent
tables:

A website lists 100 funds that exist today. Over the last five years they earned 8 percent a year on average. Five years ago there were 160 funds. The other 60 have been closed since then, and until they closed they lost 9 percent a year on average. How many percent a year did a fund picked at random five years ago earn on average?

### Question
The website shows 8 percent. But five years ago nobody could know which funds would still be there. All 160 belong to the average.

### Logic
1. 100 funds with +8 percent, 60 funds with -9 percent.
2. Weigh both groups with their size: 100 times 8 minus 60 times 9 = 800 - 540 = 260.
3. Divide by all 160 funds: 1.625 percent.

### Code
```py
alive, closed = 100, 60
print((alive * 8 + closed * -9) / (alive + closed))
```
The difference of more than 6 percent a year is not performance. It is the list. Closed funds are often merged into better ones, and their record disappears with them.

## Was that a split
medium | 9 | splits, data checks
tables:

Write `split_days(closes)`, which finds the days on which the price looks like a split. Day `i` counts if the close before divided by the close of the day is within 3 percent of a whole number `k` from 2 to 10. Return `(i, k)`. If it is the other way round, a price that jumps up to about `k` times the old one (a reverse split), return `(i, -k)`.

```py starter
def split_days(closes):
    return []
```
```py tests
split_days([520.0, 528.0, 131.0, 133.0]) == [(2, 4)]
split_days([10.0, 10.2, 101.0, 99.0]) == [(2, -10)]
split_days([100.0, 60.0, 61.0]) == []  # a bad day, but not a split
split_days([100.0, 101.0, 99.0]) == []
split_days([100.0, 50.5, 25.0, 25.1]) == [(1, 2), (2, 2)]
split_days([7.0]) == []
split_days([100.0, 48.0]) == []  # 2.083 is too far from 2
```
```cpp starter
#include <utility>
#include <vector>

std::vector<std::pair<int, int>> split_days(const std::vector<double>& closes) {
    return {};
}
```
```cpp tests
split_days({520, 528, 131, 133}) == {{2, 4}}
split_days({10, 10.2, 101, 99}) == {{2, -10}}
split_days({100, 60, 61}).empty()  // a bad day, but not a split
split_days({100, 101, 99}).empty()
split_days({100, 50.5, 25, 25.1}) == {{1, 2}, {2, 2}}
split_days({7.0}).empty()
split_days({100, 48}).empty()  // 2.083 is too far from 2
```

### Question
528 divided by 131 is 4.03. That is less than 1 percent away from 4, so it looks like a split of 4 for 1. 100 divided by 60 is 1.67 and is close to no whole number.

### Logic
1. For each day, divide the close before by the close of the day.
2. If the ratio is below 1, turn it round and remember that the price went up.
3. Round the ratio to the nearest whole number `k`. Is `k` between 2 and 10, and is the ratio divided by `k` within 3 percent of 1?
4. If so, store the day and `k`, with a minus sign for a reverse split.

### Code
```py
def split_days(closes):
    out = []
    for i in range(1, len(closes)):
        ratio = closes[i - 1] / closes[i]
        sign = 1
        if ratio < 1:
            ratio, sign = 1 / ratio, -1
        k = round(ratio)
        if 2 <= k <= 10 and abs(ratio / k - 1) <= 0.03:
            out.append((i, sign * k))
    return out
```
```cpp
#include <cmath>
#include <utility>
#include <vector>

std::vector<std::pair<int, int>> split_days(const std::vector<double>& closes) {
    std::vector<std::pair<int, int>> out;
    for (std::size_t i = 1; i < closes.size(); ++i) {
        double ratio = closes[i - 1] / closes[i];
        const int sign = ratio < 1 ? -1 : 1;
        if (ratio < 1) ratio = 1 / ratio;
        const int k = static_cast<int>(std::lround(ratio));
        if (k >= 2 && k <= 10 && std::fabs(ratio / k - 1) <= 0.03) out.emplace_back(static_cast<int>(i), sign * k);
    }
    return out;
}
```
This gives you suspects, not proof. A share can really lose half of its value. The volume helps: after a split of 4 for 1, about four times as many shares are traded. And splits such as 3 for 2 need another rule.

## The price that stands still
easy | 7 | LAG, data checks
lang: tsql
tables: prices

A close that is exactly the same as the one before can be chance, or a feed that did not update. List all such bars from `dbo.prices`: `symbol`, `trade_date`, `close_px`, and `days_since`, the number of calendar days since the bar before. Sort by symbol and day.

### Question
Compare each bar with the previous bar of the **same** symbol. The previous bar can be more than one day back, because of weekends and missing days.

### Logic
1. For each bar fetch the close and the day of the bar before, with `LAG`, separately for each symbol.
2. A window function cannot stand in `WHERE`. So do step 1 in a CTE.
3. Keep the bars where both closes are equal. The first bar of a symbol has nothing before it, so it drops out by itself.
4. Compute the days between the two bars.

### Code
```tsql
WITH bars AS (
    SELECT symbol, trade_date, close_px,
           LAG(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) AS close_before,
           LAG(trade_date) OVER (PARTITION BY symbol ORDER BY trade_date) AS day_before
    FROM dbo.prices
)
SELECT symbol, trade_date, close_px, DATEDIFF(day, day_before, trade_date) AS days_since
FROM bars
WHERE close_px = close_before
ORDER BY symbol, trade_date;
```
If many symbols stand still on the **same** day, it is not chance. Count per day as a second check.

## The crash that was cleaned away
medium | 10 | outliers, debugging
kind: bug
tables:

The function should remove wrong prints from old prices. A price is wrong if it is more than `limit` away from the last good price **and** the price after it is back within the limit. The last price of the list always stays. Since this function is in use, the strategy has never lost money in a crash. Click the line that is wrong, then fix the function.

```py buggy
def clean(prices, limit):
    good = prices[:1]
    for i in range(1, len(prices)):
        far = abs(prices[i] / good[-1] - 1) > limit
        if not far:  #!bug
            good.append(prices[i])
    return good
```
```py tests
clean([100, 101, 10, 102, 103], 0.2) == [100, 101, 102, 103]  # a wrong print
clean([100, 101, 70, 69, 71], 0.2) == [100, 101, 70, 69, 71]  # a crash
clean([100, 101, 180, 181], 0.2) == [100, 101, 180, 181]
clean([100, 101, 60], 0.2) == [100, 101, 60]  # the last price stays
clean([100], 0.2) == [100]
clean([100, 10, 100, 1000, 100], 0.2) == [100, 100, 100]
```

### Question
Follow the list 100, 101, 70, 69, 71 by hand. After the 70 has been dropped, what are 69 and 71 compared with?

### Logic
The function drops every price that is far from the last good one. In a crash the price goes down and **stays** down. The 70 is dropped, then 69 is compared with 101 and dropped as well, and so is everything after it. The whole crash disappears.

A wrong print is different: the price **after** it is close to the last good price again. So look at both sides. Drop a price only if it is far away and the next one is back.

### Code
```py
def clean(prices, limit):
    good = prices[:1]
    for i in range(1, len(prices)):
        far = abs(prices[i] / good[-1] - 1) > limit
        back = i + 1 < len(prices) and abs(prices[i + 1] / good[-1] - 1) <= limit
        if not (far and back):
            good.append(prices[i])
    return good
```
Two wrong prints in a row still get through. That is the better mistake: a strange price in the data can be found later, a missing crash cannot.

## Hold it until it is confirmed
hard | 16 | streaming, state machine, bad ticks
tables:

Live prices need a filter that decides without the future. Write a class `TickFilter(limit, confirm)` with `on_price(p)`, which returns the list of prices to pass on:

- The first price passes. A price within `limit` of the last passed price passes too, and everything on hold is thrown away.
- Any other price is put **on hold**, and nothing passes. As soon as `confirm` prices are on hold, all of them pass, in order: the new level is real.
- Prices on hold must agree with each other. If a new one is more than `limit` away from the **first** one on hold, the old ones are thrown away, and the new one starts again.

```py starter
class TickFilter:
    def __init__(self, limit, confirm):
        self.limit, self.confirm = limit, confirm

    def on_price(self, p):
        return [p]
```
```py tests
f = TickFilter(0.1, 3)
[f.on_price(p) for p in (100, 101, 10, 102)] == [[100], [101], [], [102]]  # one wrong print
[f.on_price(p) for p in (70, 71, 69, 70)] == [[], [], [70, 71, 69], [70]]  # a crash, passed on with a delay
[f.on_price(p) for p in (140, 10, 12, 10)] == [[], [], [], []]  # none of them agree
f.on_price(71) == [71]
g = TickFilter(0.1, 1)
[g.on_price(p) for p in (100, 50, 200)] == [[100], [50], [200]]  # confirmed by itself
```
```cpp starter
#include <cstddef>
#include <vector>

class TickFilter {
public:
    TickFilter(double limit, std::size_t confirm) : limit_(limit), confirm_(confirm) {}
    std::vector<double> on_price(double p) { return {p}; }

private:
    double limit_;
    std::size_t confirm_;
};
```
```cpp tests
TickFilter f(0.1, 3);
f.on_price(100) == {100}
f.on_price(101) == {101}
f.on_price(10).empty()  // one wrong print
f.on_price(102) == {102}
f.on_price(70).empty()
f.on_price(71).empty()
f.on_price(69) == {70, 71, 69}  // a crash, passed on with a delay
f.on_price(140).empty()
f.on_price(10).empty()  // 140 is gone
f.on_price(12).empty()  // too far from 10, so 10 is gone
f.on_price(10).empty()
f.on_price(71) == {71}
TickFilter g(0.1, 1);
g.on_price(100) == {100}
g.on_price(50) == {50}  // confirmed by itself
```

### Question
After 101 comes a 10. It could be wrong, so nothing passes. The next price is 102, so the 10 was wrong and is forgotten. Later 70, 71 and 69 arrive one after the other. Three prices agree, so the market has really moved, and all three pass together.

### Logic
1. Remember two things: the last price that passed, and the list of prices on hold.
2. If nothing has passed yet, or the new price is close to the last passed one: throw away what is on hold and pass the price.
3. Otherwise look at the first price on hold. If the new one is not close to it, empty the list.
4. Put the new price on hold.
5. If the list has reached `confirm`, pass all of it. The last of them becomes the last passed price, and the list is empty again.

### Code
```py
class TickFilter:
    def __init__(self, limit, confirm):
        self.limit, self.confirm = limit, confirm
        self.last, self.held = None, []

    def near(self, p, other):
        return abs(p / other - 1) <= self.limit + 1e-12

    def on_price(self, p):
        if self.last is None or self.near(p, self.last):
            self.last, self.held = p, []
            return [p]
        if self.held and not self.near(p, self.held[0]):
            self.held = []
        self.held.append(p)
        if len(self.held) < self.confirm:
            return []
        out, self.held = self.held, []
        self.last = out[-1]
        return out
```
```cpp
#include <cmath>
#include <cstddef>
#include <optional>
#include <utility>
#include <vector>

class TickFilter {
public:
    TickFilter(double limit, std::size_t confirm) : limit_(limit), confirm_(confirm) {}

    std::vector<double> on_price(double p) {
        if (!last_ || near(p, *last_)) {
            last_ = p;
            held_.clear();
            return {p};
        }
        if (!held_.empty() && !near(p, held_.front())) held_.clear();
        held_.push_back(p);
        if (held_.size() < confirm_) return {};
        last_ = held_.back();
        return std::exchange(held_, {});
    }

private:
    bool near(double p, double other) const { return std::fabs(p / other - 1) <= limit_ + 1e-12; }

    double limit_;
    std::size_t confirm_;
    std::optional<double> last_;
    std::vector<double> held_;
};
```
Every such filter trades safety against speed: in a real crash you learn of it `confirm` prices later. So let risk limits see the raw prices, and use the filtered ones only for signals.
