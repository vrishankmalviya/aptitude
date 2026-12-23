---
title: Errors and versions
about: One shape for every error, a description for other programmers, and changes that break nobody
minutes: 25
---

Two things decide whether others like to work with your API. When something goes wrong, does the answer say what, in a form that a program can read? And when you change something, do their programs keep running? Both can be planned from the first day, and both are hard to repair later.

| Word | In plain words |
|---|---|
| client | the program that calls your API: a page, an app, a script |
| exception handler | a function that turns a Python error into an answer |
| contract | what the client may rely on: addresses, fields, types, status codes |
| OpenAPI | a file in a standard format that describes an API, FastAPI writes it for you |
| breaking change | a change after which an existing client no longer works |

## One shape for all errors

Look at the errors of an API that nobody has planned:

```text
404   {"detail": "Not Found"}
422   {"detail": [{"type": "greater_than", "loc": ["body", "quantity"], "msg": "...", "input": 0}]}
409   {"error": "too late"}
500   Internal Server Error
```

Four errors, four shapes, and the last one is not even JSON. The page needs four ways to read them, and usually has one, so it shows "undefined". There is a common shape for this, called **problem details** (the standard has the number RFC 9457):

```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json

{
  "type": "https://desk.example/problems/order-already-filled",
  "title": "The order is already filled",
  "status": 409,
  "detail": "Order 8 was filled at 14:31 UTC and cannot be cancelled."
}
```

| Field | For whom | Rule |
|---|---|---|
| `type` | the program | a name for this kind of error, it never changes |
| `title` | the person | the same short text for every error of this kind |
| `status` | both | the status code once more |
| `detail` | the person | what happened this time |

You may add fields of your own. The important part is the split: a program decides by `type`, a person reads `title` and `detail`. If a program has to search in the text for people ("does it contain *filled*?"), it breaks as soon as somebody improves the wording.

Many teams use a short code such as `"code": "order_filled"` instead of the address in `type`. That is fine too. What counts is that every error looks the same.

## Errors that travel by themselves

Where do the errors come from? Your rules should not know anything about HTTP. They raise an error of their own, and one place turns it into an answer:

```py given
from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

class DeskError(Exception):
    status, code = 400, "desk_error"

class NotThere(DeskError):
    status, code = 404, "not_there"

class AlreadyFilled(DeskError):
    status, code = 409, "order_filled"

def problem(status, code, detail, **more):
    return JSONResponse({"code": code, "status": status, "detail": detail, **more}, status_code=status,
                        media_type="application/problem+json")
```

`DeskError` is the parent of all errors of this desk. Each child brings its status and its code. `problem` writes the one shape. The next examples use both.

```py run
app = FastAPI()
ORDERS = {7: "open", 8: "filled"}

@app.exception_handler(DeskError)
def desk_error(request, error):
    return problem(error.status, error.code, str(error))

def cancel(number):
    if number not in ORDERS:
        raise NotThere(f"There is no order {number}")
    if ORDERS[number] == "filled":
        raise AlreadyFilled(f"Order {number} is already filled")
    ORDERS[number] = "cancelled"

@app.post("/orders/{number}/cancel")
def cancel_order(number: int):
    cancel(number)
    return {"status": "cancelled"}

browser = TestClient(app)
for number in [7, 8, 9]:
    answer = browser.post(f"/orders/{number}/cancel")
    print(answer.status_code, answer.json())
```
```out
200 {'status': 'cancelled'}
409 {'code': 'order_filled', 'status': 409, 'detail': 'Order 8 is already filled'}
404 {'code': 'not_there', 'status': 404, 'detail': 'There is no order 9'}
```

- `cancel` is plain Python. A script or a nightly job can use it too, and gets a normal Python error.
- `@app.exception_handler(DeskError)` catches this error and all its children, no matter how deep in the code they were raised.
- The endpoint has only the good case in it. That makes it short.

The errors that FastAPI itself raises go through the same door. For a 422 the handler also makes the list of problems shorter and leaves out the values, because they could be a password:

```py run
app = FastAPI()

class NewOrder(BaseModel):
    symbol: str
    quantity: int = Field(gt=0)

@app.exception_handler(RequestValidationError)
def wrong_input(request, error):
    fields = [{"field": ".".join(map(str, e["loc"][1:])), "problem": e["msg"]} for e in error.errors()]
    return problem(422, "invalid", "Some fields are not right", fields=fields)

@app.post("/orders")
def new_order(order: NewOrder):
    return order

answer = TestClient(app).post("/orders", json={"quantity": 0})
print(answer.status_code, answer.json())
```
```out
422 {'code': 'invalid', 'status': 422, 'detail': 'Some fields are not right', 'fields': [{'field': 'symbol', 'problem': 'Field required'}, {'field': 'quantity', 'problem': 'Input should be greater than 0'}]}
```

One kind is left: errors that nobody expected. A bug, a database that is gone. Here the rule is the opposite of all others. **Say as little as possible outside, and as much as possible inside.** The text of a Python error can contain names of tables, paths and pieces of data.

```py run
import logging, sys
logging.basicConfig(stream=sys.stdout, level=logging.ERROR, format="LOG %(message)s", force=True)
app = FastAPI()

@app.exception_handler(Exception)
def surprise(request, error):
    logging.error("%s %s failed: %r", request.method, request.url.path, error)
    return problem(500, "internal", "Something went wrong on our side. Please tell us the number E-1042.")

@app.get("/positions")
def positions():
    return {}["AAPL"]

browser = TestClient(app, raise_server_exceptions=False)
answer = browser.get("/positions")
print(answer.status_code, answer.json())
```
```out
LOG GET /positions failed: KeyError('AAPL')
500 {'code': 'internal', 'status': 500, 'detail': 'Something went wrong on our side. Please tell us the number E-1042.'}
```

- The log has the cause. The user gets a number that they can tell you, and with it you find the line in the log. In a real app you make a new number for each request.
- `raise_server_exceptions=False` is only for this example. Normally `TestClient` throws such errors into your test, so that you notice them.

## The description comes for free

Another programmer wants to know: which addresses are there, what do I send, what comes back? FastAPI writes this down while you code. The result is at `/openapi.json`, and `/docs` shows it as a page on which one can try everything.

It can only describe what it knows. Compare two endpoints:

```py run
app = FastAPI()

class Position(BaseModel):
    symbol: str
    quantity: int = Field(description="Negative means short")

@app.get("/a")
def a():
    return {"symbol": "AAPL", "quantity": 100}

@app.get("/positions/{symbol}", summary="One position", responses={404: {"description": "No such position"}})
def one_position(symbol: str) -> Position:
    return Position(symbol=symbol, quantity=100)

paths = app.openapi()["paths"]
print(paths["/a"]["get"]["responses"]["200"]["content"]["application/json"]["schema"])
print(paths["/positions/{symbol}"]["get"]["responses"]["200"]["content"]["application/json"]["schema"])
print(list(paths["/positions/{symbol}"]["get"]["responses"]))
```
```out
{}
{'$ref': '#/components/schemas/Position'}
['200', '404', '422']
```

- About `/a` the description says nothing: `{}` means "anything".
- `-> Position` is a promise. FastAPI writes it into the description, checks the answer against it, and removes fields that are not in the model.
- `responses` tells which errors one has to expect.

Because the description is a file for programs, other programs can work with it. There are tools that write a finished client from it, for TypeScript or C#. Then the colleague who builds the page does not type field names from memory.

## Changes that break nobody

Your API is used by programs that you cannot change. A phone app from last year is still installed on phones. So before every change ask one question: **does a client that knows nothing about it still work?**

| Change | Breaks an old client? |
|---|---|
| a new address | no |
| a new field in the answer | no, if clients ignore what they do not know |
| a new optional field in the request | no |
| a new **required** field in the request | yes, old clients do not send it |
| a field renamed or removed | yes |
| another type: `195.5` becomes `"195.50"` | yes |
| another meaning: price in cents instead of dollars | yes, and nobody gets an error |

The rule behind the table: you may ask for less and give more. Never the other way round.

A new name is needed after all? Then both live side by side for a while:

```py run
app = FastAPI()

@app.get("/orders/{number}")
def order(number: int):
    limit = "195.50"
    return {"id": number, "limit_price": limit, "price": limit}

print(TestClient(app).get("/orders/7").json())
```
```out
{'id': 7, 'limit_price': '195.50', 'price': '195.50'}
```

1. Add the new field and keep the old one.
2. Tell everybody, with a date.
3. Count who still uses the old way, for example by the version that a client sends in a header.
4. Remove it when nobody is left.

Only if too much changes at once do you start a second version with its own addresses: `/v1/orders` stays as it is, `/v2/orders` is new. That costs a lot, because both have to be kept alive, with all repairs in both. So put `/v1` into your addresses from the beginning, and then try never to need `/v2`.

# Practice

## Who reads which field
easy | 4 | errors, problem details
kind: choice
part: One shape for all errors

The page wants to show a button "Show the fill" if an order cannot be cancelled because it is already filled. How should the page recognise this error?

```json
{"code": "order_filled", "title": "The order is already filled", "status": 409, "detail": "Order 8 was filled at 14:31 UTC."}
```

```choices
+ By `code` | It was made for programs, and it stays the same when somebody improves the texts.
- By the word "filled" in `detail` | It works until the text is changed or translated. And other texts may contain the word too.
- By the status 409 | Other conflicts are a 409 as well, for example an order that somebody else is changing.
- By `title`, because it is always the same | It is a text for people. Correct a comma in it, and the button is gone.
```

### Question
Which of these fields would a colleague never change to make the message nicer?

### Logic
1. Texts for people get improved and translated.
2. The status is too rough, several errors share it.
3. The code is there for exactly this.

### Code
So treat the codes like names of fields: they are part of the contract.

## One function for all errors
easy | 6 | errors, JSON
part: One shape for all errors

Write `problem(status, code, detail, **more)`. It returns a dictionary with `code`, `title`, `status` and `detail`, and after them the additional fields. The title comes from `TITLES`. For a code that is not in there the title is `"Something went wrong"`. Additional fields must never overwrite the four main ones.

```py starter
TITLES = {"order_filled": "The order is already filled", "not_there": "Not found"}

def problem(status, code, detail, **more):
    return {"error": detail}
```

```py tests
problem(404, "not_there", "There is no order 9") == {"code": "not_there", "title": "Not found", "status": 404, "detail": "There is no order 9"}
problem(409, "order_filled", "Order 8", filled_at="14:31")["filled_at"] == "14:31"
problem(500, "internal", "Number E-7")["title"] == "Something went wrong"
problem(409, "order_filled", "Order 8", title="ha")["title"] == "The order is already filled"
```

### Question
If the same key appears twice while you build a dictionary, which value stays?

### Logic
1. `TITLES.get(code, "Something went wrong")` gives the title.
2. In a dictionary the last value wins. So put `**more` first, and the four main fields after it.

### Code
```py
TITLES = {"order_filled": "The order is already filled", "not_there": "Not found"}

def problem(status, code, detail, **more):
    return {**more, "code": code, "title": TITLES.get(code, "Something went wrong"),
            "status": status, "detail": detail}
```

One function in one place: if the shape ever changes, you change it here and nowhere else.

## A handler for the desk
medium | 9 | exception handler
part: Errors that travel by themselves

The function `buy` raises errors of the desk. Write a handler that turns every `DeskError` into an answer with its own status and the body `{"code": ..., "detail": ...}`. `detail` is the text of the error. The endpoint must stay as it is.

```py given
from fastapi import FastAPI
from fastapi.responses import JSONResponse

class DeskError(Exception):
    status, code = 400, "desk_error"

class NoCash(DeskError):
    status, code = 409, "no_cash"

class NotTraded(DeskError):
    status, code = 404, "not_traded"

app = FastAPI()
CASH = {"left": 1000}

def buy(symbol, cost):
    if symbol not in ("AAPL", "MSFT"):
        raise NotTraded(f"{symbol} is not traded here")
    if cost > CASH["left"]:
        raise NoCash(f"{cost} needed, {CASH['left']} left")
    CASH["left"] -= cost

@app.post("/buy/{symbol}")
def buy_it(symbol: str, cost: int):
    buy(symbol, cost)
    return CASH
```

```py starter
@app.exception_handler(DeskError)
def desk_error(request, error):
    return JSONResponse({"detail": "error"}, status_code=500)
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
def ask(path): return (lambda a: (a.status_code, a.json()))(browser.post(path))
ask("/buy/AAPL?cost=400") == (200, {"left": 600})
ask("/buy/AAPL?cost=700") == (409, {"code": "no_cash", "detail": "700 needed, 600 left"})
ask("/buy/XYZ?cost=1") == (404, {"code": "not_traded", "detail": "XYZ is not traded here"})
class Closed(DeskError): status, code = 503, "closed"
def shut(): raise Closed("Back at nine")
route = app.get("/shut")(shut)
(lambda a: (a.status_code, a.json()))(browser.get("/shut")) == (503, {"code": "closed", "detail": "Back at nine"})
```

### Question
Where does the handler find the status, and where the text?

### Logic
1. The class of the error carries `status` and `code`, so `error.status` and `error.code`.
2. `str(error)` is the text it was raised with.
3. No `if` for each kind. Then the next kind of error works without a new line here.

### Code
```py
@app.exception_handler(DeskError)
def desk_error(request, error):
    return JSONResponse({"code": error.code, "detail": str(error)}, status_code=error.status)
```

Compare that with `raise HTTPException(409, ...)` deep inside `buy`. It works, but then the rule can only be used behind a web address.

## What the stranger learns
medium | 7 | errors, security
kind: bug
part: Errors that travel by themselves

Unexpected errors should be written into the log completely. The user gets only a number. A tester sends you a screenshot on which the name of a table and a password can be read. Find the line and correct it: `detail` must be `"Something went wrong. Number E-7"`.

```py given
from fastapi import FastAPI
from fastapi.responses import JSONResponse

app = FastAPI()
LOG = []

@app.get("/report")
def report():
    raise RuntimeError("login failed for desk_app with password hunter2 on table fills")
```

```py buggy
@app.exception_handler(Exception)
def surprise(request, error):
    number = "E-7"
    LOG.append(f"{number} {request.url.path} {error!r}")
    return JSONResponse({"code": "internal", "detail": str(error)}, status_code=500)  #!bug
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app, raise_server_exceptions=False)
answer = browser.get("/report")
answer.status_code == 500
answer.json() == {"code": "internal", "detail": "Something went wrong. Number E-7"}
("hunter2" in answer.text) == False
(len(LOG), "E-7 /report" in LOG[0], "table fills" in LOG[0]) == (1, True, True)
```

### Question
Who needs the text of the error, and who must not see it?

### Logic
1. You need it, in the log.
2. For the user it is useless, for an attacker it is a map.
3. The number connects the two.

### Code
```py
@app.exception_handler(Exception)
def surprise(request, error):
    number = "E-7"
    LOG.append(f"{number} {request.url.path} {error!r}")
    return JSONResponse({"code": "internal", "detail": f"Something went wrong. Number {number}"}, status_code=500)
```

The password should not be in the log either. Errors of database drivers can contain the whole connection text, so filter them before writing.

## Your mistake or ours
easy | 5 | status codes, errors
kind: match
part: Errors that travel by themselves
labels: 4xx | 5xx

The first digit of a status says who has to do something. Which one is right?

```pairs
A field is missing in the order => 4xx | The sender has to correct the request. Sending it again unchanged will not help.
The database is being restarted => 5xx | The request was fine. The same request may work in a minute.
Ben asks for an order that does not exist => 4xx | The address is wrong, and Ben can change that.
The code has a bug and divides by zero => 5xx | Nothing the sender does can repair it. You have to.
The order is already filled => 4xx | The request does not fit the state. That is no failure of the server.
```

### Question
Could the sender have avoided it?

### Logic
1. If yes, it is a 4xx.
2. If not, it is a 5xx.

### Code
Monitoring depends on it. Many 5xx wake somebody up at night. If your code answers 500 to a typing mistake of a user, people are woken for nothing, and soon nobody looks any more.

## The promise in the function
easy | 7 | OpenAPI, response model
part: The description comes for free

The endpoint returns everything the database holds, also the field `cost_basis`, which is nobody's business. And the description at `/docs` says nothing about the answer. Repair both with a model `Position` (`symbol` as text, `quantity` as whole number) as the promised answer. The dictionary in the function stays as it is.

```py given
from fastapi import FastAPI
from pydantic import BaseModel

ROWS = {"AAPL": {"symbol": "AAPL", "quantity": 100, "cost_basis": 171.2}}
```

```py starter
app = FastAPI()

@app.get("/positions/{symbol}")
def position(symbol: str):
    return ROWS[symbol]
```

```py tests
from fastapi.testclient import TestClient
TestClient(app).get("/positions/AAPL").json() == {"symbol": "AAPL", "quantity": 100}
schema = app.openapi()["paths"]["/positions/{symbol}"]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
schema == {"$ref": "#/components/schemas/Position"}
sorted(app.openapi()["components"]["schemas"]["Position"]["properties"]) == ["quantity", "symbol"]
ROWS["AAPL"]["cost_basis"] == 171.2
```

### Question
How do you tell FastAPI what a function gives back?

### Logic
1. Write the model with the two fields.
2. Put `-> Position` behind the brackets of the function.
3. FastAPI now filters the answer and describes it.

### Code
```py
app = FastAPI()

class Position(BaseModel):
    symbol: str
    quantity: int

@app.get("/positions/{symbol}")
def position(symbol: str) -> Position:
    return ROWS[symbol]
```

If a promised field is missing in the dictionary, the answer is a 500. The promise binds you as well, and that is good: you notice the mistake before the client does.

## What the description knows
medium | 4 | OpenAPI
kind: choice
part: The description comes for free

A colleague lets a tool write the client from your `/openapi.json`. For one endpoint the tool produces a function that returns "any". What do you change?

```choices
+ Give the endpoint a model as return type | The tool can only pass on what the description says. Without a model it says "anything".
- Write a longer text into `summary` | People read it. The tool needs fields and types.
- Ask the colleague to type the fields by hand | Then nobody notices when you change them. That was the reason for the tool.
- Switch off `/docs` and send a document | A document is outdated on the day of the next change. The description comes from the code itself.
```

### Question
Where does FastAPI take the fields of an answer from?

### Logic
1. For requests it reads the types of the parameters.
2. For answers it reads the return type or `response_model`.
3. A plain dictionary tells it nothing.

### Code
In a good project the pipeline compares the new description with the last one and complains if a field has disappeared.

## Does it break somebody
medium | 6 | versions, breaking change
kind: match
part: Changes that break nobody
labels: harmless | breaks old clients

A phone app from last year uses your API, and cannot be changed any more. What happens to it with each change?

```pairs
The answer of `/orders/7` gets the new field `venue` => harmless | The old app does not know the field and ignores it.
A new order now needs the field `venue` => breaks old clients | The old app does not send it and gets a 422 for every order.
`price` is now called `limit_price` in the answer => breaks old clients | The app looks for `price` and finds nothing.
A new order may contain the field `note` => harmless | It is optional. Whoever does not send it notices nothing.
`quantity` in the answer is now the text "100" => breaks old clients | The app wants to calculate with a number.
There is a new address `/orders/7/history` => harmless | Nobody has called it so far.
```

### Question
The old app sends what it always sent, and reads what it always read. Does that still work?

### Logic
1. More in the answer and more allowed in the request: fine.
2. More demanded, or something gone or different: not fine.

### Code
A new value in a list of fixed values is a border case. If `status` can suddenly be `"suspended"`, an old app may have no picture for it. So tell clients from the start that new values can come.

## Two names for a while
medium | 8 | versions, compatibility
part: Changes that break nobody

The field `qty` in a new order should be called `quantity` from now on. Old clients still send `qty`. Write `read_order(data)`: it takes the dictionary from the request and returns `{"symbol": ..., "quantity": ...}`.

- `quantity` counts, and `qty` is taken if `quantity` is missing.
- If both are there and differ, raise a `ValueError`. The same if both are missing.
- Every use of the old name adds 1 to `OLD["qty"]`, so that you know when it may be removed.

```py starter
OLD = {"qty": 0}

def read_order(data):
    return {"symbol": data["symbol"], "quantity": data["quantity"]}
```

```py tests
def refused(data):
    try: return read_order(data)
    except ValueError: return "refused"
read_order({"symbol": "AAPL", "quantity": 100}) == {"symbol": "AAPL", "quantity": 100}
OLD == {"qty": 0}
read_order({"symbol": "AAPL", "qty": 50}) == {"symbol": "AAPL", "quantity": 50}
OLD == {"qty": 1}
read_order({"symbol": "AAPL", "qty": 50, "quantity": 50}) == {"symbol": "AAPL", "quantity": 50}
OLD == {"qty": 2}
refused({"symbol": "AAPL", "qty": 50, "quantity": 60}) == "refused"
refused({"symbol": "AAPL"}) == "refused"
```

### Question
Which four cases are there for the two names, and what should happen in each?

### Logic
1. If `qty` is there, count it.
2. Take `quantity` with `data.get("quantity", data.get("qty"))`.
3. If nothing was found, or if `qty` is there and differs, raise the error.

### Code
```py
OLD = {"qty": 0}

def read_order(data):
    if "qty" in data:
        OLD["qty"] += 1
    quantity = data.get("quantity", data.get("qty"))
    if quantity is None:
        raise ValueError("quantity is missing")
    if data.get("qty", quantity) != quantity:
        raise ValueError("qty and quantity differ")
    return {"symbol": data["symbol"], "quantity": quantity}
```

Why not silently prefer one of them if they differ? Because nobody knows which one the sender meant, and this is an order. In doubt, refuse.
