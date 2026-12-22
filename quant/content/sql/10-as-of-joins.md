---
title: As-of joins
about: What did we know at that moment? Quotes at trade time, earnings at decision time
minutes: 40
tables: orders, fills, quotes, fundamentals, index_members, fx_rates, prices
---
A trade happened at 09:30:17. What was the quote at that moment? The quotes table has no row with that exact time. You need the last quote **at or before** it. This "as of" question is behind almost every correct backtest, and behind most wrong ones.

## Latest row before a moment

For one moment it is a filter, a sort and a limit:

```sql run
SELECT quoted_at, bid, ask
FROM quotes
WHERE symbol = 'AAPL' AND quoted_at <= '2026-01-05 09:30:30'
ORDER BY quoted_at DESC
LIMIT 1;
```
```out
| quoted_at | bid | ask |
| 2026-01-05 09:30:17 | 190.43 | 190.50 |
```

## The same for every row: LATERAL

`LATERAL` lets a subquery in `FROM` use columns from the tables before it. It runs once for each row on the left.

```sql run
SELECT f.fill_id, f.filled_at, f.price, q.quoted_at, q.bid, q.ask
FROM fills f
JOIN orders o ON o.order_id = f.order_id
LEFT JOIN LATERAL (
    SELECT quoted_at, bid, ask
    FROM quotes
    WHERE symbol = o.symbol AND quoted_at <= f.filled_at
    ORDER BY quoted_at DESC
    LIMIT 1
) q ON true
WHERE f.fill_id <= 505
ORDER BY f.fill_id;
```
```out
| fill_id | filled_at | price | quoted_at | bid | ask |
| 501 | 2026-01-05 09:30:17 | 190.40 | 2026-01-05 09:30:17 | 190.43 | 190.50 |
| 502 | 2026-01-05 09:30:24 | 190.50 | 2026-01-05 09:30:17 | 190.43 | 190.50 |
| 503 | 2026-01-05 09:31:01 | 412.10 | 2026-01-05 09:30:00 | 411.95 | 412.02 |
| 504 | 2026-01-05 10:00:30 | 104.95 | 2026-01-05 09:54:26 | 104.96 | 105.04 |
| 505 | 2026-01-05 14:00:03 | 185.20 | NULL | NULL | NULL |
```

`LEFT JOIN ... ON true` keeps fills for which no quote exists, such as the gold trade at the end. With a plain join they would vanish from your cost report. With an index on `(symbol, quoted_at)` each lookup touches only a few rows, even in a table with billions.

## Too old is as bad as missing

If the quote feed stopped an hour ago, the last quote is still found and still wrong. Add a limit on the age, `quoted_at > f.filled_at - INTERVAL '5 minutes'`, or return the age and let somebody judge.

## Two clocks for every fact

A company's quarter ends on 31 December. The world learns the number in late January. In between nobody can trade on it. A table of such facts needs two dates:

- **period_end**: what the number is about
- **reported_on**: when it became known

Joining on `period_end` gives your backtest four weeks of clairvoyance. Compare the two on 20 January 2026:

```sql run
SELECT symbol, period_end, reported_on, eps,
       reported_on <= '2026-01-20' AS known_on_jan_20
FROM fundamentals
WHERE symbol IN ('AAPL', 'MSFT') AND period_end >= '2025-09-30'
ORDER BY symbol, period_end, reported_on;
```
```out
| symbol | period_end | reported_on | eps | known_on_jan_20 |
| AAPL | 2025-09-30 | 2025-10-30 | 1.46 | true |
| AAPL | 2025-09-30 | 2026-01-28 | 1.31 | false |
| AAPL | 2025-12-31 | 2026-01-15 | 2.18 | true |
| MSFT | 2025-09-30 | 2025-10-24 | 3.30 | true |
| MSFT | 2025-12-31 | 2026-01-22 | 3.42 | false |
```

Two of these rows were still unknown on that day. One of them is a **correction**: AAPL's September quarter was first reported as 1.46 and changed to 1.31 on 28 January. A backtest for 20 January must use 1.46, although we know today that it was wrong.

## Membership periods

Which symbols were in the index on a given day? A period contains the day when it started on or before it and has not ended yet:

```sql run
SELECT symbol
FROM index_members
WHERE added_on <= '2026-01-12' AND (removed_on IS NULL OR removed_on > '2026-01-12')
ORDER BY symbol;
```
```out
| symbol |
| AAPL |
| JPM |
| MSFT |
| XOM |
```

Using today's members for the past is called survivorship bias. In this made-up index, today's list leaves out XOM, which was removed after a bad year, and contains NVDA, which was added after a good one.

## Build the periods yourself

`LEAD` turns a list of changes into periods with a start and an end. After that, an as-of join is a normal join with a range condition.

```sql run
SELECT currency, rate_date AS valid_from,
       LEAD(rate_date) OVER (PARTITION BY currency ORDER BY rate_date) AS valid_to,
       usd_rate
FROM fx_rates
WHERE currency = 'GBP' AND rate_date < '2026-01-10'
ORDER BY rate_date;
```
```out
| currency | valid_from | valid_to | usd_rate |
| GBP | 2026-01-05 | 2026-01-06 | 1.270000 |
| GBP | 2026-01-06 | 2026-01-08 | 1.268000 |
| GBP | 2026-01-08 | 2026-01-09 | 1.264000 |
| GBP | 2026-01-09 | NULL | 1.262000 |
```

Join with `day >= valid_from AND (day < valid_to OR valid_to IS NULL)`. The end is not included, so a day never matches two periods.

> When a question mentions two tables with times, ask: "Which of these times is when we **knew** it?" Interviewers for data and research roles wait for exactly this question.

# Practice

## Quote at the time of the order
easy | 10 | LATERAL, quotes

For every order return `order_id`, `symbol`, `bid` and `ask` of the last quote at or before `placed_at`. Use `NULL` when there is none. Sort by `order_id`.

### Question
An order placed at 09:30:15 gets the quote from 09:30:00, not the one from 09:30:17, even if that is closer.

### Logic
1. Keep every order, so use a left join.
2. For each order look at the quotes of the same symbol up to its time.
3. Sort them from new to old and take one.

### Code
```sql
SELECT o.order_id, o.symbol, q.bid, q.ask
FROM orders o
LEFT JOIN LATERAL (
    SELECT bid, ask
    FROM quotes
    WHERE symbol = o.symbol AND quoted_at <= o.placed_at
    ORDER BY quoted_at DESC
    LIMIT 1
) q ON true
ORDER BY o.order_id;
```
Look at the later orders in the result. They show quotes that are days old, because this table ends on 7 January. Without an age limit nobody would notice.

## Cost against the mid price
medium | 12 | slippage, as-of

For fills with a quote of the same symbol that is at most **5 minutes** old, return `fill_id`, `mid` (middle of bid and ask, 4 decimals) and `cost_bps`: how much worse than the mid the fill was, in basis points of the mid, rounded to 2 decimals. Paying more than the mid is a positive cost for a buy, receiving less than the mid is a positive cost for a sell. Sort by `fill_id`.

### Question
A buy at 190.50 with a mid of 190.465 costs 0.035, which is 1.84 basis points. A sell above the mid has a negative cost.

### Logic
1. Find the last quote at or before each fill, with the additional condition that it is not older than 5 minutes.
2. Fills without such a quote do not belong in the answer, so an inner lateral join is right.
3. Cost is `price - mid` for a buy and `mid - price` for a sell.
4. Divide by the mid and multiply by 10,000.

### Code
```sql
SELECT f.fill_id,
       ROUND((q.bid + q.ask) / 2, 4) AS mid,
       ROUND(10000 * CASE WHEN o.side = 'BUY' THEN 1 ELSE -1 END
             * (f.price - (q.bid + q.ask) / 2) / ((q.bid + q.ask) / 2), 2) AS cost_bps
FROM fills f
JOIN orders o ON o.order_id = f.order_id
JOIN LATERAL (
    SELECT bid, ask
    FROM quotes
    WHERE symbol = o.symbol
      AND quoted_at <= f.filled_at
      AND quoted_at >= f.filled_at - INTERVAL '5 minutes'
    ORDER BY quoted_at DESC
    LIMIT 1
) q ON true
ORDER BY f.fill_id;
```
Only a few fills qualify. State the coverage together with the average cost: "0.4 basis points on 3 of 21 fills" is honest, "0.4 basis points" is not.

## Earnings before they existed
medium | 11 | point in time, debugging
kind: bug

For every AAPL and MSFT bar this should return the most recent earnings number **known on that day**. The research team found that the strategy buys before good results are published. Click the line that causes it, then fix the query. Return `symbol`, `trade_date`, `eps`, sorted by both. If several numbers are known, take the one for the latest `period_end`, and for that period the latest report.

```sql buggy
SELECT p.symbol, p.trade_date, e.eps
FROM prices p
LEFT JOIN LATERAL (
    SELECT eps
    FROM fundamentals f
    WHERE f.symbol = p.symbol
      AND f.period_end <= p.trade_date  --!bug
    ORDER BY f.period_end DESC, f.reported_on DESC
    LIMIT 1
) e ON true
WHERE p.symbol IN ('AAPL', 'MSFT')
ORDER BY p.symbol, p.trade_date;
```

### Question
On 5 January 2026 the December quarter is over. Does anybody outside the company know the result?

### Logic
`period_end` says what the number is about. `reported_on` says when it became public. The filter has to ask for the second one. The sort may stay as it is: among the numbers known on that day, take the latest period and within it the latest version. A correction published later is then invisible until its own day, which is right.

### Code
```sql
SELECT p.symbol, p.trade_date, e.eps
FROM prices p
LEFT JOIN LATERAL (
    SELECT eps
    FROM fundamentals f
    WHERE f.symbol = p.symbol
      AND f.reported_on <= p.trade_date
    ORDER BY f.period_end DESC, f.reported_on DESC
    LIMIT 1
) e ON true
WHERE p.symbol IN ('AAPL', 'MSFT')
ORDER BY p.symbol, p.trade_date;
```
Many companies report after the market closes. If your prices are daily closes, `reported_on < trade_date` is the safer choice. Find out which one your vendor means.

## The index as it was
medium | 10 | survivorship, ranges

For every trading date in `prices`, return `trade_date` and `members`: the number of symbols that were in the index on that day **and** have a price on that day. `removed_on` is the first day a symbol is out. Sort by `trade_date`. Every date in `prices` must appear, also with 0.

### Question
NVDA joined on 14 January 2026. Its prices from before that day must not count, although they are in the table.

### Logic
1. Start from the prices, one row per symbol and day.
2. Join the membership periods: same symbol, started on or before the day, not ended by the day.
3. A left join keeps days without any member. Count a column of the right table, so that they show 0.
4. Group by day.

### Code
```sql
SELECT p.trade_date, COUNT(m.symbol) AS members
FROM prices p
LEFT JOIN index_members m
       ON m.symbol = p.symbol
      AND m.added_on <= p.trade_date
      AND (m.removed_on IS NULL OR m.removed_on > p.trade_date)
GROUP BY p.trade_date
ORDER BY p.trade_date;
```
A symbol that left and came back has two periods. If they could overlap, it would be counted twice, so check that they do not.

## Rates that arrive late
hard | 15 | ranges, LEAD, interview
avoid: lateral

`fx_rates` has holes. For **every** date that occurs in `prices`, return `trade_date`, `eur` and `gbp`: the last known rate of each currency on or before that date, or `NULL` if the last known rate is more than 3 days old. Do not use `LATERAL`. Sort by `trade_date`.

### Question
The rates end on the 16th of January in the visible data. The next trading days may still use them for three days. After that the cell has to be empty.

### Logic
1. Turn the rates into periods: each one is valid from its own date until the next rate of the same currency, or without end for the last one.
2. Shorten the validity to at most 3 days: the day must not be later than the rate date plus 3.
3. Join each trading date to the period that contains it. Every currency gives at most one row.
4. Put the two currencies next to each other, with one join each or with a grouped `CASE`.

### Code
```sql
WITH periods AS (
    SELECT currency, usd_rate, rate_date,
           LEAD(rate_date) OVER (PARTITION BY currency ORDER BY rate_date) AS next_date
    FROM fx_rates
),
days AS (SELECT DISTINCT trade_date FROM prices)
SELECT d.trade_date,
       MAX(CASE WHEN p.currency = 'EUR' THEN p.usd_rate END) AS eur,
       MAX(CASE WHEN p.currency = 'GBP' THEN p.usd_rate END) AS gbp
FROM days d
LEFT JOIN periods p
       ON d.trade_date >= p.rate_date
      AND (d.trade_date < p.next_date OR p.next_date IS NULL)
      AND d.trade_date <= p.rate_date + 3
GROUP BY d.trade_date
ORDER BY d.trade_date;
```
Three calendar days bridge a normal weekend but not a long one. That kind of rule belongs in one place with a name, not copied into forty queries.
