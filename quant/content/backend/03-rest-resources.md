---
title: REST: addresses that explain themselves
about: Name things, not actions, choose the right method, and answer so that nobody has to ask
minutes: 25
---

An API is used by people who cannot look over your shoulder: a colleague who builds the page, a program of a partner, you yourself in a year. If your addresses follow the usual rules, they guess right without asking. These rules are called REST. In this module you design the addresses for the orders of a trading desk and build them.

| Word | In plain words |
|---|---|
| API | the set of addresses that programs use to talk to your backend |
| REST | a style for APIs: every thing has an address, and the methods say what happens to it |
| resource | a thing with an address of its own, such as order 7 |
| collection | the address of all things of one kind, such as `/orders` |
| idempotent | sent twice, the result is the same as sent once |

## Things have names, methods do the work

Here is an API that grew without a plan:

```text
GET  /getOrders
POST /createOrder
GET  /order_details?id=7
POST /updateOrderPrice
GET  /deleteOrder?id=7
```

Every address has to be learned by heart. Now the same as REST:

| | `/orders` (all) | `/orders/7` (one) |
|---|---|---|
| `GET` | show the list | show this one |
| `POST` | add a new one | |
| `PUT` | | put this in place of the old one |
| `PATCH` | | change a few fields |
| `DELETE` | | remove it |

Whoever knows this table can use `/fills`, `/alerts` and `/portfolios` of your API too, without a manual. The rules behind it:

- The address holds a **noun**, in the plural: `/orders`. The verb is the method.
- One thing is the collection plus its number: `/orders/7`.
- Things that belong to another thing stand below it: `/orders/7/fills` are the fills of order 7. One level is enough. `/users/2/orders/7/fills/3` only makes sense if fill 3 cannot be found without all of that.
- Filters stand behind the question mark: `/orders?symbol=AAPL`. They do not name another thing, they choose from the list.
- One style for all: small letters, words separated by `-`, as in `/price-alerts`.

```py given
from decimal import Decimal
from fastapi import FastAPI, HTTPException, Response
from fastapi.testclient import TestClient
from pydantic import BaseModel

class NewOrder(BaseModel):
    symbol: str
    quantity: int
    limit: Decimal

class Change(BaseModel):
    quantity: int | None = None
    limit: Decimal | None = None
```

These lines are part of all examples below: the imports, a model for a new order, and one for a change in which every field may be missing.

```py run
app = FastAPI()
ORDERS = {7: {"id": 7, "symbol": "AAPL", "quantity": 100}, 8: {"id": 8, "symbol": "MSFT", "quantity": 50}}
FILLS = [{"order": 7, "quantity": 60}, {"order": 7, "quantity": 40}, {"order": 8, "quantity": 50}]

@app.get("/orders")
def orders(symbol: str | None = None):
    return [o for o in ORDERS.values() if symbol in (None, o["symbol"])]

@app.get("/orders/{number}")
def one_order(number: int):
    if number not in ORDERS:
        raise HTTPException(404, "There is no such order")
    return ORDERS[number]

@app.get("/orders/{number}/fills")
def fills(number: int):
    one_order(number)
    return [f for f in FILLS if f["order"] == number]

browser = TestClient(app)
for path in ["/orders?symbol=MSFT", "/orders/7", "/orders/7/fills", "/orders/9/fills", "/orders?symbol=TSLA"]:
    answer = browser.get(path)
    print(path, answer.status_code, answer.json())
```
```out
/orders?symbol=MSFT 200 [{'id': 8, 'symbol': 'MSFT', 'quantity': 50}]
/orders/7 200 {'id': 7, 'symbol': 'AAPL', 'quantity': 100}
/orders/7/fills 200 [{'order': 7, 'quantity': 60}, {'order': 7, 'quantity': 40}]
/orders/9/fills 404 {'detail': 'There is no such order'}
/orders?symbol=TSLA 200 []
```

Compare the last two lines. Order 9 does not exist, so its fills are a 404. The list of all orders does exist, it is only empty for `TSLA`. An empty list is 200 with `[]`, never a 404.

## A new thing gets an address

`POST /orders` creates an order, and the server chooses its number. The sender wants to know that number. So the answer has three parts:

```py run
app = FastAPI()
ORDERS = {}

@app.post("/orders", status_code=201)
def new_order(order: NewOrder, response: Response):
    number = len(ORDERS) + 1
    ORDERS[number] = {"id": number, "status": "open", **order.model_dump()}
    response.headers["Location"] = f"/orders/{number}"
    return ORDERS[number]

browser = TestClient(app)
answer = browser.post("/orders", json={"symbol": "AAPL", "quantity": 100, "limit": "195.50"})
print(answer.status_code)
print(answer.headers["Location"])
print(answer.json())
```
```out
201
/orders/1
{'id': 1, 'status': 'open', 'symbol': 'AAPL', 'quantity': 100, 'limit': 195.5}
```

- `201 Created` says: there is one more thing now. A plain 200 would only say "fine".
- `Location` is the address of the new order. A program can go there without knowing how your addresses are built.
- The body shows the order the way the server stored it, with the number and the status. So nobody has to ask again.
- `response: Response` lets you add headers to the answer that FastAPI is going to write.

A new order may wait in a queue and be created later. Then 201 would be a lie. `202 Accepted` says "I have it, but it is not done yet".

## Replace it or change it

Order 7 has 100 shares at 195.50. The limit should become 196. There are two ways to say this, and they mean different things:

```text
PUT /orders/7     {"symbol": "AAPL", "quantity": 100, "limit": "196"}     this is the new order 7
PATCH /orders/7   {"limit": "196"}                                       change only this
```

`PUT` replaces the whole thing. What is not in the body is gone. `PATCH` leaves everything alone that is not mentioned.

```py run
app = FastAPI()
ORDERS = {7: {"symbol": "AAPL", "quantity": 100, "limit": Decimal("195.50")}}

@app.put("/orders/{number}")
def replace(number: int, order: NewOrder):
    ORDERS[number] = order.model_dump()
    return ORDERS[number]

@app.patch("/orders/{number}")
def change(number: int, new: Change):
    ORDERS[number].update(new.model_dump(exclude_unset=True))
    return ORDERS[number]

browser = TestClient(app)
print(browser.patch("/orders/7", json={"limit": "196"}).json())
print(browser.put("/orders/7", json={"limit": "196"}).status_code)
```
```out
{'symbol': 'AAPL', 'quantity': 100, 'limit': 196}
422
```

- `exclude_unset=True` leaves out every field that the sender did not write. Without it the missing `quantity` would arrive as `None` and overwrite the 100.
- The `PUT` with only one field is a 422: its model wants a whole order.

After `DELETE` there is nothing left to show. The answer is `204 No Content`, a success without a body:

```py run
app = FastAPI()
ORDERS = {7: "AAPL"}

@app.delete("/orders/{number}", status_code=204)
def remove(number: int):
    if number not in ORDERS:
        raise HTTPException(404, "There is no such order")
    del ORDERS[number]

browser = TestClient(app)
first, second = browser.delete("/orders/7"), browser.delete("/orders/7")
print(first.status_code, repr(first.text))
print(second.status_code, second.json())
```
```out
204 ''
404 {'detail': 'There is no such order'}
```

The second answer is a 404, and still `DELETE` counts as idempotent. The word is about the state of the server and not about the answer: after one or two calls, order 7 is gone, and nothing else has happened.

| Method | Only reads | Twice is like once |
|---|---|---|
| `GET` | yes | yes |
| `PUT`, `DELETE` | no | yes |
| `POST` | no | no |
| `PATCH` | no | depends on the change |

This table decides what a program may do when no answer comes. It may send a `GET`, `PUT` or `DELETE` again. After a `POST` it must not, because there could be two orders then.

## When a verb is needed

Some things that people do are not "create, read, change, delete". Cancel an order. Approve a limit. Send a report again. There are three good ways, and you should choose one for the whole API:

| Way | Example | Good when |
|---|---|---|
| change a field | `PATCH /orders/7` with `{"status": "cancelled"}` | it is only a field and has no rules |
| an action below the thing | `POST /orders/7/cancel` | there are rules and consequences |
| the action is a thing itself | `POST /orders/7/cancellations` | you want to keep who did it, when and why |

For orders the second is common. Rules belong to it, and one of them is new: the request is correct, but it does not fit the state of the order. That is `409 Conflict`:

```py run
app = FastAPI()
ORDERS = {7: {"id": 7, "status": "open"}, 8: {"id": 8, "status": "filled"}}

@app.post("/orders/{number}/cancel")
def cancel(number: int):
    order = ORDERS.get(number)
    if order is None:
        raise HTTPException(404, "There is no such order")
    if order["status"] == "filled":
        raise HTTPException(409, "A filled order cannot be cancelled")
    order["status"] = "cancelled"
    return order

browser = TestClient(app)
for number in [7, 7, 8, 9]:
    answer = browser.post(f"/orders/{number}/cancel")
    print(number, answer.status_code, answer.json())
```
```out
7 200 {'id': 7, 'status': 'cancelled'}
7 200 {'id': 7, 'status': 'cancelled'}
8 409 {'detail': 'A filled order cannot be cancelled'}
9 404 {'detail': 'There is no such order'}
```

The second cancel of order 7 is a 200 and no error. The sender wanted the order to be cancelled, and it is. If the first answer got lost on the way, asking again does no harm.

**In an interview** you may get the question "PUT or POST?". Name the difference that matters: with `PUT` the sender knows the address and may repeat the call. With `POST` the server chooses the address, and a repeated call creates a second thing.

# Practice

## Give them good names
easy | 5 | REST, naming
kind: match
part: Things have names, methods do the work
labels: GET /orders/7 | PATCH /orders/7 | GET /orders?status=open | GET /orders/7/fills | POST /orders

An old API is being rebuilt. Which new address does the work of the old one?

```pairs
POST /changeOrderPrice with id=7 => PATCH /orders/7 | One field of one order changes. The method says "change", the address says what.
GET /getOrderById?id=7 => GET /orders/7 | One thing, and its number belongs into the path.
GET /openOrders => GET /orders?status=open | Open orders are not another kind of thing. It is the same list with a filter.
GET /fillsForOrder?order=7 => GET /orders/7/fills | The fills belong to order 7, so they stand below it.
POST /orders/createNew => POST /orders | The method already says that something new is created.
```

### Question
Which thing is each call about? And does it read, create or change?

### Logic
1. Find the noun: orders, or the fills of an order.
2. One thing has its number in the path. A choice from the list stands behind the `?`.
3. The verb in the old name becomes the method.

### Code
You see how five names with five styles become variations of one word. That is what makes an API easy to remember.

## Nothing found
easy | 4 | status codes, lists
kind: choice
part: Things have names, methods do the work

`GET /orders?symbol=TSLA` finds no order. The page shows an error message, because the endpoint answers with 404. The colleague who builds the page complains. What is right?

```choices
+ 200 with an empty list | The list exists, and today it has no entries. The page goes through zero entries and needs no special case.
- 404, and the page has to live with it | 404 says that the address is wrong. Here it is right, and tomorrow there may be an order.
- 204 without a body | The page expects a list. Without a body it has to check first whether there is something to read.
- 400, because nobody trades `TSLA` | The question was fine. 400 blames the sender.
```

### Question
What does not exist here: the address, or an order that fits?

### Logic
1. `/orders` is the collection. It is always there.
2. A filter chooses from it. The choice can be empty.

### Code
It is different with `GET /orders/99`. That address names one certain thing, and if it is not there, 404 is right.

## The fills of one order
easy | 7 | REST, 404
part: Things have names, methods do the work

Write `GET /orders/{number}/fills`. It answers with the list of quantities that were filled for this order. An order without fills has an empty list. An order that does not exist is a 404.

```py given
from fastapi import FastAPI, HTTPException

app = FastAPI()
ORDERS = {7: "AAPL", 8: "MSFT", 9: "NVDA"}
FILLS = [(7, 60), (8, 50), (7, 40)]
```

```py starter
@app.get("/orders/{number}/fills")
def fills(number: int):
    return FILLS
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/orders/7/fills").json() == [60, 40]
browser.get("/orders/8/fills").json() == [50]
(browser.get("/orders/9/fills").status_code, browser.get("/orders/9/fills").json()) == (200, [])
browser.get("/orders/10/fills").status_code == 404
```

### Question
How do you tell "no fills yet" from "no such order"?

### Logic
1. Look into `ORDERS` first. If the number is missing, raise a 404.
2. Then go through `FILLS` and take the quantities with this number.

### Code
```py
@app.get("/orders/{number}/fills")
def fills(number: int):
    if number not in ORDERS:
        raise HTTPException(404, "There is no such order")
    return [quantity for order, quantity in FILLS if order == number]
```

Without the first two lines a typing mistake in the number looks like an order that nobody has filled. Somebody may then wait all day.

## Tell me where it is
easy | 7 | POST, 201, Location
part: A new thing gets an address

Write `POST /watchlists`. It takes a name, stores the watchlist under the next number, and answers so that a program can go on: status 201, the header `Location` with the address of the new list, and the body `{"id": ..., "name": ...}`.

```py given
from fastapi import FastAPI, Response
from pydantic import BaseModel

class NewList(BaseModel):
    name: str

LISTS = {1: "Tech", 2: "Banks"}
```

```py starter
app = FastAPI()

@app.post("/watchlists")
def add(new: NewList, response: Response):
    return {"name": new.name}
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
answer = browser.post("/watchlists", json={"name": "Energy"})
answer.status_code == 201
answer.headers.get("Location") == "/watchlists/3"
answer.json() == {"id": 3, "name": "Energy"}
LISTS == {1: "Tech", 2: "Banks", 3: "Energy"}
del LISTS[1]
browser.post("/watchlists", json={"name": "Mines"}).json() == {"id": 4, "name": "Mines"}
```

### Question
What does the sender not know, although all the data came from there?

### Logic
1. The next number is one more than the highest: `max(LISTS) + 1`. Counting the entries goes wrong as soon as one was deleted.
2. `status_code=201` stands in the decorator.
3. `response.headers["Location"]` gets the address of the new list.

### Code
```py
app = FastAPI()

@app.post("/watchlists", status_code=201)
def add(new: NewList, response: Response):
    number = max(LISTS, default=0) + 1
    LISTS[number] = new.name
    response.headers["Location"] = f"/watchlists/{number}"
    return {"id": number, "name": new.name}
```

With a real database you do not calculate the number at all, the database gives it. Two requests at the same moment would otherwise get the same one.

## Is it done yet
medium | 4 | 201, 202
kind: choice
part: A new thing gets an address

`POST /reports` starts a calculation that takes four minutes. The endpoint puts the job into a queue and answers at once. Which answer is honest and useful?

```choices
+ 202, and the address where one can see how far it is | "I have it, it is not done." And the sender knows where to look instead of guessing.
- 201 with the address of the finished report | 201 says that the report exists. For four minutes the address would lead to nothing.
- 200 with an empty report | The page would show an empty report as if this were the result.
- No answer until the four minutes are over | Browsers and proxies often give up after 30 to 60 seconds. Then nobody knows whether it was started.
```

### Question
What is already true at the moment of the answer, and what is not?

### Logic
1. The order for the report was accepted. The report does not exist yet.
2. The sender needs a way to find out when it is ready.

### Code
How to build the queue and the status address comes later in this course, in the module about background jobs.

## The quantity that vanished
medium | 8 | PATCH, exclude_unset
kind: bug
part: Replace it or change it

Ben changes only the limit of order 7. After that the order has no quantity any more. Find the line and correct it.

```py given
from fastapi import FastAPI
from pydantic import BaseModel

class Change(BaseModel):
    quantity: int | None = None
    limit: float | None = None
    note: str | None = None

app = FastAPI()
ORDERS = {7: {"quantity": 100, "limit": 195.5, "note": "slowly"}}
```

```py buggy
@app.patch("/orders/{number}")
def change(number: int, new: Change):
    order = ORDERS[number]
    order.update(new.model_dump())  #!bug
    return order
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.patch("/orders/7", json={"limit": 196.0}).json() == {"quantity": 100, "limit": 196.0, "note": "slowly"}
browser.patch("/orders/7", json={"quantity": 80, "limit": 197.0}).json() == {"quantity": 80, "limit": 197.0, "note": "slowly"}
browser.patch("/orders/7", json={"note": None}).json() == {"quantity": 80, "limit": 197.0, "note": None}
browser.patch("/orders/7", json={}).json() == {"quantity": 80, "limit": 197.0, "note": None}
```

### Question
Ben sent one field. How many does `model_dump()` give?

### Logic
1. The model fills every missing field with `None`.
2. `update` then writes these `None` over the good values.
3. You need only the fields that were really sent. `exclude_unset=True` gives exactly those.

### Code
```py
@app.patch("/orders/{number}")
def change(number: int, new: Change):
    order = ORDERS[number]
    order.update(new.model_dump(exclude_unset=True))
    return order
```

`exclude_none=True` looks like a solution too, but it takes away something: nobody could empty the note any more. "Not sent" and "sent as empty" are two different things.

## May I send it again
medium | 5 | idempotent, retry
kind: choice
part: Replace it or change it

A program sends a request, and the connection breaks before the answer arrives. It does not know whether the server has done the work. Which of these may it send again without asking first? Pick every one that is right.

```choices
+ `DELETE /alerts/57` | After one or two calls the alert is gone. Nothing else changes.
+ `PUT /limits/AAPL` with `{"max": 500}` | It says what the limit should be. Twice the same value is the same value.
+ `GET /positions` | It only reads.
- `POST /orders` with 100 AAPL | The second call can be a second order, and then you hold 200.
- `PATCH /positions/AAPL` with `{"add": 100}` | "Add 100" done twice is 200 more. A change that says the final value would be safe.
```

### Question
For each one: what is different on the server if it runs twice?

### Logic
1. Reading changes nothing.
2. "Should be 500" and "should be gone" describe a final state. Repeating leads to the same state.
3. "One more" and "add 100" describe a step. Repeating takes the step again.

### Code
For orders there is a solution as well: the sender gives each order a key of its own, and the server refuses to do the same key twice. It has a whole module later in this course.

## Clean up a DELETE
easy | 6 | DELETE, 204
part: Replace it or change it

Write `DELETE /alerts/{number}`. If the alert exists, it is removed and the answer is 204 without a body. If not, it is a 404.

```py given
from fastapi import FastAPI, HTTPException

app = FastAPI()
ALERTS = {57: "AAPL above 200", 58: "MSFT below 400"}
```

```py starter
@app.delete("/alerts/{number}")
def remove(number: int):
    return {"deleted": True}
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
first = browser.delete("/alerts/57")
(first.status_code, first.text) == (204, "")
ALERTS == {58: "MSFT below 400"}
browser.delete("/alerts/57").status_code == 404
browser.delete("/alerts/99").status_code == 404
ALERTS == {58: "MSFT below 400"}
```

### Question
What is there to show after something was removed?

### Logic
1. `status_code=204` in the decorator.
2. Raise a 404 if the number is not in `ALERTS`.
3. Remove it and return nothing.

### Code
```py
@app.delete("/alerts/{number}", status_code=204)
def remove(number: int):
    if number not in ALERTS:
        raise HTTPException(404, "There is no such alert")
    del ALERTS[number]
```

Some teams answer 204 to the second call as well. Both are common. What matters is that all addresses of one API do it the same way.

## Cancel it properly
hard | 12 | actions, 409
part: When a verb is needed

Write `POST /orders/{number}/cancel` with the rules of the desk:

- unknown order: 404
- status `open` or `partly filled`: it becomes `cancelled`, the answer is 200 with the order
- already `cancelled`: 200 with the order, nothing changes, and there is no second entry in `LOG`
- `filled`: 409

Every real cancellation adds the number of the order to `LOG`.

```py given
from fastapi import FastAPI, HTTPException

app = FastAPI()
ORDERS = {7: {"id": 7, "status": "open"}, 8: {"id": 8, "status": "filled"}, 9: {"id": 9, "status": "partly filled"}}
LOG = []
```

```py starter
@app.post("/orders/{number}/cancel")
def cancel(number: int):
    order = ORDERS[7]
    return order
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
answer = browser.post("/orders/7/cancel")
(answer.status_code, answer.json()) == (200, {"id": 7, "status": "cancelled"})
(browser.post("/orders/7/cancel").status_code, LOG) == (200, [7])
browser.post("/orders/9/cancel").json() == {"id": 9, "status": "cancelled"}
browser.post("/orders/8/cancel").status_code == 409
ORDERS[8] == {"id": 8, "status": "filled"}
browser.post("/orders/10/cancel").status_code == 404
LOG == [7, 9]
```

### Question
Which of the four cases changes something? Which ones are errors, and whose mistake is it?

### Logic
1. Find the order, or raise a 404.
2. A filled order: 409, because the request does not fit the state.
3. Only if it is not cancelled yet: change the status and write into the log.
4. In both good cases return the order.

### Code
```py
@app.post("/orders/{number}/cancel")
def cancel(number: int):
    order = ORDERS.get(number)
    if order is None:
        raise HTTPException(404, "There is no such order")
    if order["status"] == "filled":
        raise HTTPException(409, "A filled order cannot be cancelled")
    if order["status"] != "cancelled":
        order["status"] = "cancelled"
        LOG.append(number)
    return order
```

With `PATCH /orders/7` and `{"status": "cancelled"}` these rules would have nowhere to stand. Somebody would sooner or later send `{"status": "filled"}`.

## Which way for approvals
medium | 4 | REST, actions
kind: choice
part: When a verb is needed

Large orders have to be approved by Mia. Later somebody must be able to see who approved which order, when, and with which comment. Which design carries that best?

```choices
+ `POST /orders/7/approvals`, and `GET` on the same address | Each approval is a thing with a person, a time and a comment, and one can list them.
- `PATCH /orders/7` with `{"approved": true}` | The order knows only yes or no. Who, when and why have no place.
- `GET /orders/7/approve` | A GET must not change anything. The preview of a chat could approve the order.
- `POST /approveOrder` with `{"id": 7}` | It works, but the address breaks the pattern of the others, and there is nothing to list.
```

### Question
Is "approve" only a step, or is something left over that people will want to look at?

### Logic
1. Person, time and comment are data.
2. Data that somebody wants to read later needs an address.
3. So the approval is a thing of its own, below the order.

### Code
When you hesitate about a verb, look for the noun behind it. Approve leaves an approval, cancel leaves a cancellation, pay leaves a payment.
