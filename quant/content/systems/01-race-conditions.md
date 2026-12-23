---
title: Race conditions
about: When the result depends on who comes first, and how to make every order happen on purpose
minutes: 45
tables: accounts
---
A race is a mistake that depends on timing. The code is right most of the time, all tests are green, and once a month a number is wrong. Trying again does not help. What helps is to know the few shapes in which races come, and two tools that make them visible.

## Look, then act

```py run
import asyncio

cash = 100

async def buy(name, amount):
    global cash
    if cash >= amount:                       # look
        await asyncio.sleep(0)               # ask the exchange. Meanwhile others run
        cash -= amount                       # act
        print(name, "bought, cash is now", cash)

async def main():
    await asyncio.gather(buy("A", 80), buy("B", 70))

asyncio.run(main())
```
```out
A bought, cash is now 20
B bought, cash is now -50
```

Each purchase was allowed when it looked. But between the look and the act, the other one looked too. Both decisions were right, and together they are wrong.

## Three shapes

Nearly every race is one of these, or a mixture:

1. **Look, then act.** The answer is out of date by the time you use it.
2. **Read, change, write back.** Two do it at once, and one of the changes is lost.
3. **Half finished.** Somebody reads while you have changed the first of two values that belong together.

Two threads are not even needed. In `asyncio` everything runs in one thread, and still any `await` lets the others in. Two programs that use the same file or the same table can race as well.

## Why the tests are green

The gap between look and act is often shorter than a millionth of a second. Here the same mistake runs 500 times, first as it is, then with a short pause in the gap:

```py native races
import threading, time

def trial(pause):
    account, together = {"cash": 100}, threading.Barrier(2)
    def buy(amount):
        together.wait()
        if account["cash"] >= amount:
            if pause:
                time.sleep(0.005)
            account["cash"] -= amount
    threads = [threading.Thread(target=buy, args=(a,)) for a in (80, 70)]
    for t in threads: t.start()
    for t in threads: t.join()
    return account["cash"] < 0

for pause in (False, True):
    broken = sum(trial(pause) for _ in range(500))
    print("with a pause:   " if pause else "without a pause:", broken, "of 500 runs overspent")
```
```out 0b3272
without a pause: 0 of 500 runs overspent
with a pause:    500 of 500 runs overspent
```

500 green runs prove nothing. This is the first tool: **widen the gap.** Put a pause between the look and the act, in a test or by hand, and a rare mistake happens every time.

## Try every order

The second tool is better. Write each thread as a generator that stops after every step. Then a small program can run them in every possible order:

```py run
def orders(steps):
    """All ways to mix the steps of several threads. steps[i] is the number of steps of thread i."""
    if not any(steps):
        yield []
    for i, n in enumerate(steps):
        if n:
            for rest in orders(steps[:i] + [n - 1] + steps[i + 1:]):
                yield [i] + rest

def buy(state, amount):
    enough = state["cash"] >= amount
    yield                                        # here another thread may run
    if enough:
        state["cash"] -= amount
    yield

for order in orders([2, 2]):
    state = {"cash": 100}
    threads = [buy(state, 80), buy(state, 70)]
    for i in order:
        next(threads[i])
    print("".join("AB"[i] for i in order), "ends with", state["cash"])
```
```out
AABB ends with 20
ABAB ends with -50
ABBA ends with -50
BAAB ends with -50
BABA ends with -50
BBAA ends with 30
```

Four of the six orders overspend. No luck is involved, and no waiting for next month. Real tools work on the same idea: Loom does it for Rust programs, and TLA+ for designs that are not even programmed yet.

## In a database it is the same

Two sessions read the balance, both programs find it large enough, both write. The cure is to look and act in **one statement**:

```sql run
UPDATE accounts SET cash = cash - 80
WHERE owner = 'Asha' AND cash >= 80
RETURNING owner, cash;
```
```out
| owner | cash |
| Asha | 920.00 |
```

If a row comes back, it worked. If not, there was not enough. While the update runs, the row is locked, and a second update looks at the new value.

If the decision needs more than one statement, lock the row when you read it: `SELECT ... FOR UPDATE` in Postgres, `WITH (UPDLOCK, HOLDLOCK)` in SQL Server. Or keep a version number in the row, and only write if it is still the one you have read.

## In C++ it is worse

If two threads use the same plain variable at the same time and at least one of them writes, the behaviour is **undefined**. The value may be old, and the compiler may go further, because it is allowed to assume that this never happens:

```cpp
bool stop = false;                        // wrong
while (!stop) work();                     // may read it once and then run for ever

std::atomic<bool> stop = false;           // right
```

Build your tests once with `-fsanitize=thread`. ThreadSanitizer reports two threads that touched the same variable without order between them, even if nothing went wrong this time.

## Three ways out

1. **Do not share.** One thread owns the position. Everybody else sends it messages.
2. **Make it one step.** One SQL statement, `fetch_add` and `compare_exchange` in C++, `dict.setdefault` in Python, `open(path, "x")` for a file that must not exist yet.
3. **Lock the whole decision.** The look **and** the act stand inside the same lock. A lock around each half changes nothing.

## How to spot it in code

| You read | Ask |
|---|---|
| `if key not in cache: cache[key] = load()` | what if two ask for it at once? |
| `if path.exists(): open(path)` | what if it disappears in between? |
| `x = get()` ... `set(x + 1)` | who can write in between? |
| an `await` between a check and its use | what may have changed during the wait? |
| a flag that another thread sets | how does this thread ever see it? |
| two values that belong together | can somebody see only one of them changed? |
| a loop over a list that others change | should it run over a copy? |

> "Is this thread-safe?" is best answered with three questions of your own: What is shared? Who writes it? Which lines have to happen together? Whoever asks these three finds most races by reading.

# Practice

## Two orders, one limit
easy | 5 | check then act
kind: interleave
tables:

The desk may use 100 shares. Two orders arrive at the same time, one for 80 and one for 60 shares. Each thread first checks the limit and then adds its order. Run the steps in an order in which both get through.

```threads
shared used = 0
shared okA = false
shared okB = false
goal Both orders pass the check, and more than 100 shares are used.
thread order A, 80 shares
okA = used + 80 <= 100 | if used + 80 <= limit
used += okA ? 80 : 0 | used += 80, if it was allowed
thread order B, 60 shares
okB = used + 60 <= 100 | if used + 60 <= limit
used += okB ? 60 : 0 | used += 60, if it was allowed
broken when used > 100
```

### Question
The check of an order is only worth something as long as `used` does not change. When does it change?

### Logic
1. Let order A check. 0 plus 80 is allowed.
2. Before A adds its shares, let order B check. `used` is still 0, so 60 is allowed too.
3. Now both add their shares: 140.

Whoever acts second acts on an answer that is no longer true.

### Code
```py
import threading

class Limit:
    def __init__(self, most):
        self.most, self.used = most, 0
        self.lock = threading.Lock()              # protects used

    def take(self, qty):
        with self.lock:                           # check and change belong together
            if self.used + qty > self.most:
                return False
            self.used += qty
            return True
```
Without the lock around **both** lines the mistake stays. A lock only around `self.used += qty` would give the right sum of the wrong orders.

## Half a quote
medium | 7 | torn reads, consistency
kind: interleave
tables:

The market moves from 99 / 100 to 101 / 102. The feed writes the bid and then the ask. A strategy reads the bid and then the ask. Find an order in which the strategy sees a bid **above** the ask.

```threads
shared bid = 99
shared ask = 100
shared seenBid = 0
shared seenAsk = 0
goal The strategy sees a market that never existed: a bid above the ask.
thread feed
bid = 101 | quote.bid = 101
ask = 102 | quote.ask = 102
thread strategy
seenBid = bid | b = quote.bid
seenAsk = ask | a = quote.ask
broken when seenBid > seenAsk
```

### Question
The strategy should read the new bid together with the old ask. When is exactly this in memory?

### Logic
Between the two writes of the feed, memory holds a mixture: the bid 101 of the new quote and the ask 100 of the old one. If the strategy reads both values in this moment, it sees 101 / 100. That looks like free money, and a program will jump at it.

Bid and ask belong together. They must be replaced together and read together.

### Code
```py
from dataclasses import dataclass

@dataclass(frozen=True)
class Quote:
    bid: float
    ask: float

class Feed:
    def __init__(self):
        self.quote = Quote(99, 100)

    def on_update(self, bid, ask):
        self.quote = Quote(bid, ask)              # one assignment replaces both

def spread(feed):
    q = feed.quote                                # read it once, then use this copy
    return q.ask - q.bid
```
Never write `feed.quote.ask - feed.quote.bid`: that reads the quote twice, and it may change in between. In C++ use a lock, or a counter that tells the reader to try again (a "seqlock").

## The limit that does not hold
medium | 11 | asyncio, check then act, debugging
kind: bug
tables:

`send` should only send an order if the limit allows it. In a quiet test it works. On a busy day more goes out than allowed. Click the line that comes too late, then fix the class. If the exchange refuses an order with an error, the error must reach the caller, and the shares must not count as used.

```py buggy
class Limit:
    def __init__(self, most):
        self.most, self.used = most, 0

    async def send(self, qty, exchange):
        """Returns True if the order was sent, False if the limit does not allow it."""
        if self.used + qty > self.most:
            return False
        await exchange(qty)
        self.used += qty  #!bug
        return True
```
```py tests
import asyncio
async def slow(qty): await asyncio.sleep(0.01)
async def refuses(qty):
    await asyncio.sleep(0.01)
    raise ConnectionError("no line")
def at_once(limit, sizes, exchange):
    async def go(): return await asyncio.gather(*(limit.send(q, exchange) for q in sizes), return_exceptions=True)
    return asyncio.run(go())
a = Limit(100)
at_once(a, [60, 60, 40], slow) == [True, False, True]
a.used == 100
b = Limit(100)
[type(x).__name__ for x in at_once(b, [80, 10], refuses)] == ["ConnectionError", "ConnectionError"]
b.used == 0  # nothing went out, so nothing is used
at_once(b, [100], slow) == [True]
```

### Question
`await` hands control to other tasks. What do they see in `self.used` while the first order is still on its way?

### Logic
The check happens before the `await`, the change after it. During the wait all other orders see the old value and pass the check as well.

1. Reserve first: raise `used` right after the check. There is no `await` between the two lines, so nobody can come in between.
2. Then send.
3. If sending fails, give the reservation back and pass the error on.

### Code
```py
class Limit:
    def __init__(self, most):
        self.most, self.used = most, 0

    async def send(self, qty, exchange):
        """Returns True if the order was sent, False if the limit does not allow it."""
        if self.used + qty > self.most:
            return False
        self.used += qty
        try:
            await exchange(qty)
        except BaseException:
            self.used -= qty
            raise
        return True
```
`BaseException` also covers a cancelled task. One question stays open: after a **timeout** you do not know whether the order arrived. Then keep the shares reserved until you do.

## Checked outside the lock
medium | 9 | locks, check then act, debugging
kind: bug
lang: cpp
tables:

`id_of` gives each symbol a number: the next free one. Sometimes two symbols share a number. The lock in this exercise is made for tests: while you wait for it, another thread gets its turn. Click the line that comes too late, then fix the function.

```cpp given
#include <functional>
#include <map>
#include <string>
#include <utility>

// While you wait for this lock, the other thread does its work.
struct BusyLock {
    std::function<void()> other;
    void lock() { if (auto work = std::exchange(other, nullptr)) work(); }
    void unlock() {}
};
```
```cpp buggy
#include <mutex>

struct SymbolIds {
    BusyLock lock;                       // protects ids
    std::map<std::string, int> ids;

    int id_of(const std::string& symbol) {
        if (const auto it = ids.find(symbol); it != ids.end()) return it->second;
        const int next = static_cast<int>(ids.size());
        std::scoped_lock guard(lock);  //!bug
        ids[symbol] = next;
        return next;
    }
};
```
```cpp tests
SymbolIds t;
t.id_of("AAPL") == 0
t.id_of("MSFT") == 1
t.id_of("AAPL") == 0
t.lock.other = [&] { t.ids["XOM"] = 2; };  // another thread adds XOM while we wait
t.id_of("JPM") == 3
t.lock.other = [&] { t.ids["GLD"] = 4; };  // another thread adds the very same symbol
t.id_of("GLD") == 4
t.ids.size() == 5
```

### Question
The function decides on the number 2 and then waits for the lock. Meanwhile another thread gives the number 2 to XOM. What does the function write when it gets the lock?

### Logic
The search and the count happen before the lock, the change inside it. Between them, everything can change. The lock protects the writing, but not the **decision**.

Take the lock as the first thing. Then look, decide and write while you hold it.

### Code
```cpp
#include <mutex>

struct SymbolIds {
    BusyLock lock;                       // protects ids
    std::map<std::string, int> ids;

    int id_of(const std::string& symbol) {
        std::scoped_lock guard(lock);
        if (const auto it = ids.find(symbol); it != ids.end()) return it->second;
        const int next = static_cast<int>(ids.size());
        ids[symbol] = next;
        return next;
    }
};
```
Looking at a map without the lock would be wrong even if you looked again inside: another thread may be changing the tree while you walk through it. If the lookups are too frequent for one lock, use a `std::shared_mutex`: many may read together, and whoever writes is alone.

## Nobody changed it in between
medium | 10 | optimistic locking, versions
lang: sql
tables:

You read two rows of `desk_positions`: AAPL at version 7 and MSFT at version 3. After some thinking you want to store the new quantities AAPL 150 and MSFT 60. Meanwhile somebody else may have changed a row. Write **one** statement that stores each new quantity and raises the version by one, but only where the version is still the one you read.

```sql setup
CREATE TABLE desk_positions (symbol varchar(10) PRIMARY KEY, qty integer NOT NULL, version integer NOT NULL);
INSERT INTO desk_positions VALUES ('AAPL', 100, 7), ('MSFT', 45, 4), ('XOM', 10, 3);
```
```sql verify
SELECT symbol, qty, version FROM desk_positions ORDER BY symbol;
```
```sql hidden
UPDATE desk_positions SET version = 3 WHERE symbol = 'MSFT';
```
```sql hidden
UPDATE desk_positions SET version = 8 WHERE symbol = 'AAPL';
```

### Question
MSFT is at version 4 now, so somebody was faster. That row must stay as it is. AAPL is still at version 7, so it becomes 150 with version 8.

### Logic
1. Write your wishes as a small table: symbol, new quantity, the version you read.
2. Join it to the real table by symbol **and** by version. A row with another version finds no partner.
3. For the rows that match, set the quantity and add one to the version.
4. Afterwards compare the number of changed rows with what you expected. Whoever is missing must be read again and decided again.

### Code
```sql
UPDATE desk_positions p
SET qty = w.qty, version = p.version + 1
FROM (VALUES ('AAPL', 150, 7), ('MSFT', 60, 3)) AS w (symbol, qty, version)
WHERE p.symbol = w.symbol AND p.version = w.version;
```
This is called optimistic locking. Nothing is locked while you think, and a conflict is noticed at the end. It fits when conflicts are rare. SQL Server has a column type for it, `rowversion`, that changes by itself with every update.

## Try every order yourself
hard | 16 | model checking, generators, recursion
tables:

A program is a function that takes the shared `state` (a dict) and returns a generator. Each `next` runs it to the following `yield`, or to its end, and counts as **one step**. Write `breaking_orders(programs, start, broken)`. It runs the programs in every possible order, each time with a fresh copy of `start`, until all of them have ended. Return the orders for which `broken(state)` is true, as tuples of program numbers, in sorted order.

```py starter
def breaking_orders(programs, start, broken):
    return []
```
```py tests
def buy(amount):
    def program(state):
        enough = state["cash"] >= amount
        yield
        if enough: state["cash"] -= amount
    return program
def buy_in_one_step(amount):
    def program(state):
        if state["cash"] >= amount: state["cash"] -= amount
        return
        yield
    return program
overspent = lambda s: s["cash"] < 0
breaking_orders([buy(80), buy(70)], {"cash": 100}, overspent) == [(0, 1, 0, 1), (0, 1, 1, 0), (1, 0, 0, 1), (1, 0, 1, 0)]
breaking_orders([buy_in_one_step(80), buy_in_one_step(70)], {"cash": 100}, overspent) == []
breaking_orders([buy(80), buy_in_one_step(70)], {"cash": 100}, overspent) == [(0, 1, 0)]
breaking_orders([buy(10), buy(10)], {"cash": 100}, overspent) == []  # enough for both
len(breaking_orders([buy(60), buy(60), buy(60)], {"cash": 100}, overspent)) == 72  # of 90 orders
```

### Question
Two programs with two steps each can be mixed in 6 ways. Four of them overspend. You do not know in advance how many steps a program has. You find out when its generator ends.

### Logic
1. A generator cannot be copied or rewound. So for each order start again from the beginning: a fresh copy of the state, and new generators.
2. Write a function that gets the first part of an order. It runs this part and notes which programs have ended.
3. If all have ended, the order is complete. Ask `broken`, and store the order if the answer is yes.
4. Otherwise extend the order by each program that has not ended yet, from the smallest number to the largest, and call yourself. This also gives you the sorted order.
5. A step that ends the generator raises `StopIteration`. `next(g, end)` with a special value `end` tells you about it without an exception.

### Code
```py
def breaking_orders(programs, start, broken):
    found, end = [], object()

    def explore(order):
        state = dict(start)
        threads = [program(state) for program in programs]
        running = set(range(len(programs)))
        for i in order:
            if next(threads[i], end) is end:
                running.discard(i)
        if not running:
            if broken(state):
                found.append(order)
            return
        for i in sorted(running):
            explore(order + (i,))

    explore(())
    return found
```
The number of orders explodes: three programs with ten steps each can be mixed in more than five thousand billion ways. So test the few steps that touch shared data, and nothing else. Two threads and a handful of steps are enough to show most races.
