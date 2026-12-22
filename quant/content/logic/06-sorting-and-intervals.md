---
title: Sorting and intervals
about: Put things in order first, and many questions answer themselves
minutes: 30
---
After sorting, equal things stand next to each other, the largest are at one end, and conflicts can only happen between neighbours. If a question seems to need every pair, ask what would be easy if the data were sorted. The cost, O(n log n), is nearly always fine.

## Sort by what?

The whole art is choosing the key. A tuple sorts by its first part, then by the second:

```py run
trades = [("MSFT", 50, 410), ("AAPL", 100, 190), ("AAPL", 20, 191)]

print(sorted(trades, key=lambda t: t[1] * t[2], reverse=True)[0])     # largest money first
print(sorted(trades, key=lambda t: (t[0], -t[1])))                    # by symbol, then large to small
```
```out
('MSFT', 50, 410)
[('AAPL', 100, 190), ('AAPL', 20, 191), ('MSFT', 50, 410)]
```

A minus sign turns the direction around for numbers. Python's sort keeps the order of equal elements. So you can also sort twice, first by the less important key.

## Intervals

Trading halts, open orders, positions, jobs: all of these have a start and an end. Two rules cover most questions. First decide whether the end belongs to the interval. Here it does not: 9 to 10 and 10 to 11 touch, but do not overlap. Second, two intervals overlap exactly when each one starts before the other ends.

## Merge what overlaps

Sort by start. Then the next interval either overlaps the **last** merged one, or nothing that came before:

```py run
halts = [(13, 14), (9, 10), (10, 11), (13, 16), (12, 13)]

merged = []
for start, end in sorted(halts):
    if merged and start <= merged[-1][1]:
        merged[-1][1] = max(merged[-1][1], end)       # stretch the last one
    else:
        merged.append([start, end])
print(merged)
```
```out
[[9, 11], [12, 16]]
```

Without the `max` a short interval inside a long one would shorten it.

## Walk along the time line

How many orders are open at the same time, at most? Forget the intervals and look at the **events**: at each start one more, at each end one less:

```py run
orders = [(1, 5), (2, 4), (4, 6), (4, 8)]

events = []
for start, end in orders:
    events.append((start, 1))
    events.append((end, -1))
events.sort()
now = most = 0
for time, change in events:
    now += change
    most = max(most, now)
    print(time, now)
print("at most", most)
```
```out
1 1
2 2
4 1
4 2
4 3
5 2
6 1
8 0
at most 3
```

At time 4 one order ends and two begin. Because -1 sorts before +1, the end is counted first, which is right if the end does not belong to the interval. If it does belong, count the starts first.

## Choose as many as possible

You have one machine and many jobs with fixed times. Which ones do you take to run as many as possible? Take the job that **ends first**, then the next one that fits, and so on. A job that ends early leaves the most room for the others. Taking the shortest one, or the one that starts first, sounds just as good and is wrong.

Choosing the best looking step again and again is called a **greedy** method. It is short and fast, but you need a reason why it cannot go wrong. If you do not find one within a minute, look for a counterexample.

| Question | Sort by | Then |
|---|---|---|
| merge, gaps, total time | start | compare with the last end |
| how many at once | events | running count |
| as many as possible without overlap | end | take it if it fits |
| fewest machines | start | heap of end times, or the running count |
| closest pair, doubles | value | compare neighbours |

> Before you code, ask: "Can the intervals touch? Is the end included? Is the input sorted?" These three questions show experience, and the answers change the code.

# Practice

## Merge the trading halts
easy | 9 | intervals, sorting

Several sources report trading halts as pairs of start and end. Write `merge_halts(halts)`, which joins halts that overlap or touch and returns the result sorted by start.

```py starter
def merge_halts(halts):
    return sorted(halts)
```
```py tests
merge_halts([(13, 14), (9, 10), (10, 11), (13, 16)]) == [(9, 11), (13, 16)]
merge_halts([(1, 10), (2, 3)]) == [(1, 10)]  # one inside the other
merge_halts([]) == []
merge_halts([(5, 6)]) == [(5, 6)]
merge_halts([(1, 2), (4, 5), (2, 4)]) == [(1, 5)]
```
```cpp given
#include <utility>
#include <vector>

using Interval = std::pair<int, int>;
```
```cpp starter
std::vector<Interval> merge_halts(std::vector<Interval> halts) {
    return halts;
}
```
```cpp tests
merge_halts({{13, 14}, {9, 10}, {10, 11}, {13, 16}}) == {{9, 11}, {13, 16}}
merge_halts({{1, 10}, {2, 3}}) == {{1, 10}}  // one inside the other
merge_halts({}).empty()
merge_halts({{5, 6}}) == {{5, 6}}
merge_halts({{1, 2}, {4, 5}, {2, 4}}) == {{1, 5}}
```

### Question
9 to 10 and 10 to 11 touch, so they become 9 to 11. 13 to 14 lies inside 13 to 16.

### Logic
1. Sort by start.
2. Look at each halt and compare it with the last one in the result.
3. If it starts at or before the end of the last one, they belong together. The new end is the **later** of the two ends.
4. Otherwise it begins a new entry.

After sorting, a halt can never reach back to an entry before the last one.

### Code
```py
def merge_halts(halts):
    merged = []
    for start, end in sorted(halts):
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))
    return merged
```
```cpp
#include <algorithm>

std::vector<Interval> merge_halts(std::vector<Interval> halts) {
    std::sort(halts.begin(), halts.end());
    std::vector<Interval> merged;
    for (const auto& [start, end] : halts) {
        if (!merged.empty() && start <= merged.back().second)
            merged.back().second = std::max(merged.back().second, end);
        else
            merged.emplace_back(start, end);
    }
    return merged;
}
```
The test with one interval inside another finds the most common mistake, taking the new end without `max`.

## When was nobody quoting
medium | 9 | intervals, gaps

Each quote is valid from its start until just before its end. Write `gaps(quotes, opening, closing)`, which returns the parts of the day without any valid quote, as pairs sorted by time. Quotes can begin before the opening and end after the closing.

```py starter
def gaps(quotes, opening, closing):
    return []
```
```py tests
gaps([(10, 12), (11, 13), (15, 16)], 9, 17) == [(9, 10), (13, 15), (16, 17)]
gaps([], 9, 17) == [(9, 17)]
gaps([(8, 18)], 9, 17) == []
gaps([(9, 12), (12, 17)], 9, 17) == []  # they touch, so there is no gap
gaps([(10, 16), (11, 12)], 9, 17) == [(9, 10), (16, 17)]  # one inside the other
gaps([(5, 6), (20, 22)], 9, 17) == [(9, 17)]  # both outside
```
```cpp given
#include <utility>
#include <vector>

using Interval = std::pair<int, int>;
```
```cpp starter
std::vector<Interval> gaps(std::vector<Interval> quotes, int opening, int closing) {
    return {};
}
```
```cpp tests
gaps({{10, 12}, {11, 13}, {15, 16}}, 9, 17) == {{9, 10}, {13, 15}, {16, 17}}
gaps({}, 9, 17) == {{9, 17}}
gaps({{8, 18}}, 9, 17).empty()
gaps({{9, 12}, {12, 17}}, 9, 17).empty()  // they touch, so there is no gap
gaps({{10, 16}, {11, 12}}, 9, 17) == {{9, 10}, {16, 17}}  // one inside the other
gaps({{5, 6}, {20, 22}}, 9, 17) == {{9, 17}}  // both outside
```

### Question
Quotes from 10 to 13 and from 15 to 16, a day from 9 to 17. Nobody quoted from 9 to 10, from 13 to 15 and from 16 to 17.

### Logic
1. Remember up to which time the day is covered. At the start that is the opening.
2. Go through the quotes sorted by start. If a quote starts later than the covered time, there is a gap in between. It must not reach beyond the closing.
3. Then move the covered time to the end of the quote, if that is later.
4. At the end there may be a gap between the covered time and the closing.

### Code
```py
def gaps(quotes, opening, closing):
    out = []
    covered = opening
    for start, end in sorted(quotes):
        start = min(start, closing)
        if start > covered:
            out.append((covered, start))
        covered = max(covered, end)
    if covered < closing:
        out.append((covered, closing))
    return out
```
```cpp
#include <algorithm>

std::vector<Interval> gaps(std::vector<Interval> quotes, int opening, int closing) {
    std::sort(quotes.begin(), quotes.end());
    std::vector<Interval> out;
    int covered = opening;
    for (auto [start, end] : quotes) {
        start = std::min(start, closing);
        if (start > covered) out.emplace_back(covered, start);
        covered = std::max(covered, end);
    }
    if (covered < closing) out.emplace_back(covered, closing);
    return out;
}
```
This is the merge from the question before, without storing the merged list. Often you need only the last element of a list that you were about to build.

## Most orders at once
medium | 9 | events, running count

Each order is open from its start until just before its end. Write `most_open(orders)`, which returns the largest number of orders that are open at the same time.

```py starter
def most_open(orders):
    return len(orders)
```
```py tests
most_open([(1, 5), (2, 4), (4, 6), (4, 8)]) == 3
most_open([(1, 2), (2, 3), (3, 4)]) == 1  # each ends when the next begins
most_open([(1, 10), (2, 9), (3, 8)]) == 3
most_open([]) == 0
most_open([(5, 6), (5, 6)]) == 2
within(1.5, lambda: most_open([(i, i + 50000) for i in range(100000)]))
```
```cpp given
#include <utility>
#include <vector>

using Interval = std::pair<int, int>;
```
```cpp starter
int most_open(const std::vector<Interval>& orders) {
    return static_cast<int>(orders.size());
}
```
```cpp tests
most_open({{1, 5}, {2, 4}, {4, 6}, {4, 8}}) == 3
most_open({{1, 2}, {2, 3}, {3, 4}}) == 1  // each ends when the next begins
most_open({{1, 10}, {2, 9}, {3, 8}}) == 3
most_open({}) == 0
most_open({{5, 6}, {5, 6}}) == 2
std::vector<Interval> many;
for (int i = 0; i < 100000; ++i) many.emplace_back(i, i + 50000);
within(600, [&] { most_open(many); })
```

### Question
At time 4 the order from 2 to 4 has just ended, and two new ones begin. Together with the first one, three are open.

### Logic
1. Turn every order into two events: at the start one more, at the end one less.
2. Sort the events by time. At the same time, the ends come first, because an order is no longer open at its end.
3. Go through them with a running count and remember the highest value.

If you write the change as -1 and +1, sorting the pairs puts the ends first by itself.

### Code
```py
def most_open(orders):
    events = []
    for start, end in orders:
        events.append((start, 1))
        events.append((end, -1))
    now = most = 0
    for _, change in sorted(events):
        now += change
        most = max(most, now)
    return most
```
```cpp
#include <algorithm>

int most_open(const std::vector<Interval>& orders) {
    std::vector<Interval> events;
    events.reserve(orders.size() * 2);
    for (const auto& [start, end] : orders) {
        events.emplace_back(start, 1);
        events.emplace_back(end, -1);
    }
    std::sort(events.begin(), events.end());
    int now = 0, most = 0;
    for (const auto& [time, change] : events) {
        now += change;
        most = std::max(most, now);
    }
    return most;
}
```
The same count answers "how many machines do I need", "what was the largest exposure of the day" and "how many meeting rooms", which is the name you find it under.

## The most jobs on one machine
medium | 9 | greedy, intervals

A machine can run one backtest at a time. Each has a fixed start and end, and one may begin at the moment another ends. Write `most_jobs(jobs)`, which returns how many you can run at most.

```py starter
def most_jobs(jobs):
    done, free = 0, 0
    for start, end in sorted(jobs):
        if start >= free:
            done, free = done + 1, end
    return done
```
```py tests
most_jobs([(1, 10), (2, 3), (4, 5)]) == 2  # skip the long one
most_jobs([(1, 3), (2, 4), (3, 5)]) == 2
most_jobs([(1, 5), (4, 7), (6, 10)]) == 2  # the shortest one is the wrong start
most_jobs([]) == 0
most_jobs([(1, 2), (1, 2), (1, 2)]) == 1
```
```cpp given
#include <utility>
#include <vector>

using Interval = std::pair<int, int>;
```
```cpp starter
#include <algorithm>

int most_jobs(std::vector<Interval> jobs) {
    std::sort(jobs.begin(), jobs.end());
    int done = 0, free = 0;
    for (const auto& [start, end] : jobs)
        if (start >= free) { ++done; free = end; }
    return done;
}
```
```cpp tests
most_jobs({{1, 10}, {2, 3}, {4, 5}}) == 2  // skip the long one
most_jobs({{1, 3}, {2, 4}, {3, 5}}) == 2
most_jobs({{1, 5}, {4, 7}, {6, 10}}) == 2  // the shortest one is the wrong start
most_jobs({}) == 0
most_jobs({{1, 2}, {1, 2}, {1, 2}}) == 1
```

### Question
The starter takes the job that starts first. With 1 to 10, 2 to 3 and 4 to 5 that blocks the machine the whole time, although two jobs were possible.

### Logic
1. After choosing a job, the only thing that matters is when the machine is free again.
2. So among all jobs that you could take next, the one that **ends first** leaves the most room. No other choice can do better: exchange any first job for the one that ends earliest, and everything after it still fits.
3. Sort by end. Take each job that starts at or after the time the machine is free.

### Code
```py
def most_jobs(jobs):
    done, free = 0, float('-inf')
    for start, end in sorted(jobs, key=lambda j: j[1]):
        if start >= free:
            done += 1
            free = end
    return done
```
```cpp
#include <algorithm>
#include <climits>

int most_jobs(std::vector<Interval> jobs) {
    std::sort(jobs.begin(), jobs.end(), [](const Interval& a, const Interval& b) { return a.second < b.second; });
    int done = 0, free = INT_MIN;
    for (const auto& [start, end] : jobs)
        if (start >= free) { ++done; free = end; }
    return done;
}
```
The step "exchange the first choice, and nothing gets worse" is the standard proof for greedy methods. If the jobs had different values, the exchange would no longer be harmless, and you would need dynamic programming.

## How different are two rankings
hard | 15 | merge sort, counting inversions

Your model ranks stocks, and later you see their real order. Written as numbers, `ranks[i]` is the true rank of the stock that you put at place `i`. Count the pairs that are in the wrong order: write `wrong_pairs(ranks)`, which returns how many pairs `i < j` have `ranks[i] > ranks[j]`. It must be fast for 100,000 stocks.

```py starter
def wrong_pairs(ranks):
    return sum(ranks[i] > ranks[j] for i in range(len(ranks)) for j in range(i + 1, len(ranks)))
```
```py tests
wrong_pairs([1, 2, 3]) == 0
wrong_pairs([3, 2, 1]) == 3  # every pair is wrong
wrong_pairs([2, 1, 3]) == 1
wrong_pairs([1, 1, 1]) == 0  # equal is not wrong
wrong_pairs([]) == 0
wrong_pairs([4, 3, 2, 1, 5]) == 6
within(0.5, lambda: wrong_pairs(list(range(6000, 0, -1))))
wrong_pairs(list(range(6000, 0, -1))) == 17997000
```
```cpp starter
#include <vector>

long long wrong_pairs(std::vector<int> ranks) {
    long long count = 0;
    for (std::size_t i = 0; i < ranks.size(); ++i)
        for (std::size_t j = i + 1; j < ranks.size(); ++j) count += ranks[i] > ranks[j];
    return count;
}
```
```cpp tests
wrong_pairs({1, 2, 3}) == 0
wrong_pairs({3, 2, 1}) == 3  // every pair is wrong
wrong_pairs({2, 1, 3}) == 1
wrong_pairs({1, 1, 1}) == 0  // equal is not wrong
wrong_pairs({}) == 0
wrong_pairs({4, 3, 2, 1, 5}) == 6
std::vector<int> back(60000);
std::iota(back.rbegin(), back.rend(), 0);
within(300, [&] { wrong_pairs(back); })
wrong_pairs(back) == 1799970000
```

### Question
In 2, 1, 3 only the pair 2 and 1 is in the wrong order. In 3, 2, 1 all three pairs are.

### Logic
1. Cut the list into two halves. Each wrong pair is either inside the left half, inside the right half, or has one member in each.
2. The first two kinds are the same question for shorter lists. Let the function answer it.
3. For the third kind, it does not matter how each half is ordered inside. So sort both halves.
4. Now merge them. When you take an element from the **right** half, it is smaller than everything that is still waiting in the left half. All these are wrong pairs, so add their number at once.
5. This is merge sort with one extra line. It takes O(n log n).

### Code
```py
def wrong_pairs(ranks):
    def go(a):
        if len(a) < 2:
            return a, 0
        mid = len(a) // 2
        left, x = go(a[:mid])
        right, y = go(a[mid:])
        out, count, i = [], x + y, 0
        for r in right:
            while i < len(left) and left[i] <= r:
                out.append(left[i])
                i += 1
            count += len(left) - i
            out.append(r)
        return out + left[i:], count

    return go(list(ranks))[1]
```
```cpp
#include <algorithm>
#include <vector>

long long count_and_sort(std::vector<int>& a, std::vector<int>& spare, std::size_t from, std::size_t to) {
    if (to - from < 2) return 0;
    const std::size_t mid = from + (to - from) / 2;
    long long count = count_and_sort(a, spare, from, mid) + count_and_sort(a, spare, mid, to);
    std::size_t i = from, j = mid, k = from;
    while (i < mid || j < to) {
        if (j == to || (i < mid && a[i] <= a[j])) {
            spare[k++] = a[i++];
        } else {
            count += mid - i;
            spare[k++] = a[j++];
        }
    }
    std::copy(spare.begin() + from, spare.begin() + to, a.begin() + from);
    return count;
}

long long wrong_pairs(std::vector<int> ranks) {
    std::vector<int> spare(ranks.size());
    return count_and_sort(ranks, spare, 0, ranks.size());
}
```
Kendall's tau, a rank correlation, is this count in other units: 1 minus four times the wrong pairs, divided by `n * (n - 1)`. A model without any skill gets half of the pairs wrong.
