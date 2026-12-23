---
title: Profit, positions and VWAP
about: The numbers a desk looks at every evening, computed so that they add up
minutes: 40
tables: orders, fills, prices, ticks, traders
---
Every trading firm asks the same questions each evening. What do we hold? What did we make? Did we trade at good prices? This module answers them with what you know already, and shows how to prove that the answer is right.

## Position and cash

A buy adds shares and takes cash. A sell does the opposite. Fees always take cash.

```sql run
SELECT o.symbol,
       SUM(CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END) AS position,
       SUM(CASE WHEN o.side = 'BUY' THEN -f.qty * f.price ELSE f.qty * f.price END) AS cash,
       SUM(COALESCE(f.fee, 0)) AS fees
FROM fills f
JOIN orders o ON o.order_id = f.order_id
GROUP BY o.symbol
ORDER BY o.symbol;
```
```out
| symbol | position | cash | fees |
| AAPL | 0 | 464.50 | 2.60 |
| GLD | 70 | -12931.00 | 0.10 |
| JPM | 125 | -25060.00 | 2.25 |
| MSFT | 50 | -20489.00 | 1.50 |
| NVDA | 0 | 186.50 | 0.80 |
| XOM | 20 | -1975.50 | 2.20 |
```

AAPL is flat, so its cash **is** the profit: whatever came in minus whatever went out. No average price is needed.

## Profit of an open position

For an open position, add what the shares are worth now:

`profit = cash - fees + position × last price`

This one formula is always right: long, short, flat, any number of trades. When a complicated P&L report disagrees with it, the report is wrong.

```sql run
WITH pos AS (
    SELECT o.symbol,
           SUM(CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END) AS position,
           SUM(CASE WHEN o.side = 'BUY' THEN -f.qty * f.price ELSE f.qty * f.price END) - SUM(COALESCE(f.fee, 0)) AS cash
    FROM fills f
    JOIN orders o ON o.order_id = f.order_id
    GROUP BY o.symbol
),
last_px AS (
    SELECT DISTINCT ON (symbol) symbol, close_px
    FROM prices
    ORDER BY symbol, trade_date DESC
)
SELECT p.symbol, p.position, p.cash, l.close_px,
       p.cash + p.position * l.close_px AS profit
FROM pos p
LEFT JOIN last_px l ON l.symbol = p.symbol
ORDER BY p.symbol;
```
```out
| symbol | position | cash | close_px | profit |
| AAPL | 0 | 461.90 | 197.66 | 461.90 |
| GLD | 70 | -12931.10 | 184.89 | 11.20 |
| JPM | 125 | -25062.25 | NULL | NULL |
| MSFT | 50 | -20490.50 | 407.66 | -107.50 |
| NVDA | 0 | 185.70 | 135.95 | 185.70 |
| XOM | 20 | -1977.70 | 105.25 | 127.30 |
```

JPM has no price in this table, so its profit is `NULL`. That is the right answer. Replacing the missing price with 0 would show a loss of 25,000 dollars that does not exist.

## Realised and unrealised

People like to split the profit. **Realised** profit comes from shares that were bought and sold again, **unrealised** profit from shares still held. The split needs a rule for which shares were sold: first in, first out, or the average price. The total does not depend on that rule, which makes it a good check.

## VWAP as a yardstick

The volume-weighted average price of the market says what everybody paid on average. If you bought below it, you did well.

```sql run
SELECT symbol,
       ROUND(SUM(price * qty) / SUM(qty), 4) AS market_vwap,
       SUM(qty) AS volume
FROM ticks
WHERE traded_at >= '2026-01-05 09:30' AND traded_at < '2026-01-05 09:35'
GROUP BY symbol
ORDER BY symbol;
```
```out
| symbol | market_vwap | volume |
| AAPL | 190.5743 | 900 |
| MSFT | 412.1919 | 1330 |
```

Two warnings. Your own trades are in the market volume, so a very large order becomes its own yardstick. And the VWAP of the full day is known only after the close, so it can judge a trade but not trigger one.

## Profit per day

The profit of a day is the position from **last night** times today's price change, plus the result of today's trades measured against today's close, minus fees.

```sql run
WITH bars AS (
    SELECT symbol, trade_date, close_px,
           LAG(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) AS prev_close
    FROM prices
    WHERE symbol = 'MSFT'
),
trades AS (
    SELECT o.symbol, f.filled_at::date AS day,
           SUM(CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END) AS qty,
           SUM(CASE WHEN o.side = 'BUY' THEN -f.qty * f.price ELSE f.qty * f.price END) - SUM(COALESCE(f.fee, 0)) AS cash
    FROM fills f JOIN orders o ON o.order_id = f.order_id
    GROUP BY o.symbol, f.filled_at::date
),
d AS (
    SELECT b.trade_date, b.close_px, b.prev_close, COALESCE(t.qty, 0) AS qty, COALESCE(t.cash, 0) AS cash,
           SUM(COALESCE(t.qty, 0)) OVER (ORDER BY b.trade_date) AS position
    FROM bars b
    LEFT JOIN trades t ON t.symbol = b.symbol AND t.day = b.trade_date
)
SELECT trade_date, position,
       ROUND((position - qty) * COALESCE(close_px - prev_close, 0), 2) AS from_holding,
       ROUND(cash + qty * close_px, 2) AS from_trading
FROM d
WHERE trade_date <= '2026-01-13'
ORDER BY trade_date;
```
```out
| trade_date | position | from_holding | from_trading |
| 2026-01-05 | 50 | 0.00 | -83.00 |
| 2026-01-06 | 50 | -84.50 | 0.00 |
| 2026-01-07 | 50 | -77.00 | 0.00 |
| 2026-01-08 | 50 | 98.50 | 0.00 |
| 2026-01-09 | 50 | 28.00 | 0.00 |
| 2026-01-12 | 100 | -124.00 | -77.00 |
| 2026-01-13 | 100 | 396.00 | 0.00 |
```

`position - qty` is what you held before today's trades. Multiplying the new position by the whole day's move is the classic mistake: it gives today's purchases credit for the morning, when you did not own them.

> If you are asked to compute P&L in SQL, write `cash + position × price` first and say that you will use it as a check for the detailed version. That is how risk systems are tested too.

# Practice

## End of day positions
easy | 9 | positions, HAVING

Return the open positions per trader: `name`, `symbol`, `position`, the net filled quantity (buys minus sells). Leave out flat positions. Sort by `name`, then `symbol`.

### Question
Ben bought and sold the same number of AAPL shares, so AAPL does not show up for him. An order that never filled plays no role.

### Logic
1. Join fills with orders for side, symbol and trader, and with traders for the name.
2. Group by trader and symbol, and add up signed quantities.
3. Keep groups with a sum other than 0.

### Code
```sql
SELECT t.name, o.symbol,
       SUM(CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END) AS position
FROM fills f
JOIN orders o ON o.order_id = f.order_id
JOIN traders t ON t.trader_id = o.trader_id
GROUP BY t.trader_id, t.name, o.symbol
HAVING SUM(CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END) <> 0
ORDER BY t.name, o.symbol;
```
Use `fills`, not `orders`, for anything about positions. An order is a wish, a fill is a fact.

## Profit per symbol
medium | 13 | P&L, mark to market

For each traded symbol return `symbol`, `position` and `profit`: cash from sells minus cash for buys minus fees, plus the position valued at the **last close** in `prices`. A missing fee counts as 0. A flat position needs no price. If a price is needed and there is none, `profit` is `NULL`. Round `profit` to 2 decimals and sort by `symbol`.

### Question
A symbol that is flat but has no price row must still show its profit. Zero times unknown is unknown in SQL, so this case needs care.

### Logic
1. Per symbol compute the position and the cash after fees.
2. Find the last close per symbol.
3. Join with a left join, because some symbols have no price.
4. If the position is 0, the profit is the cash. Otherwise add position times close.

### Code
```sql
WITH pos AS (
    SELECT o.symbol,
           SUM(CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END) AS position,
           SUM(CASE WHEN o.side = 'BUY' THEN -f.qty * f.price ELSE f.qty * f.price END)
             - SUM(COALESCE(f.fee, 0)) AS cash
    FROM fills f
    JOIN orders o ON o.order_id = f.order_id
    GROUP BY o.symbol
)
SELECT p.symbol, p.position,
       ROUND(CASE WHEN p.position = 0 THEN p.cash ELSE p.cash + p.position * l.close_px END, 2) AS profit
FROM pos p
LEFT JOIN LATERAL (
    SELECT close_px FROM prices
    WHERE symbol = p.symbol
    ORDER BY trade_date DESC
    LIMIT 1
) l ON true
ORDER BY p.symbol;
```
Prices and fills in these tables are already adjusted for share splits. With raw prices, a position held over a split must be multiplied by its ratio, or the profit is nonsense.

## Our price against the market
medium | 12 | VWAP, execution

For every order with fills in a symbol that has ticks, compare its average price with the market's VWAP over the **same calendar day** in `ticks`. Return `order_id`, `side`, `avg_price`, `vwap` (both 4 decimals) and `better`: `true` if a buy was below or a sell above the VWAP. Sort by `order_id`. Only orders with ticks on the day of their fills appear.

### Question
Order 101 bought 60 at 190.40 and 40 at 190.50, on average 190.44. Compare that with the average price of all AAPL ticks of 5 January, weighted by quantity.

### Logic
1. Reduce the fills to one row per order: average price and day.
2. Reduce the ticks to one row per symbol and day: VWAP.
3. Join both on symbol and day. The inner join drops orders without ticks.
4. Compare, with the direction depending on the side.

### Code
```sql
WITH ours AS (
    SELECT o.order_id, o.symbol, o.side, MIN(f.filled_at)::date AS day,
           SUM(f.qty * f.price) / SUM(f.qty) AS avg_price
    FROM fills f
    JOIN orders o ON o.order_id = f.order_id
    GROUP BY o.order_id, o.symbol, o.side
),
market AS (
    SELECT symbol, traded_at::date AS day, SUM(qty * price) / SUM(qty) AS vwap
    FROM ticks
    GROUP BY symbol, traded_at::date
)
SELECT a.order_id, a.side, ROUND(a.avg_price, 4) AS avg_price, ROUND(m.vwap, 4) AS vwap,
       CASE WHEN a.side = 'BUY' THEN a.avg_price < m.vwap ELSE a.avg_price > m.vwap END AS better
FROM ours a
JOIN market m ON m.symbol = a.symbol AND m.day = a.day
ORDER BY a.order_id;
```
Compare the unrounded values. Two prices that differ in the fifth decimal are not equal.

## The profit nobody made
medium | 10 | daily P&L, debugging
kind: bug

This computes the daily profit from holding NVDA and GLD: the position times the change of the close. On days with a purchase the number is wrong. Click the line that causes it, then fix the query. Return `symbol`, `trade_date`, `held_pnl` (2 decimals), only for days with a non-zero position from the day before. Sort by both.

```sql buggy
WITH bars AS (
    SELECT symbol, trade_date, close_px,
           close_px - LAG(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) AS change
    FROM prices WHERE symbol IN ('NVDA', 'GLD')
),
flow AS (
    SELECT o.symbol, f.filled_at::date AS day,
           SUM(CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END) AS qty
    FROM fills f JOIN orders o ON o.order_id = f.order_id
    GROUP BY o.symbol, f.filled_at::date
),
held AS (
    SELECT b.symbol, b.trade_date, b.change,
           SUM(COALESCE(w.qty, 0)) OVER (PARTITION BY b.symbol ORDER BY b.trade_date
               ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS position  --!bug
    FROM bars b
    LEFT JOIN flow w ON w.symbol = b.symbol AND w.day = b.trade_date
)
SELECT symbol, trade_date, ROUND(position * change, 2) AS held_pnl
FROM held
WHERE position <> 0
ORDER BY symbol, trade_date;
```

### Question
Shares bought at 14:00 today: do they earn the move from last night's close to this evening?

### Logic
The change of the close belongs to shares that were held **overnight**. The frame includes the current row, so today's trades are already in the position. End the frame one row earlier. The first row then has no rows in its frame and gives `NULL`, which the filter removes.

What today's trades earn until the close is a separate number, as shown in the lesson.

### Code
```sql
WITH bars AS (
    SELECT symbol, trade_date, close_px,
           close_px - LAG(close_px) OVER (PARTITION BY symbol ORDER BY trade_date) AS change
    FROM prices WHERE symbol IN ('NVDA', 'GLD')
),
flow AS (
    SELECT o.symbol, f.filled_at::date AS day,
           SUM(CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END) AS qty
    FROM fills f JOIN orders o ON o.order_id = f.order_id
    GROUP BY o.symbol, f.filled_at::date
),
held AS (
    SELECT b.symbol, b.trade_date, b.change,
           SUM(COALESCE(w.qty, 0)) OVER (PARTITION BY b.symbol ORDER BY b.trade_date
               ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS position
    FROM bars b
    LEFT JOIN flow w ON w.symbol = b.symbol AND w.day = b.trade_date
)
SELECT symbol, trade_date, ROUND(position * change, 2) AS held_pnl
FROM held
WHERE position <> 0
ORDER BY symbol, trade_date;
```
This is the same bug as a missing `shift(1)` in pandas. The language changes, the mistake stays the same.

## Equity curve and worst fall
hard | 18 | equity, drawdown, interview

Start with 100,000 in cash. For every date in `prices`, compute the account value at the close: starting cash, plus all cash flows of fills up to and including that date (sells minus buys minus fees), plus every position valued at the last known close up to that date. Use only symbols that occur in `prices`, and ignore fills in others. Return `trade_date`, `equity` and `drawdown_pct` (percent below the highest equity so far, 2 decimals, zero or negative). Sort by `trade_date`.
```sql hidden
INSERT INTO prices VALUES ('AAPL', '2026-02-27', 188, 189, 187, 188.50, 100);
```

### Question
One row per trading date. Before the first trade the account holds 100,000. On a day without a price for a symbol, use its last close.

### Logic
1. Build the grid of dates and symbols.
2. For each cell add up shares and cash of all fills in that symbol up to that date.
3. For each cell find the last close on or before the date.
4. Add up over the symbols: cash plus shares times close. Add the 100,000 once per day, not once per symbol.
5. Compute the running maximum and the fall from it.

A cell without shares needs no price, so treat a missing product as 0 only when the shares are 0.

### Code
```sql
WITH trades AS (
    SELECT o.symbol, f.filled_at::date AS day,
           CASE WHEN o.side = 'BUY' THEN f.qty ELSE -f.qty END AS shares,
           CASE WHEN o.side = 'BUY' THEN -f.qty * f.price ELSE f.qty * f.price END - COALESCE(f.fee, 0) AS cash
    FROM fills f JOIN orders o ON o.order_id = f.order_id
),
grid AS (
    SELECT d.trade_date, s.symbol
    FROM (SELECT DISTINCT trade_date FROM prices) d
    CROSS JOIN (SELECT DISTINCT symbol FROM prices) s
),
cells AS (
    SELECT g.trade_date, g.symbol,
           (SELECT COALESCE(SUM(t.shares), 0) FROM trades t WHERE t.symbol = g.symbol AND t.day <= g.trade_date) AS shares,
           (SELECT COALESCE(SUM(t.cash), 0) FROM trades t WHERE t.symbol = g.symbol AND t.day <= g.trade_date) AS cash,
           (SELECT p.close_px FROM prices p WHERE p.symbol = g.symbol AND p.trade_date <= g.trade_date
            ORDER BY p.trade_date DESC LIMIT 1) AS close_px
    FROM grid g
),
daily AS (
    SELECT trade_date,
           100000 + SUM(cash + CASE WHEN shares = 0 THEN 0 ELSE shares * close_px END) AS equity
    FROM cells
    GROUP BY trade_date
)
SELECT trade_date, equity,
       ROUND(100 * (equity / GREATEST(100000, MAX(equity) OVER (ORDER BY trade_date)) - 1), 2) AS drawdown_pct
FROM daily
ORDER BY trade_date;
```
The starting capital counts as the first peak, so a loss on day one is a drawdown. For a large table, replace the two running sums by window functions over daily totals.
