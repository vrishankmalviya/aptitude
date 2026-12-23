---
title: From SQL to T-SQL
about: What changes when the database is SQL Server
minutes: 30
tables: orders, instruments, traders
---
T-SQL is the dialect of Microsoft SQL Server, and many banks and funds run their books on it. Most of what you know from SQL carries over. This module covers what does not. The practice engine here runs T-SQL in your browser, and its answers were compared with a real SQL Server 2022.

## TOP instead of LIMIT

`TOP (n)` sits right after `SELECT`. `WITH TIES` also keeps rows equal to the last one, which saves you from cutting a tie in half.

```tsql run
SELECT TOP (3) order_id, symbol, qty
FROM dbo.orders
ORDER BY qty DESC, order_id;

SELECT TOP (3) WITH TIES symbol, qty
FROM dbo.orders
WHERE side = 'SELL'
ORDER BY qty DESC;
```
```out
| order_id | symbol | qty |
| 103 | XOM | 300 |
| 108 | JPM | 150 |
| 101 | AAPL | 100 |
| symbol | qty |
| XOM | 100 |
| MSFT | 80 |
| AAPL | 70 |
```

Tables live in a schema, and the usual one is `dbo`. Write it. It avoids a lookup and makes clear which table you mean. End statements with a semicolon too: some newer statements refuse to run without one.

To page through rows, use `OFFSET` and `FETCH`, which need an `ORDER BY`:

```tsql run
SELECT order_id, symbol
FROM dbo.orders
ORDER BY order_id
OFFSET 5 ROWS FETCH NEXT 3 ROWS ONLY;
```
```out
| order_id | symbol |
| 106 | AAPL |
| 107 | NVDA |
| 108 | JPM |
```

## Text

`+` joins text. If one side is `NULL`, the whole result is `NULL`. `CONCAT` treats `NULL` as empty and converts numbers for you.

```tsql run
SELECT symbol,
       name + ' / ' + sector AS with_plus,
       CONCAT(name, ' / ', sector) AS with_concat,
       LEN(name) AS letters
FROM dbo.instruments
WHERE symbol IN ('AAPL', 'GLD');
```
```out
| symbol | with_plus | with_concat | letters |
| AAPL | Apple / Tech | Apple / Tech | 5 |
| GLD | NULL | Gold Trust /  | 10 |
```

Two surprises for people coming from Postgres:

- Comparisons usually ignore case. With the default settings, `'aapl' = 'AAPL'` is true.
- Trailing spaces are ignored in comparisons, and `LEN` does not count them.

```tsql run
SELECT CASE WHEN 'aapl' = 'AAPL' THEN 'equal' ELSE 'different' END AS case_test,
       CASE WHEN 'AAPL  ' = 'AAPL' THEN 'equal' ELSE 'different' END AS space_test,
       LEN('AAPL  ') AS len_, DATALENGTH('AAPL  ') AS bytes_;
```
```out
| case_test | space_test | len_ | bytes_ |
| equal | equal | 4 | 6 |
```

Write `N'...'` for text that may hold characters outside the plain Latin set, and store it in an `NVARCHAR` column.

## Whole numbers stay whole

Dividing two `INT` values gives an `INT`. The rest is thrown away without a warning.

```tsql run
SELECT 7 / 2 AS cut, 7 / 2.0 AS kept, -7 / 2 AS towards_zero,
       CAST(7 AS DECIMAL(10,4)) / 2 AS explicit;
```
```out
| cut | kept | towards_zero | explicit |
| 3 | 3.500000 | -3 | 3.500000 |
```

A fill ratio written as `filled / qty` is therefore 0 for every partly filled order. Multiply by `1.0` first, or cast.

Sums overflow as well. `SUM` of an `INT` column returns an `INT`, which ends near 2.1 billion. Traded quantity can pass that in a day, so write `SUM(CAST(qty AS BIGINT))`.

## NULL helpers

```tsql run
SELECT order_id,
       ISNULL(limit_price, 0) AS with_isnull,
       COALESCE(limit_price, 0) AS with_coalesce,
       IIF(limit_price IS NULL, 'market', 'limit') AS kind
FROM dbo.orders
WHERE order_id IN (101, 102);
```
```out
| order_id | with_isnull | with_coalesce | kind |
| 101 | 190.50 | 190.50 | limit |
| 102 | 0.00 | 0.00 | market |
```

`ISNULL` takes two arguments and keeps the type of the **first**. That can cut off text:

```tsql run
DECLARE @code VARCHAR(3) = NULL;
SELECT ISNULL(@code, 'unknown') AS cut_off, COALESCE(@code, 'unknown') AS whole;
```
```out
| cut_off | whole |
| unk | unknown |
```

## What T-SQL does not have

| Postgres | T-SQL |
|---|---|
| `LIMIT 5` | `TOP (5)` or `OFFSET … FETCH` |
| `true` / `false` | the `BIT` type, 1 and 0 |
| `JOIN … USING (id)` | write `ON a.id = b.id` |
| `a \|\| b` | `a + b` or `CONCAT(a, b)` |
| `x::int` | `CAST(x AS INT)` |
| `now()` | `SYSDATETIME()` |
| `COUNT(*) FILTER (WHERE …)` | `SUM(CASE WHEN … THEN 1 ELSE 0 END)` |
| `LATERAL` | `CROSS APPLY` |

A condition is not a value either. `SELECT qty > 100` is a syntax error, so wrap it in `CASE` or `IIF`.

## GO is not SQL

Scripts are full of lines that say `GO`. That word belongs to the tools, not to the language. It cuts the script into batches that are sent one at a time, and variables do not survive it.

```tsql run fails
DECLARE @symbol VARCHAR(10) = 'AAPL';
SELECT COUNT(*) AS orders_ FROM dbo.orders WHERE symbol = @symbol;
GO
SELECT @symbol AS symbol;
```
```out
| orders_ |
| 4 |
Msg 137, Level 15, State 1, Line 4
Must declare the scalar variable "@symbol".
```

> In interviews for SQL Server shops, expect these: the difference between `ISNULL` and `COALESCE`, why `7 / 2` is 3, what `WITH TIES` does, and what `GO` is.

# Practice

## Top three sells, ties included
easy | 5 | TOP, ties
order: qty

Return `order_id`, `symbol` and `qty` of the three largest `SELL` orders. If other orders are as large as the third one, return them as well. Largest first.

### Question
Sort the sells from large to small and stop after three, unless the fourth is as big as the third. Then the fourth belongs in the answer too.

### Logic
1. Filter to sells.
2. Sort by quantity, largest first.
3. `TOP (3) WITH TIES` keeps going while the sort value equals the last one.

If you add `order_id` to the sort there are no ties any more, so leave it out here.

### Code
```tsql
SELECT TOP (3) WITH TIES order_id, symbol, qty
FROM dbo.orders
WHERE side = 'SELL'
ORDER BY qty DESC;
```
`WITH TIES` needs an `ORDER BY` and compares only the sort columns.

## A label for every instrument
easy | 7 | text, NULL

Return `symbol` and `label` for all instruments, sorted by symbol. The label looks like `Apple (Tech, USD)`. When the sector is missing, write `other` in its place.

### Question
For Gold Trust the sector is `NULL`, so its label should read `Gold Trust (other, USD)`.

### Logic
1. Replace a missing sector with `other`.
2. Glue the pieces together: name, a space and bracket, sector, comma, currency, bracket.
3. Do the replacement first, otherwise one missing piece either wipes the text or leaves a hole.

### Code
```tsql
SELECT symbol,
       CONCAT(name, ' (', COALESCE(sector, 'other'), ', ', currency, ')') AS label
FROM dbo.instruments
ORDER BY symbol;
```
With `+` instead of `CONCAT` this also works, because `COALESCE` has already removed the `NULL`.

## The ratio that is always zero
medium | 8 | integer division, debugging
kind: bug

This report shows each order as a share of a 400 share limit. Every value comes out as 0. Click the line that causes it, then fix the query so that `used_pct` is a percentage with two decimals.

```tsql buggy
SELECT order_id,
       qty,
       CAST(qty / 400 * 100 AS DECIMAL(6,2)) AS used_pct  --!bug
FROM dbo.orders
WHERE qty < 400
ORDER BY order_id;
```

### Question
An order for 100 shares uses 25.00 percent of the limit. The query says 0.00.

### Logic
The expression runs from left to right. `qty / 400` divides two whole numbers, so it is 0 for anything under 400. Multiplying by 100 and casting afterwards cannot bring the lost part back. The first step has to use a decimal.

### Code
```tsql
SELECT order_id,
       qty,
       CAST(qty * 100.0 / 400 AS DECIMAL(6,2)) AS used_pct
FROM dbo.orders
WHERE qty < 400
ORDER BY order_id;
```
Multiply first, with `100.0`, and divide last. The cast on the outside only sets how many decimals you see.

## Page two of the order list
medium | 7 | OFFSET, FETCH

A screen shows five orders per page, newest first by `placed_at`, then by `order_id` from high to low. Return `order_id` and `placed_at` for page 2.

### Question
Page 1 holds the five newest orders. Page 2 holds the next five.

### Logic
1. Sort the way the screen does, with a unique column at the end. Otherwise a row can show up on two pages.
2. Skip the rows of the earlier pages: (page - 1) times 5.
3. Fetch five.

### Code
```tsql
SELECT order_id, placed_at
FROM dbo.orders
ORDER BY placed_at DESC, order_id DESC
OFFSET 5 ROWS FETCH NEXT 5 ROWS ONLY;
```
`OFFSET` still reads the skipped rows. For page 5,000 of a big table people remember the last key they showed and ask for rows before it: `WHERE order_id < @last_seen`.

## Count buys and sells in one row
hard | 10 | conditional sums

Return one row per symbol with `symbol`, `buys`, `sells` (number of orders) and `buy_ratio`, the share of orders that are buys as a decimal with four places. Sort by symbol.

### Question
AAPL has two buys and two sells, so its row is `AAPL, 2, 2, 0.5000`.

### Logic
1. Make one group per symbol.
2. T-SQL has no `FILTER`, so count with a sum: add 1 when the row matches and 0 when it does not.
3. For the ratio, divide the buys by all rows in the group. One side has to be a decimal.
4. Cast the result to four places.

### Code
```tsql
SELECT symbol,
       SUM(CASE WHEN side = 'BUY' THEN 1 ELSE 0 END) AS buys,
       SUM(CASE WHEN side = 'SELL' THEN 1 ELSE 0 END) AS sells,
       CAST(1.0 * SUM(CASE WHEN side = 'BUY' THEN 1 ELSE 0 END) / COUNT(*) AS DECIMAL(6,4)) AS buy_ratio
FROM dbo.orders
GROUP BY symbol
ORDER BY symbol;
```
```tsql alt
SELECT symbol,
       COUNT(CASE WHEN side = 'BUY' THEN 1 END) AS buys,
       COUNT(CASE WHEN side = 'SELL' THEN 1 END) AS sells,
       CAST(AVG(CASE WHEN side = 'BUY' THEN 1.0 ELSE 0 END) AS DECIMAL(6,4)) AS buy_ratio
FROM dbo.orders
GROUP BY symbol
ORDER BY symbol;
```
`COUNT(CASE WHEN … THEN 1 END)` works because `COUNT` skips `NULL`. Watch out for `COUNT(CASE … ELSE 0 END)`: zero is a value, so it counts every row.
