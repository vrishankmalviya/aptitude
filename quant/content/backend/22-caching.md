---
title: Remember an answer
about: What may be old, keys per user, throwing away after a change, and answers without a body
minutes: 30
---

The list of symbols is asked for 50 times a second and changes once a day. To work it out anew each time is a waste. A **cache** keeps the answer for a while. It is the quickest way to make a service ten times faster, and also the quickest way to show wrong numbers or the portfolio of another person. In this module you build a small cache, and you learn the four mistakes that everybody makes with it once.

| Word | In plain words |
|---|---|
| cache | a place with copies of answers that were worked out before |
| hit, miss | the answer was there, or it had to be worked out |
| time to live | how long a copy may be used. Short: TTL |
| to invalidate | to throw a copy away because the original has changed |
| stampede | a copy ends, and hundreds of requests work it out anew at the same moment |
| `ETag` | a header with the mark of a version of an answer |

## What may be old

The first question is not technical: **how old may this number be, before somebody gets hurt?** The names of the symbols may be from yesterday. A price on an overview may be a few seconds old. The cash that decides about an order may not be old at all, so it is never cached.

If you have the answer in seconds, the rest is short. A cache is a dictionary that also remembers until when a value is good:

```py given
import asyncio, hashlib, json, sqlite3
from typing import Annotated
from fastapi import FastAPI, Header, Response
from fastapi.testclient import TestClient

class Cache:
    def __init__(self, ttl, clock):
        self.ttl, self.clock, self.data = ttl, clock, {}

    def get(self, key, load):
        value, good_until = self.data.get(key, (None, 0))
        if self.clock() < good_until:
            return value
        value = load()
        self.data[key] = (value, self.clock() + self.ttl)
        return value

    def forget(self, key):
        self.data.pop(key, None)
```

```py run
now = 100
cache = Cache(ttl=30, clock=lambda: now)

def load_prices():
    print("   asks the database")
    return {"AAPL": "187.25"}

for now in [100, 110, 129, 130]:
    print(now, cache.get("prices", load_prices))
```
```out
   asks the database
100 {'AAPL': '187.25'}
110 {'AAPL': '187.25'}
129 {'AAPL': '187.25'}
   asks the database
130 {'AAPL': '187.25'}
```

- `load` is a function. It is only called on a miss.
- At second 100 the value is stored with "good until 130". At 110 and 129 it is a hit. At 130 the time is over, so it is loaded again.
- The clock comes from outside. In a test you set it, in real life it is `time.monotonic`.

What the browser sees can now be up to 30 seconds old, and that was your decision. Write the number next to the reason, or nobody will dare to change it later.

Python has something that looks the same: `@functools.lru_cache`. It has **no time limit**. A price that was read once stays until the program ends. It is made for calculations whose result never changes, not for data.

And a cache can grow without end. If the key holds something that people can choose, such as a search text, set a limit for the number of entries.

## The key says whose it is

The key must name **everything** that the answer depends on. Look at what happens if one thing is missing:

```py run
POSITIONS = {2: {"AAPL": 100}, 3: {"GLD": 50}}
cache = Cache(ttl=30, clock=lambda: 0)

def positions_of(user_id):
    return cache.get("positions", lambda: POSITIONS[user_id])

print("Ben: ", positions_of(2))
print("Asha:", positions_of(3))
```
```out
Ben:  {'AAPL': 100}
Asha: {'AAPL': 100}
```

Asha sees what Ben holds. There is no error, no line in the log, and with one test user it can never be seen. With the user in the key it is right:

```py run
POSITIONS = {2: {"AAPL": 100}, 3: {"GLD": 50}}
cache = Cache(ttl=30, clock=lambda: 0)

def positions_of(user_id):
    return cache.get(("positions", user_id), lambda: POSITIONS[user_id])

print("Ben: ", positions_of(2))
print("Asha:", positions_of(3))
print(list(cache.data))
```
```out
Ben:  {'AAPL': 100}
Asha: {'GLD': 50}
[('positions', 2), ('positions', 3)]
```

A tuple is a good key. Go through the function that loads and look at each value it uses: the user, the filter, the page, the language, the version of your program. All of them belong into the key.

The opposite mistake is a key that is too exact. With the current time in it, every request has a new key, there is never a hit, and the memory fills up. So round it: the day, or the minute.

If an answer mixes shared and personal parts, cut it in two. The prices are the same for everybody and are cached once. The positions are small and are read fresh.

## After a change

Ben cancels an order, and the list still shows it for 30 seconds. So whoever changes something also throws the copy away:

```py run
db = sqlite3.connect(":memory:")
db.executescript("CREATE TABLE prices (symbol TEXT PRIMARY KEY, price TEXT); INSERT INTO prices VALUES ('AAPL', '187.25');")
cache = Cache(ttl=30, clock=lambda: 0)

def read_price(symbol):
    return cache.get(symbol, lambda: db.execute("SELECT price FROM prices WHERE symbol = ?", (symbol,)).fetchone()[0])

def change_price(symbol, price):
    with db:
        db.execute("UPDATE prices SET price = ? WHERE symbol = ?", (price, symbol))
    cache.forget(symbol)

print(read_price("AAPL"))
change_price("AAPL", "190.00")
print(read_price("AAPL"))
```
```out
187.25
190.00
```

- First the `commit`, **then** `forget`. The other way round there is a gap: the copy is gone, somebody reads the old price from the database and stores it again, and then your change arrives. The old price stays for the whole 30 seconds.
- Throw the copy away and do not write the new value into it. If two changes come at the same time, the older one could be written last. The next reader gets the right value anyway.
- The time limit stays as a safety net. One day somebody will change the table by hand, and nobody will call `forget`.

There is one more trap. A dictionary in Python lives in **one** process. If four copies of your program are running, there are four caches, and `forget` reaches only one of them. Then you have two choices: a time limit so short that it does not matter, or one cache that all of them share, a small server such as Redis or Valkey. There the keys are texts, for example `positions:user:2`, and the time limit is a part of the command that stores the value.

## A hundred misses at once

The dashboard takes two seconds to work out and is asked for 50 times a second. It is in the cache, so all is well, until the time is over. Then 50 requests per second find nothing, and each one starts the same work. After two seconds there are a hundred of them. This is a **stampede**, and it often looks like this: every ten minutes the database is at 100 percent for a moment.

```py run
loads = 0

async def load_dashboard():
    global loads
    loads += 1
    await asyncio.sleep(2)
    return "dashboard"

data = {}

async def careless(key):
    if key not in data:
        data[key] = await load_dashboard()
    return data[key]

async def everybody(ask):
    await asyncio.gather(*[ask("home") for _ in range(100)])

asyncio.run(everybody(careless))
print("without a lock:", loads, "times")

data, locks, loads = {}, {}, 0

async def careful(key):
    if key not in data:
        async with locks.setdefault(key, asyncio.Lock()):
            if key not in data:
                data[key] = await load_dashboard()
    return data[key]

asyncio.run(everybody(careful))
print("with a lock:   ", loads, "time")
```
```out
without a lock: 100 times
with a lock:    1 time
```

- `locks` has one lock per key. The first one gets it and does the work. The others wait for the same lock.
- When they get it, the value is there. That is why the question `if key not in data` is asked **again** inside. Without the second question, each of the hundred would load it, one after the other.
- One lock per key and not one for all. Whoever wants the dashboard must not wait for a slow report.

Two more habits help. Give each copy a slightly different time, for example 30 seconds plus something random between 0 and 5, so that not all of them end in the same moment. And for things that everybody needs, let a background job renew the copy **before** it ends. Then nobody ever waits.

## Do not send it again

The browser has a cache as well. You tell it with the header `Cache-Control` what it may keep:

| Value | Meaning |
|---|---|
| `no-store` | keep nothing. For cash, positions, anything secret |
| `no-cache` | you may keep it, but ask me each time whether it is still good |
| `private, max-age=60` | only the browser of this person may keep it, for 60 seconds |
| `public, max-age=86400` | also servers in between may keep it for a day. For files that are the same for all |

`no-cache` needs an answer to "is it still good?". For this there is the `ETag`: a short mark of the content. The browser sends it back in `If-None-Match`. If nothing has changed, the answer is **304 Not Modified**, without a body:

```py run
app = FastAPI()
SYMBOLS = [{"symbol": f"SYM{n}", "sector": "tech"} for n in range(2000)]

@app.get("/symbols")
def symbols(if_none_match: Annotated[str | None, Header()] = None):
    body = json.dumps(SYMBOLS).encode()
    headers = {"ETag": f'"{hashlib.sha256(body).hexdigest()[:16]}"', "Cache-Control": "no-cache"}
    if if_none_match == headers["ETag"]:
        return Response(status_code=304, headers=headers)
    return Response(body, media_type="application/json", headers=headers)

page = TestClient(app)
first = page.get("/symbols")
print(first.status_code, len(first.content), "bytes", first.headers["etag"])
again = page.get("/symbols", headers={"If-None-Match": first.headers["etag"]})
print(again.status_code, len(again.content), "bytes")
SYMBOLS[0]["sector"] = "energy"
changed = page.get("/symbols", headers={"If-None-Match": first.headers["etag"]})
print(changed.status_code, len(changed.content), "bytes", changed.headers["etag"])
```
```out
200 80890 bytes "0b1b96f3b8282a8c"
304 0 bytes
200 80892 bytes "104e44f84c161bd9"
```

- The mark is a hash of the body. If one letter changes, the mark is another one.
- The browser does all this by itself. Your JavaScript sees a normal 200 with the data from its own cache.
- This saves the **way**, not the **work**. The server still built the whole list to work out the hash. If the row has a version number or a time of its last change, take that as the mark, and you do not have to load the list at all.

You know `ETag` with `If-Match` from the module about two people at the same moment. There it means "change it only if it is still this version". `If-None-Match` means "send it only if it is not this version any more".

**In an interview** a well known saying helps: there are two hard things in programming, naming things and throwing away old copies at the right time. Asked for a cache, say four things: how old the data may be, what is in the key, who throws it away after a change, and what happens when it is empty and everybody comes at once.

# Practice

## How old may it be
easy | 4 | cache, time to live
kind: match
part: What may be old
labels: never cached | a few seconds | a day

The page of the desk shows all of this. How old may each answer be?

```pairs
the names and sectors of all symbols => a day | They change rarely, and an old sector hurts nobody.
the cash that is checked before an order is accepted => never cached | An old number lets somebody spend the same money twice.
the prices on the overview page => a few seconds | People watch them, but nobody trades on this number without a fresh one.
whether a user is still allowed to sign in => never cached | Somebody who was switched off must be out at once.
the list of holidays of an exchange => a day | It is known a year ahead.
the most traded symbols of the last hour => a few seconds | It moves slowly, and it is a lot of work to count.
```

### Question
Imagine that the shown value is wrong for this long. What is the worst thing that can happen, and to whom?

### Logic
1. If money or access depends on it, it must be fresh.
2. If people only look at it, a few seconds do no harm and save most of the work.
3. If it changes once a day or less, a day is fine.

### Code
Some systems do cache rights for a few seconds. That can be the right choice, if somebody has decided it and knows that a switched off person stays in for that long.

## A cache with a clock
medium | 9 | cache, time to live, limit
part: What may be old

Write the class `Cache`. `get(key, load)` gives the stored value if it is younger than `ttl` seconds. Otherwise it calls `load()`, stores the result and returns it.

- a value that was stored at second 100 with `ttl=30` is good until 129, and not at 130 any more
- `None` is a value like any other: if `load` gives `None`, it is stored as well
- at most `size` entries are kept. If a new key would be one too many, the entry that was stored first is removed
- if `load` raises an error, nothing is stored

```py starter
class Cache:
    def __init__(self, ttl, size, clock):
        self.ttl, self.size, self.clock = ttl, size, clock
        self.data = {}

    def get(self, key, load):
        if not self.data.get(key):
            self.data[key] = load()
        return self.data[key]
```
```py tests
class Source:
    def __init__(self): self.now, self.calls = 100, []
    def value(self, name, result="x"): return lambda: (self.calls.append(name), result)[1]
def count(work): before = len(s.calls); work(); return len(s.calls) - before
s = Source(); cache = Cache(ttl=30, size=3, clock=lambda: s.now)
cache.get("a", s.value("a", 1)) == 1
s.now = 129
count(lambda: cache.get("a", s.value("a", 2))) == 0
s.now = 130
cache.get("a", s.value("a", 3)) == 3
cache.get("none", s.value("none", None)) == None
count(lambda: cache.get("none", s.value("none", None))) == 0
def broken(): raise ConnectionError("no database")
def attempt(work): result = ["no error"]; exec("try: work()\nexcept ConnectionError: result[0] = 'error'"); return result[0]
attempt(lambda: cache.get("b", broken)) == "error"
cache.get("b", s.value("b", 5)) == 5
count(lambda: cache.get("c", s.value("c"))) == 1
len(cache.data) == 3
[count(lambda: cache.get(k, s.value(k))) for k in ["none", "b", "c"]] == [0, 0, 0]
count(lambda: cache.get("a", s.value("a"))) == 1
s2 = Source(); small = Cache(ttl=10, size=1, clock=lambda: s2.now)
[small.get("a", s2.value("a", 1)), small.get("b", s2.value("b", 2)), small.get("b", s2.value("b", 3))] == [1, 2, 2]
```

### Question
What do you have to store besides the value? How do you tell "nothing stored" from "`None` stored"?

### Logic
1. Store a pair: the value and the second until which it is good.
2. `entry = self.data.get(key)`. The entry is `None` only if the key is missing. A stored `None` is a pair such as `(None, 130)`.
3. It is a hit if `self.clock() < good_until`.
4. On a miss, call `load()` first. If it fails, the error goes on, and nothing below it runs.
5. Remove the old entry of this key, then make room: a dictionary keeps the order in which keys were added, so `next(iter(self.data))` is the oldest.

### Code
```py
class Cache:
    def __init__(self, ttl, size, clock):
        self.ttl, self.size, self.clock = ttl, size, clock
        self.data = {}

    def get(self, key, load):
        entry = self.data.get(key)
        if entry is not None and self.clock() < entry[1]:
            return entry[0]
        value = load()
        self.data.pop(key, None)
        if len(self.data) >= self.size:
            del self.data[next(iter(self.data))]
        self.data[key] = (value, self.clock() + self.ttl)
        return value
```
Without storing `None`, a symbol that does not exist is looked up in the database again and again. People who type wrong symbols are a common reason for load that nobody can explain.

## The report of somebody else
medium | 6 | cache key, data per user
kind: bug
part: The key says whose it is

Since yesterday the reports are cached. This morning Asha saw a report with trades that are not Asha's. Click the line that causes it, then repair it.

```py given
CACHE = {}
TRADES = [{"user_id": 2, "day": "2026-03-10", "symbol": "AAPL"}, {"user_id": 3, "day": "2026-03-10", "symbol": "GLD"},
          {"user_id": 2, "day": "2026-03-11", "symbol": "NVDA"}, {"user_id": 3, "day": "2026-03-11", "symbol": "SPY"}]
LOADS = []
def load_report(user_id, day, newest_first):
    LOADS.append(user_id)
    symbols = [t["symbol"] for t in TRADES if t["user_id"] == user_id and t["day"] <= day]
    return symbols[::-1] if newest_first else symbols
```
```py buggy
def report(user_id, day, newest_first=False):
    key = ("report", day)  #!bug
    if key not in CACHE:
        CACHE[key] = load_report(user_id, day, newest_first)
    return CACHE[key]
```
```py tests
report(2, "2026-03-11") == ["AAPL", "NVDA"]
report(3, "2026-03-11") == ["GLD", "SPY"]
report(2, "2026-03-11", newest_first=True) == ["NVDA", "AAPL"]
report(2, "2026-03-10") == ["AAPL"]
report(3, "2026-03-10") == ["GLD"]
before = len(LOADS)
[report(2, "2026-03-11"), report(3, "2026-03-11"), report(2, "2026-03-11", True)] == [["AAPL", "NVDA"], ["GLD", "SPY"], ["NVDA", "AAPL"]]
len(LOADS) == before
```

### Question
On which values does the result of `load_report` depend? Which of them does the key know?

### Logic
1. The function that loads gets three values: the user, the day and the order.
2. The key holds only one of them. So whoever asks first decides what all others see on this day.
3. Put all three into the tuple.

### Code
```py
def report(user_id, day, newest_first=False):
    key = ("report", user_id, day, newest_first)
    if key not in CACHE:
        CACHE[key] = load_report(user_id, day, newest_first)
    return CACHE[key]
```
A test for this needs two users who ask one after the other. Write one for every cached answer that belongs to a person.

## Never a hit
easy | 4 | cache key
kind: choice
part: The key says whose it is

The prices are cached with this line. The counter shows 40,000 misses and not one hit, and the memory of the server grows all day.

```py
key = ("prices", symbol, datetime.now())
```

What is the reason?

```choices
+ Every request has a key of its own | The time changes with every call, so nothing is ever found again, and all the entries stay.
- A tuple cannot be the key of a dictionary | It can, as long as nothing in it can be changed. A time is fine too.
- The cache needs the user in the key as well | Prices are the same for everybody. The user would make even more entries.
- `datetime.now()` is too slow for a cache | It takes less than a microsecond. The trouble is its result.
```

### Question
Two requests come one millisecond apart. Which keys do they make?

### Logic
1. A hit needs exactly the same key as before.
2. The time is different in every request.
3. So each value is stored and never read again.

### Code
If the time matters, round it: `now.replace(second=0, microsecond=0)` gives one key per minute. Here it does not belong into the key at all, because the time limit does this work.

## First this, then that
medium | 8 | invalidate, commit
kind: bug
part: After a change

Now and then an old limit stays visible, although it was changed. The tests let somebody read at the worst moment, directly before the `commit`. Click the line that makes this possible, then repair the function. It must not write a value into the cache by itself, and the copies of other symbols stay.

```py given
CACHE = {}
class Database:
    """Others see a change only after the commit. The tests can let somebody read right before it."""
    def __init__(self, **limits):
        self.saved, self.changed, self.before_commit = limits, {}, lambda: None
    def read(self, symbol):
        return self.saved[symbol]
    def update(self, symbol, shares):
        if shares < 0:
            raise ValueError("a limit cannot be below zero")
        self.changed[symbol] = shares
    def commit(self):
        self.before_commit()
        self.saved.update(self.changed)
        self.changed = {}
def read_limit(db, symbol):
    if symbol not in CACHE:
        CACHE[symbol] = db.read(symbol)
    return CACHE[symbol]
```
```py buggy
def change_limit(db, symbol, shares):
    CACHE.pop(symbol, None)  #!bug
    db.update(symbol, shares)
    db.commit()
```
```py tests
db = Database(AAPL=500, GLD=80)
[read_limit(db, "AAPL"), read_limit(db, "GLD")] == [500, 80]
_ = change_limit(db, "AAPL", 400)
CACHE == {"GLD": 80}
read_limit(db, "AAPL") == 400
db.before_commit = lambda: read_limit(db, "AAPL")
_ = change_limit(db, "AAPL", 300)
read_limit(db, "AAPL") == 300
def attempt(shares): result = ["done"]; exec("try: change_limit(db, 'GLD', shares)\nexcept ValueError: result[0] = 'refused'"); return result[0]
[attempt(-1), read_limit(db, "GLD")] == ["refused", 80]
```

### Question
Between which two lines can somebody read? What do they find in the cache, and what in the database?

### Logic
1. After the `pop` the cache is empty. The new limit is not committed yet.
2. Somebody reads now: a miss. They get the old limit from the database and put it into the cache.
3. Then the `commit` comes, and nobody throws the old copy away.
4. So the `pop` has to stand after the `commit`.

### Code
```py
def change_limit(db, symbol, shares):
    db.update(symbol, shares)
    db.commit()
    CACHE.pop(symbol, None)
```
A very small gap is still there: somebody may have read the old value before the `commit` and store it after the `pop`. That is rare, and the time limit of the entry ends it. This is one reason why a cache without a time limit is a bad idea.

## Right on every second reload
medium | 4 | several servers, invalidate
kind: choice
part: After a change

The service runs as four processes behind one address. Each has its cache in a dictionary, for ten minutes. Ben changes an alert and reloads the page several times. Sometimes the new price is there, sometimes the old one. Why?

```choices
+ Only one process has thrown its copy away | The change was handled by one of the four. The other three still have their old copies, and each reload can meet another one.
- The database needs ten minutes to store the change | It was stored with the `commit`. All four processes would find it there, if they asked.
- The browser mixes up the old and the new answer | Then a reload would always show the same. The answers really come from different processes.
- The key of the cache lacks the number of the user | Then Ben would see the alerts of other people, not an old one of Ben's.
```

### Question
Where does a dictionary live? How many of them are there?

### Logic
1. Each process has a memory of its own.
2. `forget` runs in the process that handled the change.
3. The others learn nothing of it, until their time limit is over.

### Code
Two ways out: one cache that all of them share, or a time limit of a few seconds. It is the same trouble as with sessions in a dictionary. Whatever is kept in the memory of a process exists once per process.

## The minute when it ends
easy | 4 | stampede
kind: number
part: A hundred misses at once
answer: 120
unit: calculations

A report is asked for 40 times per second. To work it out takes 3 seconds. The copy in the cache has just ended, and nobody has thought of a lock. How many calculations of the same report have been started when the first one is finished?

### Question
How long is the cache empty? How many requests arrive in this time?

### Logic
1. The first request begins to work it out. For 3 seconds there is nothing in the cache.
2. Every request in this time is a miss and starts the work too.
3. 40 per second, for 3 seconds.

### Code
```py
print(40 * 3)
```
And that is the good case. 120 of them at once make the database slower, so the first one needs perhaps 10 seconds, and then it is 400. With a lock it is one.

## One works, the others wait
hard | 13 | asyncio, Lock, stampede
part: A hundred misses at once

Finish the class. `await cache.get(key, load)` gives the stored value, or gets it with `await load(key)` and stores it.

- if many ask for the same key at the same time, `load` runs once, and all get the result
- different keys do not wait for each other
- an error from `load` is not stored: it goes to the caller, and a later call tries again
- `None` is a value like any other and is stored too

```py given
import asyncio
```
```py starter
class Cache:
    def __init__(self):
        self.data = {}

    async def get(self, key, load):
        if not self.data.get(key):
            self.data[key] = await load(key)
        return self.data[key]
```
```py tests
class Source:
    def __init__(self): self.calls, self.running, self.most, self.broken = [], 0, 0, set()
    async def load(self, key):
        self.calls.append(key); self.running += 1; self.most = max(self.most, self.running)
        await asyncio.sleep(1); self.running -= 1
        if key in self.broken: raise ConnectionError(key)
        return None if key == "nothing" else key.upper()
async def story():
    s, cache, seen = Source(), Cache(), {}
    async def ask(*keys): return [type(r).__name__ if isinstance(r, Exception) else r for r in await asyncio.gather(*[cache.get(k, s.load) for k in keys], return_exceptions=True)]
    seen["same"] = (await ask(*["home"] * 50), len(s.calls)); seen["later"] = (await ask("home"), len(s.calls))
    s.most = 0; seen["different"] = (await ask("a", "b", "c"), s.most)
    seen["nothing"] = (await ask("nothing"), await ask("nothing"), s.calls.count("nothing"))
    s.broken = {"x"}; seen["error"] = await ask("x"); s.broken = set(); seen["repaired"] = await ask("x")
    return seen
seen = asyncio.run(story())
seen["same"] == (["HOME"] * 50, 1)
seen["later"] == (["HOME"], 1)
seen["different"] == (["A", "B", "C"], 3)
seen["nothing"] == ([None], [None], 1)
seen["error"] == ["ConnectionError"]
seen["repaired"] == ["X"]
```

### Question
Two of them arrive one after the other, while nothing is stored yet. What should the second one wait for, and what does it have to check when the waiting is over?

### Logic
1. Keep a second dictionary for locks: `self.locks.setdefault(key, asyncio.Lock())` gives the lock of this key and makes it if needed.
2. Look first without the lock: `if key in self.data`. This is the quick way for all hits. `in` also finds a stored `None`.
3. On a miss: `async with lock`, and look **once more**. Somebody may have stored it while you were waiting.
4. Only then `await load(key)` and store. If it raises an error, the `async with` opens the lock, nothing is stored, and the error goes on.

### Code
```py
class Cache:
    def __init__(self):
        self.data = {}
        self.locks = {}

    async def get(self, key, load):
        if key in self.data:
            return self.data[key]
        async with self.locks.setdefault(key, asyncio.Lock()):
            if key not in self.data:
                self.data[key] = await load(key)
        return self.data[key]
```
With one lock for all keys the first test passes as well, but then `a`, `b` and `c` wait in one line, and one slow report stops the whole site. With four processes, the lock works per process: four calculations instead of one. That is nearly always good enough.

## Nothing new
medium | 9 | ETag, 304
part: Do not send it again

`GET /signals` loads the signals and sends them, every time. `VERSION` grows with every change of the signals, so it is a good mark. Change the endpoint:

- each answer has the headers `ETag: "v<VERSION>"` (with the quotes) and `Cache-Control: private, no-cache`
- if the mark in `If-None-Match` is the current one, the answer is a 304 without a body, and `load_signals` is **not** called
- `If-None-Match` may hold several marks, separated by commas

```py given
from typing import Annotated
from fastapi import FastAPI, Header, Response
VERSION, LOADS = {"signals": 7}, []
def load_signals():
    LOADS.append(1)                # a big query
    return [{"symbol": "AAPL", "rule": "breakout"}]
app = FastAPI()
```
```py starter
@app.get("/signals")
def signals():
    return load_signals()
```
```py tests
from fastapi.testclient import TestClient
page = TestClient(app)
def ask(mark=None): return page.get("/signals", headers={"If-None-Match": mark} if mark else {})
first = ask()
[first.status_code, first.json(), first.headers.get("etag"), first.headers.get("cache-control")] == [200, [{"symbol": "AAPL", "rule": "breakout"}], '"v7"', "private, no-cache"]
again = ask('"v7"')
[again.status_code, again.content, again.headers.get("etag"), again.headers.get("cache-control")] == [304, b"", '"v7"', "private, no-cache"]
len(LOADS) == 1
[ask('"v5", "v7"').status_code, ask('"v6"').status_code, ask('"v70"').status_code] == [304, 200, 200]
VERSION["signals"] = 8
[ask('"v7"').status_code, ask('"v7"').headers.get("etag"), ask('"v8"').status_code] == [200, '"v8"', 304]
```

### Question
What do you need to answer "is it still good?", and what do you not need? In which order do you have to work, so that the big query is skipped?

### Logic
1. Work out the mark from `VERSION` first: `f'"v{VERSION["signals"]}"'`.
2. Get the header with `if_none_match: Annotated[str | None, Header()] = None`.
3. Split it at the commas and take away the blanks. Compare whole marks: `"v7"` is a part of the text `"v70"` if you leave out the quotes.
4. If the mark is in the list, return `Response(status_code=304, headers=...)`.
5. Otherwise set the same headers on the normal answer, and only now call `load_signals`.

### Code
```py
@app.get("/signals")
def signals(response: Response, if_none_match: Annotated[str | None, Header()] = None):
    headers = {"ETag": f'"v{VERSION["signals"]}"', "Cache-Control": "private, no-cache"}
    if headers["ETag"] in [mark.strip() for mark in (if_none_match or "").split(",")]:
        return Response(status_code=304, headers=headers)
    response.headers.update(headers)
    return load_signals()
```
If the answer depends on the user, the mark must do so too. Otherwise two people share one browser, and the second one gets a 304 for the signals of the first.

## What may the browser keep
easy | 4 | Cache-Control
kind: match
part: Do not send it again
labels: no-store | no-cache | public, max-age

Which value of `Cache-Control` fits each answer?

```pairs
the positions and the cash of a person => no-store | Nothing of it should stay on the disk of a computer that others use too.
the logo of the site, which has a new address after every change => public, max-age | Everybody gets the same file, so anybody in between may keep it for long.
a long list of symbols that must always be up to date => no-cache | The browser keeps it and asks each time. Mostly it hears 304.
the answer of the login => no-store | It can hold a token. This must not be kept anywhere.
the JavaScript file `app.3f9a1c.js` => public, max-age | The mark in the name changes with the content, so an old copy can never be wrong.
```

### Question
May the browser keep it at all? And if so, may it use the copy without asking?

### Logic
1. Secret or personal: keep nothing.
2. The same for all, and never changed under the same address: keep it for long and do not ask.
3. In between: keep it, but ask each time.

### Code
The names mislead many people. `no-cache` does **not** forbid the copy, it only demands the question. If nothing at all may be kept, it has to be `no-store`.
