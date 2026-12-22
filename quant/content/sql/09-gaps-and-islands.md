---
title: Gaps and islands
about: Streaks, sessions and missing numbers, all with one small trick
minutes: 35
tables: prices, ticks, orders, index_members
---
How long was the longest winning streak? When did the feed stop? Which sequence numbers were lost? Each asks for rows that belong together because they follow each other without a break. The rows are islands, the breaks are gaps.

## The difference trick

Take the numbers 1, 2, 3, 7, 8. Number them in order and subtract the row number:

```sql run
SELECT n, ROW_NUMBER() OVER (ORDER BY n) AS rn, n - ROW_NUMBER() OVER (ORDER BY n) AS island
FROM (VALUES (1), (2), (3), (7), (8)) AS v(n);
```
```out
| n | rn | island |
| 1 | 1 | 0 |
| 2 | 2 | 0 |
| 3 | 3 | 0 |
| 7 | 4 | 3 |
| 8 | 5 | 3 |
```

As long as the numbers go up by one, both columns grow together and their difference stays the same. After a gap it jumps. So the difference is a name for the island, and `GROUP BY` does the rest.

## Streaks

A winning streak is a run of days on which the close went up. Number all days, number the up days, and subtract.

```sql run
WITH r AS (
    SELECT trade_date,
           close_px > LAG(close_px) OVER (ORDER BY trade_date) AS up,
           ROW_NUMBER() OVER (ORDER BY trade_date) AS n
    FROM prices
    WHERE symbol = 'MSFT'
),
g AS (
    SELECT trade_date, n - ROW_NUMBER() OVER (ORDER BY trade_date) AS island
    FROM r
    WHERE up
)
SELECT MIN(trade_date) AS from_day, MAX(trade_date) AS to_day, COUNT(*) AS days
FROM g
GROUP BY island
ORDER BY days DESC, from_day
LIMIT 3;
```
```out
| from_day | to_day | days |
| 2026-01-13 | 2026-01-15 | 3 |
| 2026-01-08 | 2026-01-09 | 2 |
| 2026-01-21 | 2026-01-21 | 1 |
```

Use the row number and not the date for this. Dates jump over weekends, and every Friday would end a streak.

## Mark the starts, then count them

The second method is more general. Compare each row with the one before and mark it with 1 if something new begins. A running total of the marks numbers the islands.

```sql run
WITH marked AS (
    SELECT tick_id, traded_at,
           CASE WHEN traded_at - LAG(traded_at) OVER (ORDER BY traded_at, tick_id) <= INTERVAL '45 seconds'
                THEN 0 ELSE 1 END AS starts
    FROM ticks
    WHERE symbol = 'AAPL'
),
numbered AS (
    SELECT tick_id, traded_at, SUM(starts) OVER (ORDER BY traded_at, tick_id) AS session
    FROM marked
)
SELECT session, MIN(traded_at)::time AS first_tick, MAX(traded_at)::time AS last_tick, COUNT(*) AS ticks
FROM numbered
GROUP BY session
ORDER BY session;
```
```out
| session | first_tick | last_tick | ticks |
| 1 | 09:30:13.417 | 09:32:05.228 | 8 |
| 2 | 09:35:15.228 | 09:40:05.306 | 14 |
```

This splits the ticks into sessions with at most 45 seconds of silence inside. The very first row has no predecessor. The comparison is unknown there, so the `ELSE` makes it a start, which is what you want.

## Find the gaps themselves

For the holes between rows, look one row ahead.

```sql run
WITH n AS (
    SELECT traded_at, LEAD(traded_at) OVER (ORDER BY traded_at, tick_id) AS next_at
    FROM ticks
    WHERE symbol = 'MSFT'
)
SELECT traded_at::time AS silent_from, next_at::time AS silent_to, next_at - traded_at AS length
FROM n
WHERE next_at - traded_at > INTERVAL '60 seconds'
ORDER BY traded_at;
```
```out
| silent_from | silent_to | length |
| 09:32:28.685 | 09:35:38.685 | 00:03:10 |
```

An exchange feed numbers its messages for this very reason. If the number jumps from 1,041 to 1,043, you missed one and must ask for it again before you trust your order book.

## Merge overlapping periods

Periods can overlap: 1 to 5, 3 to 8, 10 to 12. The first two make one block. A new block starts when a period begins **after the latest end seen so far**, not only after the end of the previous row.

```sql run
WITH p(from_day, to_day) AS (VALUES (1, 9), (2, 3), (5, 8), (11, 12), (12, 15)),
marked AS (
    SELECT *, CASE WHEN from_day <= MAX(to_day) OVER (ORDER BY from_day, to_day
                        ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) THEN 0 ELSE 1 END AS starts
    FROM p
),
numbered AS (SELECT *, SUM(starts) OVER (ORDER BY from_day, to_day) AS block FROM marked)
SELECT MIN(from_day) AS from_day, MAX(to_day) AS to_day
FROM numbered
GROUP BY block
ORDER BY from_day;
```
```out
| from_day | to_day |
| 1 | 9 |
| 11 | 15 |
```

With `LAG(to_day)` in place of the running maximum, the period 5 to 8 would start a new block, although it lies inside 1 to 9.

> Interviewers like this family because it looks impossible at first and has a short answer. Say "I mark where a new group starts and take a running sum". Then write exactly that.

# Practice

## Lost sequence numbers
easy | 8 | LEAD, gaps

Order numbers go up by one. Once the cancelled orders are left out, some numbers are missing. Return every such gap as `last_seen` and `next_seen`, the two ids around it. Sort by `last_seen`.

### Question
Without the cancelled order 105 the list goes 103, 104, 106. The gap lies between 104 and 106.

### Logic
1. Keep the orders that are not cancelled.
2. For each one, look at the next id.
3. If the next id is more than one higher, there is a gap.

### Code
```sql
WITH n AS (
    SELECT order_id AS last_seen, LEAD(order_id) OVER (ORDER BY order_id) AS next_seen
    FROM orders
    WHERE status <> 'CANCELLED'
)
SELECT last_seen, next_seen
FROM n
WHERE next_seen - last_seen > 1
ORDER BY last_seen;
```
The last row has no next id. `NULL - 120 > 1` is unknown, so the row drops out by itself.

## Longest rising streak
medium | 13 | islands, row_number

For each symbol in `prices` find the longest run of consecutive bars that each closed above the bar before. Return `symbol`, `days`, `from_day` and `to_day`. If two runs are equally long, take the earlier one. Leave out symbols that never rose. Sort by `symbol`.

### Question
With closes of 10, 11, 12, 11, 12 the rising days are the 2nd, 3rd and 5th. The longest run has two days, from the 2nd to the 3rd.

### Logic
1. For each bar, note whether it closed above the previous bar of its symbol, and give it a running number.
2. Keep the rising bars and number them again. The difference between the two numbers names the run.
3. Group by symbol and run: count, first day, last day.
4. Number the runs of each symbol by length, then by start. Keep the first.

### Code
```sql
WITH r AS (
    SELECT symbol, trade_date,
           close_px > LAG(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) AS up,
           ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY trade_date) AS n
    FROM prices
),
g AS (
    SELECT symbol, trade_date,
           n - ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY trade_date) AS island
    FROM r
    WHERE up
),
runs AS (
    SELECT symbol, COUNT(*) AS days, MIN(trade_date) AS from_day, MAX(trade_date) AS to_day
    FROM g
    GROUP BY symbol, island
),
ranked AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY days DESC, from_day) AS rn
    FROM runs
)
SELECT symbol, days, from_day, to_day
FROM ranked
WHERE rn = 1
ORDER BY symbol;
```
Four short steps, each easy to check on its own. Trying it in one step is how people get lost in this question.

## Trading sessions
medium | 11 | sessions, running sum

Split the ticks of each symbol into sessions. A new session starts when more than **60 seconds** have passed since the previous tick of that symbol. Return `symbol`, `session` (1, 2, 3 …), `first_at`, `last_at` and `volume`. Sort by `symbol`, then `session`.

### Question
The feed goes quiet for about three minutes in the visible data. The ticks before and after belong to different sessions.

### Logic
1. For each tick compute the time since the previous one of the same symbol.
2. Mark it with 1 if that is more than 60 seconds or if there is no previous tick, otherwise with 0.
3. A running total of the marks is the session number.
4. Group by symbol and session.

### Code
```sql
WITH marked AS (
    SELECT symbol, tick_id, traded_at, qty,
           CASE WHEN traded_at - LAG(traded_at) OVER (PARTITION BY symbol ORDER BY traded_at, tick_id)
                     <= INTERVAL '60 seconds' THEN 0 ELSE 1 END AS starts
    FROM ticks
),
numbered AS (
    SELECT *, SUM(starts) OVER (PARTITION BY symbol ORDER BY traded_at, tick_id) AS session
    FROM marked
)
SELECT symbol, session, MIN(traded_at) AS first_at, MAX(traded_at) AS last_at, SUM(qty) AS volume
FROM numbered
GROUP BY symbol, session
ORDER BY symbol, session;
```
Write the test so that the unknown case falls into `ELSE`. Testing for "more than 60 seconds" instead would give the first tick a 0, and numbering would start at 0.

## Every weekend breaks the streak
medium | 10 | islands, dates, debugging
kind: bug

This should number runs of consecutive **bars** in which XOM or AAPL closed above its open. A run that continues on Monday after a rising Friday is cut in two. Click the line that causes it, then fix the query. Return `symbol`, `from_day`, `to_day`, `days`, sorted by `symbol` and `from_day`.

```sql buggy
WITH b AS (
    SELECT symbol, trade_date, close_px > open_px AS up
    FROM prices
    WHERE symbol IN ('XOM', 'AAPL')
),
g AS (
    SELECT symbol, trade_date,
           trade_date - (ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY trade_date))::int AS island  --!bug
    FROM b
    WHERE up
)
SELECT symbol, MIN(trade_date) AS from_day, MAX(trade_date) AS to_day, COUNT(*) AS days
FROM g
GROUP BY symbol, island
ORDER BY symbol, from_day;
```

### Question
From Friday to Monday the date grows by three. By how much does the row number grow?

### Logic
The trick needs a number that grows by one from bar to bar. A date does not: it jumps over weekends and holidays. Number **all** bars of the symbol first, in the step that still contains the falling ones. The difference between that number and the number among the rising bars is constant as long as no falling bar lies in between.

### Code
```sql
WITH b AS (
    SELECT symbol, trade_date, close_px > open_px AS up,
           ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY trade_date) AS n
    FROM prices
    WHERE symbol IN ('XOM', 'AAPL')
),
g AS (
    SELECT symbol, trade_date,
           n - ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY trade_date) AS island
    FROM b
    WHERE up
)
SELECT symbol, MIN(trade_date) AS from_day, MAX(trade_date) AS to_day, COUNT(*) AS days
FROM g
GROUP BY symbol, island
ORDER BY symbol, from_day;
```
The version with dates is right for calendar questions such as "logged in on consecutive days". Ask which kind of "consecutive" is meant.

## How many were in the index
hard | 16 | intervals, events, interview

`index_members` says when symbols joined and left the index. `removed_on` is the first day on which a symbol is no longer a member, and `NULL` means it still is. Return the number of members after every change: `day` and `members`, one row per day on which something changed. If a symbol joins and another leaves on the same day, that is one row. Sort by `day`.

### Question
Every joining adds one and every leaving takes one away. On 14 January 2026 XOM leaves and NVDA joins, so the count stays the same, but the day still appears.

### Logic
1. Turn every period into **events**: a row with +1 on the day of joining, and a row with -1 on the day of leaving if there is one.
2. Add up the events of each day, so that there is one row per day.
3. A running total over the days gives the number of members.

### Code
```sql
WITH events AS (
    SELECT added_on AS day, 1 AS change FROM index_members
    UNION ALL
    SELECT removed_on, -1 FROM index_members WHERE removed_on IS NOT NULL
),
per_day AS (
    SELECT day, SUM(change) AS change
    FROM events
    GROUP BY day
)
SELECT day, SUM(change) OVER (ORDER BY day) AS members
FROM per_day
ORDER BY day;
```
`UNION ALL`, not `UNION`: two symbols joining on the same day are two equal rows, and `UNION` would remove one of them. The same idea answers "what was the highest number of open orders at any moment?", a classic for order books and meeting rooms alike.
