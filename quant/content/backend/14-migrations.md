---
title: Changing the tables of a running site
about: Migrations that remember themselves, no broken minute, big tables in small steps
minutes: 30
---

Your code changes every day, and the tables have to change with it. But a database is not a file that you replace. It holds the orders of two years, and it is in use while you work on it. In this module you build a small tool that applies changes in the right order and only once. Then you learn how to rename a column while the old version of your program is still running, how to change a table with millions of rows, and what "going back" really means.

| Word | In plain words |
|---|---|
| migration | a small script that changes the tables from one state to the next |
| release | a new version of your program starts to run |
| rolling release | the servers get the new version one after the other. For a while, old and new run at the same time |
| expand, contract | first add the new thing next to the old one, remove the old one much later |
| backfill | filling a new column for the rows that are already there |
| batch | a small part of a big job, for example 1,000 rows |

## Scripts with numbers

Somebody changes a table by hand on the test machine. Three weeks later the release fails, because nobody remembers what was changed. So a change to a table is a **file in the repository**, with a number, next to the code that needs it:

```text
migrations/
  001_make_orders.sql
  002_add_venue.sql
  003_make_fills.sql
```

And the database itself remembers which of them it has seen, in a small table. The tool that runs them is short:

```py given
import sqlite3
from datetime import datetime, timezone

def applied(db):
    db.execute("CREATE TABLE IF NOT EXISTS schema_version (number INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)")
    return {number for number, in db.execute("SELECT number FROM schema_version")}

def migrate(db, migrations):
    done = applied(db)
    for number, name, script in migrations:
        if number in done:
            continue
        with db:
            db.execute("BEGIN")
            db.execute(script)
            db.execute("INSERT INTO schema_version VALUES (?, ?, ?)", (number, name, datetime.now(timezone.utc).isoformat()))
        print("applied", number, name)

MIGRATIONS = [
    (1, "make orders", "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, symbol TEXT NOT NULL, qty INTEGER NOT NULL)"),
    (2, "add venue", "ALTER TABLE orders ADD COLUMN venue TEXT"),
]
```

```py run
db = sqlite3.connect(":memory:")
migrate(db, MIGRATIONS)
print("--- the next release")
migrate(db, MIGRATIONS + [(3, "make fills", "CREATE TABLE fills (fill_id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL)")])
print("--- once more")
migrate(db, MIGRATIONS)
print(sorted(applied(db)))
```
```out
applied 1 make orders
applied 2 add venue
--- the next release
applied 3 make fills
--- once more
[1, 2, 3]
```

- `applied` makes the table if it is missing, and gives back the numbers that are in it.
- `migrate` goes through the list and leaves out what the database has already seen. So you can run it as often as you like.
- The change and the note about it stand in **one transaction**. Either both are there or none.

An empty database on your laptop runs all of them from 1 on. The one in production runs only the new ones. Both end in the same state, and that is the point.

What happens if a script fails in the middle of its work?

```py run
db = sqlite3.connect(":memory:")
migrate(db, MIGRATIONS)
try:
    migrate(db, MIGRATIONS + [(3, "note twice", "ALTER TABLE orders ADD COLUMN venue TEXT")])
except sqlite3.OperationalError as error:
    print("stopped:", error)
print(sorted(applied(db)))
```
```out
applied 1 make orders
applied 2 add venue
stopped: duplicate column name: venue
[1, 2]
```

Number 3 is not in the list, so it runs again after you have repaired it. SQL Server, PostgreSQL and SQLite can undo a `CREATE TABLE` or an `ALTER TABLE` with a `ROLLBACK`. MySQL cannot, there you write one change per script.

Nobody writes this tool for real work. For SQLAlchemy there is **Alembic**, for plain SQL files there is **Flyway**. They do what you see here. Two rules hold for all of them:

- **Never change a script that has run somewhere.** The databases that have seen it will not run it again. Write a new one.
- Run the migrations once per release, as a step of its own. If every one of four servers does it at the start, four of them try at the same moment.

## While the old code is still running

The orders have a column `price` of the type `FLOAT`. You have learned that this is wrong, and the name says too little. It should be `limit_price DECIMAL(12,4)`. The obvious script does it in one go:

```tsql setup
CREATE TABLE orders (order_id INT PRIMARY KEY, symbol VARCHAR(10) NOT NULL, price FLOAT NOT NULL);
INSERT INTO orders (order_id, symbol, price) VALUES (1, 'AAPL', 187.5), (2, 'GLD', 214.1);
GO
```

```tsql run fails
ALTER TABLE orders ADD limit_price DECIMAL(12,4) NULL;
GO
UPDATE orders SET limit_price = price;
ALTER TABLE orders DROP COLUMN price;
GO
-- a server with the old version of the program answers a request:
SELECT order_id, symbol, price FROM orders;
```
```out
Msg 207, Level 16, State 1, Line 7
Invalid column name 'price'.
```

The script worked, and in the same second every server with the old code fails. In a rolling release that lasts minutes. You cannot change the program and the database at exactly the same moment, because they are different machines.

So the change is cut into steps, and each step fits **the version before it and the version after it**:

| Step | Database | Program |
|---|---|---|
| 1 expand | add `limit_price`, may be `NULL` | old: knows only `price` |
| 2 write both | | writes both columns, still reads `price` |
| 3 backfill | fill `limit_price` for old rows | |
| 4 read new | | reads `limit_price`, still writes both |
| 5 write new | `price` may be `NULL` | knows only `limit_price` |
| 6 contract | drop `price` | |

Here is the first step, and an `INSERT` of the old program after it:

```tsql run
ALTER TABLE orders ADD limit_price DECIMAL(12,4) NULL;
GO
INSERT INTO orders (order_id, symbol, price) VALUES (3, 'NVDA', 125.25);

SELECT order_id, price, limit_price FROM orders;
```
```out
| order_id | price | limit_price |
| 1 | 187.5 | NULL |
| 2 | 214.1 | NULL |
| 3 | 125.25 | NULL |
```

The old program does not notice anything. This only works because its `INSERT` names the columns. `INSERT INTO orders VALUES (3, 'NVDA', 125.25)` would fail now, because the table has four of them.

After step 2 no new gaps appear, so the backfill in step 3 is final. Then you **look** before you go on:

```tsql run
ALTER TABLE orders ADD limit_price DECIMAL(12,4) NULL;
GO
UPDATE orders SET limit_price = CAST(price AS DECIMAL(12,4)) WHERE limit_price IS NULL;

SELECT COUNT(*) AS all_rows,
       SUM(CASE WHEN limit_price IS NULL THEN 1 ELSE 0 END) AS still_empty,
       SUM(CASE WHEN ABS(limit_price - price) > 0.0001 THEN 1 ELSE 0 END) AS different
FROM orders;
```
```out
| all_rows | still_empty | different |
| 2 | 0 | 0 |
```

Between the steps there can be days. That feels slow, but nobody gets an error, and at each point you can stop. What is safe for the old code and what is not?

- Safe: a new table, a new column that may be empty or has a default, a new index.
- Not safe: renaming, dropping, `NOT NULL` for a column that the old code does not fill, a shorter type, a new rule that the old code breaks.

## Big tables in small steps

With 40 million orders, one `UPDATE` for all of them runs for many minutes. In this time it holds locks, and everybody who wants to change an order waits. SQL Server takes single row locks at first. If one statement collects about 5,000 of them, it usually takes a lock on the whole table instead. If the statement fails at the end, everything is undone, and that takes as long again.

So you do it in small pieces, each one a short transaction of its own:

```tsql run
CREATE TABLE ticks (tick_id INT PRIMARY KEY, price_cents INT NOT NULL, price DECIMAL(12,4) NULL);
INSERT INTO ticks (tick_id, price_cents) SELECT value, 10000 + value FROM GENERATE_SERIES(1, 2500);

DECLARE @changed INT = 1, @batches INT = 0;
WHILE @changed > 0
BEGIN
    UPDATE TOP (1000) ticks
    SET price = price_cents / 100.0
    WHERE price IS NULL;

    SET @changed = @@ROWCOUNT;
    IF @changed > 0 SET @batches = @batches + 1;
END;

SELECT @batches AS batches, COUNT(price) AS filled, COUNT(*) AS all_rows FROM ticks;
```
```out
| batches | filled | all_rows |
| 3 | 2500 | 2500 |
```

- `GENERATE_SERIES` only makes 2,500 rows to play with. It exists since SQL Server 2022.
- `UPDATE TOP (1000)` changes at most 1,000 rows.
- `WHERE price IS NULL` finds rows that are not done yet. It is also the memory of the job: if it is stopped, you start it again, and it goes on where it was.
- `WHILE` repeats the block until an `UPDATE` changes nothing. `@@ROWCOUNT` must be read directly after the `UPDATE`.
- In real life there is a short pause between the batches, `WAITFOR DELAY '00:00:00.100'`, so that others get their turn.

The condition must reach a point where it finds nothing. If the new value itself can be `NULL`, the same rows come back for ever.

Other changes can stop a big table too. Adding an empty column takes a moment, whatever the size. Changing the type of a column may rewrite every row. An index on a big table blocks changes while it is built, unless your edition of SQL Server can do it with `ONLINE = ON`. Try every migration on a copy with as many rows as the real table, and take the time.

## Going back

The new version has a bug, and you want the old one back. For the program that is quick: start the old version again. But does the old version still fit the database?

If you worked in steps, the answer is yes. After step 1, 2 or 3 the column `price` is still there and up to date, because both columns are written. This is the real gain of the method. **A release can go back as long as nothing was removed.** That is why the last step, dropping the old column, waits until you are sure that nobody wants to go back.

Some tools let you write a "down" script for every migration, which undoes it. It helps on your laptop. In production it is dangerous: to undo "add a column" means to drop it, together with everything that was written into it since this morning. So the usual way is forward: leave the tables as they are, start the old program again, and repair the rest with a new migration.

And for the case that a script destroys data, there is only one help: a backup from directly before, and somebody who has restored one before.

> A small check at the start of the program prevents a lot of trouble. It compares the highest number in `schema_version` with the number the code needs. If the database is older, the program does not start. If it is newer, that is fine, because somebody has gone back.

**In an interview**: "How do you rename a column without downtime?" The answer is the table above in your own words: add, write both, backfill in batches, read the new one, stop writing the old one, drop it later. Add the reason: during a release, old and new code run at the same time.

# Practice

## Only what is new
medium | 11 | migrations, transaction
part: Scripts with numbers

Write `migrate(db, migrations)`. `migrations` is a list of `(number, script)`, not always sorted. The table `schema_version` with the column `number` exists already.

- run every script whose number is not in `schema_version` yet, the smallest number first
- write each number into `schema_version`, in the same transaction as its script
- return the list of the numbers that were applied now
- if a script fails, its error goes on to the caller. The scripts before it stay, the failed one leaves no trace

```py given
import sqlite3
def new_db():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE schema_version (number INTEGER PRIMARY KEY)")
    return db
```
```py starter
def migrate(db, migrations):
    for number, script in migrations:
        db.execute(script)
    return []
```
```py tests
ONE, TWO = (1, "CREATE TABLE orders (order_id INTEGER PRIMARY KEY)"), (2, "ALTER TABLE orders ADD COLUMN venue TEXT")
THREE, BROKEN = (3, "CREATE TABLE fills (fill_id INTEGER PRIMARY KEY)"), (3, "ALTER TABLE orders ADD COLUMN venue TEXT")
def seen(db): db.rollback(); return [n for n, in db.execute("SELECT number FROM schema_version ORDER BY number")]
def tables(db): return sorted(n for n, in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'"))
def attempt(db, migrations): result = [None]; exec("try: result[0] = migrate(db, migrations)\nexcept sqlite3.Error: result[0] = 'error'"); return result[0]
db = new_db()
attempt(db, [TWO, ONE]) == [1, 2]
seen(db) == [1, 2]
attempt(db, [ONE, TWO]) == []
attempt(db, [ONE, TWO, THREE]) == [3]
tables(db) == ["fills", "orders", "schema_version"]
other = new_db()
attempt(other, [ONE, TWO, BROKEN, (4, "CREATE TABLE notes (note_id INTEGER PRIMARY KEY)")]) == "error"
seen(other) == [1, 2]
tables(other) == ["orders", "schema_version"]
attempt(other, [ONE, TWO, THREE]) == [3]
half = new_db(); _ = half.execute("CREATE TRIGGER no BEFORE INSERT ON schema_version WHEN NEW.number = 3 BEGIN SELECT RAISE(ABORT, 'the note failed'); END")
attempt(half, [ONE, TWO, THREE]) == "error"
tables(half) == ["orders", "schema_version"]
```

### Question
Three things decide whether a script runs: its number, the numbers in the table, and the order. What has to happen together, so that a crash in between does no harm?

### Logic
1. Read the numbers that are there into a set.
2. Loop over `sorted(migrations)`. Tuples are sorted by their first value, the number.
3. Leave out the known numbers.
4. `with db:` around the script **and** the `INSERT`. Begin with `db.execute("BEGIN")`: Python starts a transaction by itself only before an `INSERT` or `UPDATE`, not before a `CREATE TABLE`.
5. Collect the numbers and return them. Do not catch the error, so that the release stops.

### Code
```py
def migrate(db, migrations):
    done = {number for number, in db.execute("SELECT number FROM schema_version")}
    now = []
    for number, script in sorted(migrations):
        if number in done:
            continue
        with db:
            db.execute("BEGIN")
            db.execute(script)
            db.execute("INSERT INTO schema_version (number) VALUES (?)", (number,))
        now.append(number)
    return now
```
If the note is written in a second transaction, a crash between the two leaves a table that is changed and does not know it. The next release runs the script again and fails with "duplicate column".

## A typing mistake in number two
easy | 4 | migrations
kind: choice
part: Scripts with numbers

Migration 2 has run in production last week. It made a column `vennue`. Today you notice the typing mistake. What do you do?

```choices
+ Write a new migration that repairs the name, step by step | All databases, old and new, run it and end in the same state.
- Correct the name in script 2 and release again | Production has seen number 2 and will not run it again. From now on, new databases have `venue` and the old one has `vennue`.
- Change the column in production by hand and correct script 2 | It fits today. But the test machine and the backup of last week still have the old name, and nobody knows why.
- Delete number 2 from `schema_version`, so that it runs once more | Then it tries to add a second column next to `vennue`, and the old one stays with the data in it.
```

### Question
Which databases have already run script 2? What will each of them do when the file changes?

### Logic
1. A script runs once per database. After that, its text does not matter any more for this database.
2. A change in an old file only reaches databases that are empty.
3. Something new reaches all of them.

### Code
Alembic and Flyway protect you from this in different ways. Flyway stores a checksum of each script and stops if a file was changed later.

## Rename without a broken minute
medium | 5 | expand, contract
kind: order
part: While the old code is still running

The column `price` becomes `limit_price`. At no point may a running version of the program fail, and no value may get lost. Put the steps in order.

```steps
Add the column `limit_price`, which may be empty
Release a program that writes both columns and reads `price`
Fill `limit_price` for all rows where it is empty
Release a program that reads `limit_price` and still writes both
Release a program that does not use `price` any more
Drop the column `price`
```

### Question
For each step, ask what the program needs that is running at this moment. When may the first program read the new column?

### Logic
1. The column must exist before anybody writes to it.
2. If you fill the old rows before the program writes both, new rows without a value appear afterwards.
3. Reading the new column is only right when every row has a value.
4. As long as a program may still read `price`, somebody has to write it.
5. Dropping comes last, when no version that uses it is running or may come back.

### Code
It is six steps for a new name. For a small tool with one user at night, a short pause is the better way: stop the program, change everything, start it. The long way is for tables that are never at rest.

## Does the old program survive
medium | 5 | rolling release
kind: match
part: While the old code is still running
labels: goes on working | breaks

A migration runs while the old version of the program is still answering requests. It names its columns in every query. What happens to it?

```pairs
a new table `fills` is made => goes on working | It does not know the table and does not ask for it.
the column `qty` is renamed to `quantity` => breaks | Its queries ask for `qty`, and there is no such column any more.
a new column `venue` that may be `NULL` => goes on working | Its `INSERT` does not name the column, so it stays empty.
a new column `desk` with `NOT NULL` and without a default => breaks | Every `INSERT` of the old program leaves it out, and an empty value is refused.
an index on `orders (symbol)` => goes on working | The queries are the same, only the way to the rows is shorter.
the old column `note`, which only the new program no longer uses, is dropped => breaks | The old one still reads it. Dropping is for the time after its last server.
```

### Question
Put yourself in the place of the old program. It sends the same queries as yesterday. Which of them get a different answer?

### Logic
1. Something new that nobody has to fill does no harm.
2. Something that disappears or changes its name breaks every query that names it.
3. Something new that **must** be filled breaks every `INSERT` that does not know it.

### Code
Tools can check this for you before a release. But the question fits on a note next to your screen: does yesterday's program still run with tomorrow's table?

## Add and fill
medium | 8 | T-SQL, backfill
lang: tsql
part: While the old code is still running

The table `fills` has the fee as `fee FLOAT`, in dollars. The new program wants `fee_cents INT`. Write the migration for the first part of the way: add the column, so that the old program goes on working, and fill it for the fills that are there. Round to whole cents. Nothing is dropped yet.

```tsql setup
CREATE TABLE fills (fill_id INT PRIMARY KEY, qty INT NOT NULL, fee FLOAT NOT NULL);
INSERT INTO fills (fill_id, qty, fee) VALUES (501, 60, 0.29), (502, 40, 1.157), (503, 20, 0), (504, 5, 12);
```
```tsql starter
ALTER TABLE fills ADD fee_cents INT NULL;
GO
```
```tsql verify
SELECT fill_id, fee_cents FROM dbo.fills ORDER BY fill_id;
BEGIN TRY INSERT INTO dbo.fills (fill_id, qty, fee) VALUES (505, 10, 0.5); SELECT 'works' AS old_program; END TRY BEGIN CATCH SELECT 'fails' AS old_program; END CATCH;
BEGIN TRY INSERT INTO dbo.fills (fill_id, qty, fee, fee_cents) VALUES (506, 10, 0.5, 50); SELECT 'works' AS new_program; END TRY BEGIN CATCH SELECT 'fails' AS new_program; END CATCH;
SELECT fill_id, fee_cents FROM dbo.fills WHERE fill_id > 504 ORDER BY fill_id;
```

### Question
What is the old program going to write into the new column? And what should 1.157 dollars become, 115 or 116 cents?

### Logic
1. The column must allow `NULL`, because the old program does not fill it.
2. `GO` before the `UPDATE`, or the database does not know the column yet.
3. `CAST(fee * 100 AS INT)` cuts off everything behind the point, so 115.7 becomes 115. Use `ROUND(fee * 100, 0)` first.
4. `WHERE fee_cents IS NULL` lets you run it again without harm.

### Code
```tsql
ALTER TABLE fills ADD fee_cents INT NULL;
GO
UPDATE fills
SET fee_cents = CAST(ROUND(fee * 100, 0) AS INT)
WHERE fee_cents IS NULL;
```
A `FLOAT` is one more reason for `ROUND`: 0.29 times 100 is 28.999999999999996 in base two, and without rounding SQL Server makes 28 cents of it.

A default such as `DEFAULT 0` would also keep the old program running. But then nobody can tell a fee of zero from a fee that was never written, and the backfill does not find its rows.

## Write both, read with care
hard | 10 | repository, two columns
part: While the old code is still running

You write the program for the time in between. The table has `price_dollars` (old, a text such as `187.50`) and `price_cents` (new, may be `NULL`). Older versions of the program are still running and write only the old column. Finish the class:

- `add(symbol, cents)` writes **both** columns and returns the number of the order
- `price(order_id)` gives the price in cents. It takes the new column if it has a value, otherwise it works it out from the old one

```py given
import sqlite3
from decimal import Decimal
def new_db():
    db = sqlite3.connect(":memory:")
    db.executescript("""CREATE TABLE orders (order_id INTEGER PRIMARY KEY, symbol TEXT NOT NULL, price_dollars TEXT NOT NULL, price_cents INTEGER);
                        INSERT INTO orders VALUES (1, 'AAPL', '187.50', NULL), (2, 'GLD', '214.10', 21410), (3, 'FREE', '0.00', 0), (4, 'PENNY', '0.29', NULL);""")
    return db
```
```py starter
class OrderRepository:
    def __init__(self, db):
        self.db = db

    def add(self, symbol, cents):
        return self.db.execute("INSERT INTO orders (symbol, price_dollars) VALUES (?, ?)", (symbol, "0.00")).lastrowid

    def price(self, order_id):
        row = self.db.execute("SELECT price_cents FROM orders WHERE order_id = ?", (order_id,)).fetchone()
        return row[0]
```
```py tests
db = new_db(); orders = OrderRepository(db)
[orders.price(1), orders.price(2)] == [18750, 21410]
orders.price(4) == 29
number = orders.add("NVDA", 12525)
number == 5
db.execute("SELECT price_dollars, price_cents FROM orders WHERE order_id = 5").fetchone() == ("125.25", 12525)
number = orders.add("SPY", 50005)
db.execute("SELECT price_dollars, price_cents FROM orders WHERE order_id = 6").fetchone() == ("500.05", 50005)
orders.price(6) == 50005
number = orders.add("MSFT", 40050)
db.execute("SELECT price_dollars FROM orders WHERE order_id = 7").fetchone()[0] == "400.50"
_ = db.execute("UPDATE orders SET price_dollars = 'old and wrong' WHERE order_id = 3")
orders.price(3) == 0
type(orders.price(1)).__name__ == "int"
```

### Question
Who reads the row that you write? And which rows are you going to read that were written by somebody who does not know the new column?

### Logic
1. An older program may read your order, so `price_dollars` must be right too: `f"{Decimal(cents) / 100:.2f}"`.
2. In `price`, get both columns.
3. If the new one is not `None`, take it. Do not write `if cents:`, because 0 is a value as well.
4. Otherwise go over `Decimal`: `int(Decimal(dollars) * 100)`. With `float` the 0.29 becomes 28.

### Code
```py
class OrderRepository:
    def __init__(self, db):
        self.db = db

    def add(self, symbol, cents):
        dollars = f"{Decimal(cents) / 100:.2f}"
        cursor = self.db.execute("INSERT INTO orders (symbol, price_dollars, price_cents) VALUES (?, ?, ?)", (symbol, dollars, cents))
        return cursor.lastrowid

    def price(self, order_id):
        dollars, cents = self.db.execute("SELECT price_dollars, price_cents FROM orders WHERE order_id = ?", (order_id,)).fetchone()
        return cents if cents is not None else int(Decimal(dollars) * 100)
```
This code is ugly on purpose, and it has an end date. Because all SQL is in one class, only this class knows about it. When the old column is dropped, two lines become simple again.

## Five minutes or one lock
easy | 4 | batches
kind: number
part: Big tables in small steps
answer: 5
unit: minutes

A table has 12 million rows without a value in a new column. You fill them in batches of 4,000. A batch takes 60 milliseconds, and after each one you wait 40 milliseconds, so that others get their turn. How many minutes does the whole job take?

### Question
How many batches are there? How long does one take together with its pause?

### Logic
1. 12,000,000 rows in pieces of 4,000 are 3,000 batches.
2. Each takes 60 + 40 = 100 milliseconds.
3. 3,000 times 0.1 seconds are 300 seconds.

### Code
```py
print(12_000_000 / 4_000 * (0.060 + 0.040) / 60)
```
During these five minutes nobody waits longer than 60 milliseconds. One big `UPDATE` might be done in three minutes, but everybody else would stand still for all of them.

## The backfill that can be stopped
hard | 11 | T-SQL, batches, WHILE
lang: tsql
uses: \btop\b
part: Big tables in small steps

Fill `side` in the table `fills`: `sell` if `qty` is below zero, otherwise `buy`. Change at most 100 rows per `UPDATE`, and go on until no row is empty. Rows that already have a value stay as they are. A trigger on the table writes down how many rows each `UPDATE` has changed, so the size of your batches is checked too.

```tsql setup
CREATE TABLE fills (fill_id INT PRIMARY KEY, qty INT NOT NULL, side VARCHAR(4) NULL);
INSERT INTO fills (fill_id, qty) SELECT value, CASE WHEN value % 3 = 0 THEN -10 ELSE 10 END FROM GENERATE_SERIES(1, 350);
UPDATE fills SET side = 'cash' WHERE fill_id IN (7, 9);
CREATE TABLE batch_log (batch_id INT IDENTITY(1,1) PRIMARY KEY, changed INT NOT NULL);
GO
CREATE TRIGGER trg_fills_batches ON fills AFTER UPDATE AS
INSERT INTO batch_log (changed) SELECT COUNT(*) FROM inserted HAVING COUNT(*) > 0;
```
```tsql starter
UPDATE TOP (100) fills
SET side = 'buy'
WHERE side IS NULL;
```
```tsql verify
SELECT side, COUNT(*) AS fills, SUM(qty) AS qty FROM dbo.fills GROUP BY side ORDER BY side;
SELECT fill_id, side FROM dbo.fills WHERE fill_id IN (7, 9, 348, 350) ORDER BY fill_id;
SELECT COUNT(*) AS batches, MAX(changed) AS biggest_batch FROM dbo.batch_log;
```

### Question
What tells you that a round has found nothing more to do? At which place exactly do you have to read it?

### Logic
1. `DECLARE @changed INT = 1;` The 1 lets the loop begin.
2. `WHILE @changed > 0 BEGIN ... END`.
3. Inside: `UPDATE TOP (100) ... WHERE side IS NULL` with a `CASE` for the two values.
4. Directly after it: `SET @changed = @@ROWCOUNT`. Any other statement in between would change the number.

### Code
```tsql
DECLARE @changed INT = 1;

WHILE @changed > 0
BEGIN
    UPDATE TOP (100) fills
    SET side = CASE WHEN qty < 0 THEN 'sell' ELSE 'buy' END
    WHERE side IS NULL;

    SET @changed = @@ROWCOUNT;
END;
```
348 rows in pieces of 100 are four batches. If somebody stops the job after two of them, 200 rows are done and saved. The next start finds only the rest.

## Ten past ten
medium | 5 | going back, release
kind: choice
part: Going back

At 10:00 a migration drops the column `price`, and a program that only knows `limit_price` starts. At 10:10 it turns out that the new program works out wrong fees. You want to start yesterday's program again. What happens?

```choices
+ It fails, because it reads a column that is gone | The program can go back, the table cannot. That is why dropping comes days later.
- It works, the old program brings its old tables along | The program is new code on the same database. The tables stay as they are.
- It works, if you delete the migration from `schema_version` | That changes a note about the past. The column does not come back.
- It works after the down script has added `price` again | The script can add an empty column. The values of two years are only in the backup.
```

### Question
What did yesterday's program need? Which of it is still there at 10:10?

### Logic
1. Yesterday's program reads `price`.
2. The column was removed at 10:00, together with its values.
3. If it had only stopped being used, the old program could start at once.

### Code
Two rules follow from this. Never remove something in the same release in which you stop using it. And look at every migration with the question: can the version before it still run?

## Does the program fit the database
medium | 6 | startup check
part: Going back

Write `may_start(db, needed)`. The program calls it before it takes requests. `needed` is the number of the newest migration that the code relies on.

- `True` if the table `schema_version` holds this number
- `True` as well if the database is already further. Then somebody has gone back to an older program
- `False` if the database is behind
- `False` if there is no table `schema_version` at all, or if it is empty

```py given
import sqlite3
def database(*numbers, table=True):
    db = sqlite3.connect(":memory:")
    if table:
        db.execute("CREATE TABLE schema_version (number INTEGER PRIMARY KEY)")
        db.executemany("INSERT INTO schema_version VALUES (?)", [(n,) for n in numbers])
    return db
```
```py starter
def may_start(db, needed):
    return True
```
```py tests
may_start(database(1, 2, 3), 3) == True
may_start(database(1, 2), 3) == False
may_start(database(1, 2, 3, 4, 5), 3) == True
may_start(database(), 1) == False
may_start(database(table=False), 1) == False
may_start(database(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), 9) == True
may_start(database(2, 3), 1) == True
```

### Question
Which single number from the table is enough to decide? What does `MAX` give for an empty table?

### Logic
1. `SELECT MAX(number) FROM schema_version` gives the newest one.
2. For an empty table it is `None`, and `None >= 1` is an error in Python. So look for `None` first.
3. If the table does not exist, SQLite raises a `sqlite3.OperationalError`. Catch exactly this one and return `False`.
4. Compare with `>=`, not with `==`.

### Code
```py
def may_start(db, needed):
    try:
        newest = db.execute("SELECT MAX(number) FROM schema_version").fetchone()[0]
    except sqlite3.OperationalError:
        return False
    return newest is not None and newest >= needed
```
With `==` everything looks fine until the day when you have to go back. Then the old program refuses to start, exactly when you need it.
