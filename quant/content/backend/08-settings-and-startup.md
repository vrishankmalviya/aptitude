---
title: Settings and the start
about: One program for laptop, test and server, and an app that starts right or not at all
minutes: 25
---

The same code runs on your laptop, in the tests and on the server. Only a few things differ: which database, which address, how many log lines. These things are settings, and they do not belong into the code. In this module you read them safely from outside, and you decide what happens before the first request and after the last one. Most nights on which somebody has to get up begin with one of these two topics.

| Word | In plain words |
|---|---|
| environment variable | a named text that the operating system gives to a program when it starts |
| `.env` file | a file with such names and values for your laptop, never in git |
| secret | a setting that nobody else may know, such as a password |
| lifespan | the time from the start of the app to its end |
| ready | the app is running and has everything it needs to answer |

## Settings come from outside

An environment variable is a name and a text. You set it before the program starts, for example in a terminal with `DESK_DATABASE=desk.db uvicorn main:app`. In Python they are in `os.environ`:

```py run
import os

os.environ["DESK_WORKERS"] = "4"
os.environ["DESK_DEBUG"] = "false"

print(repr(os.environ["DESK_WORKERS"]))
if os.environ["DESK_DEBUG"]:
    print("debug is on")
```
```out
'4'
debug is on
```

Both results are traps. The 4 is the text `"4"`, because everything here is text. And debug is on although it says `false`: a text that is not empty is true for Python.

So the settings get a model, like the data of a request. `BaseSettings` reads the variables and checks them:

```py given
import os
from contextlib import asynccontextmanager
from functools import lru_cache
from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from pydantic import Field, SecretStr, ValidationError
from pydantic_settings import BaseSettings, SettingsConfigDict

def environment(**values):
    """Plays the variables that the server hands to the program."""
    for name in [n for n in os.environ if n.startswith("DESK_")]:
        del os.environ[name]
    os.environ.update(values)

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="DESK_")
    database: str
    db_password: SecretStr
    debug: bool = False
    workers: int = Field(default=2, ge=1, le=64)
```

```py run
environment(DESK_DATABASE="desk.db", DESK_DB_PASSWORD="hunter2", DESK_DEBUG="false", DESK_WORKERS="4")
settings = Settings()
print(settings)
print(settings.debug, settings.workers + 1)
print(settings.db_password.get_secret_value())
```
```out
database='desk.db' db_password=SecretStr('**********') debug=False workers=4
False 5
hunter2
```

- `env_prefix="DESK_"` means that the field `database` comes from `DESK_DATABASE`. With a prefix your names do not collide with those of other programs.
- `debug` is a real `False` now, and `workers` a real number.
- `SecretStr` hides the value whenever somebody prints it or writes it into a log. Only `get_secret_value()` shows it.
- `database` and `db_password` have no default. That is on purpose.

What if one is missing?

```py run
environment(DESK_DATABASE="desk.db", DESK_WORKERS="many")
try:
    Settings()
except ValidationError as error:
    for problem in error.errors():
        print(problem["loc"][0], "|", problem["msg"])
```
```out
db_password | Field required
workers | Input should be a valid integer, unable to parse string as an integer
```

The program does not start, and it says why. That is exactly what you want. A default such as `db_password="admin"` or `database="test.db"` would be worse: the app starts, everything looks fine, and the orders of the day land in a test file. **Stop at the start, not at the first customer.**

> For your laptop there is a shortcut: with `env_file=".env"` in the `SettingsConfigDict` the values are read from a file. Put `.env` into `.gitignore` before you write the first password into it, and put a file `.env.example` with all names and no values into git, so that others know what is needed.

## One object, handed on

Do not call `os.environ` in ten files. Read the settings once and hand them on. For endpoints this is a job for `Depends`:

```py run
@lru_cache
def get_settings():
    print("(reading the environment)")
    return Settings()

app = FastAPI()

@app.get("/about")
def about(settings: Settings = Depends(get_settings)):
    return {"workers": settings.workers, "debug": settings.debug}

environment(DESK_DATABASE="desk.db", DESK_DB_PASSWORD="x")
browser = TestClient(app)
print(browser.get("/about").json())
print(browser.get("/about").json())

app.dependency_overrides[get_settings] = lambda: Settings(database=":memory:", db_password="x", workers=1)
print(browser.get("/about").json())
```
```out
(reading the environment)
{'workers': 2, 'debug': False}
{'workers': 2, 'debug': False}
{'workers': 1, 'debug': False}
```

- `@lru_cache` keeps the result of the first call. So the environment is read once and not for every request.
- `dependency_overrides` swaps the function. A test gets its own settings that way, without touching the environment. Values given in the brackets win over the environment.

Be careful with switches such as `if settings.is_production:` in your rules. Each one is code that you can never test before it runs for real. Better make the thing itself a setting: not "is this production?" but `send_mails: bool`.

## Before the first request

Some things take time or can fail: opening the pool of connections to the database, loading a model for prices. They should happen once, at the start, and be tidied up at the end. For this there is the **lifespan**:

```py run
@asynccontextmanager
async def lifespan(app):
    print("start: open the database")
    app.state.db = {"AAPL": 100}
    yield
    print("end: close the database")
    app.state.db = None

app = FastAPI(lifespan=lifespan)

@app.get("/positions/{symbol}")
def position(symbol: str, request: Request):
    return request.app.state.db.get(symbol, 0)

with TestClient(app) as browser:
    print("first request")
    print(browser.get("/positions/AAPL").json())
print("after the end")
```
```out
start: open the database
first request
100
end: close the database
after the end
```

- What stands before `yield` runs before the first request is accepted. What stands after it runs when the app is told to stop.
- `app.state` is a place for things that belong to the whole app.
- In a test the lifespan only runs if you write `with TestClient(app) as browser`. Without `with` there is no start, and `app.state.db` does not exist.

If the first part raises an error, the app does not start. That is right for things without which nothing works. The server keeps the old version running, if the release is done well.

And the end matters as much as the start. When a new version is rolled out, the old one gets the signal to stop. It should finish the requests it has begun, write down what is still in memory, and close its connections. Code after `yield` is the place for that.

## Alive or ready

A machine watches your app and asks every few seconds how it is. There are two different questions, and they need two addresses:

| Address | Question | If the answer is no |
|---|---|---|
| `/health/live` | Does the program still react at all? | it is stopped and started again |
| `/health/ready` | Can it do real work now? | it gets no requests for a while, but it is left running |

```py run
app = FastAPI()
app.state.db_up = True

@app.get("/health/live")
def live():
    return {"status": "alive"}

@app.get("/health/ready")
def ready(request: Request):
    if not request.app.state.db_up:
        return JSONResponse({"status": "no database"}, status_code=503)
    return {"status": "ready"}

browser = TestClient(app)
print([browser.get(f"/health/{x}").status_code for x in ("live", "ready")])
app.state.db_up = False
print([browser.get(f"/health/{x}").status_code for x in ("live", "ready")])
```
```out
[200, 200]
[200, 503]
```

The mistake that everybody makes once: the database is asked in `live`. Then the database has a short problem, all copies of the app say "I am dead", all are started again at the same moment, and when the database is back, no app is there. A restart helps against a program that hangs. It does not help against a database that is gone.

## A function that builds the app

The last step puts everything together. Instead of an `app` that comes into being when the file is imported, write a function that builds one:

```py run
def create_app(settings):
    @asynccontextmanager
    async def lifespan(app):
        app.state.database = f"connection to {settings.database}"
        yield

    app = FastAPI(lifespan=lifespan, docs_url="/docs" if settings.debug else None)

    @app.get("/where")
    def where(request: Request):
        return request.app.state.database

    return app

for settings in [Settings(database=":memory:", db_password="x", debug=True), Settings(database="desk.db", db_password="x")]:
    with TestClient(create_app(settings)) as browser:
        print(browser.get("/where").json(), "| docs:", browser.get("/docs").status_code)
```
```out
connection to :memory: | docs: 200
connection to desk.db | docs: 404
```

Now a test can build ten apps with ten different settings, and none of them knows about the others. On the server one line is left: `app = create_app(Settings())`.

**In an interview** the question is "How do you handle configuration and secrets?". Name four things: from the environment and not in the code, checked at the start, secrets hidden in logs, and different values for test and server with the same code.

# Practice

## Debug is on
easy | 5 | environment, bool
kind: choice
part: Settings come from outside

On the server stands `DEBUG=0`. Still the app shows full error texts to strangers. The code says `DEBUG = bool(os.environ.get("DEBUG"))`. Why?

```choices
+ `"0"` is a text, and it is not empty | Only the empty text is false. `bool("0")` and `bool("false")` are both `True`.
- `os.environ` reads only capital letters | The name is written in capitals in both places.
- The app has to be started twice | The value is read at the start, and that has happened.
- `0` in the environment means "on" | There is no such rule. The environment only knows texts.
```

### Question
Which type does every value in `os.environ` have?

### Logic
1. All values are texts.
2. `bool` of a text asks only whether it is empty.

### Code
Pydantic reads `0`, `false`, `no` and `off` as `False`, and refuses `maybe` instead of guessing.

## Describe the settings
easy | 8 | BaseSettings
part: Settings come from outside

Write the class `Settings` for a service that fetches prices. All names in the environment begin with `PRICES_`.

- `url`: text, has to be there
- `api_key`: a secret, has to be there
- `timeout`: seconds as `float`, 5 if missing, greater than 0 and at most 60
- `cache`: true or false, true if missing

```py given
import os
from pydantic import Field, SecretStr, ValidationError
from pydantic_settings import BaseSettings, SettingsConfigDict

def load(**values):
    for name in [n for n in os.environ if n.startswith("PRICES_")]:
        del os.environ[name]
    os.environ.update(values)
    try:
        return Settings()
    except ValidationError as error:
        return sorted(p["loc"][0] for p in error.errors())
```

```py starter
class Settings(BaseSettings):
    url: str = ""
    api_key: str = "secret"
    timeout: float = 5
    cache: bool = True
```

```py tests
good = load(PRICES_URL="https://prices.example", PRICES_API_KEY="k-123")
(good.url, good.timeout, good.cache) == ("https://prices.example", 5, True)
(good.api_key.get_secret_value(), "k-123" in repr(good)) == ("k-123", False)
load() == ["api_key", "url"]
load(PRICES_URL="u", PRICES_API_KEY="k", PRICES_TIMEOUT="2.5", PRICES_CACHE="off").model_dump(include={"timeout", "cache"}) == {"timeout": 2.5, "cache": False}
load(PRICES_URL="u", PRICES_API_KEY="k", PRICES_TIMEOUT="0") == ["timeout"]
load(PRICES_URL="u", PRICES_API_KEY="k", PRICES_TIMEOUT="61", PRICES_CACHE="maybe") == ["cache", "timeout"]
```

### Question
How do you say that a value has to be there?

### Logic
1. `model_config = SettingsConfigDict(env_prefix="PRICES_")`.
2. Fields without a default have to be there.
3. The secret is a `SecretStr`.
4. The borders of `timeout` go into `Field(default=5, gt=0, le=60)`.

### Code
```py
class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="PRICES_")
    url: str
    api_key: SecretStr
    timeout: float = Field(default=5, gt=0, le=60)
    cache: bool = True
```

A default for a password is an invitation: sooner or later a server runs with it.

## A helpful default
medium | 4 | settings, failure
kind: choice
part: Settings come from outside

A colleague writes `database: str = "sqlite:///test.db"`, "so that the app always starts". On the server somebody forgets to set the variable. What happens?

```choices
+ The app runs, and all orders go into a test file | Nothing looks wrong, until somebody misses the orders. Then they have to be moved by hand.
- The app does not start | That would be the good case. The default prevents exactly this.
- The first request gets a 500 | The test file is a working database, so every request succeeds.
- Python warns about the missing variable | It cannot know that it was expected there.
```

### Question
Who notices the mistake, and when?

### Logic
1. A default silences the error.
2. The wrong database works as well as the right one.
3. So nobody notices, until the data is needed.

### Code
Defaults are fine for things that are the same nearly everywhere, such as a time limit. For database, addresses and secrets the start has to fail.

## Settings for the test
medium | 8 | Depends, dependency_overrides
part: One object, handed on

The endpoint reads the limit directly from the environment, so a test cannot change it without side effects. Rebuild it: the endpoint gets the settings with `Depends(get_settings)`. `get_settings` returns a `Settings`, and reads the environment only once.

```py given
import os
from functools import lru_cache
from fastapi import Depends, FastAPI
from pydantic_settings import BaseSettings

os.environ["MAX_ORDER"] = "500"
READ = []

class Settings(BaseSettings):
    max_order: int

    def __init__(self, **values):
        super().__init__(**values)
        READ.append(self.max_order)
```

```py starter
app = FastAPI()

def get_settings():
    return Settings()

@app.get("/allowed/{quantity}")
def allowed(quantity: int):
    return quantity <= int(os.environ["MAX_ORDER"])
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
[browser.get(f"/allowed/{q}").json() for q in (500, 501, 400)] == [True, False, True]
READ == [500]
app.dependency_overrides[get_settings] = lambda: Settings(max_order=10)
[browser.get(f"/allowed/{q}").json() for q in (10, 11)] == [True, False]
app.dependency_overrides.clear()
browser.get("/allowed/500").json() == True
```

### Question
How does the endpoint get the settings, and how is a second reading avoided?

### Logic
1. `@lru_cache` above `get_settings` keeps the first result.
2. The endpoint gets a parameter `settings: Settings = Depends(get_settings)`.
3. It compares with `settings.max_order`.

### Code
```py
app = FastAPI()

@lru_cache
def get_settings():
    return Settings()

@app.get("/allowed/{quantity}")
def allowed(quantity: int, settings: Settings = Depends(get_settings)):
    return quantity <= settings.max_order
```

If you called `get_settings()` inside the endpoint, it would work too, but `dependency_overrides` could not reach it.

## The code that only runs for real
medium | 4 | settings, testing
kind: choice
part: One object, handed on

In the function that closes the day stands this:

```py
if settings.is_production:
    send_report_to_all_traders()
else:
    print("would send a report")
```

What is the weak point?

```choices
+ The line that sends has never run in any test | Test and laptop always take the other way. A mistake in it shows up in front of everybody.
- `print` is too slow for a server | It only runs where nobody waits for it.
- The settings should be read again here | They do not change while the app is running.
- `else` is not needed after such an `if` | That would be a question of taste. Both ways would still be as different as before.
```

### Question
Which lines of this function does a test ever reach?

### Logic
1. In a test `is_production` is `False`.
2. So the first branch is never run there.
3. If the thing that sends is handed in from outside, the test runs the same lines with a pretend sender.

### Code
Hand in a `sender`. On the server it sends, on the laptop it writes into a file, in the test it takes notes. The function itself is the same everywhere.

## Open and close
medium | 9 | lifespan
part: Before the first request

Write the lifespan of an app. At the start it opens `Feed("prices")` and puts it into `app.state.feed`. At the end it calls `close()` on it, **also** if there was an error while the app was running.

```py given
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request

EVENTS = []

class Feed:
    def __init__(self, name):
        self.name = name
        EVENTS.append(f"open {name}")
    def close(self):
        EVENTS.append(f"close {self.name}")
```

```py starter
@asynccontextmanager
async def lifespan(app):
    yield

app = FastAPI(lifespan=lifespan)

@app.get("/feed")
def feed(request: Request):
    return getattr(request.app.state, "feed", Feed("wrong")).name
```

```py tests
from fastapi.testclient import TestClient
import asyncio
def visit():
    with TestClient(app) as browser: return browser.get("/feed").json()
EVENTS.clear()
visit() == "prices"
[e for e in EVENTS if "wrong" not in e] == ["open prices", "close prices"]
async def broken():
    async with lifespan(app): raise RuntimeError("the machine is on fire")
def run_broken():
    EVENTS.clear()
    try: asyncio.run(broken())
    except RuntimeError: pass
    return EVENTS
run_broken() == ["open prices", "close prices"]
```

### Question
What has to surround the `yield`, so that the last line runs in any case?

### Logic
1. Before `yield`: open the feed and store it in `app.state.feed`.
2. After `yield`: close it.
3. With `try` around the `yield` and `finally` for the closing, it also happens after an error.

### Code
```py
@asynccontextmanager
async def lifespan(app):
    app.state.feed = Feed("prices")
    try:
        yield
    finally:
        app.state.feed.close()

app = FastAPI(lifespan=lifespan)

@app.get("/feed")
def feed(request: Request):
    return app.state.feed.name
```

Forgotten connections add up. After the twentieth release in a week the database has hundreds of dead ones, and refuses new ones.

## It works, but not in the test
easy | 4 | lifespan, TestClient
kind: choice
part: Before the first request

The app opens its database in the lifespan. On the server all is well. In the test `TestClient(app).get("/positions")` fails with `'State' object has no attribute 'db'`. What is missing?

```choices
+ `with TestClient(app) as browser:` | Only with `with` does the client play the start and the end of the app.
- The test has to open the database itself | Then the test would check something else than the real start.
- `app.state` does not work in tests | It does. It is only empty, because nobody has filled it.
- The endpoint should be `async` | That makes no difference to the start of the app.
```

### Question
Who calls the code before `yield`, and when?

### Logic
1. On the server uvicorn starts the app, and the lifespan runs.
2. In a test the `with` block does this.
3. Without it only single requests are played.

### Code
At the end of the `with` block the part after `yield` runs too. So a test can also check whether everything was closed.

## Which question is it
medium | 6 | health, readiness
kind: match
part: Alive or ready
labels: live says no | ready says no | both say yes

What should the two addresses answer in each situation?

```pairs
The database cannot be reached => ready says no | A restart of the app brings no database back. It only should not get requests now.
The program hangs in an endless loop and answers nothing => live says no | Here a restart helps, and nothing else.
The app has started and is still loading the price model => ready says no | It lives, but it cannot work yet.
The mail server of a partner is slow => both say yes | Orders still work. One slow function is no reason to take the app out.
The desk has no orders today => both say yes | Nothing to do is no illness.
```

### Question
Would starting again help? And if not: can the app do its main work at the moment?

### Logic
1. If a restart helps, `live` says no.
2. If the app cannot do its main work, but a restart does not help, `ready` says no.
3. For everything else the app stays in service.

### Code
Many teams put too much into `ready`. If it asks five other services, one of them is always slow, and the app is taken out of service although it could answer almost everything.

## Ready when all is ready
medium | 8 | readiness, 503
part: Alive or ready

Write `GET /health/ready`. `CHECKS` holds functions that return `True` or `False`, or raise an error. The answer is a dictionary with `"ok"` or `"failed"` for each name. The status is 200 if all are ok, otherwise 503. An error in a check counts as failed.

```py given
from fastapi import FastAPI
from fastapi.responses import JSONResponse

app = FastAPI()
CHECKS = {"database": lambda: True, "prices": lambda: True}
```

```py starter
@app.get("/health/ready")
def ready():
    return {name: "ok" for name in CHECKS}
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
def ask(): return (lambda a: (a.status_code, a.json()))(browser.get("/health/ready"))
ask() == (200, {"database": "ok", "prices": "ok"})
CHECKS["prices"] = lambda: False
ask() == (503, {"database": "ok", "prices": "failed"})
def gone(): raise ConnectionError("no route")
CHECKS.update(database=gone, prices=lambda: True)
ask() == (503, {"database": "failed", "prices": "ok"})
CHECKS.clear()
ask() == (200, {})
```

### Question
What happens to the whole address if one check raises an error and nobody catches it?

### Logic
1. Go through the checks. Call each one in a `try`.
2. `True` is `"ok"`, everything else and every error is `"failed"`.
3. If one has failed, the status is 503.

### Code
```py
@app.get("/health/ready")
def ready():
    result = {}
    for name, check in CHECKS.items():
        try:
            result[name] = "ok" if check() else "failed"
        except Exception:
            result[name] = "failed"
    good = all(state == "ok" for state in result.values())
    return JSONResponse(result, status_code=200 if good else 503)
```

The address shows names of parts and no error texts. Often it can be reached from outside, and "no route to 10.0.0.12" is nobody's business.

## Documentation only for us
easy | 7 | app factory, settings
part: A function that builds the app

Write `create_app(settings)`. It returns a new app each time.

- `GET /name` answers with `settings.name`
- the page `/docs` exists only if `settings.debug` is true. Then `/openapi.json` should exist too, otherwise neither of them

```py given
from fastapi import FastAPI
from pydantic import BaseModel

class Settings(BaseModel):
    name: str
    debug: bool = False
```

```py starter
app = FastAPI()

def create_app(settings):
    return app
```

```py tests
from fastapi.testclient import TestClient
def ask(settings): return (lambda b: [b.get("/name").json(), b.get("/docs").status_code, b.get("/openapi.json").status_code])(TestClient(create_app(settings)))
ask(Settings(name="test", debug=True)) == ["test", 200, 200]
ask(Settings(name="desk")) == ["desk", 404, 404]
first, second = create_app(Settings(name="a")), create_app(Settings(name="b"))
[TestClient(a).get("/name").json() for a in (first, second)] == ["a", "b"]
```

### Question
Where is the app created if every call should give a new one?

### Logic
1. `FastAPI(...)` moves into the function.
2. `docs_url` and `openapi_url` are the two addresses. `None` switches them off.
3. The endpoint stands in the function too, so it sees `settings`.

### Code
```py
def create_app(settings):
    app = FastAPI(docs_url="/docs" if settings.debug else None,
                  openapi_url="/openapi.json" if settings.debug else None)

    @app.get("/name")
    def name():
        return settings.name

    return app
```

Hiding the description is no protection. Whoever guesses an address can still call it, so every endpoint has to check for itself.

## Two apps side by side
hard | 11 | app factory
kind: bug
part: A function that builds the app

Each app should have its own limit. The test builds one with 100 and one with 500. Both answer with the limit of the app that was built last. Find the line and correct it.

```py given
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

class Shared:
    limit = None
```

```py buggy
def create_app(limit):
    app = FastAPI()
    app.state.limit = limit
    Shared.limit = limit

    @app.get("/allowed/{quantity}")
    def allowed(quantity: int, request: Request):
        return quantity <= Shared.limit  #!bug

    return app
```

```py tests
small, big = TestClient(create_app(100)), TestClient(create_app(500))
(small.get("/allowed/300").json(), big.get("/allowed/300").json()) == (False, True)
(small.get("/allowed/100").json(), small.get("/allowed/101").json()) == (True, False)
third = TestClient(create_app(5))
(big.get("/allowed/500").json(), third.get("/allowed/6").json()) == (True, False)
```

### Question
How many `Shared` are there, and how many apps?

### Logic
1. `Shared.limit` exists once in the whole program. The second app overwrites the value of the first.
2. Each app has its own `state`.
3. The endpoint has to look there, with `request.app.state.limit`.

### Code
```py
def create_app(limit):
    app = FastAPI()
    app.state.limit = limit
    Shared.limit = limit

    @app.get("/allowed/{quantity}")
    def allowed(quantity: int, request: Request):
        return quantity <= request.app.state.limit

    return app
```

The line with `Shared` can go now. Global values are the reason why tests pass one by one and fail together. If you see that, look for something that all tests share.
