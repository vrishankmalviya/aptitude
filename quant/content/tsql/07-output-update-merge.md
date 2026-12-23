---
title: Changing data with a record
about: UPDATE FROM, OUTPUT, deleting through a CTE, MERGE and the upsert that survives two users
minutes: 35
tables: accounts, orders, fills, prices, instruments
---
Changing data is easy. Knowing afterwards what you changed is the hard part, and T-SQL has a good answer: `OUTPUT`. This module also covers the statement that interviewers love to attack, `MERGE`.

## UPDATE with FROM

```tsql run
UPDATE o
SET o.limit_price = p.close_px
FROM dbo.orders o
JOIN dbo.prices p ON p.symbol = o.symbol AND p.trade_date = '20260107'
WHERE o.status = 'NEW';

SELECT order_id, symbol, limit_price FROM dbo.orders WHERE status = 'NEW';
```
```out
| order_id | symbol | limit_price |
| 111 | NVDA | 127.39 |
```

Name the alias after `UPDATE`. If one order matches several price rows, SQL Server takes one of them without a word, so make sure the join finds one row at most.

## OUTPUT: see what happened

`inserted` holds the new values and `deleted` the old ones. The rows come back as a result, and `OUTPUT … INTO` writes them to a table.

```tsql run
UPDATE dbo.accounts
SET cash = cash * 1.10
OUTPUT inserted.owner, deleted.cash AS before_, inserted.cash AS after_
WHERE cash > 100;

DELETE FROM dbo.accounts
OUTPUT deleted.owner, deleted.cash
WHERE cash < 100;
```
```out
| owner | before_ | after_ |
| Asha | 1000.00 | 1100.00 |
| Ben | 250.00 | 275.00 |
| owner | cash |
| Chen | 75.50 |
```

This is better than reading the rows before and after. Nobody can change them in between.

## Deleting duplicates through a CTE

In SQL Server you can change a table **through** a CTE, as long as each row can be traced back to it. That makes removing duplicates short:

```tsql run
CREATE TABLE #t (id INT IDENTITY(1,1), symbol VARCHAR(10), px DECIMAL(10,2));
INSERT INTO #t (symbol, px) VALUES ('AAPL', 190.1), ('AAPL', 190.1), ('MSFT', 412), ('AAPL', 190.1);

WITH d AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY symbol, px ORDER BY id) AS rn
    FROM #t
)
DELETE FROM d WHERE rn > 1;

SELECT id, symbol, px FROM #t ORDER BY id;
```
```out
| id | symbol | px |
| 1 | AAPL | 190.10 |
| 3 | MSFT | 412.00 |
```

## Keys that count by themselves

`IDENTITY(1,1)` gives each new row the next number. Ask for the number you just got with `SCOPE_IDENTITY()`, not with `@@IDENTITY`, which can return a number that a trigger produced in another table. For several rows use `OUTPUT inserted.id`. Numbers can have gaps: a rolled back insert does not give its number back.

```tsql run
CREATE TABLE #orders (id INT IDENTITY(100,1) PRIMARY KEY, symbol VARCHAR(10));
INSERT INTO #orders (symbol) VALUES ('AAPL');
SELECT SCOPE_IDENTITY() AS my_id;
INSERT INTO #orders (symbol) OUTPUT inserted.id, inserted.symbol VALUES ('MSFT'), ('XOM');
```
```out
| my_id |
| 100 |
| id | symbol |
| 101 | MSFT |
| 102 | XOM |
```

## MERGE

`MERGE` compares a source with a target and does insert, update and delete in one statement. It must end with a semicolon.

```tsql run
CREATE TABLE #pos (symbol VARCHAR(10) PRIMARY KEY, qty INT);
INSERT INTO #pos VALUES ('AAPL', 100), ('XOM', 50), ('GLD', 10);

MERGE #pos AS t
USING (VALUES ('AAPL', 120), ('MSFT', 30), ('XOM', 50)) AS s(symbol, qty)
   ON t.symbol = s.symbol
WHEN MATCHED AND t.qty <> s.qty THEN UPDATE SET qty = s.qty
WHEN NOT MATCHED BY TARGET THEN INSERT (symbol, qty) VALUES (s.symbol, s.qty)
WHEN NOT MATCHED BY SOURCE THEN DELETE
OUTPUT $action AS did, COALESCE(inserted.symbol, deleted.symbol) AS symbol, deleted.qty AS old_qty, inserted.qty AS new_qty;
```
```out
| did | symbol | old_qty | new_qty |
| UPDATE | AAPL | 100 | 120 |
| DELETE | GLD | 10 | NULL |
| INSERT | MSFT | NULL | 30 |
```

Three warnings, and interviewers know them all:

- `WHEN NOT MATCHED BY SOURCE THEN DELETE` deletes **everything** the source does not contain. A file with only today's symbols empties the rest of your table.
- Two source rows for one target row stop the statement with an error.
- It is not safe against a second session by itself. Both can see "not there" and both insert. Add `WITH (HOLDLOCK)` to the target.

## The upsert without MERGE

Many teams have banned `MERGE` and write two statements in a transaction. The lock hint on the update keeps others out until the end:

```tsql
BEGIN TRANSACTION;
UPDATE dbo.positions WITH (UPDLOCK, SERIALIZABLE) SET qty = @qty WHERE symbol = @symbol;
IF @@ROWCOUNT = 0
    INSERT INTO dbo.positions (symbol, qty) VALUES (@symbol, @qty);
COMMIT;
```

| Task | Pattern |
|---|---|
| change from another table | `UPDATE a SET … FROM a JOIN b` |
| know what changed | `OUTPUT deleted.x, inserted.x` |
| write an audit trail | `OUTPUT … INTO dbo.audit_log` |
| remove duplicates | CTE with `ROW_NUMBER`, `DELETE … WHERE rn > 1` |
| insert or update | update first, insert if `@@ROWCOUNT = 0`, in one transaction |

> If you write `MERGE` in an interview, mention `HOLDLOCK` yourself. If you do not, the next question will be what happens when two people run it at once.

# Practice

## A fee with a receipt
easy | 7 | OUTPUT, update
uses: output

Take a fee of 2 percent from every account with more than 200 in cash. Return the changed accounts in the same statement: `owner`, `old_cash`, `new_cash`.

### Question
You need the balance before and after for each row that was changed, and only one statement may do both.

### Logic
1. Update with a filter on the balance.
2. In the same statement, output the old value from `deleted` and the new one from `inserted`.

### Code
```tsql
UPDATE dbo.accounts
SET cash = cash * 0.98
OUTPUT inserted.owner, deleted.cash AS old_cash, inserted.cash AS new_cash
WHERE cash > 200;
```
`OUTPUT` goes between `SET` and `WHERE`. That place feels odd, and nearly everybody puts it at the end the first time.

## Keep the latest correction
medium | 10 | duplicates, CTE, delete

`dbo.px_load` contains several versions of some prices. For each `symbol` and `trade_date` keep only the row with the latest `loaded_at`. If two rows have the same `loaded_at`, keep the one with the higher `id`. Delete the others.

```tsql setup
CREATE TABLE dbo.px_load (id INT PRIMARY KEY, symbol VARCHAR(10), trade_date DATE, close_px DECIMAL(10,2), loaded_at DATETIME2(0));
INSERT INTO dbo.px_load VALUES
 (1, 'AAPL', '20260105', 188.59, '2026-01-05T18:00:00'), (2, 'AAPL', '20260105', 188.61, '2026-01-06T07:00:00'),
 (3, 'AAPL', '20260106', 187.71, '2026-01-06T18:00:00'), (4, 'MSFT', '20260105', 410.45, '2026-01-05T18:00:00'),
 (5, 'MSFT', '20260105', 410.54, '2026-01-05T18:00:00'), (6, 'MSFT', '20260105', 410.00, '2026-01-05T17:00:00');
```
```tsql verify
SELECT id, symbol, trade_date, close_px FROM dbo.px_load ORDER BY id;
```

### Question
Rows 1 and 2 are the same day, and 2 was loaded later, so 1 goes. Rows 4 and 5 were loaded at the same second, so the higher id, 5, stays.

### Logic
1. Number the rows per symbol and day: latest load first, then highest id.
2. Everything except number 1 is superfluous.
3. Delete through the CTE that holds the numbers.

### Code
```tsql
WITH v AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY symbol, trade_date ORDER BY loaded_at DESC, id DESC) AS rn
    FROM dbo.px_load
)
DELETE FROM v WHERE rn > 1;
```
For a backtest you would **not** delete the old versions. They tell you what was known at the time. Here only the current state matters.

## The merge that stops
medium | 11 | MERGE, duplicates, debugging
kind: bug

This statement should bring `dbo.positions` in line with the fills. It stops with "The MERGE statement attempted to UPDATE or DELETE the same row more than once". Click the line where the problem starts, then fix the statement. Positions are buys minus sells, and symbols that are not in the fills keep their row.

```tsql setup
CREATE TABLE dbo.positions (symbol VARCHAR(10) PRIMARY KEY, qty INT NOT NULL);
INSERT INTO dbo.positions VALUES ('AAPL', 5), ('MSFT', 0), ('TSLA', 9);
```
```tsql buggy
MERGE dbo.positions WITH (HOLDLOCK) AS t
USING (SELECT o.symbol, IIF(o.side = 'BUY', f.qty, -f.qty) AS qty  --!bug
       FROM dbo.fills f
       JOIN dbo.orders o ON o.order_id = f.order_id) AS s
   ON s.symbol = t.symbol
WHEN MATCHED THEN UPDATE SET qty = s.qty
WHEN NOT MATCHED THEN INSERT (symbol, qty) VALUES (s.symbol, s.qty);
```
```tsql verify
SELECT symbol, qty FROM dbo.positions ORDER BY symbol;
```

### Question
How many source rows does AAPL have, and how many target rows?

### Logic
There is one position per symbol, but one source row per **fill**. The server does not know which of them should win and refuses. Add the fills up per symbol first, so that every target row meets one source row.

### Code
```tsql
MERGE dbo.positions WITH (HOLDLOCK) AS t
USING (SELECT o.symbol, SUM(IIF(o.side = 'BUY', f.qty, -f.qty)) AS qty
       FROM dbo.fills f
       JOIN dbo.orders o ON o.order_id = f.order_id
       GROUP BY o.symbol) AS s
   ON s.symbol = t.symbol
WHEN MATCHED THEN UPDATE SET qty = s.qty
WHEN NOT MATCHED THEN INSERT (symbol, qty) VALUES (s.symbol, s.qty);
```
Be glad about this error. `UPDATE … FROM` with the same mistake picks one fill and says nothing.

## Every change leaves a trace
hard | 15 | OUTPUT INTO, audit, transactions

New prices arrived in `dbo.px_new`. Update `close_px` in `dbo.prices` where the new value differs, and write one line per change into `dbo.px_audit`: `symbol`, `trade_date`, `old_px`, `new_px`. Rows that are not in `dbo.prices` yet must be inserted there, with the close also used for open, high and low and a volume of 0. For them `old_px` is `NULL` in the audit. Rows with an unchanged price leave no trace.

```tsql setup
CREATE TABLE dbo.px_new (symbol VARCHAR(10), trade_date DATE, close_px DECIMAL(10,2), PRIMARY KEY (symbol, trade_date));
INSERT INTO dbo.px_new SELECT symbol, trade_date, close_px + CASE WHEN DATEPART(DAY, trade_date) = 6 THEN 0.10 ELSE 0 END FROM dbo.prices WHERE symbol = 'AAPL' AND DATEPART(DAY, trade_date) BETWEEN 5 AND 8;
INSERT INTO dbo.px_new VALUES ('AAPL', '20270104', 201.50), ('SAP', '20270104', 150.25);
CREATE TABLE dbo.px_audit (symbol VARCHAR(10), trade_date DATE, old_px DECIMAL(10,2) NULL, new_px DECIMAL(10,2) NOT NULL);
```
```tsql verify
SELECT symbol, trade_date, old_px, new_px FROM dbo.px_audit ORDER BY symbol, trade_date;
SELECT symbol, trade_date, open_px, close_px, volume FROM dbo.prices WHERE trade_date >= '20270101' ORDER BY symbol;
SELECT SUM(close_px) AS check_sum, COUNT(*) AS rows_ FROM dbo.prices;
```
```tsql hidden
INSERT INTO dbo.px_new VALUES ('MSFT', '20260303', 410.00);
```

### Question
The file has a changed price, unchanged ones and two new days. The audit must contain three lines, and it must not be possible to change a price without its line.

### Logic
1. Work inside a transaction, so that both steps count or none.
2. Update the rows that exist **and** differ. Write the old and the new value into the audit in the same statement.
3. Insert the rows that do not exist, with the same kind of output.

### Code
```tsql
BEGIN TRANSACTION;

UPDATE p
SET p.close_px = n.close_px
OUTPUT inserted.symbol, inserted.trade_date, deleted.close_px, inserted.close_px INTO dbo.px_audit (symbol, trade_date, old_px, new_px)
FROM dbo.prices p
JOIN dbo.px_new n ON n.symbol = p.symbol AND n.trade_date = p.trade_date
WHERE p.close_px <> n.close_px;

INSERT INTO dbo.prices (symbol, trade_date, open_px, high_px, low_px, close_px, volume)
OUTPUT inserted.symbol, inserted.trade_date, NULL, inserted.close_px INTO dbo.px_audit (symbol, trade_date, old_px, new_px)
SELECT n.symbol, n.trade_date, n.close_px, n.close_px, n.close_px, n.close_px, 0
FROM dbo.px_new n
WHERE NOT EXISTS (SELECT 1 FROM dbo.prices p WHERE p.symbol = n.symbol AND p.trade_date = n.trade_date);

COMMIT;
```
If `close_px` may be `NULL`, `<>` does not see a change from `NULL` to a value. SQL Server 2022 has `IS DISTINCT FROM` for this.

## Fill in the missing days
medium | 9 | insert select, not exists

`dbo.calendar_days` lists the days the desk was open. Make sure that `dbo.daily_volume` has one row for each of these days and each symbol in `dbo.instruments` of the sector `Tech`. Add the missing combinations with a volume of 0 and leave the others alone. Return the number of rows added as `added`.

```tsql setup
CREATE TABLE dbo.calendar_days (cal_date DATE PRIMARY KEY);
INSERT INTO dbo.calendar_days VALUES ('20260105'), ('20260106'), ('20260107');
CREATE TABLE dbo.daily_volume (symbol VARCHAR(10), cal_date DATE, volume BIGINT, PRIMARY KEY (symbol, cal_date));
INSERT INTO dbo.daily_volume VALUES ('AAPL', '20260105', 59754), ('MSFT', '20260106', 1200), ('XOM', '20260105', 7);
```
```tsql verify
SELECT symbol, cal_date, volume FROM dbo.daily_volume ORDER BY symbol, cal_date;
```

### Question
Three days and all tech symbols make a grid. Two of its cells are filled already.

### Logic
1. Build the grid: every day with every tech symbol.
2. Keep the cells that have no row yet.
3. Insert them with 0.
4. Read the number of rows immediately afterwards.

### Code
```tsql
INSERT INTO dbo.daily_volume (symbol, cal_date, volume)
SELECT i.symbol, c.cal_date, 0
FROM dbo.instruments i
CROSS JOIN dbo.calendar_days c
WHERE i.sector = 'Tech'
  AND NOT EXISTS (SELECT 1 FROM dbo.daily_volume v WHERE v.symbol = i.symbol AND v.cal_date = c.cal_date);

SELECT @@ROWCOUNT AS added;
```
Zero volume and "no data" are different facts. Many teams store `NULL` for a day on which the feed was down, so that nobody averages it in as a quiet day.
