---
title: Searching sorted data
about: One pattern for every binary search, and what to do when the order is broken
minutes: 25
---
Everybody knows binary search, and most people get it wrong when they write it on a whiteboard. This module gives you one form of it that you can always use, and then three situations from practice: data in a ring, a feed without a known end, and two sorted lists at once.

## One pattern for every search

Do not think "find the value". Think: **find the first place where something becomes true**. The data must look like this: no, no, no, yes, yes.

```py run
def first_true(lo, hi, ok):
    """The first i in lo..hi-1 for which ok(i) is true, or hi if there is none."""
    while lo < hi:
        mid = (lo + hi) // 2
        if ok(mid):
            hi = mid          # mid could be the answer, keep it
        else:
            lo = mid + 1      # mid is not the answer, and nothing before it is
    return lo

times = [100, 105, 105, 105, 120, 130]
n = len(times)
print("first at or after 105:", first_true(0, n, lambda i: times[i] >= 105))
print("first after 105:      ", first_true(0, n, lambda i: times[i] > 105))
print("first after 999:      ", first_true(0, n, lambda i: times[i] > 999))
```
```out
first at or after 105: 1
first after 105:       4
first after 999:       6
```

Why it always ends: `mid` is smaller than `hi`, so each round makes the area smaller. Two things that must fit together: `hi = mid` and `lo = mid + 1`.

Everything else follows from the first place:

| Question | Answer |
|---|---|
| is x in it? | the first place `>= x` exists and holds x |
| the last one at or before x | the first place `> x`, minus 1 |
| how many are between a and b, both included | first `> b` minus first `>= a` |

| | first `>= x` | first `> x` |
|---|---|---|
| Python | `bisect_left(a, x)` | `bisect_right(a, x)` |
| C++ | `std::lower_bound` | `std::upper_bound` |
| C# | `Array.BinarySearch`: a negative result `i` means "not found", `~i` is the place where it would go. With equal values it returns any of them | write it yourself |

## An order that starts in the middle

A ring buffer holds the last timestamps. In the array it looks like this: `[50, 60, 10, 20, 30, 40]`. Sorted, but it starts in the middle. Binary search still works, in two steps: find the start, then search as if the start was place 0.

```py run
def first_true(lo, hi, ok):
    while lo < hi:
        mid = (lo + hi) // 2
        if ok(mid): hi = mid
        else: lo = mid + 1
    return lo

ring = [50, 60, 10, 20, 30, 40]
n = len(ring)
start = first_true(0, n, lambda i: ring[i] <= ring[-1])
print("starts at", start)

at = lambda k: ring[(start + k) % n]
k = first_true(0, n, lambda k: at(k) >= 35)
print("first at or after 35:", at(k))
```
```out
starts at 2
first at or after 35: 40
```

The question "is it `<=` the last element?" gives no, no, yes, yes, yes, yes. That is all the pattern needs. This task is a classic, usually called "search in a rotated sorted array".

## Without a known end

You are at place 1,000 of a feed and need the next quote after a certain time. It is probably near, but you do not know. Go forward in steps that double: 1, 2, 4, 8. When you have gone too far, do a binary search in the last step.

```py run
looks = 0

def time_at(i):
    global looks
    looks += 1
    return i * 10

def next_at(start, t):
    step = 1
    while time_at(start + step) < t:
        step *= 2
    lo, hi = start + step // 2, start + step
    while lo < hi:
        mid = (lo + hi) // 2
        if time_at(mid) >= t: hi = mid
        else: lo = mid + 1
    return lo

print(next_at(1000, 10_055), "with", looks, "looks")
looks = 0
print(next_at(1000, 5_000_000), "with", looks, "looks")
```
```out
1006 with 6 looks
500000 with 38 looks
```

This is called galloping. The cost is O(log d), where d is the distance to the answer and not the size of the data. Joining a few trades with millions of quotes works this way, and Python's own sort uses it as well.

## Uphill, then downhill

Some data is not sorted but has one top: the profit rises with the size of the order, then falls because of market impact. Ask "does it go down from here to the next one?" The answers are no, no, yes, yes. So the first yes is the top.

```py run
def profit(size):
    return 40 * size - size * size

lo, hi = 0, 1000
while lo < hi:
    mid = (lo + hi) // 2
    if profit(mid) > profit(mid + 1): hi = mid
    else: lo = mid + 1
print(lo, profit(lo))
```
```out
20 400
```

20 calls instead of 1,000. This matters when one call is a whole backtest. But careful: a real backtest has many small tops, and this method finds one of them, not the best one.

# Practice

## The last round
easy | 5 | binary search
kind: trace
part: One pattern for every search

What does this print?

```py trace
a = [2, 4, 4, 7, 9]
lo, hi = 0, 5
while lo < hi:
    mid = (lo + hi) // 2
    if a[mid] > 4: hi = mid
    else: lo = mid + 1
    print(lo, hi)
```
```out
3 5
3 4
3 3
```

### Question
The condition is `> 4`. Which place is the first one with yes?

### Logic
1. mid = 2: 4 > 4 is no, so lo = 3.
2. mid = 4: 9 > 4 is yes, so hi = 4.
3. mid = 3: 7 > 4 is yes, so hi = 3. Now lo = hi.

### Code
The number of elements that are at most 4 is 3, which is the same number as the result. "First place > x" and "how many are <= x" are the same question.

## Trades in a time window
easy | 7 | binary search, counting
part: One pattern for every search

`times` is sorted and can contain the same time several times. Write `count_between(times, a, b)`: how many times are between `a` and `b`, both included? O(log n).

```py starter
def count_between(times, a, b):
    return sum(1 for t in times if a <= t <= b)
```
```py tests
count_between([1, 3, 3, 5, 8], 3, 5) == 3
count_between([1, 3, 3, 5, 8], 4, 4) == 0
count_between([1, 3, 3, 5, 8], 0, 99) == 5
count_between([1, 3, 3, 5, 8], 9, 12) == 0
count_between([], 1, 2) == 0
count_between([7, 7, 7], 7, 7) == 3
many = list(range(20000))
within(0.1, lambda: [count_between(many, i, i + 1000) for i in range(300)])
```
```cpp starter
#include <vector>

int count_between(const std::vector<int>& times, int a, int b) {
    int n = 0;
    for (int t : times) n += a <= t && t <= b;
    return n;
}
```
```cpp tests
count_between({1, 3, 3, 5, 8}, 3, 5) == 3
count_between({1, 3, 3, 5, 8}, 4, 4) == 0
count_between({1, 3, 3, 5, 8}, 0, 99) == 5
count_between({1, 3, 3, 5, 8}, 9, 12) == 0
count_between({}, 1, 2) == 0
count_between({7, 7, 7}, 7, 7) == 3
std::vector<int> many(20000);
std::iota(many.begin(), many.end(), 0);
within(50, [&] { int x = 0; for (int i = 0; i < 10000; ++i) x += count_between(many, i, i + 1000); if (x == 1) many.clear(); })
```
```cs starter
int CountBetween(int[] times, int a, int b)
{
    return times.Count(t => a <= t && t <= b);
}
```
```cs tests
CountBetween([1, 3, 3, 5, 8], 3, 5) == 3
CountBetween([1, 3, 3, 5, 8], 4, 4) == 0
CountBetween([1, 3, 3, 5, 8], 0, 99) == 5
CountBetween([1, 3, 3, 5, 8], 9, 12) == 0
CountBetween([], 1, 2) == 0
CountBetween([7, 7, 7], 7, 7) == 3
int[] many = [.. Enumerable.Range(0, 20_000)];
Within(150, () => { for (int i = 0; i < 3_000; i++) CountBetween(many, i, i + 1000); })
```

### Question
Which two places in the list enclose the wanted part?

### Logic
1. `left` = the first place with `t >= a`.
2. `right` = the first place with `t > b`.
3. The answer is `right - left`.

### Code
```py
from bisect import bisect_left, bisect_right

def count_between(times, a, b):
    return bisect_right(times, b) - bisect_left(times, a)
```
```cpp
#include <algorithm>
#include <vector>

int count_between(const std::vector<int>& times, int a, int b) {
    auto left = std::lower_bound(times.begin(), times.end(), a);
    auto right = std::upper_bound(times.begin(), times.end(), b);
    return static_cast<int>(right - left);
}
```
```cs
int CountBetween(int[] times, int a, int b)
{
    int First(Func<int, bool> ok)
    {
        int lo = 0, hi = times.Length;
        while (lo < hi)
        {
            int mid = lo + (hi - lo) / 2;
            if (ok(times[mid])) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    }

    return First(t => t > b) - First(t => t >= a);
}
```
With whole numbers you could also write "first `>= b + 1`". With `lo + (hi - lo) / 2` the sum cannot overflow, which `(lo + hi) / 2` can for arrays with more than a billion elements.

## The search that never ends
medium | 5 | binary search
kind: bug
part: One pattern for every search

This should return the last place with a value of at most `x`, or -1. For some inputs it would run for ever, only the `assert` stops it after 100 rounds. Click the wrong line, then fix it.

```py buggy
def last_at_most(a, x):
    lo, hi, rounds = -1, len(a) - 1, 0
    while lo < hi:
        rounds += 1
        assert rounds < 100, "this loop does not end"
        mid = (lo + hi) // 2  #!bug
        if a[mid] <= x:
            lo = mid
        else:
            hi = mid - 1
    return lo
```
```py tests
last_at_most([1, 3, 5], 3) == 1
last_at_most([1, 3, 5], 9) == 2
last_at_most([1, 3, 5], 0) == -1
last_at_most([4], 4) == 0
last_at_most([], 4) == -1
[last_at_most([1, 3, 5, 7], x) for x in range(9)] == [-1, 0, 0, 1, 1, 2, 2, 3, 3]
```

### Question
Take `lo = 1` and `hi = 2`. What is `mid`, and what is `lo` after this round?

### Logic
1. `mid` is 1, so `lo = mid` changes nothing. The same round comes again and again.
2. When `lo = mid` is possible, `mid` must be larger than `lo`. So round up: `(lo + hi + 1) // 2`.

### Code
```py
def last_at_most(a, x):
    lo, hi, rounds = -1, len(a) - 1, 0
    while lo < hi:
        rounds += 1
        assert rounds < 100, "this loop does not end"
        mid = (lo + hi + 1) // 2
        if a[mid] <= x:
            lo = mid
        else:
            hi = mid - 1
    return lo
```
Or do not write this form at all: find the first place with `> x` and subtract 1. One pattern, one kind of rounding, no endless loop.

## Find it in the ring
medium | 11 | binary search, ring buffer
part: An order that starts in the middle

`ring` holds different numbers that were sorted, and then the array was turned by some places: `[50, 60, 10, 20, 30]`. Write `find(ring, x)`: the place of `x` in the array, or -1. O(log n).

```py starter
def find(ring, x):
    return ring.index(x) if x in ring else -1
```
```py tests
find([50, 60, 10, 20, 30], 60) == 1
find([50, 60, 10, 20, 30], 10) == 2
find([50, 60, 10, 20, 30], 30) == 4
find([50, 60, 10, 20, 30], 55) == -1
find([1, 2, 3], 1) == 0
find([2, 1], 1) == 1
find([], 1) == -1
turned = [(i + 12345) % 100000 for i in range(100000)]
all(turned[find(turned, x)] == x for x in range(0, 100000, 997))
within(0.3, lambda: [find(turned, x) for x in range(2000)])
```
```cpp starter
#include <vector>

int find(const std::vector<int>& ring, int x) {
    for (size_t i = 0; i < ring.size(); ++i)
        if (ring[i] == x) return static_cast<int>(i);
    return -1;
}
```
```cpp tests
find({50, 60, 10, 20, 30}, 60) == 1
find({50, 60, 10, 20, 30}, 10) == 2
find({50, 60, 10, 20, 30}, 30) == 4
find({50, 60, 10, 20, 30}, 55) == -1
find({1, 2, 3}, 1) == 0
find({2, 1}, 1) == 1
find({}, 1) == -1
std::vector<int> turned;
for (int i = 0; i < 100000; ++i) { turned.push_back((i + 12345) % 100000); }
bool all = true;
within(250, [&] { for (int x = 0; x < 20000; ++x) all = all && turned[find(turned, x)] == x; })
all
```
```cs starter
int Find(int[] ring, int x)
{
    return Array.IndexOf(ring, x);
}
```
```cs tests
Find([50, 60, 10, 20, 30], 60) == 1
Find([50, 60, 10, 20, 30], 10) == 2
Find([50, 60, 10, 20, 30], 30) == 4
Find([50, 60, 10, 20, 30], 55) == -1
Find([1, 2, 3], 1) == 0
Find([2, 1], 1) == 1
Find([], 1) == -1
int[] turned = [.. Enumerable.Range(0, 100_000).Select(i => (i + 12_345) % 100_000)];
bool all = true;
Within(400, () => { for (int x = 0; x < 20_000; x++) all &= turned[Find(turned, x)] == x; })
all
```

### Question
Which question about a single element tells you whether it belongs to the part before the break or after it?

### Logic
1. Find the start: the first place whose value is `<=` the last value.
2. Now search in the numbers `k = 0 .. n - 1`, where `k` stands for the place `(start + k) % n`. In this order everything rises.
3. Find the first `k` with a value `>= x`. If there is one and it holds `x`, return its real place.

### Code
```py
def find(ring, x):
    n = len(ring)

    def first(ok):
        lo, hi = 0, n
        while lo < hi:
            mid = (lo + hi) // 2
            if ok(mid):
                hi = mid
            else:
                lo = mid + 1
        return lo

    start = first(lambda i: ring[i] <= ring[-1])
    k = first(lambda k: ring[(start + k) % n] >= x)
    if k < n and ring[(start + k) % n] == x:
        return (start + k) % n
    return -1
```
```cpp
#include <vector>

int find(const std::vector<int>& ring, int x) {
    int n = static_cast<int>(ring.size());
    auto first = [n](auto ok) {
        int lo = 0, hi = n;
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (ok(mid)) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    };
    int start = first([&](int i) { return ring[i] <= ring.back(); });
    int k = first([&](int k) { return ring[(start + k) % n] >= x; });
    return k < n && ring[(start + k) % n] == x ? (start + k) % n : -1;
}
```
```cs
int Find(int[] ring, int x)
{
    int n = ring.Length;

    int First(Func<int, bool> ok)
    {
        int lo = 0, hi = n;
        while (lo < hi)
        {
            int mid = lo + (hi - lo) / 2;
            if (ok(mid)) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    }

    int start = First(i => ring[i] <= ring[^1]);
    int k = First(k => ring[(start + k) % n] >= x);
    return k < n && ring[(start + k) % n] == x ? (start + k) % n : -1;
}
```
There is a version with a single loop and many cases. It saves nothing that anybody could measure, and it is the version people get wrong.

## Where is the break
easy | 3 | binary search
kind: choice
part: An order that starts in the middle

A ring without equal values holds `[70, 80, 90, 10, 20, 30, 40]`. Which question gives a clean row of no, no, no, yes, yes, yes, yes?

```choices
- Is it smaller than the element before it? | Only the 10 says yes: no, no, no, yes, no, no, no. Binary search cannot use this.
+ Is it at most the last element, 40? | 70, 80, 90: no. 10, 20, 30, 40: yes.
- Is it at most the first element, 70? | 70 itself says yes, then come two no, then yes again.
- Is it larger than the middle element, 10? | Yes, yes, yes, no, yes, yes, yes.
```

### Question
Write the answers under each other. Is there only one change from no to yes?

### Logic
1. The elements before the break are all larger than the last one.
2. The elements after it are all at most the last one.

### Code
This is the real work in every binary search question: find a yes/no question that changes only once. The loop is always the same.

## The feed without an end
medium | 9 | galloping, binary search
part: Without a known end

A log can only be read through a function: `time_at(i)` gives the time of entry `i`, rising with `i`. For places after the end it gives a very large number. Nobody tells you how long the log is. Write `first_at(time_at, t)`: the first place with a time of at least `t`. With an answer at place `p`, use at most about `2 * log2(p) + 4` calls.

```py starter
def first_at(time_at, t):
    i = 0
    while time_at(i) < t:
        i += 1
    return i
```
```py given
class Log:
    def __init__(self, times):
        self.times, self.calls = times, 0
    def __call__(self, i):
        self.calls += 1
        return self.times[i] if i < len(self.times) else 10**18
```
```py tests
first_at(Log([5, 8, 8, 12]), 8) == 1
first_at(Log([5, 8, 8, 12]), 1) == 0
first_at(Log([5, 8, 8, 12]), 13) == 4
first_at(Log([]), 3) == 0
[first_at(Log(list(range(0, 90, 3))), t) for t in range(20)] == [(t + 2) // 3 for t in range(20)]
log = Log(range(0, 10**9, 2))
first_at(log, 200001) == 100001
log.calls <= 40
```
```cpp starter
#include <functional>

long long first_at(const std::function<long long(long long)>& time_at, long long t) {
    long long i = 0;
    while (time_at(i) < t) ++i;
    return i;
}
```
```cpp tests
std::vector<long long> v{5, 8, 8, 12};
int calls = 0;
auto log = [&](long long i) { ++calls; return i < 4 ? v[i] : 1'000'000'000'000LL; };
auto big = [&](long long i) { ++calls; return 2 * i; };
first_at(log, 8) == 1
first_at(log, 1) == 0
first_at(log, 13) == 4
first_at([](long long) { return 1'000'000'000'000LL; }, 3) == 0
first_at(big, 1) == 1
first_at(big, 3) == 2
first_at(big, 5) == 3
calls = 0;
first_at(big, 200001) == 100001
calls <= 40
```
```cs starter
long FirstAt(Func<long, long> timeAt, long t)
{
    long i = 0;
    while (timeAt(i) < t) i++;
    return i;
}
```
```cs tests
long[] v = [5, 8, 8, 12];
int calls = 0;
long Log(long i) { calls++; return i < 4 ? v[i] : 1_000_000_000_000; }
long Big(long i) { calls++; return 2 * i; }
FirstAt(Log, 8) == 1L
FirstAt(Log, 1) == 0L
FirstAt(Log, 13) == 4L
FirstAt(_ => 1_000_000_000_000, 3) == 0L
FirstAt(Big, 1) == 1L
FirstAt(Big, 3) == 2L
FirstAt(Big, 5) == 3L
calls = 0;
FirstAt(Big, 200_001) == 100_001L
calls <= 40
```

### Question
Which number can you use as the upper end of the search if nobody tells you the length?

### Logic
1. Try 1, 2, 4, 8 and so on until `time_at(hi) >= t`. Now the answer is at most `hi`.
2. The one before was too small, so the answer is larger than `hi / 2`. For small cases simply start at 0.
3. A normal binary search between the two.

### Code
```py
def first_at(time_at, t):
    hi = 1
    while time_at(hi) < t:
        hi *= 2
    lo = hi // 2
    if lo == 0 or time_at(lo) >= t:
        lo = 0
    while lo < hi:
        mid = (lo + hi) // 2
        if time_at(mid) >= t:
            hi = mid
        else:
            lo = mid + 1
    return lo
```
```cpp
#include <functional>

long long first_at(const std::function<long long(long long)>& time_at, long long t) {
    long long lo = 0, hi = 1;
    while (time_at(hi) < t) {
        lo = hi + 1;
        hi *= 2;
    }
    while (lo < hi) {
        long long mid = lo + (hi - lo) / 2;
        if (time_at(mid) >= t) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}
```
```cs
long FirstAt(Func<long, long> timeAt, long t)
{
    long lo = 0, hi = 1;
    while (timeAt(hi) < t)
    {
        lo = hi + 1;
        hi *= 2;
    }
    while (lo < hi)
    {
        long mid = lo + (hi - lo) / 2;
        if (timeAt(mid) >= t) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}
```
The version in C++ and C# is the nicer one: while going up, `lo` moves along behind the last place that said no.

## A few trades, many quotes
medium | 4 | galloping, estimate
kind: choice
part: Without a known end

You have 1,000 trades and 50 million quotes of the same day, both sorted by time and in memory. For each trade you need the last quote before it. Which plan is the cheapest?

```choices
- One pass over both lists with two pointers | It reads all 50 million quotes for 1,000 answers.
- Put the quotes into a dictionary by time | It costs 50 million inserts, and it cannot answer "the last one before".
+ A binary search in the quotes for each trade | About 26 looks for each trade, 26,000 together.
- For each trade, go through the quotes from the start | About 25 million steps for each trade.
```

### Question
How many quotes does each plan have to look at?

### Logic
1. Two pointers: all of them, 50 million.
2. Binary search: 1,000 * log2(50 million), which is about 26,000.

### Code
If both lists have about the same length, two pointers win: O(n + m) without jumps in memory. Galloping from one answer to the next is good in both cases.

## The best order size
medium | 7 | binary search, one top
part: Uphill, then downhill

`profit(size)` rises up to the best size and falls after it, with no two equal neighbours. Write `best_size(profit, most)`: the size from 0 to `most` with the highest profit. One call is expensive: use at most 50 calls for a million sizes.

```py starter
def best_size(profit, most):
    return max(range(most + 1), key=profit)
```
```py tests
best_size(lambda s: 40 * s - s * s, 1000) == 20
best_size(lambda s: s, 77) == 77
best_size(lambda s: -s, 77) == 0
best_size(lambda s: 5, 0) == 0
calls = []
best_size(lambda s: calls.append(s) or -abs(s - 654321), 1000000) == 654321
len(calls) <= 50
```
```cpp starter
#include <functional>

int best_size(const std::function<double(int)>& profit, int most) {
    int best = 0;
    for (int s = 1; s <= most; ++s)
        if (profit(s) > profit(best)) best = s;
    return best;
}
```
```cpp tests
best_size([](int s) { return 40.0 * s - 1.0 * s * s; }, 1000) == 20
best_size([](int s) { return s; }, 77) == 77
best_size([](int s) { return -s; }, 77) == 0
best_size([](int) { return 5; }, 0) == 0
int calls = 0;
best_size([&](int s) { ++calls; return -std::abs(s - 654321); }, 1000000) == 654321
calls <= 50
```
```cs starter
int BestSize(Func<int, double> profit, int most)
{
    return Enumerable.Range(0, most + 1).MaxBy(profit);
}
```
```cs tests
BestSize(s => 40.0 * s - 1.0 * s * s, 1000) == 20
BestSize(s => s, 77) == 77
BestSize(s => -s, 77) == 0
BestSize(s => 5, 0) == 0
int calls = 0;
BestSize(s => { calls++; return -Math.Abs(s - 654_321); }, 1_000_000) == 654_321
calls <= 50
```

### Question
Compare two neighbours. What do you know if the right one is smaller?

### Logic
1. Ask for a size: is `profit(size) > profit(size + 1)`? Before the top the answer is no, from the top on it is yes.
2. The first yes is the top. If there is no yes, it is `most`.
3. So search in 0 .. most with the usual pattern. `mid + 1` is never larger than `most`, because `mid < hi`.

### Code
```py
def best_size(profit, most):
    lo, hi = 0, most
    while lo < hi:
        mid = (lo + hi) // 2
        if profit(mid) > profit(mid + 1):
            hi = mid
        else:
            lo = mid + 1
    return lo
```
```cpp
#include <functional>

int best_size(const std::function<double(int)>& profit, int most) {
    int lo = 0, hi = most;
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (profit(mid) > profit(mid + 1)) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}
```
```cs
int BestSize(Func<int, double> profit, int most)
{
    int lo = 0, hi = most;
    while (lo < hi)
    {
        int mid = lo + (hi - lo) / 2;
        if (profit(mid) > profit(mid + 1)) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}
```
For numbers with decimals you would compare two points inside the area and cut off a third each time. That is called ternary search.

## When it finds the wrong top
easy | 3 | one top
kind: choice
part: Uphill, then downhill

You use `best_size` to find the best length of a moving average, and `profit` is a backtest. It returns 37 with a profit of 1.2 million. A colleague tries 120 and gets 1.9 million. How can this be?

```choices
- The backtest returns random numbers | It could be, but nothing here points to it.
+ The curve has several tops | The method follows the slope at the middle and never sees the other hills.
- 1,000 lengths are too many for a binary search | It would need only 10 rounds.
- The function was called with the wrong order of parameters | Then the result would hardly be a real top.
```

### Question
What does the search assume about the shape of the curve?

### Logic
1. "First uphill, then downhill" is an assumption, nobody checks it.
2. With several hills, each comparison of neighbours only says something about the hill you are on.

### Code
Test on a rough grid first, and look at the curve. A single high top between low neighbours is suspicious anyway: probably it is only luck in the data.

## The median of two exchanges
hard | 18 | binary search, median
part: One pattern for every search

Two exchanges each deliver a sorted list of prices, together at least one price. Write `median(a, b)`: the median of all prices together. With an even number it is the mean of the two in the middle. Do it in O(log n), without merging the lists.

```py starter
def median(a, b):
    both = sorted(a + b)
    return both[len(both) // 2]
```
```py tests
median([1, 3], [2]) == 2
median([1, 2], [3, 4]) == 2.5
median([], [5]) == 5
median([], [2, 4]) == 3
median([1, 1, 1], [9]) == 1
median([10, 20, 30], [1, 2, 3, 4, 5]) == 4.5
median([5, 5], [5, 5, 5]) == 5
median([7], [1, 2, 3, 4, 5, 6, 8]) == 4.5
a, b = range(0, 2000000, 2), range(1, 2000000, 2)
within(0.05, lambda: median(a, b))
median(a, b) == 999999.5
```
```cpp starter
#include <algorithm>
#include <iterator>
#include <vector>

double median(const std::vector<int>& a, const std::vector<int>& b) {
    std::vector<int> both;
    std::ranges::merge(a, b, std::back_inserter(both));
    return both[both.size() / 2];
}
```
```cpp tests
median({1, 3}, {2}) == 2.0
median({1, 2}, {3, 4}) == 2.5
median({}, {5}) == 5.0
median({}, {2, 4}) == 3.0
median({1, 1, 1}, {9}) == 1.0
median({10, 20, 30}, {1, 2, 3, 4, 5}) == 4.5
median({5, 5}, {5, 5, 5}) == 5.0
median({7}, {1, 2, 3, 4, 5, 6, 8}) == 4.5
median({-5, -3}, {-4, -1}) == -3.5
```
```cs starter
double Median(int[] a, int[] b)
{
    int[] both = [.. a.Concat(b).Order()];
    return both[both.Length / 2];
}
```
```cs tests
Median([1, 3], [2]) == 2.0
Median([1, 2], [3, 4]) == 2.5
Median([], [5]) == 5.0
Median([], [2, 4]) == 3.0
Median([1, 1, 1], [9]) == 1.0
Median([10, 20, 30], [1, 2, 3, 4, 5]) == 4.5
Median([5, 5], [5, 5, 5]) == 5.0
Median([7], [1, 2, 3, 4, 5, 6, 8]) == 4.5
Median([-5, -3], [-4, -1]) == -3.5
```

### Question
The left half of all prices consists of `i` prices from `a` and the rest from `b`. If you know `i`, is everything else fixed?

### Logic
1. The left half has `half = (n + m + 1) // 2` prices: `i` from `a` and `j = half - i` from `b`.
2. `i` is right if every price on the left is at most every price on the right. For too small an `i`, the next price of `a` still belongs to the left: `a[i] < b[j - 1]`.
3. So search for the first `i` with `a[i] >= b[j - 1]`. Take the shorter list as `a`, then `j` is always a valid number.
4. The largest on the left is `max(a[i - 1], b[j - 1])`, the smallest on the right `min(a[i], b[j])`. A side that is empty counts as minus or plus infinity.
5. Odd number: the largest on the left. Even: the mean of both.

### Code
```py
def median(a, b):
    if len(a) > len(b):
        a, b = b, a
    half = (len(a) + len(b) + 1) // 2
    lo, hi = 0, len(a)
    while lo < hi:
        i = (lo + hi) // 2
        if a[i] >= b[half - i - 1]:
            hi = i
        else:
            lo = i + 1
    i, j = lo, half - lo
    inf = float("inf")
    left = max(a[i - 1] if i else -inf, b[j - 1] if j else -inf)
    if (len(a) + len(b)) % 2:
        return left
    right = min(a[i] if i < len(a) else inf, b[j] if j < len(b) else inf)
    return (left + right) / 2
```
```cpp
#include <algorithm>
#include <limits>
#include <vector>

double median(const std::vector<int>& a, const std::vector<int>& b) {
    if (a.size() > b.size()) return median(b, a);
    int n = static_cast<int>(a.size()), m = static_cast<int>(b.size()), half = (n + m + 1) / 2;
    int lo = 0, hi = n;
    while (lo < hi) {
        int i = lo + (hi - lo) / 2;
        if (a[i] >= b[half - i - 1]) hi = i;
        else lo = i + 1;
    }
    int i = lo, j = half - lo;
    constexpr double inf = std::numeric_limits<double>::infinity();
    double left = std::max(i > 0 ? a[i - 1] : -inf, j > 0 ? b[j - 1] : -inf);
    if ((n + m) % 2) return left;
    double right = std::min(i < n ? a[i] : inf, j < m ? b[j] : inf);
    return (left + right) / 2;
}
```
```cs
double Median(int[] a, int[] b)
{
    if (a.Length > b.Length) return Median(b, a);
    int n = a.Length, m = b.Length, half = (n + m + 1) / 2;
    int lo = 0, hi = n;
    while (lo < hi)
    {
        int mid = lo + (hi - lo) / 2;
        if (a[mid] >= b[half - mid - 1]) hi = mid;
        else lo = mid + 1;
    }
    int i = lo, j = half - lo;
    const double inf = double.PositiveInfinity;
    double left = Math.Max(i > 0 ? a[i - 1] : -inf, j > 0 ? b[j - 1] : -inf);
    if ((n + m) % 2 == 1) return left;
    double right = Math.Min(i < n ? a[i] : inf, j < m ? b[j] : inf);
    return (left + right) / 2;
}
```
This is one of the most famous hard questions. If you get stuck in an interview, say the idea "cut both lists so that the left halves fit together". The idea is worth more than the indexes.
