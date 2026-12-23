---
title: When many people come
about: Percentiles, how many connections you need, several copies, a read copy, and saying no in time
minutes: 30
---

On most days the desk has ten users. On the day of a big number everybody is there at once, and exactly then it must hold. "Buy a bigger machine" is rarely the first answer. In this module you find out where the time goes, you work out with one small formula how many requests a server can take, you run several copies side by side, and you learn why a good server refuses people before it falls over.

| Word | In plain words |
|---|---|
| latency | how long one answer takes |
| percentile, p99 | 99 of 100 answers are at least this quick, one is slower |
| pool | a fixed number of open connections that the requests borrow and give back |
| load balancer | a program in front that spreads the requests over several servers |
| replica, read copy | a second database that follows the main one and only answers questions |
| load shedding | refusing some requests on purpose, so that the others still work |

## Where the time goes

First you measure. The usual mistake is to look at the average:

```py given
import asyncio, itertools, math, time
from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

def percentile(times, p):
    ordered = sorted(times)
    return ordered[math.ceil(p * len(ordered) / 100) - 1]
```

```py run
times = [40] * 90 + [60] * 8 + [3000] * 2          # milliseconds of 100 requests

print("average:", sum(times) / len(times))
print("p50:    ", percentile(times, 50))
print("p95:    ", percentile(times, 95))
print("p99:    ", percentile(times, 99))
```
```out
average: 100.8
p50:     40
p95:     60
p99:     3000
```

The average says 101 milliseconds. Not a single request took that long. Most people wait 40, and two of a hundred wait three seconds. **Percentiles** show both: sort the times, and take the one at position 50, 95 or 99.

Two of a hundred sounds harmless. But a page that sends 20 requests is slow as soon as **one** of them is slow:

```py run
print(f"{1 - 0.98 ** 20:.0%} of the pages are slow")
```
```out
33% of the pages are slow
```

Then you ask where those three seconds are spent. In nearly every backend it is waiting and not calculating: for the database, for another service, for a free connection. So write down for each request how long the database took and how many queries there were. A quicker processor makes the calculating shorter. It does nothing for the waiting.

The usual order of repairs, from cheap to expensive: a missing index, a hundred queries instead of one, a cache, work that can be done later, and only then more machines.

## How many at the same time

There is one formula you should know by heart, **Little's law**:

> requests in the house = requests per second × seconds per request

100 requests per second that take 0.05 seconds each: 5 are in the house at any moment. If each needs a connection to the database, you need 5 connections. If a query becomes slower and takes 0.2 seconds, it is 20.

Opening a connection takes long, so a server keeps a **pool** of open ones. A request borrows one and gives it back. If all are out, it has to wait. Watch what happens to a pool of 10 with 100 requests per second:

```py run
async def longest_wait(pool_size, seconds):
    loop, pool, waits = asyncio.get_running_loop(), asyncio.Semaphore(pool_size), []

    async def request(number):
        await asyncio.sleep(number / 100)            # 100 arrive per second
        arrived = loop.time()
        async with pool:                             # borrow a connection
            waits.append(loop.time() - arrived)
            await asyncio.sleep(seconds)             # the query

    await asyncio.gather(*[request(n) for n in range(1000)])
    return max(waits)

for seconds in [0.05, 0.09, 0.12, 0.20]:
    print(f"query {seconds} s, busy connections {100 * seconds:.0f}, longest wait {asyncio.run(longest_wait(10, seconds)):.1f} s")
```
```out
query 0.05 s, busy connections 5, longest wait 0.0 s
query 0.09 s, busy connections 9, longest wait 0.0 s
query 0.12 s, busy connections 12, longest wait 2.0 s
query 0.2 s, busy connections 20, longest wait 9.9 s
```

- `Semaphore(10)` lets ten in at the same time. The others wait in line.
- With 5 or 9 busy connections nobody waits.
- With 12 needed and 10 there, the line grows every second. The query became a third slower, and the wait went from zero to seconds. **A system does not get slow gradually. It works, and then it falls off an edge.**

So is a pool of 500 the answer? No. The database has a limited number of processors and disks. If 500 queries run at once, they share them, and each one is slower. Small pools are often better: SQLAlchemy keeps 5 connections by default and opens up to 10 more when it needs them.

The worst thing is a connection that never comes back, because an error happened between borrowing and giving back. Ten such errors, and the pool is empty for ever. Use `with`, or `try` and `finally`.

## More than one copy

One Python process normally uses one processor for its own code. So you start several copies of the program, called workers, on several machines, and a **load balancer** hands out the requests in turn. That works well under one condition: **a copy must not remember anything that another one needs.** Here a login allows three wrong passwords, and two copies are running:

```py run
def make_app():
    app = FastAPI()
    tries = {"ben": 0}                               # in the memory of this copy

    @app.post("/login")
    def login():
        tries["ben"] += 1
        if tries["ben"] > 3:
            raise HTTPException(429, "Too many tries")
        return "wrong password"

    return TestClient(app)

balancer = itertools.cycle([make_app(), make_app()])
print([next(balancer).post("/login").status_code for _ in range(8)])
```
```out
[200, 200, 200, 200, 200, 200, 429, 429]
```

Six tries instead of three. With four machines and four workers each it would be 48. The same happens with sessions in a dictionary: Ben is signed in on one copy and a stranger on the next.

Whatever has to be the same for all belongs in a place that all of them reach: the database, or a shared store such as Redis. Then the copies are **stateless**, and you can add one, stop one or restart one, and nobody notices.

Count the connections as well. Every worker has its own pool: 4 machines × 4 workers × 15 connections are 240 on the database. PostgreSQL allows 100 unless you change it.

## A second database for reading

Copies of the program are easy to add. The database is the hard part, because the data is there only once. But most requests only read. So a second database follows the main one and answers questions: a **replica**, or read copy. It gets every change a little later:

```py run
class Desk:
    def __init__(self):
        self.main, self.copy = {"AAPL": 100}, {"AAPL": 100}

    def follow(self):                                # happens all the time, a little late
        self.copy = dict(self.main)

desk = Desk()
desk.main["AAPL"] = 250                              # Ben buys
print("Ben reloads the page, read from the copy:", desk.copy["AAPL"])
desk.follow()
print("a moment later:                          ", desk.copy["AAPL"])
```
```out
Ben reloads the page, read from the copy: 100
a moment later:                           250
```

The delay is mostly a few milliseconds, and sometimes many seconds. Ben buys, reloads, and the order is missing. So Ben buys once more. Three rules avoid this:

- Everything that **decides** something reads from the main database: cash, limits, rights.
- Whoever has written something reads from the main one for the next few seconds. This is called reading your own writes.
- Reports, lists and charts read from the copy.

A replica helps with reading only. Every change still goes to the main one, and to the copy too. If writing is the problem, you need other things: bigger batches, less to write, and in the end several databases that each hold a part of the users.

## Say no in time

Now the bad day. The server can do 50 requests per second, and 100 arrive. People wait two seconds at most, then they give up and press reload. What does a server do that never refuses anybody?

```py run
async def ten_seconds(limit):
    loop, pool, house = asyncio.get_running_loop(), asyncio.Semaphore(5), {"now": 0}
    result = {"good": 0, "too late": 0, "refused": 0}

    async def request(number):
        await asyncio.sleep(number / 100)            # 100 arrive per second
        if house["now"] >= limit:
            result["refused"] += 1
            return
        house["now"] += 1
        arrived = loop.time()
        async with pool:
            await asyncio.sleep(0.1)                 # 5 places, 0.1 s each: 50 per second
        house["now"] -= 1
        result["good" if loop.time() - arrived <= 2 else "too late"] += 1

    await asyncio.gather(*[request(n) for n in range(1000)])
    return result

print("everybody comes in:", asyncio.run(ten_seconds(limit=10**9)))
print("at most 20:        ", asyncio.run(ten_seconds(limit=20)))
```
```out
everybody comes in: {'good': 195, 'too late': 805, 'refused': 0}
at most 20:         {'good': 515, 'too late': 0, 'refused': 485}
```

- Without a limit the line grows. After a few seconds each request waits longer than two seconds. The server works at full power, for people who have left long ago. Only 195 of 1,000 got an answer in time, and all of them came in the first seconds.
- With a limit half of the requests are refused at once, and **the other half gets a quick answer**. The same machine gives more than twice as many good answers.

The answer for a refused request is **503 Service Unavailable** with the header `Retry-After: 2`. It costs almost nothing to send. A 429 says "you ask too often", a 503 says "I have too much to do".

Refuse the less important things first: a chart may wait, cancelling an order may not. And keep every line in your system short: a pool with a time limit for waiting, a queue with a maximum length. A long line does not help anybody. It only hides that there is too much work.

**In an interview**: "Your service gets ten times as many users. What do you do?" Do not start with more machines. Measure (p99, queries per request), name Little's law to say what will be full first, which is nearly always the database, then go through it: index, fewer queries, cache, read copy, several stateless copies, and a limit with 503 for the rest.

# Practice

## Everybody is fine on average
easy | 4 | average, percentile
kind: choice
part: Where the time goes

The report of the week says: "average answer 90 milliseconds, all good". But traders complain every day that the page hangs. What do you look at first?

```choices
+ The p99, and what the slow answers have in common | A few very slow answers disappear in an average. The people who got them do not forget them.
- The highest value of the week | One single bad moment, perhaps during a restart. It says nothing about every day.
- The average again, but with more digits | It would be the same wrong tool, only more exact.
- The power of the processors in the server | It is a guess. In most backends the time is spent on waiting.
```

### Question
Can the average be 90 milliseconds while some people wait for five seconds every day?

### Logic
1. 98 answers of 40 milliseconds and 2 of 2,500 have an average of about 90.
2. So the average can be fine and the complaints right.
3. A percentile near the end shows the slow ones. Then you look at which address, user or time they share.

### Code
Often the slow ones are the users with the most data. Those are the best customers, and they have the slowest page.

## Read the slow end
medium | 7 | percentile
part: Where the time goes

Write `summary(times)`. It returns a dictionary with `p50`, `p95` and `p99`, and with `worst`, the slowest time. The percentile `p` is the time at place `p * n / 100` of the sorted list, rounded up, counted from 1. The list you get must not change. For an empty list return `None`.

```py given
import math
```
```py starter
def summary(times):
    average = sum(times) / len(times)
    return {"p50": average, "p95": average, "p99": average, "worst": max(times)}
```
```py tests
summary([40] * 90 + [60] * 8 + [3000] * 2) == {"p50": 40, "p95": 60, "p99": 3000, "worst": 3000}
summary(list(range(1, 101))) == {"p50": 50, "p95": 95, "p99": 99, "worst": 100}
summary(list(range(200, 0, -1))) == {"p50": 100, "p95": 190, "p99": 198, "worst": 200}
summary([7]) == {"p50": 7, "p95": 7, "p99": 7, "worst": 7}
summary([30, 10, 20]) == {"p50": 20, "p95": 30, "p99": 30, "worst": 30}
summary([]) == None
times = [30, 10, 20]
_ = summary(times)
times == [30, 10, 20]
```

### Question
At which place of the sorted list does the p95 of 200 times stand? And how do you get from "place 190" to the index in Python?

### Logic
1. If the list is empty, return `None`.
2. `sorted(times)` makes a new list. `times.sort()` would change the one of the caller.
3. The place is `math.ceil(p * n / 100)`. Python counts from 0, so subtract 1.
4. The slowest one is the last of the sorted list.

### Code
```py
def summary(times):
    if not times:
        return None
    ordered = sorted(times)
    def at(p):
        return ordered[math.ceil(p * len(ordered) / 100) - 1]
    return {"p50": at(50), "p95": at(95), "p99": at(99), "worst": ordered[-1]}
```
You cannot take the average of percentiles. If two servers have a p99 of 100 and 300, the p99 of both together is not 200. You need the times themselves, or counters that can be added up.

## Little and the pool
easy | 4 | Little's law, pool
kind: number
part: How many at the same time
answer: 24
unit: connections

A service gets 300 requests per second. Each one holds a connection to the database for 80 milliseconds. How many connections are busy on average?

### Question
How many requests arrive while one of them is still holding its connection?

### Logic
1. Little's law: requests per second times seconds per request.
2. 80 milliseconds are 0.08 seconds.
3. 300 times 0.08.

### Code
```py
print(300 * 0.080)
```
24 is the average, so a pool of 24 is too small. Requests do not arrive evenly, and there are always moments with more. A bit of room is needed, perhaps 35. Or you make the 80 milliseconds shorter, which helps everybody.

## The pool that runs dry
medium | 7 | pool, finally
kind: bug
part: How many at the same time

After a few hours the service hangs with `no free connection`. A restart helps, until the next day. In the log there are some errors from the database, spread over the hours. Click the line that is not reached when such an error happens, then repair the function.

```py given
class Pool:
    def __init__(self, size):
        self.free = [f"connection {n}" for n in range(1, size + 1)]
    def take(self):
        if not self.free:
            raise TimeoutError("no free connection")
        return self.free.pop()
    def give_back(self, connection):
        self.free.append(connection)
```
```py buggy
def positions(pool, query, user_id):
    connection = pool.take()
    rows = query(connection, user_id)
    pool.give_back(connection)  #!bug
    return rows
```
```py tests
def good(connection, user_id): return [("AAPL", 100 * user_id)]
def broken(connection, user_id): raise ConnectionError("the database restarts")
def attempt(query): result = [None]; exec("try: result[0] = positions(pool, query, 2)\nexcept Exception as e: result[0] = type(e).__name__"); return result[0]
pool = Pool(2)
[attempt(good), len(pool.free)] == [[("AAPL", 200)], 2]
[attempt(broken) for _ in range(5)] == ["ConnectionError"] * 5
len(pool.free) == 2
sorted(pool.free) == ["connection 1", "connection 2"]
attempt(good) == [("AAPL", 200)]
empty = Pool(0); pool = empty
[attempt(good), len(empty.free)] == ["TimeoutError", 0]
```

### Question
Follow the function when `query` raises an error. Which lines are still run?

### Logic
1. The error leaves the function at once. `give_back` is never called, and one connection is lost.
2. After as many errors as there are connections, the pool is empty for ever.
3. `try: ... finally: ...` runs the second part in both cases. The error still goes on to the caller.
4. `take` stays before the `try`. If it fails, there is nothing to give back.

### Code
```py
def positions(pool, query, user_id):
    connection = pool.take()
    try:
        return query(connection, user_id)
    finally:
        pool.give_back(connection)
```
With SQLAlchemy, `with Session(engine) as session:` does this for you. If somebody writes `session = Session(engine)` without `with`, look very closely at that function.

## Only in this copy
easy | 5 | stateless, workers
kind: match
part: More than one copy
labels: fine in memory | shared place

Four copies of the program run behind a load balancer. Where may each of these things be?

```pairs
the sessions of the people who are signed in => shared place | Otherwise Ben is signed in on one copy and unknown on the next.
the settings that were read from the environment at the start => fine in memory | They are the same in all four and never change while the program runs.
the counter of wrong passwords per account => shared place | In memory, everybody gets four times as many tries.
the open connections to the database => fine in memory | Every copy has a pool of its own. This cannot even be shared.
the list of exports that still have to be made => shared place | Another copy has to go on if this one is restarted.
a cache of prices for two seconds => fine in memory | The copies may differ for two seconds. That was decided when the time limit was chosen.
```

### Question
Two requests of the same person reach two different copies. Does something go wrong if they do not know the same?

### Logic
1. If the next request needs what this one has stored, it belongs in a shared place.
2. If it can be read again at any time, and may differ for a moment, memory is fine.
3. If it is a tool and not data, such as a connection, it belongs to the process.

### Code
Some load balancers can send the same person always to the same copy. That hides the trouble. When this copy is restarted, all of its people are signed out at the same moment.

## Too many hands on one door
medium | 4 | connections, workers
kind: number
part: More than one copy
answer: 3
unit: machines

A database allows 100 connections, and 10 of them must stay free for the administrators. Each machine runs 4 workers, and the pool of each worker can grow to 7 connections. How many machines can you run at most, so that the database never refuses anybody?

### Question
How many connections does one machine open on the worst day? How often does this fit into what is left?

### Logic
1. 100 minus 10 are 90 connections.
2. One machine: 4 workers with 7 each are 28.
3. 90 divided by 28 is 3.2, so 3 whole machines.

### Code
```py
print((100 - 10) // (4 * 7))
```
A fourth machine, added on a busy day to help, would bring the errors. This is why there are programs such as PgBouncer that stand in front of a database and share a few real connections among many workers.

## Which reads may be late
easy | 4 | replica
kind: choice
part: A second database for reading

The desk gets a read copy that is up to a few seconds behind. Which requests may read from it? Pick every one that is right.

```choices
+ the chart of the last twelve months | Three seconds at the end of a year cannot be seen.
+ the monthly report for the accountant | It is about the past, and it is a lot of work. This is what a copy is for.
- the check whether there is enough cash for an order | An old number would let the same money be spent twice.
- the list of orders, directly after sending one | The new order would be missing, and somebody sends it again.
- the check whether the account was switched off | Somebody who was locked out would stay in for a few seconds longer.
```

### Question
For each one: what happens if the answer is five seconds old?

### Logic
1. If a decision depends on it, it needs the main database.
2. If the person has just changed it, they notice every delay.
3. Everything about the past can wait.

### Code
The delay is small on normal days. During a big import or a heavy report it can grow to minutes. So measure it, and stop using a copy that is too far behind.

## Send it to the right one
hard | 13 | replica, read your own writes
part: A second database for reading

Write the class `Router`. It decides which database a request uses. `copies` is a dictionary with the name of each copy and how many seconds it is behind.

- `for_write(user_id, now)` returns `"main"`
- `for_read(user_id, now)` returns `"main"` if this user has written less than 5 seconds ago
- otherwise it returns the copies in turn: first, second, first and so on, in the order of the dictionary
- a copy that is more than 5 seconds behind is left out. If no copy is good enough, the answer is `"main"`
- `copies` can change while the program runs

```py starter
class Router:
    def __init__(self, copies):
        self.copies = copies

    def for_write(self, user_id, now):
        return "main"

    def for_read(self, user_id, now):
        return list(self.copies)[0]
```
```py tests
copies = {"copy-1": 0.2, "copy-2": 1.0}
router = Router(copies)
[router.for_read(3, 100) for _ in range(4)] == ["copy-1", "copy-2", "copy-1", "copy-2"]
router.for_write(2, 100) == "main"
[router.for_read(2, 100), router.for_read(2, 104.9)] == ["main", "main"]
router.for_read(3, 104) in copies
router.for_read(2, 105) in copies
_ = [router.for_write(2, 200), router.for_write(2, 204)]
router.for_read(2, 207) == "main"
copies["copy-1"] = 60
[router.for_read(3, 300) for _ in range(3)] == ["copy-2"] * 3
copies["copy-2"] = 5
router.for_read(3, 301) == "copy-2"
copies["copy-2"] = 5.1
router.for_read(3, 302) == "main"
Router({}).for_read(3, 1) == "main"
copies.update({"copy-1": 0, "copy-2": 0})
sorted(router.for_read(3, 400 + n) for n in range(6)) == ["copy-1"] * 3 + ["copy-2"] * 3
```

### Question
What does the router have to remember about each user? And what about the turns, if the number of good copies can change at any time?

### Logic
1. A dictionary `last_write`: the user leads to the time of the last write. `for_write` updates it.
2. In `for_read`, look there first: `now - self.last_write.get(user_id, float("-inf")) < 5`.
3. Make the list of good copies anew on each call: those with at most 5 seconds of delay.
4. If the list is empty, answer `"main"`.
5. For the turns, count the reads and take `good[count % len(good)]`. The rest of the division fits whatever the length is.

### Code
```py
class Router:
    def __init__(self, copies):
        self.copies = copies
        self.last_write = {}
        self.turn = 0

    def for_write(self, user_id, now):
        self.last_write[user_id] = now
        return "main"

    def for_read(self, user_id, now):
        if now - self.last_write.get(user_id, float("-inf")) < 5:
            return "main"
        good = [name for name, behind in self.copies.items() if behind <= 5]
        if not good:
            return "main"
        name = good[self.turn % len(good)]
        self.turn += 1
        return name
```
`last_write` lives in the memory of one copy of the program. With several workers it needs a shared place, or it travels with the person, for example as a short-lived cookie with the time of the last write.

## At most three in the house
hard | 11 | load shedding, 503
part: Say no in time

The endpoint `/dashboard` is a lot of work. Write the dependency `gate`, so that at most `LIMIT` requests are inside at the same time.

- one more gets a 503 at once, with the header `Retry-After: 2`
- when a request is finished, its place is free again, also after an error in the endpoint
- `/health` has no limit

`gate` is a dependency with `yield`: what stands before the `yield` runs before the endpoint, what stands after it runs at the end.

```py given
import asyncio
from fastapi import Depends, FastAPI, HTTPException
LIMIT, BUSY = 3, {"now": 0, "most": 0}
async def heavy_work(broken):
    BUSY["now"] += 1; BUSY["most"] = max(BUSY["most"], BUSY["now"])      # only for the tests
    await asyncio.sleep(1)
    BUSY["now"] -= 1
    if broken: raise HTTPException(500, "no prices")
    return "dashboard"
```
```py starter
async def gate():
    yield

app = FastAPI()

@app.get("/dashboard", dependencies=[Depends(gate)])
async def dashboard(broken: bool = False):
    return await heavy_work(broken)

@app.get("/health")
async def health():
    return "ok"
```
```py tests
import httpx
async def together(*paths):
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://desk.example") as client: return await asyncio.gather(*[client.get(p) for p in paths])
def codes(*paths): return sorted(a.status_code for a in asyncio.run(together(*paths)))
codes("/dashboard") == [200]
codes(*["/dashboard"] * 3) == [200, 200, 200]
codes(*["/dashboard"] * 8) == [200, 200, 200, 503, 503, 503, 503, 503]
BUSY["most"] == 3
[a.headers.get("retry-after") for a in asyncio.run(together(*["/dashboard"] * 4)) if a.status_code == 503] == ["2"]
codes(*["/dashboard?broken=true"] * 3) == [500, 500, 500]
codes(*["/dashboard"] * 3) == [200, 200, 200]
codes(*["/dashboard"] * 3, *["/health"] * 5) == [200] * 8
```

### Question
What do you count, when does the number go up, and which two ways out does a request have, so that it always goes down again?

### Logic
1. A counter outside the function. A dictionary such as `INSIDE = {"now": 0}` can be changed without the word `global`.
2. Before the `yield`: if the counter has reached `LIMIT`, raise `HTTPException(503, ..., headers={"Retry-After": "2"})`. This request was never inside, so it does not count.
3. Otherwise add 1.
4. `try: yield` and `finally:` subtract 1. The `finally` also runs after an error.

### Code
```py
INSIDE = {"now": 0}

async def gate():
    if INSIDE["now"] >= LIMIT:
        raise HTTPException(503, "Too much to do at the moment", headers={"Retry-After": "2"})
    INSIDE["now"] += 1
    try:
        yield
    finally:
        INSIDE["now"] -= 1

app = FastAPI()

@app.get("/dashboard", dependencies=[Depends(gate)])
async def dashboard(broken: bool = False):
    return await heavy_work(broken)

@app.get("/health")
async def health():
    return "ok"
```
Without the `finally`, every error takes a place away for ever. After three of them the dashboard answers 503 until somebody restarts the server, and the machine is bored. A limit that leaks is worse than none.

## A longer line
medium | 4 | queue, load shedding
kind: choice
part: Say no in time

On busy days the service answers "too busy" with a 503. A colleague proposes: "Let us keep up to 10,000 requests waiting instead of 20. Then nobody is refused." The service can do 50 per second, and people give up after two seconds. What happens on the next busy day?

```choices
+ Nearly all answers come too late, and nobody is helped | With 10,000 waiting, the last one waits for 200 seconds. The server works for people who have left.
- More requests are answered in time, because none is refused | It still does 50 per second. The line does not make it quicker.
- The service gets quicker, because it always has something to do | It had enough to do already. It was full.
- Nothing changes, the browser waits as long as it takes | People press reload after two seconds. Then each of them stands in the line twice.
```

### Question
How long does somebody wait who stands at the end of the line? How long are they willing to wait?

### Logic
1. 10,000 waiting requests at 50 per second are 200 seconds.
2. After two seconds the person is gone, but the request stays in the line.
3. So at most `50 × 2 = 100` waiting requests make sense at all.

### Code
A queue is good for a short peak that is over in a second. If there is more work than the service can do for minutes, there are only two real answers: do less per request, or refuse some of them.
