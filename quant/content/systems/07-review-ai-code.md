---
title: Reviewing code from an AI
about: Read code that looks perfect, ask the right questions, and make it fail before the market does
minutes: 45
tables:
---
An AI writes code quickly, and the result looks good: clear names, comments, tests. Those used to be signs of careful work. Now they cost nothing. So the question changes from "is this written well?" to "in which case is this wrong?" This module trains that second question.

## It looks right

This function came with a comment and a passing test:

```py run
def max_drawdown(equity):
    """Largest loss from a peak, as a fraction of the peak."""
    peak = max(equity)
    trough = min(equity)
    return (peak - trough) / peak

print("the test:      ", max_drawdown([100, 120, 90, 110]))       # 0.25 is right
print("another input: ", round(max_drawdown([100, 80, 120, 130]), 3))
```
```out
the test:       0.25
another input:  0.385
```

The second answer should be 0.2, the fall from 100 to 80. The function takes the highest and the lowest point, whichever came first. Nothing in the text of the code looks wrong. You only find it if you ask: "What if the low comes **before** the high?"

## Read in this order

Do not start with line 1. Start with what goes in and what comes out.

1. **The input.** Sorted or not? Duplicates? Gaps? Which unit, currency, time zone?
2. **The edges.** Nothing, one element, two equal ones, a negative number, `NULL` or `NaN`.
3. **The limits.** Is it `<` or `<=`? Does the range include its end? What happens to the last page, the last row, the last day?
4. **The errors.** What happens to a failure: is it reported, or does it become a zero?
5. **What is shared.** Is something checked first and used later?
6. **The tests.** Would they notice if the code were wrong?

Say for each step which input would break the code. If you find none, go on.

## Ten mistakes that look good

| You see | The problem |
|---|---|
| `except Exception: return 0` | an error becomes a number |
| `.fillna(0)`, `.get(key, 0)`, `COALESCE(x, 0)` | missing is not zero |
| `MAX(price)` for "the last price" | the highest is not the latest |
| `pct_change()` over a table with many symbols | the first return of each symbol compares two companies |
| `range(total // size)` | the last page is lost |
| a mean, a maximum or a fit over **all** days | the past learns from the future |
| `datetime.now()` in a calculation | the result depends on when and where it runs |
| a query inside a loop | fast in the test, slow in the evening |
| a new id for every attempt | the order goes out twice |
| a call to a function that does not exist | it was guessed. Look it up |

## Tests that prove nothing

A test is only worth something if it can fail. You can measure that: break the code on purpose and see whether a test notices. This is called mutation testing.

```py run
source = """
def may_send(used, qty, limit):
    return used + qty <= limit
"""

def tests_pass(source):
    names = {}
    exec(source, names)
    may_send = names["may_send"]
    return may_send(0, 50, 100) and not may_send(200, 10, 100)

print("the original passes:", tests_pass(source))
for old, new in (("<=", "<"), ("+", "-"), ("<=", ">=")):
    broken = source.replace(old, new)
    print(f"{old} becomes {new}:", "nobody noticed" if tests_pass(broken) else "caught")
```
```out
the original passes: True
<= becomes <: nobody noticed
+ becomes -: nobody noticed
<= becomes >=: caught
```

Two of three wrong versions pass. What is missing are tests **at** the limit: exactly 100 is allowed, 101 is not. If the AI wrote both the code and the tests, look at the tests first. They often repeat the thought of the code, with the same mistake in it. And look at what was **removed**: a test that was "adapted" until it passed is a warning.

## Let a slow version argue with it

The strongest check needs no known answers. Write the same thing in the simplest way you can think of, as slowly as you like, and compare both on thousands of small random inputs:

```py run
import random

def max_drawdown(equity):
    return (max(equity) - min(equity)) / max(equity)

def slow(equity):
    """Try every pair of an earlier and a later day."""
    return max((a - b) / a for i, a in enumerate(equity) for b in equity[i:])

random.seed(1)
for attempt in range(1, 1001):
    equity = [random.randint(1, 9) for _ in range(random.randint(1, 4))]
    if abs(max_drawdown(equity) - slow(equity)) > 1e-12:
        print("attempt", attempt, "differs for", equity)
        print("fast:", round(max_drawdown(equity), 3), " slow:", round(slow(equity), 3))
        break
```
```out
attempt 1 differs for [2, 5]
fast: 0.6  slow: 0.0
```

Use **small** inputs with few different values. They hit equal numbers, empty places and turning points far more often than long random ones, and you can check the case that fails by hand.

## Ask for the assumptions

Before you read the code, let the author tell you what it relies on, human or not. Useful questions:

- "Which assumptions about the input does this make? List them."
- "For which input does it give a wrong result without an error?"
- "What did you not test?"
- "Which data does the value for day `t` use?"

Then turn each assumption into a check: a query that counts duplicates, an `assert` that the dates rise, a constraint in the table. An assumption that nobody checks is a bug that waits.

Ask for small changes, too. You can read 50 lines. Nobody really reads 800, and everybody says that it looks good.

## What never goes in alone

Some code a person must read line by line, however good the tests look:

- everything that sends, changes or cancels orders
- limits, and the switch that stops trading
- everything that deletes or overwrites data
- passwords, keys and permissions
- the calculation of money that is really paid

> You may be shown a page of code and asked what is wrong with it. Think aloud in the order from above, and name the input that breaks it **before** you name the fix. "If the list is empty, line 4 divides by zero" is a finding. "I would add more error handling" is not.

# Practice

## The last page is missing
easy | 5 | paging, off by one, debugging
kind: bug

The function loads all trades of a day, one page at a time. The test with 200 trades passes. In production trades are missing on most days. Click the wrong line, then fix the function.

```py buggy
def load_all(fetch, total, size=100):
    """fetch(page, size) returns the trades of one page. The first page is 0."""
    trades = []
    for page in range(total // size):  #!bug
        trades.extend(fetch(page, size))
    return trades
```
```py tests
def server(n):
    rows = list(range(n))
    return lambda page, size: rows[page * size:(page + 1) * size]
load_all(server(200), 200) == list(range(200))
load_all(server(250), 250) == list(range(250))
load_all(server(30), 30) == list(range(30))
load_all(server(0), 0) == []
load_all(server(201), 201, size=50) == list(range(201))
```

### Question
How many pages does the function load for 250 trades with 100 on a page? How many are there?

### Logic
`250 // 100` is 2, because `//` rounds down. The last 50 trades stand on a third page that nobody asks for. With exactly 200 it works, and so the test is green.

Round **up**: the number of pages is `(total + size - 1) // size`.

### Code
```py
def load_all(fetch, total, size=100):
    """fetch(page, size) returns the trades of one page. The first page is 0."""
    trades = []
    for page in range((total + size - 1) // size):
        trades.extend(fetch(page, size))
    return trades
```
One line at the end would have found it in the first week: `assert len(trades) == total`. When you load data, always compare the number of rows with what the source says.

## Always allowed
medium | 8 | unsigned, limits, debugging
kind: bug
lang: cpp

`allowed` says whether we may trade `qty` more. During the day the risk team can lower the limit, so `used` may already be **above** it. On such a day the function allowed everything. Click the wrong line, then fix the function for all possible inputs.

```cpp buggy
#include <cstdint>

bool allowed(std::uint32_t limit, std::uint32_t used, std::uint32_t qty) {
    return limit - used >= qty;  //!bug
}
```
```cpp tests
allowed(100, 40, 60) == true
allowed(100, 40, 61) == false
allowed(100, 100, 1) == false
allowed(100, 150, 1) == false  // the limit was lowered
allowed(100, 150, 4000000000) == false
allowed(4000000000, 3900000000, 100000000) == true
allowed(4000000000, 3900000000, 500000000) == false  // used + qty does not fit into 32 bits
```

### Question
What is 100 minus 150, if the type cannot hold a negative number?

### Logic
Unsigned numbers wrap around. 100 - 150 is not -50, it is 4,294,967,246. That is larger than any order, so everything is allowed.

The other obvious way, `used + qty <= limit`, has the same problem at the upper end: the sum can wrap and become small.

So first ask whether anything is left at all: `used <= limit`. Only then is the subtraction safe.

### Code
```cpp
#include <cstdint>

bool allowed(std::uint32_t limit, std::uint32_t used, std::uint32_t qty) {
    return used <= limit && qty <= limit - used;
}
```
Another good way is to calculate in `std::int64_t`, where all of these numbers and their sums fit. For quantities and money, prefer signed types: a negative number that is visible is better than a huge one that is believed.

## The latest price, or the highest
easy | 7 | GROUP BY, latest row, debugging
kind: bug
lang: sql
tables: prices

The query should show, for each symbol, the last trading day and the closing price **of that day**, sorted by symbol. The columns are `symbol`, `last_day` and `last_close`. The result looks plausible, but some prices never occurred on that day. Click the wrong line, then fix the query.

```sql buggy
SELECT symbol,
       MAX(trade_date) AS last_day,
       MAX(close_px) AS last_close  --!bug
FROM prices
GROUP BY symbol
ORDER BY symbol;
```

### Question
Each `MAX` is computed on its own. From which day does the largest close come?

### Logic
`MAX(close_px)` is the highest close of all days. It has nothing to do with the last day. If the price is at its high at the end, both agree by accident, and the mistake stays hidden.

You want a whole **row**: the one with the latest date. In Postgres `DISTINCT ON (symbol)` keeps the first row of each symbol in the order you give, so sort by date downwards. Everywhere you can number the rows with `ROW_NUMBER` and keep number 1.

### Code
```sql
SELECT DISTINCT ON (symbol)
       symbol,
       trade_date AS last_day,
       close_px AS last_close
FROM prices
ORDER BY symbol, trade_date DESC;
```
```sql alt
SELECT symbol, trade_date AS last_day, close_px AS last_close
FROM (
    SELECT symbol, trade_date, close_px,
           ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY trade_date DESC) AS nr
    FROM prices
) numbered
WHERE nr = 1
ORDER BY symbol;
```
Whenever you see two `MAX` or `MIN` side by side, ask whether both values must come from the same row.

## The jump between two companies
medium | 9 | pandas, groupby, debugging
kind: bug

`add_returns` gets a table with `symbol`, `day` and `close`, sorted by symbol and day, and adds the daily return. The strategy built on it earns a lot on very few days. Click the wrong line, then fix the function. The first day of each symbol has no return.

```py buggy
import pandas as pd

def add_returns(prices):
    """Adds a column "ret" with the return since the day before."""
    out = prices.copy()
    out["ret"] = out["close"].pct_change(fill_method=None)  #!bug
    return out
```
```py tests
import pandas as pd
p = pd.DataFrame({"symbol": ["A", "A", "A", "B", "B"], "day": [1, 2, 3, 1, 2], "close": [10.0, 11.0, 11.0, 400.0, 300.0]})
[None if pd.isna(x) else round(x, 6) for x in add_returns(p)["ret"]] == [None, 0.1, 0.0, None, -0.25]
list(add_returns(p).columns) == ["symbol", "day", "close", "ret"]
"ret" not in p.columns  # the input stays as it is
one = pd.DataFrame({"symbol": ["A", "B"], "day": [1, 1], "close": [10.0, 20.0]})
add_returns(one)["ret"].isna().all()
```

### Question
In the table, the row after the last day of A is the first day of B. What does `pct_change` compute there?

### Logic
`pct_change` compares each row with the row above it. It does not know what a symbol is. At the border it compares the first price of B (400) with the last price of A (11), a "return" of more than 3,500 percent.

Compute the change **within each symbol**: `groupby("symbol")` first, then `pct_change` on the closing prices. The first row of each group has nothing before it and becomes `NaN`, which is right.

### Code
```py
import pandas as pd

def add_returns(prices):
    """Adds a column "ret" with the return since the day before."""
    out = prices.copy()
    out["ret"] = out.groupby("symbol")["close"].pct_change(fill_method=None)
    return out
```
The same mistake hides in every calculation that looks at a neighbouring row: `shift`, `diff`, `rolling`, `cumsum`, and in SQL a window without `PARTITION BY symbol`. In a test, always use at least two symbols.

## Success, but nothing changed
medium | 9 | procedures, row counts, debugging
kind: bug
lang: tsql

The procedure sets a new limit for a desk. One day somebody typed `Rate` instead of `Rates`. The procedure reported success, and the desk traded with the old limit. Click the line that says something nobody has checked, then fix the procedure: if there is no such desk, it must fail with error 50010 and the text `No such desk.`

```tsql setup
CREATE TABLE desk_limits (desk varchar(20) NOT NULL PRIMARY KEY, max_qty int NOT NULL);
INSERT INTO desk_limits VALUES ('Equities', 1000), ('Rates', 400);
```
```tsql buggy
CREATE OR ALTER PROCEDURE dbo.set_limit
    @desk varchar(20),
    @max_qty int
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE desk_limits
    SET max_qty = @max_qty
    WHERE desk = @desk;
    PRINT 'limit changed';  --!bug
END;
```
```tsql verify
EXEC dbo.set_limit 'Rates', 250;
SELECT desk, max_qty FROM desk_limits ORDER BY desk;
BEGIN TRY
    EXEC dbo.set_limit 'Rate', 100;
    SELECT 'no error' AS result;
END TRY
BEGIN CATCH
    SELECT ERROR_NUMBER() AS result, ERROR_MESSAGE() AS message;
END CATCH;
SELECT desk, max_qty FROM desk_limits ORDER BY desk;
```

### Question
What does an `UPDATE` do if no row fits its `WHERE`? Is that an error for the database?

### Logic
An `UPDATE` that finds no row is not an error. It has changed zero rows, successfully. So the program must look at the number itself.

1. Directly after the `UPDATE`, read `@@ROWCOUNT`. Almost every other statement resets it.
2. If it is 0, raise an error with `THROW`.
3. Only then report success.

### Code
```tsql
CREATE OR ALTER PROCEDURE dbo.set_limit
    @desk varchar(20),
    @max_qty int
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE desk_limits
    SET max_qty = @max_qty
    WHERE desk = @desk;
    IF @@ROWCOUNT = 0
        THROW 50010, 'No such desk.', 1;
    PRINT 'limit changed';
END;
```
The same holds for every `UPDATE` and `DELETE` that you send from a program: compare the number of changed rows with the number you expect. For one key that is exactly 1.

## The smallest input that still fails
hard | 16 | debugging, search, property tests

A random test has found a list of a thousand trades for which the code is wrong. Nobody can look at a thousand trades. Write `shrink(items, fails)`. `fails(items)` is true for the list you get. Return a shorter list, in the same order, for which

- `fails` is still true, and
- it becomes false as soon as **any single** element is removed.

Each call of `fails` takes time, so do not remove a thousand elements one by one. For 1,000 items with two guilty ones, 200 calls must be enough.

```py starter
def shrink(items, fails):
    return items
```
```py tests
shrink([3, 8, 1, 9, 4], lambda xs: 8 in xs and 4 in xs) == [8, 4]
shrink([5, 6, 7], lambda xs: True) == []
shrink([2, 9, 2, 9, 2], lambda xs: xs.count(9) >= 2) == [9, 9]
def is_smallest(items, fails):
    got = shrink(list(items), fails)
    return fails(got) and not any(fails(got[:i] + got[i + 1:]) for i in range(len(got)))
is_smallest(range(30), lambda xs: sum(xs) >= 100)
is_smallest(range(40), lambda xs: len(xs) >= 7 and 13 in xs)
is_smallest([1, 2, 3, 4], lambda xs: len(xs) % 2 == 0 and len(xs) > 0)
def calls(n, guilty):
    count = 0
    def fails(xs):
        nonlocal count
        count += 1
        return guilty <= set(xs)
    return shrink(list(range(n)), fails) == sorted(guilty) and count
0 < calls(1000, {123, 877}) <= 200
0 < calls(1000, {0, 999}) <= 200
```

### Question
For the first list only 8 and 4 matter. Without either of them the code works. So `[8, 4]` is the answer, and everything else is noise.

### Logic
Removing single elements is slow. So try to remove large pieces first:

1. Start with pieces of half the length.
2. Go through the list from left to right. Cut one piece out. If the rest still fails, keep the cut and try the next piece at the same place. If not, put the piece back and go on behind it.
3. When you reach the end, halve the size of the pieces and start again.
4. With pieces of size 1 go through the list again and again, until a whole pass has removed nothing. Then no single element can go, and that is what was asked for.

Two guilty elements among a thousand stop only two pieces in each round. So there are few calls for each of the ten sizes.

### Code
```py
def shrink(items, fails):
    items = list(items)
    size = max(1, len(items) // 2)
    while True:
        start, removed = 0, False
        while start < len(items):
            shorter = items[:start] + items[start + size:]
            if fails(shorter):
                items, removed = shorter, True
            else:
                start += size
        if size > 1:
            size //= 2
        elif not removed:
            return items
```
This idea is called delta debugging. The Python library Hypothesis does it for you: it makes random inputs, and when one fails it shows you a small one. It also works on other things: on the lines of a file, or on the changes between two versions. `git bisect` is its little brother.
