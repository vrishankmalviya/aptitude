---
title: Data contracts
about: Say what the data must look like, check it at the door, and decide what happens if it does not
minutes: 40
tables: prices
---
A model never refuses a number. Give it a price of -5, a volume from last week or a column in the wrong unit, and it answers as calmly as always. So something in front of it has to refuse. That something is a **contract**: a written list of what the data must look like, checked every time, before anybody uses it.

## What belongs in it

Go from small to large:

| Level | Rule | Catches |
|---|---|---|
| one value | the price is a number above 0 | broken feeds, `NaN` |
| one row | bid below ask, low below high | mixed columns |
| rows together | one row per symbol and day, times rise | files loaded twice |
| the whole file | about as many rows as usual, from today | half a file, an old file |

Most teams write the first two and stop. The expensive accidents are in the last two.

## Say what must be true

`NaN` is not a number, and every comparison with it is false. So it depends on how you ask:

```py run
nan = float("nan")
for price in (190.5, -1.0, nan):
    refused_a = price <= 0                # looks for what is wrong
    refused_b = not (price > 0)           # demands what is right
    print(f"{price:6}   price <= 0: {refused_a!s:6} not (price > 0): {refused_b}")
```
```out
 190.5   price <= 0: False  not (price > 0): False
  -1.0   price <= 0: True   not (price > 0): True
   nan   price <= 0: False  not (price > 0): True
```

The first check lets `NaN` through. Always write down what must be **true** and refuse everything else. The same goes for lists: "side is B or S" is a good rule, "side is not empty" is a weak one.

## Impossible, or only strange

A negative share price is impossible. A price that falls by 40 percent is strange, but it happens, and always on the days on which you least want to lose data.

- **Impossible** values are errors. They do not get in.
- **Strange** values are warnings. They get in with a mark, and somebody or something looks at them.

If you mix the two, you either throw away the crash or trade on the typing error.

## One bad row, or a bad file

One bad row among a million should not stop the evening. But if a tenth of the rows is bad, then something is wrong with the file, and the rows that look fine are probably wrong too. So put bad rows aside, count them, and set a limit:

```py run
def load(rows, is_good, most_bad=0.02):
    good = [r for r in rows if is_good(r)]
    aside = [r for r in rows if not is_good(r)]
    if len(aside) > most_bad * len(rows):
        raise ValueError(f"{len(aside)} of {len(rows)} rows are bad. Nothing was loaded")
    return good, aside

is_good = lambda price: price > 0
good, aside = load([190.5] * 99 + [-1], is_good)
print(len(good), "loaded,", len(aside), "put aside")
try:
    load([190.5] * 90 + [-1] * 10, is_good)
except ValueError as e:
    print(e)
```
```out
99 loaded, 1 put aside
10 of 100 rows are bad. Nothing was loaded
```

Do not delete the rows you put aside. They are your evidence when you call the supplier.

## Let the table refuse

A check in a program protects what goes through this program. A constraint in the table protects against everybody, also against the script that somebody runs by hand at night:

```sql run fails
CREATE TABLE clean_quotes (
    symbol varchar(10) NOT NULL,
    quoted_at timestamp NOT NULL,
    bid numeric(12, 4) NOT NULL CHECK (bid > 0),
    ask numeric(12, 4) NOT NULL,
    PRIMARY KEY (symbol, quoted_at),
    CONSTRAINT bid_below_ask CHECK (bid < ask)
);
INSERT INTO clean_quotes VALUES ('AAPL', '2026-01-05 14:30', 190.60, 190.40);
```
```out
CREATE TABLE
ERROR: new row for relation "clean_quotes" violates check constraint "bid_below_ask"
DETAIL: Failing row contains (AAPL, 2026-01-05 14:30:00, 190.6000, 190.4000).
```

Give your constraints names. Then the error message says what is wrong. One warning: a `CHECK` lets `NULL` pass, because it only refuses what is clearly false. So `NOT NULL` is a rule of its own.

## Compare with the days before

Each row can be fine and half of the file can be missing. No rule about rows finds that. Compare the size with what is usual:

```sql run
WITH per_day AS (
    SELECT trade_date, COUNT(*) AS rows_loaded, COUNT(volume) AS with_volume
    FROM prices
    GROUP BY trade_date
)
SELECT trade_date, rows_loaded, with_volume,
       ROUND(AVG(rows_loaded) OVER (ORDER BY trade_date ROWS BETWEEN 5 PRECEDING AND 1 PRECEDING), 1) AS usual
FROM per_day
ORDER BY trade_date
LIMIT 8;
```
```out
| trade_date | rows_loaded | with_volume | usual |
| 2026-01-05 | 5 | 5 | NULL |
| 2026-01-06 | 5 | 5 | 5.0 |
| 2026-01-07 | 5 | 5 | 5.0 |
| 2026-01-08 | 4 | 4 | 5.0 |
| 2026-01-09 | 5 | 4 | 4.8 |
| 2026-01-12 | 5 | 5 | 4.8 |
| 2026-01-13 | 4 | 4 | 4.8 |
| 2026-01-14 | 5 | 5 | 4.6 |
```

Do the same with the number of symbols, the share of missing values and the average of each column. If the supplier changes from dollars to cents one night, every single row is still valid. Only the average tells you.

## Say it so that somebody can act

"Validation failed" helps nobody. A good message has the rule, the number of rows, and an example: `bid_below_ask: 14 of 20,113 rows, for example AAPL 14:30:00 190.60 / 190.40`. And decide **before** it happens who gets the message, and whether the strategy may trade today without this file.

| Question | Answer it in the contract |
|---|---|
| Which columns, types, units, time zone? | "times are UTC, prices in dollars" |
| What is impossible, what is only strange? | errors and warnings apart |
| When must it be here, and how old may it be? | "by 18:30, with today's date" |
| How many bad rows are too many? | a number |
| What do we do without it? | use yesterday's, or do not trade |
| Who tells us before something changes? | a name |

> "How would you check a price file?" Go through the levels: a value, a row, rows together, the file against the days before. Then say what happens when a check fails. Most candidates forget the last part.

# Practice

## The price that is not a number
easy | 5 | NaN, validation, debugging
kind: bug
tables:

`valid_price` protects the model from nonsense. It stopped negative prices for a year. Then a feed sent `nan`, and the model traded on it. Click the line that lets it through, then fix the function.

```py buggy
def valid_price(price):
    """True if this can be the price of a share: above 0 and at most 100,000."""
    if price <= 0 or price > 100_000:  #!bug
        return False
    return True
```
```py tests
valid_price(190.5) == True
valid_price(100_000) == True
valid_price(0) == False
valid_price(-1.0) == False
valid_price(100_000.01) == False
valid_price(float("nan")) == False
valid_price(float("inf")) == False
```

### Question
What is `nan <= 0`? What is `nan > 100_000`? So which way does the function go?

### Logic
Every comparison with `nan` is false. Both parts of the condition are false, so the function goes on to `return True`.

Turn the question around. Say what must be true for a good price: above 0 **and** at most 100,000. For `nan` this is false, and so it is refused, without mentioning it anywhere.

### Code
```py
def valid_price(price):
    """True if this can be the price of a share: above 0 and at most 100,000."""
    return 0 < price <= 100_000
```
In SQL the same thing happens with `NULL`: `WHERE price <= 0` does not find it, and `WHERE NOT (price > 0)` does not either, because `NOT NULL` is still not true. There you must say it: `price IS NULL OR price <= 0`.

## One row per rule
medium | 10 | FILTER, data quality, UNION ALL
lang: sql
tables:

`price_file` has just arrived. Write the report for the morning: one row for each rule, with the name of the `rule` and the number of rows that break it as `broken`, sorted by `rule`. A rule that nobody breaks must appear with 0. The rules, with exactly these names:

- `close out of range`: `close_px` is not between `low_px` and `high_px`
- `duplicate`: how many rows are **too many**, if each symbol may have one row per day
- `high below low`: `high_px` is smaller than `low_px`
- `no volume`: `volume` is missing or not above 0
- `weekend`: `trade_date` is a Saturday or Sunday

```sql setup
CREATE TABLE price_file (symbol varchar(10), trade_date date, high_px numeric(10, 2), low_px numeric(10, 2), close_px numeric(10, 2), volume integer);
INSERT INTO price_file VALUES
('AAPL', '2026-01-05', 191.20, 189.10, 190.40, 5100), ('AAPL', '2026-01-06', 192.00, 190.00, 192.50, 4900),
('AAPL', '2026-01-07', 193.10, 191.40, 192.20, NULL), ('AAPL', '2026-01-08', 189.00, 194.00, 192.00, 5200),
('MSFT', '2026-01-05', 411.00, 405.50, 409.90, 2100), ('MSFT', '2026-01-05', 411.00, 405.50, 409.90, 2100),
('MSFT', '2026-01-05', 411.00, 405.50, 409.90, 2100), ('MSFT', '2026-01-06', 412.00, 408.00, 408.00, 0),
('MSFT', '2026-01-07', 415.00, 409.00, 415.00, 1900), ('XOM', '2026-01-05', 106.00, 104.10, 104.05, 3300),
('XOM', '2026-01-06', 107.20, 105.00, 106.10, -10);
```
```sql hidden
INSERT INTO price_file VALUES ('GLD', '2026-01-06', 185.00, 185.00, 185.00, 1), ('GLD', '2026-01-09', 186.00, 184.00, 185.00, 5), ('GLD', '2026-01-10', 186.00, 184.00, 185.00, 5), ('GLD', '2026-01-11', 186.00, 184.00, 185.00, 5);
```

### Question
AAPL on 8 January has its high at 189 and its low at 194. This breaks two rules, because no close can lie in such a range. MSFT has three rows for 5 January, so two are too many. No day is on a weekend, and the report must say 0.

### Logic
1. All rules except one look at a single row. `COUNT(*) FILTER (WHERE ...)` counts the rows that break a rule, and gives 0 if there are none.
2. For the duplicates, take the number of all rows minus the number of different pairs of symbol and day.
3. Put one `SELECT` per rule under the other with `UNION ALL`, each with the name of the rule as text.
4. For a missing volume, `volume <= 0` is not enough, because `NULL <= 0` is not true.
5. `EXTRACT(isodow FROM ...)` gives 6 for Saturday and 7 for Sunday.

### Code
```sql
SELECT 'close out of range' AS rule,
       COUNT(*) FILTER (WHERE close_px NOT BETWEEN low_px AND high_px) AS broken
FROM price_file
UNION ALL
SELECT 'duplicate', COUNT(*) - COUNT(DISTINCT (symbol, trade_date)) FROM price_file
UNION ALL
SELECT 'high below low', COUNT(*) FILTER (WHERE high_px < low_px) FROM price_file
UNION ALL
SELECT 'no volume', COUNT(*) FILTER (WHERE volume IS NULL OR volume <= 0) FROM price_file
UNION ALL
SELECT 'weekend', COUNT(*) FILTER (WHERE EXTRACT(isodow FROM trade_date) >= 6) FROM price_file
ORDER BY rule;
```
```sql alt
SELECT r.rule, r.broken
FROM (
    SELECT COUNT(*) FILTER (WHERE close_px NOT BETWEEN low_px AND high_px) AS a,
           COUNT(*) - COUNT(DISTINCT (symbol, trade_date)) AS b,
           COUNT(*) FILTER (WHERE high_px < low_px) AS c,
           COUNT(*) FILTER (WHERE volume IS NULL OR volume <= 0) AS d,
           COUNT(*) FILTER (WHERE EXTRACT(isodow FROM trade_date) >= 6) AS e
    FROM price_file
) counts
CROSS JOIN LATERAL (VALUES ('close out of range', a), ('duplicate', b), ('high below low', c),
                           ('no volume', d), ('weekend', e)) AS r (rule, broken)
ORDER BY r.rule;
```
The zeros matter. If a rule is missing from the report, nobody knows whether it was fine or was never checked. The second version reads the table only once, which counts when the file is large.

## A table that says no
medium | 10 | constraints, CREATE TABLE
lang: tsql
tables:

Create a table `clean_quotes` with the columns `symbol varchar(10)`, `quoted_at datetime2(3)`, `bid decimal(10, 2)`, `ask decimal(10, 2)` and `size int`. The table itself must make sure that

- no column is ever empty, and `size` is 100 if nobody says anything
- the same symbol cannot have two quotes at the same time
- the bid is above 0, the ask is above the bid, and the size is above 0

```tsql verify
INSERT INTO clean_quotes (symbol, quoted_at, bid, ask) VALUES ('AAPL', '2026-01-05 14:30:00.000', 190.40, 190.50);
INSERT INTO clean_quotes (symbol, quoted_at, bid, ask, size) VALUES ('AAPL', '2026-01-05 14:30:00.250', 190.45, 190.50, 300);
BEGIN TRY INSERT INTO clean_quotes (symbol, quoted_at, bid, ask) VALUES ('AAPL', '2026-01-05 14:30:00.000', 190.10, 190.20); SELECT 'accepted' AS same_time_twice; END TRY
BEGIN CATCH SELECT ERROR_NUMBER() AS same_time_twice; END CATCH;
BEGIN TRY INSERT INTO clean_quotes (symbol, quoted_at, bid, ask) VALUES ('AAPL', '2026-01-05 14:31:00.000', 190.60, 190.50); SELECT 'accepted' AS bid_above_ask; END TRY
BEGIN CATCH SELECT ERROR_NUMBER() AS bid_above_ask; END CATCH;
BEGIN TRY INSERT INTO clean_quotes (symbol, quoted_at, bid, ask) VALUES ('AAPL', '2026-01-05 14:31:00.000', 190.50, 190.50); SELECT 'accepted' AS bid_equals_ask; END TRY
BEGIN CATCH SELECT ERROR_NUMBER() AS bid_equals_ask; END CATCH;
BEGIN TRY INSERT INTO clean_quotes (symbol, quoted_at, bid, ask) VALUES ('AAPL', '2026-01-05 14:32:00.000', 0, 190.50); SELECT 'accepted' AS bid_zero; END TRY
BEGIN CATCH SELECT ERROR_NUMBER() AS bid_zero; END CATCH;
BEGIN TRY INSERT INTO clean_quotes (symbol, quoted_at, bid, ask) VALUES ('AAPL', '2026-01-05 14:33:00.000', 190.40, NULL); SELECT 'accepted' AS no_ask; END TRY
BEGIN CATCH SELECT ERROR_NUMBER() AS no_ask; END CATCH;
BEGIN TRY INSERT INTO clean_quotes (symbol, quoted_at, bid, ask, size) VALUES ('AAPL', '2026-01-05 14:34:00.000', 190.40, 190.50, 0); SELECT 'accepted' AS size_zero; END TRY
BEGIN CATCH SELECT ERROR_NUMBER() AS size_zero; END CATCH;
BEGIN TRY INSERT INTO clean_quotes (symbol, quoted_at, bid, ask, size) VALUES ('AAPL', '2026-01-05 14:35:00.000', 190.40, 190.50, NULL); SELECT 'accepted' AS size_null; END TRY
BEGIN CATCH SELECT ERROR_NUMBER() AS size_null; END CATCH;
INSERT INTO clean_quotes (symbol, quoted_at, bid, ask, size) VALUES ('PNNY', '2026-01-05 14:36:00.000', 0.50, 0.51, 1);
SELECT symbol, quoted_at, bid, ask, size FROM clean_quotes ORDER BY quoted_at;
```

### Question
A quote with the bid at 190.60 and the ask at 190.50 must not get in, whoever writes it and from which program. What can a table definition say about one column, about several columns of a row, and about several rows?

### Logic
1. One column: `NOT NULL` for "never empty", `DEFAULT` for a value when nothing is said, `CHECK` for a range.
2. Several columns of one row: a `CHECK` at the end of the table can use all of them.
3. Several rows: a `PRIMARY KEY` over symbol and time makes sure that each pair exists only once.

A `CHECK` lets `NULL` pass. So `ask > bid` alone does not protect you from a missing ask.

### Code
```tsql
CREATE TABLE clean_quotes (
    symbol varchar(10) NOT NULL,
    quoted_at datetime2(3) NOT NULL,
    bid decimal(10, 2) NOT NULL CONSTRAINT bid_positive CHECK (bid > 0),
    ask decimal(10, 2) NOT NULL,
    size int NOT NULL CONSTRAINT size_default DEFAULT 100
                      CONSTRAINT size_positive CHECK (size > 0),
    CONSTRAINT pk_clean_quotes PRIMARY KEY (symbol, quoted_at),
    CONSTRAINT ask_above_bid CHECK (ask > bid)
);
```
A default only helps if the column is not mentioned. Whoever writes `NULL` on purpose still gets the error. Real markets sometimes show the same bid and ask for a moment, so talk to the people who know the data before you make a rule out of it.

## What is wrong with this row
medium | 12 | validation, dictionaries

A contract says for each column which type it has and which values are allowed. Write `problems(row, contract)`. Both are dicts. Go through the columns in the order of the contract and return a list of texts, at most **one** per column, by the first rule that is broken:

1. `"price: missing"` if the key is not there or its value is `None`. A column with `"optional": True` may be missing.
2. `"price: expected float"` if the type is wrong. A whole number is fine where `float` is expected. `True` and `False` are never numbers.
3. `"price: not a number"` for `nan`.
4. `"price: below 0.01"` or `"price: above 100000"` if it is outside `min` or `max`, which may both be absent.

After that add `"x: unknown"` for each key of the row that the contract does not know, in the order of the row.

```py starter
def problems(row, contract):
    return []
```
```py tests
contract = {"symbol": {"type": str}, "qty": {"type": int, "min": 1}, "price": {"type": float, "min": 0.01, "max": 100000}, "note": {"type": str, "optional": True}}
problems({"symbol": "AAPL", "qty": 100, "price": 190.5}, contract) == []
problems({"symbol": "AAPL", "qty": 100, "price": 190, "note": "late"}, contract) == []  # a whole number is a fine price
problems({"qty": 0, "price": None}, contract) == ["symbol: missing", "qty: below 1", "price: missing"]
problems({"symbol": 7, "qty": "100", "price": 1e6}, contract) == ["symbol: expected str", "qty: expected int", "price: above 100000"]
problems({"symbol": "AAPL", "qty": True, "price": float("nan")}, contract) == ["qty: expected int", "price: not a number"]
problems({"symbol": "AAPL", "qty": 5.0, "price": 0.001, "broker": "X", "venue": "Y"}, contract) == ["qty: expected int", "price: below 0.01", "broker: unknown", "venue: unknown"]
```

### Question
For the row `{"qty": 0, "price": None}` the symbol is missing, the quantity is below its minimum, and the price counts as missing because it is `None`. The note is optional, so nobody complains about it.

### Logic
1. Loop over the contract, not over the row. Otherwise you never notice what is missing.
2. For each column get the value. If it is `None`, note "missing" unless it is optional, and go on with the next column.
3. Check the type. Take care of two special cases: `int` is allowed for `float`, and `bool` is a kind of `int` in Python, so refuse it first.
4. Check for `nan`: it is the only value that is not equal to itself.
5. Check the two limits, if they exist.
6. At the end look for keys of the row that are not in the contract.

### Code
```py
def problem(value, rule):
    if value is None:
        return None if rule.get("optional") else "missing"
    allowed = (int, float) if rule["type"] is float else rule["type"]
    if isinstance(value, bool) or not isinstance(value, allowed):
        return f"expected {rule['type'].__name__}"
    if value != value:
        return "not a number"
    if "min" in rule and value < rule["min"]:
        return f"below {rule['min']}"
    if "max" in rule and value > rule["max"]:
        return f"above {rule['max']}"
    return None

def problems(row, contract):
    found = [(name, problem(row.get(name), rule)) for name, rule in contract.items()]
    return ([f"{name}: {text}" for name, text in found if text]
            + [f"{name}: unknown" for name in row if name not in contract])
```
Libraries such as Pydantic and Pandera do this for you. Interviewers like it as a task because of the details: `None`, `bool`, `nan`, and the loop over the right side.

## The guard at the feed
medium | 11 | validation, state

Some rules need the quote before. Write a class `Guard(jump)`. `check(time, bid, ask)` returns `""` for a good quote and otherwise the first of these texts that applies:

1. `"not a number"` if the bid or the ask is not a finite number.
2. `"crossed"` if the bid is not above 0 or the ask is not above the bid.
3. `"back in time"` if the time is smaller than that of the last **good** quote.
4. `"jump"` if the middle between bid and ask differs from that of the last good quote by more than the share `jump` of it, for example 0.1 for ten percent.

Only good quotes are remembered.

```cpp starter
#include <string>

class Guard {
public:
    explicit Guard(double jump) : jump_(jump) {}
    std::string check(long time, double bid, double ask) { return ""; }

private:
    double jump_;
};
```
```cpp tests
#include <limits>
const double nan = std::numeric_limits<double>::quiet_NaN(), inf = std::numeric_limits<double>::infinity();
Guard g(0.1);
g.check(100, nan, 10) == "not a number"
g.check(100, 9, inf) == "not a number"
g.check(100, 0, 10) == "crossed"
g.check(100, 99, 101) == ""
g.check(101, 101, 99) == "crossed"
g.check(99, 99, 101) == "back in time"
g.check(100, 99, 101) == ""  // the same time is fine
g.check(103, 109, 113) == "jump"
g.check(102, 108, 110) == ""  // the refused quote at 103 was not remembered
g.check(104, 97.9, 98.1) == "jump"
g.check(104, 98.5, 98.7) == ""
```
```py starter
class Guard:
    def __init__(self, jump):
        self.jump = jump

    def check(self, time, bid, ask):
        return ""
```
```py tests
nan, inf = float("nan"), float("inf")
g = Guard(0.1)
g.check(100, nan, 10) == "not a number"
g.check(100, 9, inf) == "not a number"
g.check(100, 0, 10) == "crossed"
g.check(100, 99, 101) == ""
g.check(101, 101, 99) == "crossed"
g.check(99, 99, 101) == "back in time"
g.check(100, 99, 101) == ""  # the same time is fine
g.check(103, 109, 113) == "jump"
g.check(102, 108, 110) == ""  # the refused quote at 103 was not remembered
g.check(104, 97.9, 98.1) == "jump"
g.check(104, 98.5, 98.7) == ""
```

### Question
After the good quote 99 / 101 the middle is 100. A quote of 109 / 113 has the middle 111, eleven percent more, so it is a jump. The next one, 108 / 110, has 109 and is fine.

### Logic
1. First the rules that need only the quote itself, with "is it a number" at the very beginning. After that, comparisons can be trusted.
2. If there is no good quote yet, there is nothing to compare with, and the quote is good.
3. Compare the time with the last good time.
4. Compute the middle, and compare the distance to the last middle with the allowed share of the last middle.
5. Only when all rules are passed, remember time and middle.

### Code
```cpp
#include <cmath>
#include <string>

class Guard {
public:
    explicit Guard(double jump) : jump_(jump) {}

    std::string check(long time, double bid, double ask) {
        if (!std::isfinite(bid) || !std::isfinite(ask)) return "not a number";
        if (!(bid > 0 && ask > bid)) return "crossed";
        const double middle = (bid + ask) / 2;
        if (known_) {
            if (time < time_) return "back in time";
            if (std::abs(middle - middle_) > jump_ * middle_) return "jump";
        }
        known_ = true;
        time_ = time;
        middle_ = middle;
        return "";
    }

private:
    double jump_, middle_ = 0;
    long time_ = 0;
    bool known_ = false;
};
```
```py
import math

class Guard:
    def __init__(self, jump):
        self.jump, self.last = jump, None

    def check(self, time, bid, ask):
        if not (math.isfinite(bid) and math.isfinite(ask)):
            return "not a number"
        if not (bid > 0 and ask > bid):
            return "crossed"
        middle = (bid + ask) / 2
        if self.last is not None:
            if time < self.last[0]:
                return "back in time"
            if abs(middle - self.last[1]) > self.jump * self.last[1]:
                return "jump"
        self.last = time, middle
        return ""
```
One hole is left. If the price really falls by twenty percent and stays there, this guard refuses every quote from then on. So count the refusals: after several in a row that agree with each other, the world has changed and not the feed.

## Is this file like the others
hard | 17 | median, anomaly detection, data drift

Every evening a file arrives: a dict from the name of a column to a list of values, with `None` for missing ones. Write `surprises(history, today)`. `history` is a list of earlier files that all have the same columns. It returns a sorted list of pairs `(column, what)`:

- `(column, "gone")` if a column of the history is not in today's file, and `(column, "new")` for a column that the history does not have.
- For all other columns compute three measures: `"rows"` is the length of the list, `"missing"` is the share of `None`, and `"median"` is the median of the values that are there (skip this one if today has none).
- A measure is a surprise if its distance from the **usual** value is larger than 5 times the **usual distance**. The usual value is the median of this measure over the history. The usual distance is the median of the distances of the history from the usual value, but at least 1 percent of the usual value and at least 0.001.

```py starter
from statistics import median

def surprises(history, today):
    return []
```
```py tests
import random
rng = random.Random(3)
def file(n=200, price=100.0, lost=0.02, **more):
    prices = [None if rng.random() < lost else rng.gauss(price, 2) for _ in range(n)]
    return {"price": prices, "symbol_id": [i % 50 for i in range(n)], **more}
history = [file(rng.randint(195, 205), 100 + rng.gauss(0, 0.3)) for _ in range(20)]
surprises(history, file()) == []
surprises(history, file(n=100)) == [("price", "rows"), ("symbol_id", "rows")]  # half of the file is missing
surprises(history, file(price=10000.0)) == [("price", "median")]  # cents instead of dollars
surprises(history, file(lost=0.6)) == [("price", "missing")]
surprises(history, file(venue=["X"] * 200)) == [("venue", "new")]
surprises(history, {"symbol_id": [i % 50 for i in range(200)]}) == [("price", "gone")]
surprises(history, {"price": [None] * 200, "symbol_id": [i % 50 for i in range(200)]}) == [("price", "missing")]
surprises([{"a": [1.0, 2.0, 3.0]}] * 5, {"a": [1.0, 2.0, 3.0]}) == []  # a history without any movement
surprises([{"a": [1.0, 2.0, 3.0]}] * 5, {"a": [1.0, 2.2, 3.0]}) == [("a", "median")]
```

### Question
If the last twenty files had about 200 rows, sometimes 195, sometimes 205, then the usual value is 200 and the usual distance perhaps 3. Up to 15 rows more or less are normal. 100 rows are not.

### Logic
1. Write a function that turns one column into its measures. Leave the median out if there are no values.
2. Compare the sets of columns for "gone" and "new".
3. For each column that exists on both sides, and each measure of today: collect the same measure from all files of the history.
4. The usual value is their median. The usual distance is the median of the absolute differences from it, raised to the smallest allowed distance if necessary.
5. If today lies more than 5 usual distances away, note it.

Why medians and not mean and standard deviation? The history itself contains bad days. One file with a price in cents would blow up the standard deviation, and after that nothing is a surprise any more.

### Code
```py
from statistics import median

def measures(values):
    there = [v for v in values if v is not None]
    out = {"rows": len(values), "missing": 1 - len(there) / len(values) if values else 1.0}
    if there:
        out["median"] = median(there)
    return out

def surprises(history, today):
    before = [{name: measures(values) for name, values in f.items()} for f in history]
    known = set(history[0])
    out = [(name, "gone") for name in known - set(today)]
    out += [(name, "new") for name in set(today) - known]
    for name in known & set(today):
        for what, now in measures(today[name]).items():
            past = [f[name][what] for f in before if what in f[name]]
            if not past:
                continue
            usual = median(past)
            distance = max(median(abs(x - usual) for x in past), 0.01 * abs(usual), 0.001)
            if abs(now - usual) > 5 * distance:
                out.append((name, what))
    return sorted(out)
```
The smallest allowed distance matters. If a column never changes, its usual distance is 0, and without the floor every tiny change would be an alarm.
