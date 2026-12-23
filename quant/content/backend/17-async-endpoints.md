---
title: Endpoints that wait well
about: async def or def, why one slow call can stop everybody, and how to ask many at once
minutes: 25
---

A backend spends most of its time waiting: for the database, for a price service, for a file. While it waits for Ben, it could look after Asha. Whether it does depends on how you write the endpoint. One wrong line can make the whole site stand still for everybody, and it is one of the most common mistakes in generated code. After this module you see that line at once.

| Word | In plain words |
|---|---|
| event loop | the part that decides which function goes on next, one at a time |
| to block | to wait without letting the others go on |
| coroutine | what you get when you call an `async def` function, it runs when you `await` it |
| thread pool | a group of helpers that can wait for you, usually 40 of them |
| semaphore | a counter of free places, whoever finds none has to wait |

## One waiter, many tables

Think of a restaurant with one waiter. A good waiter takes an order, brings it to the kitchen, and goes to the next table while the kitchen cooks. That is `await`. A bad waiter stands in the kitchen until the food is ready. All tables wait. That is blocking.

```py given
import asyncio, httpx
from fastapi import FastAPI, HTTPException

def slow_and_blocking(seconds):
    """Plays a call that does not let go: time.sleep, requests.get, a normal database driver."""
    asyncio.get_running_loop()._now += seconds

async def visit(app, *paths):
    """All requests arrive at the same moment. Prints when each answer is there."""
    loop = asyncio.get_running_loop()
    start = loop.time()
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://desk.example") as client:
        async def one(path):
            answer = await client.get(path)
            print(f"{loop.time() - start:4.1f} s  {path}  {answer.json()}")
        await asyncio.gather(*(one(path) for path in paths))
```

`visit` plays several browsers that ask at the same time. The clock on this page is pretended, so nothing here takes real time, but the numbers are the ones you would see. First with a good waiter:

```py run
app = FastAPI()

@app.get("/report")
async def report():
    await asyncio.sleep(3)
    return "report"

@app.get("/price")
async def price():
    await asyncio.sleep(0.1)
    return 195.5

asyncio.run(visit(app, "/report", "/price", "/price"))
```
```out
 0.1 s  /price  195.5
 0.1 s  /price  195.5
 3.0 s  /report  report
```

The prices are there after 0.1 seconds, although the report came first and takes three. `await` says: "I am waiting for something, go on with the others." Now the same report with a call that does not let go:

```py run
app = FastAPI()

@app.get("/report")
async def report():
    slow_and_blocking(3)
    return "report"

@app.get("/price")
async def price():
    await asyncio.sleep(0.1)
    return 195.5

asyncio.run(visit(app, "/report", "/price", "/price"))
```
```out
 3.0 s  /report  report
 3.1 s  /price  195.5
 3.1 s  /price  195.5
```

Both prices come after three seconds. Nothing is wrong with the endpoint for the price. Somebody else's endpoint stopped the only waiter. That is why this mistake is so hard to find: the log shows slow requests everywhere, and the guilty one is only one of them.

## async def or def

FastAPI knows two kinds of endpoints, and treats them differently:

| You write | What FastAPI does | A blocking call in it |
|---|---|---|
| `async def` | runs it directly in the event loop | stops everybody |
| `def` | gives it to a helper from the thread pool | only this helper waits |

So plain `def` is not old-fashioned. It is the safe choice. The rule fits into three lines:

1. You use `await` in the function: `async def`.
2. You call something that waits but cannot be awaited, such as `sqlite3`, `pyodbc` or `requests`: `def`.
3. You are not sure: `def`.

The dangerous mixture is `async def` with a blocking call inside. These are the usual ones, and what belongs in their place:

| Blocks | In place of it |
|---|---|
| `time.sleep(1)` | `await asyncio.sleep(1)` |
| `requests.get(url)` | `await client.get(url)` with an `httpx.AsyncClient` |
| `pyodbc`, `sqlite3`, `Session` of SQLAlchemy | a `def` endpoint, or `await asyncio.to_thread(function, ...)` |
| two seconds of calculating in Python | another process, or a background job |

`asyncio.to_thread` sends one blocking function to a helper, while your `async def` lets go:

```py
@app.get("/orders")
async def orders():
    rows = await asyncio.to_thread(read_orders_from_database)
    prices = await client.get("https://prices.example/all")
    return combine(rows, prices)
```

The thread pool has a limit too. Usually there are 40 helpers. If 40 requests wait for a slow database, number 41 waits as well, even if it needs no database. And calculating is no waiting: in normal Python only one thread calculates at a time, so helpers do not make sums faster.

> Forgot `await`? Then you do not get the result but a coroutine, and Python warns "coroutine ... was never awaited". Nothing was done.

## Ask several at once

A dashboard needs positions, prices and news from three services. Each takes some time. One after the other, the times add up:

```py given
TIMES = {"positions": 0.3, "prices": 0.5, "news": 0.4}

async def ask(service):
    """Plays a call to another service."""
    await asyncio.sleep(TIMES[service])
    if service == "news" and TIMES[service] > 1:
        raise ConnectionError("news service is down")
    return f"{service} ok"
```

```py run
app = FastAPI()

@app.get("/one-by-one")
async def one_by_one():
    return [await ask("positions"), await ask("prices"), await ask("news")]

@app.get("/at-once")
async def at_once():
    return await asyncio.gather(ask("positions"), ask("prices"), ask("news"))

asyncio.run(visit(app, "/one-by-one"))
asyncio.run(visit(app, "/at-once"))
```
```out
 1.2 s  /one-by-one  ['positions ok', 'prices ok', 'news ok']
 0.5 s  /at-once  ['positions ok', 'prices ok', 'news ok']
```

- `gather` starts all three and waits until the last one is ready. So it takes as long as the slowest and not as long as all together.
- The results come in the order in which you asked.
- This only works if no call needs the result of another one.

What if one of them fails? Normally `gather` raises its error at once, and the whole dashboard is gone because of the news. With `return_exceptions=True` the error becomes one of the results, and you decide:

```py run
app = FastAPI()
TIMES["news"] = 2

@app.get("/dashboard")
async def dashboard():
    names = ["positions", "prices", "news"]
    results = await asyncio.gather(*(ask(name) for name in names), return_exceptions=True)
    return {name: None if isinstance(r, Exception) else r for name, r in zip(names, results)}

asyncio.run(visit(app, "/dashboard"))
TIMES["news"] = 0.4
```
```out
 2.0 s  /dashboard  {'positions': 'positions ok', 'prices': 'prices ok', 'news': None}
```

The page can show positions and prices, and a small note in place of the news. But look at the time: two seconds, only to learn that there are no news.

## Not too long, not too many

Each call to the outside needs a **time limit**. Without it, one hanging service holds your requests until all helpers and connections are used up:

```py run
app = FastAPI()
TIMES["news"] = 30

async def in_time(service, seconds):
    try:
        async with asyncio.timeout(seconds):
            return await ask(service)
    except (TimeoutError, ConnectionError):
        return None

@app.get("/dashboard")
async def dashboard():
    names = ["positions", "prices", "news"]
    return dict(zip(names, await asyncio.gather(*(in_time(n, 0.8) for n in names))))

asyncio.run(visit(app, "/dashboard"))
TIMES["news"] = 0.4
```
```out
 0.8 s  /dashboard  {'positions': 'positions ok', 'prices': 'prices ok', 'news': None}
```

The other border is the number. A list of 300 symbols, and for each one a call: with `gather` alone 300 calls start in the same moment. The other service takes that for an attack, or breaks down. A **semaphore** lets only a few through at once:

```py run
async def main():
    loop, running, most = asyncio.get_running_loop(), 0, 0
    places = asyncio.Semaphore(5)

    async def price(symbol):
        nonlocal running, most
        async with places:
            running += 1
            most = max(most, running)
            await asyncio.sleep(0.2)
            running -= 1
            return symbol

    start = loop.time()
    done = await asyncio.gather(*(price(i) for i in range(20)))
    print(len(done), "prices, at most", most, f"at once, {loop.time() - start:.1f} s")

asyncio.run(main())
```
```out
20 prices, at most 5 at once, 0.8 s
```

- `Semaphore(5)` has five free places. `async with places` takes one and gives it back at the end, also after an error.
- 20 calls in groups of five, 0.2 seconds each, make 0.8 seconds. One by one it would be four.

**In an interview** a favourite is: "Your endpoint is `async`, and still the server handles only one request at a time. Why?" The answer: something in it blocks, and nobody awaits it. Then name an example and the two repairs, `def` or `to_thread`.

# Practice

## Who has to wait
easy | 5 | event loop, blocking
kind: choice
part: One waiter, many tables

An `async def` endpoint calls `requests.get(...)`, and the other service takes four seconds. At the same moment 50 other users ask for `/health`, which only returns "up". What do they notice?

```choices
+ They wait up to four seconds too | The call does not let go of the event loop. Nobody else gets a turn, not even for one word.
- Nothing, `/health` has its own thread | `async def` endpoints share one event loop. And even a `def` endpoint has to be started by it.
- They get an error at once | Nobody is there to send an error. The requests simply lie in the queue.
- Only the first of them has to wait | The loop is blocked for all of them equally.
```

### Question
How many functions of the event loop can run in the same moment?

### Logic
1. One at a time.
2. It changes to another one only at an `await`.
3. `requests.get` has none.

### Code
This is why `/health` is a good alarm. If it gets slow although it does nothing, something is blocking the loop.

## When is it ready
medium | 5 | await, time
kind: number
part: One waiter, many tables
answer: 2.5
tolerance: 0.01
unit: seconds

Three requests arrive in the same moment, all to `async def` endpoints. A and B each do `await asyncio.sleep(1)` and then `time.sleep(0.5)`. C does only `time.sleep(0.5)`, and it happens that C is started first. After how many seconds is the last answer ready?

### Question
What can happen at the same time, and what cannot?

### Logic
1. C blocks for 0.5 seconds. Only then can A and B begin.
2. Both wait for one second, at the same time: 1.5 seconds.
3. Then each blocks for 0.5 seconds, one after the other: 2.0 and 2.5.

### Code
```py
c = 0.5
waiting = c + 1
print(waiting + 0.5 + 0.5)
```

Waiting can be shared, blocking adds up. With 100 requests of this kind the last one would wait for more than 50 seconds.

## Which word in front
easy | 6 | async def, def
kind: match
part: async def or def
labels: async def | def

How should each endpoint be written, if you change nothing else in it?

```pairs
It reads orders with `pyodbc` => def | The driver blocks. FastAPI then gives the function to a helper.
It does `await client.get(...)` with an `httpx.AsyncClient` => async def | `await` is only allowed there.
It calls `requests.post(...)` to send a message => def | `requests` cannot be awaited.
It waits with `await asyncio.sleep(1)` and asks again => async def | It lets go while it waits.
It uses a `Session` of SQLAlchemy as in the lesson about it => def | The normal session blocks, like the driver below it.
```

### Question
Is there an `await` in it? Does something in it wait without `await`?

### Logic
1. With `await`: `async def`.
2. With a call that blocks: `def`.

### Code
For both in one function, take `async def` and put the blocking call into `await asyncio.to_thread(...)`.

## The line that stops the desk
medium | 8 | blocking, to_thread
kind: bug
part: async def or def

The report takes two seconds, and during that time nobody gets prices. Find the line and correct it. The function `read_report` cannot be changed. Two seconds for the report are fine, but the others must go on.

```py given
import asyncio

async def in_helper(function, *args):
    """Like asyncio.to_thread: a helper does the waiting, the loop goes on."""
    loop, before = asyncio.get_running_loop(), asyncio.get_running_loop()._now
    result = function(*args)
    took, loop._now = loop._now - before, before
    await asyncio.sleep(took)
    return result

def read_report(name):
    asyncio.get_running_loop()._now += 2      # blocks for two seconds
    return f"report {name}"

DONE = []

async def price():
    await asyncio.sleep(0.1)
    DONE.append(("price", round(asyncio.get_running_loop().time(), 1)))
```

`in_helper` works like `asyncio.to_thread`, on the pretended clock of this page.

```py buggy
async def report(name):
    text = read_report(name)  #!bug
    DONE.append((text, round(asyncio.get_running_loop().time(), 1)))
    return text
```

```py tests
async def main(): DONE.clear(); return await asyncio.gather(report("march"), price(), price())
asyncio.run(main())[0] == "report march"
DONE == [("price", 0.1), ("price", 0.1), ("report march", 2.0)]
```

### Question
Which call in `report` waits without letting go?

### Logic
1. `read_report` is a normal function that takes two seconds.
2. Writing `await` in front of it does not help, because it does not return anything that can be awaited.
3. Hand the function itself to the helper: `await in_helper(read_report, name)`.

### Code
```py
async def report(name):
    text = await in_helper(read_report, name)
    DONE.append((text, round(asyncio.get_running_loop().time(), 1)))
    return text
```

A common mistake is `in_helper(read_report(name))`, with brackets behind the name. Then you call the function yourself, it blocks, and the helper gets a finished text.

## All at once
easy | 7 | gather
part: Ask several at once

`total_value(symbols)` asks for each price one after the other. For ten symbols this takes a second. Rebuild it so that all prices are fetched at the same time. The result is the sum.

```py given
import asyncio
PRICES = {"AAPL": 195, "MSFT": 410, "NVDA": 120, "TSLA": 250}

async def price(symbol):
    await asyncio.sleep(0.1)
    return PRICES[symbol]
```

```py starter
async def total_value(symbols):
    total = 0
    for symbol in symbols:
        total += await price(symbol)
    return total
```

```py tests
async def timed(symbols): return (await total_value(symbols), round(asyncio.get_running_loop().time(), 2))
asyncio.run(timed(["AAPL", "MSFT", "NVDA", "TSLA"])) == (975, 0.1)
asyncio.run(timed(["AAPL"] * 50)) == (9750, 0.1)
asyncio.run(timed([])) == (0, 0.0)
```

### Question
When does a call start if you write `await` in front of each one?

### Logic
1. `await price(symbol)` in a loop starts the next call only when the last one is ready.
2. Create all coroutines first, and hand them to `gather` with a star: `gather(*(price(s) for s in symbols))`.
3. The result is a list. Add it up.

### Code
```py
async def total_value(symbols):
    return sum(await asyncio.gather(*(price(symbol) for symbol in symbols)))
```

Even better is one call that takes all symbols at once, if the other service offers it. The fastest request is the one that you do not send.

## Half a dashboard is better than none
medium | 9 | gather, errors
part: Ask several at once

Write `dashboard(services)`. It gets a dictionary from name to async function, asks all at the same time, and returns `{"data": {...}, "missing": [...]}`. Services that raise an error stand in `missing`, sorted by name. The others stand with their result in `data`.

```py given
import asyncio

def service(result, seconds):
    async def call():
        await asyncio.sleep(seconds)
        if isinstance(result, Exception):
            raise result
        return result
    return call
```

```py starter
async def dashboard(services):
    data = {}
    for name, call in services.items():
        data[name] = await call()
    return {"data": data, "missing": []}
```

```py tests
async def timed(services): return (await dashboard(services), round(asyncio.get_running_loop().time(), 1))
asyncio.run(timed({"cash": service(100, 0.2), "prices": service([1, 2], 0.3)})) == ({"data": {"cash": 100, "prices": [1, 2]}, "missing": []}, 0.3)
asyncio.run(timed({"news": service(ConnectionError("down"), 0.1), "cash": service(100, 0.2)})) == ({"data": {"cash": 100}, "missing": ["news"]}, 0.2)
asyncio.run(timed({"b": service(ValueError("x"), 0.1), "a": service(KeyError("y"), 0.2)})) == ({"data": {}, "missing": ["a", "b"]}, 0.2)
asyncio.run(timed({"orders": service(None, 0.1)})) == ({"data": {"orders": None}, "missing": []}, 0.1)
```

### Question
How do you keep an error from destroying the results of the others? And how do you know which result belongs to which name?

### Logic
1. `await asyncio.gather(*(call() for call in services.values()), return_exceptions=True)`.
2. The order is kept, so `zip(services, results)` gives pairs of name and result.
3. If the result is an `Exception`, the name goes into `missing`. `None` is a normal result.

### Code
```py
async def dashboard(services):
    results = await asyncio.gather(*(call() for call in services.values()), return_exceptions=True)
    data, missing = {}, []
    for name, result in zip(services, results):
        if isinstance(result, Exception):
            missing.append(name)
        else:
            data[name] = result
    return {"data": data, "missing": sorted(missing)}
```

Tell the page what is missing. An empty box without a word looks like "no news today", and that is something else.

## Give up in time
medium | 8 | timeout
part: Not too long, not too many

Write `price_or_last(ask, last, seconds)`. It waits for `ask()` for at most `seconds`. If the price comes in time, the result is `(price, "live")`. If it takes too long or there is a `ConnectionError`, it is `(last, "old")`.

```py given
import asyncio

def feed(price, seconds, error=None):
    async def ask():
        await asyncio.sleep(seconds)
        if error:
            raise error
        return price
    return ask
```

```py starter
async def price_or_last(ask, last, seconds):
    return await ask(), "live"
```

```py tests
async def timed(*args): return (await price_or_last(*args), round(asyncio.get_running_loop().time(), 1))
asyncio.run(timed(feed(195, 0.2), 190, 1)) == ((195, "live"), 0.2)
asyncio.run(timed(feed(195, 9), 190, 1)) == ((190, "old"), 1.0)
asyncio.run(timed(feed(195, 0.3, ConnectionError("down")), 190, 1)) == ((190, "old"), 0.3)
def other_error():
    try: asyncio.run(timed(feed(195, 0.1, ZeroDivisionError("bug")), 190, 1))
    except ZeroDivisionError: return "raised"
other_error() == "raised"
```

### Question
Which errors mean "the other side does not answer", and which mean "there is a mistake in the code"?

### Logic
1. `async with asyncio.timeout(seconds)` around the call.
2. Catch `TimeoutError` and `ConnectionError`, nothing else.
3. Return the last price, and say that it is old.

### Code
```py
async def price_or_last(ask, last, seconds):
    try:
        async with asyncio.timeout(seconds):
            return await ask(), "live"
    except (TimeoutError, ConnectionError):
        return last, "old"
```

`except Exception` would also swallow your own mistakes, and the desk would work with old prices for weeks. And never give an old price without the word "old".

## Three at a time
hard | 10 | Semaphore
part: Not too long, not too many

The price service allows three calls at the same time. More get an error. Write `fetch_all(symbols)`. It returns a dictionary from symbol to price, as fast as possible, and never with more than three calls at once.

```py given
import asyncio
SERVICE = {"running": 0, "most": 0}

async def price(symbol):
    SERVICE["running"] += 1
    SERVICE["most"] = max(SERVICE["most"], SERVICE["running"])
    try:
        if SERVICE["running"] > 3:
            raise ConnectionError("too many calls")
        await asyncio.sleep(len(symbol) / 10)
        return len(symbol) * 100
    finally:
        SERVICE["running"] -= 1
```

```py starter
async def fetch_all(symbols):
    prices = await asyncio.gather(*(price(symbol) for symbol in symbols))
    return dict(zip(symbols, prices))
```

```py tests
async def timed(symbols): return (await fetch_all(symbols), round(asyncio.get_running_loop().time(), 1))
asyncio.run(timed(["AA", "BB", "CC"])) == ({"AA": 200, "BB": 200, "CC": 200}, 0.2)
asyncio.run(timed(["AA", "BB", "CC", "DD", "EE", "FF"])) == ({s: 200 for s in ["AA", "BB", "CC", "DD", "EE", "FF"]}, 0.4)
asyncio.run(timed(["ABCDEF", "A", "B", "C", "D", "E", "F"]))[1] == 0.6
SERVICE == {"running": 0, "most": 3}
asyncio.run(timed([])) == ({}, 0.0)
```

### Question
In the third test one call takes 0.6 seconds, and six take 0.1. Why are groups of three not the best solution?

### Logic
1. A `Semaphore(3)` inside `fetch_all`.
2. A small inner function takes a place with `async with` and then asks for the price.
3. `gather` starts all of them. Three get a place, the others wait, and each free place is used at once.
4. With groups of three the second group would have to wait for the slowest one of the first.

### Code
```py
async def fetch_all(symbols):
    places = asyncio.Semaphore(3)

    async def one(symbol):
        async with places:
            return await price(symbol)

    return dict(zip(symbols, await asyncio.gather(*(one(symbol) for symbol in symbols))))
```

This semaphore belongs to one call of `fetch_all`. If ten users open the page at once, there are 30 calls. If the limit is meant for the whole app, create one semaphore at the start and share it.
