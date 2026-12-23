---
title: Temp tables and table variables
about: Where to keep a result between two steps, and what each choice costs
minutes: 25
tables: orders, fills, instruments, prices
---
Long reports are built in steps. T-SQL offers four places for the result in between: a CTE, a temp table, a table variable, or a real table. They look alike and behave differently.

## A temp table

A name with `#` lives in the database `tempdb` and belongs to your session. It disappears when the session, or the procedure that made it, ends.

```tsql run
DROP TABLE IF EXISTS #filled;

SELECT order_id, SUM(qty) AS filled, SUM(qty * price) AS notional
INTO #filled
FROM dbo.fills
GROUP BY order_id;

SELECT TOP (3) o.order_id, o.symbol, f.filled, f.notional
FROM #filled f
JOIN dbo.orders o ON o.order_id = f.order_id
ORDER BY f.notional DESC;

SELECT COUNT(*) AS orders_, SUM(notional) AS total FROM #filled;
```
```out
| order_id | symbol | filled | notional |
| 108 | JPM | 150 | 30195.00 |
| 102 | MSFT | 50 | 20605.00 |
| 118 | MSFT | 50 | 20556.00 |
| orders_ | total |
| 17 | 214914.50 |
```

`SELECT … INTO` creates the table with the types of the query. The `DROP TABLE IF EXISTS` at the top lets you run the script twice in the same window.

## A CTE is not stored

A CTE only gives a name to a query. If you use it twice, SQL Server runs it twice. For a cheap query that is fine. For a heavy one that is needed in several places, put the result into a temp table. Postgres is different here: it keeps the result of a CTE that is used more than once.

## A table variable

```tsql run
DECLARE @watch TABLE (symbol VARCHAR(10) PRIMARY KEY, max_qty INT NOT NULL);
INSERT INTO @watch VALUES ('AAPL', 100), ('NVDA', 50);

SELECT o.order_id, o.symbol, o.qty, w.max_qty
FROM dbo.orders o
JOIN @watch w ON w.symbol = o.symbol
WHERE o.qty >= w.max_qty
ORDER BY o.order_id;
```
```out
| order_id | symbol | qty | max_qty |
| 101 | AAPL | 100 | 100 |
| 111 | NVDA | 60 | 50 |
```

A table variable lives until the end of the **batch**. It has no statistics. The optimizer often guesses a small number of rows and picks a plan that is terrible for a million. A rule that holds up well: table variables for a handful of rows, temp tables for everything else.

## What a rollback does to them

A temp table takes part in a transaction. A table variable does not. That makes it the right place for notes that must survive a failure:

```tsql run
CREATE TABLE #t (msg VARCHAR(20));
DECLARE @v TABLE (msg VARCHAR(20));

BEGIN TRANSACTION;
INSERT INTO #t VALUES ('in the temp table');
INSERT INTO @v VALUES ('in the variable');
ROLLBACK;

SELECT (SELECT COUNT(*) FROM #t) AS temp_rows, (SELECT COUNT(*) FROM @v) AS variable_rows;
```
```out
| temp_rows | variable_rows |
| 0 | 1 |
```

## Indexes on temp tables

A temp table can have a key and indexes like any table. Create them after loading if you join on it several times:

```tsql run
SELECT symbol, trade_date, close_px INTO #px FROM dbo.prices WHERE symbol IN ('AAPL', 'MSFT');
CREATE UNIQUE CLUSTERED INDEX ix_px ON #px (symbol, trade_date);

SELECT a.trade_date, a.close_px AS aapl, m.close_px AS msft
FROM #px a
JOIN #px m ON m.trade_date = a.trade_date AND m.symbol = 'MSFT'
WHERE a.symbol = 'AAPL' AND a.trade_date <= '20260107'
ORDER BY a.trade_date;
```
```out
| trade_date | aapl | msft |
| 2026-01-05 | 188.59 | 410.45 |
| 2026-01-06 | 187.71 | 408.76 |
| 2026-01-07 | 186.53 | 407.22 |
```

## Staging: load first, judge later

Files arrive dirty. Load them unchanged into a staging table with loose types, check there, and move only the good rows on. Keep the bad rows and say why they are bad. The questions below build such a load.

| | CTE | `@table` | `#temp` | real table |
|---|---|---|---|---|
| stored | no | yes | yes | yes |
| lives | one statement | one batch | one session | until dropped |
| statistics | from its source | none | yes | yes |
| indexes | no | keys, inline | yes | yes |
| undone by `ROLLBACK` | not stored | **no** | yes | yes |

> "Temp table or table variable?" is asked in nearly every T-SQL interview. Name statistics first, then scope, then the rollback. "Table variables live in memory" is a common answer, and it is wrong: both live in `tempdb`.

# Practice

## One result, two questions
easy | 8 | temp tables, aggregates
uses: into\s+#by_symbol

Put the notional per symbol (sum of quantity times price over all fills) into a temp table `#by_symbol` with the columns `symbol` and `notional`. Then return, from the temp table only, each symbol with its notional and its share of the total in percent (`pct`), rounded to 1 decimal. Largest first.

### Question
The shares need the total of all symbols, and the total comes from the same small table. Joining the fills once is enough.

### Logic
1. Join fills to orders, add up per symbol, store the result.
2. Read the stored rows and divide each by the sum over all of them.
3. The sum can come from a window function without a partition.

### Code
```tsql
SELECT o.symbol, SUM(f.qty * f.price) AS notional
INTO #by_symbol
FROM dbo.fills f
JOIN dbo.orders o ON o.order_id = f.order_id
GROUP BY o.symbol;

SELECT symbol, notional,
       CAST(100.0 * notional / SUM(notional) OVER () AS DECIMAL(5,1)) AS pct
FROM #by_symbol
ORDER BY notional DESC;
```
A cast to `DECIMAL(5,1)` rounds. A cast to `INT` cuts off. That difference has cost people a lot of time.

## What survives the rollback
medium | 6 | transactions, table variables
kind: trace

Predict the two numbers, then compare.

```tsql trace
CREATE TABLE #log (n INT);
DECLARE @log TABLE (n INT);
INSERT INTO #log VALUES (1);
INSERT INTO @log VALUES (1);
BEGIN TRANSACTION;
INSERT INTO #log VALUES (2), (3);
INSERT INTO @log VALUES (2), (3);
ROLLBACK;
INSERT INTO @log SELECT n + 10 FROM #log;
SELECT (SELECT SUM(n) FROM #log) AS temp_sum, (SELECT SUM(n) FROM @log) AS var_sum;
```
```out
| temp_sum | var_sum |
| 1 | 17 |
```

### Question
Write down the contents of both tables after each line. The rollback touches only one of them.

### Logic
1. Before the transaction both hold 1.
2. Inside, both get 2 and 3.
3. The rollback removes 2 and 3 from the temp table. The variable keeps them.
4. The last insert copies the one remaining row of the temp table, 1 + 10 = 11, into the variable.
5. Sums: 1, and 1 + 2 + 3 + 11 = 17.

### Code
```tsql
SELECT 1 AS temp_sum, 17 AS var_sum;
```
Error logging uses this: collect messages in a table variable, roll back, then write them to a real table.

## Good rows, bad rows
medium | 13 | staging, data quality

`dbo.staging` contains raw trades as text: `line_no`, `ref`, `symbol`, `qty_text`, `price_text`. Fill two tables that exist already:

- `dbo.good_trades (ref, symbol, qty, price)` gets the lines that are fine
- `dbo.bad_lines (line_no, reason)` gets the others, with the **first** reason that applies: `'number'` if quantity or price cannot be converted (`INT` and `DECIMAL(12,4)`), `'symbol'` if the symbol is not in `dbo.instruments`, `'repeated'` if the same `ref` was on an earlier line

```tsql setup
CREATE TABLE dbo.staging (line_no INT PRIMARY KEY, ref VARCHAR(10), symbol VARCHAR(10), qty_text VARCHAR(10), price_text VARCHAR(12));
INSERT INTO dbo.staging VALUES (1,'T1','AAPL','100','190.25'), (2,'T2','AAPL','1OO','190.30'), (3,'T3','ZZZZ','50','10.00'), (4,'T1','AAPL','100','190.25'), (5,'T4','NVDA','40',''), (6,'T5','NVDA','40','130.10'), (7,'T6','GLD','-20','185.00'), (8,'T7','YYYY','x','1'), (9,'T5','NVDA','45','130.10'), (10,'T8','GLD','10',NULL);
CREATE TABLE dbo.good_trades (ref VARCHAR(10) PRIMARY KEY, symbol VARCHAR(10) NOT NULL, qty INT NOT NULL, price DECIMAL(12,4) NOT NULL);
CREATE TABLE dbo.bad_lines (line_no INT PRIMARY KEY, reason VARCHAR(10) NOT NULL);
```
```tsql verify
SELECT ref, symbol, qty, price FROM dbo.good_trades ORDER BY ref;
SELECT line_no, reason FROM dbo.bad_lines ORDER BY line_no;
```

### Question
Line 2 has the letter O instead of zeros. Line 5 has an empty price. For a `DECIMAL`, empty text cannot be converted, and for an `INT` it would silently become 0. Line 8 has two problems, and `number` comes first.

### Logic
1. Write every line with its converted values and its reason, or `NULL` if it is fine, into a temp table. The decision is then made in one place.
2. The reason is a `CASE` with the three tests in the right order.
3. "Repeated" means: another line with the same `ref` and a lower line number exists.
4. Copy the lines without a reason into one table and the others into the second.

### Code
```tsql
SELECT s.line_no, s.ref, s.symbol,
       TRY_CONVERT(INT, s.qty_text) AS qty,
       TRY_CONVERT(DECIMAL(12,4), s.price_text) AS price,
       CASE
           WHEN TRY_CONVERT(INT, s.qty_text) IS NULL OR TRY_CONVERT(DECIMAL(12,4), s.price_text) IS NULL THEN 'number'
           WHEN NOT EXISTS (SELECT 1 FROM dbo.instruments i WHERE i.symbol = s.symbol) THEN 'symbol'
           WHEN EXISTS (SELECT 1 FROM dbo.staging e WHERE e.ref = s.ref AND e.line_no < s.line_no) THEN 'repeated'
       END AS reason
INTO #checked
FROM dbo.staging s;

INSERT INTO dbo.good_trades (ref, symbol, qty, price)
SELECT ref, symbol, qty, price FROM #checked WHERE reason IS NULL;

INSERT INTO dbo.bad_lines (line_no, reason)
SELECT line_no, reason FROM #checked WHERE reason IS NOT NULL;
```
Every line ends up in exactly one of the two tables. Check that at the end of every load: lines in = good + bad.

## Reconcile with the broker
hard | 16 | FULL JOIN, reconciliation, interview

`dbo.broker_file` holds what the broker says we traded: `symbol`, `side`, `qty`, `notional`. Compare it with our own fills, added up per symbol and side. Return `symbol`, `side`, `our_qty`, `broker_qty` and `status`: `'ours only'`, `'broker only'`, `'quantity'` if the quantities differ, `'price'` if the quantities match and the notionals differ by more than 1.00. Return only rows with a difference, and show missing quantities as `NULL`. Sort by `symbol`, `side`.

```tsql setup
CREATE TABLE dbo.broker_file (symbol VARCHAR(10), side VARCHAR(4), qty INT, notional DECIMAL(14,2), PRIMARY KEY (symbol, side));
INSERT INTO dbo.broker_file
SELECT o.symbol, o.side, SUM(f.qty) + CASE WHEN o.symbol = 'MSFT' AND o.side = 'BUY' THEN 10 ELSE 0 END, SUM(f.qty * f.price) + CASE WHEN o.symbol = 'NVDA' THEN 25 WHEN o.symbol = 'GLD' THEN 0.40 ELSE 0 END
FROM dbo.fills f JOIN dbo.orders o ON o.order_id = f.order_id
WHERE NOT (o.symbol = 'AAPL' AND o.side = 'SELL')
GROUP BY o.symbol, o.side;
INSERT INTO dbo.broker_file VALUES ('TSLA', 'BUY', 5, 1250.00);
```

### Question
Rows can be missing on **either** side, so neither table can lead. Small differences of up to 1.00 come from rounding and are not reported.

### Logic
1. Add up our fills per symbol and side.
2. Join both lists with a `FULL JOIN` on symbol **and** side, so that rows without a partner stay.
3. Take symbol and side from whichever half exists.
4. Decide the status in the order of the text. Test for the missing halves first, because everything after them compares with `NULL`.
5. Keep rows with a status.

### Code
```tsql
SELECT o.symbol, o.side, SUM(f.qty) AS qty, SUM(f.qty * f.price) AS notional
INTO #ours
FROM dbo.fills f
JOIN dbo.orders o ON o.order_id = f.order_id
GROUP BY o.symbol, o.side;

SELECT COALESCE(a.symbol, b.symbol) AS symbol,
       COALESCE(a.side, b.side) AS side,
       a.qty AS our_qty,
       b.qty AS broker_qty,
       s.status
FROM #ours a
FULL JOIN dbo.broker_file b ON b.symbol = a.symbol AND b.side = a.side
CROSS APPLY (VALUES (CASE
    WHEN b.symbol IS NULL THEN 'ours only'
    WHEN a.symbol IS NULL THEN 'broker only'
    WHEN a.qty <> b.qty THEN 'quantity'
    WHEN ABS(a.notional - b.notional) > 1.00 THEN 'price'
END)) AS s(status)
WHERE s.status IS NOT NULL
ORDER BY symbol, side;
```
Every trading firm runs this comparison each evening. A `LEFT JOIN` would hide exactly the most dangerous case: a trade the broker knows about and you do not.
