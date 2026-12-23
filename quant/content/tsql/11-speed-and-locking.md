---
title: Speed and locking
about: Pages, indexes and waiting. How to make a query fast without making it wrong
minutes: 35
tables: orders, prices, accounts, fills
---
SQL Server is rarely slow because it computes slowly. It is slow because it reads too much, or because it waits for somebody else. This module covers both.

The numbers here were measured on SQL Server 2022 with a table of one million trades, 5,000 of them in AAPL. The practice engine on this page has no plans or timings of its own, so try these commands again when you have a real server.

## Count pages, not milliseconds

SQL Server reads and writes data in pages of 8 KB. Times change with load and cache. The number of pages a query touches does not, so tune with this number:

```tsql
SET STATISTICS IO ON;
SELECT trade_id, price FROM dbo.trades
WHERE symbol = 'AAPL' AND traded_at >= '20260106' AND traded_at < '20260107';
-- Messages: Table 'trades'. Scan count 1, logical reads 10237, ...
```

That is the whole table, about 80 MB, for 432 rows.

## Clustered and nonclustered

The **clustered** index is the table itself, sorted by its key. There can be only one, and the primary key gets it unless you say otherwise. A **nonclustered** index is a sorted copy of some columns that points back to the row.

The same query, measured with different indexes:

| Index | Pages read |
|---|---|
| none that fits | 10,237 |
| `(symbol, traded_at)` | 1,337 |
| `(symbol, traded_at) INCLUDE (price)` | 6 |

The second line surprises many people. The index finds the 432 rows at once, but `price` is not in it. The server has to jump back into the table for each row, a **key lookup**. The third index contains everything the query needs. It **covers** the query.

## Do not touch the column

An index is sorted by the column, not by a function of it. The same day of AAPL, asked in different ways, with the covering index in place:

| Condition | Pages read |
|---|---|
| `traded_at >= '20260106' AND traded_at < '20260107'` | 6 |
| `CONVERT(CHAR(8), traded_at, 112) = '20260106'` | 24, all days of AAPL |
| `UPPER(symbol) = 'AAPL'` | 4,219, the whole index |
| `symbol = N'AAPL'` | 4,219, the whole index |

The last line is the nasty one. `symbol` is a `VARCHAR` column, and `N'…'` is Unicode text. SQL Server converts the **column**, row by row, to compare them. Many programs send all text as Unicode, and then every query is slow. Make the parameter the same type as the column. How bad it gets depends on the collation of the column, and this was measured with the common default of US servers.

One exception is worth knowing: `CAST(traded_at AS DATE) = '20260106'` can use the index. It read 7 pages.

## One plan for everybody

The first time a procedure runs, the server makes a plan for the values it was called with and keeps it. If the first call asks for a tiny symbol and the next for one with half of all rows, the second gets a plan made for a few rows. This is **parameter sniffing**. The sign is a procedure that is fast on some days and slow on others, with the same data. `OPTION (RECOMPILE)` on the statement makes a new plan each time. That costs a little time per call and removes the problem.

## Large sums: columnstore

A columnstore index keeps each column by itself, compressed. The sum of all trades per symbol read 10,237 pages from the table and 353 from a columnstore index. For reports over millions of rows it is the first thing to try. For finding single rows it is the wrong tool.

## Who waits for whom

By default, a reader waits for a writer: a row that another transaction has changed and not yet committed is locked. Three ways out are offered:

- `READ_COMMITTED_SNAPSHOT`, a setting of the database. Readers see the last committed version and do not wait. New databases should have it.
- Short transactions. Do the slow work first, then open the transaction, change, commit.
- `WITH (NOLOCK)`. It does not wait, and it also reads changes that are rolled back later. It can even count rows twice or skip them. Do not use it for anything that has to be right.

## Deadlocks

Transaction A holds row 1 and wants row 2. Transaction B holds row 2 and wants row 1. Neither can go on. After a few seconds the server ends one of them with error 1205. The cure is to take locks **always in the same order**, for example by account number, and to retry the victim.

> A good answer to "the report is slow" has an order: look at the plan and the pages read, find the largest step, ask whether an index can shrink it, check for functions and type mismatches on columns, and only then talk about hardware.

# Practice

## Fifty million kilobytes
easy | 5 | pages, estimates
kind: number
answer: 50
tolerance: 0.5
unit: GB

A table has 500 million rows of 100 bytes each. A page holds 8,060 bytes of rows and takes 8 KB. How many GB does a full scan read? Count a GB as one million KB, and fill pages only with whole rows.

### Question
Go from rows per page to pages, and from pages to size.

### Logic
1. 8060 / 100 gives 80 whole rows per page.
2. 500 million rows / 80 = 6.25 million pages.
3. Times 8 KB = 50 million KB = 50 GB.

### Code
```tsql
SELECT CAST(500000000 / (8060 / 100) * 8 / 1000000.0 AS DECIMAL(10,1)) AS gb;
```
At 1 GB per second that is almost a minute, if nothing else is running. An index lookup for one row reads about four pages, 32 KB.

## Let the index work
medium | 11 | sargable, rewrite
avoid: left\s*\(, isnull\s*\(, convert\s*\(, format\s*\(, coalesce\s*\(

This query is correct, but no index can help it, because every column is wrapped in a function. Rewrite the conditions so that `placed_at`, `symbol` and `limit_price` stand alone. The result must stay the same.

```tsql
DECLARE @month CHAR(6) = (SELECT CONVERT(CHAR(6), MIN(placed_at), 112) FROM dbo.orders);
SELECT order_id, symbol, limit_price
FROM dbo.orders
WHERE CONVERT(CHAR(6), placed_at, 112) = @month
  AND LEFT(symbol, 1) = 'A'
  AND ISNULL(limit_price, 0) > 100
ORDER BY order_id;
```
```tsql hidden
INSERT INTO dbo.orders VALUES (301, 2, 'AAPL', 'BUY', 1, 150, 'NEW', '2026-03-01 00:00:00');
```

### Question
The three conditions mean: placed in the month of the oldest order, symbol starts with A, and limit price above 100. Orders without a limit price do not count.

### Logic
1. Compute the first day of the month once, into a variable. A calculation on a variable costs nothing.
2. The month is a range: from this day up to, but not including, the first of the next month.
3. "Starts with A" is a range too. `LIKE 'A%'` can use an index because the text begins with fixed letters.
4. `ISNULL` is not needed. A comparison with `NULL` is never true, so those rows drop out by themselves.

### Code
```tsql
DECLARE @first DATE = (SELECT DATEFROMPARTS(YEAR(MIN(placed_at)), MONTH(MIN(placed_at)), 1) FROM dbo.orders);
SELECT order_id, symbol, limit_price
FROM dbo.orders
WHERE placed_at >= @first AND placed_at < DATEADD(MONTH, 1, @first)
  AND symbol LIKE 'A%'
  AND limit_price > 100
ORDER BY order_id;
```
`LIKE '%A'` is different. The beginning is open, so the whole index has to be read, just as you cannot look up "all words ending in -ing" in a dictionary.

## An index that covers
medium | 10 | index design, INCLUDE

This query runs thousands of times a day:

```tsql
SELECT trade_date, close_px, volume
FROM dbo.px_heap
WHERE symbol = @symbol AND trade_date >= @from
ORDER BY trade_date;
```

Create **one** nonclustered index `ix_px` on `dbo.px_heap`, so that the query finds its rows directly, needs no sort and never goes back to the table. Put only what is needed for searching and sorting into the key.

```tsql setup
SELECT symbol, trade_date, open_px, high_px, low_px, close_px, volume INTO dbo.px_heap FROM dbo.prices;
```
```tsql verify
SELECT c.name AS column_, ic.key_ordinal, ic.is_included_column
FROM sys.indexes i
JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
WHERE i.object_id = OBJECT_ID('dbo.px_heap') AND i.name = 'ix_px'
ORDER BY ic.is_included_column, ic.key_ordinal, c.name;
SELECT COUNT(*) AS indexes_ FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.px_heap') AND name IS NOT NULL;
```

### Question
Four columns appear in the query. Which of them search or sort, and which are only shown?

### Logic
1. `symbol` is compared with `=`, so it comes first.
2. `trade_date` has the range and the sort, so it comes second. Within a symbol the rows are then in date order.
3. `close_px` and `volume` are only shown. Add them as included columns. They are stored in the index but not sorted.

### Code
```tsql
CREATE NONCLUSTERED INDEX ix_px ON dbo.px_heap (symbol, trade_date) INCLUDE (close_px, volume);
```
Without `INCLUDE` the server either jumps back into the table for every row or, if there are many, gives up on the index and reads everything. Every index also slows down writing, so do not build one for each query.

## Two transfers, one deadlock
medium | 8 | deadlock, locks
kind: interleave

Two sessions move money at the same time: session A from Asha to Ben, session B from Ben to Asha. Each update takes the lock on its row and keeps it until the commit. Run the steps in an order that leaves both waiting for each other.

```threads
shared asha = ''
shared ben = ''
goal Find an order in which both sessions wait forever.
thread session A
[asha === '' || asha === 'A'] asha = 'A' | UPDATE accounts ... WHERE owner = 'Asha'
[ben === '' || ben === 'A'] ben = 'A' | UPDATE accounts ... WHERE owner = 'Ben'
asha = ''; ben = '' | COMMIT
thread session B
[ben === '' || ben === 'B'] ben = 'B' | UPDATE accounts ... WHERE owner = 'Ben'
[asha === '' || asha === 'B'] asha = 'B' | UPDATE accounts ... WHERE owner = 'Asha'
asha = ''; ben = '' | COMMIT
broken when deadlock
```

### Question
A session can only continue when the row it wants is free. When is neither of the two rows free for the session that wants it?

### Logic
Let each session do only its **first** update. A now holds Asha's row, B holds Ben's row, and each wants the other one. Nobody can commit, because nobody gets past the second update.

The cure: both sessions lock the rows in the same order, for example by owner name. Then the second one waits at the very first step, holds nothing, and no circle can form.

### Code
```tsql
CREATE PROCEDURE dbo.transfer_in_order @from VARCHAR(20), @to VARCHAR(20), @amount DECIMAL(12,2)
AS
BEGIN
    SET NOCOUNT, XACT_ABORT ON;
    BEGIN TRANSACTION;
    -- one statement locks both rows, always in the order of the key
    UPDATE dbo.accounts
    SET cash = cash + CASE WHEN owner = @to THEN @amount ELSE -@amount END
    WHERE owner IN (@from, @to);
    COMMIT;
END;
```
Even with a good order, deadlocks can happen through indexes you did not think of. So the caller should still retry on error 1205.

## Two workers, one job
hard | 14 | locking, queues, OUTPUT, interview
uses: output

`dbo.jobs` is a work list. Several programs call `dbo.next_job @worker VARCHAR(20)` to get work. Write the procedure so that **one** statement picks the open job with the highest `priority` (for equal ones the lowest `job_id`), sets it to `'running'` with the name of the worker, and returns its `job_id` and `payload`. If no job is open, it returns no row. Two programs must never get the same job.

```tsql setup
CREATE TABLE dbo.jobs (job_id INT PRIMARY KEY, priority INT NOT NULL, status VARCHAR(10) NOT NULL, worker VARCHAR(20) NULL, payload VARCHAR(30) NOT NULL);
INSERT INTO dbo.jobs VALUES (1, 1, 'open', NULL, 'load prices'), (2, 5, 'open', NULL, 'price options'), (3, 5, 'open', NULL, 'mark books'), (4, 9, 'done', 'w0', 'old one');
```
```tsql verify
DECLARE @got TABLE (n INT IDENTITY(1,1), job_id INT, payload VARCHAR(30));
INSERT INTO @got (job_id, payload) EXEC dbo.next_job @worker = 'w1';
INSERT INTO @got (job_id, payload) EXEC dbo.next_job @worker = 'w2';
INSERT INTO @got (job_id, payload) EXEC dbo.next_job @worker = 'w1';
INSERT INTO @got (job_id, payload) EXEC dbo.next_job @worker = 'w3';
SELECT n, job_id, payload FROM @got ORDER BY n;
SELECT job_id, status, worker FROM dbo.jobs ORDER BY job_id;
```
```tsql hidden
DELETE FROM dbo.jobs WHERE job_id = 2;
INSERT INTO dbo.jobs VALUES (2, 5, 'open', NULL, 'price options');
```

### Question
"Look for an open job, then mark it" are two steps. Between them another program can find the same job. Finding and marking must be one step.

### Logic
1. A CTE finds the best open job: `TOP (1)` with the right sort.
2. The update goes **through** the CTE, so it changes exactly this row.
3. `OUTPUT` returns the job in the same statement.
4. Lock hints: `UPDLOCK` keeps the row while it is being chosen, and `READPAST` lets other workers skip locked rows instead of waiting for them.

### Code
```tsql
CREATE PROCEDURE dbo.next_job @worker VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    WITH j AS (
        SELECT TOP (1) job_id, status, worker, payload
        FROM dbo.jobs WITH (ROWLOCK, UPDLOCK, READPAST)
        WHERE status = 'open'
        ORDER BY priority DESC, job_id
    )
    UPDATE j
    SET status = 'running', worker = @worker
    OUTPUT inserted.job_id, inserted.payload;
END;
```
Think about a worker that dies in the middle. Its job stays `running` forever. Real queues store the start time and give a job back after a timeout, which means a job can run twice. So jobs must be safe to repeat.
