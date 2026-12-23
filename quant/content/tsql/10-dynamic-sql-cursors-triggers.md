---
title: Dynamic SQL, cursors and triggers
about: Three sharp tools. When each is right, and how each goes wrong
minutes: 35
tables: orders, fills, prices, accounts, instruments, traders
---
These three have a bad reputation, and mostly because of how people use them. You will meet all of them in old code, and each has one job that nothing else does as well.

## Dynamic SQL

A table name or column name cannot be a parameter. If it is only known at run time, you build the statement as text and run it with `sp_executesql`:

```tsql run
DECLARE @table SYSNAME = N'fills', @sql NVARCHAR(MAX), @n INT;

SET @sql = N'SELECT @cnt = COUNT(*) FROM dbo.' + QUOTENAME(@table) + N';';
EXEC sp_executesql @sql, N'@cnt INT OUTPUT', @cnt = @n OUTPUT;

PRINT @sql;
PRINT CONCAT(@table, ' has ', @n, ' rows');
```
```out
SELECT @cnt = COUNT(*) FROM dbo.[fills];
fills has 21 rows
```

`QUOTENAME` puts brackets around the name, so a strange name cannot break out of its place. Print the text while you develop. Most mistakes are visible at once.

## Values are parameters, never text

```tsql run
DECLARE @symbol VARCHAR(50) = 'x'' OR 1 = 1 --';

DECLARE @bad NVARCHAR(MAX) = N'SELECT COUNT(*) AS found FROM dbo.orders WHERE symbol = ''' + @symbol + N'''';
EXEC (@bad);

EXEC sp_executesql N'SELECT COUNT(*) AS found FROM dbo.orders WHERE symbol = @s', N'@s VARCHAR(50)', @s = @symbol;
```
```out
| found |
| 20 |
| found |
| 0 |
```

The first query was rewritten by its own input and returned every order. This is **SQL injection**. With a parameter the input stays a value, whatever it contains. The server can also reuse the plan.

## A pivot with unknown columns

The typical honest use: one column per symbol, for symbols nobody knows in advance.

```tsql run
DECLARE @cols NVARCHAR(MAX), @sql NVARCHAR(MAX);

SELECT @cols = STRING_AGG(QUOTENAME(symbol), ', ') WITHIN GROUP (ORDER BY symbol)
FROM (SELECT DISTINCT symbol FROM dbo.prices WHERE symbol < 'N') s;

SET @sql = N'SELECT trade_date, ' + @cols + N'
FROM (SELECT trade_date, symbol, close_px FROM dbo.prices WHERE trade_date <= @until) src
PIVOT (MAX(close_px) FOR symbol IN (' + @cols + N')) p
ORDER BY trade_date;';

EXEC sp_executesql @sql, N'@until DATE', @until = '20260107';
```
```out
| trade_date | AAPL | GLD | MSFT |
| 2026-01-05 | 188.59 | 185.52 | 410.45 |
| 2026-01-06 | 187.71 | 184.22 | 408.76 |
| 2026-01-07 | 186.53 | 183.72 | 407.22 |
```

## Cursors

A cursor walks through a result row by row. Use one when each step depends on the outcome of the one before, or when you call a procedure per row. For everything else, write a set-based statement.

```tsql run
DECLARE @owner VARCHAR(20), @cash DECIMAL(12,2);
DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT owner, cash FROM dbo.accounts ORDER BY cash DESC;
OPEN c;
FETCH NEXT FROM c INTO @owner, @cash;
WHILE @@FETCH_STATUS = 0
BEGIN
    PRINT CONCAT(@owner, ' has ', @cash);
    FETCH NEXT FROM c INTO @owner, @cash;
END
CLOSE c;
DEALLOCATE c;
```
```out
Asha has 1000.00
Ben has 250.00
Chen has 75.50
```

Write `LOCAL FAST_FORWARD` every time. The defaults are slower and leave the cursor visible to other procedures. Forgetting the second `FETCH` gives an endless loop.

## Triggers

A trigger runs by itself when a table changes. `inserted` and `deleted` hold **all** rows of the statement, not one:

```tsql run
CREATE TABLE dbo.cash_log (owner VARCHAR(20), change DECIMAL(12,2));
GO
CREATE TRIGGER dbo.trg_cash ON dbo.accounts AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO dbo.cash_log (owner, change)
    SELECT i.owner, i.cash - d.cash
    FROM inserted i
    JOIN deleted d ON d.account_id = i.account_id
    WHERE i.cash <> d.cash;
END;
GO
UPDATE dbo.accounts SET cash = cash + 10;
SELECT owner, change FROM dbo.cash_log ORDER BY owner;
```
```out
| owner | change |
| Asha | 10.00 |
| Ben | 10.00 |
| Chen | 10.00 |
```

A trigger that reads `inserted` into variables handles one row and forgets the others. That is the most common mistake with triggers.

A trigger runs **inside** the transaction of the statement. If it is slow, every change is slow. If it fails, the change fails. Use triggers for audit trails and rules that must hold for every program, and keep business logic out of them. People who do not know about the trigger will search for hours.

| Tool | Right for | Wrong for |
|---|---|---|
| dynamic SQL | names only known at run time, optional filters | values |
| cursor | steps that depend on each other, one call per row | sums, joins, updates by rule |
| trigger | audit, rules for every program | anything slow or surprising |

> If you say "cursor" in an interview, say in the same breath why a set cannot do it. If you say "dynamic SQL", say `sp_executesql`, parameters and `QUOTENAME`.

# Practice

## Count any table
easy | 9 | dynamic SQL, parameters
uses: quotename, sp_executesql

`dbo.table_list` holds table names from the schema `dbo`. For each of them that really exists, write the name and its number of rows into `dbo.table_counts (table_name, row_count)`. Names that are not tables must be skipped and must not do any harm.

```tsql setup
CREATE TABLE dbo.table_list (table_name NVARCHAR(100) PRIMARY KEY);
INSERT INTO dbo.table_list VALUES (N'orders'), (N'fills'), (N'accounts'), (N'nothing_here'), (N'orders; DROP TABLE dbo.accounts;--');
CREATE TABLE dbo.table_counts (table_name NVARCHAR(100) PRIMARY KEY, row_count INT NOT NULL);
```
```tsql verify
SELECT table_name, row_count FROM dbo.table_counts ORDER BY table_name;
SELECT COUNT(*) AS accounts_left FROM dbo.accounts;
```

### Question
Five names, three of them real tables. One entry tries to smuggle in a command.

### Logic
1. Walk through the names. `OBJECT_ID(name, 'U')` tells you whether it is a table.
2. Skip the others.
3. Build the statement with a quoted name.
4. Get the count back through an output parameter, then store it.

### Code
```tsql
DECLARE @t NVARCHAR(100), @sql NVARCHAR(MAX), @n INT;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT table_name FROM dbo.table_list WHERE OBJECT_ID(N'dbo.' + QUOTENAME(table_name), 'U') IS NOT NULL;
OPEN c;
FETCH NEXT FROM c INTO @t;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @sql = N'SELECT @cnt = COUNT(*) FROM dbo.' + QUOTENAME(@t);
    EXEC sp_executesql @sql, N'@cnt INT OUTPUT', @cnt = @n OUTPUT;
    INSERT INTO dbo.table_counts (table_name, row_count) VALUES (@t, @n);
    FETCH NEXT FROM c INTO @t;
END
CLOSE c;
DEALLOCATE c;
```
Two defences work together: the list is checked against real tables, and the name is quoted. Either would stop this attack. Use both.

## The trigger that sees one row
medium | 11 | triggers, sets, debugging
kind: bug

Every change of `limit_price` in `dbo.orders` should leave a line in `dbo.limit_log (order_id, old_px, new_px)`. When a statement changes many orders, only one line appears. Click the first line that is wrong, then fix the trigger. Changes that leave the price as it was, and changes of other columns, leave no line. A price can go from or to `NULL`, and that counts as a change.

```tsql setup
CREATE TABLE dbo.limit_log (order_id INT, old_px DECIMAL(12,2) NULL, new_px DECIMAL(12,2) NULL);
```
```tsql buggy
CREATE TRIGGER dbo.trg_limit ON dbo.orders AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @id INT, @old DECIMAL(12,2), @new DECIMAL(12,2);
    SELECT @id = order_id, @new = limit_price FROM inserted;  --!bug
    SELECT @old = limit_price FROM deleted WHERE order_id = @id;
    INSERT INTO dbo.limit_log VALUES (@id, @old, @new);
END;
```
```tsql verify
UPDATE dbo.orders SET limit_price = limit_price + 1 WHERE symbol = 'AAPL';
UPDATE dbo.orders SET status = status;
UPDATE dbo.orders SET limit_price = 5 WHERE limit_price IS NULL;
UPDATE dbo.orders SET limit_price = NULL WHERE symbol = 'NVDA';
SELECT order_id, old_px, new_px FROM dbo.limit_log ORDER BY order_id, new_px, old_px;
```

### Question
`inserted` holds as many rows as the statement changed. How many does the variable `@id` hold?

### Logic
A variable keeps one value, from whichever row was read last. Work with the sets instead:

1. Join `inserted` and `deleted` on the key. Each pair is one changed order.
2. Keep pairs whose price differs, and handle `NULL` on either side.
3. Insert them all in one statement.

### Code
```tsql
CREATE TRIGGER dbo.trg_limit ON dbo.orders AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO dbo.limit_log (order_id, old_px, new_px)
    SELECT i.order_id, d.limit_price, i.limit_price
    FROM inserted i
    JOIN deleted d ON d.order_id = i.order_id
    WHERE i.limit_price <> d.limit_price
       OR (i.limit_price IS NULL AND d.limit_price IS NOT NULL)
       OR (i.limit_price IS NOT NULL AND d.limit_price IS NULL);
END;
```
Test every trigger with a statement that changes several rows, and with one that changes none. A trigger also fires for zero rows.

## One column per symbol
medium | 12 | dynamic pivot
uses: exec

Return the closes of all symbols in `dbo.prices` side by side: `trade_date` first, then one column per symbol in alphabetical order, named like the symbol. Sort by date. The symbols are **not** known in advance: the hidden data has others.

### Question
A pivot needs its column names in the text of the query. The list has to come from the data.

### Logic
1. Build a list of the symbols, each in brackets, separated by commas, in alphabetical order.
2. Put this list into the text of a pivot query, twice: in the `SELECT` list and after `IN`.
3. Run the text.

### Code
```tsql
DECLARE @cols NVARCHAR(MAX), @sql NVARCHAR(MAX);
SELECT @cols = STRING_AGG(QUOTENAME(symbol), ', ') WITHIN GROUP (ORDER BY symbol)
FROM (SELECT DISTINCT symbol FROM dbo.prices) s;

SET @sql = N'SELECT trade_date, ' + @cols + N'
FROM (SELECT trade_date, symbol, close_px FROM dbo.prices) src
PIVOT (MAX(close_px) FOR symbol IN (' + @cols + N')) p
ORDER BY trade_date;';
EXEC sp_executesql @sql;
```
A result whose columns change with the data is hard for programs to read. For another program, return long rows and let it do the pivot.

## Search with optional filters
medium | 13 | dynamic SQL, procedures
uses: sp_executesql

Write `dbo.find_orders @symbol VARCHAR(10) = NULL, @side VARCHAR(4) = NULL, @min_qty INT = NULL`. It returns `order_id`, `symbol`, `side`, `qty` of the orders that match every filter that was given, sorted by `order_id`. A filter that is `NULL` is not applied. Build the statement dynamically and pass the values as parameters.

```tsql verify
EXEC dbo.find_orders;
EXEC dbo.find_orders @symbol = 'AAPL';
EXEC dbo.find_orders @side = 'SELL', @min_qty = 50;
EXEC dbo.find_orders @symbol = 'MSFT', @side = 'BUY', @min_qty = 1;
EXEC dbo.find_orders @symbol = ''' OR 1=1 --';
```

### Question
With no filter all orders come back. With a strange symbol, nothing comes back and nothing breaks.

### Logic
1. Start with a statement that always works: `WHERE 1 = 1`.
2. For each parameter that is given, append `AND column = @parameter`. The **name** of the parameter goes into the text, not its value.
3. Append the sort.
4. Run it and pass all three parameters. Unused ones do no harm.

### Code
```tsql
CREATE PROCEDURE dbo.find_orders @symbol VARCHAR(10) = NULL, @side VARCHAR(4) = NULL, @min_qty INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @sql NVARCHAR(MAX) = N'SELECT order_id, symbol, side, qty FROM dbo.orders WHERE 1 = 1';
    IF @symbol IS NOT NULL SET @sql += N' AND symbol = @symbol';
    IF @side IS NOT NULL SET @sql += N' AND side = @side';
    IF @min_qty IS NOT NULL SET @sql += N' AND qty >= @min_qty';
    SET @sql += N' ORDER BY order_id;';
    EXEC sp_executesql @sql, N'@symbol VARCHAR(10), @side VARCHAR(4), @min_qty INT', @symbol, @side, @min_qty;
END;
```
The static version, `WHERE (@symbol IS NULL OR symbol = @symbol) AND …`, is shorter. But one plan then has to serve every combination, and it usually reads the whole table. Here each combination gets a plan of its own.

## Give out the cash in order
hard | 16 | cursor, sequential logic

Asha's desk has a budget of 60000. Go through all `BUY` orders with a limit price in the order `placed_at`, `order_id`. Each costs `qty * limit_price`. If it still fits into the budget that is left, accept it and reduce the budget. If not, reject it and go on, because a later, smaller one may still fit. Return for each of these orders `order_id`, `cost`, `accepted` (1 or 0) and `left_after` (the budget after this order), in the same order.

### Question
With 60000 left, an order for 19050 fits and leaves 40950. The next for 50000 is rejected and the budget stays 40950. A third for 30000 fits again.

### Logic
Whether an order is accepted depends on which **earlier** ones were accepted. A running sum cannot express that, because it adds the rejected ones too. So this is a real case for going row by row:

1. Walk through the orders in time order with a cursor.
2. Compare the cost with what is left, and reduce it on success.
3. Write each decision into a table variable, with a number for the order.
4. Return the table.

### Code
```tsql
DECLARE @out TABLE (n INT IDENTITY(1,1), order_id INT, cost DECIMAL(14,2), accepted INT, left_after DECIMAL(14,2));
DECLARE @id INT, @cost DECIMAL(14,2), @budget DECIMAL(14,2) = 60000, @ok INT;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT order_id, qty * limit_price FROM dbo.orders
    WHERE side = 'BUY' AND limit_price IS NOT NULL ORDER BY placed_at, order_id;
OPEN c;
FETCH NEXT FROM c INTO @id, @cost;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @ok = IIF(@cost <= @budget, 1, 0);
    IF @ok = 1 SET @budget -= @cost;
    INSERT INTO @out (order_id, cost, accepted, left_after) VALUES (@id, @cost, @ok, @budget);
    FETCH NEXT FROM c INTO @id, @cost;
END
CLOSE c;
DEALLOCATE c;
SELECT order_id, cost, accepted, left_after FROM @out ORDER BY n;
```
A recursive CTE can do it too, one level per order. For most readers the cursor is clearer, and here it does exactly the work that is needed.
