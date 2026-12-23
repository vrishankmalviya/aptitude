---
title: Procedures and functions
about: Put logic into the database with parameters, results and types that callers can rely on
minutes: 35
tables: orders, fills, accounts, prices, traders, instruments
---
In many trading firms, the application may not touch tables directly. It calls procedures. This module covers how to write them, how to call them, and why one kind of function can make a query a hundred times slower.

## A procedure

```tsql run
CREATE OR ALTER PROCEDURE dbo.orders_of
    @symbol VARCHAR(10),
    @min_qty INT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SELECT order_id, side, qty
    FROM dbo.orders
    WHERE symbol = @symbol AND qty >= @min_qty
    ORDER BY order_id;
END;
GO
EXEC dbo.orders_of @symbol = 'AAPL';
EXEC dbo.orders_of @symbol = 'AAPL', @min_qty = 60;
```
```out
| order_id | side | qty |
| 101 | BUY | 100 |
| 106 | SELL | 60 |
| 112 | BUY | 30 |
| 119 | SELL | 70 |
| order_id | side | qty |
| 101 | BUY | 100 |
| 106 | SELL | 60 |
| 119 | SELL | 70 |
```

`CREATE PROCEDURE` must be the first statement of its batch, which is why `GO` stands between definition and call. Pass parameters by name, so that a new one in the middle breaks nobody. `SET NOCOUNT ON` stops the "rows affected" messages that confuse some client libraries.

## Three ways to give something back

A procedure can return result sets, `OUTPUT` parameters and one whole number with `RETURN`. By custom, 0 means success.

```tsql run
CREATE OR ALTER PROCEDURE dbo.last_close
    @symbol VARCHAR(10),
    @px DECIMAL(12,4) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @px = NULL;
    SELECT TOP (1) @px = close_px FROM dbo.prices WHERE symbol = @symbol ORDER BY trade_date DESC;
    IF @px IS NULL RETURN 1;
    RETURN 0;
END;
GO
DECLARE @p DECIMAL(12,4), @rc INT;
EXEC @rc = dbo.last_close @symbol = 'MSFT', @px = @p OUTPUT;
SELECT @rc AS return_code, @p AS price;
EXEC @rc = dbo.last_close @symbol = 'NOPE', @px = @p OUTPUT;
SELECT @rc AS return_code, @p AS price;
```
```out
| return_code | price |
| 0 | 407.6600 |
| return_code | price |
| 1 | NULL |
```

The word `OUTPUT` is needed twice: in the definition and in the call. If the caller forgets it, there is no error, and the variable simply keeps its old value.

## Functions: the slow kind and the fast kind

A **scalar** function returns one value. It reads nicely, but in older versions, and still in many cases today, the server calls it once per row and cannot use several cores for the query.

An **inline table function** is a view with parameters. Its query is merged into yours, so it costs nothing extra:

```tsql run
CREATE FUNCTION dbo.fills_of (@trader INT)
RETURNS TABLE
AS
RETURN (
    SELECT f.fill_id, o.symbol, f.qty * f.price AS notional
    FROM dbo.fills f
    JOIN dbo.orders o ON o.order_id = f.order_id
    WHERE o.trader_id = @trader
);
GO
SELECT symbol, COUNT(*) AS fills_, SUM(notional) AS notional
FROM dbo.fills_of(3)
GROUP BY symbol
ORDER BY symbol;

SELECT t.name, SUM(x.notional) AS notional
FROM dbo.traders t
CROSS APPLY dbo.fills_of(t.trader_id) x
GROUP BY t.name
ORDER BY t.name;
```
```out
| symbol | fills_ | notional |
| MSFT | 4 | 61601.00 |
| XOM | 2 | 10618.50 |
| name | notional |
| Asha | 45485.00 |
| Ben | 62531.50 |
| Chen | 72219.50 |
| Eli | 24097.00 |
| Farah | 10581.50 |
```

There is a third kind, with `RETURNS @t TABLE (…)` and a body. It fills a table variable first, so the optimizer cannot see inside and guesses the number of rows. Avoid it for anything large.

## Views

A view is a stored query. It holds no data and always shows the current state. Use one to hide a join that everybody needs, or to show people only the columns they may see.

```tsql run
CREATE VIEW dbo.filled_orders AS
SELECT o.order_id, o.symbol, o.side, SUM(f.qty) AS filled, SUM(f.qty * f.price) / SUM(f.qty) AS avg_px
FROM dbo.orders o
JOIN dbo.fills f ON f.order_id = o.order_id
GROUP BY o.order_id, o.symbol, o.side;
GO
SELECT TOP (3) order_id, symbol, filled, CAST(avg_px AS DECIMAL(12,4)) AS avg_px
FROM dbo.filled_orders
ORDER BY order_id;
```
```out
| order_id | symbol | filled | avg_px |
| 101 | AAPL | 100 | 190.4400 |
| 102 | MSFT | 50 | 412.1000 |
| 103 | XOM | 120 | 104.9500 |
```

Views on views on views are a common reason for slow systems. Nobody sees any more that one simple query reads the same table six times.

## Passing a list

To hand over many values, define a table type. The alternative, a text with commas, has no types and no checks.

```tsql run
CREATE TYPE dbo.symbol_list AS TABLE (symbol VARCHAR(10) PRIMARY KEY);
GO
CREATE PROCEDURE dbo.volume_of @symbols dbo.symbol_list READONLY
AS
    SELECT p.symbol, SUM(CAST(p.volume AS BIGINT)) AS volume
    FROM dbo.prices p
    JOIN @symbols s ON s.symbol = p.symbol
    GROUP BY p.symbol
    ORDER BY p.symbol;
GO
DECLARE @list dbo.symbol_list;
INSERT INTO @list VALUES ('AAPL'), ('GLD');
EXEC dbo.volume_of @symbols = @list;
```
```out
| symbol | volume |
| AAPL | 1325814 |
| GLD | 439173 |
```

| Need | Use |
|---|---|
| change data, several steps | procedure |
| filter or compute, used inside queries | inline table function |
| the same join everywhere | view |
| one computed value | expression, or `CROSS APPLY` |

> "Procedure or function?" Functions cannot change data and can be used inside a query. Procedures can do anything and cannot be used in a `SELECT`. Then add that scalar functions are slow, and why.

# Practice

## Position on a given day
easy | 10 | inline function, dates

Write an inline table function `dbo.position_on(@day DATE)` that returns `symbol` and `position` (buys minus sells) from all fills **up to and including** that day. Symbols with a position of 0 are left out.

```tsql verify
DECLARE @d1 DATE = (SELECT CAST(MIN(filled_at) AS DATE) FROM dbo.fills), @d2 DATE = (SELECT CAST(MAX(filled_at) AS DATE) FROM dbo.fills);
SELECT symbol, position FROM dbo.position_on(@d1) ORDER BY symbol;
SELECT symbol, position FROM dbo.position_on(DATEADD(DAY, 2, @d1)) ORDER BY symbol;
SELECT symbol, position FROM dbo.position_on(@d2) ORDER BY symbol;
```

### Question
For 5 January the function returns what was bought and sold on that day, also at 15:00. The next day's fills do not count.

### Logic
1. Add up the signed quantities per symbol.
2. Keep fills **before the next day**. A comparison with `<= @day` would stop at midnight and miss the whole day.
3. Filter the sums that are not zero, with `HAVING`.
4. An inline function is a single `RETURN` with a query.

### Code
```tsql
CREATE FUNCTION dbo.position_on (@day DATE)
RETURNS TABLE
AS
RETURN (
    SELECT o.symbol, SUM(IIF(o.side = 'BUY', f.qty, -f.qty)) AS position
    FROM dbo.fills f
    JOIN dbo.orders o ON o.order_id = f.order_id
    WHERE f.filled_at < DATEADD(DAY, 1, @day)
    GROUP BY o.symbol
    HAVING SUM(IIF(o.side = 'BUY', f.qty, -f.qty)) <> 0
);
```
An `ORDER BY` is not allowed in there. Whoever calls the function decides about the order.

## The forgotten word
easy | 5 | OUTPUT parameters
kind: trace

What does this script print?

```tsql trace
CREATE PROCEDURE dbo.add_fee @amount DECIMAL(10,2), @total DECIMAL(10,2) OUTPUT AS
    SET @total = @amount + 5;
GO
DECLARE @t DECIMAL(10,2) = 0;
EXEC dbo.add_fee 100, @t;
PRINT @t;
EXEC dbo.add_fee 100, @t OUTPUT;
PRINT @t;
EXEC dbo.add_fee @amount = @t, @total = @t OUTPUT;
PRINT @t;
```
```out
0.00
105.00
110.00
```

### Question
Three calls. Look closely at the first one and compare it with the second.

### Logic
1. In the first call, `OUTPUT` is missing. The procedure computes 105, but the caller's variable stays 0.
2. The second call hands the result back: 105.
3. The third uses 105 as the amount and returns 110.

### Code
```tsql
PRINT '0.00';
PRINT '105.00';
PRINT '110.00';
```
This mistake makes no noise. If an output parameter keeps its old value, look at the call first, not at the procedure.

## Place an order
medium | 14 | procedures, validation, IDENTITY

Write a procedure `dbo.place_order` with the parameters `@trader_id INT`, `@symbol VARCHAR(10)`, `@qty INT` and `@new_id INT OUTPUT`. It checks and stores an order in `dbo.new_orders` and returns a code:

- `1` if the trader does not exist
- `2` if the symbol does not exist in `dbo.instruments`
- `3` if the quantity is missing or not above 0
- `0` if all is well. Then the row is stored and `@new_id` holds its number

On every error nothing is stored and `@new_id` is `NULL`. The checks happen in this order.

```tsql setup
CREATE TABLE dbo.new_orders (order_id INT IDENTITY(1000,1) PRIMARY KEY, trader_id INT NOT NULL, symbol VARCHAR(10) NOT NULL, qty INT NOT NULL);
```
```tsql verify
DECLARE @rc INT, @id INT; DECLARE @r TABLE (step INT, rc INT, id INT);
SET @id = 7; EXEC @rc = dbo.place_order @trader_id = 1, @symbol = 'AAPL', @qty = 100, @new_id = @id OUTPUT; INSERT INTO @r VALUES (1, @rc, @id);
SET @id = 7; EXEC @rc = dbo.place_order @trader_id = 99, @symbol = 'AAPL', @qty = 100, @new_id = @id OUTPUT; INSERT INTO @r VALUES (2, @rc, @id);
SET @id = 7; EXEC @rc = dbo.place_order @trader_id = 1, @symbol = 'ZZZZ', @qty = 0, @new_id = @id OUTPUT; INSERT INTO @r VALUES (3, @rc, @id);
SET @id = 7; EXEC @rc = dbo.place_order @trader_id = 2, @symbol = 'NVDA', @qty = 0, @new_id = @id OUTPUT; INSERT INTO @r VALUES (4, @rc, @id);
SET @id = 7; EXEC @rc = dbo.place_order @trader_id = 2, @symbol = 'NVDA', @qty = NULL, @new_id = @id OUTPUT; INSERT INTO @r VALUES (5, @rc, @id);
SET @id = 7; EXEC @rc = dbo.place_order @trader_id = 2, @symbol = 'NVDA', @qty = 5, @new_id = @id OUTPUT; INSERT INTO @r VALUES (6, @rc, @id);
SET @id = 7; EXEC @rc = dbo.place_order @trader_id = 2, @symbol = 'NVDA', @qty = 1, @new_id = @id OUTPUT; INSERT INTO @r VALUES (7, @rc, @id);
SELECT step, rc, id FROM @r ORDER BY step;
SELECT order_id, trader_id, symbol, qty FROM dbo.new_orders ORDER BY order_id;
```

### Question
The caller wants one code and, on success, the number of the new order. The table gives out the numbers itself.

### Logic
1. Set the output to `NULL` first, so that it is right on every way out.
2. Run the checks one after the other. The first that fails leaves with its code.
3. Remember that `@qty <= 0` is not true for `NULL`. Test for `NULL` as well.
4. Insert the row and read the number that this insert produced.

### Code
```tsql
CREATE PROCEDURE dbo.place_order
    @trader_id INT,
    @symbol VARCHAR(10),
    @qty INT,
    @new_id INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @new_id = NULL;
    IF NOT EXISTS (SELECT 1 FROM dbo.traders WHERE trader_id = @trader_id) RETURN 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.instruments WHERE symbol = @symbol) RETURN 2;
    IF @qty IS NULL OR @qty <= 0 RETURN 3;

    INSERT INTO dbo.new_orders (trader_id, symbol, qty) VALUES (@trader_id, @symbol, @qty);
    SET @new_id = SCOPE_IDENTITY();
    RETURN 0;
END;
```
Codes are cheap but easy to ignore. For problems the caller must not miss, raise an error with `THROW`. The next module covers that.

## The multiplied fee
medium | 10 | functions, debugging
kind: bug

`dbo.fee_of` should return the fee of one order: 0.01 per filled share, but at least 1.00. For orders with several fills the results are too high. Orders without fills should get 0. Click the line that is wrong, then fix the function.

```tsql buggy
CREATE FUNCTION dbo.fee_of (@order_id INT)
RETURNS TABLE
AS
RETURN (
    SELECT COALESCE(SUM(CASE WHEN f.qty * 0.01 < 1.00 THEN 1.00 ELSE f.qty * 0.01 END), 0) AS fee  --!bug
    FROM dbo.fills f
    WHERE f.order_id = @order_id
);
```
```tsql verify
SELECT o.order_id, CAST(x.fee AS DECIMAL(12,2)) AS fee FROM dbo.orders o CROSS APPLY dbo.fee_of(o.order_id) x ORDER BY o.order_id;
```

### Question
Order 101 was filled with 60 and 40 shares. Its fee is the minimum, 1.00. How often does the function charge the minimum?

### Logic
The minimum is applied to **each fill**, and then the results are added. It belongs to the order: first add up the shares, then compare the total with the minimum. Handle "no fills" separately, because the sum is `NULL` then.

### Code
```tsql
CREATE FUNCTION dbo.fee_of (@order_id INT)
RETURNS TABLE
AS
RETURN (
    SELECT CASE WHEN SUM(f.qty) IS NULL THEN 0
                WHEN SUM(f.qty) * 0.01 < 1.00 THEN 1.00
                ELSE SUM(f.qty) * 0.01 END AS fee
    FROM dbo.fills f
    WHERE f.order_id = @order_id
);
```
"Sum of minimums" and "minimum of the sum" differ in most cost models. Backtests with wrong fees often contain exactly this mistake.

## Close the day, twice
hard | 16 | procedures, idempotent, transactions

Write a procedure `dbo.close_day @day DATE` that stores the positions at the end of that day in `dbo.eod_positions (day_, symbol, position, last_px)`. The position is the sum of all fills up to and including the day, buys minus sells. Leave out symbols with 0. `last_px` is the latest close on or before the day, `NULL` if there is none. If the procedure runs again for the same day, it **replaces** that day's rows and touches no others.

```tsql setup
CREATE TABLE dbo.eod_positions (day_ DATE NOT NULL, symbol VARCHAR(10) NOT NULL, position INT NOT NULL, last_px DECIMAL(12,4) NULL, PRIMARY KEY (day_, symbol));
INSERT INTO dbo.eod_positions VALUES ('20260106', 'JUNK', 1, 1), ('20251231', 'AAPL', 5, 180), ('20260303', 'JUNK', 1, 1);
```
```tsql verify
EXEC dbo.close_day @day = '20260106';
EXEC dbo.close_day @day = '20260106';
EXEC dbo.close_day @day = '20260113';
EXEC dbo.close_day @day = '20260303';
SELECT day_, symbol, position, last_px FROM dbo.eod_positions ORDER BY day_, symbol;
```

### Question
The table already contains a wrong row for 6 January. After the run it must be gone, and a second run must give the same result as the first.

### Logic
1. Open a transaction, so nobody sees the day half empty.
2. Delete the rows of this day.
3. Compute positions from all fills before the following day, and drop zeros.
4. For each symbol look up the last close on or before the day.
5. Insert and commit.

### Code
```tsql
CREATE PROCEDURE dbo.close_day @day DATE
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;

    DELETE FROM dbo.eod_positions WHERE day_ = @day;

    INSERT INTO dbo.eod_positions (day_, symbol, position, last_px)
    SELECT @day, x.symbol, x.position, p.close_px
    FROM (SELECT o.symbol, SUM(IIF(o.side = 'BUY', f.qty, -f.qty)) AS position
          FROM dbo.fills f
          JOIN dbo.orders o ON o.order_id = f.order_id
          WHERE f.filled_at < DATEADD(DAY, 1, @day)
          GROUP BY o.symbol
          HAVING SUM(IIF(o.side = 'BUY', f.qty, -f.qty)) <> 0) x
    OUTER APPLY (SELECT TOP (1) close_px
                 FROM dbo.prices
                 WHERE symbol = x.symbol AND trade_date <= @day
                 ORDER BY trade_date DESC) p;

    COMMIT;
END;
```
"Delete the day, insert the day" is the simplest pattern for a job that may run twice. It needs a key that identifies the piece of work, here the date.
