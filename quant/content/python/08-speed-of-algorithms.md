---
title: How fast is it
about: Big O without the fear, and the containers that make code quick
minutes: 35
---
A computer does about a hundred million simple steps per second in C++ and perhaps ten million in Python. That is enough to judge most code before you run it: count the steps, then divide.

## Counting steps

Big O says how the number of steps grows with the size of the input `n`. Constants are dropped.

| Name | Grows like | n = 1,000,000 | Example |
|---|---|---|---|
| O(1) | not at all | 1 | look up a key in a dict |
| O(log n) | number of halvings | 20 | binary search |
| O(n) | the input | 1,000,000 | one loop |
| O(n log n) | sorting | 20,000,000 | `sorted` |
| O(n²) | every pair | 1,000,000,000,000 | a loop inside a loop |

The last row takes a day in Python. Turning O(n²) into O(n) matters more than any trick with syntax.

```py run
def steps(n):
    count = 0
    for i in range(n):
        for j in range(i + 1, n):
            count += 1
    return count

for n in [10, 100, 1000]:
    print(n, steps(n))
```
```out
10 45
100 4950
1000 499500
```

Ten times the input, a hundred times the work.

## The hidden loop

`x in some_list` is a loop. So are `list.remove`, `list.index`, `list.insert(0, x)`, `max(list)` and adding strings with `+=`. Inside another loop they make O(n²).

```py run varies
import time

ids = list(range(20_000))
wanted = ids[::7]

start = time.perf_counter()
found = [i for i in wanted if i in ids]
slow = time.perf_counter() - start

known = set(ids)
start = time.perf_counter()
found = [i for i in wanted if i in known]
fast = time.perf_counter() - start

print(f"list {slow * 1000:.1f} ms, set {fast * 1000:.2f} ms")
```
```out c8d1eb
list 306.1 ms, set 0.18 ms
```

A set or a dictionary finds its item in one step on average, however large it is.

| Operation | `list` | `deque` | `dict` / `set` | `heapq` |
|---|---|---|---|---|
| add at the end | O(1) | O(1) | O(1) | O(log n) |
| add or remove at the front | O(n) | O(1) | | |
| find a value | O(n) | O(n) | O(1) | |
| item at a position | O(1) | O(n) | | |
| smallest item | O(n) | O(n) | O(n) | O(1) |

## Sorted data is worth a lot

If a list is sorted, `bisect` finds a place in it by halving. Among a million timestamps that takes 20 comparisons.

```py run
from bisect import bisect_left, bisect_right

times = [100, 103, 103, 110]
print(bisect_left(times, 103), bisect_right(times, 103))
print(bisect_right(times, 105) - 1)
```
```out
1 3
2
```

`bisect_right(times, t) - 1` is the position of the last entry at or before `t`. That is an **as-of lookup**, the most common question in market data: "what was the quote when this trade happened?".

## Smallest first, all the time

A heap always knows its smallest item. It suits schedulers, order queues and "keep the ten largest".

```py run
import heapq

largest = []
for qty in [50, 300, 20, 500, 120, 80]:
    heapq.heappush(largest, qty)
    if len(largest) > 3:
        heapq.heappop(largest)
print(sorted(largest, reverse=True))
```
```out
[500, 300, 120]
```

The heap holds three numbers whatever the length of the stream. The smallest of the three is always the one to go.

## Average, worst and amortised

- `list.append` is O(1) **amortised**. Now and then the list has to move to a bigger place, which costs O(n), but spread over all appends it is constant. In a latency-critical path that one slow append still hurts.
- A dictionary is O(1) on **average**. With unlucky keys it can be O(n).

> In a coding round, state the complexity before anyone asks: "This is O(n log n) for the sort and O(n) memory." If your first idea is O(n²), say so, then ask which part of the work is repeated. That part usually belongs in a dictionary.

# Practice

## How many halvings
easy | 4 | binary search, big O
kind: number
answer: 24
tolerance: 0

A sorted array holds 10 million timestamps. Binary search halves the remaining range with every comparison. How many halvings does it take at most to get down to one element? Round up to a whole number.

### Question
Start with 10,000,000 and keep dividing by two. Count how often until only one is left.

### Logic
The question is which power of two reaches 10 million. You know 2 to the 10 is about a thousand, so 2 to the 20 is about a million. Ten million is ten times more, and that needs a little over three further doublings.

### Code
```py
import math
print(math.ceil(math.log2(10_000_000)))
```
2 to the 23 is 8.4 million and 2 to the 24 is 16.8 million, so 24. "A thousand is 10 doublings, a million is 20, a billion is 30" is worth knowing by heart.

## Duplicate fills, slow and fast
medium | 9 | sets, debugging
kind: bug

This finds fill ids that arrived more than once, in the order they were first repeated. The result is right, but with 60,000 fills it takes far too long. Click the line that makes it slow, then make it fast.

```py buggy
def duplicates(ids):
    seen = []
    repeated = []
    for i in ids:
        if i in seen and i not in repeated:  #!bug
            repeated.append(i)
        seen.append(i)
    return repeated
```
```py tests
duplicates([5, 7, 5, 9, 7, 5]) == [5, 7]
duplicates([1, 2, 3]) == []
duplicates([]) == []
many = list(range(8000)) + [3, 1]
within(0.1, lambda: duplicates(many))
duplicates(many) == [3, 1]
```

### Question
There is only one loop to see. Where is the second one hiding?

### Logic
`i in seen` walks through a list that grows with every fill. That is a loop inside a loop: 60,000 × 60,000 / 2 is almost two billion steps. A set answers the same question in one step. Keep a list only for the result, because its order matters, and use sets for the two "have I seen it" questions.

### Code
```py
def duplicates(ids):
    seen, repeated, order = set(), set(), []
    for i in ids:
        if i in seen and i not in repeated:
            repeated.add(i)
            order.append(i)
        seen.add(i)
    return order
```
When you review code, look for the word `in` inside a loop and check what stands to the right of it.

## The price as of a time
medium | 11 | bisect, as-of

`times` is a sorted list of timestamps and `prices` holds the price that became valid at each of them. Write `price_at(times, prices, t)` that returns the price valid at time `t`, or `None` if there was none yet. A price that arrives exactly at `t` counts. It has to be fast for millions of lookups.

```py starter
def price_at(times, prices, t):
    ...
```
```py tests
price_at([10, 20, 30], [1.0, 1.1, 1.2], 25) == 1.1
price_at([10, 20, 30], [1.0, 1.1, 1.2], 20) == 1.1  # exactly at 20
price_at([10, 20, 30], [1.0, 1.1, 1.2], 5) == None  # before the first price
price_at([10, 20, 30], [1.0, 1.1, 1.2], 99) == 1.2
price_at([10, 10, 30], [1.0, 1.5, 1.2], 10) == 1.5  # two updates at once: the later one wins
price_at([], [], 5) == None
T = list(range(200000)); P = [float(t) for t in T]
within(1, lambda: [price_at(T, P, t) for t in range(0, 200000, 100)])
```

### Question
At time 25 the last price that had arrived is the one from time 20. You need the last entry that is not later than `t`.

### Logic
1. `bisect_right(times, t)` tells you how many entries are at or before `t`.
2. The last of them sits at that number minus one.
3. If the number is 0, nothing had arrived yet.

`bisect_left` would put you **before** an entry at exactly `t` and give the older price. Taking the entry **after** `t` is worse: that is a price from the future.

### Code
```py
from bisect import bisect_right

def price_at(times, prices, t):
    i = bisect_right(times, t)
    return prices[i - 1] if i else None
```
Watch the case `i == 0`. `prices[-1]` is legal in Python and returns the **last** price, so forgetting the check gives you tomorrow's price for yesterday.

## Two orders that cancel out
medium | 10 | hash map, interview

Write `offsetting_pair(qtys)` that returns the positions `(i, j)` with `i < j` of two quantities that add up to zero, or `None`. If there are several pairs, return the one whose second position comes first. It must handle 200,000 orders quickly.

```py starter
def offsetting_pair(qtys):
    ...
```
```py tests
offsetting_pair([100, -50, 30, 50]) == (1, 3)
offsetting_pair([5, 3, -3, -5]) == (1, 2)  # -3 completes a pair before -5 does
offsetting_pair([1, 2, 3]) == None
offsetting_pair([0, 7, 0]) == (0, 2)  # an order cannot pair with itself
offsetting_pair([0]) == None
big = list(range(1, 200001)) + [-1]
within(1, lambda: offsetting_pair(big))
```

### Question
You look for a buy and a sell of the same size. In the first example 50 at position 3 cancels -50 at position 1.

### Logic
Comparing every pair is O(n²). Ask instead, at each order: "have I already seen the opposite of this?"

1. Keep a dictionary from quantity to the position where it was first seen.
2. For each order, look up `-qty`. If it is there, you have the pair.
3. Only then store the current order. Storing it first would let a zero pair with itself.

### Code
```py
def offsetting_pair(qtys):
    seen = {}
    for j, qty in enumerate(qtys):
        if -qty in seen:
            return seen[-qty], j
        seen.setdefault(qty, j)
    return None
```
This is "two sum", the best known interview question of all. The idea carries over: trade memory for time by remembering what you have seen.

## The highest price in the last k ticks
hard | 18 | deque, sliding window, interview

Write `rolling_max(prices, k)` that returns, for every position from `k - 1` on, the highest of the last `k` prices. It must run in O(n), whatever `k` is.

```py starter
def rolling_max(prices, k):
    ...
```
```py tests
rolling_max([1, 3, 2, 5, 4, 1], 3) == [3, 5, 5, 5]
rolling_max([5, 4, 3, 2], 2) == [5, 4, 3]  # the old maximum has to leave
rolling_max([7], 1) == [7]
rolling_max([2, 2, 2], 2) == [2, 2]
down = list(range(60000, 0, -1))
within(1.5, lambda: rolling_max(down, 30000))  # O(n * k) would take minutes
```

### Question
Slide a window of width 3 over `[1, 3, 2, 5, 4, 1]`. The first window is `1, 3, 2` with a maximum of 3, the next is `3, 2, 5` with 5, and so on.

### Logic
When a new price arrives, every earlier price that is **not higher** can be forgotten: the new one is at least as high and stays in the window longer.

1. Keep a queue of positions whose prices go down from front to back.
2. For a new price, remove positions from the back while their price is not higher. Then add the new position.
3. If the position at the front has left the window, remove it.
4. The front is the maximum.

Each position enters once and leaves once, so the total work is O(n).

### Code
```py
from collections import deque

def rolling_max(prices, k):
    window, out = deque(), []
    for i, price in enumerate(prices):
        while window and prices[window[-1]] <= price:
            window.pop()
        window.append(i)
        if window[0] <= i - k:
            window.popleft()
        if i >= k - 1:
            out.append(prices[window[0]])
    return out
```
Keep positions, not prices, otherwise you cannot tell when the front expires. Swap `<=` for `>=` and you have the rolling minimum. Both together give you a price channel for a breakout signal.
