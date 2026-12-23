---
title: Changing data safely
about: Insert, update and delete, and transactions that never leave half a trade behind
minutes: 35
tables: accounts, orders, fills, prices, fx_rates, traders
---
Reading the wrong rows gives a wrong report. Writing the wrong rows gives a wrong database. This module is about changing data so that it stays right, also when the program dies in the middle.

Every example starts with fresh tables, so you can break things.

## Insert, update, delete

`RETURNING` shows the rows a statement touched. Use it instead of hoping.

```sql run
INSERT INTO accounts (account_id, owner, cash) VALUES (4, 'Dina', 500);

UPDATE accounts SET cash = cash + 100 WHERE owner = 'Ben' RETURNING owner, cash;

DELETE FROM accounts WHERE cash < 100 RETURNING owner, cash;
```
```out
INSERT 1
| owner | cash |
| Ben | 350.00 |
| owner | cash |
| Chen | 75.50 |
```

An `UPDATE` or `DELETE` without `WHERE` changes **every** row, and the database does not ask. Before you change anything by hand, run a `SELECT` with the same `WHERE` and look at the rows.

## Update from another table

```sql run
UPDATE orders o
SET limit_price = p.close_px
FROM prices p
WHERE p.symbol = o.symbol AND p.trade_date = '2026-01-07' AND o.status = 'NEW'
RETURNING o.order_id, o.symbol, o.limit_price;
```
```out
| order_id | symbol | limit_price |
| 111 | NVDA | 127.39 |
```

The joined table must give **one** row per target row. With two matches the database picks one and does not say which.

## Rules the database keeps for you

A constraint is a rule that no program can break, not even yours on a bad day.

```sql run fails
CREATE TABLE limits (
    trader_id  integer PRIMARY KEY REFERENCES traders (trader_id),
    max_notional numeric(14,2) NOT NULL CHECK (max_notional > 0),
    currency   char(3) NOT NULL DEFAULT 'USD'
);
INSERT INTO limits (trader_id, max_notional) VALUES (2, 1000000);
INSERT INTO limits (trader_id, max_notional) VALUES (99, 50000);
```
```out
CREATE TABLE
INSERT 1
ERROR: insert or update on table "limits" violates foreign key constraint "limits_trader_id_fkey"
DETAIL: Key (trader_id)=(99) is not present in table "traders".
```

Trader 99 does not exist, so the last row is refused. A key says "only once", a foreign key says "must exist over there", `NOT NULL` says "must be known" and `CHECK` says anything else about the row.

## Transactions: all or nothing

Moving cash takes two updates. If the program stops after the first, the money is gone. A transaction ties them together: other sessions see both changes or none.

```sql run fails
BEGIN;
UPDATE accounts SET cash = cash + 300 WHERE owner = 'Asha';
UPDATE accounts SET cash = cash - 300 WHERE owner = 'Ben';
COMMIT;
```
```out
BEGIN
UPDATE 1
ERROR: new row for relation "accounts" violates check constraint "ck_accounts"
DETAIL: Failing row contains (2, Ben, -50.00).
ROLLBACK
```

Ben has 250, and `accounts` has a check that cash may not go below zero. The second update fails, and with it the whole transaction. The database answers the `COMMIT` with `ROLLBACK`. Asha did not keep the 300:

```sql run
SELECT owner, cash FROM accounts ORDER BY owner;
```
```out
| owner | cash |
| Asha | 1000.00 |
| Ben | 250.00 |
| Chen | 75.50 |
```

The letters ACID stand for four promises: **atomic** (all or nothing), **consistent** (rules hold), **isolated** (transactions do not see each other half done), **durable** (after `COMMIT` it survives a crash).

## Insert or update

A price file arrives twice, or a corrected one arrives later. `ON CONFLICT` turns the second insert into an update.

```sql run
INSERT INTO prices (symbol, trade_date, open_px, high_px, low_px, close_px, volume)
VALUES ('AAPL', '2026-01-05', 189.99, 190.22, 188.53, 188.70, 59754),
       ('AAPL', '2026-02-09', 197.00, 198.10, 196.50, 197.90, 40100)
ON CONFLICT (symbol, trade_date) DO UPDATE
SET close_px = EXCLUDED.close_px, volume = EXCLUDED.volume
RETURNING symbol, trade_date, close_px;
```
```out
| symbol | trade_date | close_px |
| AAPL | 2026-01-05 | 188.70 |
| AAPL | 2026-02-09 | 197.90 |
```

`EXCLUDED` is the row that could not be inserted. Running this statement once or ten times leaves the same table. That property is called **idempotent**, and every job that loads data should have it, because every job is restarted some day.

## Two people at once

Two sessions read a balance of 100, both take 80, both write 20. 160 left the account. The cure is to let the database do the arithmetic and check in one statement:

```sql run
UPDATE accounts SET cash = cash - 80 WHERE account_id = 3 AND cash >= 80 RETURNING cash;
UPDATE accounts SET cash = cash - 80 WHERE account_id = 1 AND cash >= 80 RETURNING cash;
```
```out
| cash |
(no rows)
| cash |
| 920.00 |
```

The first returned no row: not enough cash, nothing changed. If you must read first and decide in your program, lock the row with `SELECT ... FOR UPDATE` inside a transaction.

> "What happens if the job crashes halfway and runs again?" is the question behind most reliability interviews. Good answers contain three words: transaction, unique key, idempotent.

# Practice

## Move the money
easy | 8 | transactions, update
stops: yes

Move 200 from Asha to Chen in the table `accounts`, in one transaction. Change nothing else.

```sql verify
SELECT account_id, owner, cash FROM accounts ORDER BY account_id;
```

### Question
Two rows change by the same amount in opposite directions. Afterwards the total over all accounts is the same as before. In the hidden data Asha has only 40, and then nothing at all may change.

### Logic
1. Start a transaction.
2. Take the money first. The rule "cash may not go below zero" makes this step fail if there is not enough.
3. Add it to the other account.
4. Commit. After an error, the database turns the commit into a rollback, so both changes disappear.

### Code
```sql
BEGIN;
UPDATE accounts SET cash = cash - 200 WHERE owner = 'Asha';
UPDATE accounts SET cash = cash + 200 WHERE owner = 'Chen';
COMMIT;
```
Without `BEGIN` and `COMMIT` each update stands alone. The second one would then succeed even though the first had failed, and money would appear out of nothing.

## Load the file twice
medium | 11 | upsert, idempotent

A file with closing rates arrived. Store these three rows in `fx_rates` so that the statement can run again without an error, and so that a rate that is already there is replaced by the new one: EUR 2026-01-06 at 1.0822, EUR 2026-01-19 at 1.0951, GBP 2026-01-19 at 1.2505. The key of the table is `(currency, rate_date)`.

```sql verify
SELECT currency, rate_date, usd_rate FROM fx_rates ORDER BY currency, rate_date;
```

### Question
In the visible data the first row already exists with another rate and must be changed. The other two are new.

### Logic
1. Insert all three rows in one statement.
2. Say what should happen when the key exists already: update the rate with the value you tried to insert.

### Code
```sql
INSERT INTO fx_rates (currency, rate_date, usd_rate)
VALUES ('EUR', '2026-01-06', 1.0822),
       ('EUR', '2026-01-19', 1.0951),
       ('GBP', '2026-01-19', 1.2505)
ON CONFLICT (currency, rate_date) DO UPDATE
SET usd_rate = EXCLUDED.usd_rate;
```
"Delete, then insert" works as well if both happen in one transaction. Checking first whether the row exists and then deciding has a gap in between, in which another session can insert it.

## Close what is complete
medium | 11 | update from, aggregates

Set the status of every order according to its fills: `FILLED` when the fills add up to at least the ordered quantity, `PARTIAL` when there is something but less. Leave orders without fills and cancelled orders alone.

```sql setup
UPDATE orders SET status = 'NEW' WHERE status IN ('FILLED', 'PARTIAL');
```
```sql verify
SELECT order_id, status FROM orders ORDER BY order_id;
```
```sql hidden
INSERT INTO fills VALUES (990, 203, 2, 189.00, 0.02, '2026-03-02 12:00:00');
```

### Question
Somebody reset the statuses, and only the fills know the truth. Order 103 wanted 300 and got 120, so it is `PARTIAL`.

### Logic
1. Add up the fills per order, so that each order matches one row.
2. Update the orders from this list.
3. Decide between the two values with `CASE`.
4. Leave out cancelled orders in the filter. Orders without fills find no partner and stay as they are.

### Code
```sql
UPDATE orders o
SET status = CASE WHEN f.filled >= o.qty THEN 'FILLED' ELSE 'PARTIAL' END
FROM (SELECT order_id, SUM(qty) AS filled
      FROM fills
      GROUP BY order_id) f
WHERE f.order_id = o.order_id
  AND o.status <> 'CANCELLED';
```
Joining `fills` directly, without adding up first, would give several rows for order 101. Postgres then uses any one of them.

## Remove the duplicates
medium | 11 | delete, duplicates

A job ran twice and some rows of `raw_ticks` are there more than once. Rows are duplicates when `symbol`, `traded_at`, `price` and `qty` are all equal. Keep the one with the lowest `id` and delete the others.

```sql setup
CREATE TABLE raw_ticks (id integer PRIMARY KEY, symbol varchar(10), traded_at timestamp, price numeric(10,2), qty integer);
INSERT INTO raw_ticks VALUES (1, 'AAPL', '2026-01-05 09:30:00', 190.10, 100), (2, 'AAPL', '2026-01-05 09:30:00', 190.10, 100), (3, 'AAPL', '2026-01-05 09:30:00', 190.10, 50), (4, 'MSFT', '2026-01-05 09:30:01', 412.00, 10), (5, 'AAPL', '2026-01-05 09:30:00', 190.10, 100), (6, 'MSFT', '2026-01-05 09:30:02', 412.00, 10), (7, 'MSFT', '2026-01-05 09:30:02', 412.00, 10);
```
```sql verify
SELECT id, symbol, traded_at, price, qty FROM raw_ticks ORDER BY id;
```
```sql hidden
INSERT INTO raw_ticks VALUES (8, 'XOM', '2026-01-05 09:30:00', 190.10, 100), (9, 'AAPL', '2026-01-05 09:30:00', 190.11, 100), (10, 'AAPL', '2026-01-05 09:30:03', 190.10, 100), (0, 'MSFT', '2026-01-05 09:30:01', 412.00, 10);
```

### Question
Rows 1, 2 and 5 are the same tick, so 2 and 5 go. Row 3 has another quantity and stays. Row 7 repeats row 6.

### Logic
A row is superfluous when another row exists with the same four values and a **lower** id. Delete exactly those.

### Code
```sql
DELETE FROM raw_ticks a
WHERE EXISTS (
    SELECT 1 FROM raw_ticks b
    WHERE b.symbol = a.symbol AND b.traded_at = a.traded_at
      AND b.price = a.price AND b.qty = a.qty
      AND b.id < a.id
);
```
```sql alt
DELETE FROM raw_ticks
WHERE id IN (
    SELECT id FROM (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY symbol, traded_at, price, qty ORDER BY id) AS rn
        FROM raw_ticks) x
    WHERE rn > 1);
```
Before you run it on real data, ask whether these are errors at all. Two trades of the same size and price in the same millisecond do happen. That is why feeds have a sequence number.

## The withdrawal that always works
medium | 9 | constraints, updates, debugging
kind: bug

The desk pays 300 to every account, but only accounts with at least 250 in cash may take part. Somebody received money although their balance was lower. Click the line that is wrong, then fix the statement.

```sql buggy
UPDATE accounts a
SET cash = a.cash + 300
FROM accounts b
WHERE b.cash >= 250;  --!bug
```
```sql verify
SELECT account_id, owner, cash FROM accounts ORDER BY account_id;
```

### Question
The table appears twice. What connects the row that is changed with the row that is checked?

### Logic
Nothing does. For each account `a`, the database looks for any row `b` with enough cash, and there always is one. So every account qualifies. The second copy of the table is not needed: the condition is about the row itself.

### Code
```sql
UPDATE accounts
SET cash = cash + 300
WHERE cash >= 250;
```
An `UPDATE ... FROM` without a condition that links both tables changes every row. Count what you are about to change, with a `SELECT` and the same `WHERE`, before you run it.

## Book a trade
hard | 16 | constraints, transactions, design
stops: yes

Create a table `trades` for the settlement team and store two rows. It needs the columns `trade_id` (integer, the key), `account_id` (integer, must exist in `accounts`), `symbol` (varchar(10), required), `qty` (integer, required, not 0) and `price` (numeric(12,4), required, above 0). Then, in one transaction, store trade 1 (account 1, `AAPL`, 5 shares at 190) and take its cost, 950, from the cash of account 1. After that, in a second transaction, do the same for trade 2 (account 2, `MSFT`, 1 share at 412, cost 412). A trade must never be stored without its cash.

```sql verify
SELECT t.trade_id, t.account_id, t.symbol, t.qty, t.price, a.cash
FROM accounts a LEFT JOIN trades t ON t.account_id = a.account_id
ORDER BY a.account_id;
```
```sql verify
SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = 'trades' ORDER BY column_name;
```
```sql verify
SELECT constraint_type, COUNT(*) AS n FROM information_schema.table_constraints
WHERE table_name = 'trades' AND constraint_type IN ('PRIMARY KEY', 'FOREIGN KEY') GROUP BY constraint_type ORDER BY constraint_type;
CREATE TABLE tries (what text, answer text);
DO $$
DECLARE v text;
BEGIN
    FOREACH v IN ARRAY ARRAY['0, 190', '-3, 190', '5, 0', '5, -1', '5, 0.5'] LOOP
        BEGIN
            EXECUTE 'INSERT INTO trades (trade_id, account_id, symbol, qty, price) VALUES (9, 1, ''XOM'', ' || v || ')';
            DELETE FROM trades WHERE trade_id = 9;
            INSERT INTO tries VALUES (v, 'stored');
        EXCEPTION WHEN check_violation THEN INSERT INTO tries VALUES (v, 'refused');
        END;
    END LOOP;
END $$;
SELECT what AS qty_and_price, answer FROM tries ORDER BY what;
```
```sql hidden
UPDATE accounts SET cash = 5000 WHERE account_id IN (1, 2);
```

### Question
In the visible data account 1 has 1000 and can pay 950. Account 2 has 250 and cannot pay 412, so its transaction fails, and trade 2 must not remain in the table.

### Logic
1. Create the table. Put each rule next to its column: key, reference, `NOT NULL`, `CHECK`.
2. First transaction: insert the trade, reduce the cash, commit.
3. Second transaction: the same. The insert works, the update breaks the rule on `accounts.cash`, and everything since `BEGIN` is undone.

You write no `IF`. The constraint and the transaction do the work together.

### Code
```sql
CREATE TABLE trades (
    trade_id   integer PRIMARY KEY,
    account_id integer NOT NULL REFERENCES accounts (account_id),
    symbol     varchar(10) NOT NULL,
    qty        integer NOT NULL CHECK (qty <> 0),
    price      numeric(12,4) NOT NULL CHECK (price > 0)
);

BEGIN;
INSERT INTO trades VALUES (1, 1, 'AAPL', 5, 190);
UPDATE accounts SET cash = cash - 950 WHERE account_id = 1;
COMMIT;

BEGIN;
INSERT INTO trades VALUES (2, 2, 'MSFT', 1, 412);
UPDATE accounts SET cash = cash - 412 WHERE account_id = 2;
COMMIT;
```
The insert comes first on purpose. If the program crashed between the two statements, the transaction would never commit, and no trade would exist. The order inside a transaction does not matter for safety, the borders do.
