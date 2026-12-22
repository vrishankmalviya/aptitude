---
title: Heaps and streams
about: Always know the smallest one, and answer questions about data you cannot keep
minutes: 30
---
Sorting gives you the full order. Often you need far less: only the smallest element, again and again, while new ones arrive. A **heap** does exactly this. It is what stands behind every "top ten", every scheduler and every merge of several sorted feeds.

## What it can do

Adding an element and removing the smallest take O(log n) steps, looking at the smallest takes one. That is all it can do. It cannot search, and the rest is not sorted:

```py run
import heapq

heap = [50, 20, 90, 10]
heapq.heapify(heap)
heapq.heappush(heap, 15)
print(heap[0], heap)                       # the smallest stands first, the rest only looks random
print([heapq.heappop(heap) for _ in range(3)])
```
```out
10 [10, 15, 90, 50, 20]
[10, 15, 20]
```

Python's heap gives the smallest. For the largest, store the negative numbers. In C++ it is the other way round: `std::priority_queue` gives the largest, unless you write `std::greater`.

## The ten largest of a billion

Keep a heap with only ten elements, and let the **smallest** of them stand at the door. A new number that is not larger than this one cannot be in the top ten. If it is larger, it takes the place of the smallest:

```py run
import heapq

def largest(stream, k):
    top = []
    for x in stream:
        if len(top) < k:
            heapq.heappush(top, x)
        elif x > top[0]:
            heapq.heapreplace(top, x)
    return sorted(top, reverse=True)

print(largest([5, 40, 12, 99, 3, 41, 40], 3))
```
```out
[99, 41, 40]
```

It feels wrong at first that you need a heap of the smallest to find the largest. The reason: the question that comes up all the time is "whom do I throw out?".

## Two heaps: the middle of a stream

The median is the value in the middle. Split the numbers into a lower and an upper half. You only ever need the largest of the lower half and the smallest of the upper one, and those are the tops of two heaps:

```text
lower half (largest on top)      upper half (smallest on top)
        1  3  5                          8  9  12
              ^                          ^
```

Keep the two halves the same size, give or take one. You will build it below.

## Streams: one look at each value

Some data is too large to keep, or never ends. Then you may look at each value once and must decide what to remember. The mean is easy: a sum and a count. The standard deviation works too, with a small correction for each value:

```py run
values = [101, 99, 103, 97]

n, mean, spread = 0, 0.0, 0.0
for x in values:
    n += 1
    before = x - mean
    mean += before / n
    spread += before * (x - mean)
    print(n, mean, round((spread / n) ** 0.5, 4))
```
```out
1 101.0 0.0
2 100.0 1.0
3 101.0 1.633
4 100.0 2.2361
```

This is Welford's method. The naive way, keeping the sum of the squares and subtracting at the end, takes the difference of two huge numbers and can lose all its digits.

| Question | Remember |
|---|---|
| the `k` largest | a heap of `k`, the smallest on top |
| the median so far | two heaps |
| merge `k` sorted feeds | a heap with one element per feed |
| what is due next | a heap by time |
| mean and deviation | count, mean, spread |
| one random element, all equally likely | the current one, replaced with probability 1 / n |

> When somebody says "a stream", ask how much memory you may use and whether an approximate answer is good enough. Exact percentiles of a stream need all of the data. Approximate ones need a few hundred numbers.

# Practice

## The largest trades of the day
easy | 8 | heaps, top k

Trades arrive one after the other, far too many to keep. Write `top_k(trades, k)`, which returns the `k` largest sizes from large to small. Never store more than `k` of them. `trades` can be read only once.

```py starter
def top_k(trades, k):
    return sorted(trades, reverse=True)[:k]
```
```py tests
top_k(iter([5, 40, 12, 99, 3]), 2) == [99, 40]
top_k(iter([7, 7, 7]), 2) == [7, 7]
top_k(iter([1, 2]), 5) == [2, 1]
top_k(iter([]), 3) == []
top_k(iter([4, 5]), 0) == []
import tracemalloc
tracemalloc.start()
_ = top_k((i % 9973 for i in range(100000)), 3)
peak = tracemalloc.get_traced_memory()[1]
tracemalloc.stop()
peak < 100000  # bytes of memory: do not keep all trades
```
```cpp given
#include <functional>
#include <optional>
#include <vector>

using Stream = std::function<std::optional<int>()>;      // gives the next trade, or nothing at the end

inline Stream from(std::vector<int> v) {
    return [v = std::move(v), i = std::size_t{0}]() mutable -> std::optional<int> {
        if (i == v.size()) return std::nullopt;
        return v[i++];
    };
}
```
```cpp starter
std::vector<int> top_k(Stream next, std::size_t k) {
    return {};
}
```
```cpp tests
top_k(from({5, 40, 12, 99, 3}), 2) == {99, 40}
top_k(from({7, 7, 7}), 2) == {7, 7}
top_k(from({1, 2}), 5) == {2, 1}
top_k(from({}), 3).empty()
top_k(from({4, 5}), 0).empty()
int left = 100000;
allocs_in([&] { top_k([&]() -> std::optional<int> { if (left == 0) return std::nullopt; return --left % 9973; }, 3); }) <= 8  // do not keep all trades
```

### Question
Of 5, 40, 12, 99, 3 the two largest are 99 and 40. The Python starter gives the right result, but it keeps everything.

### Logic
1. Keep the best `k` so far in a heap with the **smallest** on top.
2. While there are fewer than `k`, put every trade in.
3. After that, compare each new trade with the smallest of the best. If it is not larger, forget it. If it is, replace the smallest.
4. At the end sort the `k` survivors.
5. Do not forget `k = 0`: then there is no smallest to compare with.

### Code
```py
import heapq

def top_k(trades, k):
    if k == 0:
        return []
    best = []
    for t in trades:
        if len(best) < k:
            heapq.heappush(best, t)
        elif t > best[0]:
            heapq.heapreplace(best, t)
    return sorted(best, reverse=True)
```
```cpp
#include <algorithm>
#include <queue>

std::vector<int> top_k(Stream next, std::size_t k) {
    std::vector<int> best;
    if (k == 0) return best;
    const std::greater<int> smallest_on_top;
    while (const auto t = next()) {
        if (best.size() < k) {
            best.push_back(*t);
            std::push_heap(best.begin(), best.end(), smallest_on_top);
        } else if (*t > best.front()) {
            std::pop_heap(best.begin(), best.end(), smallest_on_top);
            best.back() = *t;
            std::push_heap(best.begin(), best.end(), smallest_on_top);
        }
    }
    std::sort(best.begin(), best.end(), std::greater{});
    return best;
}
```
`heapq.nlargest(k, trades)` does the same in one call. In C++ `std::push_heap` and `std::pop_heap` turn a plain vector into a heap, so you can still sort it at the end.

## The mean that forgets nothing
medium | 9 | streams, variance

Write a class `Running` with `add(x)`, `mean()` and `stdev()`, the standard deviation with a division by `n - 1`. It must not store the values. Before the first value the mean is 0, and with fewer than two values the deviation is 0. It must stay exact for large numbers close to each other.

```py starter
class Running:
    def __init__(self):
        self.n = self.total = self.squares = 0

    def add(self, x):
        self.n += 1
        self.total += x
        self.squares += x * x

    def mean(self):
        return self.total / self.n if self.n else 0

    def stdev(self):
        if self.n < 2:
            return 0
        return max(0, (self.squares - self.total ** 2 / self.n) / (self.n - 1)) ** 0.5
```
```py tests
r = Running()
r.mean() == 0
r.add(101.0)
r.stdev() == 0
r.add(99.0); r.add(103.0); r.add(97.0)
near(r.mean(), 100)
near(r.stdev(), 2.581988897, 1e-8)
big = Running()
for x in (1e9 + 0.1, 1e9 + 0.2, 1e9 + 0.3): big.add(x)
near(big.stdev(), 0.1, 1e-6)  # the naive formula fails here
```
```cpp starter
#include <cmath>

class Running {
public:
    void add(double x) { ++n_; total_ += x; squares_ += x * x; }
    double mean() const { return n_ ? total_ / n_ : 0; }
    double stdev() const { return n_ < 2 ? 0 : std::sqrt(std::fmax(0, (squares_ - total_ * total_ / n_) / (n_ - 1))); }

private:
    long long n_ = 0;
    double total_ = 0, squares_ = 0;
};
```
```cpp tests
Running r;
r.mean() == 0
r.add(101);
r.stdev() == 0
r.add(99), r.add(103), r.add(97);
near(r.mean(), 100)
near(r.stdev(), 2.581988897, 1e-8)
Running big;
for (double x : {1e9 + 0.1, 1e9 + 0.2, 1e9 + 0.3}) big.add(x);
near(big.stdev(), 0.1, 1e-6)  // the naive formula fails here
```

### Question
The three large values differ by 0.1, so the deviation is 0.1. Their squares are around a billion billion. A `double` has about 16 digits, so the differences you are looking for are gone.

### Logic
1. Keep three numbers: the count, the mean, and the sum of the squared distances from the mean.
2. For a new value, compute its distance from the **old** mean.
3. Move the mean by this distance divided by the new count.
4. Add to the sum: distance from the old mean times distance from the new mean. This product is exactly the amount by which the sum grows.
5. The deviation is the root of the sum divided by `n - 1`.

All numbers stay small, because you work with distances and never with the squares of the values.

### Code
```py
class Running:
    def __init__(self):
        self.n = 0
        self.centre = 0.0
        self.spread = 0.0

    def add(self, x):
        self.n += 1
        before = x - self.centre
        self.centre += before / self.n
        self.spread += before * (x - self.centre)

    def mean(self):
        return self.centre

    def stdev(self):
        return (self.spread / (self.n - 1)) ** 0.5 if self.n > 1 else 0
```
```cpp
#include <cmath>

class Running {
public:
    void add(double x) {
        ++n_;
        const double before = x - mean_;
        mean_ += before / n_;
        spread_ += before * (x - mean_);
    }
    double mean() const { return mean_; }
    double stdev() const { return n_ < 2 ? 0 : std::sqrt(spread_ / (n_ - 1)); }

private:
    long long n_ = 0;
    double mean_ = 0, spread_ = 0;
};
```
For a window that moves, you also have to take old values out again. The same formulas run backwards. For numbers that fade out slowly, use exponential weights, which need no window at all.

## The median of a stream
medium | 12 | two heaps, streams

Write a class `Median` with `add(x)` and `value()`. The value is the median of all numbers so far: the middle one, or the average of the two in the middle. `add` must take O(log n). Before the first number the value is nothing (`None`, `std::nullopt`).

```py starter
class Median:
    def __init__(self):
        self.data = []

    def add(self, x):
        self.data.append(x)

    def value(self):
        if not self.data:
            return None
        s = sorted(self.data)
        n = len(s)
        return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2
```
```py tests
m = Median()
m.value() == None
m.add(5)
m.value() == 5
m.add(1)
m.value() == 3
m.add(9)
m.value() == 5
m.add(9); m.add(9)
m.value() == 9
def day(n):
    x = Median()
    for i in range(n):
        x.add((i * 7919) % 10007)
        x.value()
within(0.6, lambda: day(4000))
```
```cpp starter
#include <algorithm>
#include <optional>
#include <vector>

class Median {
public:
    void add(double x) { data_.push_back(x); }
    std::optional<double> value() const {
        if (data_.empty()) return std::nullopt;
        std::vector<double> s = data_;
        std::sort(s.begin(), s.end());
        const std::size_t n = s.size();
        return n % 2 ? s[n / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
    }

private:
    std::vector<double> data_;
};
```
```cpp tests
Median m;
m.value() == std::nullopt
m.add(5);
m.value() == 5.0
m.add(1);
m.value() == 3.0
m.add(9);
m.value() == 5.0
m.add(9), m.add(9);
m.value() == 9.0
within(300, [] { Median x; for (int i = 0; i < 20000; ++i) { x.add((i * 7919LL) % 10007); x.value(); } })
```

### Question
After 5, 1, 9 the median is 5. After two more nines the sorted numbers are 1, 5, 9, 9, 9, and the median is 9. The starter sorts everything for each question.

### Logic
1. Split the numbers into a lower and an upper half. Keep the lower half in a heap with the **largest** on top, the upper half in one with the **smallest** on top.
2. For a new number: put it into the lower half, take out the largest there, and put that into the upper half. Now every number is on the right side.
3. If the upper half has become larger than the lower one, move its smallest back. So the lower half is as large as the upper one, or has one more.
4. If the lower half is larger, its top is the median. Otherwise it is the average of the two tops.

### Code
```py
import heapq

class Median:
    def __init__(self):
        self.low = []        # negative numbers, so the largest is on top
        self.high = []

    def add(self, x):
        heapq.heappush(self.high, -heapq.heappushpop(self.low, -x))
        if len(self.high) > len(self.low):
            heapq.heappush(self.low, -heapq.heappop(self.high))

    def value(self):
        if not self.low:
            return None
        if len(self.low) > len(self.high):
            return -self.low[0]
        return (self.high[0] - self.low[0]) / 2
```
```cpp
#include <functional>
#include <optional>
#include <queue>
#include <vector>

class Median {
public:
    void add(double x) {
        low_.push(x);
        high_.push(low_.top());
        low_.pop();
        if (high_.size() > low_.size()) {
            low_.push(high_.top());
            high_.pop();
        }
    }
    std::optional<double> value() const {
        if (low_.empty()) return std::nullopt;
        if (low_.size() > high_.size()) return low_.top();
        return (low_.top() + high_.top()) / 2;
    }

private:
    std::priority_queue<double> low_;
    std::priority_queue<double, std::vector<double>, std::greater<>> high_;
};
```
The path "in at the bottom, out at the top, over to the other side" needs no `if` to decide where a number belongs. That removes most of the ways to get this wrong.

## Join the files cheaply
medium | 9 | heaps, greedy

You have a sorted file for each hour and want one for the whole day. Merging two files costs as much as their sizes together, and the result is a new file. Write `merge_cost(sizes)`, which returns the smallest possible total cost of ending with one file.

```py starter
def merge_cost(sizes):
    total = cost = 0
    for i, s in enumerate(sizes):
        total += s
        if i:
            cost += total
    return cost
```
```py tests
merge_cost([4, 3, 2, 6]) == 29  # 2+3, 4+5, 6+9
merge_cost([1, 100, 1]) == 104
merge_cost([5]) == 0
merge_cost([]) == 0
merge_cost([1, 1, 1, 1]) == 8
within(1.5, lambda: merge_cost(list(range(1, 100000))))
```
```cpp starter
#include <vector>

long long merge_cost(const std::vector<int>& sizes) {
    long long total = 0, cost = 0;
    for (std::size_t i = 0; i < sizes.size(); ++i) {
        total += sizes[i];
        if (i) cost += total;
    }
    return cost;
}
```
```cpp tests
merge_cost({4, 3, 2, 6}) == 29  // 2+3, 4+5, 6+9
merge_cost({1, 100, 1}) == 104
merge_cost({5}) == 0
merge_cost({}) == 0
merge_cost({1, 1, 1, 1}) == 8
std::vector<int> many(100000);
std::iota(many.begin(), many.end(), 1);
within(300, [&] { merge_cost(many); })
```

### Question
4, 3, 2, 6: merge 2 and 3 for 5, then 4 and 5 for 9, then 6 and 9 for 15. Together 29. Merging from left to right would cost 7 + 9 + 15 = 31.

### Logic
1. A file that is merged early is copied again in every later merge. So the small ones should go first and the large ones last.
2. Always merge the **two smallest** files. The result goes back to the others.
3. You need the two smallest again and again while new files arrive. That is a heap.
4. Add up the sizes of all results. Stop when one file is left.

### Code
```py
import heapq

def merge_cost(sizes):
    heap = list(sizes)
    heapq.heapify(heap)
    cost = 0
    while len(heap) > 1:
        both = heapq.heappop(heap) + heapq.heappop(heap)
        cost += both
        heapq.heappush(heap, both)
    return cost
```
```cpp
#include <functional>
#include <queue>
#include <vector>

long long merge_cost(const std::vector<int>& sizes) {
    std::priority_queue<long long, std::vector<long long>, std::greater<>> heap(sizes.begin(), sizes.end());
    long long cost = 0;
    while (heap.size() > 1) {
        const long long a = heap.top();
        heap.pop();
        const long long both = a + heap.top();
        heap.pop();
        cost += both;
        heap.push(both);
    }
    return cost;
}
```
The same greedy step builds the Huffman code, which is part of zip files. Rare letters are merged first and get the long codes.

## Before the bell
hard | 15 | heaps, greedy, scheduling

One machine runs jobs one after the other, starting at time 0. Each job is `(length, deadline)` and counts only if it is finished at or before its deadline. Write `most_in_time(jobs)`, which returns how many jobs can be finished in time at most.

```py starter
def most_in_time(jobs):
    now = done = 0
    for length, deadline in sorted(jobs, key=lambda j: j[1]):
        if now + length <= deadline:
            now += length
            done += 1
    return done
```
```py tests
most_in_time([(100, 200), (200, 1300), (1000, 1250), (2000, 3200)]) == 3
most_in_time([(5, 5), (2, 6), (2, 7), (2, 8)]) == 3  # leave out the long first one
most_in_time([(3, 2)]) == 0
most_in_time([]) == 0
most_in_time([(1, 2), (1, 2), (1, 2)]) == 2
most_in_time([(10, 10), (3, 11), (3, 12), (3, 13), (3, 14)]) == 4
```
```cpp given
#include <utility>
#include <vector>

using Job = std::pair<int, int>;                    // length, deadline
```
```cpp starter
#include <algorithm>

int most_in_time(std::vector<Job> jobs) {
    std::sort(jobs.begin(), jobs.end(), [](const Job& a, const Job& b) { return a.second < b.second; });
    int now = 0, done = 0;
    for (const auto& [length, deadline] : jobs)
        if (now + length <= deadline) { now += length; ++done; }
    return done;
}
```
```cpp tests
most_in_time({{100, 200}, {200, 1300}, {1000, 1250}, {2000, 3200}}) == 3
most_in_time({{5, 5}, {2, 6}, {2, 7}, {2, 8}}) == 3  // leave out the long first one
most_in_time({{3, 2}}) == 0
most_in_time({}) == 0
most_in_time({{1, 2}, {1, 2}, {1, 2}}) == 2
most_in_time({{10, 10}, {3, 11}, {3, 12}, {3, 13}, {3, 14}}) == 4
```

### Question
Jobs (5, 5), (2, 6), (2, 7), (2, 8). If you take the first one, you are at 5 and only the last fits after it, at 7. Without it, all three others fit.

### Logic
1. Go through the jobs in the order of their deadlines. For any set of jobs, this order is the safest one.
2. Take **every** job at first, and add its length to the time.
3. If the time is now past this job's deadline, you have taken one too many. Throw out the **longest** job you have taken so far. The number of jobs stays the same as before this one, and you gain as much time as possible.
4. "The longest one so far" is the top of a heap.
5. The answer is the number of jobs left in the heap.

The point is that you may regret an earlier decision. A heap makes regret cheap.

### Code
```py
import heapq

def most_in_time(jobs):
    taken = []           # negative lengths, so the longest is on top
    now = 0
    for length, deadline in sorted(jobs, key=lambda j: j[1]):
        heapq.heappush(taken, -length)
        now += length
        if now > deadline:
            now += heapq.heappop(taken)
    return len(taken)
```
```cpp
#include <algorithm>
#include <queue>

int most_in_time(std::vector<Job> jobs) {
    std::sort(jobs.begin(), jobs.end(), [](const Job& a, const Job& b) { return a.second < b.second; });
    std::priority_queue<int> taken;
    long long now = 0;
    for (const auto& [length, deadline] : jobs) {
        taken.push(length);
        now += length;
        if (now > deadline) {
            now -= taken.top();
            taken.pop();
        }
    }
    return static_cast<int>(taken.size());
}
```
After throwing one out, all jobs are in time again: the new job is at least not longer than the one that left, or it is the one that left. Try to say this argument in your own words. That is what a good answer sounds like.
