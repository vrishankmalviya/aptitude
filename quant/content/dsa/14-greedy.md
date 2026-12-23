---
title: Greedy
about: When the best next step is enough, how to be sure, and how to find the case where it is not
minutes: 20
---
A greedy method always takes what looks best right now and never changes its mind. When it works, it is short, fast and easy to write. The hard part is to know **when** it works. This module shows how to test this in two minutes, and the patterns where it is safe.

| Word | In plain words |
|---|---|
| greedy | Take the best next step, never go back |
| counterexample | One small input for which a method gives a wrong answer |
| exchange argument | Show that any other solution can be changed into the greedy one without getting worse |

## It works, or it does not

Pay an amount with as few coins as possible: always take the largest coin that fits.

```py run
def greedy(amount, coins):
    used = []
    for coin in sorted(coins, reverse=True):
        while amount >= coin:
            amount -= coin
            used.append(coin)
    return used

print(greedy(63, [50, 20, 10, 5, 2, 1]))
print(greedy(60, [50, 30, 1]))
```
```out
[50, 10, 2, 1]
[50, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
```

The second answer has 11 coins, but 30 + 30 has two. One step that looked good made the rest expensive. For the coins of real currencies the method works, for other sets it does not.

So the first thing to do with every greedy idea: **look for a small counterexample**. By hand with 3 or 4 elements, or by a program that compares with "try everything":

```py run
from itertools import product

def best(amount, coins):
    for n in range(amount + 1):
        for used in product(coins, repeat=n):
            if sum(used) == amount:
                return n

for coins in [[1, 2, 5], [1, 3, 4]]:
    def count(amount):
        left, n = amount, 0
        for c in sorted(coins, reverse=True):
            n += left // c
            left %= c
        return n
    wrong = [a for a in range(1, 15) if count(a) != best(a, coins)]
    print(coins, "wrong for", wrong)
```
```out
[1, 2, 5] wrong for []
[1, 3, 4] wrong for [6, 10, 14]
```

This takes two minutes and is worth a lot in an interview: "Before I trust this, let me look for a counterexample."

## Sort first, then take

Most greedy methods are: sort by the right criterion, then go through once. The whole question is, by **which** criterion.

As many auctions as possible, you can only watch one at a time. Take the one that **ends first**, then the next one that starts after it:

```py run
auctions = [("A", 9, 16), ("B", 10, 11), ("C", 11, 12), ("D", 10, 13), ("E", 12, 14)]
free, plan = 0, []
for name, start, end in sorted(auctions, key=lambda a: a[2]):
    if start >= free:
        plan.append(name)
        free = end
print(plan)
```
```out
['B', 'C', 'E']
```

Why is this safe? Take any best plan. Replace its first auction by the one that ends first of all. It ends no later, so everything after it still fits, and the number is the same. So there is a best plan that begins with the greedy choice. The same argument works for the rest. This is the **exchange argument**, and it is all the proof you need.

"The shortest first" or "the earliest start first" sound just as good, and both are wrong.

## Compare two neighbours

What order is best if jobs are done one after the other? Look at two neighbours only. If swapping them does not make it better, for any two, the order is right.

Orders wait in a line. Order i takes `time[i]` and costs `cost[i]` per minute until it is done. If a is directly before b, then b waits `time[a]` longer. If b is first, a waits `time[b]` longer. So a should be first if `time[a] * cost[b] < time[b] * cost[a]`:

```py run
from itertools import permutations

jobs = [(3, 1), (1, 5), (2, 4)]          # (time, cost per minute)

def total(order):
    now, sum_ = 0, 0
    for time, cost in order:
        now += time
        sum_ += now * cost
    return sum_

rule = sorted(jobs, key=lambda j: j[0] / j[1])
print(rule, total(rule), "best of all:", min(total(p) for p in permutations(jobs)))
```
```out
[(1, 5), (2, 4), (3, 1)] 23 best of all: 23
```

## Take back what turned out bad

Some problems need one small step back. Take everything first, and keep it in a **heap**. When a limit is broken, throw out the worst one so far.

You have tasks with a deadline and a value, each takes one day. Which ones do you do?

```py run
import heapq

tasks = [(1, 40), (1, 60), (2, 30), (3, 10), (3, 90), (3, 50)]   # (last possible day, value)
chosen = []
for day, value in sorted(tasks):
    heapq.heappush(chosen, value)
    if len(chosen) > day:
        heapq.heappop(chosen)            # one too many until this day: drop the least valuable
print(sum(chosen), sorted(chosen))
```
```out
200 [50, 60, 90]
```

"Add, and if it is too much, drop the worst" is worth remembering. It turns many questions that look like trying all combinations into O(n log n).

> When greedy fails, the usual next step is dynamic programming: do not choose, but compare all choices with the help of a table. The next module does this.

# Practice

## Greedy or not
easy | 5 | greedy
kind: match
part: It works, or it does not
labels: greedy is right | greedy can fail

```pairs
Buy fractions of assets, best value per dollar first, until the money is gone => greedy is right | Because you may cut the last one, no money is wasted.
The same, but only whole lots can be bought => greedy can fail | The best lot can leave money over that two others would use fully.
Connect all data centres, always the cheapest line that connects something new => greedy is right | Kruskal's method, it is proven.
Fill an order with lots of 1, 3 and 4 with as few fills as possible, largest first => greedy can fail | For 6 it takes 4 + 1 + 1, but 3 + 3 is better.
Walk through a grid of costs, always to the cheaper neighbour => greedy can fail | A cheap step can lead into an expensive corner.
```

For which task does the greedy method always find the best answer?

### Question
Can a good first step make the rest worse than another first step would?

### Logic
1. Try two or three small cases against each rule.
2. "Whole pieces only" is a typical sign that greedy fails.
3. If you can cut the last piece, it usually works.

### Code
The first two lines are the famous pair: fractional knapsack and 0-1 knapsack.

## Find the counterexample
medium | 8 | greedy, counterexample
part: It works, or it does not

A colleague wants to split trades between two accounts as evenly as possible, and says: "Go from the largest to the smallest, and always give the trade to the account that has less." Write `greedy_gap(sizes)`: the difference between the two accounts with this method. Then look at the tests: how far is it from the best split?

```py starter
def greedy_gap(sizes):
    return 0
```
```py tests
greedy_gap([8, 7, 6, 5, 4]) == 4  # the best split is 8 + 7 and 6 + 5 + 4, a gap of 0
greedy_gap([4, 3, 3]) == 2
greedy_gap([5]) == 5
greedy_gap([]) == 0
greedy_gap([1, 1, 10]) == 8
greedy_gap([3, 3, 2, 2, 2]) == 2  # 3 + 3 and 2 + 2 + 2 would be 0
```
```cpp starter
#include <vector>

int greedy_gap(std::vector<int> sizes) {
    return 0;
}
```
```cpp tests
greedy_gap({8, 7, 6, 5, 4}) == 4  // the best split is 8 + 7 and 6 + 5 + 4, a gap of 0
greedy_gap({4, 3, 3}) == 2
greedy_gap({5}) == 5
greedy_gap({}) == 0
greedy_gap({1, 1, 10}) == 8
greedy_gap({3, 3, 2, 2, 2}) == 2
```
```cs starter
int GreedyGap(int[] sizes)
{
    return 0;
}
```
```cs tests
GreedyGap([8, 7, 6, 5, 4]) == 4  // the best split is 8 + 7 and 6 + 5 + 4, a gap of 0
GreedyGap([4, 3, 3]) == 2
GreedyGap([5]) == 5
GreedyGap([]) == 0
GreedyGap([1, 1, 10]) == 8
GreedyGap([3, 3, 2, 2, 2]) == 2
```

### Question
Do you need both sums, or is one number enough to know which account has less?

### Logic
1. Sort from large to small.
2. Keep the gap. A new trade goes to the account with less, so the gap becomes `|gap - size|`.
3. The last gap is the answer.

### Code
```py
def greedy_gap(sizes):
    gap = 0
    for size in sorted(sizes, reverse=True):
        gap = abs(gap - size)
    return gap
```
```cpp
#include <algorithm>
#include <cstdlib>
#include <functional>
#include <vector>

int greedy_gap(std::vector<int> sizes) {
    std::ranges::sort(sizes, std::greater<>{});
    int gap = 0;
    for (int size : sizes) gap = std::abs(gap - size);
    return gap;
}
```
```cs
int GreedyGap(int[] sizes) => sizes.OrderDescending().Aggregate(0, (gap, size) => Math.Abs(gap - size));
```
As a quick approximation this is fine and often used. As an exact answer it is wrong, and five numbers are enough to show it. The exact answer needs a table of all possible sums.

## The most auctions
easy | 8 | greedy, intervals
part: Sort first, then take

Write `most_auctions(auctions)`: each auction is `(start, end)`. You can only follow one at a time. An auction can start at the moment another one ends. Return the largest number of auctions you can follow completely.

```py starter
def most_auctions(auctions):
    return len(auctions)
```
```py tests
most_auctions([(9, 16), (10, 11), (11, 12), (10, 13), (12, 14)]) == 3
most_auctions([(1, 10), (9, 12), (11, 20)]) == 2  # the shortest one is not the best start
most_auctions([(1, 2), (2, 3), (3, 4)]) == 3
most_auctions([(1, 5), (1, 5)]) == 1
most_auctions([]) == 0
```
```cpp starter
#include <utility>
#include <vector>

int most_auctions(std::vector<std::pair<int, int>> auctions) {
    return static_cast<int>(auctions.size());
}
```
```cpp tests
most_auctions({{9, 16}, {10, 11}, {11, 12}, {10, 13}, {12, 14}}) == 3
most_auctions({{1, 10}, {9, 12}, {11, 20}}) == 2
most_auctions({{1, 2}, {2, 3}, {3, 4}}) == 3
most_auctions({{1, 5}, {1, 5}}) == 1
most_auctions({}) == 0
```
```cs starter
int MostAuctions(List<(int start, int end)> auctions)
{
    return auctions.Count;
}
```
```cs tests
MostAuctions([(9, 16), (10, 11), (11, 12), (10, 13), (12, 14)]) == 3
MostAuctions([(1, 10), (9, 12), (11, 20)]) == 2
MostAuctions([(1, 2), (2, 3), (3, 4)]) == 3
MostAuctions([(1, 5), (1, 5)]) == 1
MostAuctions([]) == 0
```

### Question
Which auction can you take first without ever regretting it?

### Logic
1. Sort by the end.
2. Go through them. If the start is not before the moment you are free, take it, and you are free at its end.

### Code
```py
def most_auctions(auctions):
    count, free = 0, float("-inf")
    for start, end in sorted(auctions, key=lambda a: a[1]):
        if start >= free:
            count += 1
            free = end
    return count
```
```cpp
#include <algorithm>
#include <limits>
#include <utility>
#include <vector>

int most_auctions(std::vector<std::pair<int, int>> auctions) {
    std::ranges::sort(auctions, {}, &std::pair<int, int>::second);
    int count = 0, free = std::numeric_limits<int>::min();
    for (auto [start, end] : auctions)
        if (start >= free) {
            ++count;
            free = end;
        }
    return count;
}
```
```cs
int MostAuctions(List<(int start, int end)> auctions)
{
    int count = 0, free = int.MinValue;
    foreach (var (start, end) in auctions.OrderBy(a => a.end))
        if (start >= free)
        {
            count++;
            free = end;
        }
    return count;
}
```
The number of auctions minus this result is the answer to another popular question: how many must be cancelled so that nothing overlaps? If the auctions have different values, greedy fails, and you need a table.

## The wrong criterion
easy | 3 | greedy, counterexample
kind: choice
part: Sort first, then take

Somebody sorts the auctions by length and takes the shortest one first. Which input shows that this is wrong?

```choices
- (1, 2), (3, 4), (5, 6) | All three fit, in any order.
- (1, 5), (1, 5), (1, 5) | One of them, whatever you do.
+ (1, 5), (4, 7), (6, 10) | The shortest is in the middle and blocks both others. One in place of two.
- (1, 9), (2, 3), (4, 5) | The two short ones are taken, and this is right.
```

### Question
How can one short interval do the most damage?

### Logic
1. It has to overlap with two others that do not overlap with each other.
2. (4, 7) overlaps with (1, 5) and with (6, 10).

### Code
A good counterexample is tiny. If you need more than four elements, think again about what exactly the rule overlooks.

## Which job first
medium | 8 | greedy, ordering
part: Compare two neighbours

A machine calculates risk reports one after the other. Report i takes `time` minutes, and each minute until it is ready costs `cost`. Write `least_cost(jobs)` with jobs as `(time, cost)`: the smallest possible sum of costs. All numbers are larger than 0. There can be 50,000 jobs.

```py starter
def least_cost(jobs):
    now = total = 0
    for time, cost in jobs:
        now += time
        total += now * cost
    return total
```
```py tests
least_cost([(3, 1), (1, 5), (2, 4)]) == 23
least_cost([(5, 2), (1, 1)]) == 13
least_cost([(4, 4)]) == 16
least_cost([]) == 0
from itertools import permutations
def slow(jobs): return min(sum(c * sum(t for t, _ in p[: i + 1]) for i, (_, c) in enumerate(p)) for p in permutations(jobs))
all(least_cost(j) == slow(j) for j in ([(2, 3), (3, 4), (5, 1), (1, 1)], [(7, 9), (2, 2), (6, 8), (3, 5)], [(1, 2), (2, 1), (2, 2)]))
```
```cpp starter
#include <utility>
#include <vector>

long long least_cost(std::vector<std::pair<int, int>> jobs) {
    long long now = 0, total = 0;
    for (auto [time, cost] : jobs) {
        now += time;
        total += now * cost;
    }
    return total;
}
```
```cpp tests
least_cost({{3, 1}, {1, 5}, {2, 4}}) == 23
least_cost({{5, 2}, {1, 1}}) == 13
least_cost({{4, 4}}) == 16
least_cost({}) == 0
least_cost({{2, 3}, {3, 4}, {5, 1}, {1, 1}}) == 43
least_cost({{7, 9}, {2, 2}, {6, 8}, {3, 5}}) == 267
```
```cs starter
long LeastCost(List<(int time, int cost)> jobs)
{
    long now = 0, total = 0;
    foreach (var (time, cost) in jobs)
    {
        now += time;
        total += now * cost;
    }
    return total;
}
```
```cs tests
LeastCost([(3, 1), (1, 5), (2, 4)]) == 23L
LeastCost([(5, 2), (1, 1)]) == 13L
LeastCost([(4, 4)]) == 16L
LeastCost([]) == 0L
LeastCost([(2, 3), (3, 4), (5, 1), (1, 1)]) == 43L
LeastCost([(7, 9), (2, 2), (6, 8), (3, 5)]) == 267L
```

### Question
Take two neighbours a and b. Which costs change when you swap them, and which stay the same?

### Logic
1. All jobs before and after the two are not affected.
2. a before b costs an extra `time[a] * cost[b]`. b before a costs an extra `time[b] * cost[a]`.
3. So a goes first if `time[a] * cost[b] < time[b] * cost[a]`, or: sort by `time / cost`.
4. Compare with the products to avoid rounding.

### Code
```py
def least_cost(jobs):
    now = total = 0
    for time, cost in sorted(jobs, key=lambda j: j[0] / j[1]):
        now += time
        total += now * cost
    return total
```
```cpp
#include <algorithm>
#include <utility>
#include <vector>

long long least_cost(std::vector<std::pair<int, int>> jobs) {
    std::ranges::sort(jobs, [](const auto& a, const auto& b) {
        return static_cast<long long>(a.first) * b.second < static_cast<long long>(b.first) * a.second;
    });
    long long now = 0, total = 0;
    for (auto [time, cost] : jobs) {
        now += time;
        total += now * cost;
    }
    return total;
}
```
```cs
long LeastCost(List<(int time, int cost)> jobs)
{
    long now = 0, total = 0;
    foreach (var (time, cost) in jobs.OrderBy(j => (double)j.time / j.cost))
    {
        now += time;
        total += now * cost;
    }
    return total;
}
```
In queues this is known as Smith's rule. If all costs are equal, it says: the shortest job first.

## Swap and see
easy | 4 | greedy, ordering
kind: number
part: Compare two neighbours
answer: 18
unit: dollars

Two orders wait in a line. A takes 4 minutes and costs 1 dollar per minute until it is done. B takes 2 minutes and costs 5 dollars per minute. A stands before B. How many dollars more does this cost than the other order?

### Question
Which order waits longer when A is first, and by how much? Which one waits longer when B is first?

### Logic
1. A first: B waits 4 minutes longer, this costs 4 * 5 = 20.
2. B first: A waits 2 minutes longer, this costs 2 * 1 = 2.
3. The difference is 18. Check with the complete sums.

### Code
```py
def total(order):
    now = cost = 0
    for time, per_minute in order:
        now += time
        cost += now * per_minute
    return cost
a, b = (4, 1), (2, 5)
print(total([a, b]) - total([b, a]))
```
The sums are 34 and 16.

## Tasks with a deadline
medium | 9 | greedy, heap
part: Take back what turned out bad

Each piece of research takes one day and is worthless after its last day. Write `best_value(tasks)` with tasks as `(last_day, value)`: the largest total value. The first day is day 1.

```py starter
def best_value(tasks):
    return sum(value for day, value in tasks)
```
```py tests
best_value([(1, 40), (1, 60), (2, 30), (3, 10), (3, 90), (3, 50)]) == 200
best_value([(2, 10), (2, 20), (2, 30)]) == 50
best_value([(5, 1), (5, 2)]) == 3
best_value([(1, 5)]) == 5
best_value([]) == 0
best_value([(3, 5), (1, 9), (3, 6), (3, 7)]) == 22
```
```cpp starter
#include <utility>
#include <vector>

int best_value(std::vector<std::pair<int, int>> tasks) {
    int sum = 0;
    for (auto [day, value] : tasks) sum += value;
    return sum;
}
```
```cpp tests
best_value({{1, 40}, {1, 60}, {2, 30}, {3, 10}, {3, 90}, {3, 50}}) == 200
best_value({{2, 10}, {2, 20}, {2, 30}}) == 50
best_value({{5, 1}, {5, 2}}) == 3
best_value({{1, 5}}) == 5
best_value({}) == 0
best_value({{3, 5}, {1, 9}, {3, 6}, {3, 7}}) == 22
```
```cs starter
int BestValue(List<(int lastDay, int value)> tasks)
{
    return tasks.Sum(t => t.value);
}
```
```cs tests
BestValue([(1, 40), (1, 60), (2, 30), (3, 10), (3, 90), (3, 50)]) == 200
BestValue([(2, 10), (2, 20), (2, 30)]) == 50
BestValue([(5, 1), (5, 2)]) == 3
BestValue([(1, 5)]) == 5
BestValue([]) == 0
BestValue([(3, 5), (1, 9), (3, 6), (3, 7)]) == 22
```

### Question
How many tasks can be finished until day d? What do you do if you have chosen one too many?

### Logic
1. Sort by the last day.
2. Put the value of each task into a min-heap.
3. If the heap now holds more tasks than there are days until this deadline, one has to go: the one with the smallest value.
4. The sum of what is left is the answer.

### Code
```py
import heapq

def best_value(tasks):
    chosen = []
    for day, value in sorted(tasks):
        heapq.heappush(chosen, value)
        if len(chosen) > day:
            heapq.heappop(chosen)
    return sum(chosen)
```
```cpp
#include <algorithm>
#include <functional>
#include <queue>
#include <utility>
#include <vector>

int best_value(std::vector<std::pair<int, int>> tasks) {
    std::ranges::sort(tasks);
    std::priority_queue<int, std::vector<int>, std::greater<int>> chosen;
    int sum = 0;
    for (auto [day, value] : tasks) {
        chosen.push(value);
        sum += value;
        if (static_cast<int>(chosen.size()) > day) {
            sum -= chosen.top();
            chosen.pop();
        }
    }
    return sum;
}
```
```cs
int BestValue(List<(int lastDay, int value)> tasks)
{
    var chosen = new PriorityQueue<int, int>();
    int sum = 0;
    foreach (var (day, value) in tasks.OrderBy(t => t.lastDay))
    {
        chosen.Enqueue(value, value);
        sum += value;
        if (chosen.Count > day) sum -= chosen.Dequeue();
    }
    return sum;
}
```
Why may we throw out the cheapest one? Because all tasks in the heap have a deadline that has already been looked at, each of them could give its place to the others.

## Refuelling on the way
hard | 12 | greedy, heap
part: Take back what turned out bad

A strategy starts with some capital and burns 1 unit per day. It must survive until day `goal`. On certain days an investor is ready to pay in: `offers` is a list of `(day, amount)`, sorted by day. You want to ask as few investors as possible. Write `fewest_investors(goal, capital, offers)`, or -1 if it cannot be done. An offer can be taken on a day that you reach, also with 0 units left.

```py starter
def fewest_investors(goal, capital, offers):
    return 0 if capital >= goal else -1
```
```py tests
fewest_investors(100, 10, [(10, 60), (20, 30), (30, 30), (60, 40)]) == 2
fewest_investors(5, 5, []) == 0
fewest_investors(5, 4, []) == -1
fewest_investors(100, 1, [(10, 100)]) == -1
fewest_investors(10, 3, [(1, 1), (2, 5), (3, 2)]) == 2
fewest_investors(10, 3, [(3, 7)]) == 1
fewest_investors(10, 3, [(3, 6)]) == -1
```
```cpp starter
#include <utility>
#include <vector>

int fewest_investors(int goal, int capital, const std::vector<std::pair<int, int>>& offers) {
    return capital >= goal ? 0 : -1;
}
```
```cpp tests
fewest_investors(100, 10, {{10, 60}, {20, 30}, {30, 30}, {60, 40}}) == 2
fewest_investors(5, 5, {}) == 0
fewest_investors(5, 4, {}) == -1
fewest_investors(100, 1, {{10, 100}}) == -1
fewest_investors(10, 3, {{1, 1}, {2, 5}, {3, 2}}) == 2
fewest_investors(10, 3, {{3, 7}}) == 1
fewest_investors(10, 3, {{3, 6}}) == -1
```
```cs starter
int FewestInvestors(int goal, int capital, List<(int day, int amount)> offers)
{
    return capital >= goal ? 0 : -1;
}
```
```cs tests
FewestInvestors(100, 10, [(10, 60), (20, 30), (30, 30), (60, 40)]) == 2
FewestInvestors(5, 5, []) == 0
FewestInvestors(5, 4, []) == -1
FewestInvestors(100, 1, [(10, 100)]) == -1
FewestInvestors(10, 3, [(1, 1), (2, 5), (3, 2)]) == 2
FewestInvestors(10, 3, [(3, 7)]) == 1
FewestInvestors(10, 3, [(3, 6)]) == -1
```

### Question
Do you have to decide on the day of the offer? What if you remember the offers and only ask when the money runs out?

### Logic
1. `reach` is the day until which the capital lasts, at first `capital`.
2. While `reach` is smaller than the goal: put all offers up to day `reach` into a max-heap. All of them could have been taken.
3. If the heap is empty: -1. Otherwise take the largest one, raise `reach` by it, and count.

### Code
```py
import heapq

def fewest_investors(goal, capital, offers):
    reach, i, count, passed = capital, 0, 0, []
    while reach < goal:
        while i < len(offers) and offers[i][0] <= reach:
            heapq.heappush(passed, -offers[i][1])
            i += 1
        if not passed:
            return -1
        reach -= heapq.heappop(passed)
        count += 1
    return count
```
```cpp
#include <queue>
#include <utility>
#include <vector>

int fewest_investors(int goal, int capital, const std::vector<std::pair<int, int>>& offers) {
    std::priority_queue<int> passed;
    long long reach = capital;
    size_t i = 0;
    int count = 0;
    while (reach < goal) {
        for (; i < offers.size() && offers[i].first <= reach; ++i) passed.push(offers[i].second);
        if (passed.empty()) return -1;
        reach += passed.top();
        passed.pop();
        ++count;
    }
    return count;
}
```
```cs
int FewestInvestors(int goal, int capital, List<(int day, int amount)> offers)
{
    var passed = new PriorityQueue<int, int>();
    long reach = capital;
    int i = 0, count = 0;
    while (reach < goal)
    {
        for (; i < offers.Count && offers[i].day <= reach; i++) passed.Enqueue(offers[i].amount, -offers[i].amount);
        if (!passed.TryDequeue(out int amount, out _)) return -1;
        reach += amount;
        count++;
    }
    return count;
}
```
"Decide later, when you know more" is the idea behind the heap. In interviews this appears with a car and petrol stations.
