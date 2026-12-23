---
title: Select, filter and sort
about: Ask one table a precise question
minutes: 25
tables: orders, instruments, prices
---
Every number on a trading desk sits in a table somewhere. SQL is how you ask for it. You describe the rows you want and the database works out how to find them. The examples run on Postgres.

## Columns and rows

`SELECT` picks columns, `FROM` names the table, `WHERE` keeps the rows that pass a test.

```sql run
SELECT order_id, symbol, side, qty
FROM orders
WHERE side = 'SELL' AND qty >= 60;
```
```out
| order_id | symbol | side | qty |
| 106 | AAPL | SELL | 60 |
| 110 | XOM | SELL | 100 |
| 118 | MSFT | SELL | 80 |
| 119 | AAPL | SELL | 70 |
```

Text goes in single quotes. Double quotes mean something else in SQL: the name of a column or table.

You can compute new columns and name them with `AS`. The name is what your colleagues and your Python code will see, so give one to every expression.

```sql run
SELECT order_id, symbol, qty, limit_price,
       qty * limit_price AS notional
FROM orders
WHERE symbol = 'AAPL';
```
```out
| order_id | symbol | qty | limit_price | notional |
| 101 | AAPL | 100 | 190.50 | 19050.00 |
| 106 | AAPL | 60 | 192.00 | 11520.00 |
| 112 | AAPL | 30 | NULL | NULL |
| 119 | AAPL | 70 | 195.00 | 13650.00 |
```

Order 112 has an empty notional. Its limit price is `NULL`, which means "no value", and arithmetic with `NULL` gives `NULL`. There is a whole module on that next.

## Conditions you will use every day

| Write | Meaning |
|---|---|
| `side = 'BUY'` | equal |
| `status <> 'FILLED'` | not equal |
| `qty BETWEEN 50 AND 100` | 50 and 100 are both included |
| `symbol IN ('AAPL', 'MSFT')` | any of these |
| `name LIKE 'J%'` | starts with J. `_` stands for one character |
| `limit_price IS NULL` | no value. `= NULL` never matches |

`AND` binds tighter than `OR`. Without brackets the next query would return every AAPL order, whatever its status:

```sql run
SELECT order_id, symbol, status
FROM orders
WHERE (symbol = 'AAPL' OR symbol = 'XOM') AND status <> 'FILLED';
```
```out
| order_id | symbol | status |
| 103 | XOM | PARTIAL |
| 116 | XOM | CANCELLED |
```

## Dates and times

A timestamp compared with a date means midnight at the start of that date. That makes `BETWEEN` a trap: the end day is cut off at 00:00.

```sql run
SELECT order_id, placed_at
FROM orders
WHERE placed_at BETWEEN '2026-01-05' AND '2026-01-06';
```
```out
| order_id | placed_at |
| 101 | 2026-01-05 09:30:15 |
| 102 | 2026-01-05 09:31:00 |
| 103 | 2026-01-05 10:00:00 |
| 104 | 2026-01-05 14:00:00 |
```

The orders placed during 6 January are missing. Ask for a **half-open range** instead: from the start, up to but not including the day after the end.

```sql run
SELECT order_id, placed_at
FROM orders
WHERE placed_at >= '2026-01-05' AND placed_at < '2026-01-07';
```
```out
| order_id | placed_at |
| 101 | 2026-01-05 09:30:15 |
| 102 | 2026-01-05 09:31:00 |
| 103 | 2026-01-05 10:00:00 |
| 104 | 2026-01-05 14:00:00 |
| 105 | 2026-01-06 09:35:00 |
| 106 | 2026-01-06 11:00:00 |
| 107 | 2026-01-06 11:30:00 |
```

Use this pattern everywhere. It works for days, months and milliseconds, and it never counts a row twice when two ranges sit side by side.

## Sorting and taking the first few

A table has no order of its own. Without `ORDER BY` the database may return rows in any order, and that order can change overnight.

```sql run
SELECT order_id, symbol, qty
FROM orders
ORDER BY qty DESC, order_id
LIMIT 5;
```
```out
| order_id | symbol | qty |
| 103 | XOM | 300 |
| 108 | JPM | 150 |
| 101 | AAPL | 100 |
| 110 | XOM | 100 |
| 104 | GLD | 80 |
```

The second sort column matters. Several orders can share a quantity, and without a tie-breaker "the top five" is not a fixed answer. Always end the sort with something unique.

## The order things really happen in

You write `SELECT` first, but the database runs it late:

1. `FROM` finds the table
2. `WHERE` drops rows
3. `SELECT` computes the columns
4. `ORDER BY` sorts
5. `LIMIT` cuts

So a name made in `SELECT` does not exist yet in `WHERE`, but it does in `ORDER BY`.

```sql run fails
SELECT order_id, qty * limit_price AS notional
FROM orders
WHERE notional > 20000;
```
```out
ERROR: column "notional" does not exist
```

Repeat the expression in `WHERE`, or wrap the query in another one. The later module on subqueries shows how.

## No duplicates

`DISTINCT` applies to the whole row, not only to the first column.

```sql run
SELECT DISTINCT symbol, side
FROM orders
WHERE symbol IN ('AAPL', 'JPM', 'GLD')
ORDER BY symbol, side;
```
```out
| symbol | side |
| AAPL | BUY |
| AAPL | SELL |
| GLD | BUY |
| GLD | SELL |
| JPM | BUY |
| JPM | SELL |
```

> When a query returns duplicates you did not expect, find out why before adding `DISTINCT`. It usually hides a join that is wrong.

# Practice

## Large buy orders
easy | 5 | filtering, sorting

List the buy orders for at least 80 shares: `order_id`, `symbol`, `qty`. Largest first. Orders of equal size go by `order_id`.

### Question
Keep a row when two things are both true: the side is `BUY`, and the quantity is 80 or more. "At least" includes 80 itself. Then sort by size from large to small, and break ties by id.

### Logic
1. Start from `orders`.
2. Filter on both conditions, joined by `AND`.
3. Pick the three columns.
4. Sort by quantity descending, then by id ascending.

### Code
```sql
SELECT order_id, symbol, qty
FROM orders
WHERE side = 'BUY' AND qty >= 80
ORDER BY qty DESC, order_id;
```
`DESC` applies only to the column it follows. `order_id` still goes upwards.

## Market orders in tech names
easy | 6 | NULL, IN

A market order has no limit price. List `order_id`, `symbol` and `side` of the market orders in AAPL, MSFT or NVDA, by `order_id`.

### Question
In this table a market order is stored with `limit_price` empty (`NULL`). You need the rows where it is missing and the symbol is one of three.

### Logic
1. "Is missing" is written `IS NULL`. An equals sign never matches a missing value.
2. "One of these" is written `IN (...)`.
3. Join the two with `AND` and sort.

### Code
```sql
SELECT order_id, symbol, side
FROM orders
WHERE limit_price IS NULL
  AND symbol IN ('AAPL', 'MSFT', 'NVDA')
ORDER BY order_id;
```
`limit_price = NULL` runs without an error and returns nothing. That silence is what makes it dangerous.

## Orders of the first week
medium | 7 | dates, ranges

Return `order_id` and `placed_at` for every order placed from 1 to 7 January 2026 or from 1 to 7 March 2026, oldest first. The whole 7th counts in both months.
```sql hidden
INSERT INTO orders VALUES (302, 2, 'AAPL', 'BUY', 10, 180, 'NEW', '2026-01-01 00:00:00'), (301, 2, 'AAPL', 'BUY', 10, 180, 'NEW', '2026-01-01 00:00:00'), (303, 2, 'AAPL', 'BUY', 10, 180, 'NEW', '2026-01-08 00:00:00');
```

### Question
`placed_at` holds a date and a time. An order at 15:00 on the 7th belongs in the answer, and one at 00:00 on the 8th does not.

### Logic
1. Write each week as a half-open range: `>=` the first day and `<` the day after the last.
2. Put each range in brackets and join the two with `OR`.
3. Sort by the timestamp, then by id for ties.

### Code
```sql
SELECT order_id, placed_at
FROM orders
WHERE (placed_at >= '2026-01-01' AND placed_at < '2026-01-08')
   OR (placed_at >= '2026-03-01' AND placed_at < '2026-03-08')
ORDER BY placed_at, order_id;
```
`BETWEEN '2026-01-01' AND '2026-01-07'` would stop at midnight and lose the whole of the 7th.

## The brackets bug
medium | 8 | AND, OR, debugging
kind: bug

The desk asked for NVDA and MSFT orders that are still open or were cut short, meaning the status is `NEW`, `PARTIAL` or `CANCELLED`. The report also shows filled orders. Click the line that causes it, then fix the query.

```sql buggy
SELECT order_id, symbol, status
FROM orders
WHERE symbol = 'NVDA' OR symbol = 'MSFT'  --!bug
  AND status IN ('NEW', 'PARTIAL', 'CANCELLED')
ORDER BY order_id;
```

### Question
Read the filter the way the database does, not the way it is laid out. Which rows pass?

### Logic
`AND` is applied before `OR`. The database reads: symbol is NVDA, **or** (symbol is MSFT **and** the status is open). Every NVDA order passes, filled or not. Brackets around the two symbols fix it, and `IN` avoids the problem altogether.

### Code
```sql
SELECT order_id, symbol, status
FROM orders
WHERE symbol IN ('NVDA', 'MSFT')
  AND status IN ('NEW', 'PARTIAL', 'CANCELLED')
ORDER BY order_id;
```
Line breaks and indentation mean nothing to the database. When a filter mixes `AND` and `OR`, always write the brackets.

## The third largest order
hard | 12 | OFFSET, ties, interview

Return the third largest **distinct** order quantity as a single column named `qty`.

### Question
If the quantities are 300, 150, 150, 100, 80, the distinct sizes from the top are 300, 150, 100. The answer is 100, not 150.

### Logic
1. Make the list of different quantities.
2. Sort it from large to small.
3. Skip two and take one.

### Code
```sql
SELECT DISTINCT qty
FROM orders
ORDER BY qty DESC
LIMIT 1 OFFSET 2;
```
```sql alt
SELECT MAX(qty) AS qty
FROM orders
WHERE qty < (SELECT MAX(qty) FROM orders
             WHERE qty < (SELECT MAX(qty) FROM orders));
```
"Second highest salary" is the same question in other clothes. Say what should happen with ties before you write it, because the interviewer is waiting for that. Another good answer uses `DENSE_RANK`, which comes in the window functions module.
