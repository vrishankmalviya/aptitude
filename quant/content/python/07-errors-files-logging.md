---
title: Errors, files and logging
about: Decide what happens when things go wrong, before they do
minutes: 35
---
Feeds drop, files arrive half written and disks fill up. Code that only works on good days is not finished. This module is about failing in a way that somebody can notice and repair.

## Raising and catching

```py run
def notional(qty, price):
    if price is None:
        raise ValueError("no price")
    return qty * price

for args in [(10, 190.25), (10, None), ("10", 190.25)]:
    try:
        value = notional(*args)
    except ValueError as e:
        print("skipped:", e)
    except TypeError as e:
        print("wrong type:", e)
    else:
        print("value", value)
    finally:
        print("done with", args)
```
```out
value 1902.5
done with (10, 190.25)
skipped: no price
done with (10, None)
wrong type: can't multiply sequence by non-int of type 'float'
done with ('10', 190.25)
```

- `else` runs when nothing went wrong. Keep the `try` part as small as possible and put the rest there.
- `finally` always runs, error or not. It is for cleaning up.

Catch only what you can handle. `except Exception: pass` hides typing mistakes, missing columns and broken connections, and the report comes out wrong without a trace.

## Your own error types

Make a type when the caller needs to react to **this** problem and not to others.

```py run
class StalePrice(Exception):
    def __init__(self, symbol, age):
        super().__init__(f"{symbol} price is {age:.0f} s old")
        self.symbol = symbol
        self.age = age

try:
    raise StalePrice("AAPL", 42)
except StalePrice as e:
    print(e, "->", e.symbol)
```
```out
AAPL price is 42 s old -> AAPL
```

When you turn one error into another, write `raise ... from e`. The log then shows both, and nobody has to guess the cause.

```py run fails
def load(row):
    try:
        return float(row["price"])
    except KeyError as e:
        raise RuntimeError("the vendor file has no price column") from e

load({"px": "190.25"})
```
```out
Traceback (most recent call last):
  File "your code", line 7, in <module>
    load({"px": "190.25"})
    ~~~~^^^^^^^^^^^^^^^^^^
  File "your code", line 5, in load
    raise RuntimeError("the vendor file has no price column") from e
RuntimeError: the vendor file has no price column
```

## with: clean up no matter what

`with` guarantees that a file is closed, a lock released or a transaction ended, however the block is left.

```py run
from pathlib import Path

path = Path("trades.csv")
with path.open("w", encoding="utf-8") as f:
    f.write("symbol,qty\nAAPL,100\nMSFT,50\n")

with path.open(encoding="utf-8") as f:
    header = next(f).strip()
    for line in f:
        print(header, "|", line.strip())
```
```out
symbol,qty | AAPL,100
symbol,qty | MSFT,50
```

Looping over the file reads one line at a time. The file system here lives in the memory of this page.

You can write your own with a generator: everything before `yield` is the start, everything after it is the end.

```py run
from contextlib import contextmanager

@contextmanager
def section(name):
    print("start", name)
    try:
        yield
    finally:
        print("end", name)

try:
    with section("load prices"):
        raise ValueError("bad row")
except ValueError as e:
    print("caught", e)
```
```out
start load prices
end load prices
caught bad row
```

Without the `try` and `finally` around the `yield`, an error in the block would skip the end part.

## Never leave half a file

If the program dies while writing `positions.json`, the next start reads half a file. Write to a temporary file next to it and rename at the end. On one file system the rename happens in a single step: readers see the old file or the new one, never a mix.

```py run
import json, os

def save(path, data):
    tmp = f"{path}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)

save("positions.json", {"AAPL": 100})
print(open("positions.json").read(), os.path.exists("positions.json.tmp"))
```
```out
{"AAPL": 100} False
```

`flush` hands the data to the operating system and `fsync` asks for it to reach the disk.

## Logging instead of print

A log line needs a time, a level and enough facts to act on. `print` has none of these and cannot be turned down.

```py run
import logging, sys

logging.basicConfig(stream=sys.stdout, level=logging.INFO, format="%(levelname)s %(name)s: %(message)s", force=True)
log = logging.getLogger("feed")

log.debug("tick %s", 190.25)
log.info("connected to %s", "NYSE")
log.warning("gap in sequence: expected %d, got %d", 101, 105)
try:
    1 / 0
except ZeroDivisionError:
    log.exception("could not price AAPL")
```
```out
INFO feed: connected to NYSE
WARNING feed: gap in sequence: expected 101, got 105
ERROR feed: could not price AAPL
Traceback (most recent call last):
  File "your code", line 10, in <module>
    1 / 0
    ~~^~~
ZeroDivisionError: division by zero
```

| Level | Use it for |
|---|---|
| `DEBUG` | details you switch on while hunting a bug |
| `INFO` | normal milestones: started, connected, 1,204 rows loaded |
| `WARNING` | odd, but handled |
| `ERROR` | something was not done, and a person should know |

Pass values as arguments and leave the `%` formatting to the logger, so a disabled message costs next to nothing. `log.exception` adds the traceback and belongs inside an `except` block.

> When an interviewer shows you code with `except Exception` and asks for a review, talk about what gets hidden, what the caller now believes, and how you would find out in production.

# Practice

## Keep the good rows
easy | 8 | exceptions

Write `load_prices(rows)` for rows such as `"AAPL,190.25"`. Return `(prices, bad)`: a dictionary from symbol to float, and a list with the line numbers (from 1) that could not be read.

```py starter
def load_prices(rows):
    ...
```
```py tests
load_prices(["AAPL,190.25", "MSFT,412"]) == ({"AAPL": 190.25, "MSFT": 412.0}, [])
load_prices(["AAPL,190.25", "MSFT", "XOM,abc", "JPM,201.3"]) == ({"AAPL": 190.25, "JPM": 201.3}, [2, 3])
load_prices([]) == ({}, [])
load_prices(["A,1,2"]) == ({}, [1])  # too many fields
```

### Question
One bad row should not stop the rest. The caller still has to learn which rows were bad.

### Logic
1. Number the rows from 1 with `enumerate`.
2. For each row try to split it into exactly two parts and convert the second.
3. Both unpacking the wrong number of parts and converting bad text raise `ValueError`. Catch that one type and note the line number.
4. Store good rows after the `try`, in the `else` part.

### Code
```py
def load_prices(rows):
    prices, bad = {}, []
    for number, row in enumerate(rows, start=1):
        try:
            symbol, text = row.split(",")
            price = float(text)
        except ValueError:
            bad.append(number)
        else:
            prices[symbol] = price
    return prices, bad
```
A caller can now decide: three bad rows out of 5,000 is a warning, 2,000 is a reason to stop. Never make that decision silently inside the loader.

## In which order
easy | 5 | try and finally, reading code
kind: trace

Type exactly what this prints.

```py trace
def f(x):
    try:
        print("try")
        return 10 / x
    except ZeroDivisionError:
        print("except")
        return 0
    else:
        print("else")
    finally:
        print("finally")

print(f(5))
print(f(0))
```
```out
try
finally
2.0
try
except
finally
0
```

### Question
The function is called twice, once without and once with an error. Watch where it returns, and what still runs after that.

### Logic
`return` inside `try` does not leave at once. The `finally` part runs first. The `else` part only runs when the `try` part finishes **without** returning, so it never prints here.

### Code
- `f(5)`: prints `try`, then `finally`, and then the result `2.0`.
- `f(0)`: prints `try`, `except`, `finally`, and then `0`.

Do not `return` from a `finally` block. It would replace the result and swallow any error. Python 3.14 warns about it.

## The risk report that said zero
medium | 8 | exceptions, debugging
kind: bug

The report adds up the exposure of all positions. One morning a price was missing and the report showed a smaller number without any warning. Click the line that hides the problem. Then fix the function so that a missing price raises `KeyError`.

```py buggy
def exposure(positions, prices):
    total = 0.0
    for symbol, qty in positions.items():
        try:
            total += abs(qty) * prices[symbol]
        except Exception:  #!bug
            continue
    return total
```
```py tests
exposure({"AAPL": 10, "XOM": -5}, {"AAPL": 100.0, "XOM": 50.0}) == 1250.0
raises(KeyError, lambda: exposure({"AAPL": 10, "XOM": -5}, {"AAPL": 100.0}))
raises(TypeError, lambda: exposure({"AAPL": 10}, {"AAPL": None}))
exposure({}, {}) == 0.0
```

### Question
The function should return the true exposure or tell somebody that it cannot. Which line lets it do neither?

### Logic
`except Exception` catches every problem, and `continue` drops the position. The sum looks normal but one position is missing. A risk number that is too small is the worst kind of wrong. There is nothing useful this function can do about a missing price, so it should not catch the error.

### Code
```py
def exposure(positions, prices):
    return sum((abs(qty) * prices[symbol] for symbol, qty in positions.items()), 0.0)
```
If the desk wants a report even with gaps, return the gaps as well: `(total, missing_symbols)`. Then the reader can see that the number is incomplete.

## All or nothing
medium | 12 | context manager, rollback

Write a context manager `rollback(book)` for a dictionary. Changes made inside the block stay if the block finishes. If an error is raised, the dictionary goes back to its old content and the error passes through. It must stay the **same** dictionary object, because others hold it too.

```py starter
from contextlib import contextmanager

@contextmanager
def rollback(book):
    yield
```
```py tests
book = {"AAPL": 100}
alias = book
with rollback(book):
    book["MSFT"] = 50
book == {"AAPL": 100, "MSFT": 50}
def bad():
    with rollback(book):
        book["AAPL"] = 0
        del book["MSFT"]
        raise RuntimeError("limit check failed")
raises(RuntimeError, bad)
book == {"AAPL": 100, "MSFT": 50}
alias is book and alias["AAPL"] == 100  # everybody sees the restored content
```

### Question
It works like a transaction in a database. Either all changes inside the block count, or none of them.

### Logic
1. Before the block, save a copy of the content.
2. `yield` runs the block.
3. If the block raises, empty the dictionary, put the saved content back, and raise again.
4. Do not write `book = saved`. That only gives the local name a new object. `clear` and `update` change the one everybody shares.

### Code
```py
from contextlib import contextmanager

@contextmanager
def rollback(book):
    saved = dict(book)
    try:
        yield book
    except BaseException:
        book.clear()
        book.update(saved)
        raise
```
`except BaseException` is right here for once: it also covers Ctrl+C, and the error goes on afterwards. The copy is shallow, so values that are lists would need `copy.deepcopy`.

## Save it safely
medium | 10 | files, atomic writes

Write `save(path, data)` that stores `data` as JSON so that a reader sees either the complete old file or the complete new one. If `data` cannot be written as JSON, the old file must survive and no temporary file may be left behind.

```py starter
import json

def save(path, data):
    with open(path, "w") as f:
        json.dump(data, f)
```
```py tests
import json, os
_ = save("p.json", {"AAPL": 100})
json.load(open("p.json")) == {"AAPL": 100}
raises(TypeError, lambda: save("p.json", {"AAPL": {1, 2}}))  # a set is not JSON
json.load(open("p.json")) == {"AAPL": 100}  # the old file is intact
sorted(n for n in os.listdir(".") if n.startswith("p.json")) == ["p.json"]
_ = save("p.json", {"AAPL": 0})
json.load(open("p.json")) == {"AAPL": 0}
```

### Question
Opening a file with `"w"` empties it right away. If anything fails after that, the old data is gone. Find an order of steps in which the old file is only touched when the new one is complete.

### Logic
1. Write to a temporary file in the **same folder**. A rename across disks is a copy and not a single step.
2. If writing fails, delete the temporary file and let the error through.
3. If it works, replace the old file with `os.replace`.

### Code
```py
import json
import os

def save(path, data):
    tmp = f"{path}.tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.remove(tmp)
        raise
```
Turning the data into text first, with `json.dumps`, avoids the half-written file for bad data. It does not help when the power fails while writing. You want both.

## Read a file bigger than memory
hard | 14 | files, streaming
avoid: \.read\(, readlines

A file has a header line `time,symbol,price,qty` and then one trade per line, perhaps billions. Write `vwap_by_symbol(path)` that returns a dictionary from symbol to the volume-weighted average price. Skip blank lines. For any other line that cannot be read, raise `ValueError` with the line number in the message (the header is line 1). Do not load the whole file.

```py starter
def vwap_by_symbol(path):
    ...
```
```py tests
with open("t.csv", "w") as f: f.write("time,symbol,price,qty\n1,AAPL,190,100\n2,AAPL,192,300\n\n3,XOM,105,10\n")
vwap_by_symbol("t.csv") == {"AAPL": 191.5, "XOM": 105.0}
with open("bad.csv", "w") as f: f.write("time,symbol,price,qty\n1,AAPL,190,100\n2,AAPL,oops,300\n")
raises(ValueError, lambda: vwap_by_symbol("bad.csv"))
def message():
    try: vwap_by_symbol("bad.csv")
    except ValueError as e: return str(e)
"3" in message()  # says which line
with open("empty.csv", "w") as f: f.write("time,symbol,price,qty\n")
vwap_by_symbol("empty.csv") == {}
```

### Question
VWAP is total money divided by total shares. For AAPL that is (190 × 100 + 192 × 300) / 400 = 191.5.

### Logic
1. Open the file with `with` and loop over it line by line, counting from 1.
2. Skip the first line and blank lines.
3. For each symbol keep two running sums: price times quantity, and quantity.
4. Wrap only the conversion in `try`. On `ValueError`, raise a new one that names the line.
5. Divide at the end.

Memory depends on the number of symbols, not on the number of lines.

### Code
```py
def vwap_by_symbol(path):
    value, volume = {}, {}
    with open(path, encoding="utf-8") as f:
        for number, line in enumerate(f, start=1):
            if number == 1 or not line.strip():
                continue
            try:
                _, symbol, price, qty = line.strip().split(",")
                price, qty = float(price), int(qty)
            except ValueError as e:
                raise ValueError(f"{path}, line {number}: {line.strip()!r}") from e
            value[symbol] = value.get(symbol, 0.0) + price * qty
            volume[symbol] = volume.get(symbol, 0) + qty
    return {s: value[s] / volume[s] for s in value}
```
"Which line?" is the first question anybody will ask about a bad file. Two extra words in the message save an hour.
