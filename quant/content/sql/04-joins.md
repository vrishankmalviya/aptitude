---
title: Joins
about: Bring tables together without losing rows or inventing them
minutes: 35
tables: orders, fills, traders, instruments
---
An order knows the number of its trader, not the name. The name is in another table. A join puts the two side by side, and most wrong reports in the world are a join that drops rows or doubles them.

## The inner join

```sql run
SELECT o.order_id, t.name, o.symbol, o.qty
FROM orders o
JOIN traders t ON t.trader_id = o.trader_id
WHERE o.order_id <= 104
ORDER BY o.order_id;
```
```out
| order_id | name | symbol | qty |
| 101 | Ben | AAPL | 100 |
| 102 | Chen | MSFT | 50 |
| 103 | Ben | XOM | 300 |
| 104 | Eli | GLD | 80 |
```

`o` and `t` are short names for the tables. Put them in front of every column once two tables are involved. It costs one letter and nobody has to guess.

A join looks at every **pair** of rows and keeps those for which the condition is true. Remember that sentence, because it explains every surprise on this page.

## One row can become several

Order 101 has two fills, so it appears twice:

```sql run
SELECT o.order_id, o.qty AS ordered, f.fill_id, f.qty AS filled
FROM orders o
JOIN fills f ON f.order_id = o.order_id
WHERE o.order_id IN (101, 102)
ORDER BY f.fill_id;
```
```out
| order_id | ordered | fill_id | filled |
| 101 | 100 | 501 | 60 |
| 101 | 100 | 502 | 40 |
| 102 | 50 | 503 | 50 |
```

The ordered quantity of 100 now stands in two rows. Sum it up and you get 200. When a total from the "one" side is needed next to details from the "many" side, aggregate the details **first** and join afterwards.

## The left join keeps everybody

An inner join drops orders without a fill. A left join keeps every row of the left table and fills the missing side with `NULL`.

```sql run
SELECT o.order_id, o.status, f.fill_id, f.qty
FROM orders o
LEFT JOIN fills f ON f.order_id = o.order_id
WHERE o.order_id IN (103, 105, 111)
ORDER BY o.order_id;
```
```out
| order_id | status | fill_id | qty |
| 103 | PARTIAL | 504 | 120 |
| 105 | CANCELLED | NULL | NULL |
| 111 | NEW | NULL | NULL |
```

| Join | Keeps |
|---|---|
| `JOIN` | pairs that match |
| `LEFT JOIN` | all rows on the left, matched or not |
| `FULL JOIN` | all rows of both sides |
| `CROSS JOIN` | every combination, no condition |

`RIGHT JOIN` exists, but almost everybody swaps the tables and writes `LEFT JOIN`.

## A condition in the wrong place

In a left join, `ON` decides **what counts as a match** and `WHERE` decides **which rows stay**. A `WHERE` on the right table removes the rows without a match, because `NULL` never passes. The left join has become an inner join.

```sql run
SELECT t.name, COUNT(o.order_id) AS big_orders
FROM traders t
LEFT JOIN orders o ON o.trader_id = t.trader_id AND o.qty >= 100
GROUP BY t.name
ORDER BY t.name;
```
```out
| name | big_orders |
| Asha | 1 |
| Ben | 2 |
| Chen | 1 |
| Dina | 0 |
| Eli | 0 |
| Farah | 0 |
| Gus | 0 |
```

With `WHERE o.qty >= 100` in place of the `AND`, four traders would be missing from this list. Note `COUNT(o.order_id)`: `COUNT(*)` would count the empty row and show 1 for everyone without orders.

## Find what is missing

Which orders never got a fill? Join to the left and keep the rows where nothing was found, or ask with `NOT EXISTS`. Both are called an anti join.

```sql run
SELECT o.order_id, o.symbol, o.status
FROM orders o
WHERE NOT EXISTS (SELECT 1 FROM fills f WHERE f.order_id = o.order_id)
ORDER BY o.order_id;
```
```out
| order_id | symbol | status |
| 105 | MSFT | CANCELLED |
| 111 | NVDA | NEW |
| 116 | XOM | CANCELLED |
```

## A table joined to itself

`traders` stores the number of each manager, and managers are traders too. Give the table two names and treat it as two tables.

```sql run
SELECT t.name AS trader, m.name AS manager
FROM traders t
LEFT JOIN traders m ON m.trader_id = t.manager_id
ORDER BY t.trader_id;
```
```out
| trader | manager |
| Asha | NULL |
| Ben | Asha |
| Chen | Asha |
| Dina | NULL |
| Eli | Dina |
| Farah | Ben |
| Gus | Dina |
```

## Conditions other than equal

A join condition can be anything. This one pairs each sell with every earlier buy by the same trader in the same symbol:

```sql run
SELECT s.order_id AS sell, b.order_id AS buy, s.symbol
FROM orders s
JOIN orders b ON b.trader_id = s.trader_id AND b.symbol = s.symbol
             AND b.side = 'BUY' AND b.placed_at < s.placed_at
WHERE s.side = 'SELL' AND s.symbol = 'MSFT'
ORDER BY sell, buy;
```
```out
| sell | buy | symbol |
| 105 | 102 | MSFT |
| 118 | 102 | MSFT |
| 118 | 113 | MSFT |
```

> Asked for the difference between `ON` and `WHERE`, most people say "there is none". For an inner join that is right. For a left join it is the difference between a complete report and a wrong one.

# Practice

## Fills with names
easy | 6 | inner join

Return one row per fill with `fill_id`, `trader` (the name), `symbol`, `side` and `notional` (fill quantity times fill price). Sort by `fill_id`.

### Question
A fill knows its order. The order knows the symbol, the side and the trader's number. The name is in a third table.

### Logic
1. Start with `fills`, because you want one row per fill.
2. Join `orders` on the order id. Every fill has exactly one order, so no rows are added.
3. Join `traders` on the trader id.
4. Multiply quantity and price of the **fill**. The order has a `qty` too, so the prefix matters.

### Code
```sql
SELECT f.fill_id, t.name AS trader, o.symbol, o.side, f.qty * f.price AS notional
FROM fills f
JOIN orders o ON o.order_id = f.order_id
JOIN traders t ON t.trader_id = o.trader_id
ORDER BY f.fill_id;
```
Start from the table whose rows you want to count in the end. Everything else is added to it.

## Traders without an order
easy | 7 | anti join

Return `trader_id` and `name` of all traders who have not placed any order. Sort by `trader_id`.

### Question
A new hire or a manager may have no order at all. You are looking for rows that have **no** partner in the other table.

### Logic
For each trader, ask whether an order with that trader's number exists. Keep the trader if none does.

### Code
```sql
SELECT t.trader_id, t.name
FROM traders t
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.trader_id = t.trader_id)
ORDER BY t.trader_id;
```
```sql alt
SELECT t.trader_id, t.name
FROM traders t
LEFT JOIN orders o ON o.trader_id = t.trader_id
WHERE o.order_id IS NULL
ORDER BY t.trader_id;
```
In the second version, test a column of the right table that can never be `NULL` in a real row, such as its key.

## How much of each order was filled
medium | 9 | left join, aggregates

Return every order with `order_id`, `qty`, `filled` (total of its fills, 0 if none) and `open_qty` (what is still missing). Sort by `order_id`.

### Question
Order 103 asked for 300 and got 120, so 180 are open. Order 105 got nothing. It must appear with 0 and 20.

### Logic
1. Start with `orders` and keep all of them: a left join.
2. Several fills per order make several rows, so group by order.
3. The sum over no fills is `NULL`. Turn it into 0.
4. Open is ordered minus filled. Use the repaired sum there as well.

### Code
```sql
SELECT o.order_id, o.qty,
       COALESCE(SUM(f.qty), 0) AS filled,
       o.qty - COALESCE(SUM(f.qty), 0) AS open_qty
FROM orders o
LEFT JOIN fills f ON f.order_id = o.order_id
GROUP BY o.order_id, o.qty
ORDER BY o.order_id;
```
`o.qty` is in `GROUP BY` and not in a `SUM`. Summing it would count it once per fill.

## The report that loses people
medium | 9 | left join, debugging
kind: bug

The report should list **every** trader with the number of their filled orders, 0 included. Traders without a filled order are missing. Click the line that causes it, then fix the query.

```sql buggy
SELECT t.name, COUNT(o.order_id) AS filled_orders
FROM traders t
LEFT JOIN orders o ON o.trader_id = t.trader_id
WHERE o.status = 'FILLED'  --!bug
GROUP BY t.name
ORDER BY t.name;
```

### Question
The left join keeps all traders at first. At which step do some of them disappear?

### Logic
For a trader without orders, `o.status` is `NULL`. `NULL = 'FILLED'` is not true, so `WHERE` throws the row away. The status describes which orders **count as a match**, so it belongs into the `ON` part.

### Code
```sql
SELECT t.name, COUNT(o.order_id) AS filled_orders
FROM traders t
LEFT JOIN orders o ON o.trader_id = t.trader_id AND o.status = 'FILLED'
GROUP BY t.name
ORDER BY t.name;
```
Rule of thumb: after a `LEFT JOIN`, a column of the right table in `WHERE` is a mistake, unless the test is `IS NULL`.

## Two levels up
medium | 9 | self join

Return `trader`, `manager` and `head` for every trader, where `head` is the manager's manager. Use `NULL` where there is none. Sort by `trader`.

### Question
In the visible data Farah reports to Ben, and Ben reports to Asha. So Farah's row shows Ben and Asha. Asha's row shows two empty cells.

### Logic
1. You need the table three times: for the trader, the manager and the head.
2. Join the manager through the trader's `manager_id`.
3. Join the head through the **manager's** `manager_id`.
4. Use left joins both times, otherwise people at the top vanish.

### Code
```sql
SELECT t.name AS trader, m.name AS manager, h.name AS head
FROM traders t
LEFT JOIN traders m ON m.trader_id = t.manager_id
LEFT JOIN traders h ON h.trader_id = m.manager_id
ORDER BY t.name;
```
For any number of levels you need a recursive query, which has its own module.

## Fill ratio without double counting
hard | 14 | fan-out, interview

For every trader who placed at least one order, return `name`, `ordered` (total quantity of all their orders), `filled` (total quantity of all their fills) and `ratio` (filled divided by ordered, 3 decimals). Sort by `name`.
```sql hidden
INSERT INTO orders VALUES (301, 8, 'AAPL', 'BUY', 10, 180, 'NEW', '2026-03-20 10:00:00');
```

### Question
An order with three fills must count its own quantity once, not three times. In the visible data Ben's orders add up to 580 shares, and his fills to 380.

### Logic
Joining orders with fills and summing both columns is the trap: the order quantity repeats for each fill.

1. First reduce the fills to one row per order with the filled total. Now both sides have one row per order.
2. Join this to the orders with a left join, because some orders have no fill.
3. Join the traders for the name.
4. Group by trader and add up both columns. Missing totals count as 0.
5. Multiply by 1.0 before dividing.

### Code
```sql
SELECT t.name,
       SUM(o.qty) AS ordered,
       COALESCE(SUM(x.filled), 0) AS filled,
       ROUND(1.0 * COALESCE(SUM(x.filled), 0) / SUM(o.qty), 3) AS ratio
FROM traders t
JOIN orders o ON o.trader_id = t.trader_id
LEFT JOIN (SELECT order_id, SUM(qty) AS filled
           FROM fills
           GROUP BY order_id) x ON x.order_id = o.order_id
GROUP BY t.name
ORDER BY t.name;
```
This pattern is called "aggregate, then join". `SUM(DISTINCT o.qty)` looks like a shortcut, but it merges two different orders of the same size.
