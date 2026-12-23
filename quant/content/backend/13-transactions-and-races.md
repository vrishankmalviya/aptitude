---
title: Two people at the same moment
about: Lost updates, checks that hold, versions with ETag, and what the database promises
minutes: 30
---

One request alone is easy to get right. But two tabs, two people or a page that is clicked twice send their requests at the same moment. Then code that passed every test sells shares that nobody has. In this module you see such a mistake happen step by step, and you learn three ways to prevent it. This topic is asked in nearly every backend interview, and on a trading desk it costs real money.

| Word | In plain words |
|---|---|
| race | the result depends on who is a little quicker |
| lost update | two people change the same row, and one of the changes disappears |
| lock | the database lets only one transaction at a row, the others wait |
| isolation level | how much a transaction may notice of the others |
| version | a number in the row that grows with every change |
| deadlock | two transactions wait for each other, and none can go on |

## The change that disappears

To watch two requests at once, the examples let them take turns. `yield` means: stop here, and the other one goes on. In a real server nobody writes these stops. The operating system makes them, at any place, whenever it likes.

```py given
import sqlite3
from itertools import zip_longest

def new_db():
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.executescript("""
    CREATE TABLE accounts (account_id INTEGER PRIMARY KEY, name TEXT NOT NULL, cash INTEGER NOT NULL);
    CREATE TABLE orders (order_id INTEGER PRIMARY KEY, trader_id INTEGER NOT NULL, symbol TEXT NOT NULL,
                         limit_cents INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', version INTEGER NOT NULL DEFAULT 1);
    INSERT INTO accounts VALUES (2, 'Ben', 1000), (3, 'Asha', 5000);
    INSERT INTO orders (trader_id, symbol, limit_cents) VALUES (2, 'AAPL', 18700), (2, 'GLD', 21400), (3, 'NVDA', 12500);
    """)
    return db

def take_turns(*requests):
    for _ in zip_longest(*requests):      # a step of the first, a step of the second, and so on
        pass

db = new_db()
```

Ben has 1,000 dollars. The page is open in two tabs, and Ben buys in both, for 600 and for 700:

```py run
def buy(who, amount):
    cash = db.execute("SELECT cash FROM accounts WHERE account_id = 2").fetchone()[0]
    print(who, "reads", cash)
    yield
    if cash < amount:
        print(who, "is refused")
        return
    db.execute("UPDATE accounts SET cash = ? WHERE account_id = 2", (cash - amount,))
    print(who, "writes", cash - amount)

take_turns(buy("tab 1", 600), buy("tab 2", 700))
print("in the table:", db.execute("SELECT cash FROM accounts WHERE account_id = 2").fetchone()[0])
```
```out
tab 1 reads 1000
tab 2 reads 1000
tab 1 writes 400
tab 2 writes 300
in the table: 300
```

- Both read 1,000. Both checks are right at that moment.
- Tab 1 writes 400. Tab 2 knows nothing of it and writes 300 over it.
- Ben has bought for 1,300 dollars with 1,000, and the table says that 300 are left. The first purchase was never paid. This is a **lost update**.

The pattern is always the same: **read, decide in Python, write back**. Between the reading and the writing there is a gap, and what you have read may be old.

Many people now think: "I put a transaction around it." With the usual settings that does **not** help. A transaction makes sure that both changes count or none. It does not stop another one from reading the same 1,000. In SQL Server, a plain `SELECT` gives up its lock as soon as the row is read.

## Check and change in one statement

The first way out is the best one, whenever it is possible: do not read at all. Let the database check and calculate in the `UPDATE` itself:

```py run
def buy(who, amount):
    yield
    done = db.execute("UPDATE accounts SET cash = cash - ? WHERE account_id = 2 AND cash >= ?", (amount, amount))
    print(who, "bought" if done.rowcount == 1 else "is refused")

take_turns(buy("tab 1", 600), buy("tab 2", 700))
print("in the table:", db.execute("SELECT cash FROM accounts WHERE account_id = 2").fetchone()[0])
```
```out
tab 1 bought
tab 2 is refused
in the table: 400
```

- `cash = cash - ?` calculates with the value that is in the row **now**, not with one that was read before.
- `AND cash >= ?` is the check. If there is not enough, no row fits, and nothing changes.
- `rowcount` tells you which of the two happened: 1 or 0 changed rows.

Why is there no gap here? The database locks a row while it changes it. The second `UPDATE` waits until the first transaction has ended, and then it looks at the new value.

The same idea for new rows: "is this reference already there? No? Then insert it" has the same gap. Two requests both hear no. So do not ask. Put a `UNIQUE` on the column, insert, and catch the error of the one who comes second.

## A version for every row

Sometimes the gap cannot be closed, because a person sits in it. Ben opens order 1, thinks for five minutes and saves a new limit. In between, Asha has changed the same order. Nobody can lock a row for five minutes. Instead every row gets a number that grows with each change, and the `UPDATE` says which version it means:

```py run
def save_limit(who, order_id, version, limit_cents):
    done = db.execute("UPDATE orders SET limit_cents = ?, version = version + 1 WHERE order_id = ? AND version = ?",
                      (limit_cents, order_id, version))
    print(who, "saved" if done.rowcount == 1 else "is too late, somebody else has changed it")

version = db.execute("SELECT version FROM orders WHERE order_id = 1").fetchone()[0]
save_limit("Asha", 1, version, 18600)
save_limit("Ben ", 1, version, 18900)
print(db.execute("SELECT limit_cents, version FROM orders WHERE order_id = 1").fetchone())
```
```out
Asha saved
Ben  is too late, somebody else has changed it
(18600, 2)
```

Both had loaded version 1. Asha saved first and made it version 2. Ben's `UPDATE` looks for version 1 and finds nothing. Ben gets a message, loads the order again, and decides anew. This is called **optimistic locking**: you do not lock, you hope that nothing happens, and you notice if it did. SQL Server even has a column type for it, `rowversion`, which changes by itself with every update of the row.

HTTP has its own words for this. The answer to a `GET` carries the version in the header `ETag`. The browser sends it back in the header `If-Match`, which means: do this only if it is still this version.

```py run
from typing import Annotated
from fastapi import FastAPI, Header, HTTPException, Response
from fastapi.testclient import TestClient
from pydantic import BaseModel

app = FastAPI()

class NewLimit(BaseModel):
    limit_cents: int

@app.get("/orders/{order_id}")
def read_order(order_id: int, response: Response):
    limit_cents, version = db.execute("SELECT limit_cents, version FROM orders WHERE order_id = ?", (order_id,)).fetchone()
    response.headers["ETag"] = f'"{version}"'
    return {"limit_cents": limit_cents}

@app.put("/orders/{order_id}")
def change_order(order_id: int, new: NewLimit, if_match: Annotated[str, Header()]):
    done = db.execute("UPDATE orders SET limit_cents = ?, version = version + 1 WHERE order_id = ? AND version = ?",
                      (new.limit_cents, order_id, int(if_match.strip('"'))))
    if done.rowcount == 0:
        raise HTTPException(412, "Somebody else has changed this order. Load it again.")
    return {"limit_cents": new.limit_cents}

page = TestClient(app)
etag = page.get("/orders/1").headers["ETag"]
print("ETag:", etag)
print(page.put("/orders/1", json={"limit_cents": 18600}, headers={"If-Match": etag}).status_code)
answer = page.put("/orders/1", json={"limit_cents": 18900}, headers={"If-Match": etag})
print(answer.status_code, answer.json())
```
```out
ETag: "1"
200
412 {'detail': 'Somebody else has changed this order. Load it again.'}
```

- The quotes belong to an `ETag`. That is why the version is written as `"1"` and stripped again.
- `Header()` with the name `if_match` reads the header `If-Match`.
- **412** means Precondition Failed: your condition no longer holds.

| Code | When |
|---|---|
| 409 Conflict | the request does not fit the state of the thing, for example cancelling an order that is filled |
| 412 Precondition Failed | the version in `If-Match` is old |
| 428 Precondition Required | the header is missing, and you insist on it |

## What the database promises

Some rules are not about one row. "A trader may have at most three open orders." You count, and if there are fewer than three, you insert:

```py run
def open_order(who, symbol):
    count = db.execute("SELECT COUNT(*) FROM orders WHERE trader_id = 2 AND status = 'open'").fetchone()[0]
    print(who, "counts", count)
    yield
    if count < 3:
        db.execute("INSERT INTO orders (trader_id, symbol, limit_cents) VALUES (2, ?, 100)", (symbol,))

take_turns(open_order("tab 1", "SPY"), open_order("tab 2", "MSFT"))
print("open now:", db.execute("SELECT COUNT(*) FROM orders WHERE trader_id = 2 AND status = 'open'").fetchone()[0])
```
```out
tab 1 counts 2
tab 2 counts 2
open now: 4
```

Four open orders. No row was changed twice, so a version does not help. How much a transaction notices of the others is set by the **isolation level**:

| Level | What it promises |
|---|---|
| `READ COMMITTED` | you never see changes that are not committed. The default in SQL Server and PostgreSQL. All the mistakes of this module can happen |
| `REPEATABLE READ` | a row you have read stays the same until you are done. New rows may still appear |
| `SNAPSHOT` | you see everything as it was at your start. If somebody else changed the row you change, you get an error |
| `SERIALIZABLE` | the result is as if the transactions ran one after the other. The safest, with the most waiting |

`SERIALIZABLE` solves the case of the three orders, but it can slow everything down. A more exact tool is to lock **one** row that everybody has to pass. All of these orders belong to Ben, so take the row of Ben:

```tsql
BEGIN TRANSACTION;

SELECT name FROM traders WITH (UPDLOCK) WHERE trader_id = @trader_id;

IF (SELECT COUNT(*) FROM orders WHERE trader_id = @trader_id AND status = 'open') < 3
    INSERT INTO orders (trader_id, symbol, limit_cents) VALUES (@trader_id, @symbol, @limit_cents);

COMMIT;
```

`WITH (UPDLOCK)` says: I read this row, and I keep it until my transaction ends. The second tab wants the same row and waits in this line. When its turn comes, the new order is there and is counted. Asha has another row and does not wait. PostgreSQL writes it as `SELECT ... FOR UPDATE`.

Locks have a price. Transaction A holds the row of Ben and wants the one of Asha. Transaction B holds Asha and wants Ben. Both would wait for ever. This is a **deadlock**. The database notices it, ends one of the two with an error (number 1205 in SQL Server) and lets the other go on. Two habits keep it rare and harmless:

- Take rows always in the same order, for example the smaller number first.
- Keep transactions short, and **repeat the whole transaction** if it was the victim. Nothing of it has been saved, so a second try is safe.

**In an interview**: "Two users withdraw money at the same moment. What can happen, and what do you do?" Describe the lost update with two reads and two writes. Then name the ways out in this order: one `UPDATE` with the condition in it, a version column if a person thinks in between, a lock with `UPDLOCK` or `FOR UPDATE` if the rule covers several rows. And say that a transaction alone is not enough at `READ COMMITTED`.

# Practice

## Two tabs and one stock
easy | 4 | lost update
kind: trace
part: The change that disappears

Two requests read the same row, then both write. What does the program print?

```py trace
stock = 10
seen_by_ben = stock
seen_by_asha = stock
stock = seen_by_ben - 3
print(stock)
stock = seen_by_asha - 4
print(stock)
print(10 - 3 - 4)
```
```out
7
6
3
```

### Question
Which number does Asha calculate with? Is Ben's change in it?

### Logic
1. Both read 10 before anybody writes.
2. Ben writes 7.
3. Asha still knows only the 10 and writes 6 over it.
4. The last line is what would have been right.

### Code
Three shares are sold and still counted. In the log both requests look perfect. You find such a mistake only when somebody counts the shares.

## A transaction around it
medium | 4 | transaction, READ COMMITTED
kind: choice
part: The change that disappears

An AI tool repairs the purchase like this, in SQL Server with the usual settings:

```text
BEGIN TRANSACTION
SELECT cash ...          (read 1000)
the program checks: 1000 >= 700
UPDATE accounts SET cash = 300 ...
COMMIT
```

Is the lost update gone?

```choices
+ No, two of them can still both read 1000 | At `READ COMMITTED` the `SELECT` lets go of the row at once. The second transaction reads it before the first one writes.
- Yes, a transaction keeps all others away until it ends | It only keeps others away from rows it has **changed**. This row was only read so far.
- Yes, because the `COMMIT` checks whether the 1000 still holds | The `COMMIT` checks nothing of this kind. It makes the changes real.
- No, because `UPDATE` does not work inside a transaction | It works there very well. The trouble is the number 300, which comes from an old reading.
```

### Question
What does a transaction promise? All or nothing, or nobody else?

### Logic
1. "All or nothing" is about your own changes. That promise is kept.
2. The row is locked from the moment it is **written**, not from the moment it is read.
3. So both can read 1000, and the second `UPDATE` waits a moment and then writes its old result.

### Code
With `WITH (UPDLOCK)` on the `SELECT` it would hold. Better: no `SELECT` at all, but `SET cash = cash - 700 WHERE ... AND cash >= 700`.

## Shares to borrow
medium | 9 | atomic update, rowcount
part: Check and change in one statement

Before a trader sells short, the desk reserves borrowed shares. `reserve(db, symbol, qty)` takes `qty` from the pool and returns `True`. If there are not enough, or the symbol is unknown, it changes nothing and returns `False`. The version below has a gap. The tests let somebody else reserve shares exactly in this gap.

```py given
import sqlite3
def fill(db):
    db.executescript("""CREATE TABLE borrow_pool (symbol TEXT PRIMARY KEY, shares INTEGER NOT NULL);
                        INSERT INTO borrow_pool VALUES ('AAPL', 100), ('GLD', 30);""")
    return db
```
```py starter
def reserve(db, symbol, qty):
    row = db.execute("SELECT shares FROM borrow_pool WHERE symbol = ?", (symbol,)).fetchone()
    if row is None or row[0] < qty:
        return False
    db.execute("UPDATE borrow_pool SET shares = ? WHERE symbol = ?", (row[0] - qty, symbol))
    return True
```
```py tests
class Unlucky(sqlite3.Connection):
    others = 0
    def execute(self, query, values=()):
        answer = super().execute(query, values)
        if self.others and query.strip().upper().startswith("SELECT"):
            super().execute("UPDATE borrow_pool SET shares = shares - ? WHERE symbol = 'AAPL'", (self.others,))
            self.taken, self.others = self.others, 0
        return answer
def left(db, symbol): return sqlite3.Connection.execute(db, "SELECT shares FROM borrow_pool WHERE symbol = ?", (symbol,)).fetchone()[0]
def lost_shares(others, qty): db = fill(sqlite3.connect(":memory:", factory=Unlucky)); db.others = others; db.taken = 0; mine = qty if reserve(db, "AAPL", qty) else 0; return 100 - db.taken - mine - left(db, "AAPL")
db = fill(sqlite3.connect(":memory:"))
[reserve(db, "AAPL", 60), left(db, "AAPL")] == [True, 40]
[reserve(db, "AAPL", 41), left(db, "AAPL")] == [False, 40]
[reserve(db, "AAPL", 40), left(db, "AAPL")] == [True, 0]
[reserve(db, "XYZ", 1), reserve(db, "GLD", 30)] == [False, True]
lost_shares(others=80, qty=50) == 0
lost_shares(others=20, qty=50) == 0
def below_zero(): db = fill(sqlite3.connect(":memory:", factory=Unlucky)); db.others = 80; reserve(db, "AAPL", 50); return left(db, "AAPL") < 0
below_zero() == False
```

### Question
Where is the gap? Which two lines of SQL can become one, so that the check and the change happen together?

### Logic
1. Between the `SELECT` and the `UPDATE`, somebody else can take shares.
2. Put the check into the `UPDATE`: `WHERE symbol = ? AND shares >= ?`.
3. Calculate with the column: `shares = shares - ?`.
4. `rowcount` is 1 if there was enough, and 0 if not. An unknown symbol gives 0 as well.

### Code
```py
def reserve(db, symbol, qty):
    done = db.execute("UPDATE borrow_pool SET shares = shares - ? WHERE symbol = ? AND shares >= ?", (qty, symbol, qty))
    return done.rowcount == 1
```
It is shorter, quicker and right. With `shares = shares - ?` but without the condition the count would be right too, but it could go below zero.

## The quote for one client
medium | 7 | T-SQL, atomic update
lang: tsql
avoid: \bif\b, \bexists\b
part: Check and change in one statement

The desk offers quotes, and each quote can be accepted by one client only. Write the procedure `dbo.accept_quote` with `@quote_id` and `@client_id`. It sets `taken_by`, but only if nobody has the quote yet. Then it returns one row with one column `accepted`: 1 or 0. Do it without a check beforehand.

```tsql setup
CREATE TABLE quotes (quote_id INT PRIMARY KEY, symbol VARCHAR(10) NOT NULL, price DECIMAL(12,4) NOT NULL, taken_by INT NULL);
INSERT INTO quotes VALUES (1, 'AAPL', 187.25, NULL), (2, 'GLD', 214.10, NULL), (3, 'NVDA', 125.00, 11);
```
```tsql starter
CREATE PROCEDURE dbo.accept_quote
    @quote_id INT,
    @client_id INT
AS
SELECT 0 AS accepted;
```
```tsql verify
EXEC dbo.accept_quote @quote_id = 1, @client_id = 11;
EXEC dbo.accept_quote @quote_id = 1, @client_id = 12;
EXEC dbo.accept_quote @client_id = 12, @quote_id = 2;
EXEC dbo.accept_quote @quote_id = 3, @client_id = 12;
EXEC dbo.accept_quote @quote_id = 99, @client_id = 12;
SELECT quote_id, taken_by FROM dbo.quotes ORDER BY quote_id;
```

### Question
Two clients click in the same second. What must be true of the row at the moment when it is changed?

### Logic
1. One `UPDATE` that sets `taken_by = @client_id`.
2. Its `WHERE` names the quote **and** says `taken_by IS NULL`.
3. Directly after it, `@@ROWCOUNT` holds the number of changed rows: 1 or 0.
4. Return it with `SELECT @@ROWCOUNT AS accepted`.

### Code
```tsql
CREATE PROCEDURE dbo.accept_quote
    @quote_id INT,
    @client_id INT
AS
UPDATE dbo.quotes
SET taken_by = @client_id
WHERE quote_id = @quote_id AND taken_by IS NULL;

SELECT @@ROWCOUNT AS accepted;
```
`@@ROWCOUNT` belongs to the last statement. If you put anything between the `UPDATE` and this line, even a `SET`, it is about that one.

## Only if it is still the same
hard | 13 | ETag, If-Match, 412, 428
part: A version for every row

The risk limits of the desk are changed by several people. At the moment the last one wins, and nobody notices. Change both endpoints:

- `GET /limits/{symbol}` also sends the header `ETag` with the version in quotes, for example `"3"`
- `PUT` without `If-Match` is refused with 428
- `PUT` with an old version is refused with 412, and nothing changes
- if it fits, the limit is saved, the version grows by 1, and the answer carries the new `ETag`
- an unknown symbol is a 404 in both

```py given
from typing import Annotated
from fastapi import FastAPI, Header, HTTPException, Response
from pydantic import BaseModel
LIMITS = {"AAPL": {"max_shares": 500, "version": 3}, "GLD": {"max_shares": 80, "version": 1}}
class NewLimit(BaseModel):
    max_shares: int
app = FastAPI()
```
```py starter
@app.get("/limits/{symbol}")
def read_limit(symbol: str, response: Response):
    if symbol not in LIMITS:
        raise HTTPException(404, "No such symbol")
    return {"max_shares": LIMITS[symbol]["max_shares"]}

@app.put("/limits/{symbol}")
def change_limit(symbol: str, new: NewLimit, response: Response):
    if symbol not in LIMITS:
        raise HTTPException(404, "No such symbol")
    LIMITS[symbol]["max_shares"] = new.max_shares
    return {"max_shares": new.max_shares}
```
```py tests
from fastapi.testclient import TestClient
page = TestClient(app)
def put(symbol, shares, **headers): return page.put(f"/limits/{symbol}", json={"max_shares": shares}, headers=headers)
def tag(answer): return answer.headers.get("etag")
tag(page.get("/limits/AAPL")) == '"3"'
page.get("/limits/AAPL").json() == {"max_shares": 500}
put("AAPL", 400).status_code == 428
put("AAPL", 400, **{"If-Match": '"2"'}).status_code == 412
page.get("/limits/AAPL").json()["max_shares"] == 500
tag(page.get("/limits/AAPL")) == '"3"'
first = put("AAPL", 400, **{"If-Match": '"3"'})
[first.status_code, first.json(), tag(first)] == [200, {"max_shares": 400}, '"4"']
put("AAPL", 900, **{"If-Match": '"3"'}).status_code == 412
page.get("/limits/AAPL").json()["max_shares"] == 400
put("GLD", 90, **{"If-Match": tag(page.get("/limits/GLD"))}).status_code == 200
put("XYZ", 1, **{"If-Match": '"1"'}).status_code == 404
page.get("/limits/XYZ").status_code == 404
```

### Question
What does the client have to bring along, so that you can see which version was on the screen? What are the four answers that are possible, and in which order do you check?

### Logic
1. `GET`: `response.headers["ETag"] = f'"{version}"'`.
2. `PUT` gets the parameter `if_match: Annotated[str | None, Header()] = None`. With `None` as default, FastAPI lets a missing header through, and you can answer 428 yourself.
3. Check in this order: unknown symbol 404, no header 428, wrong version 412.
4. Compare the texts: `if_match != f'"{version}"'`. Then a strange value is a 412 too, and nothing can crash.
5. Save, raise the version by 1, and send the new `ETag`.

### Code
```py
def etag(symbol):
    return f'"{LIMITS[symbol]["version"]}"'

@app.get("/limits/{symbol}")
def read_limit(symbol: str, response: Response):
    if symbol not in LIMITS:
        raise HTTPException(404, "No such symbol")
    response.headers["ETag"] = etag(symbol)
    return {"max_shares": LIMITS[symbol]["max_shares"]}

@app.put("/limits/{symbol}")
def change_limit(symbol: str, new: NewLimit, response: Response, if_match: Annotated[str | None, Header()] = None):
    if symbol not in LIMITS:
        raise HTTPException(404, "No such symbol")
    if if_match is None:
        raise HTTPException(428, "Send the version you have seen in If-Match")
    if if_match != etag(symbol):
        raise HTTPException(412, "Somebody else has changed this limit. Load it again.")
    LIMITS[symbol]["max_shares"] = new.max_shares
    LIMITS[symbol]["version"] += 1
    response.headers["ETag"] = etag(symbol)
    return {"max_shares": new.max_shares}
```
With a database the comparison belongs into the `UPDATE`: `WHERE symbol = ? AND version = ?`. If you load the row and compare in Python, the old gap is back, only smaller.

## The check that comes too early
hard | 8 | version, race
kind: bug
part: A version for every row

This function already has versions. Still, a change of Asha disappeared last week. The tests let somebody else save exactly between the first query and the second. Click the line that lets it happen, then repair the function. The three answers stay the same.

```py given
import sqlite3
def fill(db):
    db.executescript("""CREATE TABLE orders (order_id INTEGER PRIMARY KEY, limit_cents INTEGER NOT NULL, version INTEGER NOT NULL);
                        INSERT INTO orders VALUES (1, 18700, 1), (2, 21400, 5);""")
    return db
```
```py buggy
def change_limit(db, order_id, version, limit_cents):
    row = db.execute("SELECT version FROM orders WHERE order_id = ?", (order_id,)).fetchone()
    if row is None:
        return "not found"
    if row[0] != version:
        return "too late"
    db.execute("UPDATE orders SET limit_cents = ?, version = version + 1 WHERE order_id = ?", (limit_cents, order_id))  #!bug
    return "saved"
```
```py tests
class Unlucky(sqlite3.Connection):
    asha = False
    def execute(self, query, values=()):
        answer = super().execute(query, values)
        if self.asha and query.strip().upper().startswith("SELECT"):
            super().execute("UPDATE orders SET limit_cents = 18600, version = version + 1 WHERE order_id = 1")
            self.asha = False
        return answer
def row(db, order_id): return sqlite3.Connection.execute(db, "SELECT limit_cents, version FROM orders WHERE order_id = ?", (order_id,)).fetchone()
db = fill(sqlite3.connect(":memory:"))
[change_limit(db, 2, 5, 21500), row(db, 2)] == ["saved", (21500, 6)]
[change_limit(db, 2, 5, 21900), row(db, 2)] == ["too late", (21500, 6)]
change_limit(db, 99, 1, 100) == "not found"
unlucky = fill(sqlite3.connect(":memory:", factory=Unlucky)); unlucky.asha = True
answer = change_limit(unlucky, 1, 1, 18900)
(answer, row(unlucky, 1)) in [("too late", (18600, 2)), ("saved", (18900, 2))]
```

### Question
The function compares the version. At which moment does it compare, and at which moment does it write?

### Logic
1. The comparison in Python uses a version that was read a moment ago.
2. The `UPDATE` does not say which version it means. It writes over everything.
3. Add `AND version = ?` to the `UPDATE`, and look at `rowcount`. If it is 0, somebody was quicker.
4. The first check may stay, to tell "not found" from "too late".

### Code
```py
def change_limit(db, order_id, version, limit_cents):
    row = db.execute("SELECT version FROM orders WHERE order_id = ?", (order_id,)).fetchone()
    if row is None:
        return "not found"
    done = db.execute("UPDATE orders SET limit_cents = ?, version = version + 1 WHERE order_id = ? AND version = ?",
                      (limit_cents, order_id, version))
    return "saved" if done.rowcount == 1 else "too late"
```
A test with one user can never find this. You have to build the bad moment yourself, as the tests here do.

## Three open orders at most
hard | 12 | T-SQL, UPDLOCK
lang: tsql
uses: updlock
part: What the database promises

Write the procedure `dbo.open_order` with `@trader_id` and `@symbol`. A trader may have at most three open orders. If there are fewer, store the order (`status` is `open`) and return one row with the column `result` = `stored`. Otherwise return `refused`. Two requests at the same moment must not get past the rule together: lock the row of the trader first. An unknown trader is `refused` too.

```tsql setup
CREATE TABLE traders (trader_id INT PRIMARY KEY, name VARCHAR(30) NOT NULL);
CREATE TABLE orders (order_id INT IDENTITY(1,1) PRIMARY KEY, trader_id INT NOT NULL REFERENCES traders (trader_id), symbol VARCHAR(10) NOT NULL, status VARCHAR(10) NOT NULL);
INSERT INTO traders VALUES (2, 'Ben'), (3, 'Asha'), (4, 'Noor');
INSERT INTO orders (trader_id, symbol, status) VALUES (2, 'AAPL', 'open'), (2, 'GLD', 'open'), (2, 'NVDA', 'filled'), (3, 'SPY', 'open'), (3, 'AAPL', 'open'), (3, 'MSFT', 'open');
```
```tsql starter
CREATE PROCEDURE dbo.open_order
    @trader_id INT,
    @symbol VARCHAR(10)
AS
INSERT INTO dbo.orders (trader_id, symbol, status) VALUES (@trader_id, @symbol, 'open');
SELECT 'stored' AS result;
```
```tsql verify
EXEC dbo.open_order @trader_id = 2, @symbol = 'SPY';
EXEC dbo.open_order @trader_id = 2, @symbol = 'MSFT';
EXEC dbo.open_order @trader_id = 3, @symbol = 'GLD';
EXEC dbo.open_order @symbol = 'GLD', @trader_id = 4;
EXEC dbo.open_order @trader_id = 99, @symbol = 'GLD';
SELECT trader_id, symbol, status FROM dbo.orders ORDER BY trader_id, symbol, status;
SELECT @@TRANCOUNT AS transactions_left_open;
```

### Question
Which one row do all orders of the same trader have in common? Until when does your transaction have to hold it?

### Logic
1. `BEGIN TRANSACTION`, because the lock is held until the transaction ends.
2. `SELECT @name = name FROM dbo.traders WITH (UPDLOCK) WHERE trader_id = @trader_id`. Reading into a variable returns no extra result. If `@name` stays `NULL`, there is no such trader.
3. Count the open orders of this trader. Now nobody else can insert one through this procedure.
4. Fewer than three: `INSERT` and `stored`. Otherwise `refused`.
5. `COMMIT` in every case. A transaction that is left open keeps the lock.

### Code
```tsql
CREATE PROCEDURE dbo.open_order
    @trader_id INT,
    @symbol VARCHAR(10)
AS
BEGIN
    DECLARE @name VARCHAR(30), @result VARCHAR(10) = 'refused';
    BEGIN TRANSACTION;

    SELECT @name = name FROM dbo.traders WITH (UPDLOCK) WHERE trader_id = @trader_id;

    IF @name IS NOT NULL AND (SELECT COUNT(*) FROM dbo.orders WHERE trader_id = @trader_id AND status = 'open') < 3
    BEGIN
        INSERT INTO dbo.orders (trader_id, symbol, status) VALUES (@trader_id, @symbol, 'open');
        SET @result = 'stored';
    END;

    COMMIT;
    SELECT @result AS result;
END;
```
The lock only works if **every** piece of code that adds orders takes it. That is a good reason for one procedure, and against an `INSERT` in five places. In real code, add `SET XACT_ABORT ON`, so that an error ends the transaction as well.

## The victim tries again
medium | 8 | deadlock, retry
part: What the database promises

Write `with_retry(work, tries=3)`. It calls `work()` and returns its result. If `work` raises a `DeadlockError`, it is called again, at most `tries` times altogether. If the last try fails too, the error goes on to the caller. Every other error goes on at once, without a second try.

```py given
class DeadlockError(Exception):
    """The database has chosen this transaction as the victim. Nothing of it was saved."""
```
```py starter
def with_retry(work, tries=3):
    return work()
```
```py tests
def script(*steps): calls = []; it = iter(steps); return calls, lambda: (calls.append(1), step(next(it)))[1]
def step(what): return what if not isinstance(what, Exception) else throw(what)
def throw(error): raise error
def outcome(work, **options): result = [None]; exec("try: result[0] = with_retry(work, **options)\nexcept Exception as e: result[0] = type(e).__name__"); return result[0]
calls, work = script("saved")
[outcome(work), len(calls)] == ["saved", 1]
calls, work = script(DeadlockError(), "saved")
[outcome(work), len(calls)] == ["saved", 2]
calls, work = script(DeadlockError(), DeadlockError(), "saved")
[outcome(work), len(calls)] == ["saved", 3]
calls, work = script(*[DeadlockError() for _ in range(9)])
[outcome(work), len(calls)] == ["DeadlockError", 3]
calls, work = script(*[DeadlockError() for _ in range(9)])
[outcome(work, tries=5), len(calls)] == ["DeadlockError", 5]
calls, work = script(ValueError("not enough cash"), "saved")
[outcome(work), len(calls)] == ["ValueError", 1]
calls, work = script(DeadlockError(), ValueError("not enough cash"), "saved")
[outcome(work), len(calls)] == ["ValueError", 2]
```

### Question
Which error means "bad luck, try again", and which one means "this will never work"? What should the caller see after the last try?

### Logic
1. A loop: `for attempt in range(1, tries + 1)`.
2. In the `try`, `return work()`. If it works, the loop is over.
3. `except DeadlockError`: if `attempt == tries`, `raise` without anything behind it passes the same error on. Otherwise the loop goes on.
4. No `except` for other errors. "Not enough cash" will not get better by asking again.

### Code
```py
def with_retry(work, tries=3):
    for attempt in range(1, tries + 1):
        try:
            return work()
        except DeadlockError:
            if attempt == tries:
                raise
```
`work` has to be the **whole** transaction, from the first `SELECT` on. If you repeat only the last statement, you work with values that were read before the deadlock. In real code, wait a few milliseconds between two tries.

## Which level promises what
medium | 5 | isolation levels
kind: match
part: What the database promises
labels: READ COMMITTED | SNAPSHOT | SERIALIZABLE

Which isolation level fits each sentence?

```pairs
the default in SQL Server: no uncommitted changes, but the same query may give two results => READ COMMITTED | Between your two queries somebody else can commit.
the result is as if the transactions had run one after the other => SERIALIZABLE | This also covers rows that do not exist yet, such as a fourth order.
a long report sees all tables as they were when it started, and blocks nobody => SNAPSHOT | It reads older versions of the rows, which the database keeps for this.
two people change the same row, and the second one gets an error instead of overwriting => SNAPSHOT | The database notices that the row has changed since your start.
the safest one, and the one with the most waiting => SERIALIZABLE | It keeps others away from everything that could change your result.
both read a balance of 1000, both write their own result, and nobody gets an error => READ COMMITTED | This is the lost update from the beginning of this module.
```

### Question
Ask for each level: what can another transaction change while mine is running, and do I see it?

### Logic
1. `READ COMMITTED` protects you only from changes that may still be undone.
2. `SNAPSHOT` gives you a photo of the start.
3. `SERIALIZABLE` lets you work as if you were alone.

### Code
Most teams stay with the default and protect the few critical places by hand: with a condition in the `UPDATE`, a version, or a lock. So it is important to know where these places are. Look for a `SELECT`, an `if`, and an `UPDATE` in this order.
