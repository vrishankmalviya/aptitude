---
title: Classes and dataclasses
about: Keep data and the rules about it in one place
minutes: 40
---
A class bundles data with the functions that belong to it. Use one when some values always change together, such as a quantity and its average price. For everything else plain functions are fine.

## A class with a job

```py run
class Position:
    """Shares held in one symbol, and what they cost."""

    def __init__(self, symbol):
        self.symbol = symbol
        self.qty = 0
        self.cost = 0.0

    def buy(self, qty, price):
        self.qty += qty
        self.cost += qty * price

    @property
    def average(self):
        return self.cost / self.qty if self.qty else 0.0

    def __repr__(self):
        return f"Position({self.symbol!r}, qty={self.qty}, average={self.average:.2f})"

p = Position("AAPL")
p.buy(100, 190.0)
p.buy(100, 191.0)
print(p)
print(p.average)
```
```out
Position('AAPL', qty=200, average=190.50)
190.5
```

`__init__` runs when an object is made. `self` is the object itself. `@property` lets you read a computed value as if it were stored, so it can never be out of date. `__repr__` decides what you see in logs and in the debugger, and it is worth writing for every class.

## Dataclasses for plain records

Most classes are records. `@dataclass` writes `__init__`, `__repr__` and `__eq__` for you.

```py run
from dataclasses import dataclass, replace

@dataclass(frozen=True, slots=True)
class Fill:
    symbol: str
    qty: int
    price: float
    fee: float = 0.0

    def __post_init__(self):
        if self.qty == 0:
            raise ValueError("a fill needs a quantity")

    @property
    def notional(self):
        return self.qty * self.price

f = Fill("AAPL", 100, 190.25)
print(f)
print(f == Fill("AAPL", 100, 190.25), f.notional)
print(replace(f, price=190.30))
```
```out
Fill(symbol='AAPL', qty=100, price=190.25, fee=0.0)
True 19025.0
Fill(symbol='AAPL', qty=100, price=190.3, fee=0.0)
```

- `frozen=True` makes the object read-only. It can then be a dictionary key, and no other code can edit it behind your back. `replace` makes a changed copy.
- `slots=True` saves memory and turns a typing mistake such as `f.pirce = 5` into an error.
- `__post_init__` is the place for checks.

A list as a default needs `field(default_factory=list)`. Python refuses `fills: list = []` in a dataclass, because all objects would share it. In a normal class nothing stops you, as the next section shows.

## Shared by accident

A name set in the class body belongs to the class, and all objects share it.

```py run
class Strategy:
    trades = []            # one list for every strategy

    def __init__(self, name):
        self.name = name

a, b = Strategy("trend"), Strategy("carry")
a.trades.append("AAPL")
print(b.name, b.trades)
```
```out
carry ['AAPL']
```

Create anything that belongs to one object inside `__init__`.

## Enums for a fixed set of choices

```py run
from enum import Enum

class Side(Enum):
    BUY = 1
    SELL = -1

    @property
    def opposite(self):
        return Side(-self.value)

print(Side.BUY, Side.BUY.value, Side(-1), Side.BUY.opposite)
print(Side["SELL"] is Side.SELL)
```
```out
Side.BUY 1 Side.SELL Side.SELL
True
```

A typing mistake in the string `"BYU"` goes unnoticed until the wrong branch runs. `Side.BYU` fails immediately.

## Behave like a built-in

Special methods connect your class to the language: `__len__` for `len(x)`, `__getitem__` for `x[i]`, `__iter__` for loops, `__add__` for `+`, `__lt__` for sorting, `__enter__` and `__exit__` for `with`.

```py run
class Book:
    def __init__(self):
        self._levels = {}

    def __setitem__(self, price, size):
        if size == 0:
            self._levels.pop(price, None)
        else:
            self._levels[price] = size

    def __len__(self):
        return len(self._levels)

    def __iter__(self):
        return iter(sorted(self._levels.items(), reverse=True))

bids = Book()
bids[190.20] = 300
bids[190.25] = 100
bids[190.20] = 0
print(len(bids), list(bids))
```
```out
1 [(190.25, 100)]
```

A leading underscore, as in `_levels`, means "internal, please do not touch". Python does not enforce it.

## Prefer parts to parents

Inheritance says "is a". It gets messy fast when a base class grows. Giving an object the parts it needs is usually clearer, and a `Protocol` describes what a part must be able to do without forcing a family tree on anyone.

```py run
from typing import Protocol

class CostModel(Protocol):
    def cost(self, qty: int, price: float) -> float: ...

class Flat:
    def __init__(self, fee): self.fee = fee
    def cost(self, qty, price): return self.fee

class Bps:
    def __init__(self, bps): self.bps = bps
    def cost(self, qty, price): return abs(qty) * price * self.bps / 10_000

class Broker:
    def __init__(self, costs: CostModel): self.costs = costs
    def execute(self, qty, price): return qty * price + self.costs.cost(qty, price)

for model in [Flat(1.0), Bps(2.0)]:
    print(type(model).__name__, Broker(model).execute(100, 50.0))
```
```out
Flat 5001.0
Bps 5001.0
```

The broker works with any cost model, and a test can hand it a fake one.

> A design question you should expect: "Sketch the classes for a trading system." Start with the nouns that carry rules, such as order, position, book and risk limit. Say what each one guarantees. A long list of classes with no guarantees is the weak answer.

# Practice

## A fill as a dataclass
easy | 8 | dataclass, property

Write a frozen dataclass `Fill` with `symbol`, `side` (`"BUY"` or `"SELL"`), `qty` and `price`. The property `cash` is the money that enters the account: negative for a buy, positive for a sell. Creating a fill with another side, or with a quantity that is not above zero, raises `ValueError`.

```py starter
from dataclasses import dataclass

@dataclass
class Fill:
    symbol: str
```
```py tests
Fill("AAPL", "BUY", 100, 190.0).cash == -19000.0
Fill("AAPL", "SELL", 100, 190.0).cash == 19000.0
Fill("AAPL", "BUY", 1, 2.0) == Fill("AAPL", "BUY", 1, 2.0)
raises(ValueError, lambda: Fill("AAPL", "BYU", 1, 2.0))
raises(ValueError, lambda: Fill("AAPL", "BUY", 0, 2.0))
raises(Exception, lambda: setattr(Fill("AAPL", "BUY", 1, 2.0), "qty", 5))  # read-only
len({Fill("AAPL", "BUY", 1, 2.0), Fill("AAPL", "BUY", 1, 2.0)}) == 1
```

### Question
You need a read-only record with four fields, a computed cash amount, and a check that runs when it is made.

### Logic
1. Use `@dataclass(frozen=True)`. Frozen gives you read-only fields and also makes the object usable in a set.
2. Put the checks into `__post_init__`, which runs after the fields are filled.
3. Write `cash` as a property: quantity times price, with a minus for a buy.

### Code
```py
from dataclasses import dataclass

@dataclass(frozen=True)
class Fill:
    symbol: str
    side: str
    qty: int
    price: float

    def __post_init__(self):
        if self.side not in ("BUY", "SELL"):
            raise ValueError(f"unknown side {self.side!r}")
        if self.qty <= 0:
            raise ValueError(f"quantity must be positive, got {self.qty}")

    @property
    def cash(self):
        return self.qty * self.price * (-1 if self.side == "BUY" else 1)
```
If a bad object cannot be made, no later function has to check for one.

## Everyone gets my trades
medium | 7 | class attributes, debugging
kind: bug

Two strategies run side by side. Each should report only its own trades, yet both report all of them. Click the line that causes it, then fix the class.

```py buggy
class Strategy:
    trades = []  #!bug
    count = 0

    def __init__(self, name):
        self.name = name

    def trade(self, symbol):
        self.trades.append(symbol)
        self.count += 1
```
```py tests
a, b = Strategy("trend"), Strategy("carry")
a.trade("AAPL")
a.trade("MSFT")
b.trade("GLD")
a.trades == ["AAPL", "MSFT"]
b.trades == ["GLD"]
(a.count, b.count) == (2, 1)
```

### Question
Both `trades` and `count` are written in the class body. Only one of them goes wrong. Why?

### Logic
`self.trades.append(...)` finds the list on the class and edits it in place, so everybody sees the change. `self.count += 1` reads the class value and then **assigns** to the object, which creates a separate `count` for that object. Numbers survive this mistake and lists do not. Set both in `__init__` and there is nothing to remember.

### Code
```py
class Strategy:
    def __init__(self, name):
        self.name = name
        self.trades = []
        self.count = 0

    def trade(self, symbol):
        self.trades.append(symbol)
        self.count += 1
```
Class attributes are fine for constants, such as `MAX_QTY = 10_000`.

## Same or equal
medium | 6 | equality, reading code
kind: trace

Type exactly what this prints.

```py trace
from dataclasses import dataclass

class Plain:
    def __init__(self, x): self.x = x

@dataclass(frozen=True)
class Record:
    x: int

print(Plain(1) == Plain(1))
print(Record(1) == Record(1), Record(1) is Record(1))
print(len({Plain(1), Plain(1)}), len({Record(1), Record(1)}))
```
```out
False
True False
2 1
```

### Question
Both classes hold one number. What does "equal" mean for each of them, and what does a set do with that?

### Logic
A normal class has no `__eq__`, so Python falls back to "is it the same object?". A dataclass compares the fields. A frozen dataclass also gets a hash made from its fields, so a set treats two equal records as one.

### Code
- `Plain(1) == Plain(1)` is `False`: two different objects.
- `Record(1) == Record(1)` is `True`, and `is` is `False`.
- The first set keeps both, the second keeps one: `2 1`.

A dataclass that is **not** frozen cannot go into a set at all. Python refuses, because its value could change after it was filed away.

## Unrealised profit
medium | 12 | classes, state

Write a class `Position` with the method `fill(qty, price)`, where a negative quantity is a sell, and the method `unrealised(price)`. It keeps the attributes `qty` and `average`. For this exercise fills only ever **increase** the position or reduce it towards zero, and never cross it. Reducing leaves the average alone. When flat, the average is 0.0.

```py starter
class Position:
    ...
```
```py tests
p = Position()
p.fill(100, 10.0)
p.fill(100, 12.0)
(p.qty, p.average) == (200, 11.0)
p.unrealised(12.5) == 300.0
p.fill(-150, 13.0)
(p.qty, p.average) == (50, 11.0)  # selling does not move the average
p.fill(-50, 13.0)
(p.qty, p.average) == (0, 0.0)
s = Position()
s.fill(-10, 20.0)
s.unrealised(18.0) == 20.0  # a short earns when the price falls
Position().unrealised(99.0) == 0.0
```

### Question
Buy 100 at 10 and 100 at 12: you hold 200 at an average of 11. At a price of 12.50 each share is 1.50 up, which makes 300.

### Logic
1. Start with quantity 0 and average 0.0.
2. If the fill goes the same way as the position, or the position is flat, the new average is the weighted mean of old and new.
3. Otherwise the fill reduces. Leave the average alone.
4. Add the quantity. If it is now 0, reset the average.
5. Unrealised profit is `(price - average) * qty`. For a short the quantity is negative, and the formula is right without a special case.

### Code
```py
class Position:
    def __init__(self):
        self.qty = 0
        self.average = 0.0

    def fill(self, qty, price):
        if self.qty * qty >= 0:
            self.average = (self.qty * self.average + qty * price) / (self.qty + qty)
        self.qty += qty
        if self.qty == 0:
            self.average = 0.0

    def unrealised(self, price):
        return (price - self.average) * self.qty
```
`self.qty * qty >= 0` is true when both have the same sign or the position is flat. Letting the sign of the quantity do the work removes most of the long and short branches from this kind of code.

## Prices that count ticks
medium | 12 | operators, ordering

Write a class `Ticks` that holds a whole number of ticks, given as `Ticks(n)`. It supports `+` and `-` with another `Ticks`, all comparisons, sorting, use as a dictionary key, and `float(t)` with a tick size of 0.05. Adding a plain number must raise `TypeError`.

```py starter
class Ticks:
    ...
```
```py tests
float(Ticks(3801)) == 190.05
Ticks(3801) - Ticks(3800) == Ticks(1)
Ticks(5) + Ticks(2) == Ticks(7)
sorted([Ticks(3), Ticks(1), Ticks(2)]) == [Ticks(1), Ticks(2), Ticks(3)]
Ticks(2) <= Ticks(2) and Ticks(3) > Ticks(2)
{Ticks(4): "bid"}[Ticks(4)] == "bid"
raises(TypeError, lambda: Ticks(5) + 0.05)  # mixing units is a mistake
```

### Question
The class stops people from adding dollars to ticks. Two `Ticks` can be added, compared and sorted. A `Ticks` and a float cannot be added.

### Logic
1. A frozen dataclass with `order=True` gives you equality, all comparisons and a hash for free.
2. In `__add__` and `__sub__`, check the type of the other side. If it is not `Ticks`, return `NotImplemented`. Python then raises the `TypeError` with a good message.
3. `__float__` multiplies by the tick size. Round away the float dust.

### Code
```py
from dataclasses import dataclass

@dataclass(frozen=True, order=True)
class Ticks:
    n: int

    def __add__(self, other):
        return Ticks(self.n + other.n) if isinstance(other, Ticks) else NotImplemented

    def __sub__(self, other):
        return Ticks(self.n - other.n) if isinstance(other, Ticks) else NotImplemented

    def __float__(self):
        return round(self.n * 0.05, 2)
```
Return `NotImplemented`, not `raise NotImplementedError`. The first tells Python to try the other operand and then give up properly.

## A ring buffer with a running mean
hard | 18 | classes, memory, interview
avoid: deque

Write `Ring(size)`, a buffer that keeps the last `size` numbers. It has `append(x)`, `len(r)`, `r[i]` with `r[0]` the oldest and `r[-1]` the newest, and `mean()` in constant time, which means without looping. A position outside the contents raises `IndexError`, and the mean of an empty ring raises `ValueError`. Store the numbers in one list of fixed length. Do not use `deque`.

```py starter
class Ring:
    def __init__(self, size):
        ...
```
```py tests
r = Ring(3)
raises(ValueError, r.mean)
r.append(10)
r.append(20)
(len(r), r[0], r[-1], r.mean()) == (2, 10, 20, 15.0)
r.append(30)
r.append(40)
(len(r), r[0], r[1], r[2], r[-1]) == (3, 20, 30, 40, 40)  # 10 has dropped out
r.mean() == 30.0
raises(IndexError, lambda: r[3])
raises(IndexError, lambda: r[-4])
[x for x in r] == [20, 30, 40]
big = Ring(200000)
for i in range(300000): big.append(i)
within(0.5, lambda: [big.mean() for _ in range(2000)])  # a mean that loops is far too slow
```

### Question
Think of a clock with three slots. Each new number goes into the next slot and overwrites the oldest one. From outside it still has to look like a list in time order.

### Logic
1. Keep a list with `size` slots, the number of filled slots, the slot to write next, and the sum of what is stored.
2. On `append`: if the ring is full, subtract the number you are about to overwrite from the sum. Write the new one, add it, and move the write position on by one, modulo `size`.
3. The oldest number sits at `(next - count) % size`. Item `i` is `i` slots after it, again modulo `size`.
4. For negative positions add the count first. Then check the range.
5. The mean is the sum divided by the count.

### Code
```py
class Ring:
    def __init__(self, size):
        self._data = [0] * size
        self._next = self._count = 0
        self._sum = 0

    def append(self, x):
        if self._count == len(self._data):
            self._sum -= self._data[self._next]
        else:
            self._count += 1
        self._data[self._next] = x
        self._sum += x
        self._next = (self._next + 1) % len(self._data)

    def __len__(self):
        return self._count

    def __getitem__(self, i):
        if i < 0:
            i += self._count
        if not 0 <= i < self._count:
            raise IndexError(i)
        return self._data[(self._next - self._count + i) % len(self._data)]

    def mean(self):
        if not self._count:
            raise ValueError("the ring is empty")
        return self._sum / self._count
```
With floats, adding and subtracting for hours leaves a small error in the sum. Real systems recompute it from the buffer now and then. A loop over the object works without `__iter__`, because Python calls `r[0]`, `r[1]` and so on until `IndexError`.
