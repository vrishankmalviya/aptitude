---
title: Ranking and comparing rows
about: Top one per group, the previous row, and duplicates, with window functions
minutes: 35
tables: orders, fills, prices, fundamentals
---
`GROUP BY` turns many rows into one. A window function looks at many rows and **keeps every one of them**. It is the most valuable tool in analytical SQL, and the part that interviews test hardest.

## OVER opens the window

```sql run
SELECT order_id, symbol, qty,
       SUM(qty) OVER (PARTITION BY symbol) AS symbol_total,
       ROUND(100.0 * qty / SUM(qty) OVER (PARTITION BY symbol), 1) AS pct
FROM orders
WHERE symbol IN ('JPM', 'GLD')
ORDER BY symbol, order_id;
```
```out
| order_id | symbol | qty | symbol_total | pct |
| 104 | GLD | 80 | 130 | 61.5 |
| 109 | GLD | 30 | 130 | 23.1 |
| 115 | GLD | 20 | 130 | 15.4 |
| 108 | JPM | 150 | 225 | 66.7 |
| 114 | JPM | 50 | 225 | 22.2 |
| 120 | JPM | 25 | 225 | 11.1 |
```

`PARTITION BY` says which rows belong together. Without it, the window is the whole result. Every order keeps its own row and sees the total of its symbol next to it.

## Three ways to number

With `ORDER BY` inside `OVER`, rows get a position.

```sql run
SELECT order_id, qty,
       ROW_NUMBER() OVER (ORDER BY qty DESC, order_id) AS row_number,
       RANK() OVER (ORDER BY qty DESC) AS rank,
       DENSE_RANK() OVER (ORDER BY qty DESC) AS dense_rank
FROM orders
WHERE qty BETWEEN 60 AND 100
ORDER BY qty DESC, order_id;
```
```out
| order_id | qty | row_number | rank | dense_rank |
| 101 | 100 | 1 | 1 | 1 |
| 110 | 100 | 2 | 1 | 1 |
| 104 | 80 | 3 | 3 | 2 |
| 118 | 80 | 4 | 3 | 2 |
| 119 | 70 | 5 | 5 | 3 |
| 106 | 60 | 6 | 6 | 4 |
| 111 | 60 | 7 | 6 | 4 |
```

| Function | Equal values | Next number |
|---|---|---|
| `ROW_NUMBER` | get different numbers | goes on by one |
| `RANK` | share a number | leaves a gap |
| `DENSE_RANK` | share a number | no gap |

`ROW_NUMBER` with ties and without a tie-breaker picks a winner at random. Always add a unique column to its `ORDER BY`.

## The best row per group

Number the rows within each group, then keep number one. This is the answer to half of all SQL interview questions.

```sql run
WITH ranked AS (
    SELECT symbol, order_id, trader_id, qty,
           ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY qty DESC, order_id) AS rn
    FROM orders
)
SELECT symbol, order_id, trader_id, qty
FROM ranked
WHERE rn = 1
ORDER BY symbol;
```
```out
| symbol | order_id | trader_id | qty |
| AAPL | 101 | 2 | 100 |
| GLD | 104 | 5 | 80 |
| JPM | 108 | 1 | 150 |
| MSFT | 118 | 3 | 80 |
| NVDA | 111 | 6 | 60 |
| XOM | 103 | 2 | 300 |
```

Why the extra step? Window functions are computed **after** `WHERE`, so `WHERE ROW_NUMBER() OVER (...) = 1` is not allowed. Compute first, filter outside.

Postgres has a shortcut for exactly this case, `SELECT DISTINCT ON (symbol) ... ORDER BY symbol, qty DESC`. It exists nowhere else, so learn the general form first.

## Look at the row before

`LAG` fetches a value from an earlier row and `LEAD` from a later one. Daily returns are one line:

```sql run
SELECT symbol, trade_date, close_px,
       LAG(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) AS prev_close,
       ROUND(100 * (close_px / LAG(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) - 1), 2) AS ret_pct
FROM prices
WHERE symbol IN ('AAPL', 'XOM') AND trade_date <= '2026-01-07'
ORDER BY symbol, trade_date;
```
```out
| symbol | trade_date | close_px | prev_close | ret_pct |
| AAPL | 2026-01-05 | 188.59 | NULL | NULL |
| AAPL | 2026-01-06 | 187.71 | 188.59 | -0.47 |
| AAPL | 2026-01-07 | 186.53 | 187.71 | -0.63 |
| XOM | 2026-01-05 | 104.74 | NULL | NULL |
| XOM | 2026-01-06 | 104.72 | 104.74 | -0.02 |
| XOM | 2026-01-07 | 105.54 | 104.72 | 0.78 |
```

The first row of each symbol has no previous row and gets `NULL`. Without `PARTITION BY`, the first XOM row would be compared with the last AAPL row and show a return of minus 40 percent or so.

`LAG` counts **rows**, not days. If a day is missing, the previous row is two days old. Check with `LAG(trade_date)` when it matters.

## Filter first or compute first?

`WHERE` runs before the window. If you ask for February only, the first day of February has no previous row any more, because January was removed. Compute the return on all rows in a CTE and filter afterwards.

## Remove duplicates

A company can report the same quarter twice, first a number and later a correction. Keep the latest version of each period:

```sql run
WITH versions AS (
    SELECT symbol, period_end, reported_on, eps,
           ROW_NUMBER() OVER (PARTITION BY symbol, period_end ORDER BY reported_on DESC) AS rn
    FROM fundamentals
)
SELECT symbol, period_end, reported_on, eps
FROM versions
WHERE rn = 1 AND symbol IN ('AAPL', 'XOM')
ORDER BY symbol, period_end;
```
```out
| symbol | period_end | reported_on | eps |
| AAPL | 2025-06-30 | 2025-07-31 | 1.40 |
| AAPL | 2025-09-30 | 2026-01-28 | 1.31 |
| AAPL | 2025-12-31 | 2026-01-15 | 2.18 |
| XOM | 2025-09-30 | 2025-10-31 | 1.92 |
| XOM | 2025-12-31 | 2026-02-05 | 1.60 |
```

This is right for a report about today. For a backtest it is wrong, because on 1 February nobody knew the later correction. The module on as-of joins handles that.

## Cut into groups of equal size

`NTILE(4)` splits the ordered rows into four parts. Quants use it to sort stocks by a signal and compare the best quarter with the worst.

> A frequent question: "second highest salary per department, and what if two people share the first place?" Say which numbering you use and why: `DENSE_RANK` for the second highest **value**, `ROW_NUMBER` for the second **person**.

# Practice

## Largest order per symbol
easy | 7 | ROW_NUMBER

Return the largest order of each symbol: `symbol`, `order_id`, `qty`. If two orders of a symbol have the same size, take the lower `order_id`. Sort by `symbol`.

### Question
One row per symbol, and the row must be a real order with its own id.

### Logic
1. Number the orders within each symbol, largest first, with the id as tie-breaker.
2. In an outer query keep number one.

### Code
```sql
WITH ranked AS (
    SELECT symbol, order_id, qty,
           ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY qty DESC, order_id) AS rn
    FROM orders
)
SELECT symbol, order_id, qty
FROM ranked
WHERE rn = 1
ORDER BY symbol;
```
`GROUP BY symbol` with `MAX(qty)` gives you the size, but not the id that belongs to it.

## Daily returns
easy | 7 | LAG, returns

For every symbol and day in `prices` return `symbol`, `trade_date` and `ret`: the close divided by the previous close of the same symbol, minus 1, rounded to 5 decimals. Leave out the first day of each symbol. Sort by symbol and date.

### Question
If yesterday closed at 200 and today at 201, the return is 0.005.

### Logic
1. Fetch the previous close of the **same** symbol, in date order.
2. Divide and subtract 1.
3. The first day has no previous close and gives `NULL`. Remove those rows in an outer query, because the window is computed after `WHERE`.

### Code
```sql
WITH r AS (
    SELECT symbol, trade_date,
           close_px / LAG(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) - 1 AS ret
    FROM prices
)
SELECT symbol, trade_date, ROUND(ret, 5) AS ret
FROM r
WHERE ret IS NOT NULL
ORDER BY symbol, trade_date;
```
`LAG` takes the previous **row**, not the previous day. In the visible data XOM has no bar on 13 January, so its return of the 14th covers two days.

## The first return of the month
medium | 9 | LAG, filtering, debugging
kind: bug

This should list the returns from the 15th of the month on, including the 15th itself, or the first trading day after it. The first row of every symbol is missing. Click the line that causes it, then fix the query.

```sql buggy
WITH r AS (
    SELECT symbol, trade_date,
           close_px / LAG(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) - 1 AS ret
    FROM prices
    WHERE EXTRACT(DAY FROM trade_date) >= 15  --!bug
)
SELECT symbol, trade_date, ROUND(ret, 5) AS ret
FROM r
WHERE ret IS NOT NULL
ORDER BY symbol, trade_date;
```

### Question
The return of the 15th needs the close of the 14th. Which rows does `LAG` get to see?

### Logic
`WHERE` is applied before window functions. The inner filter removes the 14th, so the 15th has no previous row and becomes `NULL`. Compute the returns on all rows, then filter the days in the outer query.

With several months of data there would be a second fault: 15 February would be compared with the last day of January.

### Code
```sql
WITH r AS (
    SELECT symbol, trade_date,
           close_px / LAG(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) - 1 AS ret
    FROM prices
)
SELECT symbol, trade_date, ROUND(ret, 5) AS ret
FROM r
WHERE ret IS NOT NULL AND EXTRACT(DAY FROM trade_date) >= 15
ORDER BY symbol, trade_date;
```
The same happens in pandas when you cut the table before calling `pct_change`. Compute on the full history, cut at the end.

## Top two fills per side
medium | 10 | top n per group

Return the two largest fills by quantity for buys and for sells: `side`, `place` (1 or 2), `fill_id`, `symbol`, `qty`. If quantities are equal, the lower `fill_id` comes first. Sort by `side`, then `place`.

### Question
Four rows in total: two for `BUY` and two for `SELL`. The side is stored on the order, not on the fill.

### Logic
1. Join each fill with its order to get side and symbol.
2. Number the fills within each side, largest quantity first, then the lower id.
3. Keep numbers 1 and 2.

### Code
```sql
WITH ranked AS (
    SELECT o.side, f.fill_id, o.symbol, f.qty,
           ROW_NUMBER() OVER (PARTITION BY o.side ORDER BY f.qty DESC, f.fill_id) AS place
    FROM fills f
    JOIN orders o ON o.order_id = f.order_id
)
SELECT side, place, fill_id, symbol, qty
FROM ranked
WHERE place <= 2
ORDER BY side, place;
```
Change the 2 and you have the top five or the top hundred. `LIMIT` cannot do this, because it cuts the whole result and not each group.

## Traders by turnover
medium | 11 | RANK, ties

Rank all traders by the money they traded (sum of fill quantity times price, 0 without fills). Return `place`, `name`, `turnover`, with the same place for equal turnover and a gap after it. Sort by `place`, then `name`.

### Question
If two traders share place 6, both show 6 and there is no 7. Traders without a fill have a turnover of 0 and tie for the last place.

### Logic
1. Start with `traders` and join orders and fills with left joins, so that nobody is lost.
2. Add up the money per trader, with 0 for nothing.
3. Rank by turnover from high to low. "Same place, then a gap" is `RANK`.

### Code
```sql
WITH totals AS (
    SELECT t.name, COALESCE(SUM(f.qty * f.price), 0) AS turnover
    FROM traders t
    LEFT JOIN orders o ON o.trader_id = t.trader_id
    LEFT JOIN fills f ON f.order_id = o.order_id
    GROUP BY t.trader_id, t.name
)
SELECT RANK() OVER (ORDER BY turnover DESC) AS place, name, turnover
FROM totals
ORDER BY place, name;
```
Grouping by `trader_id` as well protects you from two traders with the same name.

## Second highest close
hard | 13 | DENSE_RANK, interview

For each symbol return the second highest **distinct** close and the first date on which it was reached: `symbol`, `close_px`, `first_day`. Leave out symbols that have only one distinct close. Sort by `symbol`.

### Question
With closes of 10, 12, 12, 11 and 11 the second highest distinct close is 11. The day you want is the earlier of the two.

### Logic
1. Number the closes within each symbol from high to low so that equal closes share a number and no number is skipped: `DENSE_RANK`.
2. Keep number 2. There may be several days with it.
3. Group by symbol and close, and take the earliest date.

### Code
```sql
WITH ranked AS (
    SELECT symbol, trade_date, close_px,
           DENSE_RANK() OVER (PARTITION BY symbol ORDER BY close_px DESC) AS dr
    FROM prices
)
SELECT symbol, close_px, MIN(trade_date) AS first_day
FROM ranked
WHERE dr = 2
GROUP BY symbol, close_px
ORDER BY symbol;
```
With `RANK` two days at the top would push the next one to 3, and the symbol would vanish from your answer. With `ROW_NUMBER` the second row could be the highest close again.
