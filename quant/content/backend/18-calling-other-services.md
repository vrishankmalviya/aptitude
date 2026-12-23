---
title: Calling other services
about: Time limits, trying again, and staying useful when the other side is down
minutes: 25
---

Hardly any backend lives alone. It asks a price service, sends orders to a broker, writes to a chat. Each of these services is sometimes slow, sometimes wrong and sometimes gone, and always at the worst moment. In this module you write a client that copes with it: it gives up in time, tries again when that makes sense, stops asking when it is useless, and says honestly what it does not know.

| Word | In plain words |
|---|---|
| timeout | the longest time you are willing to wait |
| retry | trying the same call again |
| backoff | waiting longer before each new try |
| jitter | a random bit of extra waiting, so that not everybody comes back at once |
| circuit breaker | a switch that stops all calls for a while after too many failures |

## A client with manners

`httpx` is the usual package for calls from Python to other services. For the lessons there is no network, so a pretend transport answers. The rest is as in real life:

```py given
import httpx, random
from decimal import Decimal
from pydantic import BaseModel, ValidationError

class Service:
    """Plays the other side. Gives the prepared answers one after the other, the last one for ever."""
    def __init__(self, *answers):
        self.answers, self.asked = list(answers), []

    def __call__(self, request):
        self.asked.append(f"{request.method} {request.url.path}")
        answer = self.answers.pop(0) if len(self.answers) > 1 else self.answers[0]
        if isinstance(answer, Exception):
            raise answer
        return httpx.Response(**answer)

def client_for(service):
    return httpx.Client(transport=httpx.MockTransport(service), base_url="https://prices.example",
                        timeout=httpx.Timeout(2.0, connect=0.5), headers={"User-Agent": "desk/1.0"})

GOOD = {"status_code": 200, "json": {"symbol": "AAPL", "price": "195.50"}}
```

```py run
client = client_for(Service(GOOD, {"status_code": 404, "json": {"detail": "unknown"}}))

answer = client.get("/prices/AAPL")
print(answer.status_code, answer.json())

answer = client.get("/prices/XYZ")
print(answer.status_code, answer.json())
try:
    answer.raise_for_status()
except httpx.HTTPStatusError as error:
    print("raised:", error.response.status_code)
```
```out
200 {'symbol': 'AAPL', 'price': '195.50'}
404 {'detail': 'unknown'}
raised: 404
```

- **One client for the whole app.** It keeps its connections open and uses them again. A new client for each call has to connect and encrypt anew every time, which often takes longer than the call itself. The lifespan of the app is the right place to create and close it.
- `timeout`: half a second to connect, two seconds for everything else. `httpx` has five seconds as default. The package `requests` has none, it waits for ever.
- A 404 is no Python error. The call worked, the answer is "no". If you do not look at `status_code`, you go on with an error text as if it were a price. `raise_for_status()` turns 4xx and 5xx into an error.

And one more thing that is often forgotten: the answer of another service is data from outside. Check it with a model, like the body of a request:

```py run
class Price(BaseModel):
    symbol: str
    price: Decimal

def read_price(answer):
    answer.raise_for_status()
    return Price.model_validate(answer.json())

client = client_for(Service(GOOD, {"status_code": 200, "json": {"symbol": "AAPL", "px": 195.5}}))
print(read_price(client.get("/prices/AAPL")))
try:
    read_price(client.get("/prices/AAPL"))
except ValidationError as error:
    print("the other side has changed something:", error.errors()[0]["loc"], error.errors()[0]["msg"])
```
```out
symbol='AAPL' price=Decimal('195.50')
the other side has changed something: ('price',) Field required
```

The other team has renamed a field. With the model you learn it here, with a clear message. Without it you get a `KeyError` somewhere deep in your calculations, or worse, a `None`.

## When to try again

Many failures are over after a second. So a second try is a good idea, but not always. Two questions decide:

| What happened | Try again? | Why |
|---|---|---|
| no connection | yes | the request never arrived |
| 503, 502, 504 | yes, with a pause | the other side has a short problem |
| 429 | yes, after the time in `Retry-After` | you were too fast |
| 400, 401, 404, 422 | no | the same request will be wrong again |
| no answer in time | **depends** | perhaps it was done |

The last line is the dangerous one. The connection was open, the request was sent, and then silence. For a `GET` it does not matter, you ask again. For "buy 100 shares" it does: a second call can be a second order. Such a call may only be repeated if the other side recognises repetitions, for example by a key that you send along.

The pause matters too. If 200 programs lose the connection in the same moment and all come back after exactly one second, the service falls over again. So the pause doubles each time, and gets a random part:

```py given
AGAIN = {429, 502, 503, 504}

def get(client, path, tries=4, sleep=print, rnd=random.random):
    for n in range(1, tries + 1):
        try:
            answer = client.get(path)
        except httpx.TransportError:
            if n == tries:
                raise
            answer = None
        if answer is not None and (answer.status_code not in AGAIN or n == tries):
            return answer
        pause = 0.5 * 2 ** (n - 1)
        if answer is not None and "retry-after" in answer.headers:
            pause = float(answer.headers["retry-after"])
        sleep(round(pause * (1 + rnd()), 2))
```

`sleep=print` is only for the page: it prints the pause in place of waiting. In a real app `time.sleep` stands there.

```py run
random.seed(4)
service = Service({"status_code": 503}, httpx.ConnectError("no route"), GOOD)
print("->", get(client_for(service), "/prices/AAPL").json())
print(len(service.asked), "calls")

service = Service({"status_code": 404})
print("->", get(client_for(service), "/prices/XYZ").status_code, len(service.asked), "call")

service = Service({"status_code": 503})
print("->", get(client_for(service), "/prices/AAPL").status_code, len(service.asked), "calls")
```
```out
0.62
1.1
-> {'symbol': 'AAPL', 'price': '195.50'}
3 calls
-> 404 1 call
0.7
1.15
2.13
-> 503 4 calls
```

- `httpx.TransportError` is the parent of all errors without an answer: no connection, connection lost, no answer in time.
- After the last try the function gives back what it has, or raises the error. It never goes on for ever.
- The 404 is accepted at once. Repeating would only cost time.

Retries multiply. If your page tries three times, your backend three times, and the service behind it three times again, one click becomes 27 calls to a database that is already struggling. So try again in **one** place only, the one nearest to the failure.

## Stop asking

The price service has been down for ten minutes. Each request of yours still waits two seconds, tries four times, and fails. Your users wait, your connections are used up, and the other side gets no rest. A **circuit breaker** works like the fuse in a house. After several failures in a row it opens, and then all calls fail at once, without asking. After a while it lets a single one through to see whether things are better.

```py given
class Open(Exception):
    """The breaker is open, nobody was asked."""

class Breaker:
    def __init__(self, now, limit=3, rest=30):
        self.now, self.limit, self.rest = now, limit, rest
        self.failures, self.opened = 0, None

    def call(self, function, *args):
        if self.opened is not None and self.now() - self.opened < self.rest:
            raise Open()
        try:
            result = function(*args)
        except Exception:
            self.failures += 1
            if self.failures >= self.limit:
                self.opened = self.now()
            raise
        self.failures, self.opened = 0, None
        return result
```

```py run
clock, up = {"t": 0}, {"yes": False}

def ask():
    if not up["yes"]:
        raise ConnectionError("down")
    return "195.50"

breaker = Breaker(now=lambda: clock["t"])
for t in [0, 1, 2, 3, 4, 33, 34, 70]:
    clock["t"] = t
    up["yes"] = t >= 60
    try:
        print(f"{t:3} s", breaker.call(ask))
    except (ConnectionError, Open) as error:
        print(f"{t:3} s", type(error).__name__)
```
```out
  0 s ConnectionError
  1 s ConnectionError
  2 s ConnectionError
  3 s Open
  4 s Open
 33 s ConnectionError
 34 s Open
 70 s 195.50
```

- Three failures, then the breaker is open. At 3 and 4 seconds nobody is asked, and the answer comes at once.
- At 33 seconds the rest is over. One call goes through, fails, and the breaker is open again.
- At 70 seconds the call works. `failures` goes back to 0, and everything is normal.

One breaker per service. If the news are down, that is no reason to stop asking for prices.

## A fallback that says so

What do you show if there is no price? Three possibilities:

1. **An honest error.** Right for everything that decides about money. No price, no order.
2. **The last known value, marked as old.** Good for a page that people look at.
3. **Leave it out.** The dashboard without the news is still a dashboard.

The fourth possibility is always wrong: a value that looks real. Zero, the average, or yesterday's price without a word. The next program calculates with it.

```py run
class PriceBox:
    def __init__(self, ask, now):
        self.ask, self.now, self.last = ask, now, {}

    def get(self, symbol):
        try:
            price = self.ask(symbol)
        except (ConnectionError, Open):
            if symbol not in self.last:
                raise
            price, at = self.last[symbol]
            return {"price": price, "old": True, "age": self.now() - at}
        self.last[symbol] = (price, self.now())
        return {"price": price, "old": False, "age": 0}

clock, up = {"t": 0}, {"yes": True}
def ask_service(symbol):
    if not up["yes"]:
        raise ConnectionError("down")
    return "195.50"

box = PriceBox(ask_service, now=lambda: clock["t"])
print(box.get("AAPL"))
clock["t"], up["yes"] = 40, False
print(box.get("AAPL"))
```
```out
{'price': '195.50', 'old': False, 'age': 0}
{'price': '195.50', 'old': True, 'age': 40}
```

Whoever gets this answer can decide. The page shows "195.50, 40 seconds old" in grey. The order check refuses everything that is older than two seconds.

**In an interview** the question is: "The service you depend on gets slow. What happens to yours?" A good answer goes in this order: timeout, retry only where it is safe and with growing pauses, circuit breaker, and a fallback that says that it is one.

# Practice

## The default that waits
easy | 4 | timeout
kind: choice
part: A client with manners

A nightly job calls `requests.get("https://prices.example/all")`. One morning it has not finished. It has been standing at this line for seven hours. The other server accepted the connection and never answered. What was missing?

```choices
+ A `timeout` | Without one `requests` waits for ever. With `timeout=10` the job would have failed after ten seconds and somebody would have known.
- A retry | A retry begins after a failure. Here there was none, only silence.
- A faster connection | The line was fine. The other side did not say anything.
- `raise_for_status()` | It looks at the answer, and there was no answer.
```

### Question
What does a program do if nobody has told it how long to wait?

### Logic
1. The connection is open, so there is no error.
2. The program waits for bytes that do not come.
3. Only a time limit of your own ends that.

### Code
Every call to the outside gets a limit: HTTP, database, locks, queues. If you look through generated code, look for this first.

## Is it really a price
easy | 7 | status code, validation
part: A client with manners

Write `price_of(answer)`. It gets an answer with `status_code` and `json()`:

- 200: return the price as `Decimal`, from the field `price`
- 404: return `None`, this symbol does not exist
- everything else, or if the price is missing or not greater than 0: raise `BadAnswer`

```py given
from decimal import Decimal
from pydantic import BaseModel, Field, ValidationError

class BadAnswer(Exception):
    pass

class Answer:
    def __init__(self, status_code, content=None):
        self.status_code, self.content = status_code, content
    def json(self):
        return self.content
```

```py starter
def price_of(answer):
    return answer.json()["price"]
```

```py tests
def ask(*a):
    try: return price_of(Answer(*a))
    except BadAnswer: return "bad"
ask(200, {"symbol": "AAPL", "price": "195.50"}) == Decimal("195.50")
ask(404, {"detail": "unknown"}) == None
(ask(500, {"detail": "oops"}), ask(503)) == ("bad", "bad")
ask(200, {"symbol": "AAPL"}) == "bad"
(ask(200, {"price": "0"}), ask(200, {"price": "-1"}), ask(200, {"price": None})) == ("bad", "bad", "bad")
ask(200, []) == "bad"
```

### Question
Which cases are an answer, and which are a failure?

### Logic
1. 404 first: `None`.
2. Any other status than 200: `BadAnswer`.
3. A model with `price: Decimal`, greater than 0. If `model_validate` raises a `ValidationError`, raise `BadAnswer`.

### Code
```py
class Price(BaseModel):
    price: Decimal = Field(gt=0)

def price_of(answer):
    if answer.status_code == 404:
        return None
    if answer.status_code != 200:
        raise BadAnswer(f"status {answer.status_code}")
    try:
        return Price.model_validate(answer.json()).price
    except ValidationError as error:
        raise BadAnswer("this is no price") from error
```

One kind of error for "the other side is broken" makes life easy for the rest of your code. It does not have to know whether it was a status or a missing field.

## Once more or not
medium | 6 | retry
kind: match
part: When to try again
labels: try again | give up | only with a key

What should your client do?

```pairs
`GET /prices/AAPL` gives 503 => try again | A short problem of the other side, and reading twice does no harm. With a pause.
`GET /prices/AAPL` gives 404 => give up | The symbol will not exist in a second either.
`POST /orders` gives 422 => give up | The order is wrong. The same text will be wrong again.
`POST /orders` gets no answer in time => only with a key | Perhaps the order was accepted. Without a key the second one is a new order.
`GET /positions` loses the connection => try again | Reading changes nothing, so you can ask as often as you like.
`GET /prices/AAPL` gives 401 => give up | Your access is wrong or has run out. Repeating it can even lock you out.
```

### Question
Can the same request succeed in a moment? And does it do harm if it was already done?

### Logic
1. If the request itself is wrong (400, 401, 404, 422), repeating is useless.
2. If the problem is on the other side, repeating may help.
3. If it changes something and you do not know whether it was done, you need a key.

### Code
"Connection refused" for a `POST` is a friendly case: the request was never sent. Only silence after sending is unclear.

## The pauses
easy | 6 | backoff
part: When to try again

Write `pauses(tries, first=0.5, most=8)`. It returns the list of pauses between the tries, without a random part. They begin with `first`, double each time, and are never longer than `most`. Between 4 tries there are 3 pauses.

```py starter
def pauses(tries, first=0.5, most=8):
    return [first] * tries
```

```py tests
pauses(4) == [0.5, 1.0, 2.0]
pauses(1) == []
pauses(8) == [0.5, 1.0, 2.0, 4.0, 8, 8, 8]
pauses(3, first=2) == [2, 4]
pauses(4, first=3, most=5) == [3, 5, 5]
```

### Question
How many pauses are there for `tries` tries, and what is the third one?

### Logic
1. There is one pause less than tries.
2. Number `n`, counted from 0, is `first * 2 ** n`.
3. `min(most, ...)` cuts it off.

### Code
```py
def pauses(tries, first=0.5, most=8):
    return [min(most, first * 2 ** n) for n in range(tries - 1)]
```

Add them up before you choose the numbers. Eight tries here are 31.5 seconds of waiting, and no user stays that long. For a page two or three tries are plenty, for a nightly job it may be twenty.

## Try, but not for ever
medium | 10 | retry
part: When to try again

Write `call(function, tries, sleep)`. It calls `function()` and returns the result.

- After a `ConnectionError` it tries again, at most `tries` times in all. Before the second try it calls `sleep(1)`, before the third `sleep(2)`, then `sleep(4)` and so on.
- After the last try the error goes on to the caller, without another pause.
- All other errors go on at once.

```py given
class Shaky:
    """Fails with the given errors one after the other, then works."""
    def __init__(self, *errors):
        self.errors, self.calls = list(errors), 0
    def __call__(self):
        self.calls += 1
        if self.errors:
            raise self.errors.pop(0)
        return "ok"
```

```py starter
def call(function, tries, sleep):
    while True:
        try:
            return function()
        except Exception:
            sleep(1)
```

```py tests
def play(tries, *errors):
    shaky, slept = Shaky(*errors), []
    def sleep(s): slept.append(s); assert len(slept) < 20, "this never ends"
    try: result = call(shaky, tries, sleep)
    except Exception as e: result = type(e).__name__
    return result, shaky.calls, slept
E = ConnectionError
play(3) == ("ok", 1, [])
play(3, E()) == ("ok", 2, [1])
play(4, E(), E(), E()) == ("ok", 4, [1, 2, 4])
play(3, E(), E(), E()) == ("ConnectionError", 3, [1, 2])
play(3, ValueError()) == ("ValueError", 1, [])
play(1, E()) == ("ConnectionError", 1, [])
```

### Question
Where is the difference between the last try and all others?

### Logic
1. A loop with `n` from 0 to `tries - 1`.
2. If it works, return the result.
3. `except ConnectionError`: if it was the last try, `raise`. Otherwise `sleep(2 ** n)`.

### Code
```py
def call(function, tries, sleep):
    for n in range(tries):
        try:
            return function()
        except ConnectionError:
            if n == tries - 1:
                raise
            sleep(2 ** n)
```

A bare `raise` hands on the same error with its whole history. A common mistake is a loop that ends without `raise`: then the function returns `None`, and the caller takes that for a result.

## Click and multiply
medium | 4 | retry
kind: number
part: When to try again
answer: 64
tolerance: 0
unit: calls

The page asks the backend, the backend asks the order service, and the order service asks the database. The database is overloaded and answers every call with an error. Each of the three programs makes at most four tries in all. How many calls to the database can one click cause?

### Question
How often does the last program in the row ask for each call that it gets?

### Logic
1. The page calls the backend 4 times.
2. For each of them the backend calls the order service 4 times.
3. For each of those the order service asks the database 4 times.

### Code
```py
print(4 * 4 * 4)
```

An overloaded database gets 64 times as much work. Such a storm of retries often keeps a service down long after the first cause is gone. Therefore: retries in one place only.

## The breaker that never closes
hard | 10 | circuit breaker
kind: bug
part: Stop asking

After two failures the breaker opens, and after 10 seconds it lets one call through. If this one works, everything should be normal again. But after the first real failure in the afternoon it opens at once, although two are allowed. Find the line and correct it.

```py buggy
class Open(Exception):
    pass

class Breaker:
    def __init__(self, now):
        self.now, self.failures, self.opened = now, 0, None

    def call(self, function):
        if self.opened is not None and self.now() - self.opened < 10:
            raise Open()
        try:
            result = function()
        except ConnectionError:
            self.failures += 1
            if self.failures >= 2:
                self.opened = self.now()
            raise
        self.opened = None  #!bug
        return result
```

```py tests
def play(steps):
    clock = {"t": 0}; breaker = Breaker(lambda: clock["t"]); seen = []
    def down(): raise ConnectionError()
    for t, works in steps:
        clock["t"] = t
        try: seen.append(breaker.call((lambda: "ok") if works else down))
        except (Open, ConnectionError) as e: seen.append("open" if isinstance(e, Open) else "failed")
    return seen
play([(0, 0), (1, 0), (2, 1), (12, 1), (13, 1)]) == ["failed", "failed", "open", "ok", "ok"]
play([(0, 0), (1, 0), (12, 1), (20, 0), (21, 1)]) == ["failed", "failed", "ok", "failed", "ok"]
play([(0, 0), (1, 1), (2, 0), (3, 1)]) == ["failed", "ok", "failed", "ok"]
play([(0, 0), (1, 0), (12, 0), (13, 1)]) == ["failed", "failed", "failed", "open"]
```

### Question
Which two things does the breaker remember? Which one is still there after a success?

### Logic
1. It remembers the number of failures and the time at which it opened.
2. After a success only the time is reset.
3. So the old failures still count, and the next one is number three.

### Code
```py
class Open(Exception):
    pass

class Breaker:
    def __init__(self, now):
        self.now, self.failures, self.opened = now, 0, None

    def call(self, function):
        if self.opened is not None and self.now() - self.opened < 10:
            raise Open()
        try:
            result = function()
        except ConnectionError:
            self.failures += 1
            if self.failures >= 2:
                self.opened = self.now()
            raise
        self.failures, self.opened = 0, None
        return result
```

The rule is "failures **in a row**". Without the reset, two failures in two weeks would be enough to switch off the service.

## Open or closed
easy | 4 | circuit breaker
kind: choice
part: Stop asking

The news service has been down for an hour. What does a breaker in your backend change for your users? Pick every one that is right.

```choices
+ The dashboard is fast again, only without news | Nobody waits for a time limit any more. The failure is known at once.
+ The news service gets some rest | It can start again without thousands of requests in its first second.
- The news come back earlier for sure | The breaker repairs nothing on the other side.
- Failed requests are sent later | It keeps nothing. If something has to be sent later, you need a queue.
```

### Question
What does the breaker do while it is open, and for whom is that good?

### Logic
1. It answers "no" at once, without a call.
2. So your side does not wait, and the other side is not asked.

### Code
Show on your monitoring when a breaker opens. It is one of the earliest signs that something is wrong.

## Which fallback fits
medium | 5 | fallback
kind: match
part: A fallback that says so
labels: refuse | show the old value and say so | leave it out

The service behind it is down. What is right?

```pairs
Check whether Ben has enough cash for an order => refuse | Without the balance nobody can know it. A wrong yes costs money.
The price of AAPL on the overview page => show the old value and say so | Better than an empty field, as long as its age stands beside it.
Birthday of the colleague in the header of the page => leave it out | Nobody misses it, and an error in its place would only annoy.
The limit for the risk of the desk before a large order => refuse | A limit that cannot be checked counts as reached.
The chart of yesterday's volume => show the old value and say so | It changes once a day. A copy from this morning is almost as good.
```

### Question
What happens if the value is wrong or missing: does somebody lose money, or does only a box look different?

### Logic
1. A decision about money or risk needs the real value: refuse.
2. Something to look at may be old, if it says so.
3. Decoration may be missing.

### Code
Decide this together with the people from the desk, not at night while the service is down. Then it is a setting and no panic.

## Old but not too old
medium | 9 | fallback, cache
part: A fallback that says so

Write the method `get(symbol)` of `PriceBox`. It asks `self.ask(symbol)`.

- If that works, remember the price with the time, and return `(price, 0)`. The second value is the age in seconds.
- After a `ConnectionError`, return the remembered price with its age, if it is at most 60 seconds old.
- If there is none, or if it is older, raise `NoPrice`.

```py given
class NoPrice(Exception):
    pass
```

```py starter
class PriceBox:
    def __init__(self, ask, now):
        self.ask, self.now = ask, now
        self.last = {}

    def get(self, symbol):
        return self.ask(symbol), 0
```

```py tests
world = {"t": 0, "price": 195, "up": True}
def ask(symbol):
    if not world["up"]: raise ConnectionError("down")
    return world["price"]
box = PriceBox(ask, now=lambda: world["t"])
def at(t, up, price=0, symbol="AAPL"):
    world.update(t=t, up=up, price=price)
    try: return box.get(symbol)
    except NoPrice: return "no price"
at(0, False) == "no price"
at(1, True, 195) == (195, 0)
at(31, False) == (195, 30)
at(61, False) == (195, 60)
at(62, False) == "no price"
at(70, True, 196) == (196, 0)
at(75, False) == (196, 5)
at(75, False, symbol="MSFT") == "no price"
```

### Question
What do you have to remember besides the price, and when do you write it down?

### Logic
1. In the `try`: ask, store `(price, self.now())` under the symbol, return the price with age 0.
2. In `except ConnectionError`: look up the symbol. If it is missing, raise `NoPrice`.
3. Work out the age. Above 60 also `NoPrice`, otherwise return price and age.

### Code
```py
class PriceBox:
    def __init__(self, ask, now):
        self.ask, self.now = ask, now
        self.last = {}

    def get(self, symbol):
        try:
            price = self.ask(symbol)
        except ConnectionError:
            if symbol not in self.last:
                raise NoPrice(symbol)
            price, at = self.last[symbol]
            age = self.now() - at
            if age > 60:
                raise NoPrice(f"{symbol} is {age} seconds old")
            return price, age
        self.last[symbol] = (price, self.now())
        return price, 0
```

An old value must not get a new time when it is used. Otherwise it is "fresh" again with every call, and never runs out.
