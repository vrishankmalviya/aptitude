---
title: APPLY and window functions
about: The latest row per group, as-of lookups, running totals and streaks the SQL Server way
minutes: 35
tables: instruments, orders, fills, quotes, prices, traders, ticks
---
Two tools solve most of the hard questions in T-SQL. `APPLY` runs a small query for every row. A window function looks at neighbouring rows without grouping them away. This module shows both, and the traps that are special to SQL Server.

## CROSS APPLY and OUTER APPLY

The query on the right may use columns from the left. `CROSS APPLY` drops rows for which it finds nothing, and `OUTER APPLY` keeps them with `NULL`. They are what Postgres calls `CROSS JOIN LATERAL` and `LEFT JOIN LATERAL`.

```tsql run
SELECT t.name, x.order_id, x.symbol, x.placed_at
FROM dbo.traders t
OUTER APPLY (
    SELECT TOP (1) o.order_id, o.symbol, o.placed_at
    FROM dbo.orders o
    WHERE o.trader_id = t.trader_id
    ORDER BY o.placed_at DESC, o.order_id DESC
) x
ORDER BY t.name;
```
```out
| name | order_id | symbol | placed_at |
| Asha | 120 | JPM | 2026-02-04 09:31:00 |
| Ben | 119 | AAPL | 2026-02-03 09:41:40 |
| Chen | 118 | MSFT | 2026-01-15 11:06:40 |
| Dina | NULL | NULL | NULL |
| Eli | 115 | GLD | 2026-01-13 10:10:00 |
| Farah | 117 | NVDA | 2026-01-15 09:30:10 |
| Gus | NULL | NULL | NULL |
```

`TOP` without `ORDER BY` inside `APPLY` gives **some** row. Always add the sort, and a second column that breaks ties.

## The price at that moment

An as-of join is the same pattern: the last quote that was there **at or before** the fill.

```tsql run
SELECT f.fill_id, o.symbol, f.filled_at, f.price, q.quoted_at, q.bid, q.ask
FROM dbo.fills f
JOIN dbo.orders o ON o.order_id = f.order_id
OUTER APPLY (
    SELECT TOP (1) quoted_at, bid, ask
    FROM dbo.quotes
    WHERE symbol = o.symbol AND quoted_at <= f.filled_at
    ORDER BY quoted_at DESC
) q
WHERE f.fill_id <= 504
ORDER BY f.fill_id;
```
```out
| fill_id | symbol | filled_at | price | quoted_at | bid | ask |
| 501 | AAPL | 2026-01-05 09:30:17 | 190.40 | 2026-01-05 09:30:17 | 190.43 | 190.50 |
| 502 | AAPL | 2026-01-05 09:30:24 | 190.50 | 2026-01-05 09:30:17 | 190.43 | 190.50 |
| 503 | MSFT | 2026-01-05 09:31:01 | 412.10 | 2026-01-05 09:30:00 | 411.95 | 412.02 |
| 504 | XOM | 2026-01-05 10:00:30 | 104.95 | 2026-01-05 09:54:26 | 104.96 | 105.04 |
```

With an index on `(symbol, quoted_at)`, each lookup is one jump into the index.

## Give a formula a name

You cannot use an alias of the `SELECT` list in `WHERE` or `GROUP BY`. `CROSS APPLY (VALUES (…))` computes something once and names it for the rest of the query:

```tsql run
SELECT o.side, COUNT(*) AS fills_, SUM(v.signed_value) AS net_value
FROM dbo.fills f
JOIN dbo.orders o ON o.order_id = f.order_id
CROSS APPLY (VALUES (f.qty * f.price * IIF(o.side = 'BUY', 1, -1))) AS v(signed_value)
WHERE ABS(v.signed_value) > 10000
GROUP BY o.side
ORDER BY o.side;
```
```out
| side | fills_ | net_value |
| BUY | 6 | 110074.00 |
| SELL | 4 | -47749.50 |
```

## Window functions

They work as in Postgres. The most common pattern keeps one row per group with `ROW_NUMBER`. There is no `QUALIFY`, so the filter goes one level up:

```tsql run
WITH ranked AS (
    SELECT o.symbol, f.fill_id, f.qty * f.price AS notional,
           ROW_NUMBER() OVER (PARTITION BY o.symbol ORDER BY f.qty * f.price DESC, f.fill_id) AS rn
    FROM dbo.fills f
    JOIN dbo.orders o ON o.order_id = f.order_id
)
SELECT symbol, fill_id, notional
FROM ranked
WHERE rn = 1
ORDER BY symbol;
```
```out
| symbol | fill_id | notional |
| AAPL | 520 | 13678.00 |
| GLD | 505 | 14816.00 |
| JPM | 509 | 30195.00 |
| MSFT | 503 | 20605.00 |
| NVDA | 517 | 5384.00 |
| XOM | 504 | 12594.00 |
```

## Always write the frame

If you write `ORDER BY` in a window and no frame, SQL Server uses `RANGE UNBOUNDED PRECEDING`. Two things follow. Rows with **equal** sort values are added together, and the server builds the work table on disk, which is much slower. Write `ROWS`:

```tsql run
SELECT tick_id, traded_at, qty,
       SUM(qty) OVER (ORDER BY traded_at) AS default_frame,
       SUM(qty) OVER (ORDER BY traded_at, tick_id ROWS UNBOUNDED PRECEDING) AS with_rows
FROM dbo.ticks
WHERE symbol = 'AAPL'
ORDER BY traded_at, tick_id
OFFSET 0 ROWS FETCH NEXT 6 ROWS ONLY;
```
```out
| tick_id | traded_at | qty | default_frame | with_rows |
| 1001 | 2026-01-05 09:30:13.417 | 150 | 150 | 150 |
| 1002 | 2026-01-05 09:30:38.29 | 190 | 340 | 340 |
| 1003 | 2026-01-05 09:30:47.82 | 80 | 420 | 420 |
| 1004 | 2026-01-05 09:30:53.255 | 120 | 540 | 540 |
| 1005 | 2026-01-05 09:31:21.294 | 130 | 680 | 670 |
| 1006 | 2026-01-05 09:31:21.294 | 10 | 680 | 680 |
```

Look at rows with the same time. The default frame shows the total of both on each of them.

## Median

`PERCENTILE_CONT` is a **window** function here, not an aggregate as in Postgres. It returns a value on every row, so you need `DISTINCT` to get one per group:

```tsql run
SELECT DISTINCT symbol,
       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY close_px) OVER (PARTITION BY symbol) AS median_px
FROM dbo.prices
WHERE symbol IN ('AAPL', 'XOM')
ORDER BY symbol;
```
```out
| symbol | median_px |
| AAPL | 190.845 |
| XOM | 105.25 |
```

## Streaks

To find unbroken runs, number the rows twice: once over everything and once within the kind. As long as the kind does not change, both numbers grow together and their difference stays the same.

```tsql run
WITH d AS (
    SELECT trade_date, CAST(SIGN(close_px - LAG(close_px) OVER (ORDER BY trade_date)) AS INT) AS dir
    FROM dbo.prices
    WHERE symbol = 'MSFT'
),
g AS (
    SELECT trade_date, dir,
           ROW_NUMBER() OVER (ORDER BY trade_date) - ROW_NUMBER() OVER (PARTITION BY dir ORDER BY trade_date) AS grp
    FROM d
    WHERE dir IS NOT NULL
)
SELECT TOP (3) MIN(trade_date) AS from_date, MAX(trade_date) AS to_date, dir, COUNT(*) AS days_
FROM g
GROUP BY dir, grp
ORDER BY COUNT(*) DESC, from_date;
```
```out
| from_date | to_date | dir | days_ |
| 2026-01-13 | 2026-01-15 | 1 | 3 |
| 2026-01-29 | 2026-02-02 | -1 | 3 |
| 2026-01-06 | 2026-01-07 | -1 | 2 |
```

| Need | Tool |
|---|---|
| latest row per group, few groups, good index | `APPLY` with `TOP (1)` |
| latest row per group, all groups at once | `ROW_NUMBER` |
| value at that time | `OUTER APPLY` with `<=` and `TOP (1)` |
| running total | `SUM … OVER (… ROWS UNBOUNDED PRECEDING)` |
| name a formula | `CROSS APPLY (VALUES (…))` |

> The default frame is a favourite in T-SQL interviews, because the wrong result only shows when two rows have the same time. Say `ROWS` without being asked.

# Practice

## Latest price of every instrument
easy | 7 | OUTER APPLY, top n
uses: apply

For **every** row of `dbo.instruments` return `symbol`, `trade_date` and `close_px` of its most recent bar. Instruments without prices show `NULL`. Use `APPLY`. Sort by `symbol`.

### Question
Some instruments have no bars at all, and they must still be in the list.

### Logic
1. Start from the instruments, because they decide which rows appear.
2. For each one, find its bars, newest first, and take one.
3. Keep instruments for which nothing is found.

### Code
```tsql
SELECT i.symbol, p.trade_date, p.close_px
FROM dbo.instruments i
OUTER APPLY (
    SELECT TOP (1) trade_date, close_px
    FROM dbo.prices
    WHERE symbol = i.symbol
    ORDER BY trade_date DESC
) p
ORDER BY i.symbol;
```
With `CROSS APPLY` the instruments without prices would be gone, and nobody would notice from the output.

## How far from the middle
medium | 13 | as-of, slippage

For each fill return `fill_id`, `symbol`, `price`, `mid` (the middle between bid and ask of the last quote at or before the fill) and `paid`: how much **worse** than the mid the price was per share. For a buy that is price minus mid, for a sell mid minus price. Leave out fills without an earlier quote on the **same day**. Sort by `fill_id`.

### Question
A buy at 190.40 with the mid at 190.375 paid 0.025. If a sell gets less than the mid, `paid` is positive as well.

### Logic
1. Find the last quote of the symbol whose time is not after the fill.
2. Require that it is from the same day. A quote from last week is no reference.
3. Compute the mid once and give it a name.
4. The sign depends on the side.

### Code
```tsql
SELECT f.fill_id, o.symbol, f.price, m.mid,
       IIF(o.side = 'BUY', f.price - m.mid, m.mid - f.price) AS paid
FROM dbo.fills f
JOIN dbo.orders o ON o.order_id = f.order_id
CROSS APPLY (
    SELECT TOP (1) bid, ask
    FROM dbo.quotes
    WHERE symbol = o.symbol
      AND quoted_at <= f.filled_at
      AND quoted_at >= CAST(f.filled_at AS DATE)
    ORDER BY quoted_at DESC
) q
CROSS APPLY (VALUES ((q.bid + q.ask) / 2.0)) AS m(mid)
ORDER BY f.fill_id;
```
Taking the **nearest** quote instead of the last earlier one would sometimes use a quote from after the trade. That is information the trader did not have.

## Doubled in the middle
medium | 9 | window frames, ties, debugging
kind: bug

The running volume of AAPL jumps too early: when two ticks have the same time, both lines already show the volume of both. Each line should contain the ticks up to and including itself, in the order `traded_at`, `tick_id`. Click the line that is wrong, then fix it.

```tsql buggy
SELECT tick_id, traded_at, qty,
       SUM(qty) OVER (PARTITION BY symbol
                      ORDER BY traded_at)  --!bug
           AS running_volume
FROM dbo.ticks
WHERE symbol = 'AAPL'
ORDER BY traded_at, tick_id;
```
```tsql hidden
INSERT INTO dbo.ticks VALUES (6003, 'AAPL', '2026-03-02 09:30:05', 190.10, 30), (6001, 'AAPL', '2026-03-02 09:30:05', 190.12, 20), (6002, 'AAPL', '2026-03-02 09:30:01', 190.00, 10), (6004, 'AAPL', '2026-03-02 09:30:05', 190.20, 40), (6005, 'AAPL', '2026-03-02 09:30:09', 190.30, 50);
```

### Question
What does the window contain for a row, if you name only the sort and not the frame?

### Logic
Without a frame it is `RANGE UNBOUNDED PRECEDING`: all rows whose sort value is **not greater** than the current one. Rows with an equal time belong to it, also those that come later in the list. Make the sort unique, and say that you mean rows.

### Code
```tsql
SELECT tick_id, traded_at, qty,
       SUM(qty) OVER (PARTITION BY symbol
                      ORDER BY traded_at, tick_id ROWS UNBOUNDED PRECEDING)
           AS running_volume
FROM dbo.ticks
WHERE symbol = 'AAPL'
ORDER BY traded_at, tick_id;
```
`ROWS` alone is not enough. With ties in the sort, the order among equal times is open, so the numbers could change from run to run.

## Median trade size
medium | 8 | median, percentile

Return for each symbol in `dbo.fills` the number of fills `fills_` and the median fill size `median_qty`. Sort by `symbol`.

### Question
The fills of a symbol have the sizes 60, 40, 60, 30, 70. Sorted: 30, 40, 60, 60, 70, so the median is 60. With an even number it is the average of the two in the middle.

### Logic
1. Join to get the symbol.
2. Compute the median as a window per symbol. It is repeated on each row.
3. Compute the count as a window over the same partition.
4. Reduce to one row per symbol.

### Code
```tsql
SELECT DISTINCT o.symbol,
       COUNT(*) OVER (PARTITION BY o.symbol) AS fills_,
       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY f.qty) OVER (PARTITION BY o.symbol) AS median_qty
FROM dbo.fills f
JOIN dbo.orders o ON o.order_id = f.order_id
ORDER BY o.symbol;
```
You cannot mix `PERCENTILE_CONT` with `GROUP BY` in one level. That surprises everybody who comes from Postgres or Oracle.

## Position after each fill
hard | 16 | windows, as-of, interview

For every fill return `fill_id`, `symbol`, `position` (shares of this symbol held after the fill, buys minus sells, ordered by `filled_at`, then `fill_id`), and `max_position`: the largest position this symbol has had so far. A position that was never above zero has a maximum of 0. Sort by `symbol`, `filled_at`, `fill_id`.
```tsql hidden
INSERT INTO dbo.fills VALUES (990, 207, 10, 188.30, 0.10, '2026-03-02 10:00:00'), (992, 210, 5, 191.00, 0.05, '2026-03-20 10:00:00'), (991, 207, 5, 191.00, 0.05, '2026-03-20 10:00:00');
```

### Question
Buy 60, buy 40, sell 60 gives positions 60, 100, 40 and maxima 60, 100, 100.

### Logic
1. Give every fill a sign.
2. The position is a running sum per symbol.
3. The maximum so far is a running maximum **of that running sum**. A window function cannot contain another, so compute the first in a CTE.
4. Compare the result with 0.

### Code
```tsql
WITH p AS (
    SELECT f.fill_id, o.symbol, f.filled_at,
           SUM(IIF(o.side = 'BUY', f.qty, -f.qty))
               OVER (PARTITION BY o.symbol ORDER BY f.filled_at, f.fill_id ROWS UNBOUNDED PRECEDING) AS position
    FROM dbo.fills f
    JOIN dbo.orders o ON o.order_id = f.order_id
)
SELECT fill_id, symbol, position,
       MAX(IIF(position > 0, position, 0)) OVER (PARTITION BY symbol ORDER BY filled_at, fill_id ROWS UNBOUNDED PRECEDING) AS max_position
FROM p
ORDER BY symbol, filled_at, fill_id;
```
The distance between maximum and current value is the drawdown. Replace shares by equity and you have the most quoted risk number of all.
