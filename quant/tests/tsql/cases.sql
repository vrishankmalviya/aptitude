### select-basic
SELECT Symbol, Price, Qty * Price AS Notional FROM Trades WHERE Qty >= 50 ORDER BY Notional DESC;
### top
SELECT TOP (3) TradeId, Symbol FROM Trades ORDER BY Price DESC;
SELECT TOP 2 WITH TIES Symbol, Px FROM Prices WHERE Symbol = 'MSFT' ORDER BY Px DESC;
SELECT TOP 25 PERCENT TradeId FROM Trades ORDER BY TradeId;
### offset
SELECT TradeId FROM Trades ORDER BY TradeId OFFSET 2 ROWS FETCH NEXT 3 ROWS ONLY;
### null-order
SELECT Symbol, Sector FROM Instruments ORDER BY Sector, Symbol;
SELECT Symbol, Sector FROM Instruments ORDER BY Sector DESC, Symbol;
### int-division
SELECT 7 / 2, 7 / 2.0, 7 % 3, -7 / 2, CAST(7 AS DECIMAL(5,2)) / 2;
### avg-int
SELECT AVG(Qty) AS a, AVG(Qty * 1.0) AS b, AVG(Fee) AS f, SUM(Fee), COUNT(*), COUNT(Fee) FROM Trades;
### plus-concat
SELECT 'a' + 'b', 'a' + NULL, CONCAT('a', NULL, 1), 'Qty ' + CAST(5 AS VARCHAR(10));
### plus-error
SELECT 'Qty ' + 5;
### plus-num-string
SELECT '10' + 5, 5 + '10';
### case-insensitive
SELECT TradeId, Trader FROM Trades WHERE Trader = 'ASHA' ORDER BY TradeId;
SELECT UPPER(Trader) AS T, COUNT(*) AS n FROM Trades GROUP BY Trader ORDER BY COUNT(*) DESC, MIN(TradeId);
SELECT COUNT(DISTINCT Trader) FROM Trades;
### trailing-space
SELECT CASE WHEN 'abc' = 'abc  ' THEN 1 ELSE 0 END, LEN('abc  '), DATALENGTH('abc  ');
### like
SELECT Symbol FROM Instruments WHERE Name LIKE '%m%' ORDER BY Symbol;
SELECT Symbol FROM Instruments WHERE Symbol LIKE '[A-M]%' ORDER BY Symbol;
SELECT Symbol FROM Instruments WHERE Symbol LIKE '[^A-M]%' ORDER BY Symbol;
SELECT Symbol FROM Instruments WHERE Symbol NOT LIKE '_S%' ORDER BY Symbol;
### isnull-coalesce
SELECT TradeId, ISNULL(Fee, 0) AS Fee, COALESCE(Trader, 'desk') AS Trader FROM Trades ORDER BY TradeId;
### iif-choose
SELECT IIF(1 > 2, 'y', 'n'), CHOOSE(2, 'a', 'b', 'c'), NULLIF(3, 3), CHOOSE(5, 'a');
### case-when
SELECT TradeId, CASE Side WHEN 'B' THEN Qty ELSE -Qty END AS Signed, CASE WHEN Qty >= 100 THEN 'big' WHEN Qty >= 50 THEN 'mid' ELSE 'small' END AS Size FROM Trades ORDER BY TradeId;
### group-having
SELECT Symbol, SUM(CASE WHEN Side = 'B' THEN Qty ELSE -Qty END) AS Pos FROM Trades GROUP BY Symbol HAVING SUM(Qty) > 40 ORDER BY Symbol;
### group-alias-error
SELECT YEAR(TradedAt) AS y, COUNT(*) FROM Trades GROUP BY y;
### group-missing-error
SELECT Symbol, Trader, SUM(Qty) FROM Trades GROUP BY Symbol;
### group-by-pk-error
SELECT TradeId, Symbol, SUM(Qty) FROM Trades GROUP BY TradeId;
### where-aggregate-error
SELECT Symbol FROM Trades WHERE SUM(Qty) > 10 GROUP BY Symbol;
### where-window-error
SELECT TradeId FROM Trades WHERE ROW_NUMBER() OVER (ORDER BY TradeId) = 1;
### select-alias-in-where-error
SELECT Qty * Price AS Notional FROM Trades WHERE Notional > 100;
### bad-column
SELECT Foo FROM Trades;
### bad-table
SELECT * FROM Nope;
### bad-function
SELECT FOO(1);
### syntax-error
SELECT * FORM Trades;
### syntax-error-2
SELECT 1
SELECT FROM Trades;
### joins
SELECT i.Symbol, t.TradeId FROM Instruments i LEFT JOIN Trades t ON t.Symbol = i.Symbol AND t.Side = 'S' ORDER BY i.Symbol, t.TradeId;
SELECT i.Symbol FROM Instruments AS i WHERE NOT EXISTS (SELECT 1 FROM Trades AS t WHERE t.Symbol = i.Symbol);
SELECT a.Symbol, b.Symbol FROM Instruments a CROSS JOIN Instruments b WHERE a.Symbol < b.Symbol ORDER BY a.Symbol, b.Symbol;
SELECT COALESCE(a.Symbol, b.Symbol) AS s FROM (SELECT DISTINCT Symbol FROM Prices) a FULL OUTER JOIN Instruments b ON a.Symbol = b.Symbol ORDER BY s;
### not-in-null
SELECT Symbol FROM Instruments WHERE Sector NOT IN (SELECT Sector FROM Instruments WHERE Symbol = 'GLD');
### union
SELECT Symbol FROM Trades UNION SELECT Symbol FROM Prices ORDER BY Symbol;
SELECT Symbol FROM Trades EXCEPT SELECT Symbol FROM Prices;
SELECT Symbol FROM Trades INTERSECT SELECT Symbol FROM Prices ORDER BY 1;
### union-count-error
SELECT Symbol, Qty FROM Trades UNION SELECT Symbol FROM Prices;
### subquery-multi-error
SELECT (SELECT Symbol FROM Trades);
### order-by-in-derived-error
SELECT * FROM (SELECT Symbol FROM Trades ORDER BY Symbol) x;
### noname-derived-error
SELECT * FROM (SELECT Qty * 2 FROM Trades) x;
### ctes
WITH net AS (SELECT Symbol, SUM(CASE Side WHEN 'B' THEN Qty ELSE -Qty END) AS Pos FROM Trades GROUP BY Symbol), last AS (SELECT Symbol, Px, ROW_NUMBER() OVER (PARTITION BY Symbol ORDER BY D DESC) AS rn FROM Prices)
SELECT n.Symbol, n.Pos, l.Px, n.Pos * l.Px AS Mv FROM net n JOIN last l ON l.Symbol = n.Symbol AND l.rn = 1 ORDER BY n.Symbol;
### recursive-cte
WITH n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 10) SELECT SUM(i) AS s, COUNT(*) AS c FROM n;
### recursive-limit
WITH n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 200) SELECT COUNT(*) AS c FROM n;
### recursive-maxrecursion
WITH n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 200) SELECT COUNT(*) AS c FROM n OPTION (MAXRECURSION 0);
### recursive-dates
WITH d AS (SELECT CAST('2026-01-01' AS DATE) AS D UNION ALL SELECT DATEADD(DAY, 1, D) FROM d WHERE D < '2026-01-10') SELECT D, DATENAME(WEEKDAY, D) AS W FROM d ORDER BY D;
### windows
SELECT Symbol, D, Px, LAG(Px) OVER (PARTITION BY Symbol ORDER BY D) AS Prev, SUM(Px) OVER (PARTITION BY Symbol ORDER BY D ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS S3, AVG(Px) OVER (PARTITION BY Symbol) AS A, RANK() OVER (PARTITION BY Symbol ORDER BY Px DESC) AS R, DENSE_RANK() OVER (ORDER BY Symbol) AS DR FROM Prices ORDER BY Symbol, D;
### windows-2
SELECT Symbol, D, FIRST_VALUE(Px) OVER (PARTITION BY Symbol ORDER BY D) AS F, LAST_VALUE(Px) OVER (PARTITION BY Symbol ORDER BY D ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS L, NTILE(2) OVER (PARTITION BY Symbol ORDER BY D) AS N, CUME_DIST() OVER (ORDER BY Px) AS C, PERCENT_RANK() OVER (ORDER BY Px) AS P, LEAD(Px, 2, 0) OVER (PARTITION BY Symbol ORDER BY D) AS L2 FROM Prices ORDER BY Symbol, D;
### window-no-order-error
SELECT ROW_NUMBER() OVER (PARTITION BY Symbol) FROM Prices;
### window-const-order-error
SELECT ROW_NUMBER() OVER (ORDER BY 1) FROM Prices;
### window-null-order
SELECT Symbol, D, ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS rn FROM Prices WHERE Symbol = 'XOM';
### range-default-ties
SELECT D, Symbol, SUM(Volume) OVER (ORDER BY D) AS Running, SUM(Volume) OVER (ORDER BY D, Symbol ROWS UNBOUNDED PRECEDING) AS Rows_ FROM Prices ORDER BY D, Symbol;
### ignore-nulls
SELECT D, Volume, LAST_VALUE(Volume) IGNORE NULLS OVER (ORDER BY D ROWS UNBOUNDED PRECEDING) AS V FROM Prices WHERE Symbol = 'AAPL' ORDER BY D;
### percentile
SELECT DISTINCT Symbol, PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY Px) OVER (PARTITION BY Symbol) AS Med, PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY Px) OVER (PARTITION BY Symbol) AS MedD FROM Prices ORDER BY Symbol;
### percentile-no-over
SELECT Symbol, PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY Px) FROM Prices GROUP BY Symbol;
### string-agg
SELECT Symbol, STRING_AGG(CAST(TradeId AS VARCHAR(10)), ',') WITHIN GROUP (ORDER BY TradeId DESC) AS Ids FROM Trades GROUP BY Symbol ORDER BY Symbol;
### window-named
SELECT Symbol, D, SUM(Px) OVER w AS S, MAX(Px) OVER w AS M FROM Prices WINDOW w AS (PARTITION BY Symbol ORDER BY D) ORDER BY Symbol, D;
### grouping-sets
SELECT Symbol, Side, SUM(Qty) AS q, GROUPING(Side) AS gs FROM Trades GROUP BY ROLLUP (Symbol, Side) ORDER BY GROUPING(Symbol), Symbol, GROUPING(Side), Side;
SELECT Symbol, Side, SUM(Qty) AS q, GROUPING_ID(Symbol, Side) AS g FROM Trades GROUP BY GROUPING SETS ((Symbol), (Side), ()) ORDER BY g, Symbol, Side;
SELECT Symbol, Side, SUM(Qty) AS q FROM Trades GROUP BY CUBE (Symbol, Side) ORDER BY Symbol, Side;
### having-no-group
SELECT SUM(Qty) FROM Trades HAVING COUNT(*) > 100;
### distinct-order-error
SELECT DISTINCT Symbol FROM Trades ORDER BY Price;
### stdev
SELECT ROUND(STDEV(Px), 4) AS s, ROUND(STDEVP(Px), 4) AS sp, ROUND(VAR(Px), 4) AS v FROM Prices WHERE Symbol = 'AAPL';
### quantified
SELECT TradeId FROM Trades WHERE Price > ALL (SELECT Px FROM Prices WHERE Symbol = 'XOM') ORDER BY TradeId;
SELECT TradeId FROM Trades WHERE Qty = ANY (SELECT LotSize * 10 FROM Instruments) ORDER BY TradeId;
### is-distinct
SELECT TradeId FROM Trades WHERE Fee IS DISTINCT FROM 1.00 ORDER BY TradeId;
### decimals
SELECT 2.0/3, 1.0/3, CAST(2 AS DECIMAL(10,4))/3, 10/4.0, CAST(1 AS FLOAT)/3, ROUND(2.567, 1), ROUND(1234, -2), ROUND(2.5, 0), ROUND(2.567, 2, 1), POWER(2, 10), POWER(2.0, 0.5), POWER(2, -1), SQRT(16), ABS(-3.5), CEILING(2.1), FLOOR(-2.1), SIGN(-4), LOG(10), LOG(8, 2), EXP(0);
### cast
SELECT CAST(3.99 AS INT), CAST(-3.99 AS INT), CAST('12' AS INT) + 1, CAST(2.555 AS DECIMAL(5,2)), CONVERT(VARCHAR(10), 12.50), CAST('2026-01-05' AS DATE), CONVERT(VARCHAR(10), CAST('2026-01-05' AS DATE), 112), CONVERT(VARCHAR(10), CAST('2026-01-05' AS DATE), 103), CONVERT(DATE, '05/02/2026', 103), CONVERT(DATE, '05/02/2026', 101), CAST(1.5 AS BIT), CAST('abcdef' AS VARCHAR(3));
### cast-errors
SELECT CAST('abc' AS INT);
### cast-errors-2
SELECT CAST('12.5' AS INT);
### cast-errors-3
SELECT CAST('2026-13-45' AS DATE);
### cast-errors-4
SELECT CAST(3000000000 AS INT);
### cast-errors-5
SELECT CAST('x' AS DECIMAL(5,2));
### overflow
SELECT 2147483647 + 1;
### overflow-dec
SELECT CAST(123456 AS DECIMAL(5,2));
### try-cast
SELECT TRY_CAST('abc' AS INT), TRY_CAST('42' AS INT), TRY_CAST('2026-02-30' AS DATE), TRY_CONVERT(DATE, '2026-02-28'), TRY_CAST('1.5' AS DECIMAL(5,2)), TRY_CAST('1.5' AS INT), TRY_CAST(1.5 AS INT), TRY_PARSE('7' AS INT);
### div-zero
SELECT 1 / 0;
### div-zero-nullif
SELECT 10 / NULLIF(0, 0), ISNULL(10 / NULLIF(0, 0), -1);
### dates
SELECT DATEADD(DAY, 3, '2026-01-30'), DATEADD(MONTH, 1, CAST('2026-01-31' AS DATE)), DATEDIFF(DAY, '2026-01-05', '2026-02-02'), DATEDIFF(YEAR, '2025-12-31', '2026-01-01'), DATEDIFF(MONTH, '2026-01-31', '2026-02-01'), DATEPART(WEEKDAY, '2026-01-05'), DATENAME(MONTH, '2026-01-05'), YEAR('2026-01-05'), EOMONTH('2026-02-10'), EOMONTH('2026-02-10', -1), DATEFROMPARTS(2026, 3, 1), DATEDIFF(HOUR, '2026-01-05 09:59', '2026-01-05 10:01'), DATEDIFF(WEEK, '2026-01-03', '2026-01-04');
### dates-2
SELECT TradeId, CAST(TradedAt AS DATE) AS D, CAST(TradedAt AS TIME(0)) AS T, DATEPART(HOUR, TradedAt) AS H, DATETRUNC(HOUR, TradedAt) AS Tr, DATEADD(MINUTE, -30, TradedAt) AS B FROM Trades ORDER BY TradeId;
### date-math-errors
SELECT CAST('2026-01-05' AS DATE) + 1;
### date-math-datetime
SELECT CAST('2026-01-05' AS DATETIME) + 1, CAST('2026-01-05' AS DATETIME) - 0.5;
### date-literals
SELECT CASE WHEN CAST('2026-01-05' AS DATE) = '20260105' THEN 'same' ELSE 'diff' END, DATEDIFF(DAY, 0, '2026-01-05') % 7;
### date-compare
SELECT TradeId FROM Trades WHERE TradedAt >= '2026-01-06' AND TradedAt < '2026-01-07' ORDER BY TradeId;
SELECT TradeId FROM Trades WHERE TradedAt BETWEEN '2026-01-05' AND '2026-01-06' ORDER BY TradeId;
SELECT TradeId FROM Trades WHERE CAST(TradedAt AS DATE) = '2026-01-05' ORDER BY TradeId;
### date-bucket
SELECT DATE_BUCKET(MINUTE, 15, TradedAt) AS B, COUNT(*) AS n FROM Trades GROUP BY DATE_BUCKET(MINUTE, 15, TradedAt) ORDER BY B;
### strings
SELECT LEFT('Trader', 3), RIGHT('Trader', 3), SUBSTRING('Trader', 2, 3), UPPER('ab'), LOWER('AB'), LTRIM('  a'), RTRIM('a  ') + '|', TRIM('  a  ') + '|', REPLACE('aXbx', 'x', '-'), STUFF('ABCDEF', 2, 3, 'xy'), CHARINDEX('d', 'Trader'), CHARINDEX('z', 'Trader'), PATINDEX('%[0-9]%', 'ab12'), REVERSE('abc'), REPLICATE('ab', 3), LEN(SPACE(3) + 'x'), ASCII('A'), CHAR(65), QUOTENAME('a]b'), CONCAT_WS('-', 'a', NULL, 'b'), FORMAT(1234567.891, 'N2'), FORMAT(0.1234, 'P1'), TRANSLATE('a-b', '-', '+');
### strings-2
SELECT value FROM STRING_SPLIT('a,b,c', ',');
SELECT value, ordinal FROM STRING_SPLIT('a,b,c', ',', 1) ORDER BY ordinal DESC;
SELECT value FROM GENERATE_SERIES(1, 5) WHERE value % 2 = 1;
### format-date
SELECT FORMAT(CAST('2026-01-05 14:05:09' AS DATETIME2), 'yyyy-MM-dd HH:mm:ss'), FORMAT(CAST('2026-01-05' AS DATE), 'dd MMM yyyy'), FORMAT(CAST('2026-01-05' AS DATE), 'yyyy-MM');
### convert-datetime
SELECT CONVERT(VARCHAR(30), CAST('2026-01-05 14:05:09.123' AS DATETIME), 120), CONVERT(VARCHAR(30), CAST('2026-01-05 14:05:09.123' AS DATETIME), 126), CAST(CAST('2026-01-05 14:05' AS DATETIME) AS VARCHAR(30)), CONVERT(VARCHAR(8), CAST('2026-01-05 14:05:09' AS DATETIME), 108);
### variables
DECLARE @a INT = 5, @b DECIMAL(10,2) = 1.255, @s VARCHAR(3) = 'abcdef', @n INT;
SET @a += 2; SET @n = ISNULL(@n, 0) + 1;
SELECT @a AS a, @b AS b, @s AS s, @n AS n;
SELECT @a = COUNT(*), @b = SUM(Fee) FROM Trades;
PRINT @a; PRINT 'Fees: ' + CAST(@b AS VARCHAR(20));
SELECT @a, @b;
### variable-last-row
DECLARE @p DECIMAL(10,2) = 7; SELECT @p = Px FROM Prices WHERE Symbol = 'AAPL' ORDER BY D; SELECT @p; SELECT @p = Px FROM Prices WHERE Symbol = 'NONE'; SELECT @p; SET @p = (SELECT Px FROM Prices WHERE Symbol = 'NONE'); SELECT @p;
### variable-undeclared
SELECT @x;
### variable-scope
DECLARE @x INT = 1;
GO
SELECT @x;
### variable-dup
DECLARE @x INT = 1; DECLARE @x INT = 2;
### set-multi-error
DECLARE @x INT; SET @x = (SELECT TradeId FROM Trades); SELECT 'after', @x;
### while
DECLARE @i INT = 1, @t INT = 0; WHILE @i <= 10 BEGIN IF @i % 2 = 0 BEGIN SET @i += 1; CONTINUE; END; SET @t += @i; IF @t > 15 BREAK; SET @i += 1; END; SELECT @i, @t;
### if-else
IF EXISTS (SELECT 1 FROM Trades WHERE Symbol = 'XOM') PRINT 'yes' ELSE PRINT 'no';
IF (SELECT COUNT(*) FROM Trades) > 100 BEGIN PRINT 'many'; END ELSE IF 1 = 1 PRINT 'few';
IF NULL = NULL PRINT 'eq' ELSE PRINT 'unknown';
### accumulate
DECLARE @s VARCHAR(MAX) = ''; SELECT @s = @s + Symbol + ',' FROM Instruments; SELECT LEN(@s); DECLARE @n INT = 0; SELECT @n += Qty FROM Trades; SELECT @n;
### temp-table
CREATE TABLE #t (Id INT IDENTITY(1,1) PRIMARY KEY, Symbol VARCHAR(10), Qty INT DEFAULT 7); INSERT INTO #t (Symbol) VALUES ('A'), ('B'); INSERT INTO #t VALUES ('C', 3); SELECT * FROM #t ORDER BY Id; SELECT SCOPE_IDENTITY() AS sid, @@IDENTITY AS i, @@ROWCOUNT AS rc; DROP TABLE #t; SELECT OBJECT_ID('tempdb..#t');
### select-into
SELECT Symbol, SUM(Qty) AS Q INTO #q FROM Trades GROUP BY Symbol; SELECT @@ROWCOUNT; SELECT * FROM #q ORDER BY Symbol; SELECT * INTO #q FROM Trades;
### select-into-noname
SELECT Symbol, SUM(Qty) INTO #q FROM Trades GROUP BY Symbol;
### table-variable
DECLARE @t TABLE (Symbol VARCHAR(10) PRIMARY KEY, Q INT); INSERT INTO @t SELECT Symbol, SUM(Qty) FROM Trades GROUP BY Symbol; SELECT * FROM @t ORDER BY Symbol; BEGIN TRAN; DELETE FROM @t; ROLLBACK; SELECT COUNT(*) FROM @t; UPDATE @t SET Q = Q + 1 WHERE Symbol = 'GLD'; SELECT Q FROM @t WHERE Symbol = 'GLD';
### insert-identity-explicit
CREATE TABLE dbo.L (Id INT IDENTITY(10,5) NOT NULL, V INT); INSERT INTO dbo.L (V) VALUES (1), (2); INSERT INTO dbo.L (Id, V) VALUES (99, 3); SELECT * FROM dbo.L ORDER BY Id;
### identity-insert
CREATE TABLE dbo.L (Id INT IDENTITY(1,1) NOT NULL, V INT); SET IDENTITY_INSERT dbo.L ON; INSERT INTO dbo.L (Id, V) VALUES (99, 3); SET IDENTITY_INSERT dbo.L OFF; SELECT * FROM dbo.L;
### pk-violation
INSERT INTO Instruments (Symbol, Name, TickSize) VALUES ('AAPL', 'Dup', 0.01); SELECT 'next statement still runs' AS m;
### fk-violation
INSERT INTO Trades (TradeId, Symbol, Side, Qty, Price, TradedAt) VALUES (99, 'NOPE', 'B', 1, 1, '2026-01-01');
### check-violation
INSERT INTO Trades (TradeId, Symbol, Side, Qty, Price, TradedAt) VALUES (99, 'AAPL', 'X', 1, 1, '2026-01-01');
### null-violation
INSERT INTO Trades (TradeId, Symbol, Side, Qty, Price, TradedAt) VALUES (99, 'AAPL', 'B', NULL, 1, '2026-01-01');
### fk-delete
DELETE FROM Instruments WHERE Symbol = 'AAPL';
### truncation
DECLARE @t TABLE (S VARCHAR(3)); INSERT INTO @t VALUES ('abcd');
### insert-count-mismatch
INSERT INTO Prices (Symbol, D, Px) VALUES ('AAPL', '2026-03-01');
### insert-count-mismatch-2
INSERT INTO Prices VALUES ('AAPL', '2026-03-01');
### update
UPDATE Trades SET Fee = 0 WHERE Fee IS NULL; SELECT @@ROWCOUNT AS n; SELECT TradeId, Fee FROM Trades ORDER BY TradeId;
### update-from
UPDATE t SET t.Price = p.Px FROM Trades AS t JOIN Prices AS p ON p.Symbol = t.Symbol AND p.D = CAST(t.TradedAt AS DATE); SELECT @@ROWCOUNT; SELECT TradeId, Price FROM Trades ORDER BY TradeId;
### update-from-2
UPDATE Trades SET Price = p.Px FROM Prices p WHERE p.Symbol = Trades.Symbol AND p.D = '2026-01-05'; SELECT TradeId, Price FROM Trades ORDER BY TradeId;
### update-cte
WITH x AS (SELECT TradeId, Qty, ROW_NUMBER() OVER (PARTITION BY Symbol ORDER BY TradedAt) AS rn FROM Trades) UPDATE x SET Qty = Qty * 10 WHERE rn = 1; SELECT TradeId, Qty FROM Trades ORDER BY TradeId;
### delete-cte
WITH x AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY Symbol ORDER BY TradedAt DESC) AS rn FROM Trades) DELETE FROM x WHERE rn > 1; SELECT TradeId FROM Trades ORDER BY TradeId;
### delete-join
DELETE t FROM Trades t JOIN Instruments i ON i.Symbol = t.Symbol WHERE i.Sector = 'Tech'; SELECT @@ROWCOUNT; SELECT TradeId FROM Trades ORDER BY TradeId;
### delete-top
DELETE TOP (3) FROM Trades; SELECT @@ROWCOUNT, COUNT(*) FROM Trades;
### output
UPDATE Trades SET Qty = Qty + 1 OUTPUT deleted.TradeId, deleted.Qty AS Old, inserted.Qty AS New WHERE Symbol = 'XOM'; DELETE FROM Trades OUTPUT deleted.* WHERE TradeId = 1; INSERT INTO Instruments (Symbol, Name, TickSize) OUTPUT inserted.Symbol, inserted.LotSize VALUES ('NEW', 'New one', 0.01);
### output-into
DECLARE @log TABLE (Id INT, OldQ INT, NewQ INT); UPDATE Trades SET Qty = Qty * 2 OUTPUT inserted.TradeId, deleted.Qty, inserted.Qty INTO @log WHERE Symbol = 'AAPL'; SELECT * FROM @log ORDER BY Id;
### merge
DECLARE @o TABLE (A NVARCHAR(10), D1 DATE, D2 DATE); DECLARE @s TABLE (Symbol VARCHAR(10), D DATE, Px DECIMAL(10,2)); INSERT INTO @s VALUES ('XOM', '2026-01-05', 1.00), ('XOM', '2026-01-09', 2.00);
MERGE INTO Prices AS t USING @s AS s ON t.Symbol = s.Symbol AND t.D = s.D WHEN MATCHED AND t.Px <> s.Px THEN UPDATE SET Px = s.Px WHEN NOT MATCHED BY TARGET THEN INSERT (Symbol, D, Px) VALUES (s.Symbol, s.D, s.Px) WHEN NOT MATCHED BY SOURCE AND t.Symbol = 'XOM' THEN DELETE OUTPUT $action, inserted.D, deleted.D INTO @o;
SELECT * FROM Prices WHERE Symbol = 'XOM' ORDER BY D;
SELECT * FROM @o ORDER BY A;
### merge-dup-source
DECLARE @s TABLE (Symbol VARCHAR(10), Px DECIMAL(10,2)); INSERT INTO @s VALUES ('XOM', 1.00), ('XOM', 2.00); MERGE INTO Instruments AS t USING @s AS s ON t.Symbol = s.Symbol WHEN MATCHED THEN UPDATE SET LotSize = 5;
### try-catch
BEGIN TRY SELECT 1 / 0; PRINT 'not reached'; END TRY BEGIN CATCH SELECT ERROR_NUMBER() AS n, ERROR_MESSAGE() AS m, ERROR_SEVERITY() AS s, ERROR_STATE() AS st, ERROR_LINE() AS l, ERROR_PROCEDURE() AS p; END CATCH; PRINT 'after';
### try-catch-compile
BEGIN TRY SELECT * FROM Nope; END TRY BEGIN CATCH PRINT 'caught ' + CAST(ERROR_NUMBER() AS VARCHAR(10)); END CATCH; PRINT 'after';
### try-catch-dynamic
BEGIN TRY EXEC ('SELECT * FROM Nope'); END TRY BEGIN CATCH PRINT 'caught ' + CAST(ERROR_NUMBER() AS VARCHAR(10)); END CATCH; PRINT 'after';
### throw
BEGIN TRY THROW 50001, 'Limit breached', 1; END TRY BEGIN CATCH PRINT ERROR_MESSAGE(); THROW; END CATCH; PRINT 'not reached';
### throw-ends-batch
PRINT 'a'; THROW 50001, 'stop', 1; PRINT 'b';
### raiserror-continues
RAISERROR ('Bad %s %d', 16, 1, 'qty', 7); PRINT 'continues'; SELECT @@ERROR;
### raiserror-info
RAISERROR ('Note %d', 10, 1, 7);
### throw-low
THROW 100, 'x', 1;
### error-var
UPDATE Trades SET Qty = Qty / 0; SELECT @@ERROR AS e; SELECT @@ERROR AS e2;
### conversion-ends-batch
SELECT CAST('abc' AS INT); PRINT 'not reached';
### tran-commit
BEGIN TRAN; UPDATE Trades SET Fee = 9 WHERE TradeId = 1; SELECT @@TRANCOUNT; COMMIT; SELECT @@TRANCOUNT, Fee FROM Trades WHERE TradeId = 1;
### tran-rollback
BEGIN TRANSACTION; DELETE FROM Trades; SELECT COUNT(*) FROM Trades; ROLLBACK; SELECT COUNT(*) FROM Trades;
### tran-nested
BEGIN TRAN; BEGIN TRAN; SELECT @@TRANCOUNT AS a; COMMIT; SELECT @@TRANCOUNT AS b; ROLLBACK; SELECT @@TRANCOUNT AS c;
### tran-nested-rollback
BEGIN TRAN; UPDATE Trades SET Fee = 5; BEGIN TRAN; UPDATE Trades SET Qty = 1; ROLLBACK; SELECT @@TRANCOUNT; SELECT SUM(Qty), SUM(Fee) FROM Trades; COMMIT;
### tran-half-commit
BEGIN TRAN; INSERT INTO Instruments (Symbol, Name, TickSize) VALUES ('N1', 'n', 0.01); INSERT INTO Instruments (Symbol, Name, TickSize) VALUES ('AAPL', 'dup', 0.01); INSERT INTO Instruments (Symbol, Name, TickSize) VALUES ('N2', 'n', 0.01); COMMIT; SELECT Symbol FROM Instruments WHERE Symbol LIKE 'N%' ORDER BY Symbol;
### tran-xact-abort
SET XACT_ABORT ON; BEGIN TRAN; INSERT INTO Instruments (Symbol, Name, TickSize) VALUES ('N1', 'n', 0.01); INSERT INTO Instruments (Symbol, Name, TickSize) VALUES ('AAPL', 'dup', 0.01); INSERT INTO Instruments (Symbol, Name, TickSize) VALUES ('N2', 'n', 0.01); COMMIT;
GO
SELECT @@TRANCOUNT; SELECT Symbol FROM Instruments WHERE Symbol LIKE 'N%' ORDER BY Symbol;
### tran-try-catch
SET XACT_ABORT ON; BEGIN TRY BEGIN TRAN; UPDATE Trades SET Qty = 0 WHERE TradeId = 1; INSERT INTO Trades (TradeId, Symbol, Side, Qty, Price, TradedAt) VALUES (1, 'AAPL', 'B', 1, 1, '2026-01-01'); COMMIT; END TRY BEGIN CATCH SELECT XACT_STATE() AS x, @@TRANCOUNT AS t; IF @@TRANCOUNT > 0 ROLLBACK; PRINT 'rolled back'; END CATCH; SELECT Qty FROM Trades WHERE TradeId = 1;
### tran-try-catch-off
BEGIN TRY BEGIN TRAN; UPDATE Trades SET Qty = 0 WHERE TradeId = 1; INSERT INTO Trades (TradeId, Symbol, Side, Qty, Price, TradedAt) VALUES (1, 'AAPL', 'B', 1, 1, '2026-01-01'); COMMIT; END TRY BEGIN CATCH SELECT XACT_STATE() AS x, @@TRANCOUNT AS t; IF XACT_STATE() = 1 COMMIT; END CATCH; SELECT Qty FROM Trades WHERE TradeId = 1;
### tran-doomed-write
SET XACT_ABORT ON; BEGIN TRY BEGIN TRAN; SELECT 1/0; COMMIT; END TRY BEGIN CATCH UPDATE Trades SET Qty = 1; END CATCH; PRINT 'x';
### tran-savepoint
BEGIN TRAN; UPDATE Trades SET Fee = 5; SAVE TRAN s1; UPDATE Trades SET Fee = 6; ROLLBACK TRAN s1; SELECT @@TRANCOUNT; COMMIT; SELECT DISTINCT Fee FROM Trades;
### commit-without-begin
COMMIT;
### rollback-without-begin
ROLLBACK; SELECT 'go on';
### open-tran-at-end
BEGIN TRAN; UPDATE Trades SET Fee = 5;
### proc
CREATE OR ALTER PROCEDURE dbo.GetTrades @Symbol VARCHAR(10), @MinQty INT = 0 AS BEGIN SET NOCOUNT ON; SELECT TradeId, Qty FROM dbo.Trades WHERE Symbol = @Symbol AND Qty >= @MinQty ORDER BY TradeId; END;
GO
EXEC dbo.GetTrades 'AAPL'; EXEC dbo.GetTrades @Symbol = 'AAPL', @MinQty = 60; EXECUTE GetTrades @MinQty = 1, @Symbol = 'XOM';
### proc-output
CREATE PROCEDURE dbo.Pos @Symbol VARCHAR(10), @Pos INT OUTPUT AS BEGIN SELECT @Pos = SUM(CASE Side WHEN 'B' THEN Qty ELSE -Qty END) FROM Trades WHERE Symbol = @Symbol; IF @Pos IS NULL RETURN 1; RETURN 0; END;
GO
DECLARE @p INT, @r INT; EXEC @r = dbo.Pos 'XOM', @p OUTPUT; SELECT @p AS p, @r AS r; EXEC @r = dbo.Pos @Symbol = 'NONE', @Pos = @p OUTPUT; SELECT @p AS p, @r AS r; EXEC dbo.Pos 'XOM', @p; SELECT @p;
### proc-missing-param
CREATE PROCEDURE dbo.P @A INT AS SELECT @A;
GO
EXEC dbo.P; PRINT 'next';
### proc-unknown
EXEC dbo.Nope; PRINT 'next';
### proc-too-many
CREATE PROCEDURE dbo.P @A INT AS SELECT @A;
GO
EXEC dbo.P 1, 2;
### proc-error-inside
CREATE PROCEDURE dbo.P AS BEGIN PRINT 'start'; SELECT 1 / 0; PRINT 'still here'; END;
GO
EXEC dbo.P; PRINT 'back';
### proc-try-outside
CREATE PROCEDURE dbo.P AS BEGIN PRINT 'start'; SELECT 1 / 0; PRINT 'skipped'; END;
GO
BEGIN TRY EXEC dbo.P; END TRY BEGIN CATCH PRINT ERROR_PROCEDURE(); PRINT ERROR_MESSAGE(); END CATCH;
### proc-insert-exec
CREATE PROCEDURE dbo.P AS SELECT Symbol, Qty FROM Trades WHERE Qty > 90;
GO
CREATE TABLE #r (S VARCHAR(10), Q INT); INSERT INTO #r EXEC dbo.P; SELECT * FROM #r ORDER BY S, Q;
### proc-temp-scope
CREATE PROCEDURE dbo.P AS BEGIN CREATE TABLE #x (A INT); INSERT INTO #x VALUES (1); SELECT * FROM #x; END;
GO
EXEC dbo.P; SELECT OBJECT_ID('tempdb..#x'); SELECT * FROM #x;
### proc-temp-visible
CREATE PROCEDURE dbo.P AS INSERT INTO #x VALUES (2);
GO
CREATE TABLE #x (A INT); INSERT INTO #x VALUES (1); EXEC dbo.P; SELECT * FROM #x ORDER BY A;
### proc-recursion
CREATE PROCEDURE dbo.P @N INT AS BEGIN IF @N > 0 BEGIN DECLARE @M INT = @N - 1; EXEC dbo.P @M; PRINT CAST(@N AS VARCHAR(5)); END END;
GO
EXEC dbo.P 3;
### scalar-function
CREATE FUNCTION dbo.Notional (@Q INT, @P DECIMAL(10,2)) RETURNS DECIMAL(18,2) AS BEGIN RETURN @Q * @P; END;
GO
SELECT TradeId, dbo.Notional(Qty, Price) AS N FROM Trades ORDER BY TradeId;
### scalar-function-body
CREATE FUNCTION dbo.Fact (@N INT) RETURNS INT AS BEGIN DECLARE @R INT = 1, @I INT = 1; WHILE @I <= @N BEGIN SET @R = @R * @I; SET @I = @I + 1; END; IF @R > 1000 RETURN -1; RETURN @R; END;
GO
SELECT dbo.Fact(5), dbo.Fact(9), dbo.Fact(0);
### scalar-function-query
CREATE FUNCTION dbo.LastPx (@S VARCHAR(10)) RETURNS DECIMAL(10,2) AS BEGIN DECLARE @P DECIMAL(10,2); SELECT TOP 1 @P = Px FROM dbo.Prices WHERE Symbol = @S ORDER BY D DESC; RETURN @P; END;
GO
SELECT Symbol, dbo.LastPx(Symbol) AS P FROM Instruments ORDER BY Symbol;
### scalar-function-noschema
CREATE FUNCTION dbo.F1 (@N INT) RETURNS INT AS BEGIN RETURN @N; END;
GO
SELECT F1(2);
### inline-tvf
CREATE FUNCTION dbo.TradesFor (@S VARCHAR(10)) RETURNS TABLE AS RETURN (SELECT TradeId, Qty, Price FROM dbo.Trades WHERE Symbol = @S);
GO
SELECT * FROM dbo.TradesFor('AAPL') ORDER BY TradeId; SELECT i.Symbol, f.TradeId FROM Instruments i CROSS APPLY dbo.TradesFor(i.Symbol) f ORDER BY f.TradeId; SELECT i.Symbol, f.TradeId FROM Instruments i OUTER APPLY dbo.TradesFor(i.Symbol) AS f ORDER BY i.Symbol, f.TradeId;
### apply
SELECT i.Symbol, x.D, x.Px FROM Instruments i CROSS APPLY (SELECT TOP (2) D, Px FROM Prices p WHERE p.Symbol = i.Symbol ORDER BY D DESC) x ORDER BY i.Symbol, x.D; SELECT i.Symbol, x.Px FROM Instruments i OUTER APPLY (SELECT TOP (1) Px FROM Prices p WHERE p.Symbol = i.Symbol ORDER BY D DESC) x ORDER BY i.Symbol; SELECT TradeId, v.K, v.V FROM Trades CROSS APPLY (VALUES ('qty', CAST(Qty AS DECIMAL(10,2))), ('px', Price)) v (K, V) WHERE TradeId = 1;
### view
CREATE VIEW dbo.VPos AS SELECT Symbol, SUM(CASE Side WHEN 'B' THEN Qty ELSE -Qty END) AS Pos FROM dbo.Trades GROUP BY Symbol;
GO
SELECT * FROM dbo.VPos WHERE Pos <> 0 ORDER BY Symbol;
### view-orderby
CREATE VIEW dbo.V AS SELECT Symbol FROM Trades ORDER BY Symbol;
### trigger
CREATE TABLE dbo.Audit (Id INT IDENTITY PRIMARY KEY, TradeId INT, OldQ INT, NewQ INT);
GO
CREATE TRIGGER dbo.trg ON dbo.Trades AFTER UPDATE AS BEGIN SET NOCOUNT ON; INSERT INTO dbo.Audit (TradeId, OldQ, NewQ) SELECT i.TradeId, d.Qty, i.Qty FROM inserted i JOIN deleted d ON d.TradeId = i.TradeId WHERE i.Qty <> d.Qty; END;
GO
UPDATE Trades SET Qty = Qty + 1 WHERE Symbol = 'XOM'; SELECT TradeId, OldQ, NewQ FROM dbo.Audit ORDER BY TradeId;
### trigger-reject
CREATE TRIGGER dbo.trg ON dbo.Trades AFTER INSERT AS BEGIN IF EXISTS (SELECT 1 FROM inserted WHERE Qty > 1000) BEGIN ROLLBACK; THROW 50010, 'Too big', 1; END END;
GO
INSERT INTO Trades (TradeId, Symbol, Side, Qty, Price, TradedAt) VALUES (50, 'AAPL', 'B', 5000, 1, '2026-01-01');
GO
SELECT COUNT(*) FROM Trades;
### cursor
DECLARE @s VARCHAR(10), @q INT, @n INT = 0; DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT Symbol, Qty FROM Trades ORDER BY TradeId; OPEN c; FETCH NEXT FROM c INTO @s, @q; WHILE @@FETCH_STATUS = 0 BEGIN SET @n += @q; FETCH NEXT FROM c INTO @s, @q; END; CLOSE c; DEALLOCATE c; SELECT @n, @s;
### dynamic-sql
DECLARE @sql NVARCHAR(MAX) = N'SELECT COUNT(*) AS n FROM Trades WHERE Symbol = @s', @out INT; EXEC sp_executesql @sql, N'@s VARCHAR(10)', @s = 'AAPL'; EXEC sp_executesql N'SELECT @c = COUNT(*) FROM Trades', N'@c INT OUTPUT', @c = @out OUTPUT; SELECT @out; EXEC ('SELECT TOP 1 Symbol FROM Instruments ORDER BY Symbol');
### dynamic-injection
DECLARE @s NVARCHAR(100) = N'x'' OR 1=1 --'; DECLARE @q NVARCHAR(MAX) = N'SELECT COUNT(*) FROM Trades WHERE Symbol = ''' + @s + N''''; EXEC (@q); SET @q = N'SELECT COUNT(*) FROM Trades WHERE Symbol = @p'; EXEC sp_executesql @q, N'@p NVARCHAR(100)', @p = @s;
### pivot
SELECT Symbol, [B], [S] FROM (SELECT Symbol, Side, Qty FROM Trades) s PIVOT (SUM(Qty) FOR Side IN ([B], [S])) p ORDER BY Symbol;
### unpivot
SELECT TradeId, K, V FROM (SELECT TradeId, CAST(Price AS DECIMAL(10,2)) AS Price, CAST(Fee AS DECIMAL(10,2)) AS Fee FROM Trades) s UNPIVOT (V FOR K IN (Price, Fee)) u ORDER BY TradeId, K;
### dynamic-pivot
DECLARE @c NVARCHAR(MAX), @q NVARCHAR(MAX); SELECT @c = STRING_AGG(QUOTENAME(Symbol), ',') WITHIN GROUP (ORDER BY Symbol) FROM (SELECT DISTINCT Symbol FROM Prices) x; SET @q = N'SELECT D, ' + @c + N' FROM (SELECT D, Symbol, Px FROM Prices) s PIVOT (MAX(Px) FOR Symbol IN (' + @c + N')) p ORDER BY D'; PRINT @c; EXEC (@q);
### json
SELECT JSON_VALUE('{"a":{"b":5}}', '$.a.b'), JSON_QUERY('{"a":[1,2]}', '$.a'), ISJSON('{'); SELECT * FROM OPENJSON('[{"s":"A","q":1},{"s":"B","q":2}]') WITH (s VARCHAR(10), qty INT '$.q'); SELECT Symbol, Qty FROM Trades WHERE TradeId <= 2 ORDER BY TradeId FOR JSON PATH;
### xml-concat
SELECT Symbol, STUFF((SELECT ',' + CAST(TradeId AS VARCHAR(5)) FROM Trades t2 WHERE t2.Symbol = t.Symbol ORDER BY TradeId FOR XML PATH('')), 1, 1, '') AS Ids FROM Trades t GROUP BY Symbol ORDER BY Symbol;
### rowcount
DELETE FROM Trades WHERE Symbol = 'NONE'; IF @@ROWCOUNT = 0 PRINT 'nothing deleted'; SELECT TOP 2 TradeId FROM Trades ORDER BY TradeId; PRINT @@ROWCOUNT;
### alter-table
ALTER TABLE Trades ADD Note VARCHAR(20) NULL, Flag BIT NOT NULL DEFAULT 0;
GO
UPDATE Trades SET Note = 'x' WHERE TradeId = 1; SELECT TradeId, Note, Flag FROM Trades WHERE TradeId <= 2 ORDER BY TradeId; ALTER TABLE Trades ADD CONSTRAINT CK_Q CHECK (Qty > 0); INSERT INTO Trades (TradeId, Symbol, Side, Qty, Price, TradedAt) VALUES (99, 'AAPL', 'B', 0, 1, '2026-01-01');
### computed-column
CREATE TABLE dbo.C (Q INT, P DECIMAL(10,2), N AS (Q * P)); INSERT INTO dbo.C (Q, P) VALUES (2, 1.5); SELECT * FROM dbo.C;
### unique-index
CREATE UNIQUE INDEX UX_T ON Trades (Symbol, TradedAt); INSERT INTO Trades (TradeId, Symbol, Side, Qty, Price, TradedAt) VALUES (99, 'MSFT', 'B', 1, 1, '2026-01-05 11:00:00');
### table-type
CREATE TYPE dbo.SymList AS TABLE (Symbol VARCHAR(10) PRIMARY KEY);
GO
CREATE PROCEDURE dbo.P @L dbo.SymList READONLY AS SELECT t.TradeId FROM Trades t JOIN @L l ON l.Symbol = t.Symbol ORDER BY t.TradeId;
GO
DECLARE @x dbo.SymList; INSERT INTO @x VALUES ('XOM'), ('GLD'); EXEC dbo.P @x;
### sequence
CREATE SEQUENCE dbo.S AS INT START WITH 5 INCREMENT BY 2;
GO
SELECT NEXT VALUE FOR dbo.S; SELECT NEXT VALUE FOR dbo.S;
### go-n
CREATE TABLE #n (A INT IDENTITY, B INT);
GO
INSERT INTO #n (B) VALUES (1);
INSERT INTO #n (B) VALUES (2);
GO
SELECT COUNT(*) FROM #n;
### default-values
CREATE TABLE #d (Id INT IDENTITY, V INT DEFAULT 3); INSERT INTO #d DEFAULT VALUES; INSERT INTO #d (V) VALUES (DEFAULT), (NULL); SELECT * FROM #d ORDER BY Id;
### update-variable
DECLARE @r INT = 0; CREATE TABLE #r (Id INT PRIMARY KEY, V INT, R INT); INSERT INTO #r (Id, V) VALUES (1, 10), (2, 20); UPDATE #r SET @r = R = @r + V; SELECT * FROM #r ORDER BY Id;
### bit-literals
DECLARE @b BIT = 'true'; SELECT @b, CAST('false' AS BIT); IF @b = 1 PRINT 'on';
### print-types
PRINT 1.50; PRINT CAST('2026-01-05' AS DATE); PRINT CAST('2026-01-05 10:00' AS DATETIME); PRINT CAST(0.1 AS FLOAT); PRINT NULL;
### exists-subquery-agg
SELECT Symbol, (SELECT MAX(Px) FROM Prices p WHERE p.Symbol = i.Symbol) AS Hi FROM Instruments i ORDER BY Symbol;
### having-alias-error
SELECT Symbol, SUM(Qty) AS q FROM Trades GROUP BY Symbol HAVING q > 10;
### ambiguous
SELECT Symbol FROM Trades t JOIN Prices p ON p.Symbol = t.Symbol;
### unbound-alias
SELECT x.Symbol FROM Trades t;
### update-top-output
UPDATE TOP (1) Trades SET Qty = 0 OUTPUT inserted.TradeId WHERE Symbol = 'GLD';
### queue-pop
CREATE TABLE dbo.Q (Id INT PRIMARY KEY, S VARCHAR(5)); INSERT INTO dbo.Q VALUES (1, 'a'), (2, 'b'); WITH x AS (SELECT TOP (1) * FROM dbo.Q WITH (ROWLOCK, READPAST, UPDLOCK) ORDER BY Id) DELETE FROM x OUTPUT deleted.Id, deleted.S; SELECT COUNT(*) FROM dbo.Q;
### nolock
SELECT COUNT(*) FROM Trades WITH (NOLOCK); SET TRANSACTION ISOLATION LEVEL READ COMMITTED; SELECT COUNT(*) FROM Trades (NOLOCK) OPTION (RECOMPILE);
### greatest
SELECT GREATEST(1, 3, 2), LEAST(1.5, NULL, 0.5);
### waitfor
WAITFOR DELAY '00:00:00'; PRINT 'done';
### gaps-islands
WITH x AS (SELECT Symbol, D, Px, LAG(Px) OVER (PARTITION BY Symbol ORDER BY D) AS Prev FROM Prices), f AS (SELECT *, CASE WHEN Px > Prev THEN 1 ELSE 0 END AS Up FROM x), g AS (SELECT *, SUM(CASE WHEN Up = 0 THEN 1 ELSE 0 END) OVER (PARTITION BY Symbol ORDER BY D ROWS UNBOUNDED PRECEDING) AS Grp FROM f) SELECT Symbol, Grp, COUNT(*) AS n, MIN(D) AS f, MAX(D) AS t FROM g GROUP BY Symbol, Grp ORDER BY Symbol, Grp;
### asof-apply
SELECT t.TradeId, t.Symbol, p.D, p.Px FROM Trades t OUTER APPLY (SELECT TOP (1) D, Px FROM Prices p WHERE p.Symbol = t.Symbol AND p.D <= t.TradedAt ORDER BY p.D DESC) p ORDER BY t.TradeId;
### drawdown
WITH r AS (SELECT Symbol, D, Px, MAX(Px) OVER (PARTITION BY Symbol ORDER BY D ROWS UNBOUNDED PRECEDING) AS Peak FROM Prices) SELECT Symbol, CAST(MIN(Px / Peak - 1) AS DECIMAL(8,5)) AS MaxDd FROM r GROUP BY Symbol ORDER BY Symbol;
### vwap
SELECT Symbol, CAST(SUM(Qty * Price) / SUM(Qty) AS DECIMAL(10,4)) AS Vwap, SUM(Qty * Price) / NULLIF(SUM(Qty), 0) AS V2 FROM Trades GROUP BY Symbol ORDER BY Symbol;
### pct-share
SELECT Symbol, Qty, 100.0 * Qty / SUM(Qty) OVER () AS Pct, 100 * Qty / SUM(Qty) OVER () AS PctInt FROM Trades ORDER BY TradeId;
### agg-of-window-error
SELECT SUM(ROW_NUMBER() OVER (ORDER BY TradeId)) FROM Trades;
### window-over-agg
SELECT Symbol, SUM(Qty) AS q, RANK() OVER (ORDER BY SUM(Qty) DESC) AS r, SUM(SUM(Qty)) OVER () AS total FROM Trades GROUP BY Symbol ORDER BY r, Symbol;
### correlated-update
UPDATE Trades SET Price = (SELECT MAX(Px) FROM Prices p WHERE p.Symbol = Trades.Symbol) WHERE Symbol IN ('AAPL', 'XOM'); SELECT TradeId, Price FROM Trades ORDER BY TradeId;
### insert-select-cte
WITH x AS (SELECT Symbol, MAX(D) AS D FROM Prices GROUP BY Symbol) INSERT INTO Prices (Symbol, D, Px, Volume) SELECT Symbol, DATEADD(DAY, 1, D), 1, NULL FROM x; SELECT COUNT(*) FROM Prices WHERE Px = 1;
### string-number-compare
SELECT TradeId FROM Trades WHERE TradeId = '3'; SELECT CASE WHEN '10' > '9' THEN 'num' ELSE 'text' END, CASE WHEN 10 > '9' THEN 'num' ELSE 'text' END;
### text-column-vs-number
CREATE TABLE #m (V VARCHAR(10)); INSERT INTO #m VALUES ('1'), ('02'), ('x'); SELECT V FROM #m WHERE V = 2;
### text-column-vs-number-ok
CREATE TABLE #m (V VARCHAR(10)); INSERT INTO #m VALUES ('1'), ('02'); SELECT V FROM #m WHERE V = 2; SELECT SUM(CAST(V AS INT)) FROM #m;
### sum-varchar
SELECT SUM(Trader) FROM Trades;
### null-compare
SELECT COUNT(*) FROM Trades WHERE Fee = NULL; SELECT COUNT(*) FROM Trades WHERE Fee IS NULL; SELECT COUNT(*) FROM Trades WHERE NOT (Fee > 0.5);
### null-in-agg
SELECT MIN(Fee), MAX(Fee), SUM(Fee), AVG(Fee) FROM Trades WHERE Symbol = 'GLD'; SELECT COUNT(*) AS c, SUM(Qty) AS s FROM Trades WHERE 1 = 0;
### distinct-count
SELECT COUNT(DISTINCT Symbol) AS s, COUNT(DISTINCT Fee) AS f FROM Trades;
### distinct-window-error
SELECT COUNT(DISTINCT Symbol) OVER () FROM Trades;
### top-var
DECLARE @n INT = 2; SELECT TOP (@n) TradeId FROM Trades ORDER BY TradeId DESC;
### if-block-tran
BEGIN TRAN; UPDATE Trades SET Qty = Qty - 10 WHERE TradeId = 1 AND Qty >= 10; IF @@ROWCOUNT = 1 BEGIN COMMIT; PRINT 'ok'; END ELSE BEGIN ROLLBACK; PRINT 'no'; END; SELECT Qty FROM Trades WHERE TradeId = 1;
### nested-try
BEGIN TRY BEGIN TRY SELECT CAST('a' AS INT); END TRY BEGIN CATCH PRINT 'inner'; THROW; END CATCH; END TRY BEGIN CATCH PRINT 'outer ' + ERROR_MESSAGE(); END CATCH;
### throw-params
DECLARE @m NVARCHAR(200) = CONCAT('Order ', 5, ' rejected'); THROW 51000, @m, 2;
### raiserror-try
BEGIN TRY RAISERROR ('Boom', 16, 3); PRINT 'no'; END TRY BEGIN CATCH PRINT CONCAT(ERROR_NUMBER(), ' ', ERROR_STATE(), ' ', ERROR_MESSAGE()); END CATCH;
### retry-loop
DECLARE @try INT = 0, @ok BIT = 0; WHILE @try < 3 AND @ok = 0 BEGIN SET @try += 1; BEGIN TRY IF @try < 3 THROW 50000, 'busy', 1; SET @ok = 1; END TRY BEGIN CATCH PRINT CONCAT('attempt ', @try, ' failed'); END CATCH; END; SELECT @try AS tries, @ok AS ok;
### datename-dow
SELECT DATENAME(WEEKDAY, D) AS W, COUNT(*) AS n FROM Prices GROUP BY DATENAME(WEEKDAY, D), DATEPART(WEEKDAY, D) ORDER BY DATEPART(WEEKDAY, D);
### datefirst
SET DATEFIRST 1; SELECT DATEPART(WEEKDAY, '2026-01-05'), @@DATEFIRST; SET DATEFIRST 7; SELECT DATEPART(WEEKDAY, '2026-01-05');
### month-group
SELECT YEAR(TradedAt) AS Y, MONTH(TradedAt) AS M, SUM(Qty) AS Q FROM Trades GROUP BY YEAR(TradedAt), MONTH(TradedAt) ORDER BY Y, M; SELECT DATEFROMPARTS(YEAR(TradedAt), MONTH(TradedAt), 1) AS M, COUNT(*) AS n FROM Trades GROUP BY DATEFROMPARTS(YEAR(TradedAt), MONTH(TradedAt), 1) ORDER BY M;
### calendar-gap
WITH d AS (SELECT CAST('2026-01-05' AS DATE) AS D UNION ALL SELECT DATEADD(DAY, 1, D) FROM d WHERE D < '2026-01-12') SELECT d.D FROM d LEFT JOIN Prices p ON p.D = d.D AND p.Symbol = 'AAPL' WHERE p.D IS NULL AND DATENAME(WEEKDAY, d.D) NOT IN ('Saturday', 'Sunday') ORDER BY d.D;
### hierarchy
CREATE TABLE #e (Id INT, Mgr INT, N VARCHAR(10)); INSERT INTO #e VALUES (1, NULL, 'Ana'), (2, 1, 'Ben'), (3, 1, 'Cy'), (4, 2, 'Di'); WITH t AS (SELECT Id, N, 0 AS Lvl, CAST(N AS VARCHAR(100)) AS Path FROM #e WHERE Mgr IS NULL UNION ALL SELECT e.Id, e.N, t.Lvl + 1, CAST(t.Path + '/' + e.N AS VARCHAR(100)) FROM #e e JOIN t ON e.Mgr = t.Id) SELECT * FROM t ORDER BY Path;
### recursive-type-mismatch
WITH t AS (SELECT CAST('a' AS VARCHAR(5)) AS s, 1 AS n UNION ALL SELECT s + 'b', n + 1 FROM t WHERE n < 3) SELECT * FROM t;
### running-balance
SELECT TradeId, SUM(CASE Side WHEN 'B' THEN -Qty * Price ELSE Qty * Price END - ISNULL(Fee, 0)) OVER (ORDER BY TradedAt, TradeId ROWS UNBOUNDED PRECEDING) AS Cash FROM Trades ORDER BY TradeId;
### exists-insert
IF NOT EXISTS (SELECT 1 FROM Instruments WHERE Symbol = 'TSLA') INSERT INTO Instruments (Symbol, Name, TickSize) VALUES ('TSLA', 'Tesla', 0.01); SELECT COUNT(*) FROM Instruments;
### drop-if-exists
DROP TABLE IF EXISTS dbo.Nope; DROP TABLE dbo.Nope; PRINT 'x';
### create-exists
CREATE TABLE dbo.Trades (A INT); PRINT 'y';
### truncate
CREATE TABLE dbo.T (A INT IDENTITY, B INT); INSERT INTO dbo.T (B) VALUES (1), (2); TRUNCATE TABLE dbo.T; INSERT INTO dbo.T (B) VALUES (3); SELECT * FROM dbo.T;
### truncate-fk
TRUNCATE TABLE Instruments;
### unicode
SELECT N'₹ é' AS a, LEN(N'₹é'), UPPER(N'é');
### concat-date
SELECT CONCAT('On ', CAST('2026-01-05' AS DATE)), 'n=' + CONVERT(VARCHAR(12), 5), CONCAT(1.50, '|', CAST(0.1 AS FLOAT), '|', NULL);
### case-type-mix
SELECT CASE WHEN 1 = 1 THEN 1 ELSE 2.5 END;
### case-type-mix-error
SELECT CASE WHEN 1 = 2 THEN 1 ELSE 'a' END;
### isnull-types
SELECT ISNULL(CAST(NULL AS VARCHAR(2)), 'abcdef'), COALESCE(CAST(NULL AS VARCHAR(2)), 'abcdef');
### order-by-alias-expr
SELECT TradeId, Qty * 2 AS Dbl FROM Trades ORDER BY Dbl DESC, TradeId;
### order-by-case
SELECT Symbol FROM Instruments ORDER BY CASE Symbol WHEN 'XOM' THEN 0 ELSE 1 END, Symbol;
### order-by-notselected
SELECT Symbol FROM Trades ORDER BY Price;
### group-by-expr
SELECT Qty / 100 AS B, COUNT(*) AS n FROM Trades GROUP BY Qty / 100 ORDER BY B;
### select-star-join
SELECT * FROM Trades t JOIN Instruments i ON i.Symbol = t.Symbol WHERE t.TradeId = 1; SELECT t.*, i.Name FROM Trades t JOIN Instruments i ON i.Symbol = t.Symbol WHERE t.TradeId = 1;
### bracket-names
SELECT Qty AS [Order Qty], Symbol "Sym" FROM [dbo].[Trades] WHERE [TradeId] = 1;
### alias-equals
SELECT N = COUNT(*), [Total Qty] = SUM(Qty) FROM Trades;
### comments
SELECT 1 /* a /* nested */ b */ AS x -- tail
, 2 AS y;
### semicolonless
DECLARE @a INT = 1
SELECT @a
IF @a = 1
BEGIN
  SELECT 2
  SELECT 3
END
SELECT 4
### insert-multi
INSERT INTO Prices (Symbol, D, Px) VALUES ('GLD', '2026-01-05', 1.005), ('GLD', '2026-01-06', '2.5'); SELECT * FROM Prices WHERE Symbol = 'GLD' ORDER BY D;
### bad-date-insert
INSERT INTO Prices (Symbol, D, Px) VALUES ('GLD', '2026-02-30', 1);
### bad-number-insert
INSERT INTO Prices (Symbol, D, Px) VALUES ('GLD', '2026-02-20', 'abc');
### like-escape
SELECT CASE WHEN '10%' LIKE '10!%' ESCAPE '!' THEN 1 ELSE 0 END, CASE WHEN 'a_b' LIKE 'a[_]b' THEN 1 ELSE 0 END, CASE WHEN 'axb' LIKE 'a[_]b' THEN 1 ELSE 0 END;
### money
SELECT CAST(12.34567 AS MONEY), CAST('1,234.5' AS MONEY), $5.25 + 1;
### float-math
SELECT 0.1 + 0.2, CAST(0.1 AS FLOAT) + CAST(0.2 AS FLOAT), CASE WHEN CAST(0.1 AS FLOAT) + CAST(0.2 AS FLOAT) = CAST(0.3 AS FLOAT) THEN 1 ELSE 0 END, CASE WHEN 0.1 + 0.2 = 0.3 THEN 1 ELSE 0 END;
### log-return
SELECT D, ROUND(LOG(Px / LAG(Px) OVER (ORDER BY D)), 6) AS r FROM Prices WHERE Symbol = 'AAPL' ORDER BY D;
### ema-recursive
WITH p AS (SELECT Px, ROW_NUMBER() OVER (ORDER BY D) AS n FROM Prices WHERE Symbol = 'AAPL'), e AS (SELECT n, CAST(Px AS FLOAT) AS Ema FROM p WHERE n = 1 UNION ALL SELECT p.n, 0.5 * p.Px + 0.5 * e.Ema FROM e JOIN p ON p.n = e.n + 1) SELECT n, Ema FROM e ORDER BY n;
### checkpoint-proc
CREATE TABLE dbo.Bal (Acct INT PRIMARY KEY, Cash DECIMAL(10,2) CHECK (Cash >= 0)); INSERT INTO dbo.Bal VALUES (1, 100), (2, 50);
GO
CREATE PROCEDURE dbo.Move @F INT, @T INT, @A DECIMAL(10,2) AS BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; BEGIN TRY BEGIN TRAN; UPDATE dbo.Bal SET Cash = Cash - @A WHERE Acct = @F; IF @@ROWCOUNT = 0 THROW 50001, 'No such account', 1; UPDATE dbo.Bal SET Cash = Cash + @A WHERE Acct = @T; COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH END;
GO
EXEC dbo.Move 1, 2, 30;
GO
EXEC dbo.Move 1, 2, 500;
GO
EXEC dbo.Move 9, 2, 5;
GO
SELECT * FROM dbo.Bal ORDER BY Acct; SELECT @@TRANCOUNT;
### try-convert-column
CREATE TABLE #m (V VARCHAR(20)); INSERT INTO #m VALUES ('31/01/2026'), ('2026-01-31'), ('x'), (NULL), ('12'); SELECT V, TRY_CONVERT(DATE, V, 103) AS D, TRY_CAST(V AS INT) AS I, ISNUMERIC(V) AS N FROM #m WHERE V IS NULL OR V <> '2026-01-31' ORDER BY V;
### in-list-types
SELECT TradeId FROM Trades WHERE Trader IN ('ASHA', 'bo') ORDER BY TradeId; SELECT TradeId FROM Trades WHERE Symbol IN ('AAPL ', 'GLD') ORDER BY TradeId;
### like-column-case
SELECT TradeId FROM Trades WHERE Trader LIKE 'a%' ORDER BY TradeId; SELECT CHARINDEX('S', Trader) AS c, REPLACE(Trader, 'A', '_') AS r FROM Trades WHERE Trader IS NOT NULL ORDER BY TradeId;
### order-by-ci
SELECT DISTINCT Trader FROM Trades WHERE Trader <> 'Asha' ORDER BY Trader; SELECT MAX(Trader), MIN(Trader) FROM Trades WHERE TradeId > 2 AND Trader <> 'asha';
### partition-ci
SELECT TradeId, COUNT(*) OVER (PARTITION BY Trader) AS n FROM Trades ORDER BY TradeId;
### collate-cs
SELECT COUNT(*) FROM Trades WHERE Trader = 'asha' COLLATE Latin1_General_CS_AS;
### tran-dirty-table-var
DECLARE @e TABLE (M VARCHAR(50)); BEGIN TRY BEGIN TRAN; INSERT INTO @e VALUES ('step 1'); UPDATE Trades SET Qty = 1; THROW 50000, 'x', 1; END TRY BEGIN CATCH ROLLBACK; INSERT INTO @e VALUES (ERROR_MESSAGE()); END CATCH; SELECT * FROM @e; SELECT SUM(Qty) FROM Trades;
### insert-in-try-loop
CREATE TABLE #r (Id INT PRIMARY KEY); DECLARE @i INT = 1; WHILE @i <= 4 BEGIN BEGIN TRY INSERT INTO #r VALUES (@i % 3); END TRY BEGIN CATCH PRINT CONCAT('dup ', @i % 3); END CATCH; SET @i += 1; END; SELECT * FROM #r ORDER BY Id;
### delete-output-into-table
CREATE TABLE dbo.Arch (TradeId INT, Symbol VARCHAR(10)); DELETE FROM Trades OUTPUT deleted.TradeId, deleted.Symbol INTO dbo.Arch (TradeId, Symbol) WHERE TradeId > 5; SELECT * FROM dbo.Arch ORDER BY TradeId; SELECT @@ROWCOUNT;
### batch-delete-loop
DECLARE @n INT = 1, @loops INT = 0; WHILE @n > 0 BEGIN DELETE TOP (3) FROM Trades; SET @n = @@ROWCOUNT; SET @loops += 1; END; SELECT @loops AS l, (SELECT COUNT(*) FROM Trades) AS left_;
### merge-upsert-simple
MERGE dbo.Instruments WITH (HOLDLOCK) AS t USING (VALUES ('AAPL', 'Apple Inc'), ('NEW', 'Newco')) AS s (Symbol, Name) ON t.Symbol = s.Symbol WHEN MATCHED THEN UPDATE SET t.Name = s.Name WHEN NOT MATCHED THEN INSERT (Symbol, Name, TickSize) VALUES (s.Symbol, s.Name, 0.01); SELECT @@ROWCOUNT; SELECT Symbol, Name FROM Instruments ORDER BY Symbol;
### merge-no-semicolon
MERGE dbo.Instruments AS t USING (VALUES ('AAPL')) AS s (Symbol) ON t.Symbol = s.Symbol WHEN MATCHED THEN UPDATE SET t.Name = 'x'
### cte-previous-semicolon
SELECT 1 AS a WITH x AS (SELECT 1 AS n) SELECT * FROM x;
### missing-end
IF 1 = 1 BEGIN SELECT 1;
### missing-paren
SELECT COUNT(* FROM Trades;
### unclosed-string
SELECT 'abc;
### missing-comma
SELECT Symbol Qty Price FROM Trades;
### group-by-ordinal
SELECT Symbol, COUNT(*) FROM Trades GROUP BY 1;
### limit-keyword
SELECT Symbol FROM Trades LIMIT 5;
### concat-operator-pipes
SELECT Symbol FROM Trades WHERE Symbol = NULL OR 1 = 1 AND TradeId = 1;
### boolean-literal
SELECT TRUE;
### interval-literal
SELECT TradedAt + INTERVAL '1 day' FROM Trades;
### filter-clause
SELECT COUNT(*) FILTER (WHERE Qty > 10) FROM Trades;
### now-function
SELECT NOW();
### quarter-pivot-null
SELECT * FROM (SELECT Symbol, MONTH(TradedAt) AS M, Qty FROM Trades) s PIVOT (SUM(Qty) FOR M IN ([1], [2], [3])) p ORDER BY Symbol;
### pivot-isnull
SELECT Symbol, ISNULL([B], 0) AS Buys, ISNULL([S], 0) AS Sells, ISNULL([B], 0) - ISNULL([S], 0) AS Net FROM (SELECT Symbol, Side, Qty FROM Trades) AS s PIVOT (SUM(Qty) FOR Side IN ([B], [S])) AS p ORDER BY Net DESC, Symbol;
### scalar-udf-null
CREATE FUNCTION dbo.SafeDiv (@A FLOAT, @B FLOAT) RETURNS FLOAT AS BEGIN IF @B = 0 OR @B IS NULL RETURN NULL; RETURN @A / @B; END;
GO
SELECT dbo.SafeDiv(1, 0), dbo.SafeDiv(1, 4), dbo.SafeDiv(NULL, 2);
### function-side-effect
CREATE FUNCTION dbo.Bad () RETURNS INT AS BEGIN INSERT INTO Trades (TradeId) VALUES (1); RETURN 1; END;
### proc-return-no-value
CREATE PROCEDURE dbo.P AS BEGIN IF 1 = 1 RETURN; PRINT 'no'; END;
GO
DECLARE @r INT; EXEC @r = dbo.P; SELECT @r;
### proc-default-null
CREATE PROCEDURE dbo.Find @Symbol VARCHAR(10) = NULL, @Side CHAR(1) = NULL AS SELECT TradeId FROM Trades WHERE (@Symbol IS NULL OR Symbol = @Symbol) AND (@Side IS NULL OR Side = @Side) ORDER BY TradeId;
GO
EXEC dbo.Find; EXEC dbo.Find @Side = 'S'; EXEC dbo.Find 'AAPL', 'B';
### cursor-static-update
DECLARE @id INT; DECLARE c CURSOR FOR SELECT TradeId FROM Trades WHERE Fee IS NULL ORDER BY TradeId; OPEN c; FETCH NEXT FROM c INTO @id; WHILE @@FETCH_STATUS = 0 BEGIN UPDATE Trades SET Fee = @id WHERE TradeId = @id; FETCH NEXT FROM c INTO @id; END; CLOSE c; DEALLOCATE c; SELECT TradeId, Fee FROM Trades ORDER BY TradeId;
### trigger-multirow
CREATE TABLE dbo.Pos (Symbol VARCHAR(10) PRIMARY KEY, Q INT NOT NULL); INSERT INTO dbo.Pos SELECT Symbol, 0 FROM Instruments;
GO
CREATE TRIGGER dbo.trgT ON dbo.Trades AFTER INSERT, DELETE AS BEGIN SET NOCOUNT ON; UPDATE p SET Q = p.Q + x.D FROM dbo.Pos p JOIN (SELECT Symbol, SUM(D) AS D FROM (SELECT Symbol, CASE Side WHEN 'B' THEN Qty ELSE -Qty END AS D FROM inserted UNION ALL SELECT Symbol, CASE Side WHEN 'B' THEN -Qty ELSE Qty END FROM deleted) u GROUP BY Symbol) x ON x.Symbol = p.Symbol; END;
GO
INSERT INTO Trades (TradeId, Symbol, Side, Qty, Price, TradedAt) VALUES (50, 'AAPL', 'B', 5, 1, '2026-01-01'), (51, 'AAPL', 'B', 7, 1, '2026-01-01'), (52, 'GLD', 'S', 1, 1, '2026-01-01'); DELETE FROM Trades WHERE TradeId = 51; SELECT * FROM dbo.Pos ORDER BY Symbol;
### temp-table-index
CREATE TABLE #t (S VARCHAR(10), Q INT, INDEX IX_S (S)); INSERT INTO #t SELECT Symbol, Qty FROM Trades; CREATE CLUSTERED INDEX CX ON #t (Q); SELECT TOP 1 S FROM #t ORDER BY Q DESC;
### datetime-rounding
SELECT CAST('2026-01-05 10:00:00.126' AS DATETIME), CAST('2026-01-05 10:00:00.126' AS DATETIME2(3)), CAST('2026-01-05 23:59:59.999' AS DATETIME);
### eomonth-range
SELECT TradeId FROM Trades WHERE TradedAt >= DATEFROMPARTS(2026, 1, 1) AND TradedAt < DATEADD(DAY, 1, EOMONTH('2026-01-15')) ORDER BY TradeId;
### rank-gaps
SELECT TradeId, RANK() OVER (ORDER BY Symbol) AS r, DENSE_RANK() OVER (ORDER BY Symbol) AS d, ROW_NUMBER() OVER (ORDER BY Symbol, TradeId) AS n FROM Trades ORDER BY n;
### sum-over-filter
SELECT TradeId, SUM(CASE WHEN Side = 'S' THEN Qty END) OVER (PARTITION BY Symbol ORDER BY TradeId) AS s FROM Trades ORDER BY TradeId;

### schema: alter column not null with nulls
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ALTER COLUMN broker varchar(10) NOT NULL;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: add not null column to a filled table
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD b int NOT NULL;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: add not null column to an empty table
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
DELETE FROM dbo.t1;
ALTER TABLE dbo.t1 ADD b int NOT NULL;
GO
INSERT INTO dbo.t1 VALUES (7, 'Z', 1, 2);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: add check that rows break
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD CONSTRAINT qq CHECK (q > 5);
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: add check over two columns that rows break
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD CONSTRAINT qq CHECK (q > id + 3);
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: add unique that rows break
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD CONSTRAINT qq UNIQUE (q);
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: create unique index that rows break
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
CREATE UNIQUE INDEX qq ON dbo.t1 (q);
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: failed alter in a transaction
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRAN;
INSERT INTO dbo.log1 VALUES (0);
ALTER TABLE dbo.t1 ADD b int NOT NULL;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: failed check in a transaction
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRAN;
INSERT INTO dbo.log1 VALUES (0);
ALTER TABLE dbo.t1 ADD CONSTRAINT qq CHECK (q > 5);
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: failed unique index in a transaction
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRAN;
INSERT INTO dbo.log1 VALUES (0);
CREATE UNIQUE INDEX qq ON dbo.t1 (q);
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: failed alter in try, in a transaction
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRAN;
BEGIN TRY
  ALTER TABLE dbo.t1 ADD b int NOT NULL;
END TRY
BEGIN CATCH
  SELECT ERROR_NUMBER() AS n, ERROR_MESSAGE() AS m, XACT_STATE() AS x;
  ROLLBACK;
END CATCH;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: failed check in try, in a transaction
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRAN;
BEGIN TRY
  ALTER TABLE dbo.t1 ADD CONSTRAINT qq CHECK (q > 5);
END TRY
BEGIN CATCH
  SELECT ERROR_NUMBER() AS n, XACT_STATE() AS x;
  ROLLBACK;
END CATCH;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: failed alter column in try
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRY
  ALTER TABLE dbo.t1 ALTER COLUMN broker varchar(10) NOT NULL;
END TRY
BEGIN CATCH
  SELECT ERROR_NUMBER() AS n, XACT_STATE() AS x;
END CATCH;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: failed unique index in try
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRY
  CREATE UNIQUE INDEX qq ON dbo.t1 (q);
END TRY
BEGIN CATCH
  SELECT ERROR_NUMBER() AS n, ERROR_MESSAGE() AS m;
END CATCH;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: failed unique constraint in try
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRY
  ALTER TABLE dbo.t1 ADD CONSTRAINT qq UNIQUE (q);
END TRY
BEGIN CATCH
  SELECT ERROR_NUMBER() AS n, ERROR_MESSAGE() AS m;
END CATCH;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: nullable column with default
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD note varchar(5) NULL CONSTRAINT dn DEFAULT 'x' WITH VALUES, z int NULL DEFAULT 7, w int DEFAULT 1;
GO
INSERT INTO dbo.t1 (id) VALUES (3);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: not null column with default
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD note varchar(5) NOT NULL DEFAULT 'x', d date NOT NULL CONSTRAINT dd DEFAULT '2026-01-05';
GO
INSERT INTO dbo.t1 (id) VALUES (3);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: check with nocheck
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 WITH NOCHECK ADD CONSTRAINT qq CHECK (q > 5);
GO
INSERT INTO dbo.t1 VALUES (3, 'B', 4);
GO
INSERT INTO dbo.t1 VALUES (4, 'B', 6);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: check with check
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 WITH CHECK ADD CONSTRAINT qq CHECK (q > 4);
GO
UPDATE dbo.t1 SET q = 3 WHERE id = 1;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: drop a missing column
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 DROP COLUMN nope;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: drop a missing column if it exists
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 DROP COLUMN IF EXISTS nope;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: drop a missing constraint
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 DROP CONSTRAINT nope;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: add a column twice
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD broker int;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: alter a missing table
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.nope ADD broker int;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: alter a missing column
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ALTER COLUMN nope int;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: alter column to a type that does not fit
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ALTER COLUMN broker int;
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: alter column to a shorter text
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
UPDATE dbo.t1 SET broker = 'LONGNAME' WHERE id = 1;
ALTER TABLE dbo.t1 ALTER COLUMN broker varchar(4);
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: rename a column
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
EXEC sp_rename 'dbo.t1.broker', 'broker_code', 'COLUMN';
GO
SELECT broker_code FROM dbo.t1 ORDER BY id;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: drop a column with a default
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD CONSTRAINT dq DEFAULT 9 FOR q;
GO
INSERT INTO dbo.t1 (id) VALUES (3);
GO
ALTER TABLE dbo.t1 DROP COLUMN q;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: drop a default and then the column
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD CONSTRAINT dq DEFAULT 9 FOR q;
ALTER TABLE dbo.t1 DROP CONSTRAINT dq;
ALTER TABLE dbo.t1 DROP COLUMN q;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: backfill in batches
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD b int NULL;
GO
DECLARE @n int = 1;
WHILE @n > 0
BEGIN
  UPDATE TOP (1) dbo.t1 SET b = id * 10 WHERE b IS NULL;
  SET @n = @@ROWCOUNT;
  INSERT INTO dbo.log1 VALUES (@n);
END;
ALTER TABLE dbo.t1 ALTER COLUMN b int NOT NULL;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;
### schema: drop a column with an index
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
CREATE INDEX ix_q ON dbo.t1 (q);
GO
ALTER TABLE dbo.t1 DROP COLUMN q;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: drop a column with a check
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD CONSTRAINT ck CHECK (q > 0);
GO
ALTER TABLE dbo.t1 DROP COLUMN q;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: dependent column in try
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD CONSTRAINT dq DEFAULT 9 FOR q;
GO
BEGIN TRY
  ALTER TABLE dbo.t1 DROP COLUMN q;
END TRY
BEGIN CATCH
  SELECT ERROR_NUMBER() AS n, ERROR_MESSAGE() AS m;
END CATCH;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: missing constraint in try
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRY
  ALTER TABLE dbo.t1 DROP CONSTRAINT nope;
END TRY
BEGIN CATCH
  SELECT ERROR_NUMBER() AS n, ERROR_MESSAGE() AS m;
END CATCH;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: alter column says nothing about null
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
CREATE TABLE dbo.t2 (id int NOT NULL PRIMARY KEY, a int NOT NULL);
INSERT INTO dbo.t2 VALUES (1, 2);
ALTER TABLE dbo.t2 ALTER COLUMN a bigint;
GO
INSERT INTO dbo.t2 VALUES (2, NULL);
GO
SELECT * FROM dbo.t2;
DROP TABLE dbo.t2;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: alter column from decimal to int
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
CREATE TABLE dbo.t2 (a decimal(10,2), b varchar(20));
INSERT INTO dbo.t2 VALUES (2.75, '2026-01-05');
ALTER TABLE dbo.t2 ALTER COLUMN a int;
ALTER TABLE dbo.t2 ALTER COLUMN b date;
GO
SELECT * FROM dbo.t2;
DROP TABLE dbo.t2;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: add a column with a check
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD side char(1) NULL CONSTRAINT cs CHECK (side IN ('B', 'S'));
GO
INSERT INTO dbo.t1 VALUES (3, 'B', 4, 'X');
GO
INSERT INTO dbo.t1 VALUES (4, 'B', 4, 'S');
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: add two columns and a check over both
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD bid int NULL, ask int NULL, CONSTRAINT ba CHECK (bid <= ask);
GO
INSERT INTO dbo.t1 VALUES (3, 'B', 4, 8, 7);
GO
INSERT INTO dbo.t1 VALUES (4, 'B', 4, 7, 8);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: one bad item undoes the whole alter
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD fine int NULL, bad int NOT NULL;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: schema change rolled back
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRAN;
ALTER TABLE dbo.t1 ADD extra int NULL;
CREATE TABLE dbo.t2 (a int);
ROLLBACK;
GO
CREATE TABLE dbo.t2 (b int);
SELECT * FROM dbo.t2;
DROP TABLE dbo.t2;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: temporary table rolled back
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRAN;
CREATE TABLE #w (a int);
ROLLBACK;
GO
CREATE TABLE #w (b int);
INSERT INTO #w VALUES (3);
SELECT * FROM #w;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: alter a temporary table
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
CREATE TABLE #w (a int);
INSERT INTO #w VALUES (1);
ALTER TABLE #w ADD b int NULL;
GO
UPDATE #w SET b = a + 1;
SELECT * FROM #w;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: rename a table
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
EXEC sp_rename 'dbo.t1', 't9';
GO
SELECT * FROM dbo.t9 ORDER BY id;
EXEC sp_rename 'dbo.t9', 't1';
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: rename a missing column
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
EXEC sp_rename 'dbo.t1.nope', 'x', 'COLUMN';
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: rename a missing table
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
EXEC sp_rename 'dbo.nope', 'x';
INSERT INTO dbo.log1 VALUES (1);
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: swap two tables
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
CREATE TABLE dbo.t2 (id int NOT NULL PRIMARY KEY, broker varchar(20) NOT NULL, q bigint);
INSERT INTO dbo.t2 SELECT id, ISNULL(broker, '?'), q FROM dbo.t1;
BEGIN TRAN;
EXEC sp_rename 'dbo.t1', 't1_old';
EXEC sp_rename 'dbo.t2', 't1';
COMMIT;
GO
SELECT * FROM dbo.t1_old ORDER BY id;
DROP TABLE dbo.t1_old;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: drop constraint and column together
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
ALTER TABLE dbo.t1 ADD CONSTRAINT dq DEFAULT 9 FOR q;
GO
ALTER TABLE dbo.t1 DROP CONSTRAINT dq, COLUMN q;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: add a primary key
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
CREATE TABLE dbo.t2 (a int NOT NULL, b int);
INSERT INTO dbo.t2 VALUES (1, 1), (2, 1);
ALTER TABLE dbo.t2 ADD CONSTRAINT pk2 PRIMARY KEY (a);
GO
INSERT INTO dbo.t2 VALUES (2, 5);
GO
SELECT * FROM dbo.t2 ORDER BY a;
DROP TABLE dbo.t2;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### schema: write after a doomed schema change
CREATE TABLE dbo.log1 (n int);
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,5);
GO
BEGIN TRAN;
BEGIN TRY
  ALTER TABLE dbo.t1 ADD b int NOT NULL;
END TRY
BEGIN CATCH
  INSERT INTO dbo.log1 VALUES (5);
END CATCH;
GO
SELECT @@TRANCOUNT AS tc;
SELECT * FROM dbo.log1;
SELECT * FROM dbo.t1 ORDER BY id;

### batch: new column in select
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
SELECT note FROM dbo.t1;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in update
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
UPDATE dbo.t1 SET note = 1;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in set through an alias
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
UPDATE x SET x.note = 1 FROM dbo.t1 AS x;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in delete
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
DELETE FROM dbo.t1 WHERE note IS NULL;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in insert with columns
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
INSERT INTO dbo.t1 (id, broker, q, note) VALUES (3, 'C', 1, 1);
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in insert without columns
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
INSERT INTO dbo.t1 VALUES (3, 'C', 1, 1);
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in insert select without columns
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
INSERT INTO dbo.t1 SELECT 3, 'C', 1, 1;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in merge
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
MERGE dbo.t1 AS t USING (VALUES (1)) AS s(id) ON s.id = t.id WHEN MATCHED THEN UPDATE SET note = 1;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in check constraint
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
ALTER TABLE dbo.t1 ADD CONSTRAINT ck CHECK (note > 0);
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in filtered index
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
CREATE INDEX ix ON dbo.t1 (q) WHERE note > 0;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in computed column
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
ALTER TABLE dbo.t1 ADD twice AS note * 2;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in branch that never runs
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
IF 1 = 0
BEGIN
  SELECT note FROM dbo.t1;
END
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in condition
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
IF EXISTS (SELECT 1 FROM dbo.t1 WHERE note IS NULL) PRINT 'yes';
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in variable
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
DECLARE @n int = (SELECT COUNT(note) FROM dbo.t1);
PRINT @n;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in try does not help
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
BEGIN TRY
  UPDATE dbo.t1 SET note = 1;
END TRY
BEGIN CATCH
  PRINT 'caught';
END CATCH;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in cte star
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
WITH c AS (SELECT * FROM dbo.t1) SELECT note FROM c;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in correlated
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
SELECT id FROM dbo.t1 AS x WHERE EXISTS (SELECT 1 FROM dbo.Trades AS tr WHERE tr.TradeId = x.note);
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column in window
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
SELECT id, ROW_NUMBER() OVER (ORDER BY note) AS n FROM dbo.t1;
GO
SELECT COL_LENGTH('dbo.t1', 'note') AS there;

### batch: new column, star sees it
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
SELECT * FROM dbo.t1 ORDER BY id;

### batch: new column, alias with the same name
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
SELECT id AS note FROM dbo.t1 ORDER BY note DESC;

### batch: new column, same name in a cte
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
WITH c(note) AS (SELECT id FROM dbo.t1) SELECT note FROM c ORDER BY note;

### batch: new column, same name in an apply
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
SELECT v.note FROM dbo.t1 AS x CROSS APPLY (VALUES (x.id * 10)) AS v(note) ORDER BY v.note;

### batch: new column, default
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
ALTER TABLE dbo.t1 ADD CONSTRAINT df DEFAULT 7 FOR note;
INSERT INTO dbo.t1 (id) VALUES (3);
SELECT * FROM dbo.t1 ORDER BY id;

### batch: new column, unique
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
ALTER TABLE dbo.t1 ADD CONSTRAINT uq UNIQUE (id, note);
PRINT 'fine';

### batch: new column, alter it again
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
ALTER TABLE dbo.t1 ALTER COLUMN note bigint NULL;
PRINT 'fine';

### batch: new column, drop it again
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
ALTER TABLE dbo.t1 DROP COLUMN note;
SELECT * FROM dbo.t1 ORDER BY id;

### batch: new column, plain index
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
CREATE INDEX ix ON dbo.t1 (note);
PRINT 'fine';

### batch: new column, dynamic sql
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
EXEC('UPDATE dbo.t1 SET note = id * 2;');
EXEC('SELECT note FROM dbo.t1 ORDER BY id;');

### batch: new column after go
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
PRINT 'start';
ALTER TABLE dbo.t1 ADD note int NULL;
GO
UPDATE dbo.t1 SET note = id * 2;
SELECT id, note FROM dbo.t1 ORDER BY id;

### batch: new column of a table from the same batch
CREATE TABLE dbo.t2 (id int);
INSERT INTO dbo.t2 VALUES (1), (2);
ALTER TABLE dbo.t2 ADD note int NULL;
UPDATE dbo.t2 SET note = id;
SELECT id, note FROM dbo.t2 ORDER BY id;

### batch: only when it is missing
CREATE TABLE dbo.t1 (id int NOT NULL PRIMARY KEY, broker varchar(10) NULL, q int);
INSERT INTO dbo.t1 VALUES (1,'A',5),(2,NULL,6);
GO
IF COL_LENGTH('dbo.t1', 'note') IS NULL ALTER TABLE dbo.t1 ADD note int NULL;
IF COL_LENGTH('dbo.t1', 'q') IS NULL ALTER TABLE dbo.t1 ADD q int NULL;
GO
IF COL_LENGTH('dbo.t1', 'note') IS NULL ALTER TABLE dbo.t1 ADD note int NULL;
SELECT note, q FROM dbo.t1 ORDER BY id;

### col_length: every type
CREATE TABLE dbo.w (a int, b bigint, c smallint, d tinyint, e bit, f decimal(12,2), g decimal(5,1), h decimal(38,0), i float, j real, k money, l date, m time, n datetime, o datetime2(3), p datetime2, q varchar(10), r nvarchar(10), s varchar(max), t char(3), u nchar(3), v uniqueidentifier, w datetime2(0), x decimal(20,4), y smalldatetime, z time(0), aa datetimeoffset, ab smallmoney, ac varbinary(5), ad float(24), ae decimal, af char);
SELECT c.column_id, COL_LENGTH('dbo.w', c.name) AS bytes FROM sys.columns AS c WHERE c.object_id = OBJECT_ID('dbo.w') ORDER BY c.column_id;

### col_length: names
SELECT COL_LENGTH('Prices', 'px') AS a, COL_LENGTH('[dbo].[Prices]', 'Px') AS b, COL_LENGTH('dbo.Prices', '[Px]') AS c, COL_LENGTH('dbo.Prices', 'nope') AS d, COL_LENGTH('dbo.nope', 'Px') AS e;
DECLARE @t varchar(30) = 'dbo.Prices', @c varchar(30) = 'Volume';
SELECT COL_LENGTH(@t, @c) AS a, COL_LENGTH('Prices', @c) AS b, COL_LENGTH(@t, 'D') AS c;

### col_length: after select into
SELECT TradeId, Symbol, Side INTO dbo.copy1 FROM dbo.Trades;
SELECT Symbol, Px INTO #copy2 FROM dbo.Prices;
SELECT COL_LENGTH('dbo.copy1', 'Symbol') AS a, COL_LENGTH('dbo.copy1', 'TradeId') AS b, COL_LENGTH('tempdb..#copy2', 'Px') AS c;

### context: set and read
EXEC sp_set_session_context @key = N'user_id', @value = 2;
SELECT CAST(SESSION_CONTEXT(N'user_id') AS INT) AS me, SESSION_CONTEXT(N'nothing') AS nothing;
EXEC sp_set_session_context 'user_id', 5;
SELECT CAST(SESSION_CONTEXT(N'User_Id') AS INT) + 1 AS n;
EXEC sp_set_session_context N'user_id', NULL;
SELECT SESSION_CONTEXT(N'user_id') AS me;

### context: read only
EXEC sp_set_session_context @key = N'user_id', @value = 1, @read_only = 1;
SELECT CAST(SESSION_CONTEXT(N'user_id') AS INT) AS me;
EXEC sp_set_session_context @key = N'user_id', @value = 2;

### context: in a condition and a procedure
CREATE PROCEDURE dbo.mine AS SELECT TradeId, Symbol FROM dbo.Trades WHERE TradeId <= CAST(SESSION_CONTEXT(N'top') AS INT) ORDER BY TradeId;
GO
DECLARE @n INT = 2;
EXEC sp_set_session_context 'top', @n;
EXEC dbo.mine;
SELECT COUNT(*) AS n FROM dbo.Trades WHERE Qty = SESSION_CONTEXT(N'qty');

### rls: filter
CREATE TABLE dbo.alerts (alert_id INT IDENTITY(1,1) PRIMARY KEY, user_id INT NOT NULL, symbol VARCHAR(10) NOT NULL);
INSERT INTO dbo.alerts (user_id, symbol) VALUES (1, 'AAPL'), (2, 'MSFT'), (2, 'NVDA');
GO
CREATE FUNCTION dbo.is_mine (@user_id INT)
RETURNS TABLE
WITH SCHEMABINDING
AS RETURN SELECT 1 AS ok WHERE @user_id = CAST(SESSION_CONTEXT(N'user_id') AS INT);
GO
CREATE SECURITY POLICY dbo.own_rows ADD FILTER PREDICATE dbo.is_mine(user_id) ON dbo.alerts WITH (STATE = ON);
GO
SELECT COUNT(*) AS nobody FROM dbo.alerts;
EXEC sp_set_session_context @key = N'user_id', @value = 2;
SELECT * FROM dbo.alerts ORDER BY alert_id;
SELECT a.symbol, x.n FROM dbo.alerts a CROSS JOIN (SELECT COUNT(*) AS n FROM dbo.alerts) x ORDER BY a.symbol;
UPDATE dbo.alerts SET symbol = 'X' WHERE alert_id = 1;
SELECT @@ROWCOUNT AS changed;
UPDATE a SET symbol = LOWER(a.symbol) FROM dbo.alerts a WHERE a.alert_id < 3;
SELECT @@ROWCOUNT AS changed;
DELETE FROM dbo.alerts WHERE alert_id = 1 OR symbol = 'NVDA';
SELECT @@ROWCOUNT AS deleted;
INSERT INTO dbo.alerts (user_id, symbol) VALUES (1, 'GLD');
SELECT SCOPE_IDENTITY() AS id;
SELECT * FROM dbo.alerts ORDER BY alert_id;
UPDATE dbo.alerts SET user_id = 1;
SELECT @@ROWCOUNT AS given_away;
SELECT COUNT(*) AS left_ FROM dbo.alerts;
EXEC sp_set_session_context @key = N'user_id', @value = 1;
SELECT * FROM dbo.alerts ORDER BY alert_id;
ALTER SECURITY POLICY dbo.own_rows WITH (STATE = OFF);
SELECT * FROM dbo.alerts ORDER BY alert_id;

### rls: block after insert
CREATE TABLE dbo.alerts (alert_id INT IDENTITY(1,1) PRIMARY KEY, user_id INT NOT NULL, symbol VARCHAR(10) NOT NULL);
INSERT INTO dbo.alerts (user_id, symbol) VALUES (1, 'AAPL'), (2, 'MSFT');
GO
CREATE FUNCTION dbo.is_mine (@user_id INT) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE @user_id = CAST(SESSION_CONTEXT(N'user_id') AS INT);
GO
CREATE SECURITY POLICY dbo.own_rows
    ADD FILTER PREDICATE dbo.is_mine(user_id) ON dbo.alerts,
    ADD BLOCK PREDICATE dbo.is_mine(user_id) ON dbo.alerts AFTER INSERT;
GO
EXEC sp_set_session_context @key = N'user_id', @value = 2;
INSERT INTO dbo.alerts (user_id, symbol) VALUES (2, 'GLD');
SELECT user_id, symbol FROM dbo.alerts ORDER BY alert_id;
INSERT INTO dbo.alerts (user_id, symbol) VALUES (1, 'GLD');

### rls: block after update
CREATE TABLE dbo.alerts (alert_id INT PRIMARY KEY, user_id INT NOT NULL, symbol VARCHAR(10) NOT NULL);
INSERT INTO dbo.alerts VALUES (1, 1, 'AAPL'), (2, 2, 'MSFT');
GO
CREATE FUNCTION dbo.is_mine (@user_id INT) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE @user_id = CAST(SESSION_CONTEXT(N'user_id') AS INT);
GO
CREATE SECURITY POLICY dbo.own_rows ADD FILTER PREDICATE dbo.is_mine(user_id) ON dbo.alerts, ADD BLOCK PREDICATE dbo.is_mine(user_id) ON dbo.alerts AFTER UPDATE;
GO
EXEC sp_set_session_context 'user_id', 2;
UPDATE dbo.alerts SET symbol = 'QQQ';
SELECT * FROM dbo.alerts;
UPDATE dbo.alerts SET user_id = 1;

### rls: an admin sees everything
CREATE TABLE dbo.alerts (alert_id INT PRIMARY KEY, user_id INT NOT NULL);
CREATE TABLE dbo.admins (user_id INT PRIMARY KEY);
INSERT INTO dbo.alerts VALUES (1, 1), (2, 2), (3, 3); INSERT INTO dbo.admins VALUES (3);
GO
CREATE FUNCTION dbo.may_see (@user_id INT) RETURNS TABLE WITH SCHEMABINDING AS RETURN
    SELECT 1 AS ok WHERE @user_id = CAST(SESSION_CONTEXT(N'user_id') AS INT)
        OR EXISTS (SELECT 1 FROM dbo.admins a WHERE a.user_id = CAST(SESSION_CONTEXT(N'user_id') AS INT));
GO
CREATE SECURITY POLICY dbo.own_rows ADD FILTER PREDICATE dbo.may_see(user_id) ON dbo.alerts;
GO
EXEC sp_set_session_context 'user_id', 2;
SELECT alert_id FROM dbo.alerts ORDER BY alert_id;
EXEC sp_set_session_context 'user_id', 3;
SELECT alert_id FROM dbo.alerts ORDER BY alert_id;

### rls: function in use
CREATE TABLE dbo.alerts (alert_id INT PRIMARY KEY, user_id INT NOT NULL);
GO
CREATE FUNCTION dbo.f1 (@u INT) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE @u = 1;
GO
CREATE SECURITY POLICY dbo.p1 ADD FILTER PREDICATE dbo.f1(user_id) ON dbo.alerts;
GO
DROP FUNCTION dbo.f1;

### rls: drop everything in order
CREATE TABLE dbo.alerts (alert_id INT PRIMARY KEY, user_id INT NOT NULL);
INSERT INTO dbo.alerts VALUES (1, 1), (2, 2);
GO
CREATE FUNCTION dbo.f1 (@u INT) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE @u = 1;
GO
CREATE SECURITY POLICY dbo.p1 ADD FILTER PREDICATE dbo.f1(user_id) ON dbo.alerts;
GO
SELECT COUNT(*) AS n FROM dbo.alerts;
DROP SECURITY POLICY dbo.p1;
SELECT COUNT(*) AS n FROM dbo.alerts;
DROP FUNCTION dbo.f1;
DROP TABLE dbo.alerts;
DROP SECURITY POLICY IF EXISTS dbo.p1;
PRINT 'gone';

### rls: function without schemabinding
CREATE TABLE dbo.alerts (alert_id INT PRIMARY KEY, user_id INT NOT NULL);
GO
CREATE FUNCTION dbo.f1 (@u INT) RETURNS TABLE AS RETURN SELECT 1 AS ok WHERE @u = 1;
GO
CREATE SECURITY POLICY dbo.p1 ADD FILTER PREDICATE dbo.f1(user_id) ON dbo.alerts;

### rls: table in use
CREATE TABLE dbo.alerts (alert_id INT PRIMARY KEY, user_id INT NOT NULL);
GO
CREATE FUNCTION dbo.f1 (@u INT) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE @u = 1;
GO
CREATE SECURITY POLICY dbo.p1 ADD FILTER PREDICATE dbo.f1(user_id) ON dbo.alerts;
GO
DROP TABLE dbo.alerts;

### rls: policy after another statement
CREATE TABLE dbo.alerts (alert_id INT PRIMARY KEY, user_id INT NOT NULL);
GO
CREATE FUNCTION dbo.f1 (@u INT) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE @u = 1;
GO
SELECT 1 AS one;
CREATE SECURITY POLICY dbo.p1 ADD FILTER PREDICATE dbo.f1(user_id) ON dbo.alerts;
SELECT 2 AS two;

### rls: wrong column
CREATE TABLE dbo.alerts (alert_id INT PRIMARY KEY, user_id INT NOT NULL);
GO
CREATE FUNCTION dbo.f1 (@u INT) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE @u = 1;
GO
CREATE SECURITY POLICY dbo.p1 ADD FILTER PREDICATE dbo.f1(owner_id) ON dbo.alerts;

### float to int cuts off
CREATE TABLE f (id INT, x FLOAT, r REAL);
INSERT INTO f VALUES (1, 0.29, 0.29), (2, 34.30, 34.30), (3, -0.29, -0.29), (4, 1.5, 2.5), (5, 0.1, 0.7), (6, 4.35, 4.35);
SELECT id, CAST(x * 100 AS INT) AS x_int, CAST(x * 100 AS BIGINT) AS x_big, CONVERT(INT, r) AS r_int, CAST(ROUND(x * 100, 0) AS INT) AS rounded FROM f ORDER BY id;
DECLARE @n INT = (SELECT x * 100 FROM f WHERE id = 1);
SELECT @n AS n, CAST(0.29 * 100 AS INT) AS exact_numbers, CAST(CAST(9007199254740991 AS FLOAT) AS BIGINT) AS large;

### float into an int column
CREATE TABLE f (x FLOAT);
CREATE TABLE g (n INT, s SMALLINT);
INSERT INTO f VALUES (0.29), (4.35);
INSERT INTO g SELECT x * 100, x * 100 FROM f;
UPDATE g SET s = 0.57E0 * 100 WHERE n = 28;
SELECT n, s FROM g ORDER BY n;

### decimals in whole-number columns
CREATE TABLE g (n INT, s SMALLINT, b BIGINT, t TINYINT);
INSERT INTO g VALUES (5.9, -5.9, 2.5, 1.999), (7E0, 0.57E0 * 100, 1e3, 3);
INSERT INTO g (n, b) SELECT v, v * 10 FROM (VALUES (2.75), (-2.75), (0.05)) x(v);
UPDATE g SET t = 9.99 WHERE t IS NULL;
SELECT n, s, b, t FROM g ORDER BY n, b;
DECLARE @a INT = 8.99, @b INT; SET @b = -8.99; SELECT @b = @b + 0.5;
SELECT @a AS a, @b AS b, SUBSTRING('ABCDEF', 2, 5 / 2) AS part, 1e0 / 3 AS third, 7 / 2.0 AS half;

### a number too large for its column
CREATE TABLE g (n INT, s SMALLINT);
GO
INSERT INTO g (n) VALUES (3000000000.5);
GO
SELECT COUNT(*) AS n FROM g;

### a number too large for a small column
CREATE TABLE g (n INT, s SMALLINT);
GO
INSERT INTO g (s) SELECT 40000.9;
GO
SELECT COUNT(*) AS n FROM g;
