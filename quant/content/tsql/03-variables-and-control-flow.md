---
title: Variables, IF and WHILE
about: T-SQL is also a programming language. Learn its rules, and when not to use it as one
minutes: 30
tables: orders, fills, accounts, prices, traders
---
Plain SQL is one question and one answer. T-SQL scripts have variables, conditions and loops, and years of business logic sit in them. You need to read them safely and to know where they surprise you.

## Variables

```tsql run
DECLARE @symbol VARCHAR(10) = 'AAPL', @orders INT, @shares INT;

SELECT @orders = COUNT(*), @shares = SUM(qty)
FROM dbo.orders
WHERE symbol = @symbol;

PRINT CONCAT(@symbol, ': ', @orders, ' orders, ', @shares, ' shares');
SELECT @orders AS orders_, @shares AS shares_;
```
```out
AAPL: 4 orders, 260 shares
| orders_ | shares_ |
| 4 | 260 |
```

A variable without a value is `NULL`. Give a length to every text variable: `DECLARE @s VARCHAR` means `VARCHAR(1)` and cuts your symbol to one letter without an error.

## Two ways to assign, two behaviours

`SET` with a subquery gives `NULL` when no row is found, and an error when there are several. `SELECT @x = …` is different in both cases:

```tsql run
DECLARE @px DECIMAL(12,2) = 1.00;

SELECT @px = close_px FROM dbo.prices WHERE symbol = 'NOPE';
PRINT CONCAT('after SELECT: ', @px);

SET @px = (SELECT close_px FROM dbo.prices WHERE symbol = 'NOPE');
PRINT CONCAT('after SET: ', ISNULL(CAST(@px AS VARCHAR(20)), 'NULL'));
```
```out
after SELECT: 1.00
after SET: NULL
```

With no row, `SELECT` leaves the **old value** in place. In a loop this means that one symbol silently gets the price of the one before. With several rows, `SELECT` keeps the last one it happened to read.

## IF and BEGIN ... END

`IF` controls exactly **one** statement. For more, put `BEGIN` and `END` around them, as with braces in C++.

```tsql run
DECLARE @open INT = (SELECT COUNT(*) FROM dbo.orders WHERE status = 'NEW');
IF @open > 0
BEGIN
    PRINT CONCAT(@open, ' order(s) still open');
    PRINT 'the day cannot be closed';
END
ELSE
    PRINT 'all clear';
```
```out
1 order(s) still open
the day cannot be closed
```

To test whether something exists, write `IF EXISTS (SELECT 1 FROM …)`. It stops at the first row and does not count them all.

## WHILE

```tsql run
DECLARE @balance DECIMAL(12,2) = 1000, @year INT = 0;
WHILE @balance < 1200
BEGIN
    SET @balance = @balance * 1.05;
    SET @year += 1;
END
SELECT @year AS years_, @balance AS balance;
```
```out
| years_ | balance |
| 4 | 1215.51 |
```

`BREAK` leaves the loop and `CONTINUE` starts the next round. Forgetting to change the variable gives a loop that never ends.

## How many rows was that

`@@ROWCOUNT` holds the number of rows the **last** statement touched. Every statement resets it, also a harmless `SET` or `IF`. Save it at once:

```tsql run
DECLARE @n INT;
UPDATE dbo.accounts SET cash = cash + 1 WHERE cash > 100;
SET @n = @@ROWCOUNT;
IF @n = 0 PRINT 'nothing changed';
PRINT CONCAT(@n, ' accounts changed, and @@ROWCOUNT is now ', @@ROWCOUNT);
```
```out
2 accounts changed, and @@ROWCOUNT is now 0
```

## Think in sets, not in rows

A loop that touches one row per round makes the server start a statement for each. A single statement over all rows is often a hundred times faster, shorter, and right or wrong as a whole. When you see `WHILE` in a script, ask what one `UPDATE` or one window function would look like.

Loops are fine for work **around** the data: go through databases, retry something, or cut a huge delete into pieces.

## Deleting in pieces

One `DELETE` of 50 million rows locks the table for minutes and fills the transaction log. Remove a few thousand at a time, so others can work in between:

```tsql run
DECLARE @rows INT = 1, @rounds INT = 0;
WHILE @rows > 0
BEGIN
    DELETE TOP (10) FROM dbo.prices WHERE trade_date < '20260115';
    SET @rows = @@ROWCOUNT;
    IF @rows > 0 SET @rounds += 1;
END
SELECT @rounds AS rounds, (SELECT COUNT(*) FROM dbo.prices WHERE trade_date < '20260115') AS left_over;
```
```out
| rounds | left_over |
| 4 | 0 |
```

| Task | Write |
|---|---|
| assign one value | `SET @x = …` |
| assign several from one row | `SELECT @a = …, @b = …`, then check `@@ROWCOUNT` |
| is there a row | `IF EXISTS (SELECT 1 …)` |
| running total, previous row | window function, no loop |
| huge update or delete | `WHILE` with `TOP (n)` |

> "How would you do this without a loop?" follows nearly every loop you write in an interview. Have the set version ready, or start with it.

# Practice

## Old values stay
easy | 5 | assignment, NULL
kind: trace

What does this script print? Remember what each kind of assignment does when no row is found.

```tsql trace
DECLARE @who VARCHAR(20) = 'nobody', @n INT = 7;
SELECT @who = name FROM dbo.traders WHERE trader_id = 999;
PRINT @who;
SELECT @n = COUNT(*) FROM dbo.traders WHERE trader_id = 999;
PRINT @n;
SET @who = (SELECT name FROM dbo.traders WHERE trader_id = 999);
PRINT ISNULL(@who, 'unknown');
```
```out
nobody
0
unknown
```

### Question
There is no trader 999. Go through the three assignments one by one. The second one contains `COUNT`, which always returns a row.

### Logic
1. `SELECT @who = name` finds no row, so nothing is assigned: `nobody`.
2. `COUNT(*)` without `GROUP BY` returns one row with the value 0, so `@n` becomes 0.
3. `SET` with an empty subquery assigns `NULL`, and `ISNULL` turns that into `unknown`.

### Code
```tsql
PRINT 'nobody';
PRINT 0;
PRINT 'unknown';
```
If a value must exist, check `@@ROWCOUNT` right after the `SELECT`, or set the variable to `NULL` before.

## May this order go out
easy | 9 | IF, EXISTS, PRINT
output: messages

Write a script that checks one new order: `@trader` wants to buy `@qty` shares of `@symbol`. Begin your script with this line. Then print exactly **one** message:

- `unknown trader` if the trader is not in `dbo.traders`
- otherwise `no price` if there is no row for the symbol in `dbo.prices`
- otherwise `too large` if quantity times the latest close is above 50000
- otherwise `ok`

```tsql head
DECLARE @trader INT = 2, @symbol VARCHAR(10) = 'NVDA', @qty INT = 400;
```
```tsql hidden
DELETE FROM dbo.fills WHERE order_id IN (SELECT order_id FROM dbo.orders WHERE trader_id = 2);
DELETE FROM dbo.orders WHERE trader_id = 2;
DELETE FROM dbo.traders WHERE trader_id = 2;
```
```tsql hidden
DELETE FROM dbo.prices WHERE symbol = 'NVDA';
```
```tsql hidden
UPDATE dbo.prices SET close_px = CASE WHEN trade_date = (SELECT MAX(trade_date) FROM dbo.prices WHERE symbol = 'NVDA') THEN 125 ELSE 200 END WHERE symbol = 'NVDA';
```
```tsql hidden
UPDATE dbo.prices SET close_px = CASE WHEN trade_date = (SELECT MAX(trade_date) FROM dbo.prices WHERE symbol = 'NVDA') THEN 125.01 ELSE 100 END WHERE symbol = 'NVDA';
```

### Question
The checks have an order, and the first one that fails decides. NVDA costs about 130 on the visible days, so 400 shares are worth more than 50,000.

### Logic
1. Read the latest close into a variable. It stays `NULL` if there is none.
2. Chain the checks with `IF … ELSE IF … ELSE`, so that only one message appears.
3. Test for the missing price **before** the size. A comparison with `NULL` is never true, so the size check would let the order through.

### Code
```tsql
DECLARE @trader INT = 2, @symbol VARCHAR(10) = 'NVDA', @qty INT = 400;
DECLARE @px DECIMAL(12,4) = (SELECT TOP (1) close_px FROM dbo.prices WHERE symbol = @symbol ORDER BY trade_date DESC);

IF NOT EXISTS (SELECT 1 FROM dbo.traders WHERE trader_id = @trader)
    PRINT 'unknown trader';
ELSE IF @px IS NULL
    PRINT 'no price';
ELSE IF @qty * @px > 50000
    PRINT 'too large';
ELSE
    PRINT 'ok';
```
This is a pre-trade check in miniature. Note the direction: it says `ok` only after everything else has been ruled out. A check that starts from "ok" and looks for reasons against it lets unknown cases pass.

## One BEGIN is missing
medium | 8 | IF, debugging
kind: bug

The script should add 100 to Ben's account and write a line into `dbo.audit_log`, but only if his balance is below 200. In the visible data Ben has 250, so nothing should happen. Still, a line appears in the log. Click the line that is wrong, then fix the script.

```tsql setup
CREATE TABLE dbo.audit_log (entry VARCHAR(100));
```
```tsql buggy
DECLARE @cash DECIMAL(12,2) = (SELECT cash FROM dbo.accounts WHERE owner = 'Ben');
IF @cash < 200
    UPDATE dbo.accounts SET cash = cash + 100 WHERE owner = 'Ben';
    INSERT INTO dbo.audit_log (entry) VALUES ('Ben was topped up');  --!bug
```
```tsql verify
SELECT owner, cash FROM dbo.accounts ORDER BY owner;
SELECT entry FROM dbo.audit_log ORDER BY entry;
```
```tsql hidden
UPDATE dbo.accounts SET cash = 200 WHERE owner = 'Ben';
```
```tsql hidden
UPDATE dbo.accounts SET cash = 199.99 WHERE owner = 'Ben';
```

### Question
Two statements are indented below the `IF`. How many of them belong to it?

### Logic
T-SQL ignores indentation. `IF` controls the next statement only, which is the update. The insert always runs. Wrap both in `BEGIN` and `END`.

### Code
```tsql
DECLARE @cash DECIMAL(12,2) = (SELECT cash FROM dbo.accounts WHERE owner = 'Ben');
IF @cash < 200
BEGIN
    UPDATE dbo.accounts SET cash = cash + 100 WHERE owner = 'Ben';
    INSERT INTO dbo.audit_log (entry) VALUES ('Ben was topped up');
END
```
Many teams write `BEGIN … END` around single statements too. The next person adds a line and it still works.

## Clean up in pieces
medium | 12 | WHILE, TOP, ROWCOUNT

Delete all rows of `dbo.ticks_old` from before `'20260107'`, at most 40 per round. After each round that deleted something, add a row to `dbo.cleanup_log` with the number of rows removed (`removed`). Its `round_no` counts by itself.

```tsql setup
CREATE TABLE dbo.ticks_old (tick_id INT PRIMARY KEY, traded_at DATETIME2(0) NOT NULL);
INSERT INTO dbo.ticks_old SELECT n.a * 10 + d.b, DATEADD(HOUR, n.a * 10 + d.b, '20260101')
FROM (VALUES (0),(1),(2),(3),(4),(5),(6),(7),(8),(9),(10),(11),(12),(13),(14),(15),(16),(17),(18),(19)) AS n(a)
CROSS JOIN (VALUES (0),(1),(2),(3),(4),(5),(6),(7),(8),(9)) AS d(b);
CREATE TABLE dbo.cleanup_log (round_no INT IDENTITY(1,1) PRIMARY KEY, removed INT NOT NULL);
```
```tsql verify
SELECT COUNT(*) AS left_over, MIN(traded_at) AS oldest FROM dbo.ticks_old;
SELECT round_no, removed FROM dbo.cleanup_log ORDER BY round_no;
```

### Question
There are 144 old rows, so the rounds remove 40, 40, 40 and 24. A fifth round would remove nothing and must not be logged.

### Logic
1. Repeat: delete at most 40 old rows.
2. Save the row count into a variable **at once**, because the next statement overwrites it.
3. If it is 0, leave the loop.
4. Otherwise write it to the log.

### Code
```tsql
DECLARE @n INT;
WHILE 1 = 1
BEGIN
    DELETE TOP (40) FROM dbo.ticks_old WHERE traded_at < '20260107';
    SET @n = @@ROWCOUNT;
    IF @n = 0 BREAK;
    INSERT INTO dbo.cleanup_log (removed) VALUES (@n);
END
```
`INSERT … VALUES (@@ROWCOUNT)` directly after the delete would work too. With any statement in between, even an `IF`, it would write 0 or 1.

## Replace the loop
hard | 14 | sets, window functions, interview
avoid: while, cursor

This loop goes through the fills of AAPL and keeps a running position. Write **one** `SELECT` that returns the same rows: `fill_id`, `signed_qty` (minus for sells) and `position`, sorted by `fill_id`.

```tsql
DECLARE @id INT = 0, @pos INT = 0, @q INT;
DECLARE @out TABLE (fill_id INT, signed_qty INT, position INT);
WHILE 1 = 1
BEGIN
    SELECT TOP (1) @id = f.fill_id, @q = IIF(o.side = 'BUY', f.qty, -f.qty)
    FROM dbo.fills f JOIN dbo.orders o ON o.order_id = f.order_id
    WHERE f.fill_id > @id AND o.symbol = 'AAPL' ORDER BY f.fill_id;
    IF @@ROWCOUNT = 0 BREAK;
    SET @pos += @q;
    INSERT INTO @out VALUES (@id, @q, @pos);
END
SELECT * FROM @out ORDER BY fill_id;
```

### Question
Each round takes the next fill, gives it a sign and adds it to the position. That is a running total in the order of `fill_id`.

### Logic
1. Join fills with orders and keep AAPL.
2. Compute the sign from the side.
3. Add up the signed quantities from the first fill to the current one with a window function.
4. Name the frame, `ROWS UNBOUNDED PRECEDING`, so that ties cannot be added together.

### Code
```tsql
SELECT f.fill_id,
       s.signed_qty,
       SUM(s.signed_qty) OVER (ORDER BY f.fill_id ROWS UNBOUNDED PRECEDING) AS position
FROM dbo.fills f
JOIN dbo.orders o ON o.order_id = f.order_id
CROSS APPLY (VALUES (IIF(o.side = 'BUY', f.qty, -f.qty))) AS s(signed_qty)
WHERE o.symbol = 'AAPL'
ORDER BY f.fill_id;
```
The loop runs a query per fill, so a million fills mean a million queries. The window version reads the rows once. `CROSS APPLY (VALUES …)` gives the signed quantity a name, so the formula appears only once.
