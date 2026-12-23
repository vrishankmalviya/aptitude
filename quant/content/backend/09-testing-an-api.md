---
title: Tests you can trust
about: What to test on which level, how to stop the clock, and how to tell a good test from a green one
minutes: 25
---

A test is a small program that uses your code and complains if the result is wrong. You run all of them before every release, and after every change that an AI made for you. The question is not how many you have. The question is: **would one of them turn red if the code were wrong?** In this module you write tests on three levels, take control of time and database, and learn to test the tests.

| Word | In plain words |
|---|---|
| unit test | tests one function or class, without web and database |
| integration test | tests several parts together, for example endpoint and database |
| fake | a simple stand-in that behaves like the real part |
| fixture | what a test needs before it can begin, such as a filled database |
| edge case | a value exactly at a border, where mistakes like to hide |

## Three levels

In most projects the tests lie in the folder `tests/` and are started with `pytest`. It runs every function whose name begins with `test_`. A line `assert something` does nothing if `something` is true, and otherwise the test is red. This small runner does the same, so that you can see it here:

```py given
import sqlite3
from datetime import datetime, timedelta, timezone
from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

def run(*tests):
    for test in tests:
        try:
            test()
            print("green", test.__name__)
        except AssertionError as error:
            print("RED  ", test.__name__, error)

def fee(quantity, price):
    """1 per mille of the value, at least 1.00."""
    return max(1.0, round(quantity * price * 0.001, 2))
```

The lowest level tests a rule alone. `fee` stands above: one thousandth of the value, but at least 1.00.

```py run
def test_fee_is_one_per_mille():
    assert fee(100, 50) == 5.0

def test_fee_has_a_minimum():
    assert fee(1, 50) == 1.0

def test_fee_at_the_border():
    assert fee(10, 100) == 1.0
    assert fee(11, 100) == 1.1

run(test_fee_is_one_per_mille, test_fee_has_a_minimum, test_fee_at_the_border)
```
```out
green test_fee_is_one_per_mille
green test_fee_has_a_minimum
green test_fee_at_the_border
```

- One test for one statement, and the name is the statement. If it turns red, the name already tells you what is broken.
- The border is a value of 1000: up to there the minimum counts. Mistakes such as `<` in place of `<=` can only be seen at borders.

The three levels and what they are good for:

| Level | Tests | How many | Speed |
|---|---|---|---|
| unit | rules, calculations, all borders | many | thousands per second |
| integration | endpoint, checks and database together | some | a few per second |
| end to end | the real page in a real browser | a handful, only the most important ways | seconds each |

Test each thing on the lowest level on which it can go wrong. All twenty borders of the fee belong to the unit tests. One test through the endpoint is then enough to see that the fee arrives there.

## Through the endpoint, with a fresh database

An integration test sends real requests and uses a real database, but a small one of its own. The endpoint gets its connection with `Depends`, so the test can hand in another one:

```py given
app = FastAPI()

class NewOrder(BaseModel):
    symbol: str
    quantity: int = Field(gt=0)

def get_db():
    raise RuntimeError("the real database, never in a test")

@app.post("/orders", status_code=201)
def new_order(order: NewOrder, db=Depends(get_db)):
    number = db.execute("INSERT INTO orders (symbol, quantity) VALUES (?, ?)", (order.symbol, order.quantity)).lastrowid
    return {"id": number}

@app.get("/orders")
def orders(db=Depends(get_db)):
    return [{"id": i, "symbol": s, "quantity": q} for i, s, q in db.execute("SELECT id, symbol, quantity FROM orders")]
```

```py run
def fresh():
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, symbol TEXT, quantity INTEGER)")
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app)

def test_an_order_is_stored():
    browser = fresh()
    answer = browser.post("/orders", json={"symbol": "AAPL", "quantity": 100})
    assert answer.status_code == 201
    assert browser.get("/orders").json() == [{"id": 1, "symbol": "AAPL", "quantity": 100}]

def test_a_wrong_order_leaves_nothing_behind():
    browser = fresh()
    assert browser.post("/orders", json={"symbol": "AAPL", "quantity": 0}).status_code == 422
    assert browser.get("/orders").json() == []

run(test_an_order_is_stored, test_a_wrong_order_leaves_nothing_behind)
run(test_a_wrong_order_leaves_nothing_behind, test_an_order_is_stored)
```
```out
green test_an_order_is_stored
green test_a_wrong_order_leaves_nothing_behind
green test_a_wrong_order_leaves_nothing_behind
green test_an_order_is_stored
```

- `fresh()` is the fixture: a new, empty database for every test. So the tests do not know each other, and they are green in any order.
- The first test does not only look at the answer. It looks at the **effect**, by reading the orders again. An endpoint that says 201 and stores nothing would be caught.
- The real `get_db` raises an error. If a test forgets to swap it, it fails loudly instead of writing into the real database.

> SQLite is fine for these lessons. In a real project test against the same database that you use on the server, for example a SQL Server in a container. They differ in types, in locks and in small things such as the comparison of capital and small letters.

## Take the clock into your hand

"A session ends after 30 minutes." How do you test that? Not with waiting. Code that asks for the time itself cannot be tested well, so hand the clock in:

```py run
class Sessions:
    def __init__(self, now):
        self.now, self.last_seen = now, {}

    def touch(self, name):
        self.last_seen[name] = self.now()

    def alive(self, name):
        return self.now() - self.last_seen[name] < timedelta(minutes=30)

class Clock:
    def __init__(self):
        self.time = datetime(2026, 3, 2, 9, 30, tzinfo=timezone.utc)
    def __call__(self):
        return self.time
    def forward(self, **step):
        self.time += timedelta(**step)

def test_a_session_ends_after_30_minutes():
    clock = Clock()
    sessions = Sessions(now=clock)
    sessions.touch("ben")
    clock.forward(minutes=29, seconds=59)
    assert sessions.alive("ben")
    clock.forward(seconds=1)
    assert not sessions.alive("ben")

run(test_a_session_ends_after_30_minutes)
```
```out
green test_a_session_ends_after_30_minutes
```

- `Sessions` gets a function `now`. On the server that is `lambda: datetime.now(timezone.utc)`, in the test it is a clock that stands still until you move it.
- `__call__` allows `clock()`, as if the object were a function.
- The test checks both sides of the border, one second apart, and takes no time at all.

The same trick helps with everything that is different each time: random numbers, new ids, the answer of another service. Hand it in, and the test decides.

## Test the test

This is the most important part when code comes from an AI, because the tests come from there too. All of these are green. None of them would notice a mistake:

```py run
def weak_fee(quantity, price):
    return 1.0

def test_fee_runs():
    fee_now = weak_fee(100, 50)
    assert fee_now is not None

def test_fee_small():
    assert weak_fee(1, 50) == 1.0

def test_fee_same_as_code():
    quantity, price = 1, 50
    assert weak_fee(quantity, price) == max(1.0, round(quantity * price * 0.001, 2))

run(test_fee_runs, test_fee_small, test_fee_same_as_code)
```
```out
green test_fee_runs
green test_fee_small
green test_fee_same_as_code
```

`weak_fee` always gives 1.0, and still everything is green. Why?

- The first test only checks that something comes back.
- The second one checks a case in which the wrong code is right by chance.
- The third one calculates the expected value with the same formula as the code. If the formula is wrong, both are wrong in the same way. An expected value should be a number that you worked out by hand.

There is a simple way to find out whether a test is worth something: **break the code on purpose and see whether it turns red.** Change `<` into `<=`, remove a condition, return a constant. This is called mutation testing, and there are tools that do it for you. For one important rule you can do it by hand:

```py run
def fee_ok(q, p): return max(1.0, round(q * p * 0.001, 2))
def no_minimum(q, p): return round(q * p * 0.001, 2)
def always_one(q, p): return 1.0
def per_cent(q, p): return max(1.0, round(q * p * 0.01, 2))

def tests_pass(fee):
    return fee(100, 50) == 5.0 and fee(1, 50) == 1.0

for version in (fee_ok, no_minimum, always_one, per_cent):
    print(f"{version.__name__:11}", "green" if tests_pass(version) else "red")
```
```out
fee_ok      green
no_minimum  red
always_one  red
per_cent    red
```

Two checks with the right values find all three broken versions. That is worth more than ten tests without a point.

A last sign of a bad test: it is red now and then, without any change. Such a test is called flaky. Usually it depends on the real clock, on the order of the tests, or on another service. Repair it at once or remove it. Otherwise people learn to ignore red.

**In an interview** you may be asked "How do you know that your tests are good?". Do not answer with a percentage of covered lines. Say: I break the code and look whether they notice.

# Practice

## Which level
easy | 5 | unit, integration
kind: match
part: Three levels
labels: unit test | integration test | end to end

On which level do you test it?

```pairs
The fee for 12 different values => unit test | A calculation with borders. Fast, and nothing else is needed.
`POST /orders` stores a row and answers 201 => integration test | Endpoint, model and database have to work together.
Somebody can sign in with a real browser and buy something => end to end | The most important way through everything. One such test is enough.
A date on a weekend counts as Monday => unit test | A rule about dates needs no web.
The query for the open orders of Ben leaves out those of Asha => integration test | Only a database can say whether the SQL is right.
```

### Question
What is the smallest set of parts with which this mistake can be seen?

### Logic
1. Only a calculation: unit test.
2. SQL or an address takes part: integration test.
3. Page, sign-in and backend together: end to end.

### Code
If you have the choice, take the lower level. It is faster, and when it turns red you know at once where to look.

## Tests for a discount
easy | 8 | unit test, borders
part: Three levels

The rule: from 1000 shares on, the fee is halved. `check(fee)` gets a version of the function `fee(quantity, base)` and returns `True` if it is right. Fill it with checks that let the right version pass and catch every wrong one. The function returns a number, for example `fee(10, 8.0)` is 8.0.

```py starter
def check(fee):
    return fee(10, 8.0) == 8.0
```

```py tests
right = lambda q, base: base / 2 if q >= 1000 else base
check(right) == True
check(lambda q, base: base) == False
check(lambda q, base: base / 2) == False
check(lambda q, base: base / 2 if q > 1000 else base) == False
check(lambda q, base: base / 2 if q >= 999 else base) == False
check(lambda q, base: 4.0 if q >= 1000 else base) == False
check(lambda q, base: base / 2 if q == 1000 else base) == False
```

### Question
At which number does the rule change? Which values lie directly beside it?

### Logic
1. Check one value just below the border, 999: the full fee.
2. Check the border itself, 1000: half.
3. Check one far above it: still half.
4. Use another `base` once, so that a fixed number is noticed.

### Code
```py
def check(fee):
    return (fee(999, 8.0) == 8.0
            and fee(1000, 8.0) == 4.0
            and fee(5000, 6.0) == 3.0)
```

Three values are enough if they are the right ones. `fee(10, 8.0)` alone lets five of six wrong versions through.

## Green alone, red together
medium | 5 | isolation, fixture
kind: choice
part: Through the endpoint, with a fresh database

`test_new_order` is green when you start it alone. If all tests run, it is red: it expects one order and finds three. What is the right repair?

```choices
+ Give every test a fresh, empty database | Then no test sees what another one left behind, and the order of the tests does not matter.
- Expect three orders in place of one | It is green today. With the next new test it is red again.
- Start this test before all others | It hides the problem, and tomorrow another test has it.
- Delete the first two orders at the start of the test | It depends on what the others have done, only in another way.
```

### Question
Where do the two other orders come from?

### Logic
1. Other tests stored them in the same database.
2. So this test depends on its neighbours.
3. The repair takes away what they share.

### Code
A new database in memory costs less than a millisecond. With a big real database there is another way: start a transaction before each test and roll it back afterwards.

## Look at the effect
medium | 9 | integration test, TestClient
part: Through the endpoint, with a fresh database

Write `check(app)`. It gets an app with `DELETE /alerts/{number}` and `GET /alerts`, and returns `True` if the app is right:

- alert 57 exists at the start and can be deleted, with status 204
- afterwards it is gone from the list, and 58 is still there
- deleting it again is a 404

The list answers with numbers, such as `[57, 58]`.

```py given
from fastapi import FastAPI, Response
from fastapi.testclient import TestClient

def build(remove):
    app, alerts = FastAPI(), [57, 58]
    app.get("/alerts")(lambda: alerts)
    @app.delete("/alerts/{number}")
    def delete(number: int):
        return Response(status_code=remove(alerts, number))
    return app

def right(alerts, number):
    if number not in alerts: return 404
    alerts.remove(number)
    return 204
```

```py starter
def check(app):
    browser = TestClient(app)
    return browser.delete("/alerts/57").status_code == 204
```

```py tests
check(build(right)) == True
def forgets(alerts, number): return 204 if number in alerts else 404
def all_gone(alerts, number): return (404 if number not in alerts else alerts.clear() or 204)
def always_fine(alerts, number): return (alerts.remove(number) if number in alerts else None) or 204
def wrong_status(alerts, number): return (404 if number not in alerts else alerts.remove(number) or 200)
check(build(forgets)) == False
check(build(all_gone)) == False
check(build(always_fine)) == False
check(build(wrong_status)) == False
```

### Question
How do you find out whether something was really deleted, and only that?

### Logic
1. Keep the status of the first delete.
2. Then read the list. It must be exactly `[58]`.
3. Delete once more and look at the status.
4. All three have to be right.

### Code
```py
def check(app):
    browser = TestClient(app)
    first = browser.delete("/alerts/57").status_code
    left = browser.get("/alerts").json()
    second = browser.delete("/alerts/57").status_code
    return (first, left, second) == (204, [58], 404)
```

"Is 57 gone?" is only half of the test. The version that deletes everything would pass it.

## Hand in the clock
medium | 9 | clock, dependency
part: Take the clock into your hand

`Quote` holds a price and is "fresh" for 5 seconds. At the moment it asks the computer for the time. Change the class so that the clock is handed in as `now`, a function without parameters that returns seconds. A price is fresh for less than 5 seconds. Before the first price nothing is fresh.

```py starter
import time

class Quote:
    def __init__(self, now=time.monotonic):
        self.price = None
        self.at = 0

    def update(self, price):
        self.price = price
        self.at = time.monotonic()

    def fresh(self):
        return time.monotonic() - self.at < 5
```

```py tests
clock = {"t": 1000.0}
quote = Quote(now=lambda: clock["t"])
quote.fresh() == False
quote.update(195.5)
quote.fresh() == True
clock["t"] = 1004.9
quote.fresh() == True
clock["t"] = 1005.0
quote.fresh() == False
quote.update(196)
(quote.fresh(), quote.price) == (True, 196)
clock["t"] = 0.0
Quote(now=lambda: clock["t"]).fresh() == False
```

### Question
In which places does the class ask for the time? And what is `at` before the first price?

### Logic
1. Keep the function: `self.now = now`.
2. Replace every `time.monotonic()` by `self.now()`.
3. Without a price `at` is `None`, and then nothing is fresh.

### Code
```py
import time

class Quote:
    def __init__(self, now=time.monotonic):
        self.now = now
        self.price = None
        self.at = None

    def update(self, price):
        self.price = price
        self.at = self.now()

    def fresh(self):
        return self.at is not None and self.now() - self.at < 5
```

The default `time.monotonic` stays, so nothing changes for the rest of the program. It is written without brackets: the function is handed over and not its result.

## The test that sleeps
easy | 4 | clock, flaky
kind: choice
part: Take the clock into your hand

An AI wrote this test. It is green on your laptop. In the pipeline it is red about once a week.

```py
def test_quote_gets_old():
    quote.update(195.5)
    time.sleep(4.9)
    assert quote.fresh()
    time.sleep(0.1)
    assert not quote.fresh()
```

What is the best repair?

```choices
+ Hand in a clock that the test moves itself | It is exact, and the test takes no time.
- Sleep 4 seconds instead of 4.9 | It fails less often. But nobody checks the border any more, and it still costs five seconds.
- Repeat the test until it is green | Then it is always green in the end, also when the code is wrong.
- Remove the test, the code is simple | Then nobody notices when somebody changes 5 into 50.
```

### Question
How long does `sleep(4.9)` really take on a busy machine?

### Logic
1. `sleep` waits **at least** that long. On a busy machine it is more.
2. After 5.0 seconds the first check is red, although the code is right.
3. So the test depends on something that has nothing to do with the code.

### Code
A hundred tests with five seconds each are eight minutes. Then nobody starts them before a commit any more.

## Worth nothing
medium | 6 | review, tests
kind: choice
part: Test the test

An AI wrote four tests for `position(fills)`, which adds up the quantities of a list of fills. A sale has a negative quantity. Which tests would stay green if the function forgot the sales? Pick every one that is right.

```choices
+ `assert position([]) == 0` | Without any fills nothing can be forgotten.
+ `assert position([100, 50]) == 150` | There are only purchases here. The broken version gives 150 too.
+ `assert isinstance(position([100, -40]), int)` | It asks only for the type. 100 is an `int` as well.
- `assert position([100, -40]) == 60` | The broken version gives 100, so this one turns red.
- `assert position([-30]) == -30` | The broken version gives 0. This one notices it.
```

### Question
What does the broken version return for each of the lists?

### Logic
1. Imagine `sum(f for f in fills if f > 0)`.
2. Work out its result for each test.
3. If it is the same as the expected one, the test notices nothing.

### Code
You have just done mutation testing in your head. Do it with every test that you did not write yourself: which mistake would this test catch? If you cannot name one, it is decoration.

## The wrong side is tested
hard | 10 | mock, review
kind: bug
part: Test the test

`close_day` has to send Ben a report with the total. The test is green. But the evening report has been empty for a week. The test looks at the wrong thing. Correct the marked line, so that the check is true only if the message was sent to `ben` with the text `Total: 60`. `check(close_day)` gets a version of the function.

```py given
class PretendMail:
    def __init__(self):
        self.sent = []
    def send(self, to, text):
        self.sent.append((to, text))

def right(fills, mail):
    mail.send("ben", f"Total: {sum(fills)}")
```

```py buggy
def check(close_day):
    mail = PretendMail()
    close_day([100, -40], mail)
    return mail.sent != None  #!bug
```

```py tests
check(right) == True
check(lambda fills, mail: None) == False
check(lambda fills, mail: mail.send("ben", "Total: ")) == False
check(lambda fills, mail: mail.send("asha", f"Total: {sum(fills)}")) == False
check(lambda fills, mail: [right(fills, mail), right(fills, mail)]) == False
check(lambda fills, mail: mail.send("ben", "Total: 100")) == False
```

### Question
When is `mail.sent != None` false?

### Logic
1. `mail.sent` is a list from the beginning, so it is never `None`. The check is always true.
2. The effect of this function is a message. So compare the list of messages.
3. Exactly one, to `ben`, with the right text.

### Code
```py
def check(close_day):
    mail = PretendMail()
    close_day([100, -40], mail)
    return mail.sent == [("ben", "Total: 60")]
```

Compare the whole list and not only `len(...) == 1` or "was `send` called?". A pretend part that is only asked whether it was called hides exactly the mistakes that users see.
