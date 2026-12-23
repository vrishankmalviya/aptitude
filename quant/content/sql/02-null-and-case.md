---
title: NULL and CASE
about: Missing values that make rows vanish, and labels made on the fly
minutes: 25
tables: fills, orders, traders, instruments
---
`NULL` means "we do not know". It is not zero and not an empty text. Half of the quiet mistakes in reporting come from forgetting that.

## Unknown is not equal to anything

Comparing something with `NULL` gives neither true nor false but **unknown**. `WHERE` keeps a row only when the condition is true, so unknown rows disappear.

```sql run
SELECT fill_id, fee, fee < 0.5 AS small_fee, fee = NULL AS never_works
FROM fills
WHERE fill_id BETWEEN 503 AND 506;
```
```out
| fill_id | fee | small_fee | never_works |
| 503 | 0.50 | false | NULL |
| 504 | 1.20 | false | NULL |
| 505 | NULL | NULL | NULL |
| 506 | 0.60 | false | NULL |
```

Fill 505 has no fee. Is it smaller than 0.5? Nobody knows, so the answer is `NULL`. Now count what a filter and its opposite return:

```sql run
SELECT (SELECT COUNT(*) FROM fills) AS all_fills,
       (SELECT COUNT(*) FROM fills WHERE fee < 0.5) AS small,
       (SELECT COUNT(*) FROM fills WHERE fee >= 0.5) AS large;
```
```out
| all_fills | small | large |
| 21 | 10 | 9 |
```

Two fills are in neither group. When a report does not add up, look for `NULL` first.

| Expression | Result |
|---|---|
| `NULL = NULL` | unknown |
| `NULL <> 5` | unknown |
| `NULL AND false` | false |
| `NULL OR true` | true |
| `NOT NULL` | unknown |
| `x IS NULL` | always true or false |

To compare two columns that may both be missing, Postgres has `IS DISTINCT FROM`. It treats two `NULL`s as equal:

```sql run
SELECT symbol, sector
FROM instruments
WHERE sector IS DISTINCT FROM 'Tech'
ORDER BY symbol;
```
```out
| symbol | sector |
| GLD | NULL |
| JPM | Banks |
| SHEL | Energy |
| XOM | Energy |
```

With `sector <> 'Tech'` the gold trust would be missing, because its sector is unknown.

## Give it a value

`COALESCE` returns its first argument that is not `NULL`. `NULLIF(a, b)` does the opposite: it returns `NULL` when both are equal, and it is the usual protection against division by zero.

```sql run
SELECT fill_id, qty, fee,
       COALESCE(fee, 0) AS fee_or_zero,
       ROUND(10000 * COALESCE(fee, 0) / NULLIF(qty * price, 0), 2) AS fee_bps
FROM fills
WHERE fill_id BETWEEN 503 AND 506;
```
```out
| fill_id | qty | fee | fee_or_zero | fee_bps |
| 503 | 50 | 0.50 | 0.50 | 0.24 |
| 504 | 120 | 1.20 | 1.20 | 0.95 |
| 505 | 80 | NULL | 0 | 0.00 |
| 506 | 60 | 0.60 | 0.60 | 0.52 |
```

Think before you write 0. "No fee was charged" and "the fee has not arrived yet" are different facts, and only the first one is a zero.

## Averages skip what is missing

```sql run
SELECT COUNT(*) AS fills,
       COUNT(fee) AS with_fee,
       ROUND(AVG(fee), 4) AS avg_known,
       ROUND(AVG(COALESCE(fee, 0)), 4) AS avg_all
FROM fills;
```
```out
| fills | with_fee | avg_known | avg_all |
| 21 | 19 | 0.4974 | 0.4500 |
```

`COUNT(*)` counts rows, `COUNT(fee)` counts values. All other aggregates ignore `NULL` too. Which of the two averages is right depends on what a missing fee means.

## The NOT IN trap

Which traders manage nobody? This looks right and returns nothing:

```sql run
SELECT name
FROM traders
WHERE trader_id NOT IN (SELECT manager_id FROM traders);
```
```out
| name |
(no rows)
```

The list on the right contains a `NULL`, because Asha has no manager. `5 NOT IN (1, 2, NULL)` means "5 is not 1, and not 2, and not unknown", and the last part is unknown. So no row ever passes. `NOT EXISTS` has no such problem:

```sql run
SELECT t.name
FROM traders t
WHERE NOT EXISTS (SELECT 1 FROM traders r WHERE r.manager_id = t.trader_id)
ORDER BY t.name;
```
```out
| name |
| Chen |
| Eli |
| Farah |
| Gus |
```

## CASE makes decisions

`CASE` works through its conditions from top to bottom and takes the first one that is true. Without `ELSE` the rest becomes `NULL`.

```sql run
SELECT order_id, symbol, side, qty,
       CASE WHEN side = 'BUY' THEN qty ELSE -qty END AS signed_qty,
       CASE WHEN limit_price IS NULL THEN 'market'
            WHEN qty * limit_price >= 25000 THEN 'large limit'
            ELSE 'limit' END AS kind
FROM orders
WHERE order_id BETWEEN 101 AND 106
ORDER BY order_id;
```
```out
| order_id | symbol | side | qty | signed_qty | kind |
| 101 | AAPL | BUY | 100 | 100 | limit |
| 102 | MSFT | BUY | 50 | 50 | market |
| 103 | XOM | BUY | 300 | 300 | large limit |
| 104 | GLD | BUY | 80 | 80 | market |
| 105 | MSFT | SELL | 20 | -20 | limit |
| 106 | AAPL | SELL | 60 | -60 | limit |
```

`CASE` is an expression, so it can stand anywhere a value can: in `ORDER BY` for a custom order, and inside `SUM` to count only some rows. You will use the second one constantly.

## Where NULL goes when you sort

Postgres puts `NULL` last when sorting upwards and first when sorting downwards. Other databases do it differently, so say what you want with `NULLS FIRST` or `NULLS LAST`.

> "What does `COUNT(column)` count?" and "why does `NOT IN` return nothing?" are asked in almost every SQL screening. Explain the unknown and you have answered both.

# Practice

## Signed quantity
easy | 5 | CASE

For every order return `order_id`, `symbol` and `signed_qty`: the quantity as a positive number for a buy and as a negative number for a sell. Sort by `order_id`.

### Question
Order 101 buys 100, so it shows 100. Order 106 sells 60, so it shows -60.

### Logic
1. Take every row of `orders`. Nothing is filtered.
2. Decide per row by the side: keep the quantity or put a minus in front.
3. Name the column and sort.

### Code
```sql
SELECT order_id, symbol,
       CASE WHEN side = 'BUY' THEN qty ELSE -qty END AS signed_qty
FROM orders
ORDER BY order_id;
```
With signed numbers, positions and cash become simple sums. Most desks do this once, in a view, so that nobody has to remember it.

## Everything outside tech
easy | 6 | NULL, filtering

List `symbol` and `sector` of all instruments that are not in the sector `Tech`. Instruments without a sector belong in the list, with the text `Unknown` in their place. Sort by symbol.

### Question
"Not in tech" covers other sectors and the ones where nothing is entered. A plain `<>` drops the second group.

### Logic
1. Keep a row when the sector differs from `Tech` **or** is missing.
2. Replace a missing sector with the text.
3. Sort by symbol.

### Code
```sql
SELECT symbol, COALESCE(sector, 'Unknown') AS sector
FROM instruments
WHERE sector IS DISTINCT FROM 'Tech'
ORDER BY symbol;
```
```sql alt
SELECT symbol, COALESCE(sector, 'Unknown') AS sector
FROM instruments
WHERE sector <> 'Tech' OR sector IS NULL
ORDER BY symbol;
```
Filter on the original column. A filter on `COALESCE(sector, 'Unknown')` works too, but it stops the database from using an index on `sector`.

## Who manages nobody
medium | 8 | NOT IN, NULL, debugging
kind: bug

This should list the traders who have nobody reporting to them. It returns no rows at all. Click the line that is to blame, then fix the query. Return `name`, sorted.

```sql buggy
SELECT name
FROM traders
WHERE trader_id NOT IN
      (SELECT manager_id FROM traders)  --!bug
ORDER BY name;
```

### Question
Look at the values the inner query returns. One of them is special.

### Logic
Traders at the top have no manager, so the inner list contains `NULL`. `x NOT IN (..., NULL)` can never be true: it would require "x differs from an unknown value". Either take the `NULL` out of the list or use `NOT EXISTS`.

### Code
```sql
SELECT t.name
FROM traders t
WHERE NOT EXISTS (SELECT 1 FROM traders r WHERE r.manager_id = t.trader_id)
ORDER BY t.name;
```
```sql alt
SELECT name
FROM traders
WHERE trader_id NOT IN (SELECT manager_id FROM traders WHERE manager_id IS NOT NULL)
ORDER BY name;
```
Make `NOT EXISTS` your habit. The `NOT IN` version works until the day somebody enters the first missing value.

## Two averages
medium | 7 | aggregates, NULL

Return one row about `fills` with four columns: `fills` (number of rows), `missing` (rows without a fee), `avg_known` (average of the known fees) and `avg_all` (average when a missing fee counts as zero). Round both averages to 4 decimals.

### Question
With fees of 0.6, 0.4 and one missing, `avg_known` is 0.5 and `avg_all` is 0.3333.

### Logic
1. `COUNT(*)` gives all rows and `COUNT(fee)` only the known ones. Their difference is the number missing.
2. `AVG(fee)` skips missing values by itself.
3. For the second average, turn missing values into 0 before averaging.

### Code
```sql
SELECT COUNT(*) AS fills,
       COUNT(*) - COUNT(fee) AS missing,
       ROUND(AVG(fee), 4) AS avg_known,
       ROUND(AVG(COALESCE(fee, 0)), 4) AS avg_all
FROM fills;
```
`ROUND(..., 4)` with a number of digits works on `numeric` in Postgres and not on `double precision`. Prices and fees should be `numeric` anyway.

## A label with an order
medium | 9 | CASE, sorting

Return `order_id`, `status` and a column `state`: `'open'` for `NEW` and `PARTIAL`, `'done'` for `FILLED`, and `'dead'` for everything else. Show open orders first, then done, then dead, and within each group the largest quantity first, then by `order_id`.

### Question
The text sorts as dead, done, open in the alphabet. You need open, done, dead. The quantity decides the order within a group, although it is not one of the columns.

### Logic
1. Build the label with `CASE`.
2. For the sort, turn the state into a number with a second `CASE`: open is 1, done is 2, dead is 3.
3. Then sort by quantity from large to small, then by id. `ORDER BY` may use columns that you do not select.

### Code
```sql
SELECT order_id, status,
       CASE WHEN status IN ('NEW', 'PARTIAL') THEN 'open'
            WHEN status = 'FILLED' THEN 'done'
            ELSE 'dead' END AS state
FROM orders
ORDER BY CASE WHEN status IN ('NEW', 'PARTIAL') THEN 1
              WHEN status = 'FILLED' THEN 2
              ELSE 3 END,
         qty DESC, order_id;
```
In Postgres `ORDER BY` may use the name `state` on its own, but not inside another expression. That is why the `CASE` is repeated here.
