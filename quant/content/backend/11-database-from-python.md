---
title: The database from Python
about: Send queries safely, turn rows into objects, and ask once instead of a hundred times
minutes: 25
---

Your endpoints are Python, your data is in a database. This module is about the few lines between them. You will send a query with values in it, turn rows into objects, keep all SQL in one class, and store two changes so that both count or none. You will also see the most common reason why a backend is slow: it asks the database a hundred small questions instead of one.

| Word | In plain words |
|---|---|
| connection | the open line between your program and the database |
| cursor | what you get back from a query. It hands out the rows |
| placeholder | the `?` in a query, where a value belongs |
| repository | a class that holds all the SQL for one kind of thing |
| N+1 | one query for a list, and then one more for each of its N rows |
| transaction | several changes that count together or not at all |

The examples use SQLite, a small database that lives inside Python. With SQL Server you import another package and open the connection differently. The rest looks nearly the same.

## Ask a question with values in it

All examples begin with this database. Prices are whole cents, because SQLite has no exact type for decimals.

```py given
import sqlite3
from dataclasses import dataclass
from decimal import Decimal

SETUP = """
CREATE TABLE traders (trader_id INTEGER PRIMARY KEY, name TEXT NOT NULL, cash_cents INTEGER NOT NULL);
CREATE TABLE orders (order_id INTEGER PRIMARY KEY, trader_id INTEGER NOT NULL, symbol TEXT NOT NULL, qty INTEGER NOT NULL);
CREATE TABLE fills (fill_id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, qty INTEGER NOT NULL, price_cents INTEGER NOT NULL);
INSERT INTO traders VALUES (2, 'Ben', 5000000), (3, 'Asha', 8000000), (6, 'O''Hara', 100000);
INSERT INTO orders VALUES (1, 2, 'AAPL', 100), (2, 3, 'AAPL', 50), (3, 2, 'GLD', 20), (4, 2, 'NVDA', 10);
INSERT INTO fills VALUES (501, 1, 60, 18720), (502, 1, 40, 18725), (503, 3, 20, 21410);
"""

def new_db():
    db = sqlite3.connect(":memory:")
    db.executescript(SETUP)
    return db

db = new_db()
```

```py run
cursor = db.execute("SELECT order_id, symbol, qty FROM orders WHERE trader_id = ?", (2,))
print(cursor.fetchall())

print(db.execute("SELECT symbol FROM orders WHERE order_id = ?", (4,)).fetchone())
print(db.execute("SELECT symbol FROM orders WHERE order_id = ?", (99,)).fetchone())
```
```out
[(1, 'AAPL', 100), (3, 'GLD', 20), (4, 'NVDA', 10)]
('NVDA',)
None
```

- `db` is the **connection**. `db.execute` sends a query and gives back a **cursor**.
- `fetchall()` gives a list of all rows. Each row is a tuple, also if it has only one value.
- `fetchone()` gives the next row, or `None` if there is none. Order 99 does not exist. Whoever writes `fetchone()[0]` without looking gets an error on that day.
- The `?` is a **placeholder**. Its value comes separately, in a tuple. `(2,)` with the comma is a tuple with one value, `(2)` is only the number 2.

Why not put the value into the text with an f-string? Look for the trader O'Hara:

```py run fails
name = "O'Hara"
print(db.execute("SELECT trader_id FROM traders WHERE name = ?", (name,)).fetchone())
print(db.execute(f"SELECT trader_id FROM traders WHERE name = '{name}'").fetchone())
```
```out
(6,)
Traceback (most recent call last):
  File "your code", line 3, in <module>
    print(db.execute(f"SELECT trader_id FROM traders WHERE name = '{name}'").fetchone())
          ~~~~~~~~~~^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
sqlite3.OperationalError: near "Hara": syntax error
```

The first query finds number 6. In the second one the apostrophe in the name ends the text too early, and the rest of the name is read as SQL. Here it is only an error. If somebody chooses the "name" cleverly, it is an attack: SQL injection. With a placeholder the value never becomes part of the query, so neither can happen.

Rows by position are hard to read, and they break when somebody changes the order of the columns. One line gives you rows with names:

```py run
db.row_factory = sqlite3.Row

row = db.execute("SELECT order_id, symbol, qty FROM orders WHERE order_id = ?", (1,)).fetchone()
print(row["symbol"], row["qty"])
print(dict(row))
```
```out
AAPL 100
{'order_id': 1, 'symbol': 'AAPL', 'qty': 100}
```

Name the columns you need instead of writing `SELECT *`. Then a new column in the table changes nothing in your program.

## Rows become objects

The rest of your program should not know about rows, cents and column names. It wants an `Order` with a `symbol`. So one class does the translation, the **repository**. It is the only place with SQL for this kind of thing:

```py run
@dataclass
class Fill:
    fill_id: int
    order_id: int
    qty: int
    price: Decimal

def to_fill(row):
    return Fill(row["fill_id"], row["order_id"], row["qty"], Decimal(row["price_cents"]) / 100)

class FillRepository:
    def __init__(self, db):
        self.db = db
        self.db.row_factory = sqlite3.Row

    def get(self, fill_id):
        row = self.db.execute("SELECT fill_id, order_id, qty, price_cents FROM fills WHERE fill_id = ?", (fill_id,)).fetchone()
        return to_fill(row) if row else None

    def add(self, order_id, qty, price):
        cursor = self.db.execute("INSERT INTO fills (order_id, qty, price_cents) VALUES (?, ?, ?)",
                                 (order_id, qty, int(price * 100)))
        return cursor.lastrowid

fills = FillRepository(db)
print(fills.get(501))
print(fills.get(999))
new_id = fills.add(4, 10, Decimal("123.45"))
print(new_id, fills.get(new_id).price)
```
```out
Fill(fill_id=501, order_id=1, qty=60, price=Decimal('187.2'))
None
504 123.45
```

- `to_fill` turns one row into one object. It is written once and used by every method that reads fills. Cents become a `Decimal` here, and nowhere else.
- `get` answers `None` for a number that does not exist. The endpoint turns that into a 404. The repository knows nothing about status codes.
- `add` gives back the number that the database chose for the new row: `lastrowid`. SQL Server does not have it, there you write `INSERT ... OUTPUT inserted.fill_id ...` and fetch the row.
- `add` does not save for good. Who decides that is the topic of the last part.

The gain comes later. If the table gets a new column or the price moves to another table, you change this class. And in a test you give your rules another class with the same methods and no database at all.

## One query instead of a hundred

The page shows Ben's orders, and for each one how much of it is filled. This is the way most people write it first, and AI tools do too. The line with `set_trace_callback` lets us watch: SQLite calls `seen.append` with every query that it runs.

```py run
seen = []
db.set_trace_callback(seen.append)

orders = db.execute("SELECT order_id, symbol FROM orders WHERE trader_id = 2 ORDER BY order_id").fetchall()
for order_id, symbol in orders:
    filled = db.execute("SELECT SUM(qty) FROM fills WHERE order_id = ?", (order_id,)).fetchone()[0]
    print(symbol, filled or 0)

print(len(seen), "queries")
for query in seen:
    print("  ", query)
```
```out
AAPL 100
GLD 20
NVDA 0
4 queries
   SELECT order_id, symbol FROM orders WHERE trader_id = 2 ORDER BY order_id
   SELECT SUM(qty) FROM fills WHERE order_id = 1
   SELECT SUM(qty) FROM fills WHERE order_id = 3
   SELECT SUM(qty) FROM fills WHERE order_id = 4
```

One query for the list, and then one per order: 1 + 3. This is called the **N+1 problem**. With three orders nobody notices. But every query is a trip to another machine and back, about a millisecond in the same building. A list with 1,000 orders takes more than a second, and nearly all of it is waiting. The database itself looks bored, because each query is quick. That is why this mistake is found late.

The database can do the work in one go. You know the tools: `JOIN` and `GROUP BY`:

```py run
seen = []
db.set_trace_callback(seen.append)

rows = db.execute("""
    SELECT o.order_id, o.symbol, COALESCE(SUM(f.qty), 0) AS filled
    FROM orders AS o
    LEFT JOIN fills AS f ON f.order_id = o.order_id
    WHERE o.trader_id = ?
    GROUP BY o.order_id, o.symbol
    ORDER BY o.order_id""", (2,)).fetchall()
print(rows)
print(len(seen), "query")
```
```out
[(1, 'AAPL', 100), (3, 'GLD', 20), (4, 'NVDA', 0)]
1 query
```

Sometimes you do not want a sum but the fills themselves, as a list inside every order. Then take **two** queries: one for the orders, one for all their fills together. Python puts them together with a dictionary:

```py run
seen = []
db.set_trace_callback(seen.append)

orders = [{"order_id": n, "symbol": s, "fills": []} for n, s in
          db.execute("SELECT order_id, symbol FROM orders WHERE trader_id = ? ORDER BY order_id", (2,))]
by_id = {o["order_id"]: o for o in orders}

marks = ", ".join("?" * len(by_id))
for order_id, qty, price in db.execute(
        f"SELECT order_id, qty, price_cents FROM fills WHERE order_id IN ({marks}) ORDER BY fill_id", list(by_id)):
    by_id[order_id]["fills"].append((qty, price))

for order in orders:
    print(order)
print(marks, "|", len(seen), "queries")
```
```out
{'order_id': 1, 'symbol': 'AAPL', 'fills': [(60, 18720), (40, 18725)]}
{'order_id': 3, 'symbol': 'GLD', 'fills': [(20, 21410)]}
{'order_id': 4, 'symbol': 'NVDA', 'fills': []}
?, ?, ? | 2 queries
```

- `by_id` finds an order by its number, without searching through the list.
- `marks` is a text with one question mark per number: `?, ?, ?`. This is the one case where an f-string in a query is fine, because only question marks go into it. The values still travel separately.
- Two queries, for 3 orders or for 300.

Two things to know. `IN ()` with nothing inside is an error in SQL Server, so answer at once if the list is empty. And SQL Server takes at most 2,100 values per query, so cut very long lists into pieces.

How do you notice an N+1 in a finished program? Count the queries per request and write the number into the log. A page that needs 5 queries on Monday and 105 on Friday has one. In a loop, look for a line that calls the database or a repository.

## Both changes or none

A fill arrives. Two things have to happen: the fill is stored, and Ben's cash goes down. If the program fails in between, the books are wrong. `with db:` makes one **transaction** out of the block:

```py run
def book(db, order_id, trader_id, qty, price_cents):
    with db:
        db.execute("INSERT INTO fills (order_id, qty, price_cents) VALUES (?, ?, ?)", (order_id, qty, price_cents))
        db.execute("UPDATE traders SET cash_cents = cash_cents - ? WHERE trader_id = ?", (qty * price_cents, trader_id))
        cash = db.execute("SELECT cash_cents FROM traders WHERE trader_id = ?", (trader_id,)).fetchone()[0]
        if cash < 0:
            raise ValueError("not enough cash")

def show(db):
    print("fills:", db.execute("SELECT COUNT(*) FROM fills").fetchone()[0],
          "cash:", db.execute("SELECT cash_cents FROM traders WHERE trader_id = 2").fetchone()[0])

show(db)
book(db, 4, 2, 10, 12000)
show(db)
try:
    book(db, 4, 2, 1000, 12000)
except ValueError as error:
    print("refused:", error)
show(db)
```
```out
fills: 3 cash: 5000000
fills: 4 cash: 4880000
refused: not enough cash
fills: 4 cash: 4880000
```

- If the block ends normally, `with db:` calls `commit`: from now on the changes are real, for everybody.
- If an error leaves the block, it calls `rollback`: both changes disappear, also the `INSERT` that had worked. Then the error goes on to the caller.
- The second booking was too big. The number of fills and the cash are the same as before.

And without `with`? Then the changes wait for a `commit` that somebody has to write:

```py run
db.execute("UPDATE traders SET cash_cents = 0 WHERE trader_id = 2")
print(db.execute("SELECT cash_cents FROM traders WHERE trader_id = 2").fetchone()[0])
print("waiting for a commit:", db.in_transaction)

db.rollback()        # the same happens when the connection is closed without a commit
print(db.execute("SELECT cash_cents FROM traders WHERE trader_id = 2").fetchone()[0])
```
```out
0
waiting for a commit: True
5000000
```

Within the program everything looked fine, because a connection sees its own changes. But they were never saved. "It worked in my test and the next day it was gone" nearly always means a missing `commit`.

The opposite mistake is a `commit` inside every method of a repository. Then two methods can never belong together. So the rule is: **repositories do not commit. The function that knows the whole task does**, with one `with` around it.

> What `with` does exactly differs between packages. The one of SQLite does not close the connection, others do. Read it up once for yours. A web application opens or borrows one connection per request and gives it back at the end, usually in one dependency with `yield`.

**In an interview** you may be asked: "This page takes four seconds. The database shows only quick queries. What do you look for?" Name the N+1 problem, say that you would count the queries per request, and give the two ways out: a `JOIN`, or a second query with `IN`.

# Practice

## An order that is not there
easy | 5 | fetchone, None
part: Ask a question with values in it

Write `qty_of(db, order_id)`. It gives the quantity of an order, or `None` if there is no such order. At the moment it always answers for order 1.

```py given
import sqlite3
def new_db():
    db = sqlite3.connect(":memory:")
    db.executescript("""CREATE TABLE orders (order_id INTEGER PRIMARY KEY, symbol TEXT NOT NULL, qty INTEGER NOT NULL);
                        INSERT INTO orders VALUES (1, 'AAPL', 100), (2, 'AAPL', 50), (3, 'GLD', 20);""")
    return db
```
```py starter
def qty_of(db, order_id):
    row = db.execute("SELECT qty FROM orders WHERE order_id = 1").fetchone()
    return row[0]
```
```py tests
db = new_db()
qty_of(db, 1) == 100
qty_of(db, 3) == 20
qty_of(db, 99) == None
qty_of(db, "3 OR 1 = 1") == None
```

### Question
Two things are missing: the number has to come from outside, and somebody may ask for an order that does not exist. What does `fetchone()` give in that case?

### Logic
1. Write `?` where the number belongs, and give the value as the second argument: `(order_id,)`.
2. `fetchone()` gives `None` if no row fits. `None[0]` is an error.
3. So return `row[0]` only if there is a row.

### Code
```py
def qty_of(db, order_id):
    row = db.execute("SELECT qty FROM orders WHERE order_id = ?", (order_id,)).fetchone()
    return row[0] if row else None
```
The last test sends a text that would find every order if it became part of the query. With a placeholder it is only a strange value that fits no order.

## The trader with the apostrophe
easy | 5 | placeholder, f-string
kind: bug
part: Ask a question with values in it

The search works for Ben and Asha. For O'Hara the server answers with a 500. Click the line that causes it, then repair it.

```py given
import sqlite3
def new_db():
    db = sqlite3.connect(":memory:")
    db.executescript("""CREATE TABLE traders (trader_id INTEGER PRIMARY KEY, name TEXT NOT NULL);
                        INSERT INTO traders VALUES (2, 'Ben'), (3, 'Asha'), (6, 'O''Hara');""")
    return db
```
```py buggy
def find_trader(db, name):
    name = name.strip()
    row = db.execute(f"SELECT trader_id FROM traders WHERE name = '{name}'").fetchone()  #!bug
    if row is None:
        return None
    return row[0]
```
```py tests
db = new_db()
find_trader(db, "O'Hara") == 6
find_trader(db, " Ben ") == 2
find_trader(db, "Noor") == None
find_trader(db, "x' OR 'a' = 'a") == None
```

### Question
What does the finished query look like when the name is `O'Hara`? Count the apostrophes.

### Logic
1. The f-string makes `... WHERE name = 'O'Hara'`. The text ends after `O`, and `Hara'` is no SQL.
2. Do not remove the apostrophe and do not double it by hand. Take a placeholder without quotes: `name = ?`.
3. The value comes separately: `(name,)`.

### Code
```py
def find_trader(db, name):
    name = name.strip()
    row = db.execute("SELECT trader_id FROM traders WHERE name = ?", (name,)).fetchone()
    if row is None:
        return None
    return row[0]
```
The last test is an attack. With the f-string it finds a trader without knowing any name.

## Number three in the row
medium | 4 | columns, SELECT
kind: choice
part: Rows become objects

A report has worked for a year with these two lines. Last night a colleague added the column `account` to the table `fills`, between `order_id` and `qty`. No error appears anywhere.

```py
row = db.execute("SELECT * FROM fills WHERE fill_id = ?", (501,)).fetchone()
qty = row[2]
```

What happens this morning?

```choices
+ `qty` now holds the account | Position 2 is a different column since last night. The report calculates with it, and that is worse than an error.
- Nothing, a query remembers the columns it was written for | `*` means all columns of today, in the order of today.
- The query fails, because the number of columns has changed | A tuple with one more value is still a tuple. Nobody checks its length.
- `qty` is `None`, because the new column is empty | The value at position 2 may be empty or not. But it is the account in any case, and not the quantity.
```

### Question
What does `*` stand for, and when is that decided? What does `row[2]` know about names?

### Logic
1. `SELECT *` gives all columns that the table has at this moment.
2. `row[2]` is the third value, whatever it is called.
3. Between them there is nothing that could notice the change.

### Code
Name the columns in the query and read them by name: `row["qty"]`. Then a new column does not matter, and a missing one is an error with a clear message.

## A repository for the alerts
medium | 10 | repository, dataclass
part: Rows become objects

Finish the class. `Alert` and the table are given, prices are stored in cents.

- `add(user_id, symbol, price)` stores an alert and gives back the number of the new row. `price` is a `Decimal`
- `of_user(user_id)` gives a list of `Alert` objects, sorted by their number, with the price as a `Decimal`

The repository does not commit.

```py given
import sqlite3
from dataclasses import dataclass
from decimal import Decimal
@dataclass
class Alert:
    alert_id: int
    symbol: str
    price: Decimal
def new_db():
    db = sqlite3.connect(":memory:")
    db.executescript("""CREATE TABLE price_alerts (alert_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, symbol TEXT NOT NULL, price_cents INTEGER NOT NULL);
                        CREATE INDEX ix_alerts ON price_alerts (user_id, symbol);
                        INSERT INTO price_alerts VALUES (57, 3, 'GLD', 18000), (56, 2, 'AAPL', 20050), (55, 2, 'MSFT', 40000);""")
    return db
```
```py starter
class AlertRepository:
    def __init__(self, db):
        self.db = db

    def add(self, user_id, symbol, price):
        return 0

    def of_user(self, user_id):
        return []
```
```py tests
db = new_db(); alerts = AlertRepository(db)
alerts.of_user(2) == [Alert(55, "MSFT", Decimal("400")), Alert(56, "AAPL", Decimal("200.50"))]
alerts.of_user(1) == []
alerts.add(3, "NVDA", Decimal("125.25")) == 58
alerts.of_user(3) == [Alert(57, "GLD", Decimal("180")), Alert(58, "NVDA", Decimal("125.25"))]
type(alerts.of_user(3)[1].price).__name__ == "Decimal"
db.execute("SELECT price_cents FROM price_alerts WHERE alert_id = 58").fetchone()[0] == 12525
db.in_transaction == True
alerts.add(3, "SPY", Decimal("0.29")) == 59
alerts.of_user(3)[2].price == Decimal("0.29")
```

### Question
The outside speaks in `Decimal`, the table in whole cents. In which direction does each of the two methods translate?

### Logic
1. `add`: an `INSERT` with three placeholders. The cents are `int(price * 100)`, which is exact with a `Decimal`.
2. The new number is `cursor.lastrowid`.
3. `of_user`: a `SELECT` with `WHERE user_id = ?` and `ORDER BY alert_id`.
4. Build one `Alert` per row. The price is `Decimal(cents) / 100`.
5. No `commit` here. The caller decides when the whole task is done.

### Code
```py
class AlertRepository:
    def __init__(self, db):
        self.db = db

    def add(self, user_id, symbol, price):
        cursor = self.db.execute("INSERT INTO price_alerts (user_id, symbol, price_cents) VALUES (?, ?, ?)",
                                 (user_id, symbol, int(price * 100)))
        return cursor.lastrowid

    def of_user(self, user_id):
        rows = self.db.execute("SELECT alert_id, symbol, price_cents FROM price_alerts WHERE user_id = ? ORDER BY alert_id",
                               (user_id,))
        return [Alert(number, symbol, Decimal(cents) / 100) for number, symbol, cents in rows]
```
With a float, `int(0.29 * 100)` is 28. A cent disappears, and nobody sees an error. That is why the price arrives as a `Decimal`.

## How long does the page wait
easy | 4 | N+1, waiting
kind: number
part: One query instead of a hundred
answer: 502
unit: milliseconds

A page lists 250 orders. The code gets the list with one query, and then the name of the trader with one more query per order. A trip to the database and back takes 2 milliseconds. How long does the page wait for the database?

### Question
How many trips are there altogether? Do not forget the first one.

### Logic
1. One query for the list.
2. One more per order: 250.
3. 251 trips of 2 milliseconds each.

### Code
```py
print((1 + 250) * 2)
```
With a `JOIN` it is one trip: 2 milliseconds and a little more for the bigger answer. Nobody made the database faster for that.

## Orders with their fills
hard | 12 | N+1, IN, dictionary
part: One query instead of a hundred

`orders_with_fills(db, trader_id)` gives the right answer, but it asks the database once per order. Change it so that it needs **at most two queries**, for any number of orders. The answer stays the same: a list of dictionaries, sorted by `order_id`, each with its list `fills` of `(qty, price_cents)` in the order of `fill_id`. A trader without orders gets an empty list.

```py given
import sqlite3
def new_db():
    db = sqlite3.connect(":memory:")
    db.executescript("""CREATE TABLE orders (order_id INTEGER PRIMARY KEY, trader_id INTEGER NOT NULL, symbol TEXT NOT NULL);
                        CREATE TABLE fills (fill_id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, qty INTEGER NOT NULL, price_cents INTEGER NOT NULL);
                        CREATE INDEX ix_fills ON fills (order_id, price_cents);
                        INSERT INTO orders VALUES (1, 2, 'AAPL'), (2, 3, 'AAPL'), (3, 2, 'GLD'), (4, 2, 'NVDA');
                        INSERT INTO fills VALUES (501, 1, 60, 18730), (502, 2, 50, 18722), (503, 3, 20, 21410), (504, 1, 40, 18725);""")
    return db
```
```py starter
def orders_with_fills(db, trader_id):
    result = []
    for order_id, symbol in db.execute("SELECT order_id, symbol FROM orders WHERE trader_id = ? ORDER BY order_id", (trader_id,)).fetchall():
        fills = db.execute("SELECT qty, price_cents FROM fills WHERE order_id = ? ORDER BY fill_id", (order_id,)).fetchall()
        result.append({"order_id": order_id, "symbol": symbol, "fills": fills})
    return result
```
```py tests
def counted(db, trader_id): seen = []; db.set_trace_callback(seen.append); orders_with_fills(db, trader_id); db.set_trace_callback(None); return len(seen)
db = new_db()
orders_with_fills(db, 2) == [{"order_id": 1, "symbol": "AAPL", "fills": [(60, 18730), (40, 18725)]}, {"order_id": 3, "symbol": "GLD", "fills": [(20, 21410)]}, {"order_id": 4, "symbol": "NVDA", "fills": []}]
orders_with_fills(db, 3) == [{"order_id": 2, "symbol": "AAPL", "fills": [(50, 18722)]}]
orders_with_fills(db, 9) == []
counted(db, 2) <= 2
_ = db.executemany("INSERT INTO orders VALUES (?, 5, 'SPY')", [(n,) for n in range(100, 200)])
_ = db.executemany("INSERT INTO fills VALUES (?, ?, 1, 50000)", [(n + 1000, n) for n in range(100, 200)])
len(orders_with_fills(db, 5)) == 100
all(o["fills"] == [(1, 50000)] for o in orders_with_fills(db, 5)) == True
counted(db, 5) <= 2
```

### Question
After the first query you know all order numbers. How do you ask for the fills of all of them at once, and how does each fill find its order?

### Logic
1. Get the orders and build the result with an empty list `fills` in each dictionary.
2. If there are no orders, return the empty list at once.
3. Make a dictionary from `order_id` to the dictionary of the order.
4. One query for all fills: `WHERE order_id IN (?, ?, ...)`, with one question mark per order.
5. Go through the fills and append each to its order. An order without fills keeps its empty list.

### Code
```py
def orders_with_fills(db, trader_id):
    result = [{"order_id": order_id, "symbol": symbol, "fills": []} for order_id, symbol in
              db.execute("SELECT order_id, symbol FROM orders WHERE trader_id = ? ORDER BY order_id", (trader_id,))]
    if not result:
        return []
    by_id = {order["order_id"]: order for order in result}
    marks = ", ".join("?" * len(by_id))
    for order_id, qty, price in db.execute(
            f"SELECT order_id, qty, price_cents FROM fills WHERE order_id IN ({marks}) ORDER BY fill_id", list(by_id)):
        by_id[order_id]["fills"].append((qty, price))
    return result
```
Another good way: `JOIN` the fills with `orders` and keep `WHERE o.trader_id = ?`. Then you need no list of numbers. An inner `JOIN` alone, in one query, would lose order 4, which has no fills yet.

## Gone the next day
easy | 4 | commit, connection
kind: choice
part: Both changes or none

A script stores 400 prices and prints `SELECT COUNT(*)` at the end: 400. The next morning the table is empty, and there was no error. What is missing?

```choices
+ A `commit` before the script ended | The script sees its own changes, so the count was 400. When the connection was closed, they were thrown away.
- A `SELECT` after each `INSERT` to make sure of it | It would show the rows too. Seeing your own changes says nothing about whether they are saved.
- A bigger time limit for the connection | The script finished normally. Nothing ran out of time.
- An index on the table, so that the rows are found | An index makes a search quicker. It never decides whether a row is there.
```

### Question
Who can see a change before it is committed? And what happens to it when the line is closed?

### Logic
1. A connection sees its own changes at once.
2. For everybody else they exist only after the `commit`.
3. A connection that is closed without a `commit` gives them up.

### Code
Put the work into `with db:`. Then you cannot forget the `commit`, and an error in the middle leaves nothing behind.

## The file with one bad line
medium | 6 | transaction, import
kind: bug
part: Both changes or none

Every evening a file with fills is imported. If one line is bad, nothing of the file may be stored, so that somebody can repair it and import it again. But after yesterday's error, the first half was in the table, and after the second try everything was there twice. Click the line that causes it, then repair the function.

```py given
import sqlite3
def new_db():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE fills (order_id INTEGER NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0), price_cents INTEGER NOT NULL)")
    return db
```
```py buggy
def import_fills(db, rows):
    stored = 0
    for row in rows:
        with db:  #!bug
            db.execute("INSERT INTO fills (order_id, qty, price_cents) VALUES (?, ?, ?)", row)
            stored += 1
    return stored
```
```py tests
GOOD, BAD = [(1, 60, 18720), (1, 40, 18725), (3, 20, 21410)], [(1, 60, 18720), (1, 40, 18725), (3, -20, 21410)]
def attempt(db, rows): result = ["refused"]; exec("try: result[0] = import_fills(db, rows)\nexcept sqlite3.IntegrityError: pass"); return result[0]
def count(db): return db.execute("SELECT COUNT(*) FROM fills").fetchone()[0]
db = new_db()
attempt(db, BAD) == "refused"
count(db) == 0
attempt(db, GOOD) == 3
count(db) == 3
db.in_transaction == False
```

### Question
How many transactions does the function make for a file with three lines? How many should there be?

### Logic
1. `with db:` stands inside the loop, so every line is a transaction of its own and is saved at once.
2. When the third line fails, the first two are already committed.
3. Put `with db:` around the whole loop. Then there is one `commit` for the file, or one `rollback`.

### Code
```py
def import_fills(db, rows):
    stored = 0
    with db:
        for row in rows:
            db.execute("INSERT INTO fills (order_id, qty, price_cents) VALUES (?, ?, ?)", row)
            stored += 1
    return stored
```
It is quicker as well. Each `commit` waits until the data is safely on the disk, and one wait is less than ten thousand.

## Money from one to the other
hard | 11 | transaction, rollback
part: Both changes or none

Write `transfer(db, source, target, cents)`. It moves money from one trader to the other.

- It raises a `ValueError` if `cents` is not more than zero, if one of the two traders does not exist, or if the source has less than that
- After an error, **nothing** has changed
- After success, the change is committed

```py given
import sqlite3
def new_db():
    db = sqlite3.connect(":memory:")
    db.executescript("""CREATE TABLE traders (trader_id INTEGER PRIMARY KEY, name TEXT NOT NULL, cash_cents INTEGER NOT NULL);
                        INSERT INTO traders VALUES (2, 'Ben', 50000), (3, 'Asha', 80000);""")
    return db
```
```py starter
def transfer(db, source, target, cents):
    db.execute("UPDATE traders SET cash_cents = cash_cents - ? WHERE trader_id = ?", (cents, source))
    db.execute("UPDATE traders SET cash_cents = cash_cents + ? WHERE trader_id = ?", (cents, target))
```
```py tests
def cash(db): db.rollback(); return [c for c, in db.execute("SELECT cash_cents FROM traders ORDER BY trader_id")]
def attempt(db, *what): result = ["done"]; exec("try: transfer(db, *what)\nexcept ValueError: result[0] = 'ValueError'"); return result[0]
def waiting(db, *what): attempt(db, *what); return db.in_transaction
db = new_db()
attempt(db, 2, 3, 20000) == "done"
cash(db) == [30000, 100000]
attempt(db, 2, 3, 30001) == "ValueError"
cash(db) == [30000, 100000]
attempt(db, 2, 99, 100) == "ValueError"
waiting(db, 2, 99, 100) == False
cash(db) == [30000, 100000]
attempt(db, 99, 3, 100) == "ValueError"
cash(db) == [30000, 100000]
[attempt(db, 2, 3, 0), attempt(db, 2, 3, -500)] == ["ValueError", "ValueError"]
cash(db) == [30000, 100000]
attempt(db, 2, 3, 30000) == "done"
cash(db) == [0, 130000]
```

### Question
An `UPDATE` for trader 99 changes no row and gives no error. How can you find out how many rows it has changed? And what undoes the first `UPDATE` when the second one finds nobody?

### Logic
1. Check `cents <= 0` first and raise the error. A negative amount would take money from the target.
2. Open one `with db:` around everything that follows.
3. Take the money only if there is enough: `... WHERE trader_id = ? AND cash_cents >= ?`. The cursor has `rowcount`, the number of changed rows. If it is 0, raise the error.
4. Give the money to the target. If `rowcount` is 0, there is no such trader, so raise the error.
5. The error leaves the `with` block, and that means `rollback`. You do not have to undo anything by hand.

### Code
```py
def transfer(db, source, target, cents):
    if cents <= 0:
        raise ValueError("the amount must be more than zero")
    with db:
        taken = db.execute("UPDATE traders SET cash_cents = cash_cents - ? WHERE trader_id = ? AND cash_cents >= ?",
                           (cents, source, cents))
        if taken.rowcount == 0:
            raise ValueError("no such trader, or not enough cash")
        given = db.execute("UPDATE traders SET cash_cents = cash_cents + ? WHERE trader_id = ?", (cents, target))
        if given.rowcount == 0:
            raise ValueError("no such target")
```
The starter loses money: with target 99 Ben pays, and nobody gets it. An `UPDATE` that finds no row is not an error for the database. Whether it is one for you, only `rowcount` can tell.
