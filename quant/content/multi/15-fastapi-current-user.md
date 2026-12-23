---
title: FastAPI: who is asking
about: What Depends does, a chain of checks, one connection per request, closed groups
minutes: 30
---

You have written `Depends(current_user)` many times by now. In this module you learn what it really does, and you build your own: a chain that finds the session, the user and the role, and one that opens the database for a request and closes it again. At the end the first line of every endpoint tells you who may use it. So you can see where a check is missing, in your own code and in code that an AI wrote for you.

| Word | In plain words |
|---|---|
| dependency | a function that FastAPI runs before your endpoint. The endpoint gets its result |
| connection | the open line between your program and the database |
| `yield` | hands over a value and pauses the function. The rest of it runs later |
| commit | keep all changes made since the last commit |
| roll back | take back all changes made since the last commit |

## What Depends really does

Think of a doctor's practice. Before the doctor sees you, the front desk finds your file and puts it on the table. The doctor does not search for it. Your endpoint is the doctor, and a **dependency** is the front desk: a function that runs first and hands over what it found.

All examples of this module start with these lines:

```py given
import os, sqlite3
from typing import Annotated
from fastapi import APIRouter, Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
```

```py run
app = FastAPI()

def clean_symbol(symbol: str):
    print("1. clean_symbol gets", symbol)
    return symbol.strip().upper()

@app.get("/price")
def price(symbol: Annotated[str, Depends(clean_symbol)]):
    print("2. price gets", symbol)
    return {"symbol": symbol, "price": 201.5}

print(TestClient(app).get("/price?symbol=aapl").json())
```
```out
1. clean_symbol gets aapl
2. price gets AAPL
{'symbol': 'AAPL', 'price': 201.5}
```

Line by line:

- `clean_symbol` is a normal function. It asks for `symbol`, and FastAPI takes the value out of the address, the same way it does for an endpoint.
- `Depends(clean_symbol)` says: run this function first. There are no brackets behind `clean_symbol`, because you do not call it yourself. FastAPI does.
- What the function returns lands in the parameter `symbol` of the endpoint. That is why `price` gets `AAPL` and not `aapl`.
- `Annotated[str, ...]` is the type `str` with a note attached. The note says where the value comes from.

A dependency can also say no. If it raises an `HTTPException`, the browser gets that answer, and the endpoint never runs. This is what `current_user` does with its 401.

The second thing to know: within one request, **the same dependency runs only once**, even if several functions need it.

```py run
app = FastAPI()

def current_user():
    print("  looking up the user")
    return "Ben"

User = Annotated[str, Depends(current_user)]

def greeting(user: User):
    return f"Hello {user}"

@app.get("/dashboard")
def dashboard(user: User, hello: Annotated[str, Depends(greeting)]):
    return [user, hello]

browser = TestClient(app)
for number in [1, 2]:
    print("request", number)
    print(" ", browser.get("/dashboard").json())
```
```out
request 1
  looking up the user
  ['Ben', 'Hello Ben']
request 2
  looking up the user
  ['Ben', 'Hello Ben']
```

- `User = Annotated[...]` is a short name. You write the long form once, and `user: User` everywhere else.
- Two functions need the user here, `greeting` and `dashboard`. FastAPI looks him up once and gives the result to both.
- The next request starts from the beginning. That is what you want: Ben may have been switched off in the meantime.

So the result belongs to one request. Do not keep the user in a variable at the top of the file instead. That variable exists only once for the whole program, and two people who click at the same moment get each other's data.

## The chain: session, user, role

A dependency can need another dependency. That makes a chain, and every link answers one small question:

| Link | Question | If not |
|---|---|---|
| `current_session` | Is there a cookie, and does the server know it? | 401 |
| `current_user` | Whose session is it, and is the account switched on? | 401 |
| `admin_only` | Is this person an admin? | 403 |

```py given
USERS = {1: {"id": 1, "name": "Mia", "role": "admin", "active": True}, 2: {"id": 2, "name": "Ben", "role": "user", "active": True}, 4: {"id": 4, "name": "Noor", "role": "user", "active": False}}
SESSIONS = {"s-mia": {"user_id": 1}, "s-ben": {"user_id": 2}, "s-noor": {"user_id": 4}}

def current_session(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS:
        raise HTTPException(401, "Please sign in")
    return SESSIONS[session]

Session = Annotated[dict, Depends(current_session)]

def current_user(session: Session):
    user = USERS[session["user_id"]]
    if not user["active"]:
        raise HTTPException(401, "Please sign in")
    return user

User = Annotated[dict, Depends(current_user)]

def admin_only(user: User):
    if user["role"] != "admin":
        raise HTTPException(403, "Admins only")
    return user

Admin = Annotated[dict, Depends(admin_only)]

def as_(name=None): return TestClient(app, cookies={"session": f"s-{name}"} if name else {})
```

- `USERS` and `SESSIONS` stand for two tables of the database.
- `current_user` asks for `Session`, and `admin_only` asks for `User`. Each link knows only the one before it.
- A `raise` stops everything. The links behind it and the endpoint do not run.
- `as_("ben")` is a browser with Ben's cookie, `as_()` is one without a cookie.

An endpoint now only says which link it needs:

```py run
app = FastAPI()

@app.get("/alerts")
def alerts(user: User):
    return f"alerts of {user['name']}"

@app.get("/users")
def users(admin: Admin):
    return [u["name"] for u in USERS.values()]

for name in [None, "noor", "ben", "mia"]:
    print(name, as_(name).get("/alerts").status_code, as_(name).get("/users").status_code)
```
```out
None 401 401
noor 401 401
ben 200 403
mia 200 200
```

A stranger and Noor, who was switched off, get a 401 everywhere. Ben gets a 403 for the list of users. The 401 always comes before the 403, because the role can only be checked when the user is known.

Read the brackets of an endpoint, and you know who may use it: `User`, `Admin`, or neither. With neither, it is open to everybody. When an AI has written code for you, look at this line first, for every endpoint.

## One database connection per request

To talk to the database, your program opens a **connection**. It is like a phone call: one side dials, both talk, and at the end somebody has to hang up. A website for one person often gets away with two mistakes that many users will find quickly:

- **One call for everybody.** The connection is opened once at the top of the file, and all requests share it. When one of them takes back its changes, it also takes back what another one is writing at that moment.
- **Nobody hangs up.** Every request opens a connection and forgets to close it. There is a limit to how many can be open at once. After some hours the site hangs. After a restart it works again, until the next time.

The cure is one connection per request, closed at the end, whatever happens. You need one new word for it. `return` hands over a value and ends the function. **`yield`** hands over a value and pauses the function. When the endpoint is done, FastAPI lets it go on behind the `yield`.

```py given
def new_desk():
    """Makes a small database in a file, with three alerts. sqlite3 stands in for SQL Server."""
    if os.path.exists("desk.db"):
        os.remove("desk.db")
    db = sqlite3.connect("desk.db")
    db.executescript("""
    CREATE TABLE price_alerts (alert_id INTEGER PRIMARY KEY, user_id INT NOT NULL, symbol TEXT NOT NULL);
    INSERT INTO price_alerts VALUES (56, 2, 'MSFT'), (57, 3, 'AAPL'), (58, 2, 'NVDA');
    """)
    db.close()
```

```py run
app = FastAPI()
new_desk()

def get_db():
    print("open")
    db = sqlite3.connect("desk.db", check_same_thread=False)
    try:
        yield db
    finally:
        db.close()
        print("closed")

@app.get("/alerts/count")
def count(db: Annotated[sqlite3.Connection, Depends(get_db)]):
    print("the endpoint works")
    return db.execute("SELECT COUNT(*) FROM price_alerts").fetchone()[0]

print(TestClient(app).get("/alerts/count").json())
```
```out
open
the endpoint works
closed
3
```

- Everything above `yield` runs before the endpoint. `yield db` hands it the open connection.
- `finally` means "in any case". The connection is closed, also when the endpoint fails.
- `check_same_thread=False` is a setting that only sqlite3 wants. SQL Server does not need it.

Now the changes. The database keeps them only after a **commit**. Until then a **rollback** takes everything back. That matters as soon as one click changes more than one row: either all of it counts, or nothing.

```py given
def get_db():
    db = sqlite3.connect("desk.db", check_same_thread=False)
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

Db = Annotated[sqlite3.Connection, Depends(get_db, scope="function")]
```

Ben replaces all his alerts by new ones. First the old ones are deleted, then the new ones are written:

```py run
app = FastAPI()
new_desk()

@app.put("/alerts")
def replace_mine(symbols: list[str], user: User, db: Db):
    db.execute("DELETE FROM price_alerts WHERE user_id = ?", [user["id"]])
    for symbol in symbols:
        if symbol not in ["AAPL", "GLD", "MSFT", "NVDA"]:
            raise HTTPException(404, f"Unknown symbol {symbol}")
        db.execute("INSERT INTO price_alerts (user_id, symbol) VALUES (?, ?)", [user["id"], symbol])
    return "saved"

@app.get("/alerts")
def mine(user: User, db: Db):
    return [row[0] for row in db.execute("SELECT symbol FROM price_alerts WHERE user_id = ?", [user["id"]])]

ben = as_("ben")
print(ben.put("/alerts", json=["AAPL", "XXXX"]).json(), ben.get("/alerts").json())
print(ben.put("/alerts", json=["AAPL", "GLD"]).json(), ben.get("/alerts").json())
```
```out
{'detail': 'Unknown symbol XXXX'} ['MSFT', 'NVDA']
saved ['AAPL', 'GLD']
```

- The first attempt deletes the old alerts, writes AAPL and then stops at XXXX. The error comes back into `get_db` at the place of the `yield`, and `except` catches it. `rollback` takes everything back, so Ben still has his old alerts.
- The second attempt gets to the end, so `commit` keeps it.
- The `raise` in `get_db` passes the error on. Without it the browser gets a 500 instead of the 404.
- `scope="function"` says: finish the part behind `yield` **before** the answer is sent. Without it FastAPI sends the answer first. If the commit then fails, the page has already said "saved", and nothing is saved.

> `scope` exists since FastAPI 0.121. The command `pip show fastapi` tells you which version you have. If yours is older, update it.

There is one more advantage. All endpoints get their connection from `get_db`, so a test can exchange it in one line and never touches the real data:

```py run
app = FastAPI()
new_desk()

@app.get("/alerts/count")
def count(db: Db):
    return db.execute("SELECT COUNT(*) FROM price_alerts").fetchone()[0]

def empty_db():
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.execute("CREATE TABLE price_alerts (alert_id INTEGER PRIMARY KEY)")
    yield db
    db.close()

print("real data:", TestClient(app).get("/alerts/count").json())
app.dependency_overrides[get_db] = empty_db
print("test data:", TestClient(app).get("/alerts/count").json())
```
```out
real data: 3
test data: 0
```

`app.dependency_overrides` is a dictionary. On the left stands the dependency, on the right the function that runs in its place. No endpoint had to change. The next module uses this for its tests.

## Protect a whole group

A check that you have to remember for every endpoint will be forgotten for one of them. In the module about roles you put the check on a router, which is a group of endpoints. Now do the same for the whole site, with **one router per level**:

```py run
app = FastAPI()
public = APIRouter()
member = APIRouter(dependencies=[Depends(current_user)])
admin = APIRouter(prefix="/admin", dependencies=[Depends(admin_only)])

@public.get("/prices")
def prices():
    return {"AAPL": 201.5}

@member.get("/alerts")
def alerts(user: User):
    return f"alerts of {user['name']}"

@admin.get("/users")
def users():
    return len(USERS)

for group in [public, member, admin]:
    app.include_router(group)

for path in ["/prices", "/alerts", "/admin/users"]:
    print(path, [as_(name).get(path).status_code for name in [None, "ben", "mia"]])
```
```out
/prices [200, 200, 200]
/alerts [401, 200, 200]
/admin/users [401, 403, 200]
```

- `dependencies=[...]` runs these checks before every endpoint of the group. Their results are thrown away, only the check counts.
- `alerts` asks for `User` once more, because it needs the name. That costs nothing: within one request the same dependency runs only once.
- The word in front of `.get` now tells you who may use an endpoint: `public`, `member` or `admin`.
- Nobody writes `@app.get` any more. Whoever adds an endpoint has to pick one of the three groups. That is the moment to think about who may see it.

You can also close the whole site at once. That is less useful than it sounds:

```py run
app = FastAPI(dependencies=[Depends(current_user)])

@app.post("/login")
def login():
    return "here the password is checked"

for method, path in [("POST", "/login"), ("GET", "/docs"), ("GET", "/openapi.json")]:
    print(method, path, as_().request(method, path).status_code)
```
```out
POST /login 401
GET /docs 200
GET /openapi.json 200
```

- The login itself wants a login. From now on nobody new gets in.
- `/docs` and `/openapi.json` stay open. FastAPI adds these two pages itself, and your check does not reach them. They show every stranger the list of all your addresses. `FastAPI(openapi_url=None)` switches them off.

Every site has a few public addresses, at least the login. So use the three groups.

## The tools FastAPI brings

In many examples, and in most code that an AI writes, you meet `OAuth2PasswordBearer` or `APIKeyCookie`. The names sound like protection. What they do is small:

- They **read a value** from one place. `APIKeyCookie` reads a cookie. `OAuth2PasswordBearer` reads the header `Authorization`, where a token stands behind the word `Bearer`.
- They answer **401 if there is nothing**.
- They show a **lock** next to the endpoint on the page `/docs`.

What they do not do is check the value:

```py run
from fastapi.security import OAuth2PasswordBearer
app = FastAPI()
read_token = OAuth2PasswordBearer(tokenUrl="login")

@app.get("/export")
def export(token: Annotated[str, Depends(read_token)]):
    return "all signals of this year"

browser = TestClient(app)
print(browser.get("/export").json())
print(browser.get("/export", headers={"Authorization": "Bearer nonsense"}).json())
```
```out
{'detail': 'Not authenticated'}
all signals of this year
```

- `tokenUrl="login"` tells the page `/docs` where people get a token. It does nothing else.
- Without a token there is a 401. That looks safe, and a quick test passes.
- With the word `nonsense` the door is open. Nobody asked whether this token is real.

So such a tool belongs at the beginning of the chain, and your own check comes behind it. Here is one with a cookie. It also shows a useful setting:

```py run
from fastapi.security import APIKeyCookie
app = FastAPI()
read_cookie = APIKeyCookie(name="session", auto_error=False)

def maybe_user(session: Annotated[str | None, Depends(read_cookie)]):
    if session not in SESSIONS:
        return None
    user = USERS[SESSIONS[session]["user_id"]]
    return user if user["active"] else None

@app.get("/signals")
def signals(user: Annotated[dict | None, Depends(maybe_user)]):
    if user is None:
        return "3 signals today"
    return f"3 signals today, hello {user['name']}"

print(as_().get("/signals").json())
print(as_("ben").get("/signals").json())
```
```out
3 signals today
3 signals today, hello Ben
```

- `auto_error=False` switches off the automatic 401. When there is no cookie, the value is `None`.
- `maybe_user` looks up the session and the user, as your chain does. That is the real check. For a stranger it returns `None` instead of stopping.
- So one page can serve both: strangers see the signals, and Ben also sees his name.

Do you need these tools? With a session cookie, `Cookie()` is enough, as in the chain above. They are worth it if you want the lock on `/docs`.

> In some examples you see `Security(...)` instead of `Depends(...)`. It does the same, with one extra place for scopes. A scope is a permission that stands inside a token, such as `alerts:read`.

# Practice

## Who runs first
easy | 4 | Depends, order
kind: trace
part: What Depends really does

One request arrives. What does this program print? Write one word per line.

```py given
from typing import Annotated
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
app = FastAPI()
```
```py trace
def current_user():
    print("user")
    return "Ben"

User = Annotated[str, Depends(current_user)]

def my_limit(user: User):
    print("limit")
    return 50

@app.get("/alerts")
def alerts(limit: Annotated[int, Depends(my_limit)], user: User):
    print("alerts")

answer = TestClient(app).get("/alerts")
```
```out
user
limit
alerts
```

### Question
The endpoint wants two things, `limit` and `user`. Before FastAPI can work out the first one, what does it need? And what happens when it gets to the second one?

### Logic
1. `alerts` needs `my_limit`, so `my_limit` has to run before it.
2. `my_limit` needs `current_user`, so that one runs first of all.
3. Then the endpoint wants the user as well. The result is already there, so `current_user` does not run again.
4. Only when both values are ready does the endpoint run.

### Code
The rule behind it: FastAPI always works from the inside to the outside. Whatever a function needs in its brackets is ready before its first line runs.

## The same lines three times
easy | 8 | Depends, 404
part: What Depends really does

Three endpoints take a symbol. Each of them should accept `aapl` as well as `AAPL`, and answer 404 for a symbol that the desk does not know. Do not repeat this three times. Write it once in `known_symbol`, which returns the symbol in capitals.

```py given
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException
PRICES = {"AAPL": 201.5, "MSFT": 418.0, "NVDA": 141.2}
SIGNALS = {"AAPL": ["breakout"], "MSFT": [], "NVDA": ["volume", "gap"]}
app = FastAPI()
```
```py starter
def known_symbol(symbol: str):
    return symbol

Symbol = Annotated[str, Depends(known_symbol)]

@app.get("/price")
def price(symbol: Symbol):
    return PRICES[symbol]

@app.get("/signals")
def signals(symbol: Symbol):
    return SIGNALS[symbol]

@app.get("/signals/count")
def count(symbol: Symbol):
    return len(SIGNALS[symbol])
```
```py tests
from fastapi.testclient import TestClient
def ask(path): r = TestClient(app, raise_server_exceptions=False).get(path); return r.status_code, r.json() if r.status_code == 200 else None
ask("/price?symbol=AAPL") == (200, 201.5)
ask("/price?symbol=aapl") == (200, 201.5)
ask("/signals?symbol=nvda") == (200, ["volume", "gap"])
ask("/signals/count?symbol=Nvda") == (200, 2)
ask("/signals?symbol=msft") == (200, [])
ask("/price?symbol=xxxx") == (404, None)
ask("/signals?symbol=xxxx") == (404, None)
ask("/signals/count?symbol=xxxx") == (404, None)
```

### Question
All three endpoints already get their symbol from `known_symbol`. What has to happen in there before the symbol is handed over?

### Logic
1. Turn the text into capitals with `.upper()`. Texts do not change by themselves, so store the result.
2. Is it missing in `PRICES`? Then raise the 404. No endpoint runs.
3. Otherwise return the symbol in capitals.
4. Capitals first, then the check. The other way round, `aapl` counts as unknown.

### Code
```py
def known_symbol(symbol: str):
    symbol = symbol.upper()
    if symbol not in PRICES:
        raise HTTPException(404, "Unknown symbol")
    return symbol

Symbol = Annotated[str, Depends(known_symbol)]

@app.get("/price")
def price(symbol: Symbol):
    return PRICES[symbol]

@app.get("/signals")
def signals(symbol: Symbol):
    return SIGNALS[symbol]

@app.get("/signals/count")
def count(symbol: Symbol):
    return len(SIGNALS[symbol])
```
A dependency does not have to be about users. Everything that several endpoints need before they start can go into one: a clean symbol, the page number of a long list, the database.

## Build the chain
medium | 10 | session, user, role
part: The chain: session, user, role

The first link is given: `current_session` finds the session or answers 401. Finish the other two, and protect the list of users.

1. `current_user` answers 401 if the user is not in `USERS` any more, or is not active.
2. `admin_only` answers 403 if the role is not `admin`.
3. `/users` is only for admins.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
USERS = {1: {"name": "Mia", "role": "admin", "active": True}, 2: {"name": "Ben", "role": "user", "active": True}, 4: {"name": "Noor", "role": "admin", "active": False}}
SESSIONS = {"s-mia": {"user_id": 1}, "s-ben": {"user_id": 2}, "s-noor": {"user_id": 4}, "s-gone": {"user_id": 99}}
def current_session(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS: raise HTTPException(401, "Please sign in")
    return SESSIONS[session]
Session = Annotated[dict, Depends(current_session)]
app = FastAPI()
```
```py starter
def current_user(session: Session):
    return USERS[session["user_id"]]

User = Annotated[dict, Depends(current_user)]

def admin_only(user: User):
    return user

Admin = Annotated[dict, Depends(admin_only)]

@app.get("/me")
def me(user: User):
    return user["name"]

@app.get("/users")
def users():
    return [u["name"] for u in USERS.values()]
```
```py tests
from fastapi.testclient import TestClient
def codes(path): return [TestClient(app, cookies={"session": s} if s else {}, raise_server_exceptions=False).get(path).status_code for s in [None, "made-up", "s-gone", "s-noor", "s-ben", "s-mia"]]
codes("/me") == [401, 401, 401, 401, 200, 200]
codes("/users") == [401, 401, 401, 401, 403, 200]
TestClient(app, cookies={"session": "s-ben"}).get("/me").json() == "Ben"
TestClient(app, cookies={"session": "s-mia"}).get("/users").json() == ["Mia", "Ben", "Noor"]
```

### Question
Six browsers visit both addresses: one without a cookie, one with a made-up cookie, the session of a user who is not there any more, Noor, Ben and Mia. Which link should stop each of them?

### Logic
1. `USERS[99]` stops the program with a `KeyError`, and the browser gets a 500. `USERS.get(99)` gives `None`, which you can test.
2. If there is no user, or the user is not active: 401.
3. `admin_only` already gets the user from the link before. It only compares the role.
4. An endpoint is protected as soon as `Admin` stands in its brackets.

### Code
```py
def current_user(session: Session):
    user = USERS.get(session["user_id"])
    if user is None or not user["active"]:
        raise HTTPException(401, "Please sign in")
    return user

User = Annotated[dict, Depends(current_user)]

def admin_only(user: User):
    if user["role"] != "admin":
        raise HTTPException(403, "Admins only")
    return user

Admin = Annotated[dict, Depends(admin_only)]

@app.get("/me")
def me(user: User):
    return user["name"]

@app.get("/users")
def users(admin: Admin):
    return [u["name"] for u in USERS.values()]
```
Noor is an admin who was switched off. She gets a 401 for the list of users, although `admin_only` never looks at `active`. The link before it already did.

## The user in a global variable
medium | 4 | global state, requests at the same time
kind: choice
part: The chain: session, user, role

To keep the endpoints short, an AI assistant stores the user in a dictionary at the top of the file:

```py
NOW = {}

def current_user(session: Session):
    NOW["user"] = USERS[session["user_id"]]

members = APIRouter(dependencies=[Depends(current_user)])

@members.get("/alerts")
def alerts():
    return alerts_of(NOW["user"])
```

`current_user` runs before every endpoint of the group, as in the lesson. You try it out alone, and everything works. What happens when many people use the site?

```choices
+ Now and then Ben sees the alerts of Asha | `NOW` exists once for everybody. If her request comes between his check and his data, she is in it.
- Nothing bad, every request has its own copy of `NOW` | Only what is created inside a function belongs to one request. `NOW` is created once, when the program starts.
- Only the first person can use the site until the server is restarted | The entry is written again with every request, so nobody is shut out.
- The second person gets a 401 | The check still works for each of them. What is mixed up is the data that comes after it.
```

### Question
How many dictionaries called `NOW` are there while ten people click at the same time?

### Logic
1. The line `NOW = {}` runs once, when the program starts. There is one dictionary.
2. Ben's request writes Ben into it. Before it reads him again, Asha's request writes Asha.
3. Ben's endpoint reads `NOW["user"]` and finds Asha.
4. What a dependency returns is handed to one request only. That cannot be mixed up.

### Code
You notice it when users report the data of other people and you cannot repeat it on your computer. In the code, look for everything at the top of a file that a request writes to.

## The life of a connection
easy | 3 | yield, commit
kind: order
part: One database connection per request

A browser sends `PUT /alerts`. The endpoint uses `Db` from the lesson, with `scope="function"`. Put the steps in order.

```steps
`get_db` opens a connection
`yield` hands the connection to the endpoint
The endpoint changes the rows
`commit` keeps the changes
`finally` closes the connection
The answer goes to the browser
```

### Question
Which part of `get_db` runs before the endpoint, which part after it, and when may the page hear "saved"?

### Logic
1. Above the `yield` stands the opening, so it comes first.
2. Then the endpoint does its work.
3. Behind the `yield` stands the `commit`. The `finally` always comes last in the function.
4. `scope="function"` makes all of this happen before the answer goes out.

### Code
If the endpoint raises an error, one step is different: `rollback` takes the place of `commit`. The connection is closed all the same.

## All or nothing
hard | 11 | yield, commit, rollback
part: One database connection per request

The rules of the desk send their signals in one go: `POST /signals` with a list of symbols. Either all of them are stored, or none. Finish `get_db`:

- If the endpoint gets to its end, the changes are kept.
- If it raises an error, everything is taken back, and the browser still gets the right status code.
- The connection is closed in both cases.

`connect()` opens a connection. It also writes down in `CALLS` when one is opened and when one is closed, so the checks can see it.

```py given
import os, sqlite3
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException
CALLS = []
class Watched(sqlite3.Connection):
    def close(self): CALLS.append("close"); super().close()
def connect(): CALLS.append("open"); return sqlite3.connect("signals.db", timeout=0, check_same_thread=False, factory=Watched)
if os.path.exists("signals.db"): os.remove("signals.db")
first = sqlite3.connect("signals.db"); first.execute("CREATE TABLE signals (symbol TEXT)"); first.execute("INSERT INTO signals VALUES ('GLD')"); first.commit(); first.close()
app = FastAPI()
```
```py starter
def get_db():
    db = connect()
    yield db

Db = Annotated[sqlite3.Connection, Depends(get_db, scope="function")]

@app.post("/signals")
def store(symbols: list[str], db: Db):
    for symbol in symbols:
        if symbol == "XXXX":
            raise HTTPException(404, "Unknown symbol")
        db.execute("INSERT INTO signals VALUES (?)", [symbol])
    return "saved"
```
```py tests
from fastapi.testclient import TestClient
def send(*symbols): return TestClient(app, raise_server_exceptions=False).post("/signals", json=list(symbols)).status_code
def stored(): db = sqlite3.connect("signals.db"); rows = [r[0] for r in db.execute("SELECT symbol FROM signals")]; db.close(); return rows
send("AAPL", "NVDA") == 200
stored() == ["GLD", "AAPL", "NVDA"]
CALLS == ["open", "close"]
send("MSFT", "XXXX") == 404
stored() == ["GLD", "AAPL", "NVDA"]
CALLS == ["open", "close", "open", "close"]
send("MSFT") == 200
stored() == ["GLD", "AAPL", "NVDA", "MSFT"]
```

### Question
Three things can stand behind the `yield`: what happens after success, what happens after an error, and what happens in any case. Which Python words separate the three?

### Logic
1. Put the `yield` into a `try`. An error in the endpoint comes back at exactly this place.
2. Directly behind the `yield`, still inside the `try`: `db.commit()`. This line is only reached if nothing went wrong.
3. `except Exception:` takes back the changes with `db.rollback()`. Then a `raise` on its own passes the error on.
4. `finally:` closes the connection.

### Code
```py
def get_db():
    db = connect()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

Db = Annotated[sqlite3.Connection, Depends(get_db, scope="function")]

@app.post("/signals")
def store(symbols: list[str], db: Db):
    for symbol in symbols:
        if symbol == "XXXX":
            raise HTTPException(404, "Unknown symbol")
        db.execute("INSERT INTO signals VALUES (?)", [symbol])
    return "saved"
```
A common mistake is to put the `commit` into `finally`. Then the half that was written before the error is kept, and nobody notices until the numbers do not add up.

## A group for each level
medium | 10 | APIRouter, dependencies
part: Protect a whole group

Everything hangs directly on `app`, and two addresses are open that should not be. Sort them into the three groups:

- prices are public
- alerts and the watchlist are for everybody who is signed in
- the log is for admins

Give `member` and `admin` their check, and move every endpoint into its group. The addresses stay the same as now.

```py given
from typing import Annotated
from fastapi import APIRouter, Cookie, Depends, FastAPI, HTTPException
USERS = {"s-mia": {"name": "Mia", "role": "admin"}, "s-ben": {"name": "Ben", "role": "user"}}
def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in USERS: raise HTTPException(401, "Please sign in")
    return USERS[session]
User = Annotated[dict, Depends(current_user)]
def admin_only(user: User):
    if user["role"] != "admin": raise HTTPException(403, "Admins only")
    return user
```
```py starter
app = FastAPI()
public = APIRouter()
member = APIRouter()
admin = APIRouter(prefix="/admin")

@app.get("/prices")
def prices():
    return {"AAPL": 201.5}

@app.get("/alerts")
def alerts(user: User):
    return f"alerts of {user['name']}"

@app.get("/watchlist")
def watchlist():
    return ["AAPL", "NVDA"]

@app.get("/admin/log")
def log():
    return ["Mia changed a role"]

for group in [public, member, admin]:
    app.include_router(group)
```
```py tests
from fastapi.testclient import TestClient
def codes(path): return [TestClient(app, cookies={"session": s} if s else {}).get(path).status_code for s in [None, "s-ben", "s-mia"]]
codes("/prices") == [200, 200, 200]
codes("/alerts") == [401, 200, 200]
codes("/watchlist") == [401, 200, 200]
codes("/admin/log") == [401, 403, 200]
TestClient(app, cookies={"session": "s-ben"}).get("/alerts").json() == "alerts of Ben"
[r.path for r in public.routes] == ["/prices"]
[r.path for r in member.routes] == ["/alerts", "/watchlist"]
[r.path for r in admin.routes] == ["/admin/log"]
```

### Question
A router can carry checks that run for its whole group. Which check does `member` need, and which one `admin`? And what is already part of the address when an endpoint belongs to `admin`?

### Logic
1. `member` gets `dependencies=[Depends(current_user)]`, `admin` gets `dependencies=[Depends(admin_only)]`.
2. Replace `@app.get` by `@public.get`, `@member.get` or `@admin.get`.
3. The group `admin` puts `/admin` in front by itself. So its endpoint is only called `/log`.
4. `alerts` keeps `user: User`, because it needs the name.

### Code
```py
app = FastAPI()
public = APIRouter()
member = APIRouter(dependencies=[Depends(current_user)])
admin = APIRouter(prefix="/admin", dependencies=[Depends(admin_only)])

@public.get("/prices")
def prices():
    return {"AAPL": 201.5}

@member.get("/alerts")
def alerts(user: User):
    return f"alerts of {user['name']}"

@member.get("/watchlist")
def watchlist():
    return ["AAPL", "NVDA"]

@admin.get("/log")
def log():
    return ["Mia changed a role"]

for group in [public, member, admin]:
    app.include_router(group)
```
On a real site each group gets its own file. Then the name of the file already says who may use what is in it.

## What is still open
easy | 3 | app-wide check, docs
kind: choice
part: Protect a whole group

A colleague closes the whole site with one line: `app = FastAPI(dependencies=[Depends(current_user)])`. Below it he has `POST /login`, `GET /prices` and `GET /alerts`. What can a stranger without a cookie still open? Pick every one that is right.

```choices
+ `/docs` | FastAPI adds this page itself. The check of the app does not reach it.
+ `/openapi.json` | This is the list behind `/docs`: every address and the name of every field.
- `/login` | Closed as well. Nobody can sign in, because they would have to be signed in first.
- `/prices` | Closed, although prices are meant for everybody.
- `/alerts` | Closed. This is the one address where the line does what he wanted.
```

### Question
The check counts for everything the colleague adds to `app`. Which pages are there that he did not write?

### Logic
1. All three endpoints of his own get the check, whether that makes sense or not.
2. FastAPI brings pages of its own: the documentation and the list behind it.
3. They are not part of his endpoints, so the check does not count for them.

### Code
`FastAPI(openapi_url=None)` switches both off. Do that on the public server and keep the pages on your own computer, where they are useful.

## The tool or your code
easy | 4 | OAuth2PasswordBearer
kind: match
part: The tools FastAPI brings
labels: the tool | your code

Your chain begins with `read_token = OAuth2PasswordBearer(tokenUrl="login")`. Who takes care of what?

```pairs
Read the text behind `Bearer` from the header => the tool | That is its job. It hands you the text as it is.
Answer 401 when there is no such header => the tool | Unless you switch that off with `auto_error=False`.
Find out whether the token is real => your code | The tool takes any text, also `nonsense`.
Show a lock on the page `/docs` => the tool | It tells the documentation that this endpoint wants a token.
Refuse a user who was switched off => your code | The tool does not know your table of users.
Answer 403 when somebody is not an admin => your code | Roles are your invention. The tool has never heard of them.
```

### Question
The tool sees only the header of the request. For which of these six is that enough?

### Logic
1. Whatever can be done with the header alone, the tool does.
2. Whatever needs your tables, your keys or your roles, you have to do.

### Code
The same split is true for `APIKeyCookie`, `HTTPBearer` and the others in `fastapi.security`. All of them read, and none of them checks.

## Any token opens the door
medium | 8 | OAuth2PasswordBearer, bug
kind: bug
part: The tools FastAPI brings

The signals are only for people who are signed in. A test without a token gets a 401, so the team is happy. Then somebody sends the token `hello` and gets all signals. Click the line that is wrong, then fix it.

```py given
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import OAuth2PasswordBearer
TOKENS = {"t-mia": "Mia", "t-ben": "Ben"}
ALERTS = {"Mia": ["AAPL"], "Ben": ["MSFT", "NVDA"]}
read_token = OAuth2PasswordBearer(tokenUrl="login")
app = FastAPI()
```
```py buggy
def current_user(token: Annotated[str, Depends(read_token)]):
    if token not in TOKENS:
        raise HTTPException(401, "Please sign in")
    return TOKENS[token]

@app.get("/alerts")
def alerts(user: Annotated[str, Depends(current_user)]):
    return ALERTS[user]

@app.get("/signals")
def signals(user: Annotated[str, Depends(read_token)]):  #!bug
    return ["breakout AAPL", "volume NVDA"]
```
```py tests
from fastapi.testclient import TestClient
def ask(path, token=None): return TestClient(app, headers={"Authorization": f"Bearer {token}"} if token else {}).get(path).status_code
ask("/signals", "hello") == 401
ask("/signals") == 401
ask("/signals", "t-ben") == 200
ask("/alerts", "hello") == 401
ask("/alerts", "t-ben") == 200
```

### Question
Both endpoints have a parameter called `user`. Follow each of them back: which function fills it, and what does that function do with the token?

### Logic
1. `alerts` gets its user from `current_user`. It looks the token up and refuses unknown ones.
2. `signals` gets its "user" from `read_token`. That only reads the header. The parameter holds the text `hello`.
3. The name of a parameter proves nothing. What stands inside `Depends(...)` counts.

### Code
```py
def current_user(token: Annotated[str, Depends(read_token)]):
    if token not in TOKENS:
        raise HTTPException(401, "Please sign in")
    return TOKENS[token]

@app.get("/alerts")
def alerts(user: Annotated[str, Depends(current_user)]):
    return ALERTS[user]

@app.get("/signals")
def signals(user: Annotated[str, Depends(current_user)]):
    return ["breakout AAPL", "volume NVDA"]
```
With the short name `User = Annotated[str, Depends(current_user)]` this mistake cannot happen: there is only one place where the right dependency is written. And test every address with a wrong token, not only without one.
