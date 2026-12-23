---
title: The order service
about: The project: from five sentences to a finished API with rules, owners, keys and tests
minutes: 35
---

Now everything comes together. You get a task the way it is given at work, in a few sentences, and build the service from an empty file. Nothing in it is new. What is new is the order in which you do things, and that you decide yourself. If you can explain every line of this module, you can build backends.

The task:

> Traders send orders for symbols on our list. Nobody may have more than 1000 shares of a symbol open. An open order can be cancelled by the trader who sent it. Traders see only their own orders, newest first. The page and a script of the desk use the same API.

## First on paper

Do not open the editor yet. Three short lists save you from building it twice.

**The addresses.** Go through the sentences and look for things and for actions:

| Request | Good answer | What can go wrong |
|---|---|---|
| `POST /orders` with a key | 201, `Location`, the order | 401, 422, 409 over the limit |
| `GET /orders?after=...` | 200, a page of the own orders | 401 |
| `GET /orders/{id}` | 200 | 401, 404 |
| `POST /orders/{id}/cancel` | 200, the order | 401, 404, 409 already filled |

**The table.** One table is enough: `orders` with id, owner, symbol, quantity, status and the key of the sender. The key is unique for each owner. Two people may happen to use the same one.

**The questions.** Five sentences never say everything. Ask before you build: Does the limit count filled orders too? (No, only open ones.) May Mia, the admin, cancel for others? (Not now.) What happens to an order for a symbol that is not on the list? (Refuse it.) An assumption that nobody has checked is the most expensive kind of bug.

## From the inside to the outside

Begin where the rules are, not with the endpoints. First the store, the only part that knows SQL:

```py given
import sqlite3
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict, Field

SCHEMA = """
CREATE TABLE orders (
  id       INTEGER PRIMARY KEY,
  owner    INTEGER NOT NULL,
  symbol   TEXT    NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status   TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'filled', 'cancelled')),
  key      TEXT    NOT NULL,
  UNIQUE (owner, key)
)"""

class OrderStore:
    COLUMNS = "id, owner, symbol, quantity, status, key"

    def __init__(self, db):
        self.db = db
        self.db.row_factory = sqlite3.Row

    def one(self, where, *values):
        row = self.db.execute(f"SELECT {self.COLUMNS} FROM orders WHERE {where}", values).fetchone()
        return dict(row) if row else None

    def by_id(self, owner, number):
        return self.one("owner = ? AND id = ?", owner, number)

    def by_key(self, owner, key):
        return self.one("owner = ? AND key = ?", owner, key)

    def open_quantity(self, owner, symbol):
        sql = "SELECT COALESCE(SUM(quantity), 0) FROM orders WHERE owner = ? AND symbol = ? AND status = 'open'"
        return self.db.execute(sql, (owner, symbol)).fetchone()[0]

    def add(self, owner, symbol, quantity, key):
        sql = "INSERT INTO orders (owner, symbol, quantity, key) VALUES (?, ?, ?, ?)"
        return self.by_id(owner, self.db.execute(sql, (owner, symbol, quantity, key)).lastrowid)

    def set_status(self, owner, number, status):
        self.db.execute("UPDATE orders SET status = ? WHERE owner = ? AND id = ?", (status, owner, number))
        return self.by_id(owner, number)

    def page(self, owner, after, limit):
        sql = f"SELECT {self.COLUMNS} FROM orders WHERE owner = ? AND id < ? ORDER BY id DESC LIMIT ?"
        return [dict(r) for r in self.db.execute(sql, (owner, after or 2**62, limit))]
```

- Every method takes the `owner`, and every query contains it. There is no way to ask for an order without saying whose it is. So nobody can forget the check later.
- `CHECK` and `UNIQUE` are a second wall. If a rule in Python is missing one day, the database still says no.
- `one` is only called with texts written in this class. Values always travel through the question marks.

Then the rules. They read like the task:

```py given
class DeskError(Exception):
    status, code = 400, "desk_error"

class NotThere(DeskError):
    status, code = 404, "not_there"

class NotAllowed(DeskError):
    status, code = 409, "not_allowed"

class OrderDesk:
    MAX_OPEN = 1000

    def __init__(self, store, symbols):
        self.store, self.symbols = store, symbols

    def place(self, owner, symbol, quantity, key):
        before = self.store.by_key(owner, key)
        if before:
            if (before["symbol"], before["quantity"]) != (symbol, quantity):
                raise NotAllowed("This key was used for another order")
            return before
        if symbol not in self.symbols:
            raise NotAllowed(f"{symbol} is not on the list")
        open_now = self.store.open_quantity(owner, symbol)
        if open_now + quantity > self.MAX_OPEN:
            raise NotAllowed(f"Limit is {self.MAX_OPEN}, {open_now} are open")
        return self.store.add(owner, symbol, quantity, key)

    def get(self, owner, number):
        order = self.store.by_id(owner, number)
        if order is None:
            raise NotThere(f"There is no order {number}")
        return order

    def cancel(self, owner, number):
        order = self.get(owner, number)
        if order["status"] == "filled":
            raise NotAllowed("A filled order cannot be cancelled")
        return self.store.set_status(owner, number, "cancelled")
```

- The key is looked up **before** the limit is checked. Otherwise the repetition of an order for 1000 shares would be refused, because the first try has used up the limit.
- `get` treats the order of somebody else like one that does not exist.

You can try all of this without a web server:

```py run
db = sqlite3.connect(":memory:")
db.execute(SCHEMA)
desk = OrderDesk(OrderStore(db), symbols={"AAPL", "MSFT"})
print(desk.place(2, "AAPL", 1000, "k-1"))
print(desk.place(2, "AAPL", 1000, "k-1")["id"])
for owner, symbol, key in [(2, "AAPL", "k-2"), (3, "AAPL", "k-1"), (3, "XYZ", "k-3")]:
    try:
        print(desk.place(owner, symbol, 1, key))
    except DeskError as error:
        print(error.status, error)
```
```out
{'id': 1, 'owner': 2, 'symbol': 'AAPL', 'quantity': 1000, 'status': 'open', 'key': 'k-1'}
1
409 Limit is 1000, 1000 are open
{'id': 2, 'owner': 3, 'symbol': 'AAPL', 'quantity': 1, 'status': 'open', 'key': 'k-1'}
409 XYZ is not on the list
```

## The outside

Now the endpoints. There is hardly anything left for them to do:

```py given
class NewOrder(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: Annotated[str, Field(pattern=r"^[A-Z]{1,5}$")]
    quantity: Annotated[int, Field(gt=0, le=1000)]

class Order(BaseModel):
    id: int
    symbol: str
    quantity: int
    status: str

class Page(BaseModel):
    items: list[Order]
    next: int | None

TOKENS = {"t-ben": 2, "t-asha": 3}

def current_user(authorization: Annotated[str, Header()] = ""):
    user = TOKENS.get(authorization.removeprefix("Bearer "))
    if user is None:
        raise HTTPException(401, "Please sign in")
    return user

def create_app(db, symbols):
    app = FastAPI()

    def get_desk():
        with db:
            yield OrderDesk(OrderStore(db), symbols)

    User, Desk = Annotated[int, Depends(current_user)], Annotated[OrderDesk, Depends(get_desk)]

    @app.exception_handler(DeskError)
    def desk_error(request, error):
        return JSONResponse({"code": error.code, "detail": str(error)}, status_code=error.status)

    @app.post("/orders", status_code=201)
    def place(new: NewOrder, idempotency_key: Annotated[str, Header(min_length=8)], user: User, desk: Desk, response: Response) -> Order:
        order = desk.place(user, new.symbol, new.quantity, idempotency_key)
        response.headers["Location"] = f"/orders/{order['id']}"
        return order

    @app.get("/orders")
    def page(user: User, desk: Desk, after: int | None = None, limit: Annotated[int, Query(ge=1, le=100)] = 50) -> Page:
        found = desk.store.page(user, after, limit + 1)
        items = found[:limit]
        return {"items": items, "next": items[-1]["id"] if len(found) > limit else None}

    @app.get("/orders/{number}")
    def one(number: int, user: User, desk: Desk) -> Order:
        return desk.get(user, number)

    @app.post("/orders/{number}/cancel")
    def cancel(number: int, user: User, desk: Desk) -> Order:
        return desk.cancel(user, number)

    return app
```

- `current_user` stands for the whole part about signing in. Here a small dictionary knows the tokens.
- `with db:` around the `yield` makes a transaction out of each request: `COMMIT` if all went well, `ROLLBACK` after an error.
- `-> Order` filters the answer. `owner` and `key` stay inside, although the dictionary contains them.
- No endpoint contains a rule. No rule contains a status code in its logic. No SQL outside the store.

```py run
db = sqlite3.connect(":memory:", check_same_thread=False)
db.execute(SCHEMA)
app = create_app(db, {"AAPL", "MSFT"})
ben = TestClient(app, headers={"Authorization": "Bearer t-ben"})
asha = TestClient(app, headers={"Authorization": "Bearer t-asha"})

def buy(who, symbol, quantity, key):
    answer = who.post("/orders", json={"symbol": symbol, "quantity": quantity}, headers={"Idempotency-Key": key})
    print("buy   ", answer.status_code, answer.json())

buy(ben, "AAPL", 600, "ben-0001")
buy(ben, "AAPL", 600, "ben-0001")
buy(ben, "AAPL", 600, "ben-0002")
buy(asha, "MSFT", 50, "asha-0001")
for name, who in [("ben", ben), ("asha", asha), ("nobody", TestClient(app))]:
    print("list  ", name, who.get("/orders").json())
print("asha  ", asha.get("/orders/1").status_code, asha.post("/orders/1/cancel").status_code)
print("cancel", ben.post("/orders/1/cancel").json())
buy(ben, "AAPL", 600, "ben-0002")
```
```out
buy    201 {'id': 1, 'symbol': 'AAPL', 'quantity': 600, 'status': 'open'}
buy    201 {'id': 1, 'symbol': 'AAPL', 'quantity': 600, 'status': 'open'}
buy    409 {'code': 'not_allowed', 'detail': 'Limit is 1000, 600 are open'}
buy    201 {'id': 2, 'symbol': 'MSFT', 'quantity': 50, 'status': 'open'}
list   ben {'items': [{'id': 1, 'symbol': 'AAPL', 'quantity': 600, 'status': 'open'}], 'next': None}
list   asha {'items': [{'id': 2, 'symbol': 'MSFT', 'quantity': 50, 'status': 'open'}], 'next': None}
list   nobody {'detail': 'Please sign in'}
asha   404 404
cancel {'id': 1, 'symbol': 'AAPL', 'quantity': 600, 'status': 'cancelled'}
buy    201 {'id': 3, 'symbol': 'AAPL', 'quantity': 600, 'status': 'open'}
```

Read the last line. The order with the key `ben-0002` was refused before, and now it goes through. That is right: a refused order leaves no key behind, so the same wish may be tried again.

## What is still missing

The service works, and the tests would be green. Before real money goes through it, go through this list. Each line is a module of this course:

| Question | Now | For real |
|---|---|---|
| Two orders in the same moment, both just under the limit? | one connection, one after the other | a lock or a stricter transaction around check and insert |
| Who watches it? | nobody | logs with an id for each request, numbers, an alarm |
| What if the database is gone for a moment? | 500 | time limits, readiness, a clear 503 |
| Where do the orders go? | into a table | a job sends them to the broker, with its own key |
| How does the table change next month? | by hand | numbered migrations |
| Who may send how many requests? | everybody, any number | a limit per user |

The first line is the most interesting one, because no normal test finds it. `open_quantity` reads, then Python decides, then `add` writes. Two requests can read the same 600 and both add 400. The repair belongs into the database: read with a lock that the second request has to wait for, or let the insert itself check the limit.

**In an interview** you may get exactly this kind of task: "Build me an order API, you have an hour." Say out loud what you do: questions first, then addresses and table, then rules, then endpoints, then tests. Even if you do not finish, everybody sees that you know the way.

# Practice

## Before the first line
easy | 5 | planning
kind: order
part: First on paper

You get a task in five sentences. Put the steps into the order that costs the least in the end.

```steps
Ask what the sentences leave open
List the addresses with their answers and errors
Design the tables and their constraints
Write the store and the rules, and try them without a web server
Write the endpoints around them
Try it with two users who want to see each other's orders
```

### Question
Which step would you have to repeat if you did it too early?

### Logic
1. An open question can change everything, so it comes first.
2. Addresses say what is needed, tables say how it is kept.
3. The rules need the store, the endpoints need the rules.
4. The attack on your own service comes when there is something to attack.

### Code
In practice you go back now and then. But the direction stays the same: from the outside view to the inside, and then built from the inside to the outside.

## The question nobody asked
medium | 4 | requirements
kind: choice
part: First on paper

"Nobody may have more than 1000 shares of a symbol open." Which open question changes the code the most?

```choices
+ Does a filled order still count? | If it does, the limit is about positions, and you need the fills and not only the orders.
- Should the number be 1000 or 1200? | One value to change. Make it a setting.
- In which colour does the page show the message? | That does not concern the backend at all.
- Should the message be friendlier? | One text to change, in one place.
```

### Question
After which answer would you need other data than now?

### Logic
1. Numbers and texts can be changed in a minute.
2. A different meaning of "open" needs other tables and other queries.

### Code
Look for words such as "open", "active" or "current" in every task. Everybody believes to know what they mean, and everybody means something else.

## The limit
medium | 9 | service, rules
part: From the inside to the outside

Write `place` of the class `Desk`. The rules, in this order:

1. If this owner has already used the key, return that order. Nothing new is created.
2. A symbol that is not in `self.symbols`: `NotAllowed("symbol")`.
3. If the open quantity of this owner and symbol plus the new one is above 1000: `NotAllowed("limit")`.
4. Otherwise create the order with `self.store.add(...)` and return it.

```py given
class NotAllowed(Exception):
    pass

class FakeStore:
    def __init__(self):
        self.orders = []
    def by_key(self, owner, key):
        return next((o for o in self.orders if (o["owner"], o["key"]) == (owner, key)), None)
    def open_quantity(self, owner, symbol):
        return sum(o["quantity"] for o in self.orders if (o["owner"], o["symbol"], o["status"]) == (owner, symbol, "open"))
    def add(self, owner, symbol, quantity, key):
        self.orders.append({"id": len(self.orders) + 1, "owner": owner, "symbol": symbol, "quantity": quantity, "status": "open", "key": key})
        return self.orders[-1]
```

```py starter
class Desk:
    def __init__(self, store, symbols):
        self.store, self.symbols = store, symbols

    def place(self, owner, symbol, quantity, key):
        return self.store.add(owner, symbol, quantity, key)
```

```py tests
store = FakeStore()
desk = Desk(store, {"AAPL", "MSFT"})
def place(*order):
    try: return desk.place(*order)["id"]
    except NotAllowed as e: return str(e)
place(2, "AAPL", 1000, "k-1") == 1
place(2, "AAPL", 1000, "k-1") == 1
place(2, "AAPL", 1, "k-2") == "limit"
place(2, "MSFT", 1000, "k-3") == 2
place(3, "AAPL", 400, "k-1") == 3
(place(3, "AAPL", 601, "k-4"), place(3, "AAPL", 600, "k-5")) == ("limit", 4)
place(2, "XYZ", 1, "k-6") == "symbol"
store.orders[0]["status"] = "filled"
place(2, "AAPL", 1, "k-2") == 5
len(store.orders) == 5
```

### Question
Why does the key come before the limit?

### Logic
1. `before = self.store.by_key(owner, key)`, and return it if there is one.
2. Check the symbol, then the limit: `open + quantity > 1000`.
3. Only then add.

### Code
```py
class Desk:
    def __init__(self, store, symbols):
        self.store, self.symbols = store, symbols

    def place(self, owner, symbol, quantity, key):
        before = self.store.by_key(owner, key)
        if before:
            return before
        if symbol not in self.symbols:
            raise NotAllowed("symbol")
        if self.store.open_quantity(owner, symbol) + quantity > 1000:
            raise NotAllowed("limit")
        return self.store.add(owner, symbol, quantity, key)
```

If the limit came first, the second try of the first order would get "limit". It would look as if the order was refused, although it is open.

## The method without an owner
medium | 7 | ownership, SQL
kind: bug
part: From the inside to the outside

Asha cancels order 1, which belongs to Ben, and gets a 404. All seems well. The next morning Ben's order is cancelled all the same. Find the line and correct it.

```py given
import sqlite3
db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, owner INTEGER, status TEXT)")
db.executemany("INSERT INTO orders (owner, status) VALUES (?, ?)", [(2, "open"), (3, "open"), (2, "filled")])

def states():
    return [s for (s,) in db.execute("SELECT status FROM orders ORDER BY id")]
```

```py buggy
def cancel(owner, number):
    changed = db.execute(
        "UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'open'", (number,))  #!bug
    row = db.execute("SELECT status FROM orders WHERE id = ? AND owner = ?", (number, owner)).fetchone()
    if row is None:
        return 404
    return 200 if row[0] == "cancelled" else 409
```

```py tests
(cancel(3, 1), states()) == (404, ["open", "open", "filled"])
(cancel(2, 1), states()) == (200, ["cancelled", "open", "filled"])
(cancel(2, 1), states()) == (200, ["cancelled", "open", "filled"])
(cancel(2, 3), states()) == (409, ["cancelled", "open", "filled"])
cancel(2, 99) == 404
```

### Question
Which of the two queries knows who is asking?

### Logic
1. The `SELECT` has the owner in it, so the answer is right.
2. The `UPDATE` before it does not. It has already changed the row.
3. The owner belongs into every query, above all into those that write.

### Code
```py
def cancel(owner, number):
    changed = db.execute(
        "UPDATE orders SET status = 'cancelled' WHERE id = ? AND owner = ? AND status = 'open'", (number, owner))
    row = db.execute("SELECT status FROM orders WHERE id = ? AND owner = ?", (number, owner)).fetchone()
    if row is None:
        return 404
    return 200 if row[0] == "cancelled" else 409
```

A test that only looks at the status code is green here. The effect is what counts: look at Ben's order after Asha has tried.

## The endpoint for new orders
medium | 11 | FastAPI, 201, Location
part: The outside

The rules are finished, in `DESK.place(owner, symbol, quantity, key)`. Write the endpoint `POST /orders`:

- the body is the model `NewOrder`: `symbol` with 1 to 5 capital letters, `quantity` from 1 to 1000, unknown fields are an error
- the key comes from the header `Idempotency-Key`, and has to be there
- the user comes from `current_user`
- 201 with the header `Location: /orders/{id}` and a body with `id`, `symbol`, `quantity`, nothing else
- `NotAllowed` becomes a 409 with its text as `detail`

```py given
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

class NotAllowed(Exception):
    pass

class PretendDesk:
    def __init__(self):
        self.asked = []
    def place(self, owner, symbol, quantity, key):
        self.asked.append((owner, symbol, quantity, key))
        if quantity > 500:
            raise NotAllowed("Limit is 500")
        return {"id": len(self.asked) + 6, "owner": owner, "symbol": symbol, "quantity": quantity, "key": key}

DESK = PretendDesk()

def current_user(authorization: Annotated[str, Header()] = ""):
    if authorization != "Bearer t-ben":
        raise HTTPException(401, "Please sign in")
    return 2
```

```py starter
app = FastAPI()

class NewOrder(BaseModel):
    symbol: str
    quantity: int

@app.post("/orders")
def place(new: NewOrder):
    return DESK.place(2, new.symbol, new.quantity, "")
```

```py tests
from fastapi.testclient import TestClient
def ask(body, key="ben-0001", token="t-ben"): return TestClient(app).post("/orders", json=body, headers={"Authorization": f"Bearer {token}"} | ({"Idempotency-Key": key} if key else {}))
good = ask({"symbol": "AAPL", "quantity": 100})
(good.status_code, good.json(), good.headers.get("Location")) == (201, {"id": 7, "symbol": "AAPL", "quantity": 100}, "/orders/7")
DESK.asked == [(2, "AAPL", 100, "ben-0001")]
[ask(b).status_code for b in ({"symbol": "aapl", "quantity": 1}, {"symbol": "AAPL", "quantity": 0}, {"symbol": "AAPL", "quantity": 1001}, {"symbol": "AAPL", "quantity": 1, "owner": 3})] == [422, 422, 422, 422]
(ask({"symbol": "AAPL", "quantity": 1}, key=None).status_code, ask({"symbol": "AAPL", "quantity": 1}, token="x").status_code) == (422, 401)
len(DESK.asked) == 1
(lambda a: (a.status_code, a.json()))(ask({"symbol": "AAPL", "quantity": 501})) == (409, {"detail": "Limit is 500"})
```

### Question
Which parts come from the body, which from the headers, and which must not come from the browser at all?

### Logic
1. The model gets its limits and `extra="forbid"`.
2. Parameters: `new: NewOrder`, `idempotency_key: Annotated[str, Header()]`, `user: Annotated[int, Depends(current_user)]`, `response: Response`.
3. Call `DESK.place` in a `try`. `NotAllowed` becomes `HTTPException(409, str(error))`.
4. Set `Location`. A second model `Order` as return type removes `owner` and `key`.

### Code
```py
app = FastAPI()

class NewOrder(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: Annotated[str, Field(pattern=r"^[A-Z]{1,5}$")]
    quantity: Annotated[int, Field(ge=1, le=1000)]

class Order(BaseModel):
    id: int
    symbol: str
    quantity: int

@app.post("/orders", status_code=201)
def place(new: NewOrder, idempotency_key: Annotated[str, Header()],
          user: Annotated[int, Depends(current_user)], response: Response) -> Order:
    try:
        order = DESK.place(user, new.symbol, new.quantity, idempotency_key)
    except NotAllowed as error:
        raise HTTPException(409, str(error))
    response.headers["Location"] = f"/orders/{order['id']}"
    return order
```

`owner` in the body is a 422 here and not ignored. If a client tries to send it, somebody has misunderstood something, or is trying something.

## What goes out
easy | 4 | response model
kind: choice
part: The outside

In the service the store returns `owner` and `key` with every order. The answers do not contain them. Which line takes care of that?

```choices
+ `-> Order` behind the function | FastAPI builds the answer from this model, and it has only four fields.
- `extra="forbid"` in `NewOrder` | It is about what comes in.
- `COLUMNS` in the store | It contains both, because the rules need them.
- `UNIQUE (owner, key)` in the table | It prevents double keys and hides nothing.
```

### Question
Where does a dictionary turn into an answer?

### Logic
1. The function returns the whole dictionary.
2. FastAPI compares it with the promised type and takes only its fields.

### Code
If a column `internal_note` is added next month, it does not appear in any answer by itself. Somebody has to put it into the model on purpose.

## Six hundred twice
hard | 11 | race condition, SQL
part: What is still missing

Two requests of Ben arrive in the same moment. Both read "0 open", both store 600, and together that is 1200. Write `add_within_limit(db, owner, symbol, quantity, limit)`, which checks and stores in **one** statement: `INSERT INTO orders ... SELECT ... WHERE ...`. It returns `True` if the row was stored. Do not run a `SELECT` before it.

The pretend database counts the statements and stores another order between two of them.

```py given
import sqlite3

class Busy:
    """A database in which somebody else stores 600 AAPL for user 2 after your first statement."""
    def __init__(self, before=0):
        self.db, self.count = sqlite3.connect(":memory:", isolation_level=None), 0
        self.db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, owner INTEGER, symbol TEXT, quantity INTEGER, status TEXT DEFAULT 'open')")
        if before:
            self.db.execute("INSERT INTO orders (owner, symbol, quantity) VALUES (2, 'AAPL', ?)", (before,))
    def execute(self, sql, values=()):
        result = self.db.execute(sql, values)
        self.count += 1
        if self.count == 1 and sql.lstrip().upper().startswith("SELECT"):
            result = iter(result.fetchall())
            self.db.execute("INSERT INTO orders (owner, symbol, quantity) VALUES (2, 'AAPL', 600)")
        return result
    def total(self, owner=2, symbol="AAPL"):
        return self.db.execute("SELECT COALESCE(SUM(quantity), 0) FROM orders WHERE owner = ? AND symbol = ?", (owner, symbol)).fetchone()[0]
```

```py starter
def add_within_limit(db, owner, symbol, quantity, limit):
    open_now = next(db.execute("SELECT COALESCE(SUM(quantity), 0) FROM orders WHERE owner = ? AND symbol = ? AND status = 'open'", (owner, symbol)))[0]
    if open_now + quantity > limit:
        return False
    db.execute("INSERT INTO orders (owner, symbol, quantity) VALUES (?, ?, ?)", (owner, symbol, quantity))
    return True
```

```py tests
db = Busy()
(add_within_limit(db, 2, "AAPL", 600, 1000), db.total(), db.count) == (True, 600, 1)
db = Busy(before=600)
(add_within_limit(db, 2, "AAPL", 401, 1000), db.total()) == (False, 600)
(add_within_limit(db, 2, "AAPL", 400, 1000), db.total()) == (True, 1000)
(add_within_limit(db, 3, "AAPL", 1000, 1000), db.total(owner=3)) == (True, 1000)
(add_within_limit(db, 2, "MSFT", 1000, 1000), db.total(symbol="MSFT")) == (True, 1000)
done = db.db.execute("UPDATE orders SET status = 'filled' WHERE owner = 2 AND symbol = 'AAPL'").rowcount
(add_within_limit(db, 2, "AAPL", 1000, 1000), db.total()) == (True, 2000)
```

### Question
How can an `INSERT` have a condition? And how do you see whether it did anything?

### Logic
1. `INSERT INTO orders (owner, symbol, quantity) SELECT ?, ?, ? WHERE condition` stores one row if the condition is true, and none if not.
2. The condition: the sum of the open orders of this owner and symbol, plus the new quantity, is at most the limit.
3. The sum stands in brackets as a query of its own inside the condition.
4. `rowcount` is 1 or 0.

### Code
```py
def add_within_limit(db, owner, symbol, quantity, limit):
    sql = """
        INSERT INTO orders (owner, symbol, quantity)
        SELECT :owner, :symbol, :quantity
        WHERE (SELECT COALESCE(SUM(quantity), 0) FROM orders
               WHERE owner = :owner AND symbol = :symbol AND status = 'open') + :quantity <= :limit"""
    values = {"owner": owner, "symbol": symbol, "quantity": quantity, "limit": limit}
    return db.execute(sql, values).rowcount == 1
```

In SQLite only one can write at a time, so one statement is enough. In SQL Server two such statements can still read at the same time. There the inner query needs `WITH (UPDLOCK, HOLDLOCK)`, or the transaction runs as `SERIALIZABLE`.

## What wakes you first
medium | 5 | operations
kind: match
part: What is still missing
labels: idempotency key | logs with a request id | job with retries | limit per user | migration

The service has been running for a month. Which part would have helped in each case?

```pairs
A script with an endless loop sends 400 orders per second, and nobody else gets through => limit per user | One client may not use up everything.
Ben says "yesterday at three it said error", and nobody finds the reason => logs with a request id | With the number from the error message you find the line in seconds.
The broker was down for two minutes, and eleven orders never got there => job with retries | The orders wait in a table until somebody has taken them.
After a click on a train there are two orders => idempotency key | The page has to send the same key with both tries.
A new column was added by hand on the server, and nobody knows it on the test system => migration | The change is a file with a number, and every database gets it.
```

### Question
What was missing: a limit, a trace, a queue, a name for the action, or a history of changes?

### Logic
1. Too many calls: a limit.
2. Nobody knows what happened: a trace.
3. The other side was gone: something has to wait and try again.
4. Done twice: the action had no name.
5. Databases differ: changes were made without a script.

### Code
You do not have to build all of this before the first day. But know the list, and decide on purpose what can wait.
