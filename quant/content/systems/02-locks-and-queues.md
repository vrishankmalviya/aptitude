---
title: Locks and queues
about: What a lock protects, why programs wait for ever, and what to do when work arrives too fast
minutes: 45
---
A lock makes others wait. A queue lets work wait. Both are simple to write and easy to get wrong, and both fail on the busiest day of the year. This module is about using them so that they do not.

## A lock protects data, not code

Write down next to each lock which variables it protects. Then the rule is simple: whoever touches one of them, reading or writing, holds the lock.

```cpp
class Book {
    mutable std::mutex lock_;                 // protects bids_ and asks_
    std::map<int, long> bids_, asks_;
    const std::string symbol_;                // never changes, so it needs no lock
};
```

A lock without such a comment is a guess. In a review, ask for the comment first.

## Short, and no surprises inside

While you hold a lock, everybody else waits. So no network, no disk, no logging, and no calls into code you do not know. Copy what you need, let go, then work:

```py
with self.lock:
    rows = list(self.rows)            # quick
write_to_disk(rows)                   # slow, and nobody waits for it
```

Calling foreign code is the worst of these. If a listener that you call comes back and asks your object for something, it wants the same lock. A normal lock cannot be taken twice by the same thread, so it waits for itself. For ever.

## Deadlock

Two threads need two locks. Each has one and waits for the other. Here both wait at most 0.2 seconds, so that the program ends:

```cpp native races
#include <chrono>
#include <iostream>
#include <mutex>
#include <thread>
using namespace std::chrono_literals;

std::timed_mutex cash, shares;

bool take_both(std::timed_mutex& first, std::timed_mutex& second) {
    std::unique_lock a(first);
    std::this_thread::sleep_for(20ms);                       // give the other thread time for its first lock
    std::unique_lock b(second, 200ms);                       // wait 0.2 seconds at most
    return b.owns_lock();
}

int main() {
    bool x = false, y = false;
    {
        std::jthread one([&] { x = take_both(cash, shares); });
        std::jthread two([&] { y = take_both(shares, cash); });
    }
    std::cout << "opposite order: " << (x && y ? "both got through" : "stuck") << '\n';
    {
        std::jthread one([&] { x = take_both(cash, shares); });
        std::jthread two([&] { y = take_both(cash, shares); });
    }
    std::cout << "same order:     " << (x && y ? "both got through" : "stuck") << '\n';
}
```
```out 0dc8be
opposite order: stuck
same order:     both got through
```

A deadlock needs a **circle** of waiting. So choose one fixed order for all locks, for example by account number, and take them only in this order. In C++, `std::scoped_lock guard(a, b);` takes several at once without this danger. Databases look for circles themselves and stop one of the sessions, so your program must be ready to try again.

## Or hand it over

Often you need no lock at all. One task owns the data, and everybody else puts messages into its queue:

```py run
import asyncio

async def owner(inbox):
    position = 0                              # nobody else can reach it
    while (qty := await inbox.get()) is not None:
        position += qty
    print("final position", position)

async def main():
    inbox = asyncio.Queue(maxsize=100)
    task = asyncio.create_task(owner(inbox))
    for qty in (100, -30, 50):
        await inbox.put(qty)
    await inbox.put(None)                     # the sign to stop
    await task

asyncio.run(main())
```
```out
final position 120
```

This is how most trading systems are built: one thread per order book, and queues between the threads.

## Why queues get long

Work arrives at random, and it takes a random time. The more of its time the machine is busy, the longer the queue. But not in proportion:

```py run
import random

def average_wait(busy, n=200_000):
    rng = random.Random(4)
    now = free = waited = 0.0
    for _ in range(n):
        now += rng.expovariate(busy)            # the next message arrives
        start = max(now, free)                  # it waits until the machine is free
        waited += start - now
        free = start + rng.expovariate(1.0)     # the work itself takes 1 ms on average
    return waited / n

for busy in (0.5, 0.8, 0.9, 0.95):
    print(f"busy {busy:.0%} of the time: a message waits {average_wait(busy):5.1f} ms on average")
```
```out
busy 50% of the time: a message waits   1.0 ms on average
busy 80% of the time: a message waits   3.8 ms on average
busy 90% of the time: a message waits   8.4 ms on average
busy 95% of the time: a message waits  17.0 ms on average
```

At 50 percent the wait is as long as the work. At 95 percent it is seventeen times as long, although the machine still has time to spare. That is why latency explodes on a busy day long before anything is "full". Plan for half.

## When the queue is full

A queue without a limit is a memory leak that waits for a busy day. Give each queue a size, and decide what happens when it is reached:

| Rule | Good for | Danger |
|---|---|---|
| the sender waits | files, databases | an exchange does not wait for you |
| throw away the oldest | statistics, display | never for orders or fills |
| keep only the newest per symbol | quotes | the prices in between are lost |
| stop and raise the alarm | orders, fills | you need a plan for the time after |

## Waiting for something to happen

Asking again and again whether there is work burns a processor. Sleeping between the questions adds delay. The right tool is a condition variable, and in C++ always with the condition itself:

```cpp
std::unique_lock guard(lock_);
ready_.wait(guard, [&] { return !queue_.empty() || stopped_; });
```

This checks **before** sleeping, sleeps and releases the lock in one step, and checks again after waking up. Leave out any of the three and some messages wait for ever.

| Sign | Likely cause |
|---|---|
| no processor time used, no progress | a deadlock, or a wake-up that nobody heard |
| memory grows on busy days | a queue without a limit |
| slow at noon, fast in the evening | the machine is too busy, look at the queue length |
| more threads make it slower | all of them want the same lock |

> "How would you make this faster with threads?" Many candidates start with locks. Start with the question of who owns which data. If each symbol has one owner, there is nothing to lock.

# Practice

## How many are inside
easy | 4 | Little's law, queues
kind: number
answer: 20
tolerance: 0.001

4,000 messages arrive per second. Each one spends 5 milliseconds in the program, waiting included. How many messages are inside the program at the same time, on average?

### Question
Think of a shop. If 2 customers come per minute and each stays for 10 minutes, how many are in the shop?

### Logic
1. In the 5 milliseconds that one message stays, new ones keep arriving.
2. Within 5 milliseconds, 4,000 times 0.005 = 20 arrive.
3. So on average 20 are inside.

### Code
```py
per_second, seconds_inside = 4000, 0.005
print(per_second * seconds_inside)
```
This is Little's law: number inside = arrival rate times time inside. It holds for every system that runs steadily. You can also use it backwards: with 20 inside and 4,000 per second, each one takes 5 milliseconds.

## How long does each one wait
easy | 8 | simulation, latency

One worker handles messages in the order of arrival. Message `i` arrives at `arrivals[i]` (sorted) and needs `work[i]` time. Write `waits(arrivals, work)`, which returns for each message how long it waits before the worker begins with it.

```py starter
def waits(arrivals, work):
    return [0] * len(arrivals)
```
```py tests
waits([0, 1, 2], [5, 1, 1]) == [0, 4, 4]
waits([0, 10, 20], [5, 5, 5]) == [0, 0, 0]
waits([0, 0, 0], [1, 2, 3]) == [0, 1, 3]
waits([3], [100]) == [0]
waits([], []) == []
waits([0, 1, 50, 51], [10, 10, 10, 10]) == [0, 9, 0, 9]  # the queue can run empty
```
```cpp starter
#include <vector>

std::vector<long> waits(const std::vector<long>& arrivals, const std::vector<long>& work) {
    return std::vector<long>(arrivals.size(), 0);
}
```
```cpp tests
waits({0, 1, 2}, {5, 1, 1}) == {0, 4, 4}
waits({0, 10, 20}, {5, 5, 5}) == {0, 0, 0}
waits({0, 0, 0}, {1, 2, 3}) == {0, 1, 3}
waits({3}, {100}) == {0}
waits({}, {}).empty()
waits({0, 1, 50, 51}, {10, 10, 10, 10}) == {0, 9, 0, 9}  // the queue can run empty
```

### Question
The first message keeps the worker busy from 0 to 5. The second arrives at 1 and begins at 5, so it waits 4. It is done at 6. The third arrives at 2 and waits until 6, which is 4 as well.

### Logic
1. Remember when the worker is free again. At the start that is before everything.
2. A message begins when it has arrived **and** the worker is free: at the later of the two times.
3. Its wait is this start minus its arrival.
4. The worker is free again at the start plus the work.

### Code
```py
def waits(arrivals, work):
    out, free = [], 0
    for arrival, needed in zip(arrivals, work):
        start = max(arrival, free)
        out.append(start - arrival)
        free = start + needed
    return out
```
```cpp
#include <algorithm>
#include <vector>

std::vector<long> waits(const std::vector<long>& arrivals, const std::vector<long>& work) {
    std::vector<long> out;
    long free = 0;
    for (std::size_t i = 0; i < arrivals.size(); ++i) {
        const long start = std::max(arrivals[i], free);
        out.push_back(start - arrivals[i]);
        free = start + work[i];
    }
    return out;
}
```
In the first check the slow one needs 5 and does not wait at all. The two quick ones behind it pay the price. One slow message is a problem for everybody in the queue.

## The signal that nobody heard
medium | 8 | condition variables, lost wake-up
kind: interleave

A consumer takes items from a queue. If the queue is empty, it goes to sleep until the producer wakes it. The producer adds an item and sends a signal, which is only heard by somebody who is asleep at that moment. Find an order in which the consumer sleeps for ever, although an item is waiting.

```threads
shared items = 0
shared empty = false
shared asleep = false
shared signal = false
goal The consumer sleeps for ever next to a full queue.
thread consumer
empty = items === 0 | empty = queue.empty()
asleep = empty | if empty, go to sleep
[!asleep || signal] asleep = false | awake: take an item
thread producer
items = 1 | queue.push(item)
signal = asleep | wake up whoever is asleep
broken when deadlock
```

### Question
The signal must come at a moment when nobody is asleep yet, but the decision to sleep has already been made. When is that?

### Logic
1. The consumer looks into the queue. It is empty.
2. Now the producer adds the item and sends the signal. Nobody is asleep, so nobody hears it.
3. The consumer goes to sleep, because it still believes that the queue is empty.

It is "look, then act" again. Looking into the queue and falling asleep must be **one** step for the producer. The lock does this: the consumer holds it while it looks, and gives it back only in the moment in which it falls asleep.

### Code
```cpp
#include <condition_variable>
#include <mutex>
#include <queue>

std::mutex lock;                       // protects items
std::condition_variable filled;
std::queue<int> items;

int take() {
    std::unique_lock guard(lock);
    filled.wait(guard, [] { return !items.empty(); });
    const int item = items.front();
    items.pop();
    return item;
}

void add(int item) {
    {
        std::scoped_lock guard(lock);
        items.push(item);
    }
    filled.notify_one();
}
```
The producer needs the lock too when it adds the item. Without it, the item could slip in between the look and the sleep, and the mistake would be back.

## Only the latest price counts
medium | 11 | queues, conflation

A strategy is slower than the feed. Old prices of a symbol are worthless once a new one has arrived. Write a class `Latest`:

- `put(symbol, price)` stores a price. If the symbol is already waiting, only its price is replaced, and it **keeps its place** in the line.
- `take()` removes and returns the symbol that has waited longest, with its newest price. If nothing is waiting, it returns nothing.

```py starter
class Latest:
    def __init__(self):
        self.queue = []

    def put(self, symbol, price):
        self.queue.append((symbol, price))

    def take(self):
        return self.queue.pop(0) if self.queue else None
```
```py tests
q = Latest()
q.put("AAPL", 190.0); q.put("MSFT", 410.0); q.put("AAPL", 190.5)
q.take() == ("AAPL", 190.5)  # first in line, with the newest price
q.put("AAPL", 191.0)
q.take() == ("MSFT", 410.0)
q.take() == ("AAPL", 191.0)
q.take() == None
def burst():
    b = Latest()
    for i in range(200_000): b.put(f"S{i % 50}", i)
    n = 0
    while b.take(): n += 1
    return n
burst() == 50
```
```cpp starter
#include <optional>
#include <queue>
#include <string>
#include <utility>

class Latest {
public:
    void put(const std::string& symbol, double price) { queue_.emplace(symbol, price); }
    std::optional<std::pair<std::string, double>> take() {
        if (queue_.empty()) return std::nullopt;
        auto first = queue_.front();
        queue_.pop();
        return first;
    }

private:
    std::queue<std::pair<std::string, double>> queue_;
};
```
```cpp tests
using Item = std::optional<std::pair<std::string, double>>;
Latest q;
q.put("AAPL", 190), q.put("MSFT", 410), q.put("AAPL", 190.5);
q.take() == Item({"AAPL", 190.5})  // first in line, with the newest price
q.put("AAPL", 191);
q.take() == Item({"MSFT", 410.0})
q.take() == Item({"AAPL", 191.0})
q.take() == Item()
Latest b;
for (int i = 0; i < 100000; ++i) b.put("S" + std::to_string(i % 50), i);
int n = 0;
while (b.take()) ++n;
n == 50
```

### Question
After three updates two symbols are waiting: AAPL, which came first, with 190.5, and MSFT. However fast the feed is, there are never more entries than symbols.

### Logic
1. You need two things: the order in which symbols wait, and the newest price of each waiting symbol.
2. A queue of symbols gives the order. A table from symbol to price gives the price.
3. On `put`: if the symbol is not in the table, add it to the queue. In any case write the price into the table.
4. On `take`: get the first symbol, look up its price, and remove it from the table. From now on it is no longer waiting, so the next price puts it at the end of the line.

In Python a `dict` keeps the order in which keys were added, and replacing a value does not change the place. So one `dict` does both.

### Code
```py
class Latest:
    def __init__(self):
        self.waiting = {}

    def put(self, symbol, price):
        self.waiting[symbol] = price

    def take(self):
        if not self.waiting:
            return None
        symbol = next(iter(self.waiting))
        return symbol, self.waiting.pop(symbol)
```
```cpp
#include <optional>
#include <queue>
#include <string>
#include <unordered_map>
#include <utility>

class Latest {
public:
    void put(const std::string& symbol, double price) {
        if (prices_.insert_or_assign(symbol, price).second) line_.push(symbol);
    }
    std::optional<std::pair<std::string, double>> take() {
        if (line_.empty()) return std::nullopt;
        auto node = prices_.extract(line_.front());
        line_.pop();
        return std::pair{std::move(node.key()), node.mapped()};
    }

private:
    std::queue<std::string> line_;
    std::unordered_map<std::string, double> prices_;
};
```
This is called conflation, and it is what exchanges offer as a "conflated feed". Never use it for trades or fills: each of them counts, not only the last.

## Locked out by its own callback
medium | 9 | locks, callbacks, debugging
kind: bug
lang: cpp

The feed tells its listeners about each price. One listener asks the feed for `last()`, and the program stops for ever. The mutex in this exercise reports such a case as an error. Click the line that must not run under the lock, then fix the class. `last_` and `listeners_` must still be protected.

```cpp given
#include <functional>
#include <stdexcept>
#include <vector>

// Like std::mutex, but it says so if you would wait for yourself for ever.
struct CheckedMutex {
    bool held = false;
    void lock() {
        if (held) throw std::logic_error("deadlock: this thread already holds the lock");
        held = true;
    }
    void unlock() { held = false; }
};
```
```cpp buggy
#include <mutex>
#include <utility>

class Feed {
public:
    CheckedMutex lock;                                    // protects last_ and listeners_

    void listen(std::function<void(double)> f) {
        std::scoped_lock guard(lock);
        listeners_.push_back(std::move(f));
    }
    double last() {
        std::scoped_lock guard(lock);
        return last_;
    }
    void on_price(double price) {
        std::scoped_lock guard(lock);
        last_ = price;
        for (const auto& f : listeners_) f(price);  //!bug
    }

private:
    double last_ = 0;
    std::vector<std::function<void(double)>> listeners_;
};
```
```cpp tests
Feed feed;
std::vector<double> seen;
bool free_during_call = true;
feed.listen([&](double p) { free_during_call = !feed.lock.held; seen.push_back(p); });
feed.on_price(1.5);
seen == std::vector<double>{1.5}
free_during_call == true
feed.listen([&](double) { seen.push_back(feed.last()); });
feed.on_price(2.5);  // the second listener asks for the last price
seen == std::vector<double>{1.5, 2.5, 2.5}
feed.listen([&](double p) { if (p == 3.5) feed.listen([&](double) { seen.push_back(-1); }); });
feed.on_price(3.5);  // a listener that adds a listener
seen == std::vector<double>{1.5, 2.5, 2.5, 3.5, 3.5}
```

### Question
While `on_price` runs the listeners, who holds the lock? What does a listener do that calls `feed.last()`?

### Logic
`on_price` holds the lock while it calls foreign code. The listener calls `last()`, which wants the same lock. The thread waits for itself.

1. Under the lock: store the price and **copy** the list of listeners.
2. Give the lock back. A pair of braces around the locked part does that.
3. Now call the listeners from the copy. They may ask the feed whatever they like, and even add new listeners.

### Code
```cpp
#include <mutex>
#include <utility>

class Feed {
public:
    CheckedMutex lock;                                    // protects last_ and listeners_

    void listen(std::function<void(double)> f) {
        std::scoped_lock guard(lock);
        listeners_.push_back(std::move(f));
    }
    double last() {
        std::scoped_lock guard(lock);
        return last_;
    }
    void on_price(double price) {
        std::vector<std::function<void(double)>> now;
        {
            std::scoped_lock guard(lock);
            last_ = price;
            now = listeners_;
        }
        for (const auto& f : now) f(price);
    }

private:
    double last_ = 0;
    std::vector<std::function<void(double)>> listeners_;
};
```
`std::recursive_mutex` would also end the waiting, but it hides the problem: a listener that adds a listener would change the vector while you walk through it. Copying is cheap compared with either mistake.

## Who is stuck
medium | 11 | deadlock detection, cycles

`waits` is a table of sessions: `waits[a] = b` means that session `a` waits for session `b`. A session that waits for nobody is not in the table as a key. Write `stuck(waits)`, which returns, sorted, all sessions that are **part of a circle**. Sessions that only wait for somebody in a circle are not part of it.

```py starter
def stuck(waits):
    return sorted(waits)
```
```py tests
stuck({1: 2, 2: 1, 3: 1}) == [1, 2]  # 3 waits, but the circle does not need it
stuck({1: 2, 2: 3}) == []
stuck({5: 5}) == [5]
stuck({1: 2, 2: 3, 3: 1, 4: 5, 5: 4, 6: 4}) == [1, 2, 3, 4, 5]
stuck({}) == []
stuck({i: i + 1 for i in range(50_000)}) == []  # one long line
```
```cpp starter
#include <map>
#include <vector>

std::vector<int> stuck(const std::map<int, int>& waits) {
    return {};
}
```
```cpp tests
stuck({{1, 2}, {2, 1}, {3, 1}}) == {1, 2}  // 3 waits, but the circle does not need it
stuck({{1, 2}, {2, 3}}).empty()
stuck({{5, 5}}) == {5}
stuck({{1, 2}, {2, 3}, {3, 1}, {4, 5}, {5, 4}, {6, 4}}) == {1, 2, 3, 4, 5}
stuck({}).empty()
std::map<int, int> line;
for (int i = 0; i < 50000; ++i) line[i] = i + 1;
within(500, [&] { stuck(line); })  // one long line
```

### Question
1 waits for 2 and 2 waits for 1: a circle. 3 waits for 1. If the database stops 1 or 2, everything moves again. Stopping 3 would change nothing.

### Logic
1. Start at a session that you have not looked at, and follow the arrows. Note the sessions of this walk and their positions.
2. The walk ends in one of three ways: at somebody who waits for nobody, at a session from an **earlier** walk, or at a session of **this** walk.
3. Only in the third case there is a new circle: it begins at the position of the session you have met again and goes to the end of the walk.
4. Mark all sessions of the walk as seen. So every session is visited once, and long lines are no problem.

### Code
```py
def stuck(waits):
    seen, out = set(), []
    for start in waits:
        walk, place, now = [], {}, start
        while now in waits and now not in seen:
            seen.add(now)
            place[now] = len(walk)
            walk.append(now)
            now = waits[now]
        if now in place:
            out.extend(walk[place[now]:])
    return sorted(out)
```
```cpp
#include <algorithm>
#include <map>
#include <set>
#include <vector>

std::vector<int> stuck(const std::map<int, int>& waits) {
    std::set<int> seen;
    std::vector<int> out;
    for (const auto& [start, unused] : waits) {
        std::vector<int> walk;
        std::map<int, std::size_t> place;
        int now = start;
        for (auto next = waits.find(now); next != waits.end() && seen.insert(now).second; next = waits.find(now)) {
            place[now] = walk.size();
            walk.push_back(now);
            now = next->second;
        }
        if (const auto met = place.find(now); met != place.end()) out.insert(out.end(), walk.begin() + met->second, walk.end());
    }
    std::sort(out.begin(), out.end());
    return out;
}
```
SQL Server does this every few seconds, chooses the session whose work is cheapest to undo, and ends it with error 1205.

## Write your own bounded queue
hard | 17 | asyncio, conditions, shutdown
avoid: asyncio\.Queue, Queue\(

Write a class `Channel(size)` for asyncio tasks:

- `await put(item)` adds an item. If `size` items are waiting, it waits until there is room.
- `await get()` returns the oldest item. If there is none, it waits.
- `await close()` ends the channel. Items that are already in it can still be read. After that, `get` raises `Closed`, and so does every `put` after the end, also one that is waiting.

`Closed` is given. Do not use `asyncio.Queue`.

```py given
class Closed(Exception):
    pass
```
```py starter
class Channel:
    def __init__(self, size):
        self.size, self.items = size, []

    async def put(self, item):
        self.items.append(item)

    async def get(self):
        return self.items.pop(0)

    async def close(self):
        pass
```
```py tests
import asyncio
async def slow_reader():
    c, log = Channel(2), []
    async def writer():
        for i in range(5):
            await c.put(i); log.append(f"put {i}")
        await c.close()
    task = asyncio.create_task(writer())
    await asyncio.sleep(0.01)
    log.append("reader starts")
    got = []
    try:
        while True: got.append(await c.get())
    except Closed: pass
    await task
    return got, log[:3]
asyncio.run(asyncio.wait_for(slow_reader(), 2)) == ([0, 1, 2, 3, 4], ["put 0", "put 1", "reader starts"])  # only two fit in
async def waiting_reader():
    c = Channel(1)
    task = asyncio.create_task(c.get())
    await asyncio.sleep(0.01)
    await c.put("late")
    return await task
asyncio.run(asyncio.wait_for(waiting_reader(), 2)) == "late"
async def ends_everybody():
    empty, full = Channel(1), Channel(1)
    await full.put(1)
    tasks = [asyncio.create_task(x) for x in (empty.get(), empty.get(), full.put(2))]
    await asyncio.sleep(0.01)
    await empty.close(); await full.close()
    results = await asyncio.gather(*tasks, return_exceptions=True)
    return [type(r).__name__ for r in results], await full.get()
asyncio.run(asyncio.wait_for(ends_everybody(), 2)) == (["Closed", "Closed", "Closed"], 1)
```

### Question
The writer wants to add five items, but only two fit. So it waits after the second one until the reader starts. When the channel is closed, everybody who still waits must wake up and be told.

### Logic
1. Keep the items, the size, and a flag for "closed". One condition variable protects all of it: `asyncio.Condition()`.
2. `put` waits until there is room **or** the channel is closed. If it is closed, raise `Closed`. Otherwise add the item and wake the others.
3. `get` waits until there is an item **or** the channel is closed. If there is an item, take it, even if the channel is closed. If there is none, raise `Closed`.
4. `close` sets the flag and wakes **everybody**.
5. Use `wait_for` with a condition. It checks before sleeping and after every wake-up.

### Code
```py
import asyncio
from collections import deque

class Channel:
    def __init__(self, size):
        self.size, self.items, self.closed = size, deque(), False
        self.changed = asyncio.Condition()

    async def put(self, item):
        async with self.changed:
            await self.changed.wait_for(lambda: len(self.items) < self.size or self.closed)
            if self.closed:
                raise Closed
            self.items.append(item)
            self.changed.notify_all()

    async def get(self):
        async with self.changed:
            await self.changed.wait_for(lambda: self.items or self.closed)
            if not self.items:
                raise Closed
            item = self.items.popleft()
            self.changed.notify_all()
            return item

    async def close(self):
        async with self.changed:
            self.closed = True
            self.changed.notify_all()
```
`notify_all` wakes more tasks than needed, and that costs a little time. `notify` with one condition for readers and writers together can wake the wrong one, and then everybody sleeps. Start with the safe version.
