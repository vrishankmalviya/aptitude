---
title: Trees, top-n and JSON
about: Recursive queries, LATERAL for lists per row, and data that arrives as text
minutes: 35
tables: traders, orders, fills, ticks, prices, instruments
---
Some questions have no fixed number of steps: everybody below a manager, every day in a range. Some data has no fixed columns: a message as JSON, a list in a text. This module covers the tools for both.

## A query that calls itself

A recursive CTE has two halves. The first gives the starting rows. The second takes the rows found **in the last round** and finds the next ones. It stops when a round finds nothing.

```sql run
WITH RECURSIVE team AS (
    SELECT trader_id, name, 0 AS level, name::text AS path
    FROM traders
    WHERE manager_id IS NULL
    UNION ALL
    SELECT t.trader_id, t.name, team.level + 1, team.path || ' > ' || t.name
    FROM team
    JOIN traders t ON t.manager_id = team.trader_id
)
SELECT level, name, path
FROM team
ORDER BY path;
```
```out
| level | name | path |
| 0 | Asha | Asha |
| 1 | Ben | Asha > Ben |
| 2 | Farah | Asha > Ben > Farah |
| 1 | Chen | Asha > Chen |
| 0 | Dina | Dina |
| 1 | Eli | Dina > Eli |
| 1 | Gus | Dina > Gus |
```

Carry a level and a path along. The level tells you how deep you are, and the path shows how you got there. If the data can contain a circle, stop the recursion with a limit on the level, or it never ends.

## Values that depend on the previous result

Window functions see input rows, not their own earlier output. An exponential average needs the **last result**, and recursion can do that:

```sql run
WITH RECURSIVE p AS (
    SELECT close_px, ROW_NUMBER() OVER (ORDER BY trade_date) AS n
    FROM prices
    WHERE symbol = 'AAPL'
),
ema AS (
    SELECT n, close_px, close_px::numeric AS ema FROM p WHERE n = 1
    UNION ALL
    SELECT p.n, p.close_px, ROUND(0.5 * p.close_px + 0.5 * ema.ema, 4)
    FROM ema
    JOIN p ON p.n = ema.n + 1
)
SELECT n, close_px, ema FROM ema WHERE n <= 5 ORDER BY n;
```
```out
| n | close_px | ema |
| 1 | 188.59 | 188.59 |
| 2 | 187.71 | 188.1500 |
| 3 | 186.53 | 187.3400 |
| 4 | 186.74 | 187.0400 |
| 5 | 189.80 | 188.4200 |
```

It works row by row and is slow for long series. For anything large, do this step in Python.

## The top three for each

`LATERAL` runs a query per row of the left side. With an index it is the fastest way to get the last few rows of each group:

```sql run
SELECT t.name, x.fill_id, x.symbol, x.notional
FROM traders t
CROSS JOIN LATERAL (
    SELECT f.fill_id, o.symbol, f.qty * f.price AS notional
    FROM fills f
    JOIN orders o ON o.order_id = f.order_id
    WHERE o.trader_id = t.trader_id
    ORDER BY f.filled_at DESC, f.fill_id DESC
    LIMIT 2
) x
ORDER BY t.name, x.fill_id DESC;
```
```out
| name | fill_id | symbol | notional |
| Asha | 521 | JPM | 5077.50 |
| Asha | 515 | JPM | 10212.50 |
| Ben | 520 | AAPL | 13678.00 |
| Ben | 513 | AAPL | 5692.50 |
| Chen | 519 | MSFT | 8220.00 |
| Chen | 518 | MSFT | 12336.00 |
| Eli | 516 | GLD | 3698.00 |
| Eli | 510 | GLD | 5583.00 |
| Farah | 517 | NVDA | 5384.00 |
| Farah | 508 | NVDA | 1950.00 |
```

A window function would number **all** fills first and then throw most of them away.

## Reading JSON

Many feeds and APIs deliver JSON. Postgres stores it as `jsonb`. `->` gives a piece as JSON, and `->>` gives it as text, which you then cast.

```sql run
WITH msg AS (
    SELECT '{"type":"trade","symbol":"AAPL","px":190.25,"legs":[{"qty":60},{"qty":40}]}'::jsonb AS j
)
SELECT j ->> 'symbol' AS symbol,
       (j ->> 'px')::numeric AS px,
       j -> 'legs' -> 0 ->> 'qty' AS first_leg,
       j ->> 'venue' AS venue
FROM msg;
```
```out
| symbol | px | first_leg | venue |
| AAPL | 190.25 | 60 | NULL |
```

A key that does not exist gives `NULL` and no error. A renamed field in the feed therefore turns into empty columns, and nobody is told. Check for missing required fields when you load.

To get one row per list element, unfold the list:

```sql run
SELECT leg ->> 'qty' AS qty
FROM jsonb_array_elements('{"legs":[{"qty":60},{"qty":40}]}'::jsonb -> 'legs') AS leg;
```
```out
| qty |
| 60 |
| 40 |
```

## Lists in a text

`string_to_array` cuts a text and `unnest` turns the pieces into rows. With `WITH ORDINALITY` you also get their positions.

```sql run
SELECT part, position
FROM unnest(string_to_array('AAPL,MSFT,XOM', ',')) WITH ORDINALITY AS t(part, position);
```
```out
| part | position |
| AAPL | 1 |
| MSFT | 2 |
| XOM | 3 |
```

`split_part('190.25|100', '|', 2)` returns the second piece alone, and `regexp_replace` cleans up text with a pattern.

## Rows to columns

One row per symbol and one column per trader, or per month: use an aggregate with `FILTER` for each column. You must know the columns in advance, because the shape of a result is fixed before the query runs.

```sql run
SELECT symbol,
       SUM(qty) FILTER (WHERE placed_at < '2026-01-08') AS week_1,
       SUM(qty) FILTER (WHERE placed_at >= '2026-01-08' AND placed_at < '2026-01-15') AS week_2,
       SUM(qty) FILTER (WHERE placed_at >= '2026-01-15') AS later
FROM orders
GROUP BY symbol
ORDER BY symbol;
```
```out
| symbol | week_1 | week_2 | later |
| AAPL | 160 | 30 | 70 |
| GLD | 110 | 20 | NULL |
| JPM | 150 | 50 | 25 |
| MSFT | 70 | 50 | 80 |
| NVDA | 40 | 60 | 40 |
| XOM | 400 | 20 | NULL |
```

> Recursion questions in interviews are nearly always one of three: an employee tree, a series of dates, or a path in a graph. The skeleton is the same each time: start, `UNION ALL`, one step, stop.

# Practice

## Who works for whom
easy | 9 | recursive CTE, tree

Return every trader with `name`, `level` (0 for somebody without a manager, 1 for a direct report, and so on) and `head`, the name of the person at the top of their line. Sort by `head`, `level`, `name`.

### Question
In the visible data Farah reports to Ben and Ben to Asha. Farah has level 2 and Asha as head. Asha's own head is Asha.

### Logic
1. Start with traders who have no manager: level 0, and they are their own head.
2. In each round, find the traders whose manager is already in the list. Their level is one higher, and they inherit the head.
3. The recursion ends when nobody is left.

### Code
```sql
WITH RECURSIVE line AS (
    SELECT trader_id, name, 0 AS level, name AS head
    FROM traders
    WHERE manager_id IS NULL
    UNION ALL
    SELECT t.trader_id, t.name, line.level + 1, line.head
    FROM line
    JOIN traders t ON t.manager_id = line.trader_id
)
SELECT name, level, head
FROM line
ORDER BY head, level, name;
```
Whatever you pass along unchanged, such as `head`, is a property of the whole branch. The same trick finds the root folder of a file or the parent company of a subsidiary.

## Last two bars of each symbol
medium | 9 | lateral, top n
uses: lateral

For each symbol in `instruments` that has prices, return its two most recent bars: `symbol`, `trade_date`, `close_px`. Use `LATERAL`. Sort by `symbol`, newest bar first.

### Question
Symbols without any price do not appear. A symbol with only one bar shows one row.

### Logic
1. Walk through the instruments.
2. For each one, take its bars from new to old and stop after two.
3. A cross join drops instruments for which nothing is found.

### Code
```sql
SELECT i.symbol, p.trade_date, p.close_px
FROM instruments i
CROSS JOIN LATERAL (
    SELECT trade_date, close_px
    FROM prices
    WHERE symbol = i.symbol
    ORDER BY trade_date DESC
    LIMIT 2
) p
ORDER BY i.symbol, p.trade_date DESC;
```
With the key `(symbol, trade_date)`, the database jumps to the end of each symbol and reads two rows. With `ROW_NUMBER` it reads the whole table.

## Messages from a feed
medium | 12 | JSON, casting

The table `raw_msgs` holds messages as `jsonb` in the column `body`. Return the trades: `id`, `symbol`, `price` (numeric), `qty` (integer) and `venue`, with `'?'` where the venue is missing. A message is a trade when `type` is `"trade"`. Leave out trades without a price. Sort by `id`.

```sql setup
CREATE TABLE raw_msgs (id integer PRIMARY KEY, body jsonb NOT NULL);
INSERT INTO raw_msgs VALUES
 (1, '{"type":"trade","symbol":"AAPL","price":190.25,"qty":100,"venue":"N"}'),
 (2, '{"type":"quote","symbol":"AAPL","bid":190.2,"ask":190.3}'),
 (3, '{"type":"trade","symbol":"MSFT","price":"412.10","qty":"50"}'),
 (4, '{"type":"trade","symbol":"XOM","qty":10,"venue":"P"}'),
 (5, '{"type":"trade","symbol":"XOM","price":105,"qty":10,"venue":null}'),
 (6, '{"type":"heartbeat"}');
```
```sql hidden
INSERT INTO raw_msgs VALUES (7, '{"type":"correction","symbol":"AAPL","price":190.3,"qty":5}'), (8, '{"type":"trade","symbol":"GLD","price":185.005,"qty":3}');
```

### Question
Message 3 sends its numbers as text. Message 4 has no price. Message 5 has a venue, but it is `null` inside the JSON.

### Logic
1. Filter by the type, read as text.
2. Read each field as text with `->>` and cast the numbers. That works for numbers and for text in quotes.
3. `->>` turns both a missing key and a JSON `null` into an SQL `NULL`, so one `COALESCE` covers messages 3 and 5.
4. Drop rows without a price.

### Code
```sql
SELECT id,
       body ->> 'symbol' AS symbol,
       (body ->> 'price')::numeric AS price,
       (body ->> 'qty')::integer AS qty,
       COALESCE(body ->> 'venue', '?') AS venue
FROM raw_msgs
WHERE body ->> 'type' = 'trade'
  AND body ->> 'price' IS NOT NULL
ORDER BY id;
```
`body -> 'venue' IS NULL` is false for message 5, because JSON `null` is a value of its own. With `->>` you avoid that difference.

## A calendar of weekdays
medium | 9 | recursive CTE, dates
uses: recursive

Produce all weekdays (Monday to Friday) from the first to the last `trade_date` in `prices`, and next to each the number of symbols with a bar on that day. Return `day` and `symbols`, sorted by `day`. Build the list of days with a recursive CTE.

### Question
Days with 0 symbols are the interesting ones. They are holidays, or days on which the load failed.

### Logic
1. Start with the first date.
2. Add one day per round while the date is before the last date.
3. Drop Saturdays and Sundays.
4. Count the bars per day with a left join, so that empty days stay.

### Code
```sql
WITH RECURSIVE cal AS (
    SELECT MIN(trade_date) AS day, MAX(trade_date) AS last_day FROM prices
    UNION ALL
    SELECT day + 1, last_day FROM cal WHERE day < last_day
)
SELECT c.day, COUNT(p.symbol) AS symbols
FROM cal c
LEFT JOIN prices p ON p.trade_date = c.day
WHERE EXTRACT(ISODOW FROM c.day) <= 5
GROUP BY c.day
ORDER BY c.day;
```
In Postgres `generate_series` is shorter. SQL Server only got it in 2022, so the recursive form is still what you meet in older code.

## One round too many
medium | 8 | recursion, debugging
kind: bug

An order of at least 100 shares can be cut after every full 100. This should list those points: 100, 200, 300 … but never more than the size of the order. The order for 150 shares also gets a 200. Click the line that is wrong, then fix it. Return `order_id` and `lot`, sorted by both.

```sql buggy
WITH RECURSIVE lots AS (
    SELECT order_id, qty, 100 AS lot
    FROM orders
    WHERE qty >= 100
    UNION ALL
    SELECT order_id, qty, lot + 100
    FROM lots
    WHERE lot < qty  --!bug
)
SELECT order_id, lot
FROM lots
ORDER BY order_id, lot;
```

### Question
Follow the order for 150 shares by hand. Which lot is tested, and which one is produced?

### Logic
The condition looks at the lot that is **already there**. For 100 it asks "is 100 less than 150?", says yes and creates 200. What must fit is the **new** lot. For an order of exactly 300 both versions agree, which is why the mistake survives a quick test.

### Code
```sql
WITH RECURSIVE lots AS (
    SELECT order_id, qty, 100 AS lot
    FROM orders
    WHERE qty >= 100
    UNION ALL
    SELECT order_id, qty, lot + 100
    FROM lots
    WHERE lot + 100 <= qty
)
SELECT order_id, lot
FROM lots
ORDER BY order_id, lot;
```
Check the last round of every recursion by hand, with a size that fits exactly and one that does not. And make sure there is a last round: a condition that never turns false keeps the query running until the server stops it.

## Exposure of everybody below
hard | 16 | tree, aggregates, interview

For every trader return `name`, `own` (money in their own fills, quantity times price) and `total`: their own plus that of everybody below them at any depth. Show 0 where there is nothing. Sort by `total` from high to low, then by `name`.

### Question
Asha's total contains her own fills, those of Ben and Chen, and those of Farah, who reports to Ben.

### Logic
1. Make a list of pairs: every trader together with **each person below them**, and with themselves. Start with (trader, trader) for everybody. In each round, go from the lower person to their direct reports and keep the upper one.
2. Compute the money per trader.
3. Join the pairs with the money of the lower person and add it up per upper person.
4. Your own money is a separate join.

### Code
```sql
WITH RECURSIVE pairs AS (
    SELECT trader_id AS boss, trader_id AS member FROM traders
    UNION ALL
    SELECT p.boss, t.trader_id
    FROM pairs p
    JOIN traders t ON t.manager_id = p.member
),
money AS (
    SELECT o.trader_id, SUM(f.qty * f.price) AS amount
    FROM fills f
    JOIN orders o ON o.order_id = f.order_id
    GROUP BY o.trader_id
)
SELECT t.name,
       COALESCE(MAX(m.amount) FILTER (WHERE p.member = t.trader_id), 0) AS own,
       COALESCE(SUM(m.amount), 0) AS total
FROM traders t
JOIN pairs p ON p.boss = t.trader_id
LEFT JOIN money m ON m.trader_id = p.member
GROUP BY t.trader_id, t.name
ORDER BY total DESC, t.name;
```
The list of all pairs is called the transitive closure. For large trees people store it in a table, because every question about the hierarchy then becomes a simple join.
