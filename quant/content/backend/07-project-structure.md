---
title: From one file to a project
about: Split a growing service into parts that you can read, test and swap one by one
minutes: 25
---

Every backend begins as one file. At 100 lines that is right. At 2,000 lines nobody dares to change anything, because everything touches everything. In this module you split a service into four parts with clear jobs. You do not do that for beauty: afterwards you can test the rules of the desk in a millisecond, without a web server and without a database.

| Word | In plain words |
|---|---|
| layer | a part of the program with one job, that only talks to its neighbours |
| router | a group of endpoints in a file of their own |
| service | the part with the rules of your business |
| repository | the part that reads and writes the database, and the only one that knows SQL |
| dependency | something a part needs to do its work, such as a database |

## What is wrong with one function

This endpoint works. Read it and count how many different jobs it does:

```py given
import sqlite3
from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel

def new_db():
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, trader TEXT, symbol TEXT, quantity INTEGER)")
    return db

class NewOrder(BaseModel):
    trader: str
    symbol: str
    quantity: int
```

```py run
app, db = FastAPI(), new_db()

@app.post("/orders", status_code=201)
def new_order(order: NewOrder):
    open_now = db.execute("SELECT COALESCE(SUM(quantity), 0) FROM orders WHERE trader = ? AND symbol = ?",
                          (order.trader, order.symbol)).fetchone()[0]
    if open_now + order.quantity > 500:
        raise HTTPException(409, f"Limit is 500, {open_now} are open")
    number = db.execute("INSERT INTO orders (trader, symbol, quantity) VALUES (?, ?, ?)",
                        (order.trader, order.symbol, order.quantity)).lastrowid
    db.commit()
    return {"id": number}

browser = TestClient(app)
print(browser.post("/orders", json={"trader": "ben", "symbol": "AAPL", "quantity": 400}).json())
print(browser.post("/orders", json={"trader": "ben", "symbol": "AAPL", "quantity": 200}).json())
```
```out
{'id': 1}
{'detail': 'Limit is 500, 400 are open'}
```

Three jobs in ten lines:

1. **Web:** the address, the 201, the 409.
2. **Rule:** nobody may have more than 500 shares of a symbol open.
3. **Database:** the SQL and the `commit`.

As long as they are mixed, you cannot test the rule without starting a web app and filling a database. The nightly import that creates orders cannot use the rule either, because it has no web address. So somebody copies it, and then there are two rules.

## Three layers

Now each job gets its own place. First the repository. Everything that is SQL stands here, and nothing else:

```py given
class OrderStore:
    """Reads and writes orders. The only place that knows SQL."""
    def __init__(self, db):
        self.db = db

    def open_quantity(self, trader, symbol):
        sql = "SELECT COALESCE(SUM(quantity), 0) FROM orders WHERE trader = ? AND symbol = ?"
        return self.db.execute(sql, (trader, symbol)).fetchone()[0]

    def add(self, trader, symbol, quantity):
        sql = "INSERT INTO orders (trader, symbol, quantity) VALUES (?, ?, ?)"
        return self.db.execute(sql, (trader, symbol, quantity)).lastrowid
```

Then the rule. It says in plain words what happens, and it does not know that there are databases or browsers:

```py given
class OverLimit(Exception):
    pass

class OrderDesk:
    """The rules for orders."""
    MAX_OPEN = 500

    def __init__(self, store):
        self.store = store

    def place(self, trader, symbol, quantity):
        open_now = self.store.open_quantity(trader, symbol)
        if open_now + quantity > self.MAX_OPEN:
            raise OverLimit(f"Limit is {self.MAX_OPEN}, {open_now} are open")
        return self.store.add(trader, symbol, quantity)
```

The endpoint only translates between the web and the rule:

```py run
app, db = FastAPI(), new_db()

def get_desk():
    return OrderDesk(OrderStore(db))

@app.post("/orders", status_code=201)
def new_order(order: NewOrder, desk: OrderDesk = Depends(get_desk)):
    try:
        return {"id": desk.place(order.trader, order.symbol, order.quantity)}
    except OverLimit as error:
        raise HTTPException(409, str(error))

browser = TestClient(app)
print(browser.post("/orders", json={"trader": "ben", "symbol": "AAPL", "quantity": 400}).json())
print(browser.post("/orders", json={"trader": "ben", "symbol": "AAPL", "quantity": 200}).json())
```
```out
{'id': 1}
{'detail': 'Limit is 500, 400 are open'}
```

The answers are the same as before. What has changed is who knows what:

| Layer | Knows | Must not know |
|---|---|---|
| endpoint | addresses, status codes, models | SQL, rules |
| service `OrderDesk` | the rules | `HTTPException`, SQL |
| repository `OrderStore` | tables and SQL | rules, status codes |

Calls go only downwards: the endpoint calls the service, the service calls the repository. Never the other way round. If a repository raises a 404, something is in the wrong place.

> Do not build four layers for an endpoint that only shows a list. Endpoint and repository are enough there. A service pays off when there is a rule.

## Hand it in from outside

Look at `OrderDesk.__init__`. It does not create a store, it **gets** one. That small difference is the most useful trick of this module. Because now you can hand in another one:

```py run
class FakeStore:
    """Behaves like OrderStore, with a dictionary instead of a database."""
    def __init__(self, open_now):
        self.open_now, self.added = open_now, []

    def open_quantity(self, trader, symbol):
        return self.open_now.get((trader, symbol), 0)

    def add(self, trader, symbol, quantity):
        self.added.append((trader, symbol, quantity))
        return len(self.added)

store = FakeStore({("ben", "AAPL"): 400})
desk = OrderDesk(store)
print(desk.place("ben", "AAPL", 100))
print(desk.place("ben", "MSFT", 500))
try:
    desk.place("ben", "AAPL", 101)
except OverLimit as error:
    print("refused:", error)
print(store.added)
```
```out
1
2
refused: Limit is 500, 400 are open
[('ben', 'AAPL', 100), ('ben', 'MSFT', 500)]
```

- `FakeStore` has the same two methods. `OrderDesk` does not notice the difference.
- The rule is tested at its border: 100 more is fine, 101 more is not. No web, no SQL, no set-up.
- `store.added` shows that the refused order was not saved.

If the class made its own store inside, `self.store = OrderStore(sqlite3.connect("desk.db"))`, none of that would be possible. The rule would always carry a real database around. This is called **dependency injection**, a big word for "do not fetch it yourself, let it be given to you". `Depends` in FastAPI is the same idea for endpoints.

Which methods must a store have? In Python you can write that down as a `Protocol`. It costs nothing when the program runs, but the editor and tools such as `mypy` warn you if a method is missing:

```py
from typing import Protocol

class Store(Protocol):
    def open_quantity(self, trader: str, symbol: str) -> int: ...
    def add(self, trader: str, symbol: str, quantity: int) -> int: ...
```

## Files and routers

The parts now get files. A good first plan sorts by topic, because things that change together should lie together:

```text
app/
  main.py              creates the app and puts everything together
  settings.py          what differs between your laptop and the server
  db.py                opens connections
  orders/
    router.py          the endpoints
    service.py         the rules
    store.py           the SQL
    models.py          the Pydantic models
  alerts/
    router.py ...
tests/
  test_order_rules.py
  test_orders_api.py
```

So that the endpoints can stand in another file than `app`, there is `APIRouter`. It collects endpoints, and `main.py` hangs them in:

```py run
orders = APIRouter(prefix="/orders", tags=["orders"])

@orders.get("")
def all_orders():
    return ["order 7"]

@orders.get("/{number}")
def one_order(number: int):
    return f"order {number}"

alerts = APIRouter(prefix="/alerts", tags=["alerts"])

@alerts.get("")
def all_alerts():
    return ["alert 57"]

app = FastAPI()
app.include_router(orders)
app.include_router(alerts, prefix="/v1")

browser = TestClient(app)
for path in ["/orders", "/orders/7", "/v1/alerts", "/alerts"]:
    print(path, browser.get(path).json())
```
```out
/orders ['order 7']
/orders/7 order 7
/v1/alerts ['alert 57']
/alerts {'detail': 'Not Found'}
```

- `prefix` stands in front of every address of the router. The endpoints only write what comes after it.
- `include_router` may add another prefix, here `/v1`.
- `tags` sorts the endpoints into groups on the page `/docs`.
- A router can also carry a dependency, for example a check of the role. Then it applies to all its endpoints.

`main.py` stays short: create the app, include the routers, register the handlers for errors. If you find a rule in it, move it.

**In an interview** you may be shown one long endpoint and asked how you would improve it. Name the three jobs, move the rule out first, and say why: so that it can be tested and used without the web.

# Practice

## Which layer does it
easy | 6 | layers
kind: match
part: What is wrong with one function
labels: endpoint | service | repository

Where does each line belong when the big function is split?

```pairs
raise HTTPException(404, "There is no such order") => endpoint | Status codes are the language of the web. Only this layer speaks it.
if order.quantity > trader.limit => service | This is a rule of the desk. It is the same for the page and for the nightly import.
SELECT id, symbol FROM orders WHERE trader = ? => repository | SQL has one home.
response.headers["Location"] = f"/orders/{number}" => endpoint | Headers belong to the web too.
A cancelled order must not be filled any more => service | A sentence that somebody at the desk would say is a rule.
rows are turned into Order objects => repository | The other layers should not have to know how a row looks.
```

### Question
Would this line still make sense if there were no web? And if there were no database?

### Logic
1. If it needs the web, it is part of the endpoint.
2. If it needs the database, it is part of the repository.
3. If it makes sense without both, it is a rule.

### Code
The last test is a good one: read the line to somebody from the desk. If they nod, it belongs to the service.

## Pull out the rule
medium | 9 | service, refactoring
part: What is wrong with one function

The endpoint below contains a rule: an order is refused if its value (quantity times price) is above 10,000. The nightly import needs the same rule. Move it into the function `check(quantity, price)`, which raises `TooBig` with the text `Value 12000 is above 10000`. The endpoint uses it and turns the error into a 409.

```py given
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

class NewOrder(BaseModel):
    quantity: int
    price: int

class TooBig(Exception):
    pass
```

```py starter
app = FastAPI()

def check(quantity, price):
    pass

@app.post("/orders")
def new_order(order: NewOrder):
    if order.quantity * order.price > 10_000:
        raise HTTPException(409, f"Value {order.quantity * order.price} is above 10000")
    return {"value": order.quantity * order.price}
```

```py tests
from fastapi.testclient import TestClient
def refused(quantity, price):
    try: check(quantity, price)
    except TooBig as e: return str(e)
    return "fine"
(refused(100, 100), refused(120, 100)) == ("fine", "Value 12000 is above 10000")
browser = TestClient(app)
browser.post("/orders", json={"quantity": 100, "price": 100}).json() == {"value": 10000}
answer = browser.post("/orders", json={"quantity": 101, "price": 100})
(answer.status_code, answer.json()) == (409, {"detail": "Value 10100 is above 10000"})
used = []
check = lambda quantity, price: used.append((quantity, price))
(browser.post("/orders", json={"quantity": 500, "price": 100}).status_code, used) == (200, [(500, 100)])
```

### Question
What does `check` raise, and who turns that into a status code?

### Logic
1. The `if` moves into `check`, and `HTTPException` becomes `TooBig`.
2. The endpoint calls `check` in a `try`.
3. `except TooBig as error` raises the 409 with the text of the error.

### Code
```py
app = FastAPI()

def check(quantity, price):
    if quantity * price > 10_000:
        raise TooBig(f"Value {quantity * price} is above 10000")

@app.post("/orders")
def new_order(order: NewOrder):
    try:
        check(order.quantity, order.price)
    except TooBig as error:
        raise HTTPException(409, str(error))
    return {"value": order.quantity * order.price}
```

The last test puts another `check` in place and looks whether the endpoint uses it. If the old `if` were still there, the rule would exist twice.

## The neighbour that knows too much
medium | 5 | layers, review
kind: choice
part: Three layers

An AI wrote this method for the repository. What is the problem?

```py
class OrderStore:
    def get(self, number):
        row = self.db.execute("SELECT id, symbol FROM orders WHERE id = ?", (number,)).fetchone()
        if row is None:
            raise HTTPException(404, "There is no such order")
        return row
```

```choices
+ The part for the database decides about the web | A script that uses this store gets an error about a status code, although no browser is there.
- `fetchone` should be `fetchall` | The id is unique, so there is one row at most.
- The query has to be in the service | SQL belongs exactly here.
- A missing order must be a 500 | For the browser 404 is right. It is only decided in the wrong place.
```

### Question
Which of the words in this method belongs to another layer?

### Logic
1. SQL, `row`, `fetchone`: database, fine.
2. `HTTPException` and 404: web.
3. The repository should say "there is none", with `None` or an error of its own.

### Code
Return `None` or raise your own `NotThere`. The endpoint, or a handler for errors, makes a 404 out of it.

## A store for alerts
medium | 9 | repository, sqlite3
part: Three layers

Write the repository `AlertStore`. It gets a connection and has three methods:

- `add(owner, symbol, above)` saves an alert and returns its id
- `of(owner)` returns the alerts of one owner as a list of dictionaries with `id`, `symbol`, `above`, ordered by id
- `remove(owner, number)` deletes it if it belongs to this owner. It returns `True` if something was deleted, otherwise `False`

```py given
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE alerts (id INTEGER PRIMARY KEY, owner INTEGER, symbol TEXT, above INTEGER)")
```

```py starter
class AlertStore:
    def __init__(self, db):
        self.db = db

    def add(self, owner, symbol, above):
        return 0

    def of(self, owner):
        return []

    def remove(self, owner, number):
        return True
```

```py tests
store = AlertStore(db)
(store.add(2, "AAPL", 200), store.add(3, "MSFT", 400), store.add(2, "TSLA", 300)) == (1, 2, 3)
store.of(2) == [{"id": 1, "symbol": "AAPL", "above": 200}, {"id": 3, "symbol": "TSLA", "above": 300}]
store.of(9) == []
(store.remove(2, 2), store.of(3)) == (False, [{"id": 2, "symbol": "MSFT", "above": 400}])
(store.remove(2, 1), store.remove(2, 1)) == (True, False)
[a["id"] for a in store.of(2)] == [3]
```

### Question
What does the database tell you after an `INSERT`, and what after a `DELETE`?

### Logic
1. `cursor.lastrowid` is the id of the new row.
2. For `of`, go through the rows and build a dictionary for each.
3. `DELETE ... WHERE id = ? AND owner = ?`, and `cursor.rowcount` says how many rows were deleted.

### Code
```py
class AlertStore:
    def __init__(self, db):
        self.db = db

    def add(self, owner, symbol, above):
        sql = "INSERT INTO alerts (owner, symbol, above) VALUES (?, ?, ?)"
        return self.db.execute(sql, (owner, symbol, above)).lastrowid

    def of(self, owner):
        sql = "SELECT id, symbol, above FROM alerts WHERE owner = ? ORDER BY id"
        return [{"id": i, "symbol": s, "above": a} for i, s, a in self.db.execute(sql, (owner,))]

    def remove(self, owner, number):
        sql = "DELETE FROM alerts WHERE id = ? AND owner = ?"
        return self.db.execute(sql, (number, owner)).rowcount == 1
```

`remove` answers `False` for an alert of somebody else and for one that does not exist. The endpoint makes a 404 of both and gives nothing away.

## Which one can be tested
easy | 4 | dependency injection
kind: choice
part: Hand it in from outside

Four ways to write a class that sends a message when a price is reached. Which one can you test without sending real messages?

```choices
+ `def __init__(self, sender): self.sender = sender` | The test hands in a pretend sender that only takes notes.
- `def __init__(self): self.sender = MailSender()` | The class fetches the real one itself. A test sends real mails.
- `sender = MailSender()` at the top of the file | It is created as soon as the file is imported, also by the test.
- `MailSender().send(...)` in the middle of the method | The same as in the constructor, only better hidden.
```

### Question
In which version can somebody from outside decide which sender is used?

### Logic
1. Look for the place where the sender is created.
2. If that place is inside the class, nobody can swap it.
3. If it comes in as a parameter, everybody can.

### Code
The place where the real parts are put together is then `main.py` or a function for `Depends`. It is the only one that knows `MailSender`.

## A rule without a database
medium | 9 | fake, test
part: Hand it in from outside

The service `Transfer` moves cash between two accounts. Write its method `move(source, target, amount)`:

- `amount` must be greater than 0, otherwise `ValueError`
- if the source has too little, raise `NotEnough`, and nothing changes
- otherwise change both balances, using only `self.store.get(name)` and `self.store.set(name, value)`

```py given
class NotEnough(Exception):
    pass

class FakeStore:
    def __init__(self, **cash):
        self.cash = cash
    def get(self, name):
        return self.cash[name]
    def set(self, name, value):
        self.cash[name] = value
```

```py starter
class Transfer:
    def __init__(self, store):
        self.store = store

    def move(self, source, target, amount):
        self.store.set(source, self.store.get(source) - amount)
```

```py tests
def play(source, target, amount, **cash):
    store = FakeStore(**cash)
    try: Transfer(store).move(source, target, amount)
    except (NotEnough, ValueError) as e: return type(e).__name__, store.cash
    return "done", store.cash
play("ben", "asha", 30, ben=100, asha=5) == ("done", {"ben": 70, "asha": 35})
play("ben", "asha", 100, ben=100, asha=5) == ("done", {"ben": 0, "asha": 105})
play("ben", "asha", 101, ben=100, asha=5) == ("NotEnough", {"ben": 100, "asha": 5})
play("ben", "asha", 0, ben=100, asha=5) == ("ValueError", {"ben": 100, "asha": 5})
play("ben", "asha", -50, ben=100, asha=5) == ("ValueError", {"ben": 100, "asha": 5})
play("ben", "ben", 30, ben=100) == ("done", {"ben": 100})
```

### Question
In which order do you check and change? And what happens if source and target are the same account?

### Logic
1. All checks first. Nothing is changed before the last check is through.
2. Take the amount away from the source and store it.
3. Only then read the target, add, and store. If both are the same account, the second reading sees the first change.

### Code
```py
class Transfer:
    def __init__(self, store):
        self.store = store

    def move(self, source, target, amount):
        if amount <= 0:
            raise ValueError("amount must be positive")
        if self.store.get(source) < amount:
            raise NotEnough(f"{source} has too little")
        self.store.set(source, self.store.get(source) - amount)
        self.store.set(target, self.store.get(target) + amount)
```

Without the first check, a transfer of -50 takes money from the target. Whoever reads both balances at the start and writes them at the end makes 30 out of nothing in the last test. With a real database both changes also have to be in one transaction.

## Hang in the routers
easy | 7 | APIRouter
part: Files and routers

`fills` and `prices` are two routers. Give them the right prefixes and put both into the app, so that these addresses work: `/v1/fills`, `/v1/fills/3` and `/health`. The endpoint for `/health` already exists.

```py given
from fastapi import APIRouter, FastAPI
```

```py starter
fills = APIRouter()

@fills.get("")
def all_fills():
    return [1, 2, 3]

@fills.get("/{number}")
def one_fill(number: int):
    return {"id": number}

app = FastAPI()

@app.get("/health")
def health():
    return "up"
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/health").json() == "up"
browser.get("/v1/fills").json() == [1, 2, 3]
browser.get("/v1/fills/3").json() == {"id": 3}
browser.get("/fills").status_code == 404
```

### Question
Which part of the address belongs to the router, and which to the whole version?

### Logic
1. The router is about fills, so its prefix is `/fills`.
2. The version stands above all routers. Add it when you include the router.

### Code
```py
fills = APIRouter(prefix="/fills")

@fills.get("")
def all_fills():
    return [1, 2, 3]

@fills.get("/{number}")
def one_fill(number: int):
    return {"id": number}

app = FastAPI()
app.include_router(fills, prefix="/v1")

@app.get("/health")
def health():
    return "up"
```

`/health` has no version on purpose. It is not for clients but for the machine that watches your app.

## The circle
hard | 6 | imports, structure
kind: choice
part: Files and routers

`main.py` creates `app` and imports `orders/router.py`. That file needs `app` for `@app.get(...)`, so it imports `main.py`. When the program starts, Python says "cannot import name 'app' from partially initialized module 'main'". Which repair is right?

```choices
+ The router file uses its own `APIRouter` | It no longer needs `main.py`. Only `main.py` knows the routers, so there is no circle.
- Put the import in `main.py` on the last line | It may work by chance. The next person who sorts the imports breaks it.
- Write everything into `main.py` again | The circle is gone, and the problem of the big file is back.
- Import `app` inside each function | The decorator is needed before the function runs, so this comes too late.
```

### Question
Who imports whom? Draw the arrows.

### Logic
1. `main` needs the router, and the router needs `main`. Neither can be finished first.
2. One arrow has to go.
3. A router does not need the app. It only collects addresses.

### Code
Circles in imports are nearly always a sign that one part knows too much. Arrows should go in one direction: from `main` to the routers, from there to the services, from there to the stores.
