---
title: Costs and slippage
about: What a trade really costs, and why many small costs beat a good signal
minutes: 45
---
Most strategies that fail in real life do not fail because the signal was wrong. They fail because each trade costs a little, and there are many trades. This module puts a number on "a little".

## The price on the screen is not your price

The last price, or the middle between bid and ask, is a price at which nobody has to trade with you. If you want to buy now, you pay the ask. If you want to sell now, you get the bid:

```py run
bid, ask = 99.98, 100.02
mid = (bid + ask) / 2
print("half the spread:", round((ask - mid) / mid * 10_000, 2), "basis points, on every trade")
print("in and out again with 1,000 shares:", round(1000 * (ask - bid), 2), "dollars")
```
```out
half the spread: 2.0 basis points, on every trade
in and out again with 1,000 shares: 40.0 dollars
```

## Four costs

| Cost | You pay it | It grows with |
|---|---|---|
| fees and commission | on every trade | dollars or shares traded |
| half the spread | whenever you do not wait | quiet stocks, early and late hours |
| impact: your order moves the price | on large orders | your size compared with the usual volume |
| holding: borrowed shares, borrowed money | every day | time, and how hard the share is to borrow |

Only the first one is on the invoice. The other three hide in the prices you get, so beginners forget them. **Slippage** is the name for the difference between the price you had in mind and the price you got.

## Charge the change, not the position

You pay for trading, not for holding. So the costs depend on how much the position changes, and always as a positive number:

```py run
import numpy as np

position = np.array([0, 100, 100, 100, -50, -50, 0])
price = np.array([10.0, 10.1, 10.3, 10.2, 10.4, 10.1, 10.0])

traded = np.abs(np.diff(position, prepend=0))
costs = traded * price * 0.0005                       # 5 basis points of the money traded
print(traded)
print(costs.round(3), "total", costs.sum().round(3))
```
```out
[  0 100   0   0 150   0  50]
[0.    0.505 0.    0.    0.78  0.    0.25 ] total 1.535
```

From 100 to -50 is a trade of 150 shares. And without the absolute value every sale would earn money.

## From basis points to a year

```py run
turnover, cost_bps = 0.5, 5                           # half of the capital is traded every day
per_year = turnover * cost_bps * 252
print(per_year, "basis points =", per_year / 100, "percent a year")
```
```out
630.0 basis points = 6.3 percent a year
```

A strategy that earns 6 percent a year before costs loses money here. That is why the first question about a signal is not how good it is. It is how often it changes its mind.

## Large orders move the price

Buy a tenth of a day's volume, and the price rises while you are still buying. In many markets the size of this effect follows a simple rule: it grows with the **square root** of the size.

```py run
daily_move_bps, daily_volume = 150, 2_000_000          # a share that moves about 1.5 percent a day

for shares in (2_000, 20_000, 80_000, 320_000):
    part = shares / daily_volume
    print(f"{shares:8,d} shares, {part:5.1%} of the volume: about {daily_move_bps * part ** 0.5:5.1f} basis points")
```
```out
   2,000 shares,  0.1% of the volume: about   4.7 basis points
  20,000 shares,  1.0% of the volume: about  15.0 basis points
  80,000 shares,  4.0% of the volume: about  30.0 basis points
 320,000 shares, 16.0% of the volume: about  60.0 basis points
```

Four times the size costs twice as much per dollar, and so eight times as much in dollars. A strategy that is excellent with one million dollars can be worthless with a hundred million. The amount at which it stops working is its **capacity**.

## Fills you would not have got

If you wait with a limit order, you do not pay the spread. In a backtest this looks like free money, because the program fills the order as soon as the price touches the limit. In reality others stood in the queue before you, and you are sure of your fill only when the price goes **through** your limit. In other words, when it moves against you:

```py run
import random

random.seed(1)
touch, through, missed = [], [], []
for _ in range(20_000):
    price = low = 0                                    # in ticks. The buy order waits at -1
    for _ in range(30):
        price += random.choice((-1, 1))
        low = min(low, price)
    if low <= -1: touch.append(price + 1)              # filled as soon as the price touches it
    if low <= -2: through.append(price + 1)            # filled only when the price goes through it
    else: missed.append(price + 1)                     # not filled: what it would have earned

for name, gains in (("touch", touch), ("through", through), ("missed", missed)):
    print(f"{name:8s} {len(gains):6d} times, {sum(gains) / len(gains):+.2f} ticks on average")
```
```out
touch     17148 times, -0.05 ticks on average
through   14449 times, -1.05 ticks on average
missed     5551 times, +6.14 ticks on average
```

The price here is a coin toss, so no rule can win. With "a touch is enough" the order neither wins nor loses. With the strict rule every fill loses about one tick, and the trades you missed are the good ones. This is called **adverse selection**. Use the strict rule in a backtest.

## You cannot buy more than there is

If 5,000 shares were traded in a minute, you did not buy 20,000 of them. Allow each fill only a small part of the volume, such as 5 or 10 percent, and carry the rest over to the next bar. Do the same for short sales: some shares cannot be borrowed at all.

| The backtest assumes | Use this instead |
|---|---|
| a trade at the close that produced the signal | the next open or the next close |
| the mid or the last price | the ask when you buy, the bid when you sell |
| a limit order fills on a touch | it fills when the price goes through |
| any size at any time | a small part of the volume, plus impact |
| short sales are free | a fee per day, and sometimes no shares |
| costs on the position | costs on the absolute change |

> A good sentence in an interview: "It earns 6 basis points per trade before costs, I expect to pay 2, and it breaks even at 6." If you only know the profit, you will be asked for the other two numbers.

# Practice

## A year of small costs
easy | 4 | turnover, basis points
kind: number
answer: 5.04
tolerance: 0.01
unit: percent

A strategy trades 40 percent of its capital every day, with purchases and sales added together. Every dollar traded costs 5 basis points. How many percent of the capital do the costs take in a year with 252 trading days?

### Question
A basis point is a hundredth of a percent. Start with the costs of a single day.

### Logic
1. Per day: 0.4 of the capital times 5 basis points = 2 basis points.
2. Per year: 2 times 252 = 504 basis points.
3. A percent has 100 basis points, so this is 5.04 percent.

### Code
```py
turnover, cost_bps, days = 0.4, 5, 252
print(round(turnover * cost_bps * days / 100, 2))
```
Whether turnover counts purchases and sales together or only one side differs from firm to firm. Ask. The answer can be off by a factor of two.

## The flip that costs double
medium | 9 | transaction costs, debugging
kind: bug

`positions` holds the position after each day's trading, as a fraction of the capital, starting from nothing. The function should charge `cost` for each unit of capital that is **traded**. The costs are wrong for most strategies. Click the line that is wrong, then fix the function.

```py buggy
import numpy as np

def net_result(positions, returns, cost):
    """The position of a day earns the return of the next day."""
    positions = np.asarray(positions, dtype=float)
    before = np.concatenate(([0.0], positions[:-1]))
    trades = (positions != before).astype(float)  #!bug
    return float((before * np.asarray(returns)).sum() - cost * trades.sum())
```
```py tests
near(net_result([1, 1, 1], [0.0, 0.0, 0.0], 0.001), -0.001)
near(net_result([1, -1, -1], [0.0, 0.0, 0.0], 0.001), -0.003)  # buying 1, then selling 2
near(net_result([0.5, 0.6, 0.6], [0.0, 0.0, 0.0], 0.001), -0.0006)  # a small step costs little
near(net_result([1, 0, 0], [0.0, 0.01, 0.0], 0.001), 0.01 - 0.002)
near(net_result([0, 0], [0.05, 0.05], 0.001), 0.0)
```

### Question
Go from +1 to -1. How much do you have to sell? And from 0.5 to 0.6?

### Logic
The line only asks **whether** the position changed. Then a flip from long to short costs as much as a tiny correction. But a flip sells two units, one to close and one to go short, and the step from 0.5 to 0.6 trades only a tenth of one.

Costs belong to the amount traded: the absolute value of the change. Strategies that flip often look much better with the wrong version.

### Code
```py
import numpy as np

def net_result(positions, returns, cost):
    """The position of a day earns the return of the next day."""
    positions = np.asarray(positions, dtype=float)
    before = np.concatenate(([0.0], positions[:-1]))
    traded = np.abs(positions - before)
    return float((before * np.asarray(returns)).sum() - cost * traded.sum())
```
Another trap: at the end of the test the position is still open. If you compare strategies, close it and charge that trade as well.

## Was it really filled
medium | 12 | limit orders, fills

A limit order waits during one bar. Write `limit_fill(side, limit, qty, bar)`, which returns the price and the number of shares, or nothing. Be strict:

- A buy order fills at the open if the open is at or below the limit. Otherwise it fills at the limit, but only if the low is **below** the limit. A touch is not enough.
- For a sell order it is the other way round, with the high.
- You get at most a tenth of the volume of the bar, rounded down. If that is 0, there is no fill.

```py starter
def limit_fill(side, limit, qty, bar):
    """bar is a dict with open, high, low and volume"""
    if bar["low"] <= limit <= bar["high"]:
        return limit, qty
    return None
```
```py tests
bar = {"open": 100.0, "high": 101.0, "low": 99.0, "volume": 5000};
limit_fill("BUY", 99.5, 100, bar) == (99.5, 100)
limit_fill("BUY", 99.0, 100, bar) == None  # only touched
limit_fill("BUY", 100.5, 100, bar) == (100.0, 100)  # the open is even better
limit_fill("SELL", 100.5, 100, bar) == (100.5, 100)
limit_fill("SELL", 101.0, 100, bar) == None  # only touched
limit_fill("SELL", 99.0, 100, bar) == (100.0, 100)
limit_fill("BUY", 99.5, 2000, bar) == (99.5, 500)  # a tenth of the volume
limit_fill("BUY", 99.5, 10, {"open": 100.0, "high": 101.0, "low": 99.0, "volume": 9}) == None
```
```cpp given
#include <optional>
#include <utility>

struct Bar { double open, high, low; long volume; };
enum class Side { Buy, Sell };
using Fill = std::optional<std::pair<double, long>>;            // price, shares
```
```cpp starter
Fill limit_fill(Side side, double limit, long qty, const Bar& bar) {
    if (bar.low <= limit && limit <= bar.high) return std::pair{limit, qty};
    return std::nullopt;
}
```
```cpp tests
const Bar bar{100, 101, 99, 5000};
limit_fill(Side::Buy, 99.5, 100, bar) == Fill({99.5, 100})
limit_fill(Side::Buy, 99, 100, bar) == Fill()  // only touched
limit_fill(Side::Buy, 100.5, 100, bar) == Fill({100.0, 100})  // the open is even better
limit_fill(Side::Sell, 100.5, 100, bar) == Fill({100.5, 100})
limit_fill(Side::Sell, 101, 100, bar) == Fill()  // only touched
limit_fill(Side::Sell, 99, 100, bar) == Fill({100.0, 100})
limit_fill(Side::Buy, 99.5, 2000, bar) == Fill({99.5, 500})  // a tenth of the volume
limit_fill(Side::Buy, 99.5, 10, Bar{100, 101, 99, 9}) == Fill()
```

### Question
The bar opens at 100 and goes down to 99.00. A buy order at 99.50 is filled there. One at 99.00 is not: the price touched it, but you do not know whether it was your turn. One at 100.50 is filled at 100.00, right at the open.

### Logic
1. Is the open already good enough? Then the order trades at once, at the open.
2. Otherwise: did the price go **through** the limit? For a purchase, is the low below it? For a sale, is the high above it? Then the fill is at the limit.
3. If neither, there is no fill.
4. Take the smaller of the quantity and a tenth of the volume, rounded down. If nothing is left, there is no fill either.

### Code
```py
def limit_fill(side, limit, qty, bar):
    if side == "BUY":
        at_open, through = bar["open"] <= limit, bar["low"] < limit
    else:
        at_open, through = bar["open"] >= limit, bar["high"] > limit
    shares = min(qty, bar["volume"] // 10)
    if shares == 0 or not (at_open or through):
        return None
    return (bar["open"] if at_open else limit), shares
```
```cpp
#include <algorithm>

Fill limit_fill(Side side, double limit, long qty, const Bar& bar) {
    const bool buy = side == Side::Buy;
    const bool at_open = buy ? bar.open <= limit : bar.open >= limit;
    const bool through = buy ? bar.low < limit : bar.high > limit;
    const long shares = std::min(qty, bar.volume / 10);
    if (shares == 0 || !(at_open || through)) return std::nullopt;
    return std::pair{at_open ? bar.open : limit, shares};
}
```
Run your backtest with the strict rule and with the loose one. If the profit is only there with the loose one, you have found a queue, not a strategy.

## The cost of what you did not buy
medium | 10 | implementation shortfall, slippage

You decide to trade `qty` shares when the price is `decision`. Then you get the fills `(shares, price)`, perhaps not for the whole quantity, and at the end the price is `last`. Write `shortfall(side, qty, decision, fills, last)`: how many dollars worse are you than a trader who got everything at the decision price?

```py starter
def shortfall(side, qty, decision, fills, last):
    return sum(q * (p - decision) for q, p in fills)
```
```py tests
near(shortfall("BUY", 1000, 50.0, [(600, 50.1)], 50.4), 220)  # 60 on the fills, 160 for the missing 400
near(shortfall("BUY", 100, 50.0, [(100, 50.0)], 60.0), 0)
near(shortfall("SELL", 1000, 50.0, [(600, 49.9)], 49.6), 220)
near(shortfall("BUY", 100, 50.0, [], 48.0), -200)  # lucky: it fell, and you had bought nothing
near(shortfall("SELL", 300, 20.0, [(100, 20.1), (100, 19.9)], 20.0), 0)
```
```cpp given
#include <utility>
#include <vector>

enum class Side { Buy, Sell };
using Fills = std::vector<std::pair<long, double>>;             // shares, price
```
```cpp starter
double shortfall(Side side, long qty, double decision, const Fills& fills, double last) {
    double cost = 0;
    for (const auto& [q, p] : fills) cost += q * (p - decision);
    return cost;
}
```
```cpp tests
near(shortfall(Side::Buy, 1000, 50, {{600, 50.1}}, 50.4), 220)  // 60 on the fills, 160 for the missing 400
near(shortfall(Side::Buy, 100, 50, {{100, 50.0}}, 60), 0)
near(shortfall(Side::Sell, 1000, 50, {{600, 49.9}}, 49.6), 220)
near(shortfall(Side::Buy, 100, 50, {}, 48), -200)  // lucky: it fell, and you had bought nothing
near(shortfall(Side::Sell, 300, 20, {{100, 20.1}, {100, 19.9}}, 20), 0)
```

### Question
You wanted 1,000 shares at 50.00. You got 600 at 50.10, which is 60 dollars worse. The other 400 you did not get, and the price went to 50.40. The perfect trader has earned 160 dollars on them, and you have not. Together 220.

### Logic
1. The filled part: for each fill, shares times the difference between its price and the decision price.
2. The missing part: the shares you did not get, times how far the price has moved since the decision.
3. For a sale both differences have the opposite sign. So compute everything for a purchase, and multiply by -1 for a sale.

### Code
```py
def shortfall(side, qty, decision, fills, last):
    done = sum(q for q, _ in fills)
    on_fills = sum(q * (p - decision) for q, p in fills)
    on_the_rest = (qty - done) * (last - decision)
    return (on_fills + on_the_rest) * (1 if side == "BUY" else -1)
```
```cpp
double shortfall(Side side, long qty, double decision, const Fills& fills, double last) {
    double cost = 0;
    long open = qty;
    for (const auto& [q, p] : fills) {
        cost += q * (p - decision);
        open -= q;
    }
    cost += open * (last - decision);
    return side == Side::Buy ? cost : -cost;
}
```
A trader who waits for a good price always looks good if you only measure the fills. The second part shows what the waiting has cost. This measure is known as implementation shortfall.

## Our share of the volume
medium | 11 | joins, participation
lang: sql
tables: fills, orders, prices

How large were we compared with the market? For each day and symbol with at least one fill return `trade_date`, `symbol`, `our_qty` (all our fills, purchases and sales together), `volume` from the daily bar, and `share_bps`: our quantity divided by the volume, in basis points, rounded to two digits. If there is no bar or no volume, both columns are NULL. Sort by day and symbol.

### Question
On 5 January we filled 100 shares of Apple in two pieces. The bar of that day has a volume of tens of thousands, so our share is a few basis points. For JPMorgan there are no bars at all, and the row must still be there.

### Logic
1. The fills have no symbol. Join them to their orders.
2. Turn the time of the fill into a day, and add up the quantities per day and symbol.
3. Only then join the daily bars, with a left join, so that days without a bar stay.
4. Divide with a decimal number, otherwise whole numbers give 0.

### Code
```sql
WITH ours AS (
    SELECT f.filled_at::date AS trade_date, o.symbol, SUM(f.qty) AS our_qty
    FROM fills f
    JOIN orders o USING (order_id)
    GROUP BY 1, 2
)
SELECT u.trade_date, u.symbol, u.our_qty, p.volume,
       ROUND(10000.0 * u.our_qty / p.volume, 2) AS share_bps
FROM ours u
LEFT JOIN prices p ON p.symbol = u.symbol AND p.trade_date = u.trade_date
ORDER BY u.trade_date, u.symbol;
```
If you join the bars first and add up afterwards, the volume is counted once per fill. A NULL here is honest: without a volume nobody can say how large you were.

## How large should the trade be
hard | 13 | impact, optimisation, capacity

Your signal earns `edge` basis points on every dollar, before impact. If you trade `x` shares in a stock with a daily volume of `volume` shares and a daily move of `vol` basis points, every dollar costs `vol * sqrt(x / volume)` basis points. Write `best_size(edge, vol, volume)`, the number of shares, rounded down, that earns the most **money**.

```py starter
def best_size(edge, vol, volume):
    # the size at which the impact eats the whole edge
    return int(volume * (edge / vol) ** 2)
```
```py tests
best_size(6, 150, 2_000_000) == 1422
best_size(30, 150, 2_000_000) == 35555  # 5 times the edge, 25 times the size
best_size(0, 150, 2_000_000) == 0
best_size(150, 150, 900) == 400
best_size(10, 200, 50_000_000) == 55555
```
```cpp starter
long best_size(double edge, double vol, long volume) {
    // the size at which the impact eats the whole edge
    return static_cast<long>(volume * (edge / vol) * (edge / vol));
}
```
```cpp tests
best_size(6, 150, 2'000'000) == 1422
best_size(30, 150, 2'000'000) == 35555  // 5 times the edge, 25 times the size
best_size(0, 150, 2'000'000) == 0
best_size(150, 150, 900) == 400
best_size(10, 200, 50'000'000) == 55555
```

### Question
With a tiny trade you keep the whole edge, but on hardly any money. With a huge trade the impact is larger than the edge. The best size lies between. The starter returns the size at which the profit is **zero**.

### Logic
1. Let `s` be the size as a part of the volume. The profit is proportional to `s * (edge - vol * sqrt(s))`.
2. It rises, reaches a peak, and falls. At the peak the slope is zero: `edge - 1.5 * vol * sqrt(s) = 0`.
3. So `sqrt(s) = 2 * edge / (3 * vol)`, and `s` is the square of this.
4. Multiply by the volume and round down.

If you do not like calculus: try many sizes in a loop, or use a ternary search. Both give the same answer.

### Code
```py
def best_size(edge, vol, volume):
    return int(volume * (2 * edge / (3 * vol)) ** 2 + 1e-9)
```
```cpp
#include <cmath>

long best_size(double edge, double vol, long volume) {
    const double root = 2 * edge / (3 * vol);
    return static_cast<long>(std::floor(volume * root * root + 1e-9));
}
```
At the best size the impact is exactly two thirds of the edge. So a good trader gives most of the signal back to the market, on purpose, because the remaining third is earned on much more money.
