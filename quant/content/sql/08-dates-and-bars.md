---
title: Dates and bars
about: Turn ticks into candles, build a calendar, and find the days that are missing
minutes: 35
tables: ticks, prices, orders, fx_rates
---
Ticks come at random moments. Models want one value per minute or per day. This module cuts time into pieces, and then deals with the pieces that are empty.

## Working with dates

```sql run
SELECT DATE '2026-01-30' + 3 AS plus_days,
       DATE '2026-03-02' - DATE '2026-01-05' AS days_between,
       (DATE '2026-01-31' + INTERVAL '1 month')::date AS plus_month,
       EXTRACT(ISODOW FROM DATE '2026-01-05') AS weekday,
       TO_CHAR(DATE '2026-01-05', 'Dy DD Mon YYYY') AS shown;
```
```out
| plus_days | days_between | plus_month | weekday | shown |
| 2026-02-02 | 56 | 2026-02-28 | 1 | Mon 05 Jan 2026 |
```

Subtracting two dates gives a whole number of days. Subtracting two timestamps gives an interval. Weekday 1 is Monday. One month after 31 January is 28 February, because the 31st does not exist there.

## Cut time into buckets

`date_trunc` cuts a timestamp down to the start of its minute, hour, day or month. `date_bin` does the same for any width, counted from a starting point.

```sql run
SELECT tick_id, traded_at::time AS at,
       date_trunc('minute', traded_at)::time AS minute,
       date_bin('5 minutes', traded_at, '2026-01-05 09:30')::time AS five
FROM ticks
WHERE tick_id IN (1004, 1005, 1009, 1022)
ORDER BY tick_id;
```
```out
| tick_id | at | minute | five |
| 1004 | 09:30:53.255 | 09:30:00 | 09:30:00 |
| 1005 | 09:31:21.294 | 09:31:00 | 09:30:00 |
| 1009 | 09:35:15.228 | 09:35:00 | 09:35:00 |
| 1022 | 09:40:05.306 | 09:40:00 | 09:40:00 |
```

A bucket is named after its **start**. The bar called 09:30 is complete only at 09:31. Joining it to a decision made at 09:30 uses the future.

## Open, high, low, close

High, low and volume are normal aggregates. Open and close are the first and last price in time order. In Postgres you can collect the prices in order and take the first:

```sql run
SELECT date_trunc('minute', traded_at)::time AS bar,
       (ARRAY_AGG(price ORDER BY traded_at, tick_id))[1] AS open,
       MAX(price) AS high,
       MIN(price) AS low,
       (ARRAY_AGG(price ORDER BY traded_at DESC, tick_id DESC))[1] AS close,
       SUM(qty) AS volume
FROM ticks
WHERE symbol = 'AAPL' AND traded_at < '2026-01-05 09:37'
GROUP BY 1
ORDER BY 1;
```
```out
| bar | open | high | low | close | volume |
| 09:30:00 | 190.55 | 190.63 | 190.46 | 190.63 | 540 |
| 09:31:00 | 190.62 | 190.70 | 190.62 | 190.63 | 320 |
| 09:32:00 | 190.56 | 190.56 | 190.56 | 190.56 | 40 |
| 09:35:00 | 190.48 | 190.48 | 190.36 | 190.36 | 270 |
| 09:36:00 | 190.36 | 190.38 | 190.36 | 190.38 | 230 |
```

`GROUP BY 1` means "the first column". Two trades can share a timestamp, so the sort needs `tick_id` as well. Otherwise the close of that minute may change from run to run.

There is no row for 09:33 and 09:34. Nothing traded, and `GROUP BY` cannot invent rows.

## Make rows out of nothing

`generate_series` produces a list of times. Join your bars to it from the left and the holes become visible.

```sql run
SELECT m::time AS bar, COUNT(t.tick_id) AS trades
FROM generate_series(TIMESTAMP '2026-01-05 09:31', '2026-01-05 09:36', '1 minute') AS m
LEFT JOIN ticks t ON t.symbol = 'AAPL'
                 AND t.traded_at >= m AND t.traded_at < m + INTERVAL '1 minute'
GROUP BY m
ORDER BY m;
```
```out
| bar | trades |
| 09:31:00 | 3 |
| 09:32:00 | 1 |
| 09:33:00 | 0 |
| 09:34:00 | 0 |
| 09:35:00 | 2 |
| 09:36:00 | 2 |
```

Better than a pure calendar is a list of days on which the market was really open. If you have no such table, take every date on which **any** symbol has a price.

## Which days are missing?

```sql run
WITH days AS (SELECT DISTINCT trade_date FROM prices),
     symbols AS (SELECT DISTINCT symbol FROM prices)
SELECT s.symbol, d.trade_date
FROM symbols s
CROSS JOIN days d
LEFT JOIN prices p ON p.symbol = s.symbol AND p.trade_date = d.trade_date
WHERE p.symbol IS NULL
ORDER BY s.symbol, d.trade_date;
```
```out
| symbol | trade_date |
| GLD | 2026-01-08 |
| GLD | 2026-01-22 |
| GLD | 2026-01-23 |
| XOM | 2026-01-13 |
```

Build the complete grid of symbol and day first, then look for cells without a price. This is the first check to run on any price table you receive.

## The last value carries forward

When a rate is missing for a day, desks use the last known one. Count the known values so far: the count stays the same until a new value arrives, so it labels each value together with the empty rows after it.

```sql run
WITH days AS (
    SELECT DISTINCT rate_date FROM fx_rates WHERE rate_date < '2026-01-14'
),
g AS (
    SELECT d.rate_date, f.usd_rate,
           COUNT(f.usd_rate) OVER (ORDER BY d.rate_date) AS grp
    FROM days d
    LEFT JOIN fx_rates f ON f.rate_date = d.rate_date AND f.currency = 'GBP'
)
SELECT rate_date, usd_rate, MAX(usd_rate) OVER (PARTITION BY grp) AS filled
FROM g
ORDER BY rate_date;
```
```out
| rate_date | usd_rate | filled |
| 2026-01-05 | 1.270000 | 1.270000 |
| 2026-01-06 | 1.268000 | 1.268000 |
| 2026-01-07 | NULL | 1.268000 |
| 2026-01-08 | 1.264000 | 1.264000 |
| 2026-01-09 | 1.262000 | 1.262000 |
| 2026-01-12 | 1.260000 | 1.260000 |
| 2026-01-13 | NULL | 1.260000 |
```

Never fill backwards. Taking the next known value means using a rate from the future.

## Time zones

`timestamp` has no zone. `timestamptz` is a moment in the world. `AT TIME ZONE` converts between the two.

```sql run
SELECT d AS new_york_open,
       (d AT TIME ZONE 'America/New_York') AT TIME ZONE 'UTC' AS utc
FROM (VALUES (TIMESTAMP '2026-03-06 09:30'), (TIMESTAMP '2026-03-09 09:30')) AS v(d);
```
```out
| new_york_open | utc |
| 2026-03-06 09:30:00 | 2026-03-06 14:30:00 |
| 2026-03-09 09:30:00 | 2026-03-09 13:30:00 |
```

The clocks changed on the weekend in between. Store moments in UTC and the names of the zones next to them.

> "How would you build one-minute bars from a billion ticks?" Talk about the bucket, the tie-breaker for open and close, empty minutes, late trades, and an index or partition on symbol and time. The query itself is the easy part.

# Practice

## Volume per minute
easy | 7 | date_trunc

Return `symbol`, `bar` (the minute as a timestamp), `trades` and `volume` for all ticks. Sort by `symbol`, then `bar`.

### Question
All ticks from 09:30:00.000 to 09:30:59.999 belong to the bar 09:30:00.

### Logic
1. Cut each timestamp down to its minute.
2. Group by symbol and minute.
3. Count the ticks and add up their quantities.

### Code
```sql
SELECT symbol, date_trunc('minute', traded_at) AS bar,
       COUNT(*) AS trades, SUM(qty) AS volume
FROM ticks
GROUP BY symbol, date_trunc('minute', traded_at)
ORDER BY symbol, bar;
```
Truncate, do not round. Rounding would move 09:30:40 into the bar 09:31, where it mixes with later trades.

## Five-minute candles
medium | 12 | OHLC, date_bin

Build five-minute bars for every symbol in `ticks`, aligned to the full hour. Return `symbol`, `bar`, `open_px`, `high_px`, `low_px`, `close_px`, `volume`. Open and close follow `traded_at`, then `tick_id`. Sort by `symbol`, then `bar`.

### Question
Bars start at 09:30, 09:35, 09:40. The open is the price of the earliest tick in the bar, and the close is that of the latest.

### Logic
1. Put each tick into its bucket of five minutes, counted from a full hour.
2. Group by symbol and bucket.
3. High, low and volume are plain aggregates.
4. For open and close, collect the prices sorted by time and take the first, once ascending and once descending.

### Code
```sql
SELECT symbol,
       date_bin('5 minutes', traded_at, '2026-01-01') AS bar,
       (ARRAY_AGG(price ORDER BY traded_at, tick_id))[1] AS open_px,
       MAX(price) AS high_px,
       MIN(price) AS low_px,
       (ARRAY_AGG(price ORDER BY traded_at DESC, tick_id DESC))[1] AS close_px,
       SUM(qty) AS volume
FROM ticks
GROUP BY symbol, bar
ORDER BY symbol, bar;
```
```sql alt
WITH t AS (
    SELECT symbol, price, qty, date_bin('5 minutes', traded_at, '2026-01-01') AS bar,
           ROW_NUMBER() OVER (PARTITION BY symbol, date_bin('5 minutes', traded_at, '2026-01-01') ORDER BY traded_at, tick_id) AS first,
           ROW_NUMBER() OVER (PARTITION BY symbol, date_bin('5 minutes', traded_at, '2026-01-01') ORDER BY traded_at DESC, tick_id DESC) AS last
    FROM ticks
)
SELECT symbol, bar,
       MAX(CASE WHEN first = 1 THEN price END) AS open_px,
       MAX(price) AS high_px, MIN(price) AS low_px,
       MAX(CASE WHEN last = 1 THEN price END) AS close_px,
       SUM(qty) AS volume
FROM t
GROUP BY symbol, bar
ORDER BY symbol, bar;
```
The second version numbers the ticks from both ends. It works in SQL Server and Snowflake too, so it is the one to know by heart.

## Holes in the price history
medium | 10 | calendar, missing data

A symbol is expected to have a bar on every date between its own first and last bar on which **any** symbol has one. Return the missing pairs `symbol` and `trade_date`, sorted by both.

### Question
XOM starts and ends with the others, but one day in the middle has no row. Days before a symbol's first bar are not missing, it was simply not there yet.

### Logic
1. Collect all trading dates that exist in the table.
2. Per symbol, find its first and last date.
3. Join each symbol to all dates within its own range. That is the grid you expect.
4. Keep cells for which no price exists.

### Code
```sql
WITH days AS (SELECT DISTINCT trade_date FROM prices),
     span AS (SELECT symbol, MIN(trade_date) AS first_day, MAX(trade_date) AS last_day
              FROM prices GROUP BY symbol)
SELECT s.symbol, d.trade_date
FROM span s
JOIN days d ON d.trade_date BETWEEN s.first_day AND s.last_day
WHERE NOT EXISTS (SELECT 1 FROM prices p
                  WHERE p.symbol = s.symbol AND p.trade_date = d.trade_date)
ORDER BY s.symbol, d.trade_date;
```
A missing row breaks everything that counts rows, such as `LAG` for daily returns: the next return then covers two days and looks twice as volatile.

## Mondays are missing
medium | 8 | weekdays, debugging
kind: bug

This should count the bars per weekday, from Monday to Friday, over all symbols. Monday does not show up. Click the line that is wrong, then fix it. Return `weekday` (1 for Monday to 5 for Friday) and `bars`.

```sql buggy
SELECT EXTRACT(DOW FROM trade_date) AS weekday, COUNT(*) AS bars
FROM prices
WHERE EXTRACT(DOW FROM trade_date) BETWEEN 2 AND 6  --!bug
GROUP BY 1
ORDER BY 1;
```
```sql hidden
INSERT INTO prices VALUES ('SAP', '2026-03-07', 150, 151, 149, 150, 10), ('SAP', '2026-03-08', 150, 151, 149, 150, 10);
```

### Question
Which number does Postgres give to a Monday when you ask for `DOW`?

### Logic
`DOW` counts from Sunday, which is 0. Monday is 1 and Friday is 5. The author thought that Sunday is 1, as it is in some other systems, and asked for 2 to 6. That is Tuesday to Saturday. `ISODOW` counts from Monday 1 to Sunday 7, which leaves less room for doubt.

### Code
```sql
SELECT EXTRACT(ISODOW FROM trade_date) AS weekday, COUNT(*) AS bars
FROM prices
WHERE EXTRACT(ISODOW FROM trade_date) BETWEEN 1 AND 5
GROUP BY 1
ORDER BY 1;
```
Test weekday code with a date you know. 5 January 2026 was a Monday.

## Month-end closes
medium | 9 | month end, window

Return the last available close of every month for each symbol: `symbol`, `month` (its first day as a date), `trade_date`, `close_px`. Sort by `symbol`, then `month`.

### Question
The last trading day differs from month to month. For an unfinished month, take the latest day there is.

### Logic
1. Compute the month of each bar by cutting the date.
2. Number the bars within each symbol and month, latest first.
3. Keep number one.

### Code
```sql
WITH m AS (
    SELECT symbol, date_trunc('month', trade_date)::date AS month, trade_date, close_px,
           ROW_NUMBER() OVER (PARTITION BY symbol, date_trunc('month', trade_date)
                              ORDER BY trade_date DESC) AS rn
    FROM prices
)
SELECT symbol, month, trade_date, close_px
FROM m
WHERE rn = 1
ORDER BY symbol, month;
```
Grouping by `EXTRACT(MONTH FROM ...)` alone would throw January of different years together. `date_trunc` keeps the year.

## Fill the gaps in the rates
hard | 15 | forward fill, window

`fx_rates` misses some days for some currencies. Build a complete table: for every currency and every date that occurs in `fx_rates`, return `currency`, `rate_date`, `usd_rate` (the last known rate on or before that date) and `age`, the number of days since that rate was published (0 if it is from the same day). Sort by `currency`, then `rate_date`. All currencies start on the first date.

### Question
In the visible data there is no GBP rate for 7 January. Use the one from the 6th, with an age of 1.

### Logic
1. Build the grid of all currencies and all dates.
2. Join the known rates from the left. Missing ones are `NULL`.
3. Within each currency, count the known rates from the start up to each date. The count goes up only on days with a rate, so every gap gets the same number as the value before it.
4. Within each such group there is exactly one rate and its date. `MAX` spreads both over the group.
5. The age is the difference between the two dates.

### Code
```sql
WITH grid AS (
    SELECT c.currency, d.rate_date
    FROM (SELECT DISTINCT currency FROM fx_rates) c
    CROSS JOIN (SELECT DISTINCT rate_date FROM fx_rates) d
),
g AS (
    SELECT grid.currency, grid.rate_date, f.usd_rate, f.rate_date AS known_on,
           COUNT(f.usd_rate) OVER (PARTITION BY grid.currency ORDER BY grid.rate_date) AS grp
    FROM grid
    LEFT JOIN fx_rates f ON f.currency = grid.currency AND f.rate_date = grid.rate_date
)
SELECT currency, rate_date,
       MAX(usd_rate) OVER (PARTITION BY currency, grp) AS usd_rate,
       rate_date - MAX(known_on) OVER (PARTITION BY currency, grp) AS age
FROM g
ORDER BY currency, rate_date;
```
Always return the age. A rate that is one day old is fine, and one that is 30 days old means that a feed died and nobody noticed.
