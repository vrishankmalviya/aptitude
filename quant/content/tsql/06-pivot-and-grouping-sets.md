---
title: Pivots, subtotals and lists
about: Turn rows into columns and back, add totals in one query, and join text across rows
minutes: 30
tables: orders, fills, traders, prices, instruments
---
Reports want a shape that tables do not have: one column per symbol, subtotals between the rows, a list in one cell. T-SQL has its own tools for each.

## PIVOT

`PIVOT` turns values of one column into column names. You name the columns yourself:

```tsql run
SELECT trade_date, AAPL, MSFT, XOM
FROM (SELECT trade_date, symbol, close_px FROM dbo.prices WHERE trade_date <= '20260108') AS src
PIVOT (MAX(close_px) FOR symbol IN (AAPL, MSFT, XOM)) AS p
ORDER BY trade_date;
```
```out
| trade_date | AAPL | MSFT | XOM |
| 2026-01-05 | 188.59 | 410.45 | 104.74 |
| 2026-01-06 | 187.71 | 408.76 | 104.72 |
| 2026-01-07 | 186.53 | 407.22 | 105.54 |
| 2026-01-08 | 186.74 | 409.19 | 104.50 |
```

`PIVOT` has no `GROUP BY`. It groups by **every column of the source that you did not mention**. That is why the inner query lists exactly three columns: one for the rows, one for the column names and one for the values. An extra column splits your rows.

## The same with CASE

Conditional aggregation does the same, works in every database and can compute several things at once. Many people prefer it for that reason.

```tsql run
SELECT trade_date,
       MAX(CASE WHEN symbol = 'AAPL' THEN close_px END) AS aapl,
       MAX(CASE WHEN symbol = 'MSFT' THEN close_px END) AS msft,
       COUNT(*) AS symbols
FROM dbo.prices
WHERE trade_date <= '20260107'
GROUP BY trade_date
ORDER BY trade_date;
```
```out
| trade_date | aapl | msft | symbols |
| 2026-01-05 | 188.59 | 410.45 | 5 |
| 2026-01-06 | 187.71 | 408.76 | 5 |
| 2026-01-07 | 186.53 | 407.22 | 5 |
```

The column names must be known when the query is written. If the list of symbols changes, you have to build the query as text. Module 10 shows how.

## Columns to rows

There is an `UNPIVOT`, but `CROSS APPLY (VALUES …)` is easier to read, keeps `NULL` values and allows several columns at once:

```tsql run
SELECT p.symbol, p.trade_date, v.field, v.px
FROM dbo.prices p
CROSS APPLY (VALUES ('open', p.open_px), ('high', p.high_px), ('low', p.low_px), ('close', p.close_px)) AS v(field, px)
WHERE p.symbol = 'NVDA' AND p.trade_date = '20260105';
```
```out
| symbol | trade_date | field | px |
| NVDA | 2026-01-05 | open | 129.30 |
| NVDA | 2026-01-05 | high | 130.56 |
| NVDA | 2026-01-05 | low | 128.94 |
| NVDA | 2026-01-05 | close | 129.83 |
```

## Subtotals in one query

`ROLLUP (a, b)` gives the groups `(a, b)`, then a subtotal per `a`, then the grand total. `CUBE` gives every combination. With `GROUPING SETS` you name the levels you want.

```tsql run
SELECT o.side, o.symbol, COUNT(*) AS orders_, SUM(o.qty) AS shares
FROM dbo.orders o
WHERE o.symbol IN ('AAPL', 'MSFT')
GROUP BY ROLLUP (o.side, o.symbol)
ORDER BY GROUPING(o.side), o.side, GROUPING(o.symbol), o.symbol;
```
```out
| side | symbol | orders_ | shares |
| BUY | AAPL | 2 | 130 |
| BUY | MSFT | 2 | 100 |
| BUY | NULL | 4 | 230 |
| SELL | AAPL | 2 | 130 |
| SELL | MSFT | 2 | 100 |
| SELL | NULL | 4 | 230 |
| NULL | NULL | 8 | 460 |
```

In a subtotal row the column is `NULL`. If the data itself contains `NULL`, you cannot tell the two apart by looking. `GROUPING(column)` is 1 for a subtotal and 0 for a real value.

## A list in one cell

```tsql run
SELECT t.name, STRING_AGG(o.symbol, ', ') WITHIN GROUP (ORDER BY o.symbol) AS symbols
FROM dbo.traders t
JOIN (SELECT DISTINCT trader_id, symbol FROM dbo.orders) o ON o.trader_id = t.trader_id
GROUP BY t.name
ORDER BY t.name;
```
```out
| name | symbols |
| Asha | JPM |
| Ben | AAPL, XOM |
| Chen | MSFT, XOM |
| Eli | GLD |
| Farah | NVDA |
```

`STRING_AGG` has no `DISTINCT`, so remove duplicates first. If the result can be longer than 8,000 characters, cast the text to `VARCHAR(MAX)`, or the query stops with an error. In code from before 2017 you will see `FOR XML PATH('')` for the same job.

## And back again

```tsql run
SELECT s.value AS symbol, i.name
FROM STRING_SPLIT('AAPL,XOM,ZZZZ', ',') s
LEFT JOIN dbo.instruments i ON i.symbol = s.value
ORDER BY s.value;
```
```out
| symbol | name |
| AAPL | Apple |
| XOM | Exxon Mobil |
| ZZZZ | NULL |
```

`STRING_SPLIT` does not promise any order. Since 2022 a third argument, `STRING_SPLIT(text, ',', 1)`, adds the column `ordinal` with the position.

> "Turn this into one column per month" is a standard task. Write it with `CASE` if you are unsure of the `PIVOT` syntax. Interviewers accept both, and you can explain the `CASE` version line by line.

# Practice

## Closes side by side
easy | 8 | pivot

Return one row per `trade_date` with the columns `AAPL`, `NVDA` and `GLD`, each holding the close of that symbol. A missing price is `NULL`. Sort by date.

### Question
In the visible data GLD has no bar on 8 January. That day still has a row, with `NULL` under `GLD`.

### Logic
1. Take only the three columns that matter: date, symbol, close.
2. Use the symbols as new columns and the close as value.
3. There is one price per day and symbol, so any aggregate works, for example `MAX`.

### Code
```tsql
SELECT trade_date, AAPL, NVDA, GLD
FROM (SELECT trade_date, symbol, close_px FROM dbo.prices WHERE symbol IN ('AAPL', 'NVDA', 'GLD')) AS src
PIVOT (MAX(close_px) FOR symbol IN (AAPL, NVDA, GLD)) AS p
ORDER BY trade_date;
```
```tsql alt
SELECT trade_date,
       MAX(CASE WHEN symbol = 'AAPL' THEN close_px END) AS AAPL,
       MAX(CASE WHEN symbol = 'NVDA' THEN close_px END) AS NVDA,
       MAX(CASE WHEN symbol = 'GLD' THEN close_px END) AS GLD
FROM dbo.prices
WHERE symbol IN ('AAPL', 'NVDA', 'GLD')
GROUP BY trade_date
ORDER BY trade_date;
```
Without the inner filter, days on which only other symbols traded would appear with three `NULL`s.

## Far too many rows
medium | 8 | pivot, debugging
kind: bug

This report should have **one** row per trader with the shares bought and sold. Instead most traders appear several times, with `NULL` in one of the columns. Click the line that is wrong, then fix it.

```tsql buggy
SELECT trader_id, BUY AS bought, SELL AS sold
FROM (
    SELECT trader_id, symbol, side, qty  --!bug
    FROM dbo.orders
) AS src
PIVOT (SUM(qty) FOR side IN (BUY, SELL)) AS p
ORDER BY trader_id;
```

### Question
`PIVOT` never says by which columns it groups. Which columns of the source are left over here?

### Logic
`qty` is the value and `side` gives the column names. Everything else becomes the group: `trader_id` **and** `symbol`. So there is one row per trader and symbol. Remove the column that you do not need.

### Code
```tsql
SELECT trader_id, BUY AS bought, SELL AS sold
FROM (
    SELECT trader_id, side, qty
    FROM dbo.orders
) AS src
PIVOT (SUM(qty) FOR side IN (BUY, SELL)) AS p
ORDER BY trader_id;
```
Never pivot a table directly. The day somebody adds a column to it, your report falls apart. Always go through an inner query that lists its columns.

## Totals between the rows
medium | 12 | ROLLUP, GROUPING

Return the notional (quantity times price) of all fills per trader and symbol, with a subtotal per trader and a grand total. Columns: `trader`, `symbol`, `notional`. A subtotal shows `'ALL'` as symbol. The grand total shows `'ALL'` in both. Sort traders by name with the grand total last, and within a trader the symbols by name with the subtotal last.

### Question
Three levels in one list: single symbols, `Asha | ALL`, and at the very end `ALL | ALL`.

### Logic
1. Join fills, orders and traders.
2. Group with a rollup over trader and symbol. That gives exactly the three levels.
3. Use `GROUPING` to see whether a row is a subtotal, and write `ALL`.
4. Sort by the grouping flag first, then by name. Then totals come after the details.

### Code
```tsql
SELECT IIF(GROUPING(t.name) = 1, 'ALL', t.name) AS trader,
       IIF(GROUPING(o.symbol) = 1, 'ALL', o.symbol) AS symbol,
       SUM(f.qty * f.price) AS notional
FROM dbo.fills f
JOIN dbo.orders o ON o.order_id = f.order_id
JOIN dbo.traders t ON t.trader_id = o.trader_id
GROUP BY ROLLUP (t.name, o.symbol)
ORDER BY GROUPING(t.name), t.name, GROUPING(o.symbol), o.symbol;
```
`ISNULL(o.symbol, 'ALL')` gives the same output here. It is wrong as soon as the column can really be `NULL`.

## Who traded what, in one line
medium | 9 | STRING_AGG

Return for each day with fills `trade_date` and `trades`: a text such as `BUY AAPL 100, BUY MSFT 50, SELL GLD 80`. Add up the fills per side and symbol first. Within the text sort by side, then by symbol. Sort rows by date.

### Question
On 5 January AAPL was bought in two fills of 60 and 40. The text shows one entry with 100.

### Logic
1. Group the fills by day, side and symbol and add up the quantity.
2. Build the piece of text for each group.
3. Join the pieces per day with a comma, in a fixed order.

### Code
```tsql
SELECT trade_date,
       STRING_AGG(CONCAT(side, ' ', symbol, ' ', qty), ', ') WITHIN GROUP (ORDER BY side, symbol) AS trades
FROM (SELECT CAST(f.filled_at AS DATE) AS trade_date, o.side, o.symbol, SUM(f.qty) AS qty
      FROM dbo.fills f
      JOIN dbo.orders o ON o.order_id = f.order_id
      GROUP BY CAST(f.filled_at AS DATE), o.side, o.symbol) d
GROUP BY trade_date
ORDER BY trade_date;
```
Without `WITHIN GROUP` the order inside the text is undefined, and two runs can give different strings.

## Long, checked and wide again
hard | 15 | unpivot, data quality, interview

Find broken price bars. In a correct bar, `low_px` is the smallest and `high_px` the largest of the four prices. Return one row per symbol with `symbol`, `bars` (number of bars checked), and `bad_high`, `bad_low`: the number of bars whose high is below another of the four prices, and whose low is above another. Use the table `dbo.bars`. Prices can be `NULL`, and missing ones are ignored. Sort by `symbol`.

```tsql setup
CREATE TABLE dbo.bars (symbol VARCHAR(10), trade_date DATE, open_px DECIMAL(10,2), high_px DECIMAL(10,2), low_px DECIMAL(10,2), close_px DECIMAL(10,2), PRIMARY KEY (symbol, trade_date));
INSERT INTO dbo.bars SELECT symbol, trade_date, open_px, high_px, low_px, close_px FROM dbo.prices;
UPDATE dbo.bars SET high_px = close_px - 1 WHERE symbol = 'AAPL' AND DATEPART(DAY, trade_date) = 7;
UPDATE dbo.bars SET low_px = high_px + 0.5 WHERE symbol = 'NVDA' AND DATEPART(DAY, trade_date) IN (12, 13);
UPDATE dbo.bars SET open_px = NULL WHERE symbol = 'GLD' AND DATEPART(DAY, trade_date) > 20;
UPDATE dbo.bars SET high_px = NULL WHERE symbol = 'AAPL' AND DATEPART(DAY, trade_date) = 8;
```

### Question
A bar with a high of 187 and a close of 188 is broken. If the high itself is missing, there is nothing to compare, and the bar counts as fine.

### Logic
1. For each bar, make a small table of its four prices.
2. Find the largest and smallest of them. Aggregates skip `NULL`.
3. The high is bad if the largest price is above it. The low is bad if the smallest is below it.
4. Count per symbol. A comparison with `NULL` is not true, so missing values are not counted.

### Code
```tsql
SELECT b.symbol, COUNT(*) AS bars,
       SUM(CASE WHEN x.top_px > b.high_px THEN 1 ELSE 0 END) AS bad_high,
       SUM(CASE WHEN x.bottom_px < b.low_px THEN 1 ELSE 0 END) AS bad_low
FROM dbo.bars b
CROSS APPLY (SELECT MAX(v.px) AS top_px, MIN(v.px) AS bottom_px
             FROM (VALUES (b.open_px), (b.high_px), (b.low_px), (b.close_px)) AS v(px)) x
GROUP BY b.symbol
ORDER BY b.symbol;
```
SQL Server 2022 has `GREATEST` and `LEAST`, which do the same in one call. The version with `VALUES` works everywhere and extends to any number of columns.
