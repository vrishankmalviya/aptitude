---
title: Memory and copies
about: What your data really costs, who keeps it alive, and why programs grow until they die
minutes: 40
---
Programs rarely fail because a machine has too little memory. They fail because something is kept that nobody needs, or copied without anybody noticing. Both can be found with a little arithmetic and one tool.

## What a number costs

```py native
import sys
from dataclasses import dataclass
import numpy as np

@dataclass(slots=True)
class Tick:
    price: float
    qty: int

million = [float(i) for i in range(1_000_000)]
print("one float:              ", sys.getsizeof(1.5), "bytes")
print("a list of a million:    ", round((sys.getsizeof(million) + sum(map(sys.getsizeof, million))) / 1e6), "MB")
print("a numpy array of them:  ", round(np.array(million).nbytes / 1e6), "MB")
print("one row as a dict:      ", sys.getsizeof({"price": 190.5, "qty": 100}), "bytes, plus its values")
print("one row as a slots class:", sys.getsizeof(Tick(190.5, 100)), "bytes, plus its values")
```
```out 3b6c3a
one float:               24 bytes
a list of a million:     32 MB
a numpy array of them:   8 MB
one row as a dict:       184 bytes, plus its values
one row as a slots class: 48 bytes, plus its values
```

A Python list holds addresses, and behind each address stands a whole object. A numpy array holds only the numbers. So a day of ticks belongs into arrays, one per column.

Do this calculation **before** you load something: rows times bytes per row. A hundred million rows with 24 bytes each are 2.4 GB. If that does not fit, choose smaller types (`float32`, `int32`, a number instead of a name), or work in pieces.

## Copy or view

A slice of a list is a copy. A slice of a numpy array is a **view** of the same memory:

```py run
import numpy as np

prices = np.array([10.0, 11.0, 12.0, 13.0])
window = prices[1:3]                       # a view, costs nothing
chosen = prices[[1, 2]]                    # a list of positions: a copy
window[0] = 99
print(prices, chosen)
print(np.shares_memory(prices, window), np.shares_memory(prices, chosen))
```
```out
[10. 99. 12. 13.] [11. 12.]
True False
```

A view is fast and dangerous, a copy is safe and costs memory. Decide on purpose. If a function returns a view of its internal data, everybody can change it.

## Who keeps it alive

Python frees an object when nobody refers to it any more. So every leak in Python is a reference that somebody forgot. The usual places are a cache without a limit, a list of listeners, a global list "for debugging", and a small view of a large array:

```py run
import numpy as np

day = np.zeros(1_000_000)
last_ten = day[-10:]
del day                                    # gone? no
print(last_ten.nbytes, "bytes keep", last_ten.base.nbytes, "bytes alive")
print("a real copy keeps:", last_ten.copy().base)
```
```out
80 bytes keep 8000000 bytes alive
a real copy keeps: None
```

## In C++ somebody has to decide

There is no cleaner that comes along later. Each object has an owner, and it dies with its owner. Leaks come from circles of `shared_ptr`, and from containers that only ever grow. And `clear` does not give the memory back:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<double> ticks(1'000'000);
    ticks.clear();
    std::cout << "size " << ticks.size() << ", room for " << ticks.capacity() << '\n';
    std::vector<double>().swap(ticks);
    std::cout << "after the swap: room for " << ticks.capacity() << '\n';
}
```
```out
size 0, room for 1000000
after the swap: room for 0
```

Often that is what you want: the next day needs the same room again. The opposite mistake is worse. The data is gone, and a pointer, a `string_view` or a `span` still looks at it. That is undefined behaviour, and it often works in the test.

## The peak decides

A program does not die of what it holds on average. It dies at its highest point:

```py run
import tracemalloc

def peak(work):
    tracemalloc.start()
    work()
    top = tracemalloc.get_traced_memory()[1]
    tracemalloc.stop()
    return round(top / 1e6, 1)

n = 300_000
print("build a list, then add it up:", peak(lambda: sum([i * 0.01 for i in range(n)])), "MB")
print("one number after the other:  ", peak(lambda: sum(i * 0.01 for i in range(n))), "MB")
```
```out
build a list, then add it up: 6.1 MB
one number after the other:   0.0 MB
```

A chain of pandas steps keeps the old table until the new one is ready, so the peak can be twice the table or more. Read files in pieces, keep only the columns you need, and let go of each result before you compute the next one.

## Distance costs time

A processor reads memory through small, fast stores called caches. Measured on a server with 2.3 GHz, jumping around in memory of different sizes:

| The data fits into | One jump takes |
|---|---|
| 16 KB, the first cache | 1.6 ns |
| 256 KB | 5 ns |
| 4 MB | 37 ns |
| 64 MB | 169 ns |

A jump into far memory costs as much as several hundred simple calculations. So numbers that are used together should lie next to each other. That is why a plain vector often beats a clever tree.

## Find what grows

Write down the memory of your process once a minute. A flat line is healthy. Hills that come and go are work. A line that rises every day is a leak, and a restart every night only hides it. In Python, compare two photographs:

```py run
import tracemalloc

last_price = {}
def on_tick(i):
    last_price["AAPL", i] = 190.0 + i % 7                  # somebody wanted only the last price

tracemalloc.start()
before = tracemalloc.take_snapshot()
for i in range(20_000):
    on_tick(i)
growth = tracemalloc.take_snapshot().compare_to(before, "lineno")[0]
print("line", growth.traceback[0].lineno, "holds more memory than before:", growth.size_diff > 1_000_000)
```
```out
line 5 holds more memory than before: True
```

For C++ build a test with `-fsanitize=address`: it reports leaks at the end, and any use of dead memory at once, with the line that freed it.

| Sign | Look for |
|---|---|
| grows with time, also when nothing happens | caches, listeners, logs in memory |
| grows with every new symbol or day | a table that is never cleaned |
| one high peak at the same time each day | a report that loads everything at once |
| crash far away from the cause (C++) | a pointer to something that is gone |

> A favourite question: "How much memory do you need for all trades of a day?" Nobody wants an exact number. They want to see rows times bytes, said out loud, with a sensible guess for both.

# Practice

## A day of ticks
easy | 4 | arithmetic, data types
kind: number
answer: 880
tolerance: 0.5
unit: MB

You want to keep 40 million ticks in memory as arrays, one per column: the time with 8 bytes, the price with 8 bytes, the quantity with 4 bytes, and the symbol as a number with 2 bytes. How many megabytes (millions of bytes) is that?

### Question
How many bytes does a single tick need?

### Logic
1. One tick: 8 + 8 + 4 + 2 = 22 bytes.
2. 40 million times 22 bytes = 880 million bytes = 880 MB.

### Code
```py
ticks = 40_000_000
print(ticks * (8 + 8 + 4 + 2) / 1e6)
```
As one struct per tick in C++ it would be 24 bytes, because the size must be a multiple of the largest member. As Python objects it would be several times as much.

## Which of them changes
medium | 6 | views, copies, numpy
kind: trace

What does this program print?

```py trace
import numpy as np

prices = np.array([10, 20, 30, 40])
a = prices[1:3]
b = prices[[1, 2]]
c = prices[1:3].copy()
prices[1] = 99
a[1] = 77
print(prices)
print(a, b, c)
```
```out
[10 99 77 40]
[99 77] [20 30] [20 30]
```

### Question
Which of `a`, `b` and `c` look at the memory of `prices`, and which have their own?

### Logic
1. `a` is a slice, so it is a view of the places 1 and 2.
2. `b` is chosen with a list of positions. That always makes a copy: 20 and 30.
3. `c` is a slice, but `copy()` makes it independent: 20 and 30.
4. `prices[1] = 99` changes the first element of `a` as well.
5. `a[1] = 77` changes `prices[2]`.

### Code
Views go in both directions: a change in the slice changes the original. If you want to be safe, end the line with `.copy()` and say in a comment why.

## Ten numbers that hold a million
medium | 9 | views, memory leaks, debugging
kind: bug

The class keeps the last `n` prices of each day. That should be a few kilobytes. After a month the program needs gigabytes. Click the line that keeps too much alive, then fix it.

```py buggy
class LastPrices:
    def __init__(self, n):
        self.n = n
        self.days = {}

    def add_day(self, day, prices):
        """prices: a numpy array with all prices of the day"""
        self.days[day] = prices[-self.n:]  #!bug

    def get(self, day):
        return self.days[day]
```
```py tests
import tracemalloc
import numpy as np
def month(days):
    tracemalloc.start()
    keep = LastPrices(10)
    for d in range(days): keep.add_day(d, np.arange(100_000.0) + d)
    held = tracemalloc.get_traced_memory()[0]
    tracemalloc.stop()
    return keep, held
keep, held = month(20)
held < 100_000  # bytes. All prices together are 16 million
keep.get(3).tolist()[-1] == 100002
len(keep.get(0)) == 10
```

### Question
Each day has 100,000 prices, and only ten are stored. Who still refers to the other 99,990?

### Logic
A slice of a numpy array does not copy anything. It is a small object that points into the large array, and it keeps the **whole** large array alive. So for each day all prices stay in memory, although only ten can be reached.

Copy the ten numbers. Then nobody refers to the large array any more, and it is freed.

### Code
```py
class LastPrices:
    def __init__(self, n):
        self.n = n
        self.days = {}

    def add_day(self, day, prices):
        """prices: a numpy array with all prices of the day"""
        self.days[day] = prices[-self.n:].copy()

    def get(self, day):
        return self.days[day]
```
The same happens in other languages: a small part of a large text or buffer can keep all of it alive. Whenever you store a small part of something large for a long time, copy it.

## Numbers instead of names
easy | 8 | encoding, hash maps

A symbol as text needs dozens of bytes in every row. A small number needs two. Write a class `Codes`: `code(name)` returns the number of a name, and new names get 0, 1, 2 and so on, in the order in which they appear. `name(code)` goes the other way.

```py starter
class Codes:
    def code(self, name):
        return 0

    def name(self, code):
        return ""
```
```py tests
c = Codes()
[c.code(s) for s in ["AAPL", "MSFT", "AAPL", "XOM", "MSFT"]] == [0, 1, 0, 2, 1]
c.name(1) == "MSFT"
c.name(2) == "XOM"
raises(IndexError, lambda: c.name(3))
def many():
    k = Codes()
    for i in range(100_000): k.code(f"S{i % 5000}")
    return k.code("S4999")
many() == 4999
```
```cpp starter
#include <cstdint>
#include <string>

class Codes {
public:
    std::uint16_t code(const std::string& name) { return 0; }
    const std::string& name(std::uint16_t code) const { static const std::string none; return none; }
};
```
```cpp tests
Codes c;
c.code("AAPL") == 0
c.code("MSFT") == 1
c.code("AAPL") == 0
c.code("XOM") == 2
c.name(1) == "MSFT"
c.name(2) == "XOM"
throws<std::out_of_range>([&] { (void)c.name(3); })
```

### Question
AAPL comes first and gets 0. MSFT gets 1. When AAPL comes again, it is still 0.

### Logic
1. You need both directions, so keep two things: a table from name to number, and a list of names.
2. For a name that is in the table, return its number.
3. For a new name, the number is the length of the list. Add the name to both.
4. From number to name is a simple access to the list.

### Code
```py
class Codes:
    def __init__(self):
        self.codes, self.names = {}, []

    def code(self, name):
        if name not in self.codes:
            self.codes[name] = len(self.names)
            self.names.append(name)
        return self.codes[name]

    def name(self, code):
        return self.names[code]
```
```cpp
#include <cstdint>
#include <string>
#include <unordered_map>
#include <vector>

class Codes {
public:
    std::uint16_t code(const std::string& name) {
        const auto [entry, is_new] = codes_.try_emplace(name, static_cast<std::uint16_t>(names_.size()));
        if (is_new) names_.push_back(name);
        return entry->second;
    }
    const std::string& name(std::uint16_t code) const { return names_.at(code); }

private:
    std::unordered_map<std::string, std::uint16_t> codes_;
    std::vector<std::string> names_;
};
```
Pandas calls this a category, databases call it a dictionary, and Parquet files do it by default. Comparing two numbers is also much faster than comparing two texts. Two bytes are enough for 65,536 names, so check that you stay below.

## The strategy that would not die
medium | 11 | listeners, weak references, leaks
kind: bug

Strategies subscribe to a feed. When a strategy is stopped, the program throws it away. But it keeps receiving prices and goes on trading like a ghost, and its memory is never freed. The feed must not keep a strategy alive that nobody else needs. Click the line where the feed takes hold of the strategies, then fix the class.

```py buggy
class Feed:
    def __init__(self):
        self.listeners = []

    def subscribe(self, strategy):
        self.listeners.append(strategy)  #!bug

    def publish(self, price):
        for strategy in list(self.listeners):
            strategy.on_price(price)
```
```py tests
import gc
class Strategy:
    def __init__(self, log): self.log = log
    def on_price(self, price): self.log.append(price)
def scenario():
    feed, first, second = Feed(), [], []
    a, b = Strategy(first), Strategy(second)
    feed.subscribe(a); feed.subscribe(b)
    feed.publish(1.0)
    del a; gc.collect()          # the strategy is thrown away
    feed.publish(2.0)
    return first, second
scenario() == ([1.0], [1.0, 2.0])
def many():
    feed, log, seen = Feed(), [], []
    for i in range(100):
        s = Strategy(log); feed.subscribe(s)
    gc.collect()
    feed.publish(1.0)
    return len(log)
many() == 1  # only the last one is still in use
```

### Question
After `del a`, who still has a reference to the strategy?

### Logic
`del` only removes a name. The object lives as long as anybody refers to it, and the feed does: it stands in the list of listeners.

There are two cures:

1. The honest one: an `unsubscribe`, which everybody has to call. Somebody will forget it.
2. A **weak** reference. It lets you reach the object as long as it exists, but it does not keep it alive. `weakref.WeakSet` is a set of such references, and dead objects disappear from it by themselves.

### Code
```py
import weakref

class Feed:
    def __init__(self):
        self.listeners = weakref.WeakSet()

    def subscribe(self, strategy):
        self.listeners.add(strategy)

    def publish(self, price):
        for strategy in list(self.listeners):
            strategy.on_price(price)
```
A set has no fixed order. If the order of the listeners matters, keep a list of `weakref.ref` objects. In C++ the same idea is called `std::weak_ptr`. For real trading do both: stop a strategy explicitly, and use weak references as a safety net.

## A small allocator
hard | 17 | memory management, free lists, interview

Write a class `Arena(size)` that hands out parts of a block of `size` cells. `alloc(n)` finds the **first** free gap (lowest position) with at least `n` cells, takes its first `n` cells, and returns the position. If there is none, it returns -1. `release(start)` gives the part that began at `start` back, and gaps that touch each other become one. `n` is always above 0, and `release` only gets positions that are in use.

```py starter
class Arena:
    def __init__(self, size):
        self.size, self.next = size, 0

    def alloc(self, n):
        if self.next + n > self.size:
            return -1
        self.next += n
        return self.next - n

    def release(self, start):
        pass
```
```py tests
a = Arena(10)
[a.alloc(4), a.alloc(3), a.alloc(3), a.alloc(1)] == [0, 4, 7, -1]
a.release(4)
a.alloc(4) == -1  # the gap has only 3 cells
a.alloc(2) == 4
a.release(0)
a.alloc(4) == 0
a.release(0); a.release(4)
a.alloc(7) == 0  # 0 to 3, 4 to 5 and cell 6 have become one gap
a.release(7); a.release(0)
a.alloc(10) == 0
```
```cpp starter
class Arena {
public:
    explicit Arena(int size) : size_(size) {}
    int alloc(int n) {
        if (next_ + n > size_) return -1;
        next_ += n;
        return next_ - n;
    }
    void release(int start) {}

private:
    int size_, next_ = 0;
};
```
```cpp tests
Arena a(10);
a.alloc(4) == 0
a.alloc(3) == 4
a.alloc(3) == 7
a.alloc(1) == -1
a.release(4);
a.alloc(4) == -1  // the gap has only 3 cells
a.alloc(2) == 4
a.release(0);
a.alloc(4) == 0
a.release(0), a.release(4);
a.alloc(7) == 0  // 0 to 3, 4 to 5 and cell 6 have become one gap
a.release(7), a.release(0);
a.alloc(10) == 0
```

### Question
After three parts of 4, 3 and 3 cells the arena is full. When the middle one is given back, there is a gap of 3 at position 4. Two cells of it are used again, and one cell at position 6 stays free.

### Logic
1. Keep the free gaps as a table from start to length, sorted by start. At first there is one gap: everything.
2. Keep the used parts too, from start to length. `release` only gets the start and must know how long the part is.
3. `alloc`: go through the gaps from the left and take the first one that is long enough. Remove it. If something is left over, put the rest back as a smaller gap.
4. `release`: the part becomes a gap. If another gap begins exactly where it ends, join them. If the gap before it ends exactly where it begins, join them too.

### Code
```py
from bisect import bisect_left

class Arena:
    def __init__(self, size):
        self.gaps = [(0, size)]          # (start, length), sorted
        self.used = {}

    def alloc(self, n):
        for i, (start, length) in enumerate(self.gaps):
            if length >= n:
                self.gaps[i:i + 1] = [(start + n, length - n)] if length > n else []
                self.used[start] = n
                return start
        return -1

    def release(self, start):
        length = self.used.pop(start)
        i = bisect_left(self.gaps, (start, 0))
        if i < len(self.gaps) and self.gaps[i][0] == start + length:
            length += self.gaps.pop(i)[1]
        if i > 0 and sum(self.gaps[i - 1]) == start:
            i -= 1
            before = self.gaps.pop(i)
            start, length = before[0], before[1] + length
        self.gaps.insert(i, (start, length))
```
```cpp
#include <iterator>
#include <map>

class Arena {
public:
    explicit Arena(int size) { gaps_[0] = size; }

    int alloc(int n) {
        for (auto gap = gaps_.begin(); gap != gaps_.end(); ++gap) {
            const auto [start, length] = *gap;
            if (length < n) continue;
            gaps_.erase(gap);
            if (length > n) gaps_[start + n] = length - n;
            used_[start] = n;
            return start;
        }
        return -1;
    }

    void release(int start) {
        int length = used_.at(start);
        used_.erase(start);
        auto after = gaps_.lower_bound(start);
        if (after != gaps_.end() && after->first == start + length) {
            length += after->second;
            after = gaps_.erase(after);
        }
        if (after != gaps_.begin()) {
            const auto before = std::prev(after);
            if (before->first + before->second == start) {
                before->second += length;
                return;
            }
        }
        gaps_[start] = length;
    }

private:
    std::map<int, int> gaps_, used_;         // start and length
};
```
Real allocators keep separate lists for each size, so that they need not search. The question behind this one is fragmentation: 5 free cells are useless for a part of 4 if they lie in five different places.
