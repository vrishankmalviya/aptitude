---
title: Profiling
about: Find the slow part by measuring, and know before you start what fixing it can bring
minutes: 40
---
Everybody has a feeling for what is slow, and the feeling is usually wrong. This module is about measuring first: where the time goes, how much a fix can bring, and how a measurement can lie to you.

## What can you win at most

Before you make anything faster, ask how much of the total time it takes. If a part takes 20 percent, then even an infinitely fast version saves only 20 percent:

```py run
def speedup(part, factor):
    """The whole gets this much faster if a part of it runs `factor` times faster."""
    return 1 / ((1 - part) + part / factor)

for part in (0.2, 0.5, 0.9):
    print(f"part of {part:.0%}:", *(f"{f}x gives {speedup(part, f):4.2f}x" for f in (2, 10, 1000)), sep="   ")
```
```out
part of 20%:   2x gives 1.11x   10x gives 1.22x   1000x gives 1.25x
part of 50%:   2x gives 1.33x   10x gives 1.82x   1000x gives 2.00x
part of 90%:   2x gives 1.82x   10x gives 5.26x   1000x gives 9.91x
```

This is Amdahl's law. It also holds for more processors: the part that cannot run in parallel sets the limit.

## Own time and total time

A profiler tells you two times per function. The **total** time contains everything the function called. The **own** time is what it spent itself. `main` always has the largest total time, and that means nothing. Look for the largest own time:

```py run varies
import cProfile, io, pstats

def parse(line):
    return line.split(",")

def is_new(order_id, seen):
    return order_id not in seen              # seen is a list

def load(lines):
    seen, rows = [], []
    for line in lines:
        order_id, qty = parse(line)
        if is_new(order_id, seen):
            seen.append(order_id)
            rows.append(int(qty))
    return rows

lines = [f"{i},{i % 100}" for i in range(4000)]
profile = cProfile.Profile()
profile.runcall(load, lines)
text = io.StringIO()
pstats.Stats(profile, stream=text).sort_stats("tottime").print_stats(4)
for row in text.getvalue().splitlines()[-8:]:
    if row.strip(): print(row.rstrip())
```
```out a15f3b
   ncalls  tottime  percall  cumtime  percall filename:lineno(function)
     4000    0.146    0.000    0.146    0.000 your code:6(is_new)
        1    0.012    0.012    0.169    0.169 your code:9(load)
     8000    0.004    0.000    0.004    0.000 {method 'append' of 'list' objects}
     4000    0.003    0.000    0.006    0.000 your code:3(parse)
```

`tottime` is the own time, `cumtime` the total. The parsing looked like the work here. In truth nearly all of the time goes into looking for an id in a list. Make `seen` a set, and it disappears from the profile.

## Measure one small thing

```py run varies
import timeit

setup = "ids = list(range(10_000)); table = set(ids)"
for code in ("9_999 in ids", "9_999 in table"):
    runs = timeit.repeat(code, setup, number=200, repeat=5)
    print(f"{code:16s} {min(runs) / 200 * 1e6:8.3f} microseconds")
```
```out 94d4e3
9_999 in ids      164.177 microseconds
9_999 in table      0.069 microseconds
```

Take the **smallest** of several runs. Everything that disturbs a measurement makes it slower, never faster. And use data of realistic size: with ten elements the list wins.

A C++ compiler is a special opponent. If nobody uses the result, it deletes the work, and you measure nothing:

```cpp native
#include <chrono>
#include <iomanip>
#include <iostream>

template <class F>
double ns_per_call(F f) {
    constexpr int n = 50'000'000;
    const auto start = std::chrono::steady_clock::now();
    for (int i = 0; i < n; ++i) f(i);
    const std::chrono::duration<double, std::nano> time = std::chrono::steady_clock::now() - start;
    return time.count() / n;
}

int main() {
    long sum = 0;
    const double unused = ns_per_call([](long i) { return i * 7919 % 10007; });
    const double used = ns_per_call([&](long i) { sum += i * 7919 % 10007; });
    std::cout << std::fixed << std::setprecision(2);
    std::cout << "result thrown away: " << unused << " ns\nresult added up:    " << used << " ns\n";
    if (sum == 0) std::cout << "never\n";
}
```
```out 60aae6
result thrown away: 0.00 ns
result added up:    1.05 ns
```

A division in zero nanoseconds is not a fast computer. Always use the result, and be suspicious of numbers that are too good.

## The average lies

```py run
import random

random.seed(2)
times = [random.uniform(0.8, 1.2) if random.random() < 0.99 else random.uniform(50, 150) for _ in range(100_000)]
times.sort()
print("average:", round(sum(times) / len(times), 2), "ms")
for p in (50, 90, 99, 99.9):
    print(f"p{p}: {times[int(len(times) * p / 100)]:.2f} ms")
```
```out
average: 2.03 ms
p50: 1.00 ms
p90: 1.16 ms
p99: 53.14 ms
p99.9: 140.69 ms
```

The average is 2 ms, but no message takes 2 ms. Most take 1, a few take 100. Report the median and the high percentiles. And think of what a decision needs: if it waits for 50 such answers, it meets at least one slow one in 40 percent of all cases.

## The wait that nobody measured

Suppose you send a request every 10 ms and measure from sending to the answer. One answer takes a second. While you wait, you do not send the next hundred requests, so you do not measure them either. The report shows **one** slow request, but in real life a hundred would have been late.

Measure from the moment at which a request **should have** started. The practice set has this as a task.

## Waiting is not working

A profiler for the processor sees only work. A program that waits for the network, the disk or a lock looks idle to it. Compare both clocks:

```py native
import time

wall, cpu = time.perf_counter(), time.process_time()
time.sleep(0.3)                              # stands for a slow server
sum(range(300_000))
print(f"wall clock {time.perf_counter() - wall:.2f} s, processor {time.process_time() - cpu:.2f} s")
```
```out fc379f
wall clock 0.30 s, processor 0.00 s
```

If the wall clock is far ahead, do not optimise your code. Find out what it is waiting for.

## The usual suspects

| Suspect | Sign |
|---|---|
| a search in a list inside a loop | time grows with the square of the data |
| one database query per row | many small queries, a slow network makes it terrible |
| the same thing parsed or computed again and again | the same function with a huge number of calls |
| copies that nobody ordered | much time in memory allocation |
| logging in the inner loop | time in formatting and writing |
| a lock that everybody wants | many threads, little processor time |

> "This function is too slow, what do you do?" Say: "I measure where the time goes, I compute what a fix can bring, I change one thing, and I measure again." Then give an example. Changing three things at once and hoping is the wrong answer.

# Practice

## Five times faster, but how much
easy | 4 | Amdahl's law
kind: number
answer: 24
tolerance: 0.01
unit: seconds

A report needs 60 seconds. 45 of them go into parsing a file. You make the parsing 5 times faster and leave everything else as it is. How many seconds does the report need now?

### Question
Which part changes, and which part stays?

### Logic
1. 15 seconds have nothing to do with parsing. They stay.
2. The parsing takes 45 / 5 = 9 seconds now.
3. Together 24 seconds. The whole is 2.5 times faster, not 5 times.

### Code
```py
total, part, factor = 60, 45, 5
print(total - part + part / factor)
```
With an infinitely fast parser it would still be 15 seconds. The next step is therefore not a better parser. It is a look at the other 15 seconds.

## Where does the plan spend its time
medium | 5 | query plans, loops
kind: number
answer: 528
tolerance: 1
unit: milliseconds

Postgres prints this line in the plan of a slow query. The two times are the average per loop, for the first and for the last row, in milliseconds. How many milliseconds does this step take in total?

```text
->  Index Scan using fills_order_id_idx on fills
      (actual time=0.004..0.011 rows=3 loops=48000)
```

### Question
0.011 milliseconds looks like nothing. How often does this step run?

### Logic
1. The second number, 0.011 ms, is the time until the last row, for one loop.
2. The step runs 48,000 times, once for each row of the outer table.
3. 0.011 times 48,000 = 528 ms.

### Code
```py
per_loop_ms, loops = 0.011, 48_000
print(per_loop_ms * loops)
```
In a plan, always multiply by `loops`. The rows are per loop as well: 3 times 48,000 = 144,000 rows. If the planner expected 100 loops, it chose a nested loop where a hash join would have been better.

## Own time
medium | 13 | stacks, profiling

A profiler wrote down when each function began and ended: `(time, "start" or "end", name)`, in the order of time, for one thread. Write `own_time(events)`. It returns for each function the time it spent **itself**, without the functions it called. A function can run several times and can call itself. Its times add up.

```py starter
def own_time(events):
    total = {}
    for time, kind, name in events:
        total[name] = total.get(name, 0) + (time if kind == "end" else -time)
    return total
```
```py tests
own_time([(0, "start", "main"), (10, "start", "parse"), (70, "end", "parse"), (100, "end", "main")]) == {"main": 40, "parse": 60}
own_time([(0, "start", "f"), (5, "end", "f"), (8, "start", "f"), (10, "end", "f")]) == {"f": 7}
own_time([(0, "start", "a"), (1, "start", "b"), (3, "start", "c"), (6, "end", "c"), (7, "end", "b"), (9, "end", "a")]) == {"a": 3, "b": 3, "c": 3}
own_time([(0, "start", "walk"), (2, "start", "walk"), (5, "end", "walk"), (6, "end", "walk")]) == {"walk": 6}  # calls itself
own_time([]) == {}
```
```cpp given
#include <map>
#include <string>
#include <vector>

struct Event { long time; bool start; std::string name; };
using Times = std::map<std::string, long>;
```
```cpp starter
Times own_time(const std::vector<Event>& events) {
    Times total;
    for (const Event& e : events) total[e.name] += e.start ? -e.time : e.time;
    return total;
}
```
```cpp tests
own_time({{0, true, "main"}, {10, true, "parse"}, {70, false, "parse"}, {100, false, "main"}}) == Times({{"main", 40}, {"parse", 60}})
own_time({{0, true, "f"}, {5, false, "f"}, {8, true, "f"}, {10, false, "f"}}) == Times({{"f", 7}})
own_time({{0, true, "a"}, {1, true, "b"}, {3, true, "c"}, {6, false, "c"}, {7, false, "b"}, {9, false, "a"}}) == Times({{"a", 3}, {"b", 3}, {"c", 3}})
own_time({{0, true, "walk"}, {2, true, "walk"}, {5, false, "walk"}, {6, false, "walk"}}) == Times({{"walk", 6}})  // calls itself
own_time({}).empty()
```

### Question
`main` runs from 0 to 100, but from 10 to 70 it waits for `parse`. So 40 belong to `main` and 60 to `parse`. The starter gives `main` all of the 100.

### Logic
1. At each moment exactly one function is working: the one that was started last and has not ended. The functions that wait below it form a stack.
2. Between two events, the time belongs to the function on **top** of the stack.
3. So for each event: give the time since the last event to the top of the stack, if there is one.
4. Then change the stack: "start" puts the name on top, "end" removes the top.
5. Remember the time of this event.

### Code
```py
def own_time(events):
    own, stack, last = {}, [], 0
    for time, kind, name in events:
        if stack:
            own[stack[-1]] = own.get(stack[-1], 0) + time - last
        if kind == "start":
            stack.append(name)
        else:
            stack.pop()
        last = time
    return own
```
```cpp
Times own_time(const std::vector<Event>& events) {
    Times own;
    std::vector<std::string> stack;
    long last = 0;
    for (const Event& e : events) {
        if (!stack.empty()) own[stack.back()] += e.time - last;
        if (e.start) stack.push_back(e.name);
        else stack.pop_back();
        last = e.time;
    }
    return own;
}
```
This is how the flame graphs of real profilers are computed. The width of a box is the total time. The part that no other box covers is the own time.

## One question per order
medium | 8 | N+1 queries, debugging
kind: bug

The value of a portfolio takes seconds to compute, although the server answers each question in a millisecond. `db.price(symbol)` and `db.prices(symbols)` both travel to the server and back once. Click the line that makes the function slow, then fix it.

```py given
class Database:
    """Stands for a server far away. It counts the trips."""
    def __init__(self, table):
        self.table, self.trips = table, 0

    def price(self, symbol):
        self.trips += 1
        return self.table[symbol]

    def prices(self, symbols):
        """Returns a dict with the price of each symbol."""
        self.trips += 1
        return {s: self.table[s] for s in symbols}
```
```py buggy
def portfolio_value(db, positions):
    """positions: a list of (symbol, quantity). A symbol can appear several times."""
    total = 0.0
    for symbol, qty in positions:
        total += qty * db.price(symbol)  #!bug
    return total
```
```py tests
db = Database({"AAPL": 190.0, "MSFT": 410.0, "XOM": 105.0})
portfolio_value(db, [("AAPL", 10), ("XOM", 2), ("AAPL", 5)]) == 3060
db.trips == 1
big = Database({f"S{i}": 1.0 for i in range(3000)})
portfolio_value(big, [(f"S{i}", 2) for i in range(3000)]) == 6000
big.trips == 1
```

### Question
For 3,000 positions, how many times does the function travel to the server?

### Logic
Each call is quick, but each one is a trip. 3,000 trips of 1 millisecond are 3 seconds, and the server has hardly anything to do.

1. Collect all symbols first, each only once.
2. Ask for all prices in one trip.
3. Then compute in memory.

### Code
```py
def portfolio_value(db, positions):
    """positions: a list of (symbol, quantity). A symbol can appear several times."""
    prices = db.prices({symbol for symbol, _ in positions})
    return sum(qty * prices[symbol] for symbol, qty in positions)
```
This mistake is so common that it has a name, the "N+1 query". Code that an AI writes is full of it, because each function looks clean on its own. In a test database next door it is not visible. Count the queries in your tests.

## The letters are counted every time
medium | 7 | strings, quadratic time, debugging
kind: bug
lang: cpp

The function replaces the commas of a text by spaces. For a line it is fast. For a file it takes minutes. Click the line that makes it slow, then fix the function.

```cpp buggy
#include <cstddef>
#include <cstring>

void commas_to_spaces(char* text) {
    for (std::size_t i = 0; i < std::strlen(text); ++i)  //!bug
        if (text[i] == ',') text[i] = ' ';
}
```
```cpp tests
char line[] = "AAPL,190.25,100";
commas_to_spaces(line);
std::string(line) == "AAPL 190.25 100"
char nothing[] = "";
commas_to_spaces(nothing);
std::string(nothing).empty()
std::string file(60000, ',');
within(60, [&] { commas_to_spaces(file.data()); })
file == std::string(60000, ' ')
```

### Question
How does `strlen` find the length of a text? How often is it called?

### Logic
`strlen` walks through the text until it finds the zero at the end. The condition of a loop is evaluated before **every** round. So for 60,000 letters it walks 60,000 times through 60,000 letters, 3.6 billion steps.

The compiler cannot move the call out of the loop, because the loop writes into the text, and that could change its length.

Compute the length once, or stop at the zero yourself.

### Code
```cpp
#include <cstddef>
#include <cstring>

void commas_to_spaces(char* text) {
    const std::size_t length = std::strlen(text);
    for (std::size_t i = 0; i < length; ++i)
        if (text[i] == ',') text[i] = ' ';
}
```
A well-known online game needed [six minutes to load](https://nee.lv/2021/02/28/How-I-cut-GTA-Online-loading-times-by-70/), and this was a large part of the reason: its parser asked for the length of a 10 MB text again and again. A `std::string` or a `std::string_view` knows its length and does not have to count.

## The wait that was not measured
medium | 10 | latency, coordinated omission

A test program should send a request every `interval` milliseconds, at 0, `interval`, `2 * interval` and so on. But it always waits for the answer before it sends the next one. `took[i]` is the time from sending request `i` to its answer. Write `real_waits(interval, took)`: for each request, the time from the moment at which it **should** have been sent to its answer.

```py starter
def real_waits(interval, took):
    return list(took)
```
```py tests
real_waits(10, [1, 1, 35, 1, 1, 1]) == [1, 1, 35, 26, 17, 8]
real_waits(10, [1, 2, 3]) == [1, 2, 3]
real_waits(10, [20, 20, 20]) == [20, 30, 40]  # it never catches up
real_waits(5, []) == []
sorted(real_waits(10, [1] * 50 + [1000] + [1] * 949))[989] == 910
```
```cpp starter
#include <vector>

std::vector<long> real_waits(long interval, const std::vector<long>& took) {
    return took;
}
```
```cpp tests
real_waits(10, {1, 1, 35, 1, 1, 1}) == {1, 1, 35, 26, 17, 8}
real_waits(10, {1, 2, 3}) == {1, 2, 3}
real_waits(10, {20, 20, 20}) == {20, 30, 40}  // it never catches up
real_waits(5, {}).empty()
```

### Question
Request 2 is sent at 20 and takes 35, so its answer comes at 55. Request 3 should have been sent at 30, but it leaves at 55 and is answered at 56. Somebody who had asked at 30 would have waited 26.

### Logic
1. The planned time of request `i` is `i * interval`.
2. It really leaves at the later of two times: its planned time, and the answer to the request before.
3. Its answer comes after `took[i]`.
4. The real wait is the answer minus the **planned** time.

It is the same calculation as a queue with one worker, because that is what it is.

### Code
```py
def real_waits(interval, took):
    out, free = [], 0
    for i, t in enumerate(took):
        free = max(i * interval, free) + t
        out.append(free - i * interval)
    return out
```
```cpp
#include <algorithm>
#include <vector>

std::vector<long> real_waits(long interval, const std::vector<long>& took) {
    std::vector<long> out;
    long free = 0;
    for (std::size_t i = 0; i < took.size(); ++i) {
        const long planned = static_cast<long>(i) * interval;
        free = std::max(planned, free) + took[i];
        out.push_back(free - planned);
    }
    return out;
}
```
The last Python check: one second of silence among a thousand requests. The naive list says that 99 percent of them took 1 ms. In truth one in ten was late. The mistake is known as coordinated omission.

## Write a profiler
hard | 17 | decorators, recursion, profiling

Write a class `Profiler(clock)`. `clock()` returns the time. `wrap(fn)` returns a function that does the same as `fn` and is measured under the name `fn.__name__`. `report()` returns a dict from name to `(calls, total, own)`:

- `total` is the time from start to end. If a function calls itself, only the **outermost** call counts, otherwise time would be counted twice.
- `own` is the time without other measured functions.

Errors go through to the caller, and the time of a failed call counts as well.

```py starter
class Profiler:
    def __init__(self, clock):
        self.clock = clock

    def wrap(self, fn):
        return fn

    def report(self):
        return {}
```
```py tests
class Clock:
    now = 0
    def __call__(self): return self.now
    def work(self, t): self.now += t
c = Clock(); p = Profiler(c)
@p.wrap
def parse(n): c.work(n); return n * 2
@p.wrap
def load(): c.work(1); a = parse(5); c.work(2); return a + parse(3)
load() == 16
p.report() == {"parse": (2, 8, 8), "load": (1, 11, 3)}
@p.wrap
def tree(n):
    c.work(1)
    if n: tree(n - 1); tree(n - 1)
_ = tree(3)
p.report()["tree"] == (15, 15, 15)  # 15 calls, but only 15 units of time
@p.wrap
def fails(): c.work(4); raise ValueError("bad line")
raises(ValueError, fails)
p.report()["fails"] == (1, 4, 4)
parse(1) == 2
p.report()["parse"] == (3, 9, 9)  # the profiler still works after an error
```

### Question
`load` takes 11 in total: 1 + 5 + 2 + 3. Its two calls of `parse` took 8 of them, so its own time is 3. `tree(3)` calls itself 14 times. If you add up the total time of every call you get far more than 15.

### Logic
1. Keep a stack of the calls that are running. For each, note the start time and the time spent in measured functions that it called.
2. When a call begins, put it on the stack.
3. When it ends: its time is now minus the start. Its own time is that minus the time of its children. Then add its time to the children's time of the call **below** it on the stack.
4. For the total, count how many calls of this name are running. Only if this one was the outermost, add its time.
5. Do the ending in a `finally`, so that it also happens after an error.

### Code
```py
from functools import wraps

class Profiler:
    def __init__(self, clock):
        self.clock = clock
        self.stats = {}
        self.running = {}
        self.children = []           # one number per running call: time spent in the calls below

    def wrap(self, fn):
        name = fn.__name__

        @wraps(fn)
        def measured(*args, **kwargs):
            self.running[name] = self.running.get(name, 0) + 1
            self.children.append(0)
            start = self.clock()
            try:
                return fn(*args, **kwargs)
            finally:
                took = self.clock() - start
                inside = self.children.pop()
                self.running[name] -= 1
                if self.children:
                    self.children[-1] += took
                calls, total, own = self.stats.get(name, (0, 0, 0))
                if self.running[name] == 0:
                    total += took
                self.stats[name] = (calls + 1, total, own + took - inside)
        return measured

    def report(self):
        return dict(self.stats)
```
Passing the clock in makes the class testable: the checks use a clock that only moves when told to. With threads each thread needs its own stack, for example in a `threading.local`.
