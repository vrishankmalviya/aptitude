---
title: Lists, dictionaries and sets
about: Choose the container first and the code gets short
minutes: 35
---
Most programs on a desk are a few containers and the loops between them. Choose the right container and the loop is three lines long. Choose the wrong one and you write thirty lines that also run slowly.

| Container | What it is good at | Example |
|---|---|---|
| `list` | order, positions, growing at the end | prices in time order |
| `tuple` | a small fixed record | `("AAPL", 100, 190.25)` |
| `dict` | look something up by a key | position per symbol |
| `set` | "have I seen this?" | order ids already processed |

## Lists

```py run
prices = [190.0, 191.5, 189.0]
prices.append(192.25)
print(prices[-1], prices[1:3], len(prices))

last = prices.pop()
print(last, prices)

print(sorted(prices), prices)
prices.sort(reverse=True)
print(prices)
```
```out
192.25 [191.5, 189.0] 4
192.25 [190.0, 191.5, 189.0]
[189.0, 190.0, 191.5] [190.0, 191.5, 189.0]
[191.5, 190.0, 189.0]
```

`sorted` returns a new list. `.sort()` changes the list and returns `None`, so `prices = prices.sort()` throws your data away.

To sort records, say what to compare with `key`. A tuple as the key sorts by several things at once, and a minus sign turns a number around.

```py run
fills = [("AAPL", 60), ("XOM", 120), ("JPM", 60)]
print(sorted(fills, key=lambda f: (-f[1], f[0])))
```
```out
[('XOM', 120), ('AAPL', 60), ('JPM', 60)]
```

That reads as "largest quantity first, then symbol from A to Z".

## Two names, one list

Assignment never copies. `b = a` gives the same list a second name.

```py run
target = {"AAPL": [100, 200]}
live = target
backup = dict(target)

live["MSFT"] = [50]
live["AAPL"].append(300)
print(target)
print(backup)
```
```out
{'AAPL': [100, 200, 300], 'MSFT': [50]}
{'AAPL': [100, 200, 300]}
```

`backup` did not get MSFT, because `dict(...)` made a new dictionary. It did get the 300, because the inner list is still shared. That is called a shallow copy. `copy.deepcopy` copies everything, and many bugs disappear if you build new values and never edit shared ones.

## Dictionaries

```py run
position = {}
for symbol, qty in [("AAPL", 100), ("MSFT", 50), ("AAPL", -40)]:
    position[symbol] = position.get(symbol, 0) + qty

print(position)
print("XOM" in position, position.get("XOM"), position.get("XOM", 0))

for symbol, qty in position.items():
    print(symbol, qty)
```
```out
{'AAPL': 60, 'MSFT': 50}
False None 0
AAPL 60
MSFT 50
```

`position["XOM"]` raises `KeyError` when the key is missing. `get` returns a default. Use the first when a missing key is a mistake, and the second when it is normal. Dictionaries remember the order in which keys were added.

Two helpers from `collections` cover most grouping work:

```py run
from collections import Counter, defaultdict

fills = [("AAPL", 60), ("XOM", 120), ("AAPL", 40)]

by_symbol = defaultdict(list)
for symbol, qty in fills:
    by_symbol[symbol].append(qty)
print(dict(by_symbol))

print(Counter(symbol for symbol, _ in fills).most_common(1))
```
```out
{'AAPL': [60, 40], 'XOM': [120]}
[('AAPL', 2)]
```

A `defaultdict(list)` creates an empty list the first time a key is used. Be careful: only **looking** at a missing key also creates it.

## Sets

A set holds each value once and answers "is it in there?" at the same speed for ten items and for ten million.

```py run
ours = {"AAPL", "MSFT", "XOM"}
theirs = {"AAPL", "MSFT", "NVDA"}

print(sorted(ours & theirs))
print(sorted(ours - theirs))
print(sorted(ours ^ theirs))
```
```out
['AAPL', 'MSFT']
['XOM']
['NVDA', 'XOM']
```

`&` is in both, `-` is in the first only, `^` is in exactly one. Comparing what we hold with what the broker says we hold is set arithmetic, and desks do it every night.

Keys and set members must be hashable, which in practice means "cannot be changed": numbers, text, tuples of those. A list as a key raises `TypeError`.

## Never edit what you are walking through

```py run
orders = [("A1", 0), ("A2", 0), ("A3", 5)]
for order in orders:
    if order[1] == 0:
        orders.remove(order)
print(orders)
```
```out
[('A2', 0), ('A3', 5)]
```

A2 survived. Removing the first item moved everything one place to the left, and the loop stepped over it. Build a new list: `orders = [o for o in orders if o[1] != 0]`. Dictionaries at least complain when their size changes during a loop.

> "What is the difference between a list and a tuple?" is a common opener. A good answer goes past "tuples cannot be changed" and says what follows from that: a tuple can be a dictionary key, and nobody can edit it behind your back.

# Practice

## Net position per symbol
easy | 7 | dict, counting

Write `net_positions(trades)` where each trade is `(symbol, side, qty)` and side is `"BUY"` or `"SELL"`. Return a dictionary from symbol to net quantity. Leave out symbols that end flat.

```py starter
def net_positions(trades):
    ...
```
```py tests
net_positions([("AAPL", "BUY", 100), ("MSFT", "BUY", 50), ("AAPL", "SELL", 40)]) == {"AAPL": 60, "MSFT": 50}
net_positions([("XOM", "BUY", 10), ("XOM", "SELL", 10)]) == {}  # flat symbols are left out
net_positions([("XOM", "SELL", 10)]) == {"XOM": -10}
net_positions([]) == {}
```

### Question
Buys add to a symbol and sells take away. After all trades, report every symbol that is not at zero.

### Logic
1. Keep a dictionary of running totals. A symbol you have not seen counts as 0.
2. For each trade, add the quantity for a buy and subtract it for a sell.
3. At the end, build a new dictionary without the zeros.

Do not delete zeros inside the loop. A symbol can pass through zero and come back.

### Code
```py
def net_positions(trades):
    net = {}
    for symbol, side, qty in trades:
        net[symbol] = net.get(symbol, 0) + (qty if side == "BUY" else -qty)
    return {s: q for s, q in net.items() if q != 0}
```
"Keep a total per key" is probably the most used pattern in this whole course. In SQL it is `GROUP BY`.

## Who shares what
easy | 5 | copying, reading code
kind: trace

Type exactly what this prints.

```py trace
a = [1, 2]
b = a
c = a[:]
b.append(3)
c.append(4)
print(a)
print(c)
print(a is b, a == [1, 2, 3], a is c)
```
```out
[1, 2, 3]
[1, 2, 4]
True True False
```

### Question
Work out how many different lists exist, and which names point to which one.

### Logic
`b = a` makes a second name for the same list. `a[:]` is a slice of everything, which is a new list with the same items. So there are two lists: one called `a` and `b`, and one called `c`.

### Code
- `b.append(3)` changes the list that `a` also names: `[1, 2, 3]`.
- `c` is its own list: `[1, 2, 4]`.
- `is` asks "the same object?", `==` asks "the same content?". That gives `True True False`.

## Compare with the broker
medium | 11 | reconciliation, sets

Every evening you compare your positions with the broker's. Write `breaks(ours, theirs)` that takes two dictionaries from symbol to quantity and returns a list of `(symbol, our_qty, their_qty)` for every difference, sorted by symbol. A symbol missing on one side counts as 0 there.

```py starter
def breaks(ours, theirs):
    ...
```
```py tests
breaks({"AAPL": 100, "MSFT": 50}, {"AAPL": 100, "MSFT": 40}) == [("MSFT", 50, 40)]
breaks({"XOM": 10}, {"AAPL": 5}) == [("AAPL", 0, 5), ("XOM", 10, 0)]
breaks({"AAPL": 0}, {}) == []  # zero and missing mean the same
breaks({"AAPL": 1}, {"AAPL": 1}) == []
```

### Question
You need every symbol that either side knows about. For each one compare the two quantities, and report the ones that differ.

### Logic
1. Collect all symbols: the union of both sets of keys.
2. Sort them, because the answer has to be in symbol order.
3. For each symbol look up both sides with a default of 0.
4. Keep the ones where the two numbers differ.

Looping over `ours` alone is the classic mistake. It misses positions the broker has and you do not, and those are the dangerous ones.

### Code
```py
def breaks(ours, theirs):
    out = []
    for symbol in sorted(ours.keys() | theirs.keys()):
        a, b = ours.get(symbol, 0), theirs.get(symbol, 0)
        if a != b:
            out.append((symbol, a, b))
    return out
```
The keys of a dictionary behave like a set, so `|` works on them directly.

## The most active symbols
medium | 9 | sorting, keys

Write `most_active(trades, n)` where each trade is `(symbol, qty)`. Return the `n` symbols with the highest total quantity as a list of `(symbol, total)`, largest first. Symbols with equal totals go in alphabetical order.

```py starter
def most_active(trades, n):
    ...
```
```py tests
most_active([("AAPL", 60), ("XOM", 120), ("AAPL", 40), ("JPM", 100)], 2) == [("XOM", 120), ("AAPL", 100)]
most_active([("B", 5), ("A", 5), ("C", 9)], 3) == [("C", 9), ("A", 5), ("B", 5)]
most_active([("A", 1)], 5) == [("A", 1)]  # fewer symbols than asked for
most_active([], 3) == []
```

### Question
Add up the quantity per symbol, rank the symbols and return the first few. In the first check AAPL and JPM both reach 100, and A comes before J.

### Logic
1. Total per symbol, with a dictionary.
2. Sort the pairs by total going down and by symbol going up. You cannot use `reverse=True`, because it would flip the symbols too. Sort by the key `(-total, symbol)`.
3. Slice off the first `n`. A slice is happy when there are fewer.

### Code
```py
from collections import defaultdict

def most_active(trades, n):
    totals = defaultdict(int)
    for symbol, qty in trades:
        totals[symbol] += qty
    return sorted(totals.items(), key=lambda kv: (-kv[1], kv[0]))[:n]
```
`Counter.most_common(n)` looks tempting, but it breaks ties by which symbol came first in the data. When the question fixes the order of ties, sort yourself.

## The cancel that missed one
medium | 8 | loops, debugging
kind: bug

At the close this function removes all orders of one trader from the book. Now and then an order survives. Click the line that is wrong, then fix the function. It should return the list of remaining orders.

```py buggy
def cancel_all(orders, trader):
    """orders is a list of (order_id, trader)."""
    for order in orders:
        if order[1] == trader:
            orders.remove(order)  #!bug
    return orders
```
```py tests
cancel_all([(1, "Ben"), (2, "Ben"), (3, "Asha")], "Ben") == [(3, "Asha")]  # two in a row
cancel_all([(1, "Asha")], "Ben") == [(1, "Asha")]
cancel_all([(1, "Ben")], "Ben") == []
book = [(1, "Ben"), (2, "Asha")]
rest = cancel_all(book, "Ben")
len(book) == 2  # the caller's list is left alone
```

### Question
It works when Ben's orders are far apart and fails when two of them are neighbours. What does the loop do after it removes something?

### Logic
A `for` loop over a list keeps a position. After removing the item at position 0, the next item slides into position 0 while the loop moves on to position 1. The neighbour is never looked at. Build a new list with what stays, which also leaves the caller's list alone.

### Code
```py
def cancel_all(orders, trader):
    """orders is a list of (order_id, trader)."""
    return [order for order in orders if order[1] != trader]
```
It is also faster. `remove` searches from the start every time, so the first version slows down with the square of the list length.

## Order status from its fills
hard | 15 | grouping, state

Write `order_status(orders, fills)`. `orders` is a list of `(order_id, qty)` and `fills` a list of `(order_id, qty)`. Return a dictionary from order id to `"NEW"`, `"PARTIAL"` or `"FILLED"`. An order filled for more than its size is `"OVERFILL"`. A fill for an unknown order must raise `ValueError`.

```py starter
def order_status(orders, fills):
    ...
```
```py tests
order_status([(1, 100), (2, 50), (3, 10)], [(1, 60), (1, 40), (2, 20)]) == {1: "FILLED", 2: "PARTIAL", 3: "NEW"}
order_status([(1, 100)], [(1, 60), (1, 60)]) == {1: "OVERFILL"}
order_status([(7, 5)], []) == {7: "NEW"}
raises(ValueError, lambda: order_status([(1, 100)], [(9, 10)]))  # nobody sent order 9
order_status([], []) == {}
```

### Question
An order can fill in several pieces. Add up its pieces and compare the total with the size of the order.

### Logic
1. Start a total of 0 for every known order.
2. Walk through the fills. If the id is not known, raise an error: somebody traded something you did not send.
3. Add the quantity to the total of its order.
4. For each order compare total and size: 0 is new, below is partial, equal is filled, above is an overfill.

### Code
```py
def order_status(orders, fills):
    filled = {order_id: 0 for order_id, _ in orders}
    for order_id, qty in fills:
        if order_id not in filled:
            raise ValueError(f"fill for unknown order {order_id}")
        filled[order_id] += qty

    def status(done, size):
        if done == 0:
            return "NEW"
        if done < size:
            return "PARTIAL"
        return "FILLED" if done == size else "OVERFILL"

    return {order_id: status(filled[order_id], size) for order_id, size in orders}
```
Two passes, one over the fills and one over the orders. The slow version loops over all fills for each order, which is fine for 20 orders and hopeless for 200,000.
