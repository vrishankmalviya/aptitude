---
title: What code costs
about: Count the steps before you run anything, and know which idea is fast enough
minutes: 25
---
Two programs can give the same answer, one in a second and one in a week. You can see the difference before you run them, by counting how often the inner line runs. Every other module of this course uses this skill, and every interviewer asks for it: "What does your solution cost?"

| Word | In plain words |
|---|---|
| n | How many elements come in: trades, prices, accounts |
| O(n) | "Grows like n": twice the data, twice the work. Read it as "order n" |
| data structure | A way to store data so that certain questions are cheap |
| algorithm | A fixed list of steps that solves a problem |

The examples in this course are in Python, because it is the shortest. In the questions you choose Python, C++ or C#, and the buttons above the editor switch between them.

## Count the steps

```py run
def one_loop(n):
    steps = 0
    for i in range(n):
        steps += 1
    return steps

def two_loops(n):
    steps = 0
    for i in range(n):
        for j in range(i + 1, n):
            steps += 1
    return steps

def halving(n):
    steps = 0
    while n > 1:
        n //= 2
        steps += 1
    return steps

for n in [10, 100, 1000]:
    print(n, one_loop(n), two_loops(n), halving(n))
```
```out
10 10 45 3
100 100 4950 6
1000 1000 499500 9
```

- One loop: ten times more data, ten times more steps. This is O(n).
- A loop in a loop, every element with every other one: ten times more data, a **hundred** times more steps. The exact number is n * (n - 1) / 2. For large n only the fastest growing part matters, and constant factors are left out, so this is O(n²).
- Cut the data in half each time: ten times more data, about **three** steps more. This is O(log n).

Two loops one after the other add up: n + n is still O(n). Only loops **inside** each other multiply.

## Six costs you will meet

A computer does about 100 million simple steps per second in C++ or C#, and about 10 million in Python. With a million elements this means:

| Cost | Name | Steps for n = 1,000,000 | C++ or C# | Typical case |
|---|---|---|---|---|
| O(1) | constant | 1 | at once | look up a key in a dictionary |
| O(log n) | logarithmic | 20 | at once | search in sorted data |
| O(n) | linear | 1 million | 0.01 s | read everything once |
| O(n log n) | | 20 million | 0.2 s | sort |
| O(n²) | quadratic | 1 million million | 3 hours | compare everything with everything |
| O(2ⁿ) | exponential | a number with 300,000 digits | never | try all subsets |

So the step from O(n²) to O(n log n) is worth more than any faster computer, and more than changing from Python to C++.

## Costs that hide in one line

One line can contain a whole loop:

```py run
import time

ids = list(range(20_000))
known_list, known_set = ids, set(ids)

for known in [known_list, known_set]:
    start = time.perf_counter()
    found = sum(1 for i in ids if i in known)
    slow = time.perf_counter() - start > 0.2
    print(type(known).__name__, found, "slow" if slow else "fast")
```
```out
list 20000 slow
set 20000 fast
```

`i in known` goes through a list from the start. Inside a loop this is O(n²), although you see only one loop.

| Hidden loop, O(n) | Python | C++ | C# |
|---|---|---|---|
| is it in the list? | `x in list` | `std::find` | `list.Contains(x)` |
| put it at the front | `list.insert(0, x)` | `v.insert(v.begin(), x)` | `list.Insert(0, x)` |
| take the first out | `list.pop(0)` | `v.erase(v.begin())` | `list.RemoveAt(0)` |
| copy a part | `a[1:]` | `std::vector(b, e)` | `a[1..]` |
| smallest | `min(list)` | `std::min_element` | `list.Min()` |

These are cheap, O(1): read or write `a[i]`, add at the **end** of a list, look up a key in a dictionary or set.

## Sometimes expensive, cheap on average

A list keeps some free places at its end. When they are used up, it takes a new memory block of about double the size and copies everything. This one `append` is expensive. But it happens so rarely that all copies together stay below 2n:

```py run
capacity, size, copied = 1, 0, 0
for i in range(1000):
    if size == capacity:
        copied += size
        capacity *= 2
    size += 1
print(size, capacity, copied)
```
```out
1000 1024 1023
```

About one copy per element, so on average O(1). This is called **amortised** cost. The rare slow step still exists. In a trading system, where one late message can matter, you reserve the space before the market opens.

## Read the limit first

In an online assessment the task says how large the input can get. This tells you which cost is allowed, before you have an idea:

| n up to | Allowed cost | Think of |
|---|---|---|
| 20 | O(2ⁿ) | try all choices |
| 400 | O(n³) | three loops |
| 5,000 | O(n²) | every pair, a table |
| 1,000,000 | O(n log n) or O(n) | sort, dictionary, one pass |
| more | O(log n) or O(1) | binary search, a formula |

Memory is counted the same way. A set of all ids is O(n) memory. Two counters are O(1).

# Practice

## Name the cost
easy | 5 | big o
kind: match
part: Count the steps
labels: O(1) | O(log n) | O(n) | O(n²)

`prices` holds n prices. What does each task cost?

```pairs
Print the last price => O(1) | One access, no matter how many prices there are.
Add up all prices, then find the largest => O(n) | Two loops one after the other: n + n. The factor 2 does not count.
For each price, count how many later prices are higher => O(n²) | A loop inside a loop.
Halve the number of open orders until one is left => O(log n) | Each step throws away half.
Compare each price with the 10 prices after it => O(n) | The inner loop always has 10 rounds, so it is a constant factor.
Check whether the first two prices are equal => O(1) | Always one comparison.
```

### Question
How many more steps would each task need with ten times more prices: the same, a few more, ten times or a hundred times?

### Logic
1. No loop over the data: O(1).
2. One loop, or several one after the other: O(n).
3. A loop inside a loop, and both grow with n: O(n²).
4. The rest is cut in half each time: O(log n).

### Code
The inner loop with 10 rounds is the case people get wrong. What counts is how the loop grows with n, not whether there are two of them.

## How many pairs
easy | 4 | counting
kind: number
part: Count the steps
answer: 499500
unit: pairs

A program compares every one of 1,000 symbols with every other one, each pair only once. How many comparisons are this?

### Question
Each symbol has 999 partners. Why is 1,000 * 999 too much?

### Logic
1. 1,000 * 999 counts each pair twice: AAPL with MSFT and MSFT with AAPL.
2. So divide by 2.

### Code
```py
n = 1000
print(n * (n - 1) // 2)
```
With 10,000 symbols it is 50 million pairs. A correlation matrix of the whole market is expensive for exactly this reason.

## A program that will not finish
easy | 4 | estimate
kind: choice
part: Six costs you will meet

A script in Python looks for duplicates among 1 million trades by comparing each trade with all others. A test with 1,000 trades took 0.05 seconds. How long will the full run take, roughly?

```choices
- 50 seconds, a thousand times longer | That would be true for O(n). Here every trade meets every other one.
+ 14 hours, a million times longer | A thousand times more data, and the cost grows with the square.
- 1 second, because Python gets faster after the start | Python does not get faster by a factor that matters here.
- It cannot be said without running it | The test and the way the cost grows are enough for a rough answer.
```

### Question
The data grows by a factor of 1,000. What happens to the number of pairs?

### Logic
1. The cost is O(n²). Factor 1,000 in n means factor 1,000 * 1,000 in time.
2. 0.05 s * 1,000,000 = 50,000 s, about 14 hours.

### Code
With a set it is one pass, O(n), and takes less than a second. The trick "measure small, then scale up" works for every program whose cost you know.

## How often can you halve
easy | 6 | logarithm
part: Six costs you will meet

Write `rounds(n, k)`. A tournament starts with `n` strategies. In each round only one of `k` survives, rounded up: `n` becomes `n / k` rounded up. Return how many rounds it takes until one is left. `k` is at least 2.

```py starter
def rounds(n, k):
    return 0
```
```py tests
rounds(1, 2) == 0
rounds(8, 2) == 3
rounds(9, 2) == 4  # 9, 5, 3, 2, 1
rounds(1000, 10) == 3
rounds(1001, 10) == 4
rounds(1_000_000_000_000, 2) == 40
```
```cpp starter
long long rounds(long long n, long long k) {
    return 0;
}
```
```cpp tests
rounds(1, 2) == 0
rounds(8, 2) == 3
rounds(9, 2) == 4  // 9, 5, 3, 2, 1
rounds(1000, 10) == 3
rounds(1001, 10) == 4
rounds(1'000'000'000'000, 2) == 40
```
```cs starter
long Rounds(long n, long k)
{
    return 0;
}
```
```cs tests
Rounds(1, 2) == 0L
Rounds(8, 2) == 3L
Rounds(9, 2) == 4L  // 9, 5, 3, 2, 1
Rounds(1000, 10) == 3L
Rounds(1001, 10) == 4L
Rounds(1_000_000_000_000, 2) == 40L
```

### Question
Do it by hand for 9 and 2. What changes from round to round, and when do you stop?

### Logic
1. Count the rounds as long as `n` is larger than 1.
2. Rounding up with whole numbers: `(n + k - 1) // k`.

### Code
```py
def rounds(n, k):
    count = 0
    while n > 1:
        n = (n + k - 1) // k
        count += 1
    return count
```
```cpp
long long rounds(long long n, long long k) {
    long long count = 0;
    while (n > 1) {
        n = (n + k - 1) / k;
        ++count;
    }
    return count;
}
```
```cs
long Rounds(long n, long k)
{
    long count = 0;
    while (n > 1)
    {
        n = (n + k - 1) / k;
        count++;
    }
    return count;
}
```
Forty rounds are enough for a million million. This is why everything that costs O(log n) feels free.

## In both books
medium | 7 | sets, hidden loops
part: Costs that hide in one line

Write `common(a, b)`: all symbols that are in both lists, in the order of `a`, each one only once. Both lists can be long, so no hidden loops.

```py starter
def common(a, b):
    result = []
    for s in a:
        if s in b and s not in result:
            result.append(s)
    return result
```
```py tests
common(["AAPL", "F", "AAPL", "IBM"], ["IBM", "AAPL"]) == ["AAPL", "IBM"]
common(["A"], ["B"]) == []
common([], ["B"]) == []
common(["B", "B"], ["B", "B"]) == ["B"]
many = [str(i) for i in range(8000)]
within(0.4, lambda: common(many, many))
```
```cpp starter
#include <algorithm>
#include <string>
#include <vector>

std::vector<std::string> common(const std::vector<std::string>& a, const std::vector<std::string>& b) {
    std::vector<std::string> result;
    for (const auto& s : a)
        if (std::ranges::contains(b, s) && !std::ranges::contains(result, s)) result.push_back(s);
    return result;
}
```
```cpp tests
common({"AAPL", "F", "AAPL", "IBM"}, {"IBM", "AAPL"}) == {"AAPL", "IBM"}
common({"A"}, {"B"}).empty()
common({}, {"B"}).empty()
common({"B", "B"}, {"B", "B"}) == {"B"}
std::vector<std::string> many;
for (int i = 0; i < 8000; ++i) { many.push_back(std::to_string(i)); }
within(150, [&] { common(many, many); })
```
```cs starter
List<string> Common(List<string> a, List<string> b)
{
    var result = new List<string>();
    foreach (string s in a)
        if (b.Contains(s) && !result.Contains(s)) result.Add(s);
    return result;
}
```
```cs tests
Common(["AAPL", "F", "AAPL", "IBM"], ["IBM", "AAPL"]) == ["AAPL", "IBM"]
Common(["A"], ["B"]) == []
Common([], ["B"]) == []
Common(["B", "B"], ["B", "B"]) == ["B"]
var many = Enumerable.Range(0, 8000).Select(i => i.ToString()).ToList();
Within(400, () => Common(many, many))
```

### Question
There are two hidden loops in the condition of the starter. What does each of them ask, and which structure answers it at once?

### Logic
1. "Is it in b?" Put `b` into a set once. Then each question is O(1).
2. "Did I add it already?" After adding a symbol, remove it from this set. Then the second question is answered as well.
3. Together O(len(a) + len(b)).

### Code
```py
def common(a, b):
    left = set(b)
    result = []
    for s in a:
        if s in left:
            left.remove(s)
            result.append(s)
    return result
```
```cpp
#include <string>
#include <unordered_set>
#include <vector>

std::vector<std::string> common(const std::vector<std::string>& a, const std::vector<std::string>& b) {
    std::unordered_set<std::string> left(b.begin(), b.end());
    std::vector<std::string> result;
    for (const auto& s : a)
        if (left.erase(s)) result.push_back(s);
    return result;
}
```
```cs
List<string> Common(List<string> a, List<string> b)
{
    var left = new HashSet<string>(b);
    var result = new List<string>();
    foreach (string s in a)
        if (left.Remove(s)) result.Add(s);
    return result;
}
```
In C++ and C#, removing tells you whether the element was there, so asking and removing is one step.

## The slow report
medium | 5 | hidden loops
kind: bug
part: Costs that hide in one line

`first_trades` returns for each symbol the price of its first trade. With 50 symbols it is fast, with 20,000 it takes many seconds. Click the line that makes it slow, then fix it.

```py buggy
def first_trades(trades):
    first = {}
    for symbol, price in trades:
        if symbol in list(first):  #!bug
            continue
        first[symbol] = price
    return first
```
```py tests
first_trades([("AAPL", 1), ("F", 2), ("AAPL", 3)]) == {"AAPL": 1, "F": 2}
first_trades([]) == {}
many = [(str(i), i) for i in range(20000)]
within(0.5, lambda: first_trades(many))
```

### Question
What does `list(first)` make, and how often?

### Logic
1. For each trade, all keys are copied into a new list, and then the list is searched from the start. Both are O(n).
2. `symbol in first` asks the dictionary itself. That is O(1).

### Code
```py
def first_trades(trades):
    first = {}
    for symbol, price in trades:
        if symbol in first:
            continue
        first[symbol] = price
    return first
```
The same mistake in other clothes: `if symbol in df["symbol"].tolist()` in pandas, or `.ToList().Contains(...)` in C#.

## What the growing costs
medium | 8 | amortised cost
part: Sometimes expensive, cheap on average

Write `copies(n, grow)`. An array starts with room for 1 element. You add `n` elements at the end. If it is full, it gets a new capacity: `grow(capacity)`, always larger than before. All elements that are in it are copied. Return how many elements are copied in total.

Try it with "double the size" and "ten more places", and look at the difference.

```py starter
def copies(n, grow):
    return 0
```
```py tests
copies(1, lambda c: c * 2) == 0
copies(2, lambda c: c * 2) == 1
copies(5, lambda c: c * 2) == 7  # 1 + 2 + 4
copies(100_000, lambda c: c * 2) == 131071
copies(1000, lambda c: c + 10) == 49600  # nearly 50 copies per element
copies(0, lambda c: c * 2) == 0
```
```cpp starter
#include <functional>

long long copies(long long n, std::function<long long(long long)> grow) {
    return 0;
}
```
```cpp tests
auto twice = [](long long c) { return c * 2; };
copies(1, twice) == 0
copies(2, twice) == 1
copies(5, twice) == 7  // 1 + 2 + 4
copies(100'000, twice) == 131071
copies(1000, [](long long c) { return c + 10; }) == 49600
copies(0, twice) == 0
```
```cs starter
long Copies(long n, Func<long, long> grow)
{
    return 0;
}
```
```cs tests
Copies(1, c => c * 2) == 0L
Copies(2, c => c * 2) == 1L
Copies(5, c => c * 2) == 7L  // 1 + 2 + 4
Copies(100_000, c => c * 2) == 131071L
Copies(1000, c => c + 10) == 49600L
Copies(0, c => c * 2) == 0L
```

### Question
When exactly is there a copy: when the last free place is filled, or when the next element finds no place?

### Logic
1. Keep the capacity, starting with 1, and the size, starting with 0.
2. For each new element: if the size equals the capacity, add the size to the result and grow.
3. Then the size goes up by one.

### Code
```py
def copies(n, grow):
    capacity, size, total = 1, 0, 0
    for _ in range(n):
        if size == capacity:
            total += size
            capacity = grow(capacity)
        size += 1
    return total
```
```cpp
#include <functional>

long long copies(long long n, std::function<long long(long long)> grow) {
    long long capacity = 1, total = 0;
    for (long long size = 0; size < n; ++size) {
        if (size == capacity) {
            total += size;
            capacity = grow(capacity);
        }
    }
    return total;
}
```
```cs
long Copies(long n, Func<long, long> grow)
{
    long capacity = 1, total = 0;
    for (long size = 0; size < n; size++)
    {
        if (size == capacity)
        {
            total += size;
            capacity = grow(capacity);
        }
    }
    return total;
}
```
Growing by a **factor** gives O(n) copies in total. Growing by a fixed number gives O(n²). For 1 million elements, ten places at a time mean 50 thousand million copies.

## The one late message
easy | 3 | amortised cost, latency
kind: choice
part: Sometimes expensive, cheap on average

A feed handler adds each message to a `std::vector`. On average this takes 5 nanoseconds. Once a day a single `push_back` takes 80 milliseconds. What is happening?

```choices
- The clock of the computer is corrected | It would hit any line of the program, and rarely by so much.
- The vector searches for a free place from the start | It knows its end. Adding there needs no search.
+ The vector is full and moves all its elements to a larger block | On average cheap, once very expensive. `reserve` before the opening avoids it.
- Another thread holds the lock of the vector | A vector has no lock.
```

### Question
What does the vector do when its last free place is used?

### Logic
1. It takes a block of about double the size and copies or moves all elements.
2. With many millions of messages, this one step is long.

### Code
"O(1) amortised" is a promise about the sum, not about each single step. Say this difference in an interview for a low-latency team. It is a favourite question.

## Which idea fits the limit
easy | 4 | estimate, interview
kind: match
part: Read the limit first
labels: try all choices | compare all pairs | sort or one pass | formula or halving

The time limit is one second. Which plan fits the size of the input?

```pairs
Up to 18 orders, choose the subset with the best total => try all choices | 2 to the power of 18 is 262,144.
Up to 3,000 prices, find the pair with the largest product under a condition => compare all pairs | 4.5 million pairs.
Up to 500,000 trades, find the median price => sort or one pass | About 10 million steps for sorting. All pairs would be 125 thousand million.
A number of days up to 10 to the power of 15 => formula or halving | Not even one pass is possible.
Up to 200,000 quotes, count the distinct symbols => sort or one pass | One pass with a set.
```

### Question
Put the largest n into each cost. Which one stays below about 100 million steps?

### Logic
1. 2ⁿ works up to about 25.
2. n² works up to about 10,000.
3. n log n works up to several million.
4. Above that, you may not even look at each element.

### Code
Read the limits before you read the story of the task. They often give the method away.

## The closest two prices
medium | 7 | sorting, pairs
part: Read the limit first

Write `closest(prices)`: the smallest difference between any two prices of the list. There are at least 2 and up to 200,000 prices, in no order. Comparing all pairs is too slow.

```py starter
def closest(prices):
    return 0
```
```py tests
closest([30, 5, 20, 9]) == 4
closest([7, 7]) == 0
closest([-5, 5]) == 10
closest([1, 100, 50, 98]) == 2
many = [(i * 7919) % 1_000_003 * 3 for i in range(200_000)]
within(1.5, lambda: closest(many))
closest(many) == 9
```
```cpp starter
#include <vector>

int closest(std::vector<int> prices) {
    return 0;
}
```
```cpp tests
closest({30, 5, 20, 9}) == 4
closest({7, 7}) == 0
closest({-5, 5}) == 10
closest({1, 100, 50, 98}) == 2
std::vector<int> many;
for (long long i = 0; i < 200000; ++i) { many.push_back(static_cast<int>(i * 7919 % 1000003 * 3)); }
within(500, [&] { closest(many); })
closest(many) == 9
```
```cs starter
int Closest(int[] prices)
{
    return 0;
}
```
```cs tests
Closest([30, 5, 20, 9]) == 4
Closest([7, 7]) == 0
Closest([-5, 5]) == 10
Closest([1, 100, 50, 98]) == 2
int[] many = Enumerable.Range(0, 200_000).Select(i => (int)(i * 7919L % 1_000_003 * 3)).ToArray();
Within(2500, () => Closest(many))
Closest(many) == 9
```

### Question
Imagine the prices as points on a line. Which points can be the closest pair?

### Logic
1. After sorting, the closest two stand next to each other. Any other pair has a price in between and is further apart.
2. Sort: O(n log n). Then one pass over the neighbours: O(n).

### Code
```py
def closest(prices):
    ordered = sorted(prices)
    return min(b - a for a, b in zip(ordered, ordered[1:]))
```
```cpp
#include <algorithm>
#include <vector>

int closest(std::vector<int> prices) {
    std::sort(prices.begin(), prices.end());
    int best = prices[1] - prices[0];
    for (size_t i = 2; i < prices.size(); ++i) best = std::min(best, prices[i] - prices[i - 1]);
    return best;
}
```
```cs
int Closest(int[] prices)
{
    int[] ordered = [.. prices];
    Array.Sort(ordered);
    int best = ordered[1] - ordered[0];
    for (int i = 2; i < ordered.Length; i++) best = Math.Min(best, ordered[i] - ordered[i - 1]);
    return best;
}
```
"Sort first, then look at neighbours" is one of the most useful ideas of all. It finds duplicates, gaps, overlaps and closest pairs.
