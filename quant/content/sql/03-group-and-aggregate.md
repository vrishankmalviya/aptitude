---
title: Group and aggregate
about: Totals per symbol, per trader, per day, without averaging the wrong thing
minutes: 30
tables: orders, fills, prices
---
A desk rarely asks for single rows. It asks for totals: how much per symbol, how many per trader, what average price. `GROUP BY` puts rows into piles, and an aggregate function turns each pile into one number.

## One row per group

```sql run
SELECT symbol, COUNT(*) AS orders, SUM(qty) AS shares, MAX(qty) AS largest
FROM orders
GROUP BY symbol
ORDER BY shares DESC;
```
```out
| symbol | orders | shares | largest |
| XOM | 3 | 420 | 300 |
| AAPL | 4 | 260 | 100 |
| JPM | 3 | 225 | 150 |
| MSFT | 4 | 200 | 80 |
| NVDA | 3 | 140 | 60 |
| GLD | 3 | 130 | 80 |
```

Every column in `SELECT` must be either in `GROUP BY` or inside an aggregate. The database refuses anything else, because it would not know which of the values to show:

```sql run fails
SELECT symbol, side, SUM(qty) AS shares
FROM orders
GROUP BY symbol;
```
```out
ERROR: column "orders.side" must appear in the GROUP BY clause or be used in an aggregate function
```

Group by two columns to get one row per combination.

## WHERE before, HAVING after

`WHERE` removes rows **before** the piles are made. `HAVING` removes piles **afterwards** and may use aggregates.

```sql run
SELECT symbol, SUM(qty) AS shares
FROM orders
WHERE status = 'FILLED'
GROUP BY symbol
HAVING SUM(qty) > 100
ORDER BY symbol;
```
```out
| symbol | shares |
| AAPL | 260 |
| GLD | 130 |
| JPM | 225 |
```

A condition on a normal column belongs in `WHERE`. It gives the same result there and has less work to do.

## Weighted averages

An order filled 60 shares at 190.40 and 40 at 190.50. Its average price is not 190.45. Large fills must count for more:

```sql run
SELECT order_id,
       ROUND(AVG(price), 4) AS simple_average,
       ROUND(SUM(qty * price) / SUM(qty), 4) AS average_price
FROM fills
WHERE order_id IN (101, 107)
GROUP BY order_id
ORDER BY order_id;
```
```out
| order_id | simple_average | average_price |
| 101 | 190.4500 | 190.4400 |
| 107 | 129.9500 | 129.9375 |
```

Money divided by shares is the volume-weighted average price, VWAP for short. Never use `AVG(price)` when quantities differ. The same goes for averages of averages.

## Whole numbers divide to whole numbers

```sql run
SELECT SUM(qty) AS shares,
       SUM(CASE WHEN side = 'BUY' THEN qty ELSE 0 END) / SUM(qty) AS wrong,
       ROUND(1.0 * SUM(CASE WHEN side = 'BUY' THEN qty ELSE 0 END) / SUM(qty), 3) AS buy_share
FROM orders;
```
```out
| shares | wrong | buy_share |
| 1375 | 0 | 0.658 |
```

In Postgres and SQL Server, an integer divided by an integer drops the decimals. Multiply by `1.0` first, or cast to `numeric`.

## Several totals in one pass

`FILTER` lets each aggregate see only some rows. It is a shorter way to write `SUM(CASE WHEN ...)`, which works in every database.

```sql run
SELECT symbol,
       SUM(qty) FILTER (WHERE side = 'BUY') AS bought,
       SUM(qty) FILTER (WHERE side = 'SELL') AS sold,
       COUNT(*) FILTER (WHERE status = 'CANCELLED') AS cancelled
FROM orders
GROUP BY symbol
ORDER BY symbol;
```
```out
| symbol | bought | sold | cancelled |
| AAPL | 130 | 130 | 0 |
| GLD | 100 | 30 | 0 |
| JPM | 175 | 50 | 0 |
| MSFT | 100 | 100 | 1 |
| NVDA | 100 | 40 | 0 |
| XOM | 300 | 120 | 1 |
```

A pile without matching rows gives `NULL` for `SUM` and 0 for `COUNT`. Wrap the sum in `COALESCE(..., 0)` if a zero is what you mean.

## Counting different things

```sql run
SELECT COUNT(*) AS orders,
       COUNT(DISTINCT symbol) AS symbols,
       COUNT(DISTINCT placed_at::date) AS days,
       STRING_AGG(DISTINCT symbol, ', ' ORDER BY symbol) AS list
FROM orders;
```
```out
| orders | symbols | days | list |
| 20 | 6 | 9 | AAPL, GLD, JPM, MSFT, NVDA, XOM |
```

`placed_at::date` cuts the time off. Grouping by it gives one row per day, and `date_trunc('month', placed_at)` gives one per month.

## Aggregates over nothing

Without `GROUP BY` you always get exactly one row, also when no row matches. `COUNT` is then 0 and all others are `NULL`. With `GROUP BY` you get no rows at all.

```sql run
SELECT COUNT(*) AS n, SUM(qty) AS shares
FROM orders
WHERE symbol = 'TSLA';
```
```out
| n | shares |
| 0 | NULL |
```

> In interviews say the grain first: "one row per symbol and day". If you cannot name what one row stands for, the query is not finished.

# Practice

## Orders per status
easy | 5 | COUNT, GROUP BY

Return `status` and `orders`, the number of orders with that status. Most frequent first, ties in alphabetical order of the status.

### Question
One row per status that occurs, with a count.

### Logic
1. Group the orders by status.
2. Count the rows in each group.
3. Sort by the count from high to low, then by status.

### Code
```sql
SELECT status, COUNT(*) AS orders
FROM orders
GROUP BY status
ORDER BY orders DESC, status;
```
`ORDER BY` may use the new name, because it runs after `SELECT`.

## Average price per order
medium | 8 | VWAP, HAVING

For every order that filled in **more than one** piece, return `order_id`, `pieces`, `filled` (total quantity) and `avg_price`, weighted by quantity and rounded to 4 decimals. Sort by `order_id`.

### Question
Order 101 filled 60 at 190.40 and 40 at 190.50. Money: 11,424 + 7,620 = 19,044. Shares: 100. Average: 190.44.

### Logic
1. Group the fills by order.
2. Count the pieces, add up quantity and money.
3. Keep only groups with more than one row. That is a condition on a count, so it goes into `HAVING`.
4. Divide money by quantity and round.

### Code
```sql
SELECT order_id,
       COUNT(*) AS pieces,
       SUM(qty) AS filled,
       ROUND(SUM(qty * price) / SUM(qty), 4) AS avg_price
FROM fills
GROUP BY order_id
HAVING COUNT(*) > 1
ORDER BY order_id;
```
`price` is `numeric`, so the division keeps its decimals. With two integer columns it would not.

## The fill rate that is always zero
medium | 8 | integer division, debugging
kind: bug

This report should show, for each side, the share of orders that are filled, between 0 and 1 and rounded to 3 decimals. It shows 0 for both sides. Click the line that is wrong, then fix it.

```sql buggy
SELECT side,
       COUNT(*) AS orders,
       ROUND(COUNT(*) FILTER (WHERE status = 'FILLED') / COUNT(*), 3) AS fill_rate  --!bug
FROM orders
GROUP BY side
ORDER BY side;
```

### Question
Suppose 9 of 12 orders are filled. What does the database compute for 9 / 12?

### Logic
Both counts are whole numbers, and dividing whole numbers drops the decimals: 9 / 12 is 0. Rounding comes too late, because the information is already gone. Make one side a decimal number **before** the division.

### Code
```sql
SELECT side,
       COUNT(*) AS orders,
       ROUND(1.0 * COUNT(*) FILTER (WHERE status = 'FILLED') / COUNT(*), 3) AS fill_rate
FROM orders
GROUP BY side
ORDER BY side;
```
```sql alt
SELECT side,
       COUNT(*) AS orders,
       ROUND(AVG(CASE WHEN status = 'FILLED' THEN 1.0 ELSE 0 END), 3) AS fill_rate
FROM orders
GROUP BY side
ORDER BY side;
```
The average of ones and zeros is a share. That trick avoids the division altogether.

## Buys and sells side by side
medium | 9 | conditional sums

Return one row per symbol with `bought` and `sold`, the total **ordered** quantities, and `net` (bought minus sold). Ignore cancelled orders. A side without orders shows 0. Sort by symbol.

### Question
A symbol that was only bought shows 0 under `sold`, not an empty cell. If all orders of a symbol were cancelled, it does not appear.

### Logic
1. Remove cancelled orders first, with `WHERE`.
2. Group by symbol.
3. Add up the quantity of buys and of sells separately, with a zero for the rows of the other side.
4. The difference of the two is the net.

### Code
```sql
SELECT symbol,
       SUM(CASE WHEN side = 'BUY' THEN qty ELSE 0 END) AS bought,
       SUM(CASE WHEN side = 'SELL' THEN qty ELSE 0 END) AS sold,
       SUM(CASE WHEN side = 'BUY' THEN qty ELSE -qty END) AS net
FROM orders
WHERE status <> 'CANCELLED'
GROUP BY symbol
ORDER BY symbol;
```
`ELSE 0` is what keeps the cell from being empty. With `FILTER` you need `COALESCE` around it.

## Quiet and busy days
medium | 10 | dates, HAVING

`prices` holds daily bars. For every symbol return `symbol`, `up_days` (close above open), `days` and `up_share` (rounded to 2 decimals), but only for symbols with at least 20 bars. Sort by `up_share` from high to low, then by symbol.

### Question
A day counts as up when it closed higher than it opened. A symbol with a handful of bars says nothing, so leave it out.

### Logic
1. Group the bars by symbol.
2. Count all bars, and count those where the close is above the open.
3. Drop groups with fewer than 20 bars.
4. Divide with a decimal number and round.

### Code
```sql
SELECT symbol,
       COUNT(*) FILTER (WHERE close_px > open_px) AS up_days,
       COUNT(*) AS days,
       ROUND(1.0 * COUNT(*) FILTER (WHERE close_px > open_px) / COUNT(*), 2) AS up_share
FROM prices
GROUP BY symbol
HAVING COUNT(*) >= 20
ORDER BY up_share DESC, symbol;
```
Always show the number of days next to a share. 60 percent of 5 and 60 percent of 5,000 are different statements.

## Both sides of the market
hard | 13 | HAVING, interview

Find traders who have both a **filled** buy and a **filled** sell in the same symbol. Return `trader_id`, `symbol`, `orders` (the number of their filled orders in that symbol) and `days` (whole days between their first and their last one). Only orders with the status `FILLED` count. Sort by `trader_id`, then `symbol`.

### Question
Look for combinations of trader and symbol whose pile holds at least one buy **and** at least one sell. Trader 2 bought AAPL on 5 January and sold on the 6th, so this pair belongs in the answer.

### Logic
1. Keep only filled orders.
2. The grain is trader and symbol, so group by these two.
3. A pile qualifies when it contains two different sides. Count the **different** values of `side` and ask for 2.
4. The days are the latest date minus the earliest date. In Postgres, subtracting two dates gives a whole number.

### Code
```sql
SELECT trader_id, symbol,
       COUNT(*) AS orders,
       MAX(placed_at::date) - MIN(placed_at::date) AS days
FROM orders
WHERE status = 'FILLED'
GROUP BY trader_id, symbol
HAVING COUNT(DISTINCT side) = 2
ORDER BY trader_id, symbol;
```
No join is needed. "Has both A and B" is a question about a group, and `HAVING` answers questions about groups. Surveillance teams add the day to the grouping to look for wash trades.
