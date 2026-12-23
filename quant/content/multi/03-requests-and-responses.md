---
title: Requests and responses
about: What travels between browser and server: methods, status codes and headers
minutes: 25
---

You can write endpoints now. This module shows what really travels between the browser and your endpoints. If you can read a request and its response, you can see what any website does, and you can tell on which side a mistake is.

| Word | In plain words |
|---|---|
| HTTP | the rules by which browser and server write to each other |
| method | the first word of a request, it says what should happen |
| header | a line with information about the request or the response |
| proxy | a program between browser and server that passes requests on |
| cache | a place where copies of answers are kept, so that the next one is faster |

## Read a request

A request is text, a few lines long. This is what the browser sends when Ben opens his alerts:

```http
GET /alerts HTTP/1.1
Host: desk.example
```

- `GET` is the **method**. It says what should happen: show me something.
- `/alerts` is the path. It says what it is about.
- `HTTP/1.1` is the version of the rules.
- `Host: desk.example` says which website is meant. A line like this, with a name, a colon and a value, is a **header**.

When Ben changes the price of alert 57, there is more in it:

```http
PUT /alerts/57?notify=true HTTP/1.1
Host: desk.example
Cookie: session=3f9a
Content-Type: application/json

{"price": 195}
```

| Part | Here | What it says |
|---|---|---|
| method | `PUT` | what should happen: put this in place of the old one |
| path | `/alerts/57` | what it is about |
| query | `notify=true` | options, everything behind the `?` |
| headers | `Host`, `Cookie`, `Content-Type` | information about the request, one per line |
| body | `{"price": 195}` | the data, after an empty line |

Path, query and body you know from the last module. The headers are new. `Content-Type` says in which format the body is written. `Cookie` will be how your server recognises Ben, in a later module.

These two lines are part of every example below:

```py given
from fastapi import FastAPI
from fastapi.testclient import TestClient
```

An endpoint can read a header too. You only have to say that the value comes from there:

```py run
from typing import Annotated
from fastapi import Header

app = FastAPI()

@app.get("/hello")
def hello(user_agent: Annotated[str, Header()]):
    return "You came with " + user_agent

browser = TestClient(app)
print(browser.get("/hello").json())
print(browser.get("/hello", headers={"User-Agent": "Firefox"}).json())
```
```out
You came with testclient
You came with Firefox
```

- `Annotated[str, Header()]` is a type hint with a second note. The first half, `str`, says what kind of value it is. The second half, `Header()`, says where it comes from. Without it FastAPI would look in the query.
- `user_agent` finds the header `User-Agent`. With this header the browser says which program it is. A name in Python cannot contain a `-`, so FastAPI treats `_` as `-` here.

Look at the second answer. The `TestClient` claimed to be Firefox, and the server believed it. **Everything in a request is written by the sender.** Remember this for the moment when a request says "I am Mia".

## The method says what happens

| Method | Means | Example |
|---|---|---|
| `GET` | show me | `GET /alerts` |
| `POST` | make a new one | `POST /alerts` |
| `PUT` | put this in its place | `PUT /alerts/57` |
| `PATCH` | change a part of it | `PATCH /alerts/57` |
| `DELETE` | remove it | `DELETE /alerts/57` |

In FastAPI each has its own label: `@app.put`, `@app.patch`, `@app.delete`. Two rules matter more than the table.

**A GET never changes anything.** Browsers, search engines and chat programs open addresses by themselves, for example to show a preview. They always use GET. If `GET /alerts/57/delete` deleted something, a preview could delete it.

**A PUT or DELETE that arrives twice ends like one that arrives once.** With POST that is not so:

```py run
from pydantic import BaseModel

app = FastAPI()
ALERTS = {57: 195.0}

class NewPrice(BaseModel):
    price: float

@app.put("/alerts/{alert_id}")
def change(alert_id: int, new: NewPrice):
    ALERTS[alert_id] = new.price

@app.post("/alerts")
def create(new: NewPrice):
    ALERTS[max(ALERTS) + 1] = new.price

browser = TestClient(app)
browser.put("/alerts/57", json={"price": 200})
browser.put("/alerts/57", json={"price": 200})
print("after PUT twice: ", ALERTS)
browser.post("/alerts", json={"price": 210})
browser.post("/alerts", json={"price": 210})
print("after POST twice:", ALERTS)
```
```out
after PUT twice:  {57: 200.0}
after POST twice: {57: 200.0, 58: 210.0, 59: 210.0}
```

- `change` receives two values. `alert_id` has a gap in the address, so it comes from there. `new` is a model, so it comes from the body.
- `max(ALERTS) + 1` is the next free number: the highest one there is, plus one.

Two PUTs leave one alert with the new price. Two POSTs leave two alerts. A request that may be repeated without harm is called **idempotent**.

This matters because requests do arrive twice. Somebody clicks two times. Or the connection breaks, the browser does not know whether the request got through, and it is sent again.

## The status code says how it went

Every response begins with a number. You know 200, 404, 422 and 500 already. These are the ones you need for a website with users:

| Code | Name | What it says |
|---|---|---|
| 200 | OK | here is the answer |
| 201 | Created | done, and there is something new now |
| 204 | No Content | done, and there is nothing to show |
| **401** | Unauthorized | I do not know who you are |
| **403** | Forbidden | I know who you are, and you may not |
| 404 | Not Found | there is no such thing |
| 409 | Conflict | this does not fit what is there, for example the name is taken |
| 422 | Unprocessable | a value is missing or wrong |
| 500 | Internal Server Error | the program has failed |

The first digit is the group. 2 means it worked. 4 means the sender has to change something. 5 means you have to. Two more come later in the course: 303 sends the browser on to another page, and 429 says "too many requests".

401 and 403 are the two that matter most here, and the name of the first one is misleading. Remember them as two questions: 401 is about **who**, 403 is about **may**.

```py run
from fastapi import HTTPException

app = FastAPI()
ROLES = {"mia": "admin", "ben": "user"}

@app.get("/accounts")
def accounts(name: str | None = None):
    if name not in ROLES:
        raise HTTPException(401, "Please sign in")
    if ROLES[name] != "admin":
        raise HTTPException(403, "Admins only")
    return list(ROLES)

browser = TestClient(app)
for address in ["/accounts", "/accounts?name=ben", "/accounts?name=mia"]:
    answer = browser.get(address)
    print(address, answer.status_code, answer.json())
```
```out
/accounts 401 {'detail': 'Please sign in'}
/accounts?name=ben 403 {'detail': 'Admins only'}
/accounts?name=mia 200 ['mia', 'ben']
```

- The first `if` asks who it is. Nobody we know: 401.
- The second one asks whether this person may do it. Ben may not: 403.
- Only then comes the answer. The order is always the same, first who, then may.

The page has to react differently to the two. After a 401 it shows the login. After a 403 it shows a message, because signing in again would change nothing.

The name in the address is only there to show the two codes. Anybody can type `mia`. How the server really knows who is asking is the topic of the modules about login.

A code other than 200 for success stands in the label: `@app.post("/accounts", status_code=201)`.

## Headers and stored copies

A response looks like a request, only the first line is different:

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: no-store

{"name": "Ben"}
```

Four headers of responses will come up again in this course:

- `Content-Type` says in which format the body is written.
- `Set-Cookie` gives the browser something to keep. This is how it stays signed in.
- `Location` says where to go on, together with a 303.
- `Cache-Control` says who may keep a copy of this answer.

The last one becomes important as soon as there is a second user. To be faster, proxies and browsers keep copies of answers. For prices that is welcome: `Cache-Control: max-age=60` allows a copy for 60 seconds. But think of `GET /me`, which answers with the name of the person. If a proxy keeps Ben's answer, it can hand it to Asha, because both asked for the same address. So everything that belongs to a person is sent with `no-store`, which means: nobody keeps a copy.

```py run
from fastapi import Response

app = FastAPI()

@app.get("/me")
def me(response: Response):
    response.headers["Cache-Control"] = "no-store"
    return {"name": "Ben"}

answer = TestClient(app).get("/me")
print(answer.headers["cache-control"])
print(answer.headers["content-type"])
```
```out
no-store
application/json
```

- `response: Response` asks FastAPI for the response before it leaves, so that you can write something on it.
- `response.headers["Cache-Control"] = ...` adds the header. `Content-Type` was added by FastAPI.

With twenty endpoints, somebody will forget this line. A **middleware** does it for all of them. It is a function that every request passes on the way in, and every response on the way out, like the reception of a building:

```py run
from fastapi import Request

app = FastAPI()

@app.middleware("http")
async def reception(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Asked-For"] = request.url.path
    return response

@app.get("/signals")
def signals():
    return ["AAPL", "NVDA"]

answer = TestClient(app).get("/signals")
print(answer.headers["x-asked-for"])
```
```out
/signals
```

- `@app.middleware("http")` makes the function a middleware.
- `call_next(request)` runs the endpoint that fits and gives you its response.
- `request.url.path` is the address that was asked for.
- `async` and `await` belong to this form. `await` means "wait until this is done". Copy them as they stand here.

# Practice

## Where is it in the request
easy | 4 | path, query, header, body
kind: match
part: Read a request
labels: method | path | query | header | body

This request arrives at the server:

```http
PATCH /users/3/alerts?dry_run=true HTTP/1.1
Host: desk.example
Content-Type: application/json
Cookie: session=c8e1

{"symbol": "NVDA"}
```

In which part of it do you find this piece?

```pairs
`PATCH` => method | The first word says what should happen.
`/users/3/alerts` => path | What it is about: the alerts of user 3.
`dry_run=true` => query | Everything behind the question mark.
`Cookie: session=c8e1` => header | A name, a colon and a value, before the empty line.
`{"symbol": "NVDA"}` => body | After the empty line comes the data.
```

### Question
Read the request line by line. The first line holds three of the parts.

### Logic
1. First word: the method. Then a space and the address.
2. The address is split at the question mark: the path before it, the query behind it.
3. The lines below are headers, until the empty line.
4. Everything after the empty line is the body.

### Code
Look at real ones: press F12 in your browser, open "Network", load a page and click on a line. You see the request and the response, with all their headers.

## Filter the signals
medium | 7 | FastAPI, query
part: Read a request

Give `GET /signals` two options:

- `?symbol=NVDA` returns only the signals of that symbol. `?symbol=nvda` does the same.
- `?limit=2` returns only the first two of what is left.

Both may be used at once, and both may be missing.

```py starter
from fastapi import FastAPI

app = FastAPI()
SIGNALS = [
    {"id": 1, "symbol": "AAPL"},
    {"id": 2, "symbol": "NVDA"},
    {"id": 3, "symbol": "NVDA"},
    {"id": 4, "symbol": "GLD"},
    {"id": 5, "symbol": "NVDA"},
]

@app.get("/signals")
def signals():
    rows = SIGNALS
    return rows
```
```py tests
from fastapi.testclient import TestClient
web = TestClient(app)
ids = lambda address: [s["id"] for s in web.get(address).json()]
ids("/signals") == [1, 2, 3, 4, 5]
ids("/signals?symbol=NVDA") == [2, 3, 5]
ids("/signals?symbol=nvda") == [2, 3, 5]
ids("/signals?limit=2") == [1, 2]
ids("/signals?symbol=NVDA&limit=2") == [2, 3]
ids("/signals?symbol=TSLA") == []
web.get("/signals?limit=two").status_code == 422
```

### Question
Two options, each with the default "not used". In which order do you apply them when both are there?

### Logic
1. Both parameters have no gap in the address, so they come from the query. Their default is `None`.
2. If a symbol was sent, keep only the rows that fit. `symbol.upper()` turns `nvda` into `NVDA`.
3. If a limit was sent, cut the list: `rows[:limit]`.
4. First filter, then cut. The other way round you would throw away rows that fit.

### Code
```py
from fastapi import FastAPI

app = FastAPI()
SIGNALS = [
    {"id": 1, "symbol": "AAPL"},
    {"id": 2, "symbol": "NVDA"},
    {"id": 3, "symbol": "NVDA"},
    {"id": 4, "symbol": "GLD"},
    {"id": 5, "symbol": "NVDA"},
]

@app.get("/signals")
def signals(symbol: str | None = None, limit: int | None = None):
    rows = SIGNALS
    if symbol is not None:
        rows = [s for s in rows if s["symbol"] == symbol.upper()]
    if limit is not None:
        rows = rows[:limit]
    return rows
```
`limit=two` is refused with a 422 before your function runs, because the type hint says `int`.

## The language of the reader
easy | 5 | header, Annotated
part: Read a request

Browsers send a header `Accept-Language` with the language somebody likes to read, for example `de-DE`. The page should greet people in German if the header starts with `de`, and in English otherwise, also when the header is missing. At the moment it is always English, because FastAPI looks for the value in the wrong place. Change that.

```py starter
from typing import Annotated
from fastapi import FastAPI, Header

app = FastAPI()

@app.get("/hello")
def hello(accept_language: str = "en"):
    if accept_language.startswith("de"):
        return "Hallo"
    return "Hello"
```
```py tests
from fastapi.testclient import TestClient
web = TestClient(app)
web.get("/hello", headers={"Accept-Language": "de-DE"}).json() == "Hallo"
web.get("/hello", headers={"Accept-Language": "fr-FR"}).json() == "Hello"
web.get("/hello").json() == "Hello"
```

### Question
Where does FastAPI look for a simple parameter without a gap in the address? And how do you tell it to look somewhere else?

### Logic
1. A simple parameter comes from the query. Here it should come from the headers.
2. `Annotated` has two halves: the kind of value, and the place it comes from.
3. The default stays where it is, behind the `=`. It counts when the header is missing.

### Code
```py
from typing import Annotated
from fastapi import FastAPI, Header

app = FastAPI()

@app.get("/hello")
def hello(accept_language: Annotated[str, Header()] = "en"):
    if accept_language.startswith("de"):
        return "Hallo"
    return "Hello"
```
You will see `Annotated` again very soon. For a cookie the second half is `Cookie()`, and the rest is the same.

## The link that deletes
easy | 4 | GET, safe methods
kind: choice
part: The method says what happens

To save time, somebody built `GET /alerts/57/delete`. Ben pastes that address into the team chat to ask a question about it. A minute later the alert is gone, and nobody has clicked on it. What happened?

```choices
+ The chat opened the address to show a preview | Programs open GET addresses without asking, because a GET is supposed to change nothing.
- Somebody must have clicked and does not say so | Possible, but it needs no click. The address alone is enough.
- The database removes alerts after some time | Nothing here does that.
- Every browser sends a GET request two times | It does not. And once would already be too often here.
```

### Question
Who opens addresses, apart from people who click on them?

### Logic
1. Chats, mail programs and search engines open links by themselves to see what is behind them.
2. They may do that, because everybody agreed that a GET only reads.
3. This endpoint breaks the agreement.

### Code
Use `DELETE /alerts/57`. A link can only cause a GET, so no preview will ever send a DELETE.

## Save twice
medium | 8 | PUT, DELETE, idempotent
part: The method says what happens

Ben's connection is bad, so some requests are sent twice. Write two endpoints for the watchlist that do not mind:

- `PUT /watchlist/{symbol}` puts a symbol on the list. Sent twice, it is on the list once.
- `DELETE /watchlist/{symbol}` takes it off. If it is not on the list, nothing happens, and that is no error.

```py starter
from fastapi import FastAPI

app = FastAPI()
WATCHLIST = []

@app.get("/watchlist")
def show():
    return WATCHLIST

@app.put("/watchlist/{symbol}")
def add(symbol: str):
    WATCHLIST.append(symbol)

# DELETE /watchlist/{symbol}
```
```py tests
from fastapi.testclient import TestClient
web = TestClient(app)
[web.put("/watchlist/NVDA").status_code, web.put("/watchlist/NVDA").status_code] == [200, 200]
web.get("/watchlist").json() == ["NVDA"]
web.put("/watchlist/AAPL").status_code == 200
web.get("/watchlist").json() == ["NVDA", "AAPL"]
[web.delete("/watchlist/NVDA").status_code, web.delete("/watchlist/NVDA").status_code] == [200, 200]
web.get("/watchlist").json() == ["AAPL"]
web.delete("/watchlist/TSLA").status_code == 200
web.get("/watchlist").json() == ["AAPL"]
```

### Question
Both requests describe how things should be afterwards: "NVDA is on the list", "NVDA is not on the list". What is there to do if that is already true?

### Logic
1. PUT: add the symbol only if it is not there yet.
2. DELETE: remove it only if it is there. `WATCHLIST.remove(...)` fails with an error otherwise.
3. In both cases an `if` with `in` or `not in` is enough. If nothing has to be done, the function ends, and the answer is 200.

### Code
```py
from fastapi import FastAPI

app = FastAPI()
WATCHLIST = []

@app.get("/watchlist")
def show():
    return WATCHLIST

@app.put("/watchlist/{symbol}")
def add(symbol: str):
    if symbol not in WATCHLIST:
        WATCHLIST.append(symbol)

@app.delete("/watchlist/{symbol}")
def remove(symbol: str):
    if symbol in WATCHLIST:
        WATCHLIST.remove(symbol)
```
In a database a rule in the table does this for you: the same row cannot be there twice. The next module shows it.

## Which status code
easy | 5 | status codes, 401, 403
kind: match
part: The status code says how it went
labels: 201 | 401 | 403 | 404 | 409 | 422

What should the server answer?

```pairs
A stranger without a login asks for `/alerts` => 401 | The server does not know who it is. Signing in helps.
Ben, a normal user, opens the list of all accounts => 403 | The server knows that it is Ben. He may not, and signing in again changes nothing.
Asha saves a new alert, and it works => 201 | Created: there is something new now.
Mia creates an account with a name that is already taken => 409 | The request is fine, but it does not fit what is there.
Ben sends `"price": "abc"` => 422 | A value is of the wrong kind. FastAPI answers this for you.
Somebody asks for `/alrets` => 404 | There is no such address.
```

### Question
Six situations. Two of them are about the person, the others about the data. Sort those first.

### Logic
1. An unknown person: 401. A known person who may not: 403.
2. Something new was made: 201.
3. A value has the wrong form: 422. The value is fine but already taken: 409.
4. Nothing there: 404.

### Code
There is one more trick with 404. If Ben asks for one of Asha's alerts, an honest 403 would tell him that this alert exists. Many sites answer 404 there. You will build that in the module about whose row it is.

## The helpful error
easy | 6 | status codes, HTTPException
kind: bug
part: The status code says how it went

The page always shows "saved", even when there is no alert with that number. Click the line that causes it, then fix the function. For an unknown alert the server has to answer 404.

```py given
from fastapi import FastAPI, HTTPException
app = FastAPI()
ALERTS = {57: 195.0, 58: 140.0}
```
```py buggy
@app.put("/alerts/{alert_id}")
def change(alert_id: int, price: float):
    if alert_id not in ALERTS:
        return {"error": "No such alert"}  #!bug
    ALERTS[alert_id] = price
    return {"alert_id": alert_id, "price": price}
```
```py tests
from fastapi.testclient import TestClient
web = TestClient(app)
web.put("/alerts/99?price=1").status_code == 404
ALERTS == {57: 195.0, 58: 140.0}
web.put("/alerts/57?price=200").status_code == 200
web.put("/alerts/58?price=141").json() == {"alert_id": 58, "price": 141.0}
ALERTS == {57: 200.0, 58: 141.0}
```

### Question
The page looks at the status code and not at the words. Which code does it get when the alert is unknown?

### Logic
1. A `return` means success, here a 200, whatever is written in the text.
2. The page believes the number, so it shows "saved".
3. An error has to be raised, with the number that fits.

### Code
```py
@app.put("/alerts/{alert_id}")
def change(alert_id: int, price: float):
    if alert_id not in ALERTS:
        raise HTTPException(404, "No such alert")
    ALERTS[alert_id] = price
    return {"alert_id": alert_id, "price": price}
```
AI-written code does this often. A test that only reads the text does not notice it. Always check the code as well.

## The name is taken
medium | 8 | 201, 409
part: The status code says how it went

Mia creates accounts with `POST /accounts`. The endpoint works, but it never says no and it always answers 200. Change it:

- A new name is added, and the status code is 201.
- If the name is already in `ACCOUNTS`, the status code is 409 and nothing is added.

```py starter
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()
ACCOUNTS = ["Mia", "Ben"]

class NewAccount(BaseModel):
    name: str

@app.post("/accounts")
def create(account: NewAccount):
    ACCOUNTS.append(account.name)
    return {"name": account.name}
```
```py tests
from fastapi.testclient import TestClient
web = TestClient(app)
create_it = lambda name: web.post("/accounts", json={"name": name})
create_it("Asha").status_code == 201
create_it("Asha").status_code == 409
create_it("Mia").status_code == 409
ACCOUNTS == ["Mia", "Ben", "Asha"]
create_it("Noor").json() == {"name": "Noor"}
```

### Question
Two codes: one for the good case, one for the bad case. Where does each of them stand?

### Logic
1. The code for success stands in the label: `status_code=201`.
2. The code for the conflict is raised in the function.
3. The check comes before the `append`. Otherwise the name is on the list twice and the answer is an error.

### Code
```py
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()
ACCOUNTS = ["Mia", "Ben"]

class NewAccount(BaseModel):
    name: str

@app.post("/accounts", status_code=201)
def create(account: NewAccount):
    if account.name in ACCOUNTS:
        raise HTTPException(409, "This name is taken")
    ACCOUNTS.append(account.name)
    return {"name": account.name}
```
With a 409 the page can say something useful: "choose another name". With a 500 it could only say "something went wrong".

## The wrong name at the top
easy | 5 | cache, headers
kind: choice
part: Headers and stored copies

Since last week a proxy stands in front of the site. It keeps copies of answers to make the pages faster. Now Asha sometimes sees "Hello Ben" at the top. The code of `GET /me` is correct. What is the fix?

```choices
+ Send `Cache-Control: no-store` with every personal answer | Then nobody between server and browser keeps a copy.
- Send `Cache-Control: max-age=60` with every personal answer | That allows the proxy to hand out the same copy for a whole minute.
- Restart the server every night | The copies are not in the server, and the mix-up would only pause.
- Change the address from `/me` to `/me?user=asha` | Now anybody can type another name into the address.
```

### Question
The proxy gives the answer for `/me` to the next person who asks for `/me`. How can the server tell it not to do that?

### Logic
1. For the proxy both people ask the same thing, so it gives the same answer.
2. Your server knows that this answer is personal. The proxy cannot know that.
3. A header tells it.

### Code
You will not find this mistake on your own computer, because there is no proxy. That is what makes it so unpleasant: it starts on the day the site goes live.

## No copies of personal pages
medium | 8 | middleware, headers
part: Headers and stored copies

Write the header into every answer, in one place. The middleware is prepared, but it does nothing yet:

- Every answer gets `Cache-Control: no-store`.
- Only for addresses that start with `/public/` it is `Cache-Control: max-age=60`.

```py starter
from fastapi import FastAPI, Request

app = FastAPI()

@app.middleware("http")
async def copies(request: Request, call_next):
    response = await call_next(request)
    # write the header here
    return response

@app.get("/me")
def me():
    return {"name": "Ben"}

@app.get("/public/signals")
def signals():
    return ["AAPL", "NVDA"]
```
```py tests
from fastapi.testclient import TestClient
web = TestClient(app)
web.get("/me").headers.get("cache-control") == "no-store"
web.get("/me").json() == {"name": "Ben"}
web.get("/public/signals").headers.get("cache-control") == "max-age=60"
web.get("/public/signals").json() == ["AAPL", "NVDA"]
web.get("/my/public/list").headers.get("cache-control") == "no-store"
web.get("/publicity").headers.get("cache-control") == "no-store"
```

### Question
You have the response in your hands before it leaves. Which two values are possible, and what decides between them?

### Logic
1. The address is in `request.url.path`. It is a text, so `.startswith("/public/")` works.
2. Set `response.headers["Cache-Control"]` to one of the two values.
3. `no-store` is the normal case, `max-age=60` is the exception. If somebody forgets to think about a new address, nothing leaks.

### Code
```py
from fastapi import FastAPI, Request

app = FastAPI()

@app.middleware("http")
async def copies(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/public/"):
        response.headers["Cache-Control"] = "max-age=60"
    else:
        response.headers["Cache-Control"] = "no-store"
    return response

@app.get("/me")
def me():
    return {"name": "Ben"}

@app.get("/public/signals")
def signals():
    return ["AAPL", "NVDA"]
```
Closed is the normal case, open is the exception. You will use the same idea for roles and for the list of public pages.
