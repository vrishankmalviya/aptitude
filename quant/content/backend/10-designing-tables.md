---
title: Designing tables
about: From a description in words to tables that stay right when things change
minutes: 30
lang: tsql
---

Somebody describes the desk to you in five sentences, and you have to turn them into tables. In this module you learn to do that: which tables there are, what points to what, which types to take, and which rules the database checks for you. Code can be rewritten in an afternoon. Tables with two years of orders in them stay, so an hour of thinking here saves weeks later.

| Word | In plain words |
|---|---|
| schema | the plan of a database: its tables, columns and rules |
| to normalise | to split tables until every fact is written down in one place only |
| one to many | one order has many fills, and every fill belongs to one order |
| many to many | a basket holds many symbols, and a symbol is in many baskets |
| `CHECK` | a rule with a condition. Rows that break it are refused |

## One fact in one place

This is the description: "Traders send orders. An order is for one symbol. Every symbol trades on one exchange." The first idea of many people is one wide table, like a spreadsheet:

```tsql setup
CREATE TABLE order_list (order_id INT PRIMARY KEY, trader VARCHAR(30), email VARCHAR(80), symbol VARCHAR(10), exchange VARCHAR(10), qty INT);
INSERT INTO order_list VALUES
  (1, 'Ben', 'ben@desk.example', 'AAPL', 'NASDAQ', 100),
  (2, 'Asha', 'asha@desk.example', 'AAPL', 'NASDAQ', 50),
  (3, 'Ben', 'ben@desk.example', 'GLD', 'ARCA', 20);
GO
```

```tsql run
SELECT * FROM order_list;
```
```out
| order_id | trader | email | symbol | exchange | qty |
| 1 | Ben | ben@desk.example | AAPL | NASDAQ | 100 |
| 2 | Asha | asha@desk.example | AAPL | NASDAQ | 50 |
| 3 | Ben | ben@desk.example | GLD | ARCA | 20 |
```

It works until something changes. Ben gets a new address, and somebody corrects it in the order that is open on the screen:

```tsql run
UPDATE order_list SET email = 'ben.k@desk.example' WHERE order_id = 1;

SELECT DISTINCT trader, email FROM order_list WHERE trader = 'Ben';
```
```out
| trader | email |
| Ben | ben.k@desk.example |
| Ben | ben@desk.example |
```

Now Ben has two addresses, and nobody can say which one is right. The table allowed it, because the same fact stood there twice. Two more things go wrong with such a table:

- Delete order 3, and with it goes the only place that knew where GLD trades.
- A new trader without orders cannot be stored at all. There is no row for them.

The way out is one question per column: **what is this a fact about?** The address is a fact about the trader, not about the order. The exchange is a fact about the symbol. Every "about what" becomes a table, and every fact moves to its table:

```tsql setup
CREATE TABLE traders (trader_id INT PRIMARY KEY, name VARCHAR(30) NOT NULL, email VARCHAR(80) NOT NULL UNIQUE);
CREATE TABLE instruments (symbol VARCHAR(10) PRIMARY KEY, exchange VARCHAR(10) NOT NULL);
CREATE TABLE orders (
    order_id  INT PRIMARY KEY,
    trader_id INT NOT NULL REFERENCES traders (trader_id),
    symbol    VARCHAR(10) NOT NULL REFERENCES instruments (symbol),
    qty       INT NOT NULL
);
INSERT INTO traders VALUES (2, 'Ben', 'ben@desk.example'), (3, 'Asha', 'asha@desk.example');
INSERT INTO instruments VALUES ('AAPL', 'NASDAQ'), ('GLD', 'ARCA');
INSERT INTO orders VALUES (1, 2, 'AAPL', 100), (2, 3, 'AAPL', 50), (3, 2, 'GLD', 20);
GO
```

```tsql
CREATE TABLE traders (trader_id INT PRIMARY KEY, name VARCHAR(30) NOT NULL, email VARCHAR(80) NOT NULL UNIQUE);
CREATE TABLE instruments (symbol VARCHAR(10) PRIMARY KEY, exchange VARCHAR(10) NOT NULL);
CREATE TABLE orders (
    order_id  INT PRIMARY KEY,
    trader_id INT NOT NULL REFERENCES traders (trader_id),
    symbol    VARCHAR(10) NOT NULL REFERENCES instruments (symbol),
    qty       INT NOT NULL
);
```

The wide list is still there whenever you want to see it. It is a question now, not a table:

```tsql run
UPDATE traders SET email = 'ben.k@desk.example' WHERE trader_id = 2;

SELECT o.order_id, t.name, t.email, o.symbol, i.exchange, o.qty
FROM orders AS o
JOIN traders AS t ON t.trader_id = o.trader_id
JOIN instruments AS i ON i.symbol = o.symbol
ORDER BY o.order_id;
```
```out
| order_id | name | email | symbol | exchange | qty |
| 1 | Ben | ben.k@desk.example | AAPL | NASDAQ | 100 |
| 2 | Asha | asha@desk.example | AAPL | NASDAQ | 50 |
| 3 | Ben | ben.k@desk.example | GLD | ARCA | 20 |
```

One `UPDATE` of one row, and both orders of Ben show the new address. Splitting tables like this is called **normalising**. The result has a name too, the third normal form. The rule behind it: every column depends on the key of its table, and on nothing else in that table.

## One to many, many to many

An order for 100 shares is often filled in pieces: 60 at one price, 40 a second later at another. So **one** order has **many** fills. People who have not seen this before add columns `fill1_qty`, `fill2_qty`, `fill3_qty`. Then the fourth fill has no place, and a sum over all fills needs every column by name.

The rule: the "many" side gets a table, and **its rows point back**. The foreign key always stands on the many side:

```tsql run
CREATE TABLE fills (
    fill_id  INT PRIMARY KEY,
    order_id INT NOT NULL REFERENCES orders (order_id),
    qty      INT NOT NULL,
    price    DECIMAL(12,4) NOT NULL
);
INSERT INTO fills VALUES (501, 1, 60, 187.20), (502, 1, 40, 187.25), (503, 3, 20, 214.10);

SELECT o.order_id, o.qty AS ordered, SUM(f.qty) AS filled, COUNT(f.fill_id) AS pieces
FROM orders AS o
LEFT JOIN fills AS f ON f.order_id = o.order_id
GROUP BY o.order_id, o.qty
ORDER BY o.order_id;
```
```out
| order_id | ordered | filled | pieces |
| 1 | 100 | 100 | 2 |
| 2 | 50 | NULL | 0 |
| 3 | 20 | 20 | 1 |
```

- Every fill says which order it belongs to. Ten fills are ten rows, and the query stays the same.
- Order 2 has no fill yet. Because of the `LEFT JOIN` it is in the list anyway, with `NULL` and 0.
- There is no column `filled` in `orders`. It can be added up from the fills at any time, so it would be the same fact in a second place.

Now a harder case. The desk trades **baskets**: a basket holds many symbols, and a symbol is in many baskets. Neither side can point to the other with one column. You need a table in the middle, one row per pair. If the pair itself has a fact, such as the weight, it has its place there:

```tsql run
CREATE TABLE baskets (basket_id INT PRIMARY KEY, name VARCHAR(30) NOT NULL UNIQUE);
CREATE TABLE basket_items (
    basket_id INT NOT NULL REFERENCES baskets (basket_id),
    symbol    VARCHAR(10) NOT NULL REFERENCES instruments (symbol),
    weight    DECIMAL(5,2) NOT NULL,
    PRIMARY KEY (basket_id, symbol)
);
INSERT INTO baskets VALUES (1, 'growth'), (2, 'calm');
INSERT INTO basket_items VALUES (1, 'AAPL', 100), (2, 'AAPL', 30), (2, 'GLD', 70);

SELECT b.name, i.symbol, i.weight
FROM baskets AS b JOIN basket_items AS i ON i.basket_id = b.basket_id
WHERE i.symbol = 'AAPL'
ORDER BY b.name;
```
```out
| name | symbol | weight |
| calm | AAPL | 30.00 |
| growth | AAPL | 100.00 |
```

The weight 30 belongs neither to AAPL nor to the basket `calm`. It belongs to "AAPL in calm". The primary key of two columns makes sure that this pair exists once.

How do you find out which kind it is? Read the sentence in both directions. "An order has many fills. A fill has one order": one to many. "A basket has many symbols. A symbol has many baskets": many to many.

## Types for money and time

A type is the first rule of a column. Two of them are chosen wrongly again and again. The first is `FLOAT` for money:

```tsql run
CREATE TABLE fees (fee_id INT PRIMARY KEY, as_float FLOAT NOT NULL, as_decimal DECIMAL(12,4) NOT NULL);
INSERT INTO fees VALUES (1, 0.10, 0.10), (2, 0.20, 0.20);

SELECT CASE WHEN SUM(as_float) = 0.30 THEN 'equal' ELSE 'not equal' END AS with_float,
       CASE WHEN SUM(as_decimal) = 0.30 THEN 'equal' ELSE 'not equal' END AS with_decimal
FROM fees;
```
```out
| with_float | with_decimal |
| not equal | equal |
```

`FLOAT` stores numbers in base two, and 0.10 has no exact form there, as one third has none in decimals. The error is tiny, but the comparison with the statement of the broker says "not equal". `DECIMAL(12,4)` stores exactly what you write: 12 digits in total, 4 of them behind the point. Whole cents in a `BIGINT` are exact too.

The second is time. Nine o'clock is not a moment, as long as nobody says where. And in the night when the clocks go back, half past one happens twice in New York. So store moments in **UTC**, the one clock without summer time, and turn them into local time only for the page:

```tsql run
CREATE TABLE notes (
    note_id    INT PRIMARY KEY,
    created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    trade_date DATE NOT NULL
);
INSERT INTO notes (note_id, trade_date) VALUES (1, '2026-03-10');

SELECT CASE WHEN ABS(DATEDIFF(SECOND, created_at, SYSUTCDATETIME())) < 60 THEN 'now, in UTC' END AS created_at, trade_date
FROM notes;
```
```out
| created_at | trade_date |
| now, in UTC | 2026-03-10 |
```

- `SYSUTCDATETIME()` is the current time in UTC, whatever the clock of the machine says. `GETDATE()` gives the local time of the server, and that changes when the server moves.
- `DEFAULT` fills the column in when the `INSERT` does not name it.
- A trading day is not a moment. It is a date on a calendar, so it is a `DATE` and has no zone.

| What | Take | Because |
|---|---|---|
| price, fee, cash | `DECIMAL(19,4)` | exact, and big enough |
| the currency of an amount | `CHAR(3)` next to it | 100 of what? |
| a moment | `DATETIME2(3)` in UTC | one clock for everybody |
| a trading day | `DATE` | it has no time |
| a symbol, an order number from outside | `VARCHAR` | `007` as a number becomes 7 |
| yes or no | `BIT` | nothing else fits in |

## Rules that keep nonsense out

Your Python code checks what comes in. But next to it there is an import at night, a script of a colleague and an old version that still runs. The database is the one door that everybody uses. So the rules that must **never** be broken belong there:

```tsql setup
DROP TABLE orders;
GO
CREATE TABLE orders (
    order_id    INT PRIMARY KEY,
    trader_id   INT NOT NULL REFERENCES traders (trader_id),
    symbol      VARCHAR(10) NOT NULL REFERENCES instruments (symbol),
    side        VARCHAR(4) NOT NULL CONSTRAINT ck_orders_side CHECK (side IN ('buy', 'sell')),
    qty         INT NOT NULL CONSTRAINT ck_orders_qty CHECK (qty > 0),
    kind        VARCHAR(6) NOT NULL CONSTRAINT ck_orders_kind CHECK (kind IN ('limit', 'market')),
    limit_price DECIMAL(12,4) NULL CONSTRAINT ck_orders_price CHECK (limit_price > 0),
    client_ref  VARCHAR(20) NOT NULL,
    CONSTRAINT uq_orders_ref UNIQUE (trader_id, client_ref)
);
GO
```

```tsql
CREATE TABLE orders (
    order_id    INT PRIMARY KEY,
    trader_id   INT NOT NULL REFERENCES traders (trader_id),
    symbol      VARCHAR(10) NOT NULL REFERENCES instruments (symbol),
    side        VARCHAR(4) NOT NULL CONSTRAINT ck_orders_side CHECK (side IN ('buy', 'sell')),
    qty         INT NOT NULL CONSTRAINT ck_orders_qty CHECK (qty > 0),
    kind        VARCHAR(6) NOT NULL CONSTRAINT ck_orders_kind CHECK (kind IN ('limit', 'market')),
    limit_price DECIMAL(12,4) NULL CONSTRAINT ck_orders_price CHECK (limit_price > 0),
    client_ref  VARCHAR(20) NOT NULL,
    CONSTRAINT uq_orders_ref UNIQUE (trader_id, client_ref)
);
```

```tsql run fails
INSERT INTO orders VALUES (1, 2, 'AAPL', 'buy', 100, 'limit', 187.50, 'b-1');
INSERT INTO orders VALUES (2, 2, 'AAPL', 'buy', -100, 'limit', 187.50, 'b-2');
```
```out
Msg 547, Level 16, State 1, Line 2
The INSERT statement conflicted with the CHECK constraint "ck_orders_qty". The conflict occurred in database "practice", table "dbo.orders", column 'qty'.
The statement has been terminated.
```

- `NOT NULL`: this fact is always known. Start with `NOT NULL` everywhere and allow `NULL` only where "not known" or "does not apply" means something.
- `CHECK (qty > 0)`: minus 100 is refused, and the error names the rule. That is why rules get names.
- `UNIQUE (trader_id, client_ref)`: the trader gives every order a reference. The same order sent twice is refused the second time.

One trap is worth an example. A limit order without a limit price is nonsense, and there is a rule `limit_price > 0`. Does it help?

```tsql run
INSERT INTO orders VALUES (3, 2, 'AAPL', 'buy', 100, 'limit', NULL, 'b-3');

SELECT order_id, kind, limit_price FROM orders;
```
```out
| order_id | kind | limit_price |
| 3 | limit | NULL |
```

It got in. `NULL > 0` is neither true nor false, it is unknown, and a **`CHECK` refuses only what is false**. A rule over two columns has to speak about `NULL` itself:

```tsql run fails
ALTER TABLE orders ADD CONSTRAINT ck_orders_limit CHECK (
    (kind = 'limit' AND limit_price IS NOT NULL) OR (kind = 'market' AND limit_price IS NULL)
);
INSERT INTO orders VALUES (3, 2, 'AAPL', 'buy', 100, 'limit', NULL, 'b-3');
```
```out
Msg 547, Level 16, State 1, Line 4
The INSERT statement conflicted with the CHECK constraint "ck_orders_limit". The conflict occurred in database "practice", table "dbo.orders".
The statement has been terminated.
```

Such a rule has no name for one column, so it stands on its own. It also refuses a market order that has a price, because one of the two must be a mistake.

## What was true on that day

Ben pays a fee of 0.0010 per dollar. From February on it is 0.0008. With one column `fee_rate` in `traders`, the `UPDATE` destroys the old rate. Then the report for January changes in March, and nobody can explain why.

If a fact changes over time and you need the old value, give it a table with a **valid from**:

```tsql setup
CREATE TABLE fee_rates (
    trader_id  INT NOT NULL REFERENCES traders (trader_id),
    valid_from DATE NOT NULL,
    rate       DECIMAL(9,6) NOT NULL,
    PRIMARY KEY (trader_id, valid_from)
);
INSERT INTO fee_rates VALUES (2, '2026-01-01', 0.0010), (2, '2026-02-01', 0.0008), (3, '2026-01-01', 0.0012);
GO
```

```tsql run
DECLARE @day DATE = '2026-01-20';

SELECT TOP (1) rate, valid_from
FROM fee_rates
WHERE trader_id = 2 AND valid_from <= @day
ORDER BY valid_from DESC;
```
```out
| rate | valid_from |
| 0.001000 | 2026-01-01 |
```

- A new rate is a new row. Nothing is overwritten.
- For a day, take the rows that had already begun, and of these the latest one. On 20 January the rate of February had not begun.
- There is no column `valid_to`. It would be the same fact as the `valid_from` of the next row, and one day the two would not fit together. Some teams add it anyway, because queries get shorter. Then both have to be written in one transaction.

The status of an order is the same kind of thing. A column `status` says where the order is now, a table `order_events` with one new row per change says how it got there. A trading system needs the second one, because sooner or later somebody asks when exactly an order was cancelled.

And one thing that looks like a fact in two places, but is not. When a fill is stored, its price is copied from the market into the row. The market price moves on, the price **of this fill** never changes again. A copy that is meant to stay as it was is a fact of its own.

**In an interview** you may hear: "Design the tables for a small trading system." Say the nouns first, then read each pair in both directions, then name the keys. Mention `DECIMAL`, UTC, and the constraints without being asked. A good last sentence: "Prices and fees change over time, so I keep a valid from instead of overwriting them."

# Practice

## Where does it belong
easy | 4 | normalise, columns
kind: match
part: One fact in one place
labels: traders | instruments | orders | fills

Four tables: `traders`, `instruments` (one row per symbol), `orders`, `fills`. Into which table does each of these columns go?

```pairs
the currency in which AAPL is traded => instruments | It is the same for every order in AAPL, so it is a fact about the symbol.
the phone number of Ben => traders | It is about the person. In `orders` it would be there once per order.
the limit price that Ben set at 10:04 => orders | Another order in the same symbol can have another limit.
the price at which 60 of the 100 shares were bought => fills | The other 40 may have another price, so it is a fact about this one piece.
the smallest step a price of GLD can move => instruments | It does not depend on who trades, or when.
the time when the order was sent => orders | One order is sent once.
```

### Question
Ask for each column: a fact about what? If the same value would be written down several times in a table, it is the wrong table.

### Logic
1. Facts about a person are the same for all their orders.
2. Facts about a symbol are the same for everybody who trades it.
3. What can differ between two orders in the same symbol belongs to the order.
4. What can differ between two pieces of the same order belongs to the fill.

### Code
A good test for a column: imagine it changes. How many rows would you have to touch? It should be one.

## The boss in every row
easy | 4 | normalise, update
kind: choice
part: One fact in one place

The table `orders` has the columns `order_id`, `trader_id`, `trader_desk`, `symbol` and `qty`. Every trader sits on one desk, and `trader_desk` was added "to save a join". On Monday Asha moves from the desk `equities` to `metals`. What is the problem?

```choices
+ The desk stands in many rows, and some may be missed | The same fact in many places can contradict itself. In `traders` it is one row.
- Text in an order table makes it too slow to read | A short text in a row costs next to nothing. The trouble is not speed.
- The foreign key to `traders` refuses the change | The key covers `trader_id` only. The database does not notice anything, and that is the bad part.
- `trader_desk` needs to be `UNIQUE` first | Then only one order per desk could exist.
```

### Question
What has to happen in `orders` when a person changes the desk? What if somebody does it only for half of the rows?

### Logic
1. The desk is a fact about the trader. It does not depend on the order.
2. In `orders` it is repeated for every order of Asha.
3. All of these rows must be changed together, and nothing forces anybody to do so.

### Code
There is a second question hiding here: should last month's orders say `equities`? If the desk **at the time of the order** matters, the copy is right, but it should be called `desk_at_order`, and no `UPDATE` may ever touch it.

## A table for the fills
medium | 7 | CREATE TABLE, foreign key
part: One to many, many to many

The table `orders` exists. Make a table `fills` for the pieces in which an order is filled:

- `fill_id`, a number, the primary key
- `order_id`, never empty, and only orders that exist
- `qty`, a whole number, never empty
- `price`, never empty, with 4 digits behind the point

After your code, some fills are stored: good ones, one for an order that does not exist, and one without a price.

```tsql setup
CREATE TABLE orders (order_id INT PRIMARY KEY, symbol VARCHAR(10) NOT NULL, qty INT NOT NULL);
INSERT INTO orders VALUES (1, 'AAPL', 100), (2, 'GLD', 20);
```
```tsql starter
CREATE TABLE fills (
    fill_id INT
);
```
```tsql verify
BEGIN TRY INSERT INTO dbo.fills (fill_id, order_id, qty, price) VALUES (501, 1, 60, 187.2055); SELECT 'stored' AS first_fill; END TRY BEGIN CATCH SELECT 'refused' AS first_fill; END CATCH;
BEGIN TRY INSERT INTO dbo.fills (fill_id, order_id, qty, price) VALUES (502, 1, 40, 187.25); SELECT 'stored' AS second_fill_of_the_same_order; END TRY BEGIN CATCH SELECT 'refused' AS second_fill_of_the_same_order; END CATCH;
BEGIN TRY INSERT INTO dbo.fills (fill_id, order_id, qty, price) VALUES (502, 2, 10, 214.1); SELECT 'stored' AS fill_502_twice; END TRY BEGIN CATCH SELECT 'refused' AS fill_502_twice; END CATCH;
BEGIN TRY INSERT INTO dbo.fills (fill_id, order_id, qty, price) VALUES (503, 99, 10, 214.1); SELECT 'stored' AS fill_for_order_99; END TRY BEGIN CATCH SELECT 'refused' AS fill_for_order_99; END CATCH;
BEGIN TRY INSERT INTO dbo.fills (fill_id, order_id, qty) VALUES (504, 2, 10); SELECT 'stored' AS fill_without_price; END TRY BEGIN CATCH SELECT 'refused' AS fill_without_price; END CATCH;
BEGIN TRY INSERT INTO dbo.fills (fill_id, qty, price) VALUES (505, 10, 214.1); SELECT 'stored' AS fill_without_order; END TRY BEGIN CATCH SELECT 'refused' AS fill_without_order; END CATCH;
BEGIN TRY INSERT INTO dbo.fills (fill_id, order_id, price) VALUES (506, 2, 214.1); SELECT 'stored' AS fill_without_qty; END TRY BEGIN CATCH SELECT 'refused' AS fill_without_qty; END CATCH;
SELECT fill_id, order_id, qty, CAST(price AS VARCHAR(20)) AS price FROM dbo.fills ORDER BY fill_id;
```

### Question
One order has many fills. On which side does the column stand that points to the other table?

### Logic
1. `fill_id INT PRIMARY KEY`.
2. `order_id INT NOT NULL REFERENCES orders (order_id)`. This is the foreign key, on the many side.
3. `order_id` must not be unique, because an order can have many fills.
4. A price is a `DECIMAL`, for example `DECIMAL(12,4)`. Money is never a `FLOAT`.

### Code
```tsql
CREATE TABLE fills (
    fill_id  INT PRIMARY KEY,
    order_id INT NOT NULL REFERENCES orders (order_id),
    qty      INT NOT NULL,
    price    DECIMAL(12,4) NOT NULL
);
```
`DECIMAL` alone means `DECIMAL(18,0)` in SQL Server: no digits behind the point. A price of 187.2055 is then stored as 187, without any error.

## Tables from four sentences
hard | 14 | schema, many to many
part: One to many, many to many

"The desk runs strategies. A strategy has a name, and no two have the same. A strategy may trade many symbols, and a symbol may be traded by many strategies. For each symbol in a strategy there is a maximum position, always more than zero."

Make the two missing tables. `instruments` exists.

- `strategies` with `strategy_id` and `name`
- `strategy_symbols` with `strategy_id`, `symbol` and `max_position` (a whole number)

Nothing may be empty, and the rules of the four sentences are checked by the database.

```tsql setup
CREATE TABLE instruments (symbol VARCHAR(10) PRIMARY KEY, exchange VARCHAR(10) NOT NULL);
INSERT INTO instruments VALUES ('AAPL', 'NASDAQ'), ('GLD', 'ARCA'), ('NVDA', 'NASDAQ');
```
```tsql starter
CREATE TABLE strategies (
    strategy_id INT PRIMARY KEY
);
```
```tsql verify
INSERT INTO dbo.strategies (strategy_id, name) VALUES (1, 'momentum'), (2, 'pairs');
BEGIN TRY INSERT INTO dbo.strategies (strategy_id, name) VALUES (3, 'pairs'); SELECT 'stored' AS second_strategy_called_pairs; END TRY BEGIN CATCH SELECT 'refused' AS second_strategy_called_pairs; END CATCH;
BEGIN TRY INSERT INTO dbo.strategies (strategy_id) VALUES (4); SELECT 'stored' AS strategy_without_a_name; END TRY BEGIN CATCH SELECT 'refused' AS strategy_without_a_name; END CATCH;
BEGIN TRY INSERT INTO dbo.strategies (strategy_id, name) VALUES (1, 'carry'); SELECT 'stored' AS strategy_1_twice; END TRY BEGIN CATCH SELECT 'refused' AS strategy_1_twice; END CATCH;
BEGIN TRY INSERT INTO dbo.strategy_symbols (strategy_id, symbol, max_position) VALUES (1, 'AAPL', 500); SELECT 'stored' AS momentum_aapl; END TRY BEGIN CATCH SELECT 'refused' AS momentum_aapl; END CATCH;
BEGIN TRY INSERT INTO dbo.strategy_symbols (strategy_id, symbol, max_position) VALUES (1, 'NVDA', 1); SELECT 'stored' AS momentum_nvda; END TRY BEGIN CATCH SELECT 'refused' AS momentum_nvda; END CATCH;
BEGIN TRY INSERT INTO dbo.strategy_symbols (strategy_id, symbol, max_position) VALUES (2, 'AAPL', 300); SELECT 'stored' AS pairs_aapl; END TRY BEGIN CATCH SELECT 'refused' AS pairs_aapl; END CATCH;
BEGIN TRY INSERT INTO dbo.strategy_symbols (strategy_id, symbol, max_position) VALUES (1, 'AAPL', 900); SELECT 'stored' AS momentum_aapl_again; END TRY BEGIN CATCH SELECT 'refused' AS momentum_aapl_again; END CATCH;
BEGIN TRY INSERT INTO dbo.strategy_symbols (strategy_id, symbol, max_position) VALUES (2, 'GLD', 0); SELECT 'stored' AS maximum_zero; END TRY BEGIN CATCH SELECT 'refused' AS maximum_zero; END CATCH;
BEGIN TRY INSERT INTO dbo.strategy_symbols (strategy_id, symbol) VALUES (2, 'GLD'); SELECT 'stored' AS no_maximum; END TRY BEGIN CATCH SELECT 'refused' AS no_maximum; END CATCH;
BEGIN TRY INSERT INTO dbo.strategy_symbols (strategy_id, symbol, max_position) VALUES (9, 'GLD', 100); SELECT 'stored' AS unknown_strategy; END TRY BEGIN CATCH SELECT 'refused' AS unknown_strategy; END CATCH;
BEGIN TRY INSERT INTO dbo.strategy_symbols (strategy_id, symbol, max_position) VALUES (2, 'XYZ', 100); SELECT 'stored' AS unknown_symbol; END TRY BEGIN CATCH SELECT 'refused' AS unknown_symbol; END CATCH;
SELECT strategy_id, symbol, max_position FROM dbo.strategy_symbols ORDER BY strategy_id, symbol;
```

### Question
Read the third sentence in both directions. Which table does that lead to, and what makes one of its rows unique? Whose fact is the maximum position?

### Logic
1. `strategies`: the number is the key, the name is `NOT NULL UNIQUE`.
2. Many to many, so `strategy_symbols` has one row per pair. Both columns are foreign keys.
3. `PRIMARY KEY (strategy_id, symbol)` allows each pair once. A primary key is never empty, so these two columns are covered.
4. `max_position` belongs to the pair: `NOT NULL` and `CHECK (max_position > 0)`.

### Code
```tsql
CREATE TABLE strategies (
    strategy_id INT PRIMARY KEY,
    name        VARCHAR(30) NOT NULL UNIQUE
);
CREATE TABLE strategy_symbols (
    strategy_id  INT NOT NULL REFERENCES strategies (strategy_id),
    symbol       VARCHAR(10) NOT NULL REFERENCES instruments (symbol),
    max_position INT NOT NULL CHECK (max_position > 0),
    PRIMARY KEY (strategy_id, symbol)
);
```
A common first try is `symbol VARCHAR(10) UNIQUE` or a primary key on `symbol` alone. Then `pairs` cannot trade AAPL, because `momentum` was there first.

## Pick the types
easy | 4 | types, money, time
kind: choice
part: Types for money and time

A colleague shows you the columns of a new table. Which of these choices are good? Pick every one that is right.

```choices
+ `cash DECIMAL(19,4)` with `currency CHAR(3)` next to it | Exact, and nobody has to guess what 100 means.
+ `sent_at DATETIME2(3)`, filled in with `SYSUTCDATETIME()` | One clock for everybody, down to the millisecond.
+ `trade_date DATE` for the trading day of an order | A day on the calendar has no time and no zone.
- `fee FLOAT`, because fees are small numbers | Size is not the point. 0.10 is not exact in a `FLOAT`, and sums of fees get compared.
- `sent_at VARCHAR(20)`, so that every format fits in | Then `10.3.2026` and `2026-03-10` both get in, and sorting or adding an hour is no longer possible.
- `external_id INT` for the order number of the broker | It is a name made of digits, not a number. `00417` loses its zeros, and tomorrow it has a letter.
```

### Question
For each column: can the type hold a value that makes no sense? Can it lose something on the way?

### Logic
1. Money has to be exact, so `DECIMAL` or whole cents.
2. A moment needs one clock, a day needs none.
3. Do you calculate with it? If not, it is a name and not a number.

### Code
`DATETIME2` does not store a zone. That the column is in UTC is an agreement, so write it into the name, for example `sent_at_utc`, or into the documentation. `DATETIMEOFFSET` stores the offset as well.

## The cent that is missing
medium | 6 | FLOAT, DECIMAL
kind: bug
part: Types for money and time

Every evening the desk compares its fees with the bill of the broker. The bill says 0.80, the table holds eight fees of 0.10, and the report says `different` almost every day. Click the line that causes it, then repair it.

```tsql buggy
CREATE TABLE fees (
    fee_id   INT PRIMARY KEY,
    order_id INT NOT NULL,
    amount   FLOAT NOT NULL,  --!bug
    paid_on  DATE NOT NULL
);
```
```tsql verify
INSERT INTO dbo.fees (fee_id, order_id, amount, paid_on) VALUES (1, 1, 0.10, '2026-03-10'), (2, 1, 0.10, '2026-03-10'), (3, 2, 0.10, '2026-03-10'), (4, 2, 0.10, '2026-03-10'), (5, 3, 0.10, '2026-03-10'), (6, 3, 0.10, '2026-03-10'), (7, 4, 0.10, '2026-03-10'), (8, 4, 0.10, '2026-03-10');
SELECT CASE WHEN SUM(amount) = 0.80 THEN 'the same' ELSE 'different' END AS compared_with_the_bill FROM dbo.fees;
INSERT INTO dbo.fees (fee_id, order_id, amount, paid_on) VALUES (9, 5, 0.0125, '2026-03-11');
SELECT CASE WHEN amount = 0.0125 THEN 'exact' ELSE 'changed' END AS fee_of_0_0125 FROM dbo.fees WHERE fee_id = 9;
BEGIN TRY INSERT INTO dbo.fees (fee_id, order_id, paid_on) VALUES (10, 5, '2026-03-11'); SELECT 'stored' AS fee_without_amount; END TRY BEGIN CATCH SELECT 'refused' AS fee_without_amount; END CATCH;
```

### Question
Eight times ten cents is eighty cents. Which column cannot store ten cents exactly?

### Logic
1. The comparison is right, and all the rows are there.
2. `FLOAT` works in base two. 0.10 is stored as a number very close to it, and the errors add up.
3. Take a `DECIMAL` with enough digits behind the point. Fees can be smaller than a cent, so four digits are better than two.

### Code
```tsql
CREATE TABLE fees (
    fee_id   INT PRIMARY KEY,
    order_id INT NOT NULL,
    amount   DECIMAL(19,4) NOT NULL,
    paid_on  DATE NOT NULL
);
```
`FLOAT` is fine for a volatility or a score from a model, where nobody expects the last digit to be right. Never compare two of them with `=`.

## Nonsense stays outside
medium | 8 | CHECK, UNIQUE
part: Rules that keep nonsense out

The table `price_alerts` takes everything it is given. Add three rules to it, with the names shown:

- `ck_alerts_direction`: `direction` is `above` or `below`
- `ck_alerts_price`: `price` is more than zero
- `uq_alerts`: the same user cannot have the same alert (symbol, direction and price) twice

```tsql setup
CREATE TABLE price_alerts (alert_id INT PRIMARY KEY, user_id INT NOT NULL, symbol VARCHAR(10) NOT NULL, direction VARCHAR(5) NOT NULL, price DECIMAL(12,4) NOT NULL);
INSERT INTO price_alerts VALUES (55, 1, 'AAPL', 'above', 200), (56, 2, 'MSFT', 'below', 400);
```
```tsql starter
ALTER TABLE price_alerts ADD CONSTRAINT ck_alerts_direction CHECK (1 = 1);
```
```tsql verify
BEGIN TRY INSERT INTO dbo.price_alerts VALUES (60, 2, 'AAPL', 'above', 200); SELECT 'stored' AS same_alert_other_user; END TRY BEGIN CATCH SELECT 'refused' AS same_alert_other_user; END CATCH;
BEGIN TRY INSERT INTO dbo.price_alerts VALUES (61, 1, 'AAPL', 'below', 200); SELECT 'stored' AS other_direction; END TRY BEGIN CATCH SELECT 'refused' AS other_direction; END CATCH;
BEGIN TRY INSERT INTO dbo.price_alerts VALUES (62, 1, 'AAPL', 'above', 210); SELECT 'stored' AS other_price; END TRY BEGIN CATCH SELECT 'refused' AS other_price; END CATCH;
BEGIN TRY INSERT INTO dbo.price_alerts VALUES (67, 1, 'NVDA', 'above', 200); SELECT 'stored' AS other_symbol; END TRY BEGIN CATCH SELECT 'refused' AS other_symbol; END CATCH;
BEGIN TRY INSERT INTO dbo.price_alerts VALUES (63, 1, 'AAPL', 'above', 200); SELECT 'stored' AS same_alert_again; END TRY BEGIN CATCH SELECT 'refused' AS same_alert_again; END CATCH;
BEGIN TRY INSERT INTO dbo.price_alerts VALUES (64, 1, 'GLD', 'up', 180); SELECT 'stored' AS direction_up; END TRY BEGIN CATCH SELECT 'refused' AS direction_up; END CATCH;
BEGIN TRY INSERT INTO dbo.price_alerts VALUES (65, 1, 'GLD', 'below', 0); SELECT 'stored' AS price_zero; END TRY BEGIN CATCH SELECT 'refused' AS price_zero; END CATCH;
BEGIN TRY INSERT INTO dbo.price_alerts VALUES (66, 1, 'GLD', 'below', 0.0001); SELECT 'stored' AS smallest_price; END TRY BEGIN CATCH SELECT 'refused' AS smallest_price; END CATCH;
SELECT alert_id FROM dbo.price_alerts ORDER BY alert_id;
```

### Question
Which of the three rules look at one row alone, and which one has to look at all the other rows?

### Logic
1. A rule about one row is a `CHECK`: `CHECK (direction IN ('above', 'below'))`.
2. The price: `CHECK (price > 0)`. Zero is not allowed.
3. A rule that compares rows is `UNIQUE`, here over four columns: the user, the symbol, the direction and the price.
4. All of them are added with `ALTER TABLE price_alerts ADD CONSTRAINT name ...`.

### Code
```tsql
ALTER TABLE price_alerts ADD CONSTRAINT ck_alerts_direction CHECK (direction IN ('above', 'below'));
ALTER TABLE price_alerts ADD CONSTRAINT ck_alerts_price CHECK (price > 0);
ALTER TABLE price_alerts ADD CONSTRAINT uq_alerts UNIQUE (user_id, symbol, direction, price);
```
Without `user_id` in the `UNIQUE`, Ben could not have the alert that Mia already has. If old rows break a new rule, SQL Server refuses the `ALTER TABLE`, and you learn about the bad rows today.

## A stop without a price
hard | 9 | CHECK, NULL
part: Rules that keep nonsense out

An order has a `kind` and a `stop_price`. A `stop` order needs a stop price above zero. A `market` order must not have one. The rule that is there now does not do its work: a stop order without a price gets through. Replace `ck_orders_stop` by a rule that does.

```tsql setup
CREATE TABLE orders (order_id INT PRIMARY KEY, kind VARCHAR(6) NOT NULL CHECK (kind IN ('stop', 'market')), stop_price DECIMAL(12,4) NULL,
  CONSTRAINT ck_orders_stop CHECK (kind = 'market' OR stop_price > 0));
INSERT INTO orders VALUES (1, 'stop', 180), (2, 'market', NULL);
```
```tsql starter
ALTER TABLE orders DROP CONSTRAINT ck_orders_stop;
```
```tsql verify
BEGIN TRY INSERT INTO dbo.orders VALUES (3, 'stop', 175.5); SELECT 'stored' AS stop_with_price; END TRY BEGIN CATCH SELECT 'refused' AS stop_with_price; END CATCH;
BEGIN TRY INSERT INTO dbo.orders VALUES (4, 'market', NULL); SELECT 'stored' AS market_without_price; END TRY BEGIN CATCH SELECT 'refused' AS market_without_price; END CATCH;
BEGIN TRY INSERT INTO dbo.orders VALUES (5, 'stop', NULL); SELECT 'stored' AS stop_without_price; END TRY BEGIN CATCH SELECT 'refused' AS stop_without_price; END CATCH;
BEGIN TRY INSERT INTO dbo.orders VALUES (6, 'stop', 0); SELECT 'stored' AS stop_with_price_zero; END TRY BEGIN CATCH SELECT 'refused' AS stop_with_price_zero; END CATCH;
BEGIN TRY INSERT INTO dbo.orders VALUES (7, 'market', 180); SELECT 'stored' AS market_with_price; END TRY BEGIN CATCH SELECT 'refused' AS market_with_price; END CATCH;
SELECT order_id, kind, stop_price FROM dbo.orders ORDER BY order_id;
```

### Question
What is `NULL > 0`? And what does a `CHECK` do with an answer that is neither true nor false?

### Logic
1. For a stop order without a price the old rule asks `false OR unknown`. That is unknown, and a `CHECK` refuses only `false`.
2. Write down the two allowed cases. Stop: `stop_price IS NOT NULL AND stop_price > 0`. Market: `stop_price IS NULL`.
3. Join them with `OR`, each in brackets together with its `kind`.
4. Drop the old rule first, then add the new one with the same name.

### Code
```tsql
ALTER TABLE orders DROP CONSTRAINT ck_orders_stop;
ALTER TABLE orders ADD CONSTRAINT ck_orders_stop CHECK (
    (kind = 'stop' AND stop_price IS NOT NULL AND stop_price > 0)
    OR (kind = 'market' AND stop_price IS NULL)
);
```
`WHERE` treats unknown the other way round: it keeps only what is **true**. So the same condition lets a row into the table and does not find it afterwards.

## The fee on that day
hard | 11 | history, valid from
part: What was true on that day

Work out the fee of every fill. The table `fee_rates` holds the rates, and a rate holds from `valid_from` until the next one begins. Show `fill_id` and `fee`, which is `qty * price * rate` with the rate that held on `trade_date`. If there was no rate yet on that day, `fee` is `NULL`. Round the fee to 2 digits: `CAST(... AS DECIMAL(12,2))`. Sort by `fill_id`.

```tsql setup
CREATE TABLE fills (fill_id INT PRIMARY KEY, trader_id INT NOT NULL, trade_date DATE NOT NULL, qty INT NOT NULL, price DECIMAL(12,4) NOT NULL);
CREATE TABLE fee_rates (trader_id INT NOT NULL, valid_from DATE NOT NULL, rate DECIMAL(9,6) NOT NULL, PRIMARY KEY (trader_id, valid_from));
INSERT INTO fills VALUES (501, 2, '2026-01-20', 100, 200), (502, 2, '2026-02-01', 100, 200), (503, 2, '2026-03-15', 100, 200), (504, 3, '2026-02-10', 50, 100), (505, 3, '2025-12-30', 50, 100);
INSERT INTO fee_rates VALUES (2, '2026-01-01', 0.0010), (2, '2026-02-01', 0.0008), (3, '2026-01-01', 0.0012), (3, '2026-03-01', 0.0020);
```

### Question
For one fill: which rates had already begun on its day, and which of these is the last one? How do you ask this once per fill?

### Logic
1. `OUTER APPLY (...)` runs a small query for every row of `fills` and keeps the fill even if the small query finds nothing. A subquery in the `SELECT` works too.
2. Inside: the same trader, and `valid_from <= trade_date`. A rate that begins on the day itself already counts.
3. `TOP (1) ... ORDER BY valid_from DESC` takes the latest of them.
4. `NULL` times a number is `NULL`, so a fill without a rate needs no special case.

### Code
```tsql
SELECT f.fill_id, CAST(f.qty * f.price * r.rate AS DECIMAL(12,2)) AS fee
FROM fills AS f
OUTER APPLY (
    SELECT TOP (1) rate
    FROM fee_rates
    WHERE trader_id = f.trader_id AND valid_from <= f.trade_date
    ORDER BY valid_from DESC
) AS r
ORDER BY f.fill_id;
```
With an inner `JOIN`, fill 505 disappears from the report. A fee that is missing and visible is a question somebody asks. A row that is not there is a question nobody asks.

## The report that changes
medium | 4 | history, corrections
kind: choice
part: What was true on that day

In `positions` there is one row per symbol with the quantity. Every fill updates it. On Friday the desk wants to know the position of last Tuesday evening. What would have made this possible?

```choices
+ Keep every fill with its time, and add up the ones until Tuesday | The changes are the facts. Any state of any day can be worked out from them.
- Make a backup of the whole database every night | It works in an emergency, but to answer one question you restore a copy, and Tuesday at noon is still lost.
- Add a column `changed_at` to `positions` | It says when the last change was. The value before the change is gone all the same.
- Put a `CHECK` on the quantity so that it stays right | A rule keeps nonsense out. It does not remember anything.
```

### Question
What does an `UPDATE` do to the value that was there before?

### Logic
1. An `UPDATE` replaces. What it replaced is gone, whatever other columns you add.
2. A new row per change keeps everything.
3. The current position is then a sum over the fills. If that gets slow, `positions` may exist as well, as a result that can be worked out again at any time.

### Code
A wrong fill is not changed or deleted either. It gets a second row that cancels it, as in bookkeeping. Then the report of Tuesday stays what it was on Tuesday, and the correction is visible.
