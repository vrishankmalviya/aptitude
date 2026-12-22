---
title: Values, loops and functions
about: Enough Python to price a trade, and why money is not a float
minutes: 35
---
A quant developer turns rules into code that gives the right number every time. This module covers what every later one leans on: values, decisions, loops and functions. If you have written Python before, read the parts on floats and defaults, then go to the practice.

## Values and names

A name points at a value. Python works out the type from the value, so there is nothing to declare.

```py run
symbol = "AAPL"
qty = 100
price = 190.25
is_buy = True

print(type(symbol).__name__, type(qty).__name__, type(price).__name__, type(is_buy).__name__)
print(f"{symbol}: {qty} x {price:.2f} = {qty * price:,.2f}")
print(f"{0.01234:.2%} | {symbol:>8} | {symbol:<8} | {-3.5:+.1f}")
```
```out
str int float bool
AAPL: 100 x 190.25 = 19,025.00
1.23% |     AAPL | AAPL     | -3.5
```

The part after the colon in an f-string is the format: `.2f` is two decimals, `,` adds thousands separators, `.2%` prints a percentage, `>8` pads to eight characters.

## Two kinds of division

`/` always gives a float. `//` rounds down, and `%` gives what is left over.

```py run
qty, lot = 1037, 100
print(qty / lot)
print(qty // lot, "full lots and", qty % lot, "left over")
print(-7 // 2, -7 % 2)
```
```out
10.37
10 full lots and 37 left over
-4 1
```

Look at the last line. Python rounds **down**, so `-7 // 2` is `-4`. SQL and C++ cut towards zero and give `-3`. A short position of -7 is where that difference turns into a wrong hedge.

## Money is not a float

A float stores a binary fraction. Most decimal prices do not fit exactly, so tiny errors appear and then add up.

```py run
print(0.1 + 0.2)
print(0.1 + 0.2 == 0.3)

total = 0.0
for _ in range(10):
    total += 0.1
print(total, total == 1.0)
```
```out
0.30000000000000004
False
0.9999999999999999 False
```

There are three ways to live with this, and each has its place.

```py run
import math
from decimal import Decimal, ROUND_HALF_UP

# 1. Compare with a tolerance
print(math.isclose(0.1 + 0.2, 0.3))

# 2. Count ticks: a whole number of price steps
print(round(190.25 / 0.01))

# 3. Decimal, built from strings
fee = Decimal("19025.00") * Decimal("0.00015")
print(fee, "->", fee.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
```
```out
True
19025
2.8537500 -> 2.85
```

| Job | Use |
|---|---|
| Returns, signals, risk | `float` |
| Prices inside an order book | whole ticks, `int` |
| Cash, fees, client statements | `Decimal` |

One more surprise: `round` sends halves to the nearest even number, so `round(2.5)` is `2` and `round(3.5)` is `4`.

## Decisions, and the zero trap

`0`, `""`, `[]` and `None` all count as false. That makes `if not price` a bug: it treats a price of zero as a missing price.

```py run
def fill_value(price, qty):
    if price is None:
        return "no price yet"
    if qty == 0:
        return "nothing traded"
    return price * qty

print(fill_value(None, 10))
print(fill_value(0.0, 10))
print(fill_value(190.5, 0))
```
```out
no price yet
0.0
nothing traded
```

Ask for what you mean: `is None` for missing, `== 0` for zero. Futures and spreads really do trade at zero and below.

## Loops

A `for` loop hands you one item at a time. Keep what you need from earlier rounds in a variable outside the loop.

```py run
prices = [190.0, 191.5, 189.0, 192.25]

previous = None
for p in prices:
    if previous is not None:
        print(f"{previous:.2f} -> {p:.2f}  {p - previous:+.2f}")
    previous = p
```
```out
190.00 -> 191.50  +1.50
191.50 -> 189.00  -2.50
189.00 -> 192.25  +3.25
```

Two helpers save most of the bookkeeping. `enumerate` gives the position with the item, and `zip` walks two lists together. Zipping a list with itself shifted by one gives neighbouring pairs.

```py run
prices = [190.0, 191.5, 189.0, 192.25]

for day, p in enumerate(prices, start=1):
    print("day", day, p)

moves = [b - a for a, b in zip(prices, prices[1:])]
print(moves)
```
```out
day 1 190.0
day 2 191.5
day 3 189.0
day 4 192.25
[1.5, -2.5, 3.25]
```

`break` leaves a loop, `continue` skips to the next round, and `while` repeats until its condition is false.

## Functions

A function names a rule so you can test it and use it again. Give it one job, return the answer, and leave the printing to the caller.

```py run
def trade_cost(qty: int, price: float, *, fee_bps: float = 1.0) -> float:
    """Cash needed to buy qty shares, fee included."""
    gross = qty * price
    return gross + gross * fee_bps / 10_000

print(trade_cost(100, 190.25))
print(trade_cost(100, 190.25, fee_bps=2.5))
```
```out
19026.9025
19029.75625
```

A **basis point** (bps) is one hundredth of one percent, so 10,000 bps make the whole. The `*` forces callers to write `fee_bps=`, which stops somebody passing 25 and meaning something else. The `: int` and `-> float` parts are type hints. Python does not enforce them, but readers and checking tools use them.

## The default that remembers

Default values are created once, when the function is defined. A list as a default is therefore shared by every call.

```py run
def add_fill(fill, fills=[]):
    fills.append(fill)
    return fills

print(add_fill(100))
print(add_fill(200))
```
```out
[100]
[100, 200]
```

The second call still holds the first fill. Use `None` and make the list inside:

```py run
def add_fill(fill, fills=None):
    if fills is None:
        fills = []
    fills.append(fill)
    return fills

print(add_fill(100))
print(add_fill(200))
```
```out
[100]
[200]
```

> Interviewers like short "what does this print" questions. Floor division of negatives, float comparison, `is` against `==`, and shared default lists cover most of them.

# Practice

## Cost of a trade in basis points
easy | 6 | functions, arithmetic

Write `cost_bps(qty, price, fee)` that returns the fee as basis points of the traded value. Return `0.0` when nothing was traded.

```py starter
def cost_bps(qty, price, fee):
    ...
```
```py tests
cost_bps(100, 50.0, 2.5) == 5.0
cost_bps(200, 100.0, 1.0) == 0.5
cost_bps(-100, 50.0, 2.5) == 5.0  # a sell has a negative quantity, the cost is still positive
cost_bps(0, 50.0, 0.0) == 0.0  # nothing traded
```

### Question
You buy 100 shares at 50.00, so 5,000.00 changes hands. The broker takes 2.50. As a share of 5,000 that is 0.0005, and one basis point is 0.0001, so the answer is 5 basis points.

The quantity can be negative for a sell. A cost is still a cost, so the answer stays positive.

### Logic
1. Work out the traded value: quantity times price, ignoring the sign.
2. If it is zero, there is nothing to divide by. Return 0.0 at once.
3. Divide the fee by the traded value.
4. Multiply by 10,000 to turn a fraction into basis points.

### Code
```py
def cost_bps(qty, price, fee):
    value = abs(qty) * price
    if value == 0:
        return 0.0
    return fee / value * 10_000
```
Handle the empty case first. A guard at the top keeps the main line easy to read, and division by zero is the first thing a reviewer looks for in a ratio.

## What the second call prints
easy | 4 | defaults, reading code
kind: trace

Read the code and type exactly what it prints.

```py trace
def record(price, seen=[]):
    seen.append(price)
    return len(seen)

print(record(101))
print(record(102))
print(record(103, []))
print(record(104))
```
```out
1
2
1
3
```

### Question
Four calls, four lines of output. Each call adds one price to a list and returns how long the list is. The question is which list each call uses.

### Logic
The default list is made once, when `def` runs. Calls 1, 2 and 4 do not pass a list, so all three share that one. Call 3 brings its own empty list and leaves the shared one alone.

### Code
- `record(101)`: the shared list becomes `[101]`, length 1.
- `record(102)`: `[101, 102]`, length 2.
- `record(103, [])`: a fresh list, length 1.
- `record(104)`: `[101, 102, 104]`, length 3.

To avoid this in real code, write `seen=None` and create the list inside the function.

## Longest losing streak
medium | 10 | loops, running state

Write `losing_streak(pnls)` that returns the longest run of days in a row with a loss. A day of exactly zero ends the run.

```py starter
def losing_streak(pnls):
    ...
```
```py tests
losing_streak([5, -1, -2, 3, -4]) == 2
losing_streak([-1, -1, -1]) == 3  # the run reaches the last day
losing_streak([-1, 0, -1]) == 1  # zero is not a loss
losing_streak([]) == 0
losing_streak([4, 2]) == 0
```

### Question
Read the list from left to right as daily profits. For `[5, -1, -2, 3, -4]` the runs of losses are two days long and one day long, so the answer is 2.

### Logic
1. Keep two numbers: the length of the run you are in, and the best you have seen.
2. On a loss, add one to the current run.
3. On anything else, set the current run back to zero.
4. After each day, raise the best if the current run is longer.

Updating the best on **every** day means a run that ends with the list is counted without extra code.

### Code
```py
def losing_streak(pnls):
    best = run = 0
    for pnl in pnls:
        run = run + 1 if pnl < 0 else 0
        best = max(best, run)
    return best
```
The usual bug is to update `best` only when a run ends. A streak that is still going on the last day is then missed.

## The missing mark
medium | 8 | None, debugging
kind: bug

This function should value a position using the last price, and return `None` when there is no price yet. A calendar spread closed at exactly 0.0 and the risk report said "no price". Click the line that is wrong, then fix it.

```py buggy
def mark_to_market(qty, last_price):
    """Value of the position, or None if we have no price."""
    if not last_price:  #!bug
        return None
    return qty * last_price
```
```py tests
mark_to_market(10, 2.5) == 25.0
mark_to_market(10, None) == None
mark_to_market(10, 0.0) == 0.0  # zero is a real price
mark_to_market(-5, -1.2) == 6.0  # spreads can trade below zero
```

### Question
There are three cases: a normal price, no price at all, and a price that happens to be zero. The code handles two of them.

### Logic
`not x` is true for `None`, and also for `0`, `0.0`, `""` and empty lists. The test means "is this value empty-ish", when the question is "is this value missing".

### Code
```py
def mark_to_market(qty, last_price):
    """Value of the position, or None if we have no price."""
    if last_price is None:
        return None
    return qty * last_price
```
Use `is None` whenever `None` means missing. On 20 April 2020 the front WTI oil future settled at -37.63 dollars, and systems that assumed positive prices broke that day.

## Round a price to the tick
hard | 15 | floats, rounding, interview

Exchanges only accept prices on a grid called the tick. Write `to_tick(price, tick, side)`: a `"BUY"` rounds down and a `"SELL"` rounds up, so the order is never worse than asked for. A price already on the grid must not move. Return a float rounded to 10 decimals.

```py starter
def to_tick(price, tick, side):
    ...
```
```py tests
to_tick(190.03, 0.05, "BUY") == 190.0
to_tick(190.03, 0.05, "SELL") == 190.05
to_tick(0.3, 0.1, "BUY") == 0.3  # 0.3 / 0.1 is 2.9999999999999996
to_tick(1.1, 0.1, "SELL") == 1.1  # 1.1 / 0.1 is just above 11
to_tick(190.25, 0.25, "BUY") == 190.25
to_tick(7, 2, "SELL") == 8
```

### Question
With a tick of 0.05 the allowed prices are 190.00, 190.05, 190.10 and so on. A buyer who said 190.03 will not pay more, so the order goes in at 190.00. A seller who said 190.03 will not take less, so it goes in at 190.05.

The third and fourth checks are the hard part: 0.3 is already on a grid of 0.1 and has to stay there.

### Logic
1. Count how many ticks the price is: `price / tick`.
2. That count can be wrong by a hair. Find the nearest whole number first.
3. If the count is within a tiny tolerance of that whole number, the price is on the grid. Use the whole number.
4. Otherwise round the count down for a buy and up for a sell.
5. Multiply back by the tick, and round to remove the last float dust.

### Code
```py
import math

def to_tick(price, tick, side):
    steps = price / tick
    nearest = round(steps)
    if math.isclose(steps, nearest, abs_tol=1e-9):
        steps = nearest
    else:
        steps = math.floor(steps) if side == "BUY" else math.ceil(steps)
    return round(steps * tick, 10)
```
```py alt
from decimal import Decimal, ROUND_FLOOR, ROUND_CEILING

def to_tick(price, tick, side):
    p, t = Decimal(str(price)), Decimal(str(tick))
    way = ROUND_FLOOR if side == "BUY" else ROUND_CEILING
    return round(float((p / t).to_integral_value(rounding=way) * t), 10)
```
`math.floor(0.3 / 0.1)` is 2, which would send the buy a whole tick too low. The other clean way is `Decimal(str(price))`, slower but exact. In a real system prices arrive as whole ticks and stay that way.

## Position and average price
hard | 18 | state, interview

A trader's fills arrive as `(qty, price)`, with a negative quantity for a sell. Write `position(fills)` that returns `(net_qty, average_price, realised_pnl)`.

- Adding to a position moves the average price.
- Reducing it leaves the average alone and realises profit.
- Crossing through zero realises the whole old position, then starts a new one at the fill price.
- When flat, the average is `0.0`.

```py starter
def position(fills):
    ...
```
```py tests
position([(100, 10.0), (100, 12.0)]) == (200, 11.0, 0.0)
position([(100, 10.0), (-40, 11.0)]) == (60, 10.0, 40.0)
position([(100, 10.0), (-100, 9.0)]) == (0, 0.0, -100.0)
position([(100, 10.0), (-150, 12.0)]) == (-50, 12.0, 200.0)  # crosses through zero
position([(-50, 20.0), (-50, 22.0), (30, 19.0)]) == (-70, 21.0, 60.0)  # a short makes money when it buys back lower
position([]) == (0, 0.0, 0.0)
```

### Question
Take the fourth check. You buy 100 at 10, then sell 150 at 12. The first 100 of the sale close what you had and earn 2 each, so 200 is realised. The other 50 open a short position at 12. The result is -50 shares, average 12, realised 200.

### Logic
Keep three numbers: quantity, average and realised profit. For every fill there are two cases.

1. **Same direction, or flat.** The new average is the old value plus the new value, divided by the new quantity.
2. **Opposite direction.** The part that closes is the smaller of the fill size and the position size.
   - Profit per share is `price - average` for a long. For a short it is the other way round, so multiply by the sign of the position.
   - Add the fill to the quantity.
   - If the quantity is now zero, the average is 0. If its sign has flipped, the average is the fill price. Otherwise the average does not change.

### Code
```py
def position(fills):
    net, avg, realised = 0, 0.0, 0.0
    for qty, price in fills:
        if net == 0 or (net > 0) == (qty > 0):
            avg = (net * avg + qty * price) / (net + qty)
            net += qty
            continue
        closing = min(abs(qty), abs(net))
        sign = 1 if net > 0 else -1
        realised += closing * (price - avg) * sign
        was_long = net > 0
        net += qty
        if net == 0:
            avg = 0.0
        elif (net > 0) != was_long:
            avg = price
    return net, avg, realised
```
This is one of the most common quant developer coding questions. The step people miss is the flip: a fill larger than the position both closes and opens. Say the two cases out loud before you write anything.
