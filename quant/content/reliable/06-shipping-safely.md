---
title: Shipping safely
about: Bring a change into production in small steps, compare it with the old version, and be able to go back
minutes: 45
tables:
---
Most accidents do not come out of nowhere. They come after a change. The people who run Google's services put the share of outages that follow a change to a running system at [about 70 percent](https://oreilly.com/ideas/tenets-of-sre). So the way in which you bring out a change matters as much as the change itself. The idea is always the same: let the new version prove itself where mistakes are cheap, and only then where they are expensive.

## Replay: yesterday once more

If you have stored the inputs of every decision, you can feed yesterday to the new version and compare its decisions with the old ones. Every difference needs an explanation.

```py run
def old_size(score, price):
    return int(10_000 * score / price)

def new_size(score, price):
    return round(10_000 * score / price)          # "the same, only cleaner"

yesterday = [("AAPL", 0.8, 190.5), ("MSFT", 0.31, 411.2), ("XOM", -0.5, 105.1), ("NVDA", 0.02, 412.0)]
for symbol, score, price in yesterday:
    a, b = old_size(score, price), new_size(score, price)
    print(f"{symbol:5} old {a:4}   new {b:4}", "" if a == b else "  <- different")
```
```out
AAPL  old   41   new   42   <- different
MSFT  old    7   new    8   <- different
XOM   old  -47   new  -48   <- different
NVDA  old    0   new    0
```

A change that was meant to change nothing has changed three of four orders. Perhaps that is fine. But now you know it, before the market does.

## Shadow: run along, decide nothing

Next, both versions run live on the same data. Only the old one sends orders. The new one writes down what it would have done. This finds what a replay cannot: the new version is too slow at the open, needs a file that is not there, or gets its data in a different order.

## Canary: a small part first

Then the new version really trades, but only a small part, for example five percent of the symbols. The name comes from the birds that miners took along to warn them of gas.

The part must stay the **same**. If each order is drawn at random, one symbol is traded by both versions, and nobody can say whose loss it was. So compute the part from the name of the symbol:

```py run
import zlib

def bucket(symbol, release):
    return zlib.crc32(f"{release}:{symbol}".encode()) % 100

symbols = ["AAPL", "MSFT", "NVDA", "XOM", "GLD", "SAP", "TSLA", "JPM"]
for release in ("fees-v2", "sizing-v7"):
    print(f"{release:10}", [s for s in symbols if bucket(s, release) < 25])
```
```out
fees-v2    ['AAPL', 'TSLA']
sizing-v7  ['NVDA', 'XOM', 'TSLA']
```

With the name of the release in the text, a different group goes first each time. Otherwise the same few symbols would get every risky change. Do not use Python's own `hash` for this. For texts it gives new numbers at each start of the program.

## How long is long enough

Nothing went wrong in 100 orders. How sure can you be? If the true error rate is `p`, then `n` orders in a row go well with probability `(1 - p)` to the power of `n`. Ask at which `p` this would still happen one time in twenty:

```py run
for n in (10, 100, 1000, 10_000):
    worst = 1 - 0.05 ** (1 / n)
    print(f"{n:6} orders without an error: the true rate can still be {worst:.3%}")
```
```out
    10 orders without an error: the true rate can still be 25.887%
   100 orders without an error: the true rate can still be 2.951%
  1000 orders without an error: the true rate can still be 0.299%
 10000 orders without an error: the true rate can still be 0.030%
```

There is a rule of thumb for it, the **rule of three**: about 3 divided by `n`. A quiet hour says very little about something that happens once in a thousand orders.

## Switches

Bringing out code and switching it on are two different things. If the new code comes with a switch that is off, then the installation itself is harmless, and going back takes a second.

- If the switch cannot be read, the old behaviour applies.
- A name is used once and never again. Knight Capital used an old one a second time.
- Every switch has an end date. After it, the switch and the old code are deleted.

## Changing a table in use

A program and its table cannot change in the same moment. For a while the old program meets the new table. So go in steps that suit both:

1. **Expand**: add the new column. It may be empty, so the old program does not notice it.
2. **Fill**: the new program writes it for new rows, and a script fills the old ones, in small portions, so that nobody has to wait for a lock.
3. **Switch**: programs read the new column.
4. **Contract**: only weeks later, forbid empty values and delete what is no longer needed.

```tsql run
CREATE TABLE trades (trade_id int PRIMARY KEY, symbol varchar(10) NOT NULL);
INSERT INTO trades (trade_id, symbol) SELECT value, 'AAPL' FROM GENERATE_SERIES(1, 10);
GO
ALTER TABLE trades ADD venue varchar(10) NULL;                 -- expand
GO
DECLARE @filled int = 1;
WHILE @filled > 0                                              -- fill, four rows at a time
BEGIN
    UPDATE TOP (4) trades SET venue = 'NYSE' WHERE venue IS NULL;
    SET @filled = @@ROWCOUNT;
    PRINT CONCAT(@filled, ' rows');
END;
GO
ALTER TABLE trades ALTER COLUMN venue varchar(10) NOT NULL;    -- contract
SELECT COUNT(*) AS trades, COUNT(venue) AS with_venue FROM trades;
```
```out
4 rows
4 rows
2 rows
0 rows
| trades | with_venue |
| 10 | 10 |
```

The `GO` after the first `ALTER` is necessary. SQL Server looks up all column names of a batch before it runs the first line of it, and at that moment the column does not exist yet.

## The way back

Before you start, answer three questions: how do we go back, how long does it take, and at which number do we do it? Fix the number **before**, because in the middle of it everybody finds a reason to wait a little longer.

The hard part is the data. What the new version has written must still be readable for the old one. That is why "contract" comes last: until then the way back is open.

## After it went wrong

First stop the damage, then look for the cause. Afterwards write down what happened, with times. Do not ask who did it. Ask why it was possible, why nobody saw it earlier, and what would have caught it. Then add this one test or check, so that this mistake never comes back.

| Step | It finds | It does not find |
|---|---|---|
| tests | mistakes you have thought of | the others |
| replay | different decisions on real data | slowness, missing files, new situations |
| shadow | trouble in the real surroundings | how the market reacts to your orders |
| canary | real costs, real fills | rare events |

> "How would you bring a new pricing model into production?" Go through the four steps and say for each what you compare and what would make you stop. Then add the sentence that most candidates forget: how you get back, and that you have tried it.

# Practice

## No error so far
easy | 4 | rule of three, canary
kind: number
answer: 0.5
tolerance: 0.01
unit: percent

The new version has sent 600 orders, and not one of them was wrong. With 95 percent confidence, how high can its true error rate still be, in percent? The rule of three is exact enough.

### Question
What does the rule of three say for `n` orders without an error?

### Logic
1. The rule: about 3 divided by the number of orders.
2. 3 / 600 = 0.005, which is 0.5 percent.
3. Where the 3 comes from: the natural logarithm of 0.05 is about -3.

### Code
```py
print(100 * (1 - 0.05 ** (1 / 600)))
```
So one order in 200 could still be wrong. If you send 10,000 orders a day, that would be 50 mistakes, and your 600 quiet orders do not contradict it.

## The same group every time
medium | 10 | hashing, canary

Write `bucket(symbol, release)`, which gives each symbol a number from 0 to 99 that is the same in every program, on every machine and in every language. Use the FNV-1a hash with 32 bits on the bytes of the text `release:symbol` in UTF-8:

- Start with `h = 2166136261`.
- For each byte: first `h = h xor byte`, then `h = h * 16777619`, of which only the lowest 32 bits are kept.
- The result is `h % 100`.

```py starter
def bucket(symbol, release):
    return hash(f"{release}:{symbol}") % 100
```
```py tests
bucket("AAPL", "fees-v2") == 1
bucket("AAPL", "sizing-v7") == 87
bucket("MSFT", "fees-v2") == 45
bucket("", "") == 53
bucket("MÜV2", "fees-v2") == 9  # two bytes for one letter
sorted({bucket(f"S{i}", "r1") for i in range(2000)}) == list(range(100))  # every number comes up
```
```cpp starter
#include <functional>
#include <string>

int bucket(const std::string& symbol, const std::string& release) {
    return std::hash<std::string>{}(release + ":" + symbol) % 100;
}
```
```cpp tests
bucket("AAPL", "fees-v2") == 1
bucket("AAPL", "sizing-v7") == 87
bucket("MSFT", "fees-v2") == 45
bucket("", "") == 53
bucket("M\xC3\x9CV2", "fees-v2") == 9  // two bytes for one letter
```

### Question
Python's `hash` of a text changes with each start, and `std::hash` differs between compilers. If the Python report and the C++ router have to agree who is in the canary, both must follow the same written recipe.

### Logic
1. Join the release, a colon and the symbol, and take the bytes of it. In Python that is `encode()`.
2. Go through the bytes. The order matters: first xor, then multiply.
3. Python's numbers grow without limit, so cut off after each multiplication with `& 0xFFFFFFFF`. In C++ a `std::uint32_t` does this by itself.
4. In C++ a `char` can be negative. Convert it to `unsigned char` first, or letters outside of ASCII give another result.

### Code
```py
def bucket(symbol, release):
    h = 2166136261
    for byte in f"{release}:{symbol}".encode():
        h = (h ^ byte) * 16777619 & 0xFFFFFFFF
    return h % 100
```
```cpp
#include <cstdint>
#include <string>

int bucket(const std::string& symbol, const std::string& release) {
    std::uint32_t h = 2166136261u;
    for (const char c : release + ":" + symbol) {
        h ^= static_cast<unsigned char>(c);
        h *= 16777619u;
    }
    return static_cast<int>(h % 100);
}
```
A symbol belongs to the canary if its number is below the percentage. If you raise it from 5 to 20, all symbols that were in stay in, and only new ones are added.

## Old against new
medium | 10 | FULL JOIN, NULL, comparison
lang: sql
tables:

The new version has run in shadow mode. Compare `old_scores` with `new_scores`. Show each pair of `symbol` and `score_date` where they do not agree, with `old_score`, `new_score` and `what`:

- `only old` or `only new` if the row exists on one side only
- `different` if the scores are more than 0.01 apart, or if one of them is `NULL` (no opinion) and the other is not

Two empty scores agree. Sort by symbol and day.

```sql setup
CREATE TABLE old_scores (symbol varchar(10), score_date date, score numeric(6, 4), PRIMARY KEY (symbol, score_date));
CREATE TABLE new_scores (symbol varchar(10), score_date date, score numeric(6, 4), PRIMARY KEY (symbol, score_date));
INSERT INTO old_scores VALUES
('AAPL', '2026-01-05', 0.4100), ('AAPL', '2026-01-06', 0.3800), ('AAPL', '2026-01-07', NULL), ('GLD', '2026-01-06', NULL),
('MSFT', '2026-01-05', -0.2000), ('MSFT', '2026-01-06', -0.2500), ('MSFT', '2026-01-07', -0.3000),
('XOM', '2026-01-05', 0.1000), ('XOM', '2026-01-06', NULL), ('XOM', '2026-01-07', 0.0500);
INSERT INTO new_scores VALUES
('AAPL', '2026-01-05', 0.4100), ('AAPL', '2026-01-06', 0.3899), ('AAPL', '2026-01-07', NULL),
('MSFT', '2026-01-05', 0.2000), ('MSFT', '2026-01-07', -0.3100), ('NVDA', '2026-01-07', 0.7700),
('XOM', '2026-01-05', 0.1250), ('XOM', '2026-01-06', 0.0200), ('XOM', '2026-01-07', 0.0500);
```
```sql hidden
INSERT INTO old_scores VALUES ('ZM', '2026-01-09', 0.1), ('ZM', '2026-01-08', 0.2), ('ZM', '2026-01-07', 0.3);
```

### Question
MSFT on 5 January went from -0.2 to 0.2, so the sign has changed. GLD exists only on the old side, and its score there is empty. It must appear as `only old`, although both scores look the same in the result.

### Logic
1. You need the rows of both sides, whether they have a partner or not. That is a `FULL JOIN` on symbol and day.
2. If one side is missing, all its columns are `NULL`, also the key. So look at the **key** to see whether a row exists. The score cannot tell you, because it may be empty in an existing row.
3. The key for the output is `COALESCE(o.symbol, n.symbol)`, or join with `USING`.
4. A difference with `NULL` is `NULL`, and that is not true. So ask separately whether exactly one of the scores is empty.

### Code
```sql
SELECT symbol, score_date, o.score AS old_score, n.score AS new_score,
       CASE WHEN n.present IS NULL THEN 'only old'
            WHEN o.present IS NULL THEN 'only new'
            ELSE 'different' END AS what
FROM (SELECT *, true AS present FROM old_scores) o
FULL JOIN (SELECT *, true AS present FROM new_scores) n USING (symbol, score_date)
WHERE o.present IS NULL
   OR n.present IS NULL
   OR (o.score IS NULL) <> (n.score IS NULL)
   OR ABS(o.score - n.score) > 0.01
ORDER BY symbol, score_date;
```
```sql alt
SELECT COALESCE(o.symbol, n.symbol) AS symbol, COALESCE(o.score_date, n.score_date) AS score_date,
       o.score AS old_score, n.score AS new_score,
       CASE WHEN n.symbol IS NULL THEN 'only old' WHEN o.symbol IS NULL THEN 'only new' ELSE 'different' END AS what
FROM old_scores o
FULL JOIN new_scores n ON n.symbol = o.symbol AND n.score_date = o.score_date
WHERE o.symbol IS NULL OR n.symbol IS NULL
   OR (o.score IS DISTINCT FROM n.score AND COALESCE(ABS(o.score - n.score), 1) > 0.01)
ORDER BY 1, 2;
```
An empty result is what you hope for. Before you believe it, change one row by hand and see that the query finds it.

## A column that must not be empty
medium | 9 | ALTER TABLE, migrations
kind: order
lang: tsql
tables:

`trade_log` is full of rows. It needs a column `venue` that is never empty. All old rows get `'UNKNOWN'`, and so does every new row whose program does not mention the column yet. Put the lines in order. Two of them do not belong in the script.

```tsql setup
CREATE TABLE trade_log (trade_id int NOT NULL PRIMARY KEY, symbol varchar(10) NOT NULL, qty int NOT NULL);
INSERT INTO trade_log VALUES (1, 'AAPL', 100), (2, 'MSFT', 50), (3, 'XOM', 200);
```
```tsql extra
ALTER TABLE trade_log ADD venue varchar(10) NOT NULL;
ALTER TABLE trade_log ALTER COLUMN venue varchar(10);
```
```tsql verify
SELECT trade_id, venue FROM trade_log ORDER BY trade_id;
INSERT INTO trade_log (trade_id, symbol, qty) VALUES (4, 'GLD', 10);
SELECT trade_id, venue FROM trade_log WHERE trade_id = 4;
BEGIN TRY INSERT INTO trade_log (trade_id, symbol, qty, venue) VALUES (5, 'GLD', 10, NULL); SELECT 'accepted' AS null_venue; END TRY
BEGIN CATCH SELECT ERROR_NUMBER() AS null_venue; END CATCH;
```

### Question
What goes wrong if you add the column with `NOT NULL` and nothing else, although there are already rows? What would be in them?

### Logic
1. The table has rows. A column that may not be empty cannot be added without a value for them, so add it as `NULL` first.
2. End the batch. The next statement uses the new column, and the server checks names before it starts a batch.
3. Fill the old rows.
4. Now no row is empty any more, and you can forbid it. Always write `NOT NULL` in `ALTER COLUMN`. If you leave it out, the column allows empty values again.
5. For programs that do not know the column yet, add a default.

### Code
```tsql
ALTER TABLE trade_log ADD venue varchar(10) NULL;
GO
UPDATE trade_log SET venue = 'UNKNOWN' WHERE venue IS NULL;
ALTER TABLE trade_log ALTER COLUMN venue varchar(10) NOT NULL;
ALTER TABLE trade_log ADD CONSTRAINT df_trade_log_venue DEFAULT 'UNKNOWN' FOR venue;
```
There is a short form: `ALTER TABLE trade_log ADD venue varchar(10) NOT NULL DEFAULT 'UNKNOWN';` fills the old rows by itself. The long way is for tables where the old rows need different values, or where the work must be done in portions.

## Everything matches
medium | 8 | comparison, zip, debugging
kind: bug
lang: py

Before the release a script compared the scores of both versions and printed an empty list. So the new version went live, and a third of the symbols had no score at all. Click the line that hides it, then fix the function. The result must be sorted.

```py buggy
def differences(old, new, tolerance=0.01):
    """old and new are lists of (symbol, score), sorted by symbol.
    Returns the symbols whose scores differ by more than the tolerance,
    and those that exist on one side only."""
    found = []
    for (symbol, a), (_, b) in zip(old, new):  #!bug
        if abs(a - b) > tolerance:
            found.append(symbol)
    return found
```
```py tests
old = [("AAPL", 0.41), ("MSFT", -0.2), ("XOM", 0.1)]
differences(old, old) == []
differences(old, old[:2]) == ["XOM"]  # the end is missing
differences(old, []) == ["AAPL", "MSFT", "XOM"]  # everything is missing
differences([], old) == ["AAPL", "MSFT", "XOM"]
differences(old, [("AAPL", 0.41), ("XOM", 0.1)]) == ["MSFT"]  # one is missing in the middle
differences(old, [("AAPL", 0.415), ("GLD", 0.3), ("MSFT", 0.2), ("XOM", 0.1)]) == ["GLD", "MSFT"]
```

### Question
What does `zip` do if one list is shorter? What does the function return if the new version has delivered nothing at all?

### Logic
`zip` stops at the end of the shorter list, without a word. If the new list is empty, there is nothing to compare, and "no differences" is the answer. And if one symbol is missing in the middle, all later pairs are wrong.

Compare by **name**, not by position. Turn both lists into dicts and go through all names that exist on either side. A name that is missing on one side is a difference.

### Code
```py
def differences(old, new, tolerance=0.01):
    """old and new are lists of (symbol, score), sorted by symbol.
    Returns the symbols whose scores differ by more than the tolerance,
    and those that exist on one side only."""
    a, b = dict(old), dict(new)
    return sorted(s for s in a.keys() | b.keys()
                  if s not in a or s not in b or abs(a[s] - b[s]) > tolerance)
```
`zip(old, new, strict=True)` at least raises an error if the lengths differ. And every comparison should print how much it has compared: "0 differences in 0 rows" would have been noticed at once.

## Wait, go back or go on
hard | 17 | binomial distribution, canary, decisions

The old version makes a mistake in a share `rate` of its orders. The canary has sent `orders` orders with `errors` mistakes. Write `verdict(rate, orders, errors)`, which returns

- `"back"` if this many mistakes **or more** would have a probability below 0.01, assuming that the new version is exactly as good as the old one
- otherwise `"go on"` if this few mistakes **or fewer** would have a probability below 0.05, assuming that the new version makes mistakes **twice** as often as the old one
- otherwise `"wait"`

The probability of exactly `k` mistakes in `n` orders is C(n, k) · p^k · (1 - p)^(n - k). `rate` is above 0 and below 0.5. It must also work for 100,000 orders.

```py starter
import math

def verdict(rate, orders, errors):
    return "wait"
```
```py tests
verdict(0.01, 0, 0) == "wait"
verdict(0.01, 148, 0) == "wait"
verdict(0.01, 149, 0) == "go on"  # 0.98 to the power of 149 is below 0.05
verdict(0.01, 50, 3) == "wait"
verdict(0.01, 40, 3) == "back"
verdict(0.01, 1, 1) == "wait"  # one mistake in one order happens with probability 0.01, which is not below 0.01
verdict(0.009, 1, 1) == "back"
verdict(0.01, 1000, 12) == "go on"
verdict(0.01, 1000, 13) == "wait"
verdict(0.01, 1000, 19) == "back"
verdict(0.001, 100_000, 100) == "go on"
verdict(0.001, 100_000, 124) == "go on"
verdict(0.001, 100_000, 125) == "back"
within(1, lambda: verdict(0.001, 100_000, 100))
```

### Question
At a rate of 1 percent, 40 orders should have 0.4 mistakes. Three of them would happen by chance in less than one case in a hundred, so go back. But if there were no mistake in 40 orders, that means little: even a version that is twice as bad manages it almost every second time. So wait.

### Logic
1. You need one function: the probability of at most `k` mistakes in `n` orders at rate `p`. It is the sum over 0 to `k`.
2. "This many or more" is 1 minus the probability of at most `errors - 1`.
3. "This few or fewer" is the function itself, with `errors` and the doubled rate.
4. Do not compute C(n, k) and the powers separately. For 100,000 orders one of them is far too large for a `float` and the other far too small. Add their logarithms and take the exponential at the end. `math.lgamma(n + 1)` is the logarithm of n factorial.
5. With no mistakes at all, "or more" has probability 1.

### Code
```py
import math

def at_most(k, n, p):
    """Probability of at most k mistakes in n orders."""
    total = 0.0
    for i in range(k + 1):
        ways = math.lgamma(n + 1) - math.lgamma(i + 1) - math.lgamma(n - i + 1)
        total += math.exp(ways + i * math.log(p) + (n - i) * math.log1p(-p))
    return total

def verdict(rate, orders, errors):
    if 1 - at_most(errors - 1, orders, rate) < 0.01 - 1e-12:
        return "back"
    if at_most(errors, orders, 2 * rate) < 0.05:
        return "go on"
    return "wait"
```
One warning. If you ask every minute and stop at the first `"back"`, a perfectly good version will hear it sooner or later, because every look is another chance for bad luck. So fix in advance how often you look, or make the limit stricter for each look.
