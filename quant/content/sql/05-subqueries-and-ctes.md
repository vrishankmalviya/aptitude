---
title: Subqueries and CTEs
about: Build a hard question out of small answers
minutes: 30
tables: orders, fills, prices, traders
---
Big questions are several small ones in a row. A query can use the result of another query as if it were a table or a single value, and `WITH` lets you give each step a name.

## A query that returns one value

```sql run
SELECT order_id, symbol, qty,
       qty - (SELECT ROUND(AVG(qty)) FROM orders) AS above_average
FROM orders
WHERE qty > (SELECT AVG(qty) FROM orders)
ORDER BY qty DESC, order_id
LIMIT 4;
```
```out
| order_id | symbol | qty | above_average |
| 103 | XOM | 300 | 231 |
| 108 | JPM | 150 | 81 |
| 101 | AAPL | 100 | 31 |
| 110 | XOM | 100 | 31 |
```

The inner query runs first and gives a single number. If it ever returned two rows, the database would raise an error.

## A query as a table

You cannot average a count directly, because an aggregate inside an aggregate is not allowed. Do it in two steps:

```sql run
SELECT ROUND(AVG(orders), 2) AS orders_per_trader, MAX(orders) AS most
FROM (SELECT trader_id, COUNT(*) AS orders
      FROM orders
      GROUP BY trader_id) per_trader;
```
```out
| orders_per_trader | most |
| 4.00 | 6 |
```

## WITH gives steps a name

The same thing reads from top to bottom when you use a common table expression, CTE for short.

```sql run
WITH filled AS (
    SELECT order_id, SUM(qty) AS shares, SUM(qty * price) AS money
    FROM fills
    GROUP BY order_id
),
priced AS (
    SELECT o.order_id, o.symbol, o.side, f.shares, f.money / f.shares AS avg_price
    FROM orders o
    JOIN filled f ON f.order_id = o.order_id
)
SELECT symbol, side, shares, ROUND(avg_price, 3) AS avg_price
FROM priced
WHERE symbol = 'NVDA'
ORDER BY side;
```
```out
| symbol | side | shares | avg_price |
| NVDA | BUY | 40 | 129.938 |
| NVDA | SELL | 40 | 134.600 |
```

Each step can use the ones before it. When a result looks wrong, select from the first step alone, then from the second, until you see where it goes off. That is the best reason to write queries this way.

## Correlated subqueries

An inner query may use a column of the outer row. It then runs, in effect, once per outer row. Here it finds the last close of each symbol:

```sql run
SELECT p.symbol, p.trade_date, p.close_px
FROM prices p
WHERE p.trade_date = (SELECT MAX(x.trade_date) FROM prices x WHERE x.symbol = p.symbol)
ORDER BY p.symbol;
```
```out
| symbol | trade_date | close_px |
| AAPL | 2026-02-06 | 197.66 |
| GLD | 2026-02-06 | 184.89 |
| MSFT | 2026-02-06 | 407.66 |
| NVDA | 2026-02-06 | 135.95 |
| XOM | 2026-02-06 | 105.25 |
```

Read it as: keep a bar if its date is the latest date **of its own symbol**. `x.symbol = p.symbol` is the connection. Leave it out and you compare with the latest date of all symbols.

## EXISTS and IN

`EXISTS` asks whether a query returns at least one row. It stops at the first one it finds.

```sql run
SELECT t.name
FROM traders t
WHERE EXISTS (SELECT 1 FROM orders o WHERE o.trader_id = t.trader_id AND o.symbol = 'XOM')
ORDER BY t.name;
```
```out
| name |
| Ben |
| Chen |
```

A join would list Ben once per XOM order. `EXISTS` never multiplies rows. Use it whenever you need a yes or no and no column from the other table.

## A name is looked up from the inside out

This query contains a mistake that no database reports:

```sql run
SELECT COUNT(*) AS orders
FROM orders
WHERE order_id IN (SELECT order_id FROM traders);
```
```out
| orders |
| 20 |
```

`traders` has no column `order_id`. So the database takes the one from the outer query, and every order is "in" the list, because it is compared with itself. With prefixes, as in `SELECT t.order_id FROM traders t`, you would have received an error. Always use them in subqueries.

> When you get a hard question in an interview, name the steps before you write: "first the fills per order, then the price per symbol, then the ranking". Each becomes a CTE, and you get credit for the plan even if a detail goes wrong.

# Practice

## Larger than average
easy | 6 | scalar subquery

Return `order_id`, `symbol` and `qty` of the orders that are larger than the average order. Largest first, then by `order_id`.

### Question
The average is one number over all orders. Compare every order with it.

### Logic
1. Work out the average in a query of its own.
2. Use it in the filter, in brackets.
3. Sort.

You cannot write `WHERE qty > AVG(qty)`, because `WHERE` looks at one row at a time.

### Code
```sql
SELECT order_id, symbol, qty
FROM orders
WHERE qty > (SELECT AVG(qty) FROM orders)
ORDER BY qty DESC, order_id;
```
"Larger than the average **of its symbol**" would need `WHERE x.symbol = o.symbol` inside, and names for both tables.

## From the first bar to the last
medium | 9 | latest per group

For every symbol in `prices` compare its first bar with its last. Return `symbol`, `first_close`, `last_close` and `change_pct`, the change in percent rounded to 2 decimals. Leave out symbols that have only one bar. Sort by `symbol`.

### Question
For a symbol that starts at 200 and ends at 210 the change is 5.00 percent. The dates differ between symbols, so you have to find them per symbol.

### Logic
1. First step: per symbol the earliest and the latest date. Drop symbols where both are the same.
2. Join `prices` to this twice, once on the first date and once on the last.
3. Compute the change from the two closes.

### Code
```sql
WITH span AS (
    SELECT symbol, MIN(trade_date) AS first_day, MAX(trade_date) AS last_day
    FROM prices
    GROUP BY symbol
    HAVING MIN(trade_date) < MAX(trade_date)
)
SELECT s.symbol,
       a.close_px AS first_close,
       b.close_px AS last_close,
       ROUND(100 * (b.close_px / a.close_px - 1), 2) AS change_pct
FROM span s
JOIN prices a ON a.symbol = s.symbol AND a.trade_date = s.first_day
JOIN prices b ON b.symbol = s.symbol AND b.trade_date = s.last_day
ORDER BY s.symbol;
```
First and last day are looked up per symbol, so the periods can differ. When you compare symbols, show the two dates next to the change.

## Every order seems filled
medium | 9 | EXISTS, name lookup, debugging
kind: bug

This should list the orders that have no fill. It returns nothing, although order 111, for example, never traded. Click the line that is wrong, then fix the query. Return `order_id`, sorted.

```sql buggy
SELECT order_id
FROM orders
WHERE NOT EXISTS
      (SELECT 1 FROM fills f WHERE f.order_id = order_id)  --!bug
ORDER BY order_id;
```

### Question
There are two tables with a column `order_id`. Which one does the plain `order_id` in the brackets mean?

### Logic
A name without a prefix is looked up in the **innermost** query first. `fills` has a column `order_id`, so the condition reads `f.order_id = f.order_id`. That is true for every fill, so a row always exists, and `NOT EXISTS` is always false. Give the outer table a name and use it.

### Code
```sql
SELECT o.order_id
FROM orders o
WHERE NOT EXISTS
      (SELECT 1 FROM fills f WHERE f.order_id = o.order_id)
ORDER BY o.order_id;
```
No error, no warning, a plausible result. In a review, treat any column without a prefix inside a subquery as a bug until proven otherwise.

## One-symbol traders
medium | 8 | grouping, subqueries

Return `name` and `symbol` for traders all of whose orders are in a single symbol. Sort by `name`.

### Question
Somebody with three orders in the same symbol qualifies. Somebody with orders in two symbols does not, and neither does somebody without orders.

### Logic
1. Group the orders by trader.
2. Keep groups with exactly one **different** symbol.
3. The group has only one symbol, but the database does not know that. Take `MIN(symbol)` to get it out.
4. Join the name.

### Code
```sql
WITH single AS (
    SELECT trader_id, MIN(symbol) AS symbol
    FROM orders
    GROUP BY trader_id
    HAVING COUNT(DISTINCT symbol) = 1
)
SELECT t.name, s.symbol
FROM single s
JOIN traders t ON t.trader_id = s.trader_id
ORDER BY t.name;
```
`MIN(symbol) = MAX(symbol)` is another way to say "all the same", and often a faster one than `COUNT(DISTINCT ...)`.

## The biggest trade of each trader
hard | 14 | correlated subquery, ties, interview
avoid: \bover\b

For each trader with fills, find the fill with the largest notional (`qty * price`). Return `name`, `fill_id`, `symbol` and `notional`. If two fills of a trader tie, take the one with the lower `fill_id`. Do not use window functions. Sort by `name`.

### Question
One row per trader. The row must be a real fill, with its own id and symbol. `MAX(...)` alone gives you the size but not the fill it belongs to.

### Logic
1. Build a step with one row per fill that has trader, symbol, id and notional.
2. Keep a fill when **no better** fill of the same trader exists.
3. "Better" means a larger notional, or the same notional and a lower id. This second part settles ties.

### Code
```sql
WITH trades AS (
    SELECT t.name, f.fill_id, o.symbol, f.qty * f.price AS notional
    FROM fills f
    JOIN orders o ON o.order_id = f.order_id
    JOIN traders t ON t.trader_id = o.trader_id
)
SELECT a.name, a.fill_id, a.symbol, a.notional
FROM trades a
WHERE NOT EXISTS (
    SELECT 1 FROM trades b
    WHERE b.name = a.name
      AND (b.notional > a.notional OR (b.notional = a.notional AND b.fill_id < a.fill_id))
)
ORDER BY a.name;
```
"There is no better one" is a pattern worth knowing. The next module does the same with `ROW_NUMBER`, which is shorter and usually faster.
