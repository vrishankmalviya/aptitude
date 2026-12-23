---
title: Dates, numbers and conversions
about: Types that round behind your back, date arithmetic, and turning text into values safely
minutes: 30
tables: orders, fills, prices
---
Most wrong numbers in a SQL Server report come from a type: a time that was rounded, a date that was read as another date, a division that lost its decimals. This module shows where that happens.

## Types for time

| Type | Holds | Step |
|---|---|---|
| `DATE` | a day | 1 day |
| `DATETIME2(n)` | day and time | down to 100 nanoseconds |
| `DATETIME` | day and time, the old type | about 3 milliseconds |
| `DATETIMEOFFSET` | day, time and distance to UTC | as `DATETIME2` |

`DATETIME` rounds every value to an ending of 0, 3 or 7 milliseconds:

```tsql run
SELECT CAST('2026-01-05T09:30:00.005' AS DATETIME)     AS old_type,
       CAST('2026-01-05T09:30:00.005' AS DATETIME2(3)) AS new_type;
```
```out
| old_type | new_type |
| 2026-01-05 09:30:00.007 | 2026-01-05 09:30:00.005 |
```

For market data that is far too coarse. Two events 1 ms apart can change their order. Use `DATETIME2` in new tables and look out for `DATETIME` in old ones.

## Write dates that cannot be misread

`'05/01/2026'` is 5 January in London and 1 May in New York. The server decides by its language setting. Write `'20260105'`, which is read the same way everywhere, or build the date from numbers:

```tsql run
SELECT CAST('20260105' AS DATE) AS from_text, DATEFROMPARTS(2026, 1, 5) AS from_parts;
```
```out
| from_text | from_parts |
| 2026-01-05 | 2026-01-05 |
```

## Adding and counting

`DATEADD` moves a date. `DATEDIFF` counts how many **borders** lie between two moments, not how much time has passed:

```tsql run
SELECT DATEADD(DAY, 1, '20260131')   AS next_day,
       DATEADD(MONTH, 1, '20260131') AS next_month,
       DATEDIFF(YEAR, '20251231', '20260101') AS years,
       DATEDIFF(HOUR, '2026-01-05T09:59:00', '2026-01-05T10:01:00') AS hours;
```
```out
| next_day | next_month | years | hours |
| 2026-02-01 00:00:00 | 2026-02-28 00:00:00 | 1 | 1 |
```

One day apart is "1 year", and two minutes are "1 hour". For real durations count in a small unit and divide: `DATEDIFF(SECOND, a, b) / 3600.0`.

## The month a date belongs to

```tsql run
DECLARE @d DATE = '20260218';
SELECT DATEFROMPARTS(YEAR(@d), MONTH(@d), 1) AS first_day,
       EOMONTH(@d)                           AS last_day,
       DATEADD(DAY, 1, EOMONTH(@d))          AS next_first,
       DATETRUNC(MONTH, @d)                  AS first_day_2022;
```
```out
| first_day | last_day | next_first | first_day_2022 |
| 2026-02-01 | 2026-02-28 | 2026-03-01 | 2026-02-01 |
```

`DATETRUNC` exists since SQL Server 2022. The first form works on every version.

## Ranges of time

To get all fills of January, ask for "from the first, up to but not including the first of February". With `BETWEEN '20260101' AND '20260131'` you lose the whole last day after midnight, because `'20260131'` means 00:00 of that day.

```tsql run
SELECT COUNT(*) AS fills_7_to_8
FROM dbo.fills
WHERE filled_at >= '20260107' AND filled_at < '20260109';

SELECT COUNT(*) AS with_between
FROM dbo.fills
WHERE filled_at BETWEEN '20260107' AND '20260108';
```
```out
| fills_7_to_8 |
| 5 |
| with_between |
| 4 |
```

## The day of the week

`DATEPART(WEEKDAY, d)` depends on a setting, `DATEFIRST`: a Monday is 2 on a US server and 1 on a German one. Count from a known Monday instead. The remainder after division by 7 is 0 for every Monday:

```tsql run
SELECT DISTINCT TOP (5) CAST(placed_at AS DATE) AS order_day,
       DATEDIFF(DAY, '20260105', placed_at) % 7 AS days_after_monday,
       DATENAME(WEEKDAY, placed_at) AS day_name
FROM dbo.orders
ORDER BY order_day;
```
```out
| order_day | days_after_monday | day_name |
| 2026-01-05 | 0 | Monday |
| 2026-01-06 | 1 | Tuesday |
| 2026-01-07 | 2 | Wednesday |
| 2026-01-08 | 3 | Thursday |
| 2026-01-12 | 0 | Monday |
```

## Text to values

`CAST` and `CONVERT` stop the whole query at the first bad value. `TRY_CAST` and `TRY_CONVERT` give `NULL` instead, so you can find the bad rows:

```tsql run
SELECT v AS raw_text,
       TRY_CONVERT(DECIMAL(10,2), v) AS as_number,
       TRY_CONVERT(DATE, v)          AS as_date
FROM (VALUES ('190.25'), ('20260105'), ('n/a'), ('1,250.00'), (NULL)) AS t(v);
```
```out
| raw_text | as_number | as_date |
| 190.25 | 190.25 | NULL |
| 20260105 | 20260105.00 | 2026-01-05 |
| n/a | NULL | NULL |
| 1,250.00 | NULL | NULL |
| NULL | NULL | NULL |
```

A `NULL` now has two meanings: missing from the start, or not readable. Always count the rows where the raw text exists and the converted value does not. And look out for empty text: as an `INT` it becomes 0, and as a `DATE` it becomes 1 January 1900.

## Values to text

`CONVERT` with a style number formats dates: 23 gives `2026-01-05`, 112 gives `20260105`. `FORMAT` is more flexible and much slower, so keep it for a few rows at the very end.

```tsql run
SELECT CONVERT(VARCHAR(10), placed_at, 23) AS iso,
       CONVERT(CHAR(8), placed_at, 112)    AS compact,
       FORMAT(limit_price, 'N2')           AS pretty
FROM dbo.orders
WHERE order_id = 101;
```
```out
| iso | compact | pretty |
| 2026-01-05 | 20260105 | 190.50 |
```

## Exact and inexact numbers

`DECIMAL(p, s)` stores `p` digits, `s` of them after the point, exactly. `FLOAT` is the binary number you know from Python, with the same small errors. `MONEY` has four decimals and cuts off in the middle of a calculation:

```tsql run
SELECT CASE WHEN CAST(0.1 AS FLOAT) + 0.2 = 0.3 THEN 'equal' ELSE 'different' END AS float_test,
       CASE WHEN 0.1 + 0.2 = 0.3 THEN 'equal' ELSE 'different' END AS decimal_test,
       CAST(1 AS MONEY) / 3 * 3 AS money_test;
```
```out
| float_test | decimal_test | money_test |
| different | equal | 0.9999 |
```

Prices and cash belong in `DECIMAL`. Returns and statistics belong in `FLOAT`. `MONEY` belongs in old databases.

> Interviewers like `DATEDIFF`. "How many years between 31 December and 1 January?" is a quick way to see who has been bitten before. The second favourite is the last day of the month that goes missing.

# Practice

## What does DATEDIFF count
easy | 5 | DATEDIFF, integers
kind: trace

Work out the result by hand, then compare.

```tsql trace
DECLARE @a DATETIME2(0) = '2026-01-30T23:50:00', @b DATETIME2(0) = '2026-02-01T00:10:00';
SELECT DATEDIFF(DAY, @a, @b)    AS days,
       DATEDIFF(MONTH, @a, @b)  AS months,
       DATEDIFF(MINUTE, @a, @b) AS minutes,
       DATEDIFF(MINUTE, @a, @b) / 60 AS hours;
```
```out
| days | months | minutes | hours |
| 2 | 1 | 1460 | 24 |
```

### Question
The two moments are 24 hours and 20 minutes apart. Count the midnights and the month borders between them, then the minutes.

### Logic
1. Midnights: into 31 January and into 1 February, so 2 days.
2. Month borders: one.
3. Minutes: 24 × 60 + 20 = 1460.
4. 1460 / 60 divides two whole numbers, so the rest is dropped: 24.

### Code
```tsql
SELECT 2 AS days, 1 AS months, 1460 AS minutes, 24 AS hours;
```
For "at least two full days" compare the moments themselves: `@b >= DATEADD(DAY, 2, @a)`.

## Turnover by month and week
easy | 8 | dates, grouping

For each month in `fills` return `month_start` (the first day as a `DATE`), `fills_` (number of fills) and `notional` (sum of quantity times price). Sort by month.

### Question
All fills of one month belong to the same group. A date in the middle of the month must first be moved to the first.

### Logic
1. Turn the fill time into the first day of its month.
2. Group by this value, not by the month number, or January of two years would be mixed.
3. Count and add up.

### Code
```tsql
SELECT DATEFROMPARTS(YEAR(filled_at), MONTH(filled_at), 1) AS month_start,
       COUNT(*) AS fills_,
       SUM(qty * price) AS notional
FROM dbo.fills
GROUP BY DATEFROMPARTS(YEAR(filled_at), MONTH(filled_at), 1)
ORDER BY month_start;
```
T-SQL does not let you write the alias in `GROUP BY`. If the expression is long, compute it once in a `CROSS APPLY (VALUES (…)) AS m(month_start)`.

## The dirty price file
medium | 12 | TRY_CONVERT, data quality

The table `dbo.raw_prices` holds a file exactly as it came in: `line_no`, `symbol`, `day_text`, `price_text`. Return the lines that **cannot** be loaded, with `line_no` and `problem`. The problem is `'bad date'` if the date is missing or unreadable, otherwise `'bad price'` if the price is missing, unreadable, or not above zero. Sort by `line_no`. Dates should be read as `DATE`, prices as `DECIMAL(12,4)`.

```tsql setup
CREATE TABLE dbo.raw_prices (line_no INT PRIMARY KEY, symbol VARCHAR(10), day_text VARCHAR(20), price_text VARCHAR(20));
INSERT INTO dbo.raw_prices VALUES
 (1, 'AAPL', '20260105', '190.25'), (2, 'AAPL', '20260106', 'n/a'), (3, 'MSFT', '20260231', '411.00'),
 (4, 'MSFT', '20260107', '0'), (5, 'XOM', NULL, NULL), (6, 'XOM', '20260108', NULL),
 (7, 'GLD', '2026-01-08', '185.1'), (8, 'GLD', '20260109', '-184.20'), (9, 'NVDA', 'soon', '-');
```
```tsql hidden
INSERT INTO dbo.raw_prices VALUES (10, 'PNNY', '20260109', '0.35');
```

### Question
Line 3 has a date that does not exist, 31 February. Line 9 has two problems, and only the first counts. Line 7 has another date style, which can still be read.

### Logic
1. Try to convert both texts. Failed and missing ones both become `NULL`.
2. First test the date. If it is `NULL`, that is the problem.
3. Then test the price: `NULL` or not above zero.
4. Keep only lines with a problem.

### Code
```tsql
SELECT r.line_no,
       CASE WHEN c.trade_date IS NULL THEN 'bad date' ELSE 'bad price' END AS problem
FROM dbo.raw_prices r
CROSS APPLY (VALUES (TRY_CONVERT(DATE, r.day_text), TRY_CONVERT(DECIMAL(12,4), r.price_text))) AS c(trade_date, price)
WHERE c.trade_date IS NULL OR c.price IS NULL OR c.price <= 0
ORDER BY r.line_no;
```
Load the good lines and keep the bad ones in a table of their own, with the reason. A load that silently drops lines looks exactly like a load that worked.

## The last day is missing
medium | 8 | ranges, debugging
kind: bug

This should count all orders from the first to the last day in `dbo.orders`, both days included. That is every order in the table, but the number is too small. Click the line that is wrong, then fix it.

```tsql buggy
DECLARE @first DATE, @last DATE;
SELECT @first = MIN(placed_at), @last = MAX(placed_at) FROM dbo.orders;

SELECT COUNT(*) AS orders_
FROM dbo.orders
WHERE placed_at BETWEEN @first AND @last;  --!bug
```

### Question
`@last` is a `DATE`. What time of day does it stand for when it is compared with `placed_at`?

### Logic
A date without a time means midnight at its start. An order at 09:31 on the last day is later than 00:00 of that day, so it falls out. Ask for everything **before** the following day instead.

### Code
```tsql
DECLARE @first DATE, @last DATE;
SELECT @first = MIN(placed_at), @last = MAX(placed_at) FROM dbo.orders;

SELECT COUNT(*) AS orders_
FROM dbo.orders
WHERE placed_at >= @first AND placed_at < DATEADD(DAY, 1, @last);
```
Some people write `BETWEEN @first AND '23:59:59.999'`. In a `DATETIME` column that value is rounded up to midnight of the next day and lets in one row too many.

## When does it settle
hard | 15 | dates, business days

A trade settles one business day after the trade date. Weekends and the days in `dbo.holidays` are not business days. For each day on which something was filled, return `trade_date` and `settles_on`. Sort by `trade_date`. There are never more than four days off in a row.

```tsql setup
CREATE TABLE dbo.holidays (day_off DATE PRIMARY KEY, name VARCHAR(30));
INSERT INTO dbo.holidays VALUES ('20260108', 'Test holiday'), ('20260112', 'Another one'), ('20260119', 'Martin Luther King Day'), ('20260304', 'Spring test');
```
```tsql hidden
INSERT INTO dbo.holidays VALUES ('20260309', 'Spring test'), ('20260310', 'Spring test');
```

### Question
A trade on Friday 9 January would settle on Monday the 12th. That is a holiday here, so it settles on Tuesday the 13th.

### Logic
1. List the days with fills, once each.
2. For each, look at the next five calendar days.
3. Remove Saturdays and Sundays. Count days from a known Monday: the remainder by 7 is 5 or 6 on a weekend.
4. Remove holidays.
5. The earliest day that is left is the answer.

### Code
```tsql
SELECT t.trade_date, MIN(c.day_) AS settles_on
FROM (SELECT DISTINCT CAST(filled_at AS DATE) AS trade_date FROM dbo.fills) t
CROSS APPLY (SELECT DATEADD(DAY, n, t.trade_date) AS day_
             FROM (VALUES (1), (2), (3), (4), (5)) AS v(n)) c
WHERE DATEDIFF(DAY, '20260105', c.day_) % 7 < 5
  AND NOT EXISTS (SELECT 1 FROM dbo.holidays h WHERE h.day_off = c.day_)
GROUP BY t.trade_date
ORDER BY t.trade_date;
```
Real systems keep a calendar table with one row per day and market. Then "next business day" is a lookup, and nobody has to remember how weekends are computed.
