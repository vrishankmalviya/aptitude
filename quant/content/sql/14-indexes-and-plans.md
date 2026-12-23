---
title: Indexes and plans
about: Why the same query takes a millisecond or an hour, and how to find out which
minutes: 35
tables: orders, fills, prices, ticks
---
You say what you want and the database decides how to get it. When it decides badly, or has no good way, a query that was fine with a thousand rows takes an hour with a billion. This module shows how to look inside.

## What an index is

An index is a sorted copy of one or more columns with a pointer to each row. Finding a value in it works like finding a word in a dictionary: about 30 steps for a billion rows. Without an index the database reads every row.

The price: every insert and update must also maintain each index, and indexes need space. A table that takes ticks all day should have few of them.

## EXPLAIN shows the plan

```sql setup
CREATE TABLE trades AS
SELECT n AS trade_id,
       (ARRAY['AAPL','MSFT','NVDA','JPM','XOM'])[1 + n % 5] AS symbol,
       TIMESTAMP '2026-01-05 09:30' + n * INTERVAL '1 second' AS traded_at,
       100 + (n * 7919 % 1000) / 100.0 AS price
FROM generate_series(1, 20000) AS n;
ANALYZE trades;
```

The table `trades` in these examples has 20,000 rows and no index yet.

```sql run
EXPLAIN (COSTS OFF) SELECT * FROM trades WHERE trade_id = 777;

CREATE INDEX trades_id ON trades (trade_id);

EXPLAIN (COSTS OFF) SELECT * FROM trades WHERE trade_id = 777;
```
```out
| QUERY PLAN |
| Seq Scan on trades |
|   Filter: (trade_id = 777) |
CREATE INDEX
| QUERY PLAN |
| Index Scan using trades_id on trades |
|   Index Cond: (trade_id = 777) |
```

`Seq Scan` reads the whole table. `Index Scan` jumps to the place. `EXPLAIN ANALYZE` also runs the query and shows real times and row counts. Read a plan from the inside out, and look for the step where the **estimated** number of rows is far from the **actual** one. That is usually where the bad decision was made.

## The order of columns

An index on `(symbol, traded_at)` is sorted by symbol first and by time within a symbol, like a phone book by last name and first name. It answers three kinds of question very well:

- one symbol
- one symbol and a range of time
- one symbol in time order, for example the last ten trades

It does not help with "all trades at 10:00", as a phone book does not help to find everybody called Maria.

```sql run
CREATE INDEX trades_symbol_time ON trades (symbol, traded_at);

EXPLAIN (COSTS OFF)
SELECT traded_at, price FROM trades
WHERE symbol = 'AAPL'
ORDER BY traded_at DESC
LIMIT 10;
```
```out
CREATE INDEX
| QUERY PLAN |
| Limit |
|   ->  Index Scan Backward using trades_symbol_time on trades |
|         Index Cond: (symbol = 'AAPL'::text) |
```

There is no `Sort` step. The database goes to the end of the AAPL entries, walks backwards and stops after ten. The rule for the column order: columns compared with `=` first, then the one with a range or the sort.

## Do not hide the column

The index is sorted by `traded_at`, not by some function of it. Wrap the column and the index is useless:

```sql run
CREATE INDEX trades_time ON trades (traded_at);

EXPLAIN (COSTS OFF) SELECT COUNT(*) FROM trades WHERE date_trunc('minute', traded_at) = '2026-01-05 10:00';

EXPLAIN (COSTS OFF) SELECT COUNT(*) FROM trades WHERE traded_at >= '2026-01-05 10:00' AND traded_at < '2026-01-05 10:01';
```
```out
CREATE INDEX
| QUERY PLAN |
| Aggregate |
|   ->  Seq Scan on trades |
|         Filter: (date_trunc('minute'::text, traded_at) = '2026-01-05 10:00:00'::timestamp without time zone) |
| QUERY PLAN |
| Aggregate |
|   ->  Index Only Scan using trades_time on trades |
|         Index Cond: ((traded_at >= '2026-01-05 10:00:00'::timestamp without time zone) AND (traded_at < '2026-01-05 10:01:00'::timestamp without time zone)) |
```

Both queries return the same number. Leave the column alone on one side and do the work on the other. The same goes for `price * 1.1 > 200`, which should be `price > 200 / 1.1`, and for `UPPER(symbol) = 'AAPL'`. People call a condition that can use an index **sargable**.

## When a full scan is right

If you ask for a third of the table, reading everything once is cheaper than jumping back and forth. The database estimates this from statistics. An index is for finding a **few** rows.

| Situation | Index |
|---|---|
| `WHERE id = ?` | on `id`, comes with the primary key |
| latest row per symbol | `(symbol, time)` |
| foreign key joins | on the column that points elsewhere. It is not created for you |
| a rare status in a huge table | partial: `ON orders (placed_at) WHERE status = 'NEW'` |
| query needs only two columns | covering: `(symbol, traded_at) INCLUDE (price)` |

## Paging without OFFSET

`OFFSET 100000` reads a hundred thousand rows and throws them away. Remember the last key you showed and ask for the ones after it: `WHERE trade_id > 100050 ORDER BY trade_id LIMIT 50`. Every page is then equally fast.

## One question instead of a thousand

The slowest query is often in the program: a loop that asks for the price of each of 1,000 orders. Every round trip takes half a millisecond or more, even when the database needs almost no time. Send one query with a join.

> "This query is slow. What do you do?" Start with the plan, not with an index. Say what you look for: full scans of large tables, wrong row estimates, sorts and hash tables that spill to disk, functions on columns. Then name the price of the fix.

# Practice

## How deep is the tree
easy | 4 | binary search, mental maths
kind: number
answer: 30
tolerance: 0

If an index were a plain binary search over one billion sorted values, how many comparisons would one lookup take at most?

### Question
Each comparison halves what is left. How often can you halve a billion until one value remains?

### Logic
2 to the 10 is about a thousand. A billion is a thousand times a thousand times a thousand, so 2 to the 30.

### Code
```sql
SELECT CEIL(LOG(2, 1000000000)) AS comparisons;
```
Real indexes are B-trees with hundreds of entries per page, so they read only four or five pages for a billion rows. The upper ones are nearly always in memory.

## Free the column
medium | 9 | sargable, dates
avoid: ::\s*date, date_trunc, extract, cast, limit_price\s*\*

This query is correct but cannot use an index on `placed_at` or `limit_price`. Rewrite it so that both columns stand alone in the filter. The result must stay the same. Return `order_id`, sorted.

```sql
SELECT order_id FROM orders
WHERE placed_at::date = '2026-01-07' AND limit_price * 1.01 > 180
   OR placed_at::date = '2026-03-06' AND limit_price * 1.01 > 180
ORDER BY order_id;
```
```sql hidden
INSERT INTO orders VALUES (302, 2, 'AAPL', 'BUY', 10, 190, 'NEW', '2026-01-07 00:00:00'), (301, 2, 'AAPL', 'BUY', 10, 190, 'NEW', '2026-01-08 00:00:00');
```

### Question
"The date part equals 7 January" and "between two midnights" describe the same rows. The second form leaves the column untouched. The same goes for moving the factor to the other side.

### Logic
1. A day is a half-open range: from its midnight up to, but not including, the next one.
2. Divide 180 by 1.01 instead of multiplying the column.
3. The price condition applies to both days, so put the two ranges in brackets.

### Code
```sql
SELECT order_id
FROM orders
WHERE ((placed_at >= '2026-01-07' AND placed_at < '2026-01-08')
    OR (placed_at >= '2026-03-06' AND placed_at < '2026-03-07'))
  AND limit_price > 180 / 1.01
ORDER BY order_id;
```
An index on an expression, such as `ON orders ((placed_at::date))`, is another way out. It helps only queries that use exactly this expression.

## The right index
medium | 10 | index design

The desk asks this all day long: "the last ten trades of one symbol, newest first". Create **one** index on `ticks` that serves the query without a sort. The table has columns `tick_id`, `symbol`, `traded_at`, `price` and `qty`. Give it the name `ticks_by_symbol_time`.

```sql verify
SELECT indexdef LIKE '%(symbol, traded_at%' AS right_columns, COUNT(*) AS indexes
FROM pg_indexes WHERE tablename = 'ticks' AND indexname = 'ticks_by_symbol_time' GROUP BY 1;
```

### Question
The query compares `symbol` with one value and sorts by `traded_at`. Which of the two must come first in the index?

### Logic
1. The column that is compared with `=` comes first. All entries of one symbol then lie side by side.
2. The column of the sort comes second. Within the symbol the entries are in time order, and the database can walk backwards from the end and stop after ten.

An index on `(traded_at, symbol)` would mix all symbols, and the database would have to pick through them.

### Code
```sql
CREATE INDEX ticks_by_symbol_time ON ticks (symbol, traded_at DESC);
```
`DESC` is optional here, because an index can be read in both directions. It matters when you sort by two columns in different directions.

## Pages without counting
medium | 9 | paging, keys
avoid: offset

A screen shows orders newest first, five per page. The last order on the current page was placed at `2026-01-12 14:30:00` and has the id 114. Return the **next** page: `order_id`, `placed_at`, sorted by `placed_at` descending, then `order_id` descending. Do not use `OFFSET`.
```sql hidden
INSERT INTO orders (order_id, trader_id, symbol, side, qty, status, placed_at)
SELECT id, 2, 'AAPL', 'BUY', 10, 'NEW', t::timestamp
FROM (VALUES (115, '2026-01-12 14:30:00'), (110, '2026-01-12 14:30:00'), (114, '2026-01-12 14:30:00'), (120, '2026-01-09 10:00:00'), (101, '2026-01-09 11:00:00'),
             (108, '2026-01-09 10:00:00'), (130, '2026-01-05 09:30:00'), (99, '2026-01-08 10:00:00'), (98, '2026-01-02 10:00:00')) AS v (id, t);
```

### Question
The next page starts right after the row (2026-01-12 14:30:00, 114). An order with the same time and a **lower** id comes after it as well.

### Logic
1. "After" in this sort order means: an earlier time, or the same time and a smaller id.
2. Postgres can compare two columns at once: `(placed_at, order_id) < (..., 114)`.
3. Sort in the same order as the screen and take five.

### Code
```sql
SELECT order_id, placed_at
FROM orders
WHERE (placed_at, order_id) < (TIMESTAMP '2026-01-12 14:30:00', 114)
ORDER BY placed_at DESC, order_id DESC
LIMIT 5;
```
This is called keyset paging. It also stays correct when new orders arrive while somebody is reading. With `OFFSET` the rows shift, and one of them is shown twice.

## Too many questions
hard | 13 | N+1, joins, interview

A program runs one query to get the filled orders and then, for every order, another one for its fills and one more for the day's close. Write the **single** query that replaces them. For each `FILLED` order return `order_id`, `symbol`, `filled` (sum of its fills), `last_fill` (time of its last fill) and `close_px` (the close of that symbol on the day of the last fill, `NULL` if there is none). Sort by `order_id`.

### Question
If there are 1,000 filled orders, the program sends 2,001 queries. Everything they bring back fits into one.

### Logic
1. Reduce the fills to one row per order: total and latest time.
2. Join them to the filled orders. A filled order always has fills.
3. Join the prices on symbol and on the date of the last fill, from the left, because a price may be missing.

### Code
```sql
SELECT o.order_id, o.symbol, f.filled, f.last_fill, p.close_px
FROM orders o
JOIN (SELECT order_id, SUM(qty) AS filled, MAX(filled_at) AS last_fill
      FROM fills
      GROUP BY order_id) f ON f.order_id = o.order_id
LEFT JOIN prices p ON p.symbol = o.symbol AND p.trade_date = f.last_fill::date
WHERE o.status = 'FILLED'
ORDER BY o.order_id;
```
This pattern has a name, "N+1 queries", and it is the most common reason for slow applications. The database is not slow at all, it is asked too often. `f.last_fill::date` stands on the side that is already computed, so the index on `prices` can still be used.
