---
title: Running totals and moving windows
about: Positions, moving averages and drawdowns, and the default that bites
minutes: 35
tables: orders, fills, prices, ticks
---
A position is a running total. A moving average is a total over the last rows. A drawdown needs the highest value so far. All three are window functions with a **frame**: the part of the window that counts for the current row.

## Running totals

```sql run
SELECT f.fill_id, o.side, f.qty,
       SUM(CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END) OVER (ORDER BY f.fill_id) AS position
FROM fills f
JOIN orders o ON o.order_id = f.order_id
WHERE o.symbol = 'MSFT'
ORDER BY f.fill_id;
```
```out
| fill_id | side | qty | position |
| 503 | BUY | 50 | 50 |
| 514 | BUY | 50 | 100 |
| 518 | SELL | 30 | 70 |
| 519 | SELL | 20 | 50 |
```

With `ORDER BY` inside `OVER`, a sum covers the rows from the start up to the current one. Without it, the sum covers the whole partition.

## Say the frame

`ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` takes the current row and the two before it.

```sql run
SELECT trade_date, close_px,
       ROUND(AVG(close_px) OVER w, 3) AS avg3,
       COUNT(*) OVER w AS n
FROM prices
WHERE symbol = 'AAPL' AND trade_date < '2026-01-12'
WINDOW w AS (ORDER BY trade_date ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
ORDER BY trade_date;
```
```out
| trade_date | close_px | avg3 | n |
| 2026-01-05 | 188.59 | 188.590 | 1 |
| 2026-01-06 | 187.71 | 188.150 | 2 |
| 2026-01-07 | 186.53 | 187.610 | 3 |
| 2026-01-08 | 186.74 | 186.993 | 3 |
| 2026-01-09 | 189.80 | 187.690 | 3 |
```

At the start there are fewer than three rows, and the average quietly uses what it has. Count the rows and hide results that are not complete: `CASE WHEN COUNT(*) OVER w = 3 THEN ... END`. The `WINDOW` line gives a window a name, so you write it once.

| Frame | Rows it covers |
|---|---|
| `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` | this one and two before |
| `ROWS BETWEEN 3 PRECEDING AND 1 PRECEDING` | the three before, without this one |
| `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` | everything up to here |
| `ROWS BETWEEN CURRENT ROW AND UNBOUNDED FOLLOWING` | from here to the end |

The second one is the frame for signals. It leaves out the current row, so you do not compare a price with an average that contains it.

## The default frame

If you write `ORDER BY` and no frame, you get `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. `RANGE` works with values, not with rows: **all rows with the same sort value count as one step**.

```sql run
SELECT tick_id, traded_at::time AS at, qty,
       SUM(qty) OVER (ORDER BY traded_at) AS by_range,
       SUM(qty) OVER (ORDER BY traded_at ROWS UNBOUNDED PRECEDING) AS by_rows
FROM ticks
WHERE symbol = 'MSFT' AND tick_id BETWEEN 1026 AND 1030
ORDER BY tick_id;
```
```out
| tick_id | at | qty | by_range | by_rows |
| 1026 | 09:31:31.679 | 100 | 100 | 100 |
| 1027 | 09:31:47.692 | 190 | 450 | 290 |
| 1028 | 09:31:47.692 | 160 | 450 | 450 |
| 1029 | 09:32:12.143 | 190 | 640 | 640 |
| 1030 | 09:32:28.685 | 160 | 800 | 800 |
```

Two ticks carry the same timestamp. With the default both show the total **after** both of them. With `ROWS`, the total grows row by row, but which of the two comes first is not defined. Sort by something unique as well: `ORDER BY traded_at, tick_id`.

## LAST_VALUE surprises everybody

The default frame ends at the current row, so `LAST_VALUE` returns the current row itself.

```sql run
SELECT trade_date, close_px,
       LAST_VALUE(close_px) OVER (ORDER BY trade_date) AS not_the_last,
       LAST_VALUE(close_px) OVER (ORDER BY trade_date
           ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS the_last
FROM prices
WHERE symbol = 'GLD' AND trade_date < '2026-01-09'
ORDER BY trade_date;
```
```out
| trade_date | close_px | not_the_last | the_last |
| 2026-01-05 | 185.52 | 185.52 | 183.72 |
| 2026-01-06 | 184.22 | 184.22 | 183.72 |
| 2026-01-07 | 183.72 | 183.72 | 183.72 |
```

`FIRST_VALUE` with the opposite sort order is easier to get right.

## Highest so far, and drawdown

```sql run
WITH s AS (
    SELECT trade_date, close_px,
           MAX(close_px) OVER (ORDER BY trade_date) AS peak
    FROM prices
    WHERE symbol = 'MSFT'
)
SELECT trade_date, close_px, peak, ROUND(100 * (close_px / peak - 1), 2) AS drawdown_pct
FROM s
ORDER BY drawdown_pct
LIMIT 3;
```
```out
| trade_date | close_px | peak | drawdown_pct |
| 2026-02-02 | 405.00 | 417.73 | -3.05 |
| 2026-01-30 | 405.17 | 417.73 | -3.01 |
| 2026-02-05 | 406.14 | 417.73 | -2.77 |
```

## Windows of time

`RANGE` with an interval counts by the clock. This is the volume of the last 30 seconds at each tick:

```sql run
SELECT traded_at::time AS at, qty,
       SUM(qty) OVER (ORDER BY traded_at RANGE BETWEEN INTERVAL '30 seconds' PRECEDING AND CURRENT ROW) AS last_30s
FROM ticks
WHERE symbol = 'AAPL' AND traded_at < '2026-01-05 09:32:00'
ORDER BY traded_at;
```
```out
| at | qty | last_30s |
| 09:30:13.417 | 150 | 150 |
| 09:30:38.29 | 190 | 340 |
| 09:30:47.82 | 80 | 270 |
| 09:30:53.255 | 120 | 390 |
| 09:31:21.294 | 130 | 260 |
| 09:31:21.294 | 10 | 260 |
| 09:31:30.773 | 180 | 320 |
```

For ticks this is what you want. "The last 20 rows" may span one second or ten minutes.

> A good interview answer mentions the frame without being asked. "I write `ROWS` explicitly, because the default is `RANGE` and treats equal timestamps as one row" tells the other side that you have been bitten before.

# Practice

## Position after each fill
easy | 8 | running total

For every fill return `symbol`, `fill_id` and `position`: the net number of shares held in that symbol after the fill, over all traders, starting from 0. Buys add and sells take away. Sort by `symbol`, then `fill_id`. Fills are numbered in time order.

### Question
In the visible data AAPL goes 60, 100, 40, 70, 0: bought 60 and 40, sold 60, bought 30, sold 70.

### Logic
1. Join each fill with its order to learn symbol and side.
2. Give the quantity a sign.
3. Add it up from the first to the current fill, separately for each symbol.

### Code
```sql
SELECT o.symbol, f.fill_id,
       SUM(CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END)
           OVER (PARTITION BY o.symbol ORDER BY f.fill_id) AS position
FROM fills f
JOIN orders o ON o.order_id = f.order_id
ORDER BY o.symbol, f.fill_id;
```
Sorting by `fill_id` is safe here because it is unique. Sorting by `filled_at` alone would merge fills with the same time.

## Five-day average, when there are five days
medium | 9 | moving average, frames

For every symbol and day in `prices` return `symbol`, `trade_date` and `avg5`: the average close of the current and the four previous bars of that symbol, rounded to 3 decimals. Show `NULL` until five bars exist. Sort by symbol and date.

### Question
The first four rows of each symbol have an empty `avg5`. The fifth is the average of the first five closes.

### Logic
1. The frame covers four rows before and the current one, within the symbol, by date.
2. Count the rows in the same frame.
3. Show the average only when the count is 5.

### Code
```sql
SELECT symbol, trade_date,
       CASE WHEN COUNT(*) OVER w = 5 THEN ROUND(AVG(close_px) OVER w, 3) END AS avg5
FROM prices
WINDOW w AS (PARTITION BY symbol ORDER BY trade_date
             ROWS BETWEEN 4 PRECEDING AND CURRENT ROW)
ORDER BY symbol, trade_date;
```
Four preceding plus the current row make five. Writing `5 PRECEDING` is the common slip, and it gives six.

## Volume that counts twice
medium | 9 | RANGE, ties, debugging
kind: bug

This should show the traded volume so far after each tick, growing with every row. When several ticks have the same timestamp, they all show the same number. Click the line that is to blame, then fix it.

```sql buggy
SELECT symbol, tick_id, qty,
       SUM(qty) OVER (PARTITION BY symbol
                      ORDER BY traded_at) AS volume  --!bug
FROM ticks
ORDER BY symbol, tick_id;
```

### Question
Look at two rows with an equal `traded_at`. What does "up to the current row" mean when the two are tied?

### Logic
Without an explicit frame the database uses `RANGE`, and there equal sort values belong together: each of them sees the total including the other. Make the sort order unique by adding `tick_id`. Then no two rows are tied, and the total grows one row at a time. Writing `ROWS` alone would also stop the doubling, but the order within a tie would be left to chance.

### Code
```sql
SELECT symbol, tick_id, qty,
       SUM(qty) OVER (PARTITION BY symbol
                      ORDER BY traded_at, tick_id
                      ROWS UNBOUNDED PRECEDING) AS volume
FROM ticks
ORDER BY symbol, tick_id;
```
Several trades with one timestamp are normal in market data: one large order hits several smaller ones at once.

## Drawdown per symbol
medium | 10 | running maximum, drawdown

For each symbol return the day of its deepest drawdown: `symbol`, `trade_date`, `drawdown_pct` (close divided by the highest close so far, minus 1, in percent, 2 decimals). If the same value occurs twice, take the earlier day. Sort by `symbol`.

### Question
At each day you compare the close with the highest close **up to that day**. The most negative value of the symbol is the answer.

### Logic
1. Compute the running maximum per symbol in date order.
2. Compute the drawdown of each day and round it.
3. Number the days of each symbol from the most negative upwards, with the date as tie-breaker.
4. Keep number one.

The second window uses the result of the first, so they need separate steps.

### Code
```sql
WITH peaks AS (
    SELECT symbol, trade_date, close_px,
           MAX(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) AS peak
    FROM prices
),
falls AS (
    SELECT symbol, trade_date, ROUND(100 * (close_px / peak - 1), 2) AS drawdown_pct
    FROM peaks
),
ranked AS (
    SELECT symbol, trade_date, drawdown_pct,
           ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY drawdown_pct, trade_date) AS rn
    FROM falls
)
SELECT symbol, trade_date, drawdown_pct
FROM ranked
WHERE rn = 1
ORDER BY symbol;
```
The default frame does no harm here, because dates are unique within a symbol.

## Busiest half minute
hard | 13 | RANGE, intervals

For each symbol in `ticks`, find the tick at which the volume of the last 30 seconds (its own included) was highest. Return `symbol`, `tick_id` and `vol30`. Ticks with the same time count together. On a tie take the lower `tick_id`. Sort by `symbol`.

### Question
Stand at each tick and look back 30 seconds, including a tick exactly 30 seconds ago. Add up the quantities. Which moment has the largest sum?

### Logic
1. The window is measured by the clock, so use `RANGE` with an interval, per symbol, by time.
2. That gives one number per tick.
3. Number the ticks of each symbol by this number from high to low, then by id. Keep the first.

### Code
```sql
WITH v AS (
    SELECT symbol, tick_id,
           SUM(qty) OVER (PARTITION BY symbol ORDER BY traded_at
                          RANGE BETWEEN INTERVAL '30 seconds' PRECEDING AND CURRENT ROW) AS vol30
    FROM ticks
),
ranked AS (
    SELECT symbol, tick_id, vol30,
           ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY vol30 DESC, tick_id) AS rn
    FROM v
)
SELECT symbol, tick_id, vol30
FROM ranked
WHERE rn = 1
ORDER BY symbol;
```
SQL Server does not support `RANGE` with an interval. There you join the table to itself on a time condition, or use `APPLY`.

## Score without peeking
hard | 15 | frames, z-score, signals

For every symbol and day return `symbol`, `trade_date` and `z`: the close minus the average of the **five closes before it**, divided by their sample standard deviation (`STDDEV_SAMP`), rounded to 3 decimals. The current close must not be part of the average. Return only rows with five earlier closes. Sort by symbol and date.
```sql hidden
INSERT INTO prices SELECT 'JPM', DATE '2026-03-02' + n, 200, 202, 199, 200 + n / 6, 100 FROM generate_series(0, 7) AS n;
```

### Question
A normal moving window contains the current price, which pulls the average towards it and makes every signal look weaker. Here the frame has to end one row earlier.

### Logic
1. The frame runs from five rows before to one row before the current one.
2. Compute average, deviation and count in that frame.
3. Keep rows where the count is 5, in an outer query.
4. Protect the division against a deviation of zero with `NULLIF`.

### Code
```sql
WITH s AS (
    SELECT symbol, trade_date, close_px,
           AVG(close_px) OVER w AS mean5,
           STDDEV_SAMP(close_px) OVER w AS sd5,
           COUNT(*) OVER w AS n
    FROM prices
    WINDOW w AS (PARTITION BY symbol ORDER BY trade_date
                 ROWS BETWEEN 5 PRECEDING AND 1 PRECEDING)
)
SELECT symbol, trade_date, ROUND((close_px - mean5) / NULLIF(sd5, 0), 3) AS z
FROM s
WHERE n = 5
ORDER BY symbol, trade_date;
```
Even so, this value is known only after today's close. A strategy that trades on it can act tomorrow at the earliest.
