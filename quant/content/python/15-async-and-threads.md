---
title: Waiting, threads and processes
about: asyncio for many connections, threads for blocking calls, processes for heavy maths
minutes: 45
---
A trading process waits most of its life: for ticks, for acknowledgements, for a database. Concurrency means doing something useful in the meantime. Python offers three tools, and picking the wrong one is a common interview trap.

## Three tools

| Work | Tool | Why |
|---|---|---|
| waiting for many connections | `asyncio` | one thread, thousands of waits |
| a library that blocks | threads | waiting threads do not block each other |
| heavy maths in pure Python | processes | the interpreter lock stops threads from computing in parallel |

The interpreter lock, called the GIL, lets one thread at a time run Python code. Threads give it up while they wait for the network or the disk, and many NumPy operations give it up while they compute. Since Python 3.13 there is also a build without this lock, but most installations still have it.

## async and await

A function made with `async def` can pause at each `await` and let others run. Nothing else can interrupt it in between. That is the big difference to threads: you can see every place where the world may change.

```py run
import asyncio

async def quote(venue, delay, price):
    await asyncio.sleep(delay)          # stands for a network call
    print("got", venue)
    return price

async def main():
    loop = asyncio.get_running_loop()
    start = loop.time()
    prices = await asyncio.gather(quote("NYSE", 0.3, 190.02), quote("ARCA", 0.1, 190.01), quote("IEX", 0.2, 190.03))
    print(prices, f"after {loop.time() - start:.1f} s")

asyncio.run(main())
```
```out
got ARCA
got IEX
got NYSE
[190.02, 190.01, 190.03] after 0.3 s
```

Three waits of 0.3, 0.1 and 0.2 seconds took 0.3 seconds together. `gather` returns results in the order you **asked**, not the order in which they finished.

On this page the clock of the event loop is simulated, so an `asyncio.sleep(3600)` returns at once and every run gives the same result.

## Awaiting one by one is not concurrent

```py run
import asyncio

async def work(name):
    await asyncio.sleep(1)
    return name

async def main():
    loop = asyncio.get_running_loop()
    t = loop.time()
    await work("a")
    await work("b")
    print("one after the other:", loop.time() - t)

    t = loop.time()
    async with asyncio.TaskGroup() as group:
        a = group.create_task(work("a"))
        b = group.create_task(work("b"))
    print("together:", loop.time() - t, a.result(), b.result())

asyncio.run(main())
```
```out
one after the other: 2.0
together: 1.0 a b
```

A task starts running as soon as you create it. `TaskGroup` waits for all of its tasks at the end of the block. If one of them fails, it cancels the others and raises the error, so nothing keeps running in the dark.

## Give up in time

Every wait on another system needs a limit. A price that arrives after two seconds is worse than no price.

```py run
import asyncio

async def slow_feed():
    try:
        await asyncio.sleep(10)
        return 190.0
    finally:
        print("feed: closing the connection")

async def main():
    try:
        async with asyncio.timeout(0.5):
            print(await slow_feed())
    except TimeoutError:
        print("no answer in time, use the backup")

asyncio.run(main())
```
```out
feed: closing the connection
no answer in time, use the backup
```

On a timeout the waiting function is cancelled: an error is raised inside it at its current `await`, and its `finally` still runs. Never catch `CancelledError` without raising it again, or the function cannot be stopped.

## Never block the loop

One thread runs everything. If a function computes for 200 ms, or calls `time.sleep` or a normal database driver, **all** connections stand still for that time. Move such calls to a thread with `await asyncio.to_thread(fn, ...)`, or heavy maths to a process.

## Queues join the parts

One part receives, another handles. A queue between them absorbs bursts. Give it a maximum size, so that a slow consumer slows the producer down. Without a limit the queue grows until memory runs out.

```py run
import asyncio

async def feed(queue):
    for price in [190.0, 190.1, 190.2, 190.3]:
        await queue.put(price)
        print("put", price, "waiting:", queue.qsize())
    await queue.put(None)

async def strategy(queue):
    while (price := await queue.get()) is not None:
        await asyncio.sleep(1)
        print("        handled", price)

async def main():
    queue = asyncio.Queue(maxsize=2)
    await asyncio.gather(feed(queue), strategy(queue))

asyncio.run(main())
```
```out
put 190.0 waiting: 1
put 190.1 waiting: 2
put 190.2 waiting: 2
        handled 190.0
put 190.3 waiting: 2
        handled 190.1
        handled 190.2
        handled 190.3
```

`None` tells the consumer to stop. The feed had to wait at the fourth price, because two were already in the queue.

## Threads and processes

A web page cannot start threads, so the next two examples show output that was recorded on a normal computer.

```py native
from concurrent.futures import ThreadPoolExecutor
import time

def download(symbol):
    time.sleep(0.2)                 # a blocking network call
    return symbol, len(symbol)

start = time.perf_counter()
with ThreadPoolExecutor(max_workers=8) as pool:
    results = list(pool.map(download, ["AAPL", "MSFT", "XOM", "JPM"]))
print(results)
print("about", round(time.perf_counter() - start, 1), "seconds")
```
```out 7111d8
[('AAPL', 4), ('MSFT', 4), ('XOM', 3), ('JPM', 3)]
about 0.2 seconds
```

Four waits of 0.2 seconds, done together. Threads share memory, which is convenient and dangerous. Here two threads change the same number without a lock:

```py native races
import sys, threading
sys.setswitchinterval(1e-6)         # switch threads very often, to make the bug visible

total = 0
def value(trade):
    return 1

def add(n):
    global total
    for trade in range(n):
        total = total + value(trade)

threads = [threading.Thread(target=add, args=(200_000,)) for _ in range(4)]
for t in threads: t.start()
for t in threads: t.join()
print("expected 800000, lost some:", total < 800_000)
```
```out cd811f
expected 800000, lost some: True
```

`total` is read, then `value` is called, then `total` is written. Another thread can act in between, and its update is overwritten. Protect such code with `with lock:`, or give every number a single owner and pass messages through a `queue.Queue`. The Systems track goes deeper.

For heavy maths use `ProcessPoolExecutor`. Every process has its own interpreter and its own memory, so data is copied to it and back. That pays off when each piece of work takes much longer than the copying.

> A complete answer to "threads or asyncio?" names the kind of work first. Then add the price: with asyncio one blocking call stops everything, with threads any line can be interrupted.

# Practice

## Ask all venues at once
easy | 8 | asyncio, gather

`fetch(venue)` is an async function that returns the ask price at a venue. Write the async function `best_ask(fetch, venues)` that asks all venues **at the same time** and returns `(price, venue)` with the lowest price. On equal prices the venue that comes first in the list wins.

```py starter
import asyncio

async def best_ask(fetch, venues):
    ...
```
```py tests
import asyncio
asks = {"N": (0.3, 190.04), "Q": (0.2, 190.02), "P": (0.3, 190.02)}
async def fetch(v):
    await asyncio.sleep(asks[v][0])
    return asks[v][1]
async def timed():
    loop = asyncio.get_running_loop(); t = loop.time()
    return await best_ask(fetch, ["N", "P", "Q"]), round(loop.time() - t, 3)
asyncio.run(timed())[0] == (190.02, "P")
asyncio.run(timed())[1] <= 0.3  # 0.8 would mean one after the other
```

### Question
P and Q both offer 190.02, and P comes first in the list `["N", "P", "Q"]`. All three calls together may take only as long as the slowest one.

### Logic
1. Start one call per venue and wait for all of them with `gather`.
2. The results come back in the order of the venues, so `zip` puts them together again.
3. Take the smallest price. `min` with `key` returns the **first** smallest pair, which handles equal prices.

### Code
```py
import asyncio

async def best_ask(fetch, venues):
    prices = await asyncio.gather(*(fetch(v) for v in venues))
    return min(zip(prices, venues), key=lambda pair: pair[0])
```
Without the `key`, `min` compares whole tuples and breaks ties by venue name. Sometimes that gives the same result, which makes the bug hard to see.

## Who prints first
medium | 6 | asyncio, reading code
kind: trace

Type exactly what this prints.

```py trace
import asyncio

async def job(name, delay):
    print(name, "start")
    await asyncio.sleep(delay)
    print(name, "end")
    return name

async def main():
    task = asyncio.create_task(job("A", 1))
    print("created")
    await job("B", 2)
    print(await task)

asyncio.run(main())
```
```out
created
B start
A start
A end
B end
A
```

### Question
When does task A run for the first time: when it is created, or later?

### Logic
`create_task` puts the job on the list of things to run. It does not run it. The current function goes on until its next `await` that really waits. Only then does the loop turn to other tasks.

### Code
- `created` comes first, because `main` has not waited yet.
- `await job("B", 2)` runs B at once up to its sleep: `B start`.
- Now the loop is free and runs A: `A start`.
- After one second `A end`, after two seconds `B end`.
- A finished long ago, so awaiting it returns its result immediately: `A`.

## The backup price
medium | 11 | timeout, fallback

Write the async function `price_with_backup(primary, backup, limit)`. `primary` and `backup` are async functions without arguments. Return `(price, "primary")` when the primary answers within `limit` seconds. If it takes longer or raises `ConnectionError`, return `(price, "backup")`. Any other error from the primary goes through.

```py starter
import asyncio

async def price_with_backup(primary, backup, limit):
    ...
```
```py tests
import asyncio
def source(delay, result):
    async def call():
        await asyncio.sleep(delay)
        if isinstance(result, Exception): raise result
        return result
    return call
go = lambda p, b: asyncio.run(price_with_backup(p, b, 1.0))
go(source(0.5, 190.0), source(0, 189.0)) == (190.0, "primary")
go(source(5, 190.0), source(0.1, 189.0)) == (189.0, "backup")  # too slow
go(source(0.1, ConnectionError("lost")), source(0, 189.0)) == (189.0, "backup")
raises(ValueError, lambda: go(source(0.1, ValueError("bad symbol")), source(0, 189.0)))
raises(ConnectionError, lambda: go(source(5, 1.0), source(0, ConnectionError("both down"))))  # nothing left to try
```

### Question
There are three endings for the primary: an answer in time, no answer in time, or a lost connection. The last two lead to the backup. A `ValueError` is a mistake in the request, and the backup would not help with that.

### Logic
1. Put a time limit around the call to the primary.
2. If it returns, answer with the price and the word `primary`.
3. Catch `TimeoutError` and `ConnectionError`, and nothing else.
4. Call the backup **after** the `except` block. If it fails too, its error is not mixed up with the first one.

### Code
```py
import asyncio

async def price_with_backup(primary, backup, limit):
    try:
        async with asyncio.timeout(limit):
            return await primary(), "primary"
    except (TimeoutError, ConnectionError):
        pass
    return await backup(), "backup"
```
Returning the name of the source matters. A system that runs on its backup for three weeks without anybody noticing has no backup. A production version also puts a limit on the second call.

## Saved, or so it says
medium | 8 | asyncio, await, debugging
kind: bug

This function should save all files, one after the other, and return how many it saved. It answers `3` within a millisecond, and the disk stays empty. Click the line that is to blame, then fix it. `save` is an async function.

```py buggy
import asyncio

async def save_all(save, names):
    saved = 0
    for name in names:
        save(name)  #!bug
        saved += 1
    return saved
```
```py tests
import asyncio, warnings
warnings.simplefilter("ignore")
disk = []
async def save(name):
    await asyncio.sleep(1)
    if name == "bad": raise OSError("disk full")
    disk.append(name)
asyncio.run(save_all(save, ["a", "b", "c"])) == 3
disk == ["a", "b", "c"]
raises(OSError, lambda: asyncio.run(save_all(save, ["bad"])))  # errors must reach the caller
```

### Question
What does calling an async function return? And who runs it?

### Logic
Calling an async function only creates a waiting object, called a coroutine. Not one line of it runs until somebody awaits it or makes a task of it. Here the object is thrown away, so nothing is saved, and an error inside would never appear either. Python prints the warning "coroutine was never awaited", which is easy to miss in a long log.

### Code
```py
import asyncio

async def save_all(save, names):
    saved = 0
    for name in names:
        await save(name)
        saved += 1
    return saved
```
The opposite mistake is as common: a blocking call such as `time.sleep` or `requests.get` inside an async function. It runs, and everything else stands still meanwhile. Look for both when you review async code.

## At most n at a time
medium | 13 | semaphore, rate limits

A data vendor allows only `limit` open requests. Write the async function `fetch_all(fetch, symbols, limit)` that returns the results in the order of `symbols` with never more than `limit` calls running at once. A new call should start as soon as a slot is free.

```py starter
import asyncio

async def fetch_all(fetch, symbols, limit):
    ...
```
```py tests
import asyncio
running = peak = 0
async def fetch(x):
    global running, peak
    running += 1; peak = max(peak, running)
    await asyncio.sleep(x)
    running -= 1
    return x * 10
async def timed(xs, limit):
    t = asyncio.get_running_loop().time()
    r = await fetch_all(fetch, xs, limit)
    return r, round(asyncio.get_running_loop().time() - t, 3)
asyncio.run(timed([3, 1, 1, 1], 2)) == ([30, 10, 10, 10], 3)  # waiting for whole groups would take 4
peak == 2
asyncio.run(timed([], 2)) == ([], 0)
asyncio.run(timed([1, 1, 1], 5)) == ([10, 10, 10], 1)
```

### Question
With two slots, the call of 3 seconds occupies one of them while the three short calls share the other. Everything is done after 3 seconds.

### Logic
1. A semaphore holds a number of tickets. Entering takes one, leaving gives it back, and with none left you wait.
2. Write a small helper that takes a ticket, calls `fetch`, and returns the result.
3. Start the helper for all symbols at once with `gather`. The semaphore does the limiting, and `gather` keeps the order.

Cutting the list into groups of `limit` is simpler but slower: each group waits for its slowest member.

### Code
```py
import asyncio

async def fetch_all(fetch, symbols, limit):
    slots = asyncio.Semaphore(limit)

    async def one(symbol):
        async with slots:
            return await fetch(symbol)

    return await asyncio.gather(*(one(s) for s in symbols))
```
A limit on **open** requests is not a limit per second. For "100 requests per second" you need a token bucket, which is another popular interview question.

## Shut down without losing work
hard | 17 | queues, shutdown, interview

Write the async function `process(items, handle, workers)`. Start `workers` tasks that take items from one queue and call `await handle(item)`. When all items are done, stop the workers and return a dictionary with `done` (number of handled items) and `failed` (a list of the items whose handling raised an exception, sorted). One failing item must not stop the others, and no worker task may still be running when the function returns.

```py starter
import asyncio

async def process(items, handle, workers):
    ...
```
```py tests
import asyncio
async def handle(x):
    await asyncio.sleep(1)
    if x % 5 == 0: raise ValueError(x)
async def main(items, workers):
    loop = asyncio.get_running_loop(); t = loop.time()
    r = await process(items, handle, workers)
    left = [x for x in asyncio.all_tasks() if x is not asyncio.current_task()]
    return r, round(loop.time() - t, 3), len(left)
asyncio.run(main(list(range(1, 11)), 5)) == ({"done": 8, "failed": [5, 10]}, 2, 0)
asyncio.run(main([5, 5, 5], 1)) == ({"done": 0, "failed": [5, 5, 5]}, 3, 0)  # the single worker survives every error
asyncio.run(main([], 3)) == ({"done": 0, "failed": []}, 0, 0)
```

### Question
Ten items and five workers at one second each: two rounds, two seconds. Items 5 and 10 fail and are written down. At the end nobody may be left waiting at the queue.

### Logic
1. Put all items into a queue, followed by one stop signal per worker.
2. A worker loops: take an item. If it is the stop signal, return.
3. Otherwise handle it in a `try`. Count a success, or note the item that failed. Then go on with the next.
4. Start the workers and wait for all of them. They end by themselves, because each one finds its own stop signal.

Use a unique object as the stop signal. `None` could be a real item.

### Code
```py
import asyncio

async def process(items, handle, workers):
    queue, stop = asyncio.Queue(), object()
    result = {"done": 0, "failed": []}
    for item in [*items, *[stop] * workers]:
        queue.put_nowait(item)

    async def worker():
        while (item := await queue.get()) is not stop:
            try:
                await handle(item)
                result["done"] += 1
            except Exception:
                result["failed"].append(item)

    await asyncio.gather(*(worker() for _ in range(workers)))
    result["failed"].sort()
    return result
```
`except Exception` does not catch `CancelledError`, so the workers can still be cancelled from outside. No lock is needed around the counter: there is no `await` between reading and writing it.
