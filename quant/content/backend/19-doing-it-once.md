---
title: Doing it once
about: Keys for orders, signed messages from other services, and why everything arrives twice
minutes: 30
---

Ben presses "Buy". The network hangs, nothing happens, so Ben presses again. Is that now 100 shares or 200? In a network nobody can promise that a message arrives exactly once. You can only choose between "maybe never" and "maybe twice". So good systems choose twice, and make sure that the second time does no harm. This module shows how, for orders that come to you and for messages between services.

| Word | In plain words |
|---|---|
| idempotency key | a name that the sender gives to one action, the same for every repetition |
| webhook | a call that another service makes to your backend when something has happened |
| signature | a proof that a message comes from the right sender and was not changed |
| at least once | the promise that a message arrives, perhaps several times |
| duplicate | the same message once more |

## A key for each action

The server cannot know whether two equal orders are one click or two wishes. Only the sender knows. So the sender makes up a random key **before** the first try and sends it with every repetition. The usual header is called `Idempotency-Key`:

```http
POST /orders HTTP/1.1
Idempotency-Key: 7d1f0c52-9a3e
Content-Type: application/json

{"symbol": "AAPL", "quantity": 100}
```

```py given
import hashlib, hmac, json, sqlite3
from typing import Annotated
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel

class NewOrder(BaseModel):
    symbol: str
    quantity: int
```

```py run
app = FastAPI()
ORDERS, DONE = [], {}

@app.post("/orders", status_code=201)
def new_order(order: NewOrder, idempotency_key: Annotated[str, Header()]):
    if idempotency_key in DONE:
        return DONE[idempotency_key]
    ORDERS.append(order.model_dump())
    answer = {"id": len(ORDERS), "symbol": order.symbol}
    DONE[idempotency_key] = answer
    return answer

browser = TestClient(app)
order = {"symbol": "AAPL", "quantity": 100}
for key in ["k-1", "k-1", "k-2"]:
    print(key, browser.post("/orders", json=order, headers={"Idempotency-Key": key}).json())
print(len(ORDERS), "orders")
print(browser.post("/orders", json=order).status_code)
```
```out
k-1 {'id': 1, 'symbol': 'AAPL'}
k-1 {'id': 1, 'symbol': 'AAPL'}
k-2 {'id': 2, 'symbol': 'AAPL'}
2 orders
422
```

- The second call with `k-1` gets **the same answer** as the first, not an error. For the sender it makes no difference which of the two got through.
- `k-2` is a new wish, so it is a second order, although the content is the same.
- Without a key the answer is 422. For orders the key is a duty.

Two details make the difference between a sketch and something you can trust. First: what if somebody uses an old key for another order? That is a mistake in the sender's program, and silently returning the old answer would hide it. So store what was asked, and compare:

```py run
def fingerprint(order):
    return hashlib.sha256(json.dumps(order, sort_keys=True).encode()).hexdigest()

first = fingerprint({"symbol": "AAPL", "quantity": 100})
print(first[:16])
print(first == fingerprint({"quantity": 100, "symbol": "AAPL"}))
print(first == fingerprint({"symbol": "AAPL", "quantity": 200}))
```
```out
469b27f0c1f4e5b3
True
False
```

The fingerprint is a short text that belongs to exactly this content. With `sort_keys=True` the order of the fields plays no part. Same key and another fingerprint: answer 422.

Second: keep the keys for a limited time, for example 24 hours, and say so in the description. Nobody repeats a click from last week.

## Key and work belong together

The example above keeps the keys in memory. After a restart they are gone. And there is a gap: two repetitions that arrive in the same moment both look into `DONE`, both find nothing, and both create an order. So the key goes into the database, into **the same transaction** as the order, and the database makes sure that it exists only once:

```py given
def new_db():
    db = sqlite3.connect(":memory:", isolation_level=None, check_same_thread=False)
    db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, symbol TEXT, quantity INTEGER)")
    db.execute("CREATE TABLE done_keys (key TEXT PRIMARY KEY, asked TEXT, answer TEXT)")
    return db
```

```py run
def place(db, key, order, crash=False):
    asked = json.dumps(order, sort_keys=True)
    db.execute("BEGIN IMMEDIATE")
    try:
        row = db.execute("SELECT asked, answer FROM done_keys WHERE key = ?", (key,)).fetchone()
        if row:
            db.execute("ROLLBACK")
            if row[0] != asked:
                raise ValueError("this key belongs to another order")
            return json.loads(row[1])
        number = db.execute("INSERT INTO orders (symbol, quantity) VALUES (?, ?)", (order["symbol"], order["quantity"])).lastrowid
        if crash:
            raise RuntimeError("power failure")
        answer = {"id": number}
        db.execute("INSERT INTO done_keys VALUES (?, ?, ?)", (key, asked, json.dumps(answer)))
        db.execute("COMMIT")
        return answer
    except RuntimeError:
        db.execute("ROLLBACK")
        raise

db = new_db()
order = {"symbol": "AAPL", "quantity": 100}
try:
    place(db, "k-1", order, crash=True)
except RuntimeError as error:
    print(error, "| orders:", db.execute("SELECT COUNT(*) FROM orders").fetchone()[0])
print(place(db, "k-1", order), place(db, "k-1", order))
print("orders:", db.execute("SELECT COUNT(*) FROM orders").fetchone()[0])
```
```out
power failure | orders: 0
{'id': 1} {'id': 1}
orders: 1
```

- After the power failure there is no order **and** no key. The repetition starts from zero, and that is right.
- If the key were stored first and the order later, in two transactions, a crash in between would be terrible: the key says "done", and there is no order.
- `BEGIN IMMEDIATE` lets only one writer in at a time in SQLite. In SQL Server the primary key on `done_keys` does this job: the second insert of the same key fails, and then you read the stored answer.

This works as long as everything happens in one database. If the order also has to go to a broker, the broker needs a key as well. Send yours along.

## When others call you

Your backend also gets calls from services: the broker reports a fill, the payment service a payment. Such a call is a **webhook**. It is a normal `POST` to an address of yours, and this address is open to the whole internet. How do you know that it really was the broker?

Both sides know a secret. The sender makes a signature from the secret, the time and the body, and you make the same one and compare:

```py given
SECRET = b"known-only-to-both"

def sign(body, at, secret=SECRET):
    return hmac.new(secret, f"{at}.".encode() + body, hashlib.sha256).hexdigest()
```

```py run
NOW = 1_772_442_000
app = FastAPI()

@app.post("/hooks/broker")
async def broker(request: Request, x_time: Annotated[int, Header()], x_signature: Annotated[str, Header()]):
    body = await request.body()
    if not hmac.compare_digest(sign(body, x_time), x_signature):
        raise HTTPException(401, "Wrong signature")
    if abs(NOW - x_time) > 300:
        raise HTTPException(401, "Too old")
    return {"seen": json.loads(body)["event"]}

browser = TestClient(app)
body = b'{"event": "e-1", "order": 7, "filled": 100}'

def send(body, at, signature):
    return browser.post("/hooks/broker", content=body, headers={"X-Time": str(at), "X-Signature": signature})

print(send(body, NOW, sign(body, NOW)).json())
print(send(body.replace(b"100", b"900"), NOW, sign(body, NOW)).json())
print(send(body, NOW - 3600, sign(body, NOW - 3600)).json())
```
```out
{'seen': 'e-1'}
{'detail': 'Wrong signature'}
{'detail': 'Too old'}
```

- `hmac.new(secret, text, sha256)` gives a value that only somebody with the secret can calculate. One changed digit in the body, and it does not fit any more.
- The time is part of what is signed. So nobody can take a real message from yesterday and send it again with a new time.
- `compare_digest` takes the same time for every wrong value. With `==` one could measure how many characters are right.
- Calculate with `request.body()`, the bytes as they arrived. If you read the JSON and write it again, a space may be different, and every signature is wrong.

Services have their own names for these headers, and small differences in the text that is signed. The idea is the same everywhere.

Answer quickly. Most services wait only a few seconds, and take a slow answer for a failure. So check the signature, store the message, answer 200, and do the work afterwards.

## The same message again

If your 200 gets lost on the way, the broker sends the message again. It is also quite usual that messages change their order: "filled" arrives before "accepted". So the receiver has to be prepared for two things.

**Duplicates:** every message has an id. Store the ids you have handled, in the same transaction as the effect:

```py run
db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("CREATE TABLE seen (event TEXT PRIMARY KEY)")
db.execute("CREATE TABLE positions (symbol TEXT PRIMARY KEY, quantity INTEGER)")

def on_fill(event, symbol, quantity):
    db.execute("BEGIN IMMEDIATE")
    new = db.execute("INSERT OR IGNORE INTO seen VALUES (?)", (event,)).rowcount
    if new:
        db.execute("INSERT INTO positions VALUES (?, ?) ON CONFLICT (symbol) DO UPDATE SET quantity = quantity + excluded.quantity",
                   (symbol, quantity))
    db.execute("COMMIT")
    return "counted" if new else "seen before"

for event, quantity in [("e-1", 100), ("e-1", 100), ("e-2", 50)]:
    print(event, on_fill(event, "AAPL", quantity))
print(db.execute("SELECT * FROM positions").fetchall())
```
```out
e-1 counted
e-1 seen before
e-2 counted
[('AAPL', 150)]
```

`INSERT OR IGNORE` tries to store the id. `rowcount` is 1 if it was new and 0 if it was there already. Only then does the position change.

**Wrong order:** if a message describes a state, look at its number or time, and ignore what is older than what you have:

```py run
order = {"status": "new", "version": 0}

def on_status(status, version):
    if version <= order["version"]:
        return "too old, ignored"
    order.update(status=status, version=version)
    return "taken"

for message in [("accepted", 1), ("filled", 3), ("partly filled", 2)]:
    print(message, on_status(*message))
print(order)
```
```out
('accepted', 1) taken
('filled', 3) taken
('partly filled', 2) too old, ignored
{'status': 'filled', 'version': 3}
```

Without the check the order would be "partly filled" at the end, for ever.

**In an interview** somebody will say "exactly once". Say politely that delivery exactly once does not exist between two systems. What exists is delivery at least once together with a receiver that recognises duplicates. The effect is the same as exactly once.

# Practice

## Two clicks or two orders
easy | 4 | idempotency
kind: choice
part: A key for each action

When does the page have to make up a new idempotency key?

```choices
+ When Ben opens a new order form | One form is one wish. Every try to send it carries the same key.
- With every request that it sends | Then a repetition has another key, and the server takes it for a new order.
- Once after signing in | Then the second real order of the day would be taken for a repetition of the first.
- Never, the server should do that | The server sees only two equal requests. It cannot know what the sender meant.
```

### Question
What do all repetitions of one wish have in common, and what is different for the next wish?

### Logic
1. A key stands for one wish, not for one request.
2. So it is made before the first try, and kept for all others.

### Code
Store the key together with the form until the answer is there. Then even a reload of the page after a crash sends the same key.

## Remember the answer
easy | 8 | idempotency key
part: A key for each action

Write `place(key, order)`. It creates an order at most once per key.

- New key: append the order to `ORDERS` and return `(201, {"id": n})`. `n` is the number of orders.
- Known key with the same order: return exactly the same answer as the first time.
- Known key with another order: return `(422, {"detail": "key was used for another order"})`.

```py starter
ORDERS, DONE = [], {}

def place(key, order):
    ORDERS.append(order)
    return 201, {"id": len(ORDERS)}
```

```py tests
a, b = {"symbol": "AAPL", "quantity": 100}, {"symbol": "MSFT", "quantity": 5}
place("k-1", a) == (201, {"id": 1})
place("k-1", a) == (201, {"id": 1})
place("k-2", a) == (201, {"id": 2})
place("k-1", a) == (201, {"id": 1})
place("k-1", {"quantity": 100, "symbol": "AAPL"}) == (201, {"id": 1})
place("k-1", b) == (422, {"detail": "key was used for another order"})
place("k-3", b) == (201, {"id": 3})
len(ORDERS) == 3
```

### Question
What do you have to remember for each key? One thing is not enough.

### Logic
1. If the key is in `DONE`, take the stored order and the stored answer.
2. If the order is a different one: 422. Otherwise return the stored answer.
3. If the key is new: do the work, store order and answer, return the answer.

### Code
```py
ORDERS, DONE = [], {}

def place(key, order):
    if key in DONE:
        asked, answer = DONE[key]
        if asked != order:
            return 422, {"detail": "key was used for another order"}
        return answer
    ORDERS.append(order)
    answer = 201, {"id": len(ORDERS)}
    DONE[key] = order, answer
    return answer
```

Two dictionaries with the same fields in another order are equal in Python. If you compare texts or fingerprints, sort the fields first.

## Done, but nothing there
hard | 10 | transaction, idempotency
kind: bug
part: Key and work belong together

The first try crashes in the middle. Ben tries again with the same key, the answer is "done", but there is no order. The two steps are there, and only one line is wrong. Find it and correct it.

```py given
import sqlite3
db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, symbol TEXT)")
db.execute("CREATE TABLE done_keys (key TEXT PRIMARY KEY)")

def count(table):
    return db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
```

```py buggy
def place(key, symbol, crash=False):
    db.execute("BEGIN IMMEDIATE")
    try:
        if db.execute("INSERT OR IGNORE INTO done_keys VALUES (?)", (key,)).rowcount == 0:
            db.execute("ROLLBACK")
            return "done before"
        if crash:
            raise RuntimeError("power failure")
        db.execute("INSERT INTO orders (symbol) VALUES (?)", (symbol,))
        db.execute("COMMIT")
        return "done"
    except RuntimeError:
        db.execute("COMMIT")  #!bug
        raise
```

```py tests
def crash(key):
    try: return place(key, "AAPL", crash=True)
    except RuntimeError: return "crashed"
(crash("k-1"), count("orders"), count("done_keys")) == ("crashed", 0, 0)
place("k-1", "AAPL") == "done"
(place("k-1", "AAPL"), count("orders")) == ("done before", 1)
(place("k-2", "MSFT"), count("orders"), count("done_keys")) == ("done", 2, 2)
```

### Question
At the moment of the crash, what has already been written, and what happens to it?

### Logic
1. The key is written, the order is not.
2. `COMMIT` in the branch for errors keeps the key.
3. After an error nothing may stay: `ROLLBACK`.

### Code
```py
def place(key, symbol, crash=False):
    db.execute("BEGIN IMMEDIATE")
    try:
        if db.execute("INSERT OR IGNORE INTO done_keys VALUES (?)", (key,)).rowcount == 0:
            db.execute("ROLLBACK")
            return "done before"
        if crash:
            raise RuntimeError("power failure")
        db.execute("INSERT INTO orders (symbol) VALUES (?)", (symbol,))
        db.execute("COMMIT")
        return "done"
    except RuntimeError:
        db.execute("ROLLBACK")
        raise
```

The nice thing about one transaction: the order of the two steps does not matter any more. Either both are there or none.

## At the same moment
medium | 5 | race condition, unique
kind: choice
part: Key and work belong together

The code first asks `SELECT ... WHERE key = 'k-1'`, finds nothing, and then creates the order. Two repetitions arrive one thousandth of a second apart, on two different servers. What reliably prevents the second order?

```choices
+ A unique key in the database, in the same transaction | The database lets only one of the two inserts through. The other one fails and undoes its order.
- A dictionary with the keys in memory | Each server has its own. The second one knows nothing of the first.
- A short pause before the `SELECT` | Both pause for the same time, and the gap is still there.
- A lock with `threading.Lock` | It works within one program, but here there are two.
```

### Question
Which place do both servers share?

### Logic
1. Look first, act later: in between somebody else can act.
2. Both servers share only the database.
3. So the database has to decide, with a rule that it always checks.

### Code
In T-SQL the second insert fails with error 2627. Catch it, roll back, read the stored answer and return it.

## Check the signature
medium | 10 | HMAC, webhook
part: When others call you

Write `accept(body, at, signature, now)`. It returns `True` if the message is real and not older than 300 seconds.

- The signature is the hex text of HMAC-SHA256 with `SECRET` over `at`, a dot, and the body. `at` is a number of seconds, `body` is bytes.
- A message from the future counts as wrong too, if it is more than 300 seconds ahead.

```py given
import hashlib, hmac
SECRET = b"known-only-to-both"
```

```py starter
def accept(body, at, signature, now):
    return signature != ""
```

```py tests
real = lambda body, at, secret=b"known-only-to-both": hmac.new(secret, str(at).encode() + b"." + body, hashlib.sha256).hexdigest()
body = b'{"order": 7, "filled": 100}'
accept(body, 1000, real(body, 1000), now=1010) == True
accept(body, 1000, real(body, 1000), now=1300) == True
accept(body, 1000, real(body, 1000), now=1301) == False
accept(body, 2000, real(body, 2000), now=1000) == False
accept(b'{"order": 7, "filled": 900}', 1000, real(body, 1000), now=1010) == False
accept(body, 1009, real(body, 1000), now=1010) == False
accept(body, 1000, real(body, 1000, b"guessed"), now=1010) == False
accept(body, 1000, "", now=1010) == False
```

### Question
Which three things go into the calculation, and in which form?

### Logic
1. The text to sign is `f"{at}.".encode() + body`.
2. `hmac.new(SECRET, text, hashlib.sha256).hexdigest()` is the signature that should be there.
3. Compare with `hmac.compare_digest`.
4. `abs(now - at) <= 300`.

### Code
```py
def accept(body, at, signature, now):
    wanted = hmac.new(SECRET, f"{at}.".encode() + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(wanted, signature) and abs(now - at) <= 300
```

The time limit only works because the time is signed as well. Without that, somebody could take an old message and write today's time next to it.

## Every signature is wrong
medium | 4 | webhook, raw body
kind: choice
part: When others call you

The code looks right, the secret is right, and still every message of the broker is refused. The endpoint begins like this:

```py
@app.post("/hooks/broker")
def broker(message: dict, x_signature: Annotated[str, Header()]):
    body = json.dumps(message).encode()
    if not hmac.compare_digest(sign(body), x_signature):
        raise HTTPException(401)
```

What is the reason?

```choices
+ The text was written anew, so its bytes are different | The broker signed `{"order":7}`, and `json.dumps` writes `{"order": 7}`. One space is enough.
- `compare_digest` only works with bytes | It takes texts as well, as long as they contain only plain letters and digits.
- The endpoint has to be `async` for this | That matters for reading the raw body, but it changes no signature.
- The header arrives in small letters | FastAPI finds headers in any spelling.
```

### Question
Over which bytes did the broker calculate, and over which do you?

### Logic
1. The broker signed the bytes that it sent.
2. You read them, make a dictionary, and write a new text.
3. The meaning is the same, the bytes are not.

### Code
Take `await request.body()`, check the signature, and only then read the JSON from the same bytes.

## Count every fill once
medium | 9 | duplicates
part: The same message again

Write `on_fill(event, symbol, quantity)` with the two tables that are given. Each event counts once, no matter how often it arrives. Return `True` if it was new. `quantity` may be negative for a sale. Store the id and the new position in one transaction.

```py given
import sqlite3
db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("CREATE TABLE seen (event TEXT PRIMARY KEY)")
db.execute("CREATE TABLE positions (symbol TEXT PRIMARY KEY, quantity INTEGER NOT NULL)")

def add_to_position(symbol, quantity):
    db.execute("INSERT INTO positions VALUES (?, ?) ON CONFLICT (symbol) DO UPDATE SET quantity = quantity + excluded.quantity", (symbol, quantity))

def positions():
    return dict(db.execute("SELECT symbol, quantity FROM positions"))
```

```py starter
def on_fill(event, symbol, quantity):
    add_to_position(symbol, quantity)
    return True
```

```py tests
(on_fill("e-1", "AAPL", 100), positions()) == (True, {"AAPL": 100})
(on_fill("e-1", "AAPL", 100), positions()) == (False, {"AAPL": 100})
(on_fill("e-2", "AAPL", 100), positions()) == (True, {"AAPL": 200})
(on_fill("e-3", "MSFT", -30), positions()) == (True, {"AAPL": 200, "MSFT": -30})
def broken():
    try: on_fill("e-4", "AAPL", None)
    except sqlite3.IntegrityError: pass
    if db.in_transaction: return "a transaction is still open"
    return db.execute("SELECT COUNT(*) FROM seen WHERE event = 'e-4'").fetchone()[0]
broken() == 0
(on_fill("e-4", "AAPL", 5), positions()["AAPL"]) == (True, 205)
```

### Question
How do you find out whether an id is new, without looking first? And what has to happen if the second step fails?

### Logic
1. `BEGIN IMMEDIATE`, then `INSERT OR IGNORE INTO seen`. `rowcount` says whether it was new.
2. Only if it was new, call `add_to_position`.
3. `COMMIT` at the end. After an error `ROLLBACK`, and hand the error on.

### Code
```py
def on_fill(event, symbol, quantity):
    db.execute("BEGIN IMMEDIATE")
    try:
        new = db.execute("INSERT OR IGNORE INTO seen VALUES (?)", (event,)).rowcount == 1
        if new:
            add_to_position(symbol, quantity)
        db.execute("COMMIT")
        return new
    except Exception:
        db.execute("ROLLBACK")
        raise
```

If the id stayed in `seen` after a failure, the repetition would be taken for a duplicate, and the fill would be lost. This way the sender may try again until it works.

## Filled, then accepted
medium | 5 | ordering
kind: choice
part: The same message again

The broker sends three messages about order 7: "accepted", "partly filled", "filled". The connection hangs for a moment, and they arrive in the order "accepted", "filled", "partly filled". The last one overwrites the status. How do you prevent that in the best way?

```choices
+ Take a message only if its version is higher | Every message carries a number that grows with each change of the order. Older ones are ignored.
- Sort the messages by the time of arrival | That is the wrong order that caused the problem.
- Ask the broker to send in the right order | It did. The order was changed on the way.
- Wait one minute after each message | Then everything is one minute late, and a message can still come after two.
```

### Question
How can you see from a message whether it is newer than what you know?

### Logic
1. The time of arrival says nothing.
2. The sender knows the real order and can number the changes.
3. The receiver compares with the number it has.

### Code
If a service sends no number, take the message only as a hint and ask for the current state: `GET /orders/7` at the broker. This is always right, and costs one call more.
