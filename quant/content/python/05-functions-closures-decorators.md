---
title: Functions, closures and decorators
about: Pass behaviour around, remember state, and wrap code you did not write
minutes: 35
---
In Python a function is a value like any other. You can put it in a list, pass it to another function and return it. Trading code uses this all the time: risk rules in a list, a signal passed to a backtest, a retry wrapped around a network call.

## Functions as values

```py run
def notional_ok(order):
    return order["qty"] * order["price"] <= 100_000

def qty_ok(order):
    return 0 < order["qty"] <= 10_000

rules = [qty_ok, notional_ok]
order = {"qty": 900, "price": 190.25}

for rule in rules:
    print(rule.__name__, rule(order))
```
```out
qty_ok True
notional_ok False
```

Note `qty_ok` without brackets. With brackets you call it, without them you hand it over.

`lambda` writes a small function in place: `key=lambda f: f[1]`. If it needs a name or more than one expression, use `def`.

## Arguments that vary

```py run
def log_order(symbol, *fills, side="BUY", **extra):
    print(symbol, side, sum(fills), extra)

log_order("AAPL", 60, 40, side="SELL", desk="EQ")

args = {"side": "BUY", "venue": "N"}
log_order("MSFT", *[10, 20], **args)
```
```out
AAPL SELL 100 {'desk': 'EQ'}
MSFT BUY 30 {'venue': 'N'}
```

`*fills` collects extra positional arguments into a tuple and `**extra` collects named ones into a dictionary. In a call, the stars do the opposite and spread a container out.

## Closures remember

A function made inside another function keeps access to the outer variables, even after the outer one has returned. That gives you a small object with one method.

```py run
def make_vwap():
    value = volume = 0

    def add(price, qty):
        nonlocal value, volume
        value += price * qty
        volume += qty
        return value / volume

    return add

aapl, msft = make_vwap(), make_vwap()
print(aapl(190.0, 100), aapl(191.0, 300))
print(msft(412.0, 10))
```
```out
190.0 190.75
412.0
```

`nonlocal` says "change the outer variable, do not create a new one". Each call of `make_vwap` has its own pair of totals.

## The late binding trap

A closure remembers the **variable**, not the value it had at the time.

```py run
rules = []
for limit in [100, 200, 300]:
    rules.append(lambda qty: qty <= limit)
print([r(150) for r in rules])

rules = []
for limit in [100, 200, 300]:
    rules.append(lambda qty, limit=limit: qty <= limit)
print([r(150) for r in rules])
```
```out
[True, True, True]
[False, True, True]
```

In the first list all three functions look at the same `limit`, which is 300 by the time they run. The default argument in the second list takes a copy when the function is made. `functools.partial(check, limit)` does the same job more openly.

## Decorators

A decorator takes a function and returns a function to use in its place. `@timed` above a `def` is short for `price = timed(price)`.

```py run
import functools

def logged(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        result = fn(*args, **kwargs)
        print(f"{fn.__name__}{args} -> {result}")
        return result
    return wrapper

@logged
def notional(qty, price):
    """Quantity times price."""
    return qty * price

total = notional(100, 190.25)
print(notional.__name__, "|", notional.__doc__)
```
```out
notional(100, 190.25) -> 19025.0
notional | Quantity times price.
```

`functools.wraps` copies the name and the docstring to the wrapper. Without it every decorated function is called "wrapper" in your logs.

A decorator with settings needs one more layer: a function that takes the settings and returns the decorator. You will write one in the practice.

## Remembering results

`functools.lru_cache` stores results by argument. It suits pure functions, meaning functions whose result depends on nothing but the arguments.

```py run
import functools

calls = 0

@functools.lru_cache(maxsize=None)
def discount(days, rate):
    global calls
    calls += 1
    return 1 / (1 + rate) ** (days / 365)

for _ in range(1000):
    discount(90, 0.04)
print(calls, round(discount(90, 0.04), 6))
```
```out
1 0.990376
```

Never put it on something that reads a price or a clock. The first answer would stay for the rest of the day.

> Typical interview request: "Write a decorator that retries a function three times." They look for `wraps`, for the original error coming through at the end, and for catching only the errors you were told to catch.

# Practice

## The first rule that fails
easy | 7 | functions as values

Write `first_failure(order, rules)`. `rules` is a list of functions that take the order and return `True` when it is fine. Return the name of the first rule that does not pass, or `None` when all pass. Rules after a failure must not run.

```py starter
def first_failure(order, rules):
    ...
```
```py tests
def has_qty(o): return o["qty"] > 0
def small(o): return o["qty"] * o["price"] < 1000
def explode(o): raise RuntimeError("this rule must not run")
first_failure({"qty": 5, "price": 10}, [has_qty, small]) == None
first_failure({"qty": 500, "price": 10}, [has_qty, small]) == "small"
first_failure({"qty": 0, "price": 10}, [has_qty, explode]) == "has_qty"  # stops at the first failure
first_failure({"qty": 5, "price": 10}, []) == None
```

### Question
You receive functions in a list. Call them one after another with the order. When one says `False`, answer with its name and stop.

### Logic
1. Loop over the rules.
2. Call each one with the order.
3. If the result is false, return the name of the rule. `return` leaves the function, so later rules never run.
4. After the loop everything has passed. Return `None`.

### Code
```py
def first_failure(order, rules):
    for rule in rules:
        if not rule(order):
            return rule.__name__
    return None
```
Order matters here. Put cheap checks and checks that protect later ones first. A price check should not run before you know there is a price.

## What the loop captured
easy | 5 | closures, reading code
kind: trace

Type exactly what this prints.

```py trace
fns = []
for n in [1, 2, 3]:
    fns.append(lambda x: x * n)
print([f(10) for f in fns])

fns = [lambda x, n=n: x * n for n in [1, 2, 3]]
print([f(10) for f in fns])
```
```out
[30, 30, 30]
[10, 20, 30]
```

### Question
Both parts create three functions in a loop. Which value of `n` does each function see when it is called?

### Logic
The functions in the first part look up `n` when they **run**, and the loop has finished by then, so `n` is 3 for all of them. In the second part `n=n` is a default value, and defaults are fixed when the function is **created**.

### Code
- First line: every function multiplies by 3, so `[30, 30, 30]`.
- Second line: `[10, 20, 30]`.

You will meet this bug when you register callbacks in a loop, for example one per symbol. All of them end up acting on the last symbol.

## A moving average that remembers
medium | 10 | closures, state

An exponential moving average gives recent prices more weight: `new = alpha * price + (1 - alpha) * old`. The first price is the first average. Write `make_ema(alpha)` that returns a function. Each call of that function takes a price and returns the updated average.

```py starter
def make_ema(alpha):
    ...
```
```py tests
ema = make_ema(0.5)
ema(100.0) == 100.0  # the first price starts the average
ema(110.0) == 105.0
ema(105.0) == 105.0
other = make_ema(0.1)
other(0.0) == 0.0
other(10.0) == 1.0  # a first price of zero counts as a price
ema(95.0) == 100.0  # the two averages do not share state
```

### Question
`make_ema(0.5)` gives you a small machine. You feed it prices, and it tells you the average so far. Two machines must not disturb each other.

### Logic
1. In the outer function keep the current average, starting with `None` for "nothing yet".
2. In the inner function, declare that variable `nonlocal`, because you will change it.
3. If it is `None`, the price becomes the average. Otherwise apply the formula.
4. Return the new average from the inner function, and the inner function from the outer one.

Test with `is None`. A first price of 0.0 would fail a plain truth test.

### Code
```py
def make_ema(alpha):
    average = None

    def update(price):
        nonlocal average
        average = price if average is None else alpha * price + (1 - alpha) * average
        return average

    return update
```
A class with an `update` method does the same and is easier to inspect and save to disk. Use a closure for something this small and a class once you need more than one operation.

## Count the calls
medium | 10 | decorators

Write a decorator `counted`. The decorated function works as before and has an attribute `calls` with the number of times it was called. Calls that raise an error count too. The name of the function must survive.

```py starter
def counted(fn):
    ...
```
```py tests
@counted
def price(symbol, *, venue="N"):
    if symbol == "?": raise ValueError("unknown symbol")
    return f"{symbol}@{venue}"
price.calls == 0
price("AAPL") == "AAPL@N"
price("MSFT", venue="Q") == "MSFT@Q"
price.calls == 2
raises(ValueError, lambda: price("?"))
price.calls == 3  # a failed call is still a call
price.__name__ == "price"
```

### Question
After `@counted`, `price` should behave exactly as it did, whatever arguments it takes. On the side it keeps a number you can read as `price.calls`.

### Logic
1. Write a wrapper that accepts any arguments, with `*args` and `**kwargs`.
2. Add one to the counter **before** calling the real function, so an error cannot skip it.
3. Return what the real function returns.
4. Functions can carry attributes. Set `wrapper.calls = 0` once, after defining the wrapper.
5. Keep name and docstring with `functools.wraps`.

### Code
```py
import functools

def counted(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        wrapper.calls += 1
        return fn(*args, **kwargs)
    wrapper.calls = 0
    return wrapper
```
The two things people forget are `return` in the wrapper, which turns every result into `None`, and `wraps`.

## The cache that gets edited
medium | 9 | caching, debugging
kind: bug

`universe` loads the tradable symbols and caches them, because loading is slow. After one strategy removes a symbol from its own list, every other strategy is missing that symbol too. Click the line that causes it, then fix the code. `universe` must still load only once.

```py buggy
import functools

loads = []

@functools.lru_cache
def universe(index):
    loads.append(index)
    return ["AAPL", "MSFT", "XOM"]  #!bug

def tradable(index, banned):
    symbols = universe(index)
    for s in banned:
        if s in symbols:
            symbols.remove(s)
    return list(symbols)
```
```py tests
tradable("US", ["XOM"]) == ["AAPL", "MSFT"]
tradable("US", []) == ["AAPL", "MSFT", "XOM"]  # the first caller must not affect the second
tradable("US", ["AAPL"]) == ["MSFT", "XOM"]
len(loads) == 1
```

### Question
The first call gives the right answer. The second one, with nothing banned, gets the wrong one. What do the two calls share?

### Logic
The cache stores the list object itself and hands the **same** list to every caller. `symbols.remove` edits the cached list, so the damage stays. Cached values must not be changeable. Return a tuple, and let each caller build its own list.

### Code
```py
import functools

loads = []

@functools.lru_cache
def universe(index):
    loads.append(index)
    return ("AAPL", "MSFT", "XOM")

def tradable(index, banned):
    return [s for s in universe(index) if s not in banned]
```
Copying inside `tradable` would also pass the checks, but the next function that uses `universe` could make the same mistake. A tuple makes it impossible.

## Retry, but only the right errors
hard | 16 | decorators, errors, interview

Write `retry(times, on)`, a decorator with settings. The function is tried up to `times` times. When it raises an error of type `on`, try again. After the last try let the error through. Any other error passes at once.

```py starter
def retry(times, on):
    ...
```
```py tests
log = []
@retry(3, ConnectionError)
def flaky(ok_on):
    log.append(1)
    if len(log) < ok_on: raise ConnectionError("lost")
    return "filled"
flaky(3) == "filled"
len(log) == 3
log.clear()
raises(ConnectionError, lambda: flaky(9))  # still failing after three tries
len(log) == 3
tries = []
@retry(5, ConnectionError)
def broken():
    tries.append(1)
    raise ValueError("bad order")
raises(ValueError, broken)
len(tries) == 1  # a bad order does not get better by sending it again
flaky.__name__ == "flaky"
```

### Question
`@retry(3, ConnectionError)` means: call it, and if the connection drops, call it again, at most three times in total. A `ValueError` means the order itself is wrong, so trying again is pointless.

### Logic
There are three layers: `retry` takes the settings, the decorator takes the function, the wrapper takes the arguments.

In the wrapper:

1. Loop over the attempts 1 to `times`.
2. Call the function and return its result. A success ends the loop.
3. Catch `on` only. If this was the last attempt, raise it again with a bare `raise`, which keeps the original traceback.

### Code
```py
import functools

def retry(times, on):
    def decorate(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return fn(*args, **kwargs)
                except on:
                    if attempt == times:
                        raise
        return wrapper
    return decorate
```
Say this out loud in an interview: retrying a **new order** is dangerous. The first try may have reached the exchange before the connection dropped, and then you have two orders. Retry reads freely. Retry orders only with an id that lets the other side recognise the duplicate. The systems track comes back to this.
