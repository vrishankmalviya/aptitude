---
title: Two pointers and windows
about: Go through the data once with two positions instead of trying every pair
minutes: 30
---
"Find the shortest stretch that…", "find two prices that…". The obvious answer tries every start with every end. Two positions that only move forward do the same work in one pass. The hard part is to see **why** you may move one and forget the rest.

## How to recognise it

- The data is sorted and you look for a pair: one position at each end.
- You look for the longest or shortest **stretch** with some property: a window.
- You go through two sorted lists at once: one position in each.
- You remove or change elements in place: one position reads, one writes.

## From both ends

The prices are sorted. Which two add up to 31? Start with the smallest and the largest:

```py run
prices, target = [2, 7, 11, 15, 20, 26], 31

left, right = 0, len(prices) - 1
while left < right:
    s = prices[left] + prices[right]
    print(prices[left], prices[right], s)
    if s == target:
        break
    if s < target:
        left += 1           # too small: only a larger left can help
    else:
        right -= 1          # too large: only a smaller right can help
```
```out
2 26 28
7 26 33
7 20 27
11 20 31
```

Why is it safe to drop the 2? Even together with the largest price it is too small, so it cannot be part of any pair. Each step throws away one element for good, so after at most n steps you are done.

## Read and write

Remove repeated quotes from a sorted list without a second list. `write` marks the end of the clean part:

```py run
quotes = [100, 100, 101, 101, 101, 103]

write = 1
for read in range(1, len(quotes)):
    if quotes[read] != quotes[write - 1]:
        quotes[write] = quotes[read]
        write += 1
print(quotes[:write])
```
```out
[100, 101, 103]
```

## A window that slides

If the length is fixed, the window moves by one: one element comes in, one goes out. Do not add up everything again:

```py run
volume, n = [5, 9, 2, 8, 7, 1], 3

total = sum(volume[:n])
best = total
for i in range(n, len(volume)):
    total += volume[i] - volume[i - n]
    best = max(best, total)
print(best)
```
```out
19
```

## A window that breathes

If the length is open, let the right end run ahead, and pull the left end after it whenever the rule is broken. The longest stretch with a total volume of at most 15:

```py run
volume, limit = [5, 9, 2, 3, 1, 8, 7], 15

left = total = best = 0
for right, v in enumerate(volume):
    total += v                        # take the new one in
    while total > limit:              # rule broken: let go on the left
        total -= volume[left]
        left += 1
    best = max(best, right - left + 1)
    print(volume[left:right + 1], best)
```
```out
[5] 1
[5, 9] 2
[9, 2] 2
[9, 2, 3] 3
[9, 2, 3, 1] 4
[2, 3, 1, 8] 4
[8, 7] 4
```

This is the form to remember: **take in, repair, record**. It has a loop inside a loop, and still it is O(n), because `left` only moves forward, n steps in all.

For the *shortest* stretch the recording moves into the inner loop: while the rule holds, record and then let go on the left.

## When it does not work

The window relies on one thing: taking in more can only make it worse, letting go can only make it better. With negative numbers that is not true for sums. Then use running totals and a hash map, as in the last module.

| You want | Positions | Move |
|---|---|---|
| pair in sorted data | both ends | the one that cannot be right |
| merge two sorted lists | one in each | the one with the smaller value |
| fixed window | `i` and `i - n` | both, together |
| longest window | left, right | right always, left while broken |
| shortest window | left, right | right always, left while still good |

> The interviewer will ask why you can move a pointer without missing the answer. Have the sentence ready: "every pair with this element is too small, so I can drop it".

# Practice

## Merge two sorted lists
easy | 7 | two pointers, merging

Two venues report their prices, each list sorted from low to high. Write `merge(a, b)`, which returns one sorted list with all prices. Go through both once, do not sort.

```py starter
def merge(a, b):
    return a + b
```
```py tests
merge([1, 4, 6], [2, 3, 7]) == [1, 2, 3, 4, 6, 7]
merge([], [1, 2]) == [1, 2]
merge([5], []) == [5]
merge([1, 1], [1]) == [1, 1, 1]
merge([10, 20], [1, 2]) == [1, 2, 10, 20]  # one list is used up early
```
```cpp starter
#include <vector>

std::vector<int> merge(const std::vector<int>& a, const std::vector<int>& b) {
    return a;
}
```
```cpp tests
merge(std::vector<int>{1, 4, 6}, std::vector<int>{2, 3, 7}) == {1, 2, 3, 4, 6, 7}
merge(std::vector<int>{}, std::vector<int>{1, 2}) == {1, 2}
merge(std::vector<int>{5}, std::vector<int>{}) == {5}
merge(std::vector<int>{1, 1}, std::vector<int>{1}) == {1, 1, 1}
merge(std::vector<int>{10, 20}, std::vector<int>{1, 2}) == {1, 2, 10, 20}  // one list is used up early
```

### Question
Imagine two piles of cards, each sorted, the smallest on top. You always take the smaller of the two top cards.

### Logic
1. One position in each list, both at the start.
2. As long as both lists have something left, compare the two current values. Append the smaller one and move on in its list.
3. When one list is used up, append the rest of the other one. It is already sorted.

### Code
```py
def merge(a, b):
    out = []
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            out.append(a[i])
            i += 1
        else:
            out.append(b[j])
            j += 1
    return out + a[i:] + b[j:]
```
```cpp
#include <vector>

std::vector<int> merge(const std::vector<int>& a, const std::vector<int>& b) {
    std::vector<int> out;
    out.reserve(a.size() + b.size());
    std::size_t i = 0, j = 0;
    while (i < a.size() && j < b.size()) out.push_back(a[i] <= b[j] ? a[i++] : b[j++]);
    out.insert(out.end(), a.begin() + i, a.end());
    out.insert(out.end(), b.begin() + j, b.end());
    return out;
}
```
With `<=` equal values come from the first list first. That is called stable, and it matters when the prices carry more data, for example which venue they came from.

## Buy once, sell later
easy | 7 | one pass, running minimum

You know the prices of some days. You may buy on one day and sell on a **later** day, once. Write `best_trade(prices)`, which returns the largest possible profit, or 0 if every trade would lose.

```py starter
def best_trade(prices):
    return max(prices) - min(prices)
```
```py tests
best_trade([7, 1, 5, 3, 6, 4]) == 5  # buy at 1, sell at 6
best_trade([7, 6, 4, 3]) == 0
best_trade([5]) == 0
best_trade([]) == 0
best_trade([9, 2, 8, 1, 3]) == 6  # the lowest price comes too late
```
```cpp starter
#include <algorithm>
#include <vector>

int best_trade(const std::vector<int>& prices) {
    if (prices.empty()) return 0;
    const auto [low, high] = std::minmax_element(prices.begin(), prices.end());
    return *high - *low;
}
```
```cpp tests
best_trade({7, 1, 5, 3, 6, 4}) == 5  // buy at 1, sell at 6
best_trade({7, 6, 4, 3}) == 0
best_trade({5}) == 0
best_trade({}) == 0
best_trade({9, 2, 8, 1, 3}) == 6  // the lowest price comes too late
```

### Question
In 9, 2, 8, 1, 3 the lowest price is 1, but after that you can only sell at 3. Better is buying at 2 and selling at 8.

### Logic
1. Imagine you sell today. The best day to have bought is the cheapest day before today.
2. So remember the cheapest price so far.
3. Each day compute today's price minus the cheapest so far, and remember the largest profit.
4. Then take today's price into the cheapest.

### Code
```py
def best_trade(prices):
    best = 0
    cheapest = float('inf')
    for p in prices:
        cheapest = min(cheapest, p)
        best = max(best, p - cheapest)
    return best
```
```cpp
#include <algorithm>
#include <climits>
#include <vector>

int best_trade(const std::vector<int>& prices) {
    int best = 0, cheapest = INT_MAX;
    for (int p : prices) {
        cheapest = std::min(cheapest, p);
        best = std::max(best, p - cheapest);
    }
    return best;
}
```
This is the worst fall from the first module, seen in a mirror. Many questions are an old one in new clothes. Get used to asking "what have I solved that looks like this?".

## The first window is missing
easy | 6 | windows, off by one, debugging
kind: bug

The function should return the largest total volume of `n` neighbouring minutes. Sometimes the answer is too small. Click the line that is wrong, then fix the function.

```py buggy
def busiest_total(volume, n):
    total = sum(volume[:n])
    best = 0  #!bug
    for i in range(n, len(volume)):
        total += volume[i] - volume[i - n]
        best = max(best, total)
    return best
```
```py tests
busiest_total([1, 9, 8, 2], 2) == 17
busiest_total([9, 8, 1, 2], 2) == 17  # right at the start
busiest_total([4, 5], 2) == 9  # only one window
busiest_total([3, 1, 2], 1) == 3
```

### Question
Which windows does the loop look at? Write them down for 9, 8, 1, 2 and n = 2.

### Logic
The loop starts with the **second** window. The first one is computed before the loop, but nobody compares it. When the busiest minutes come first, or when there is only one window, it is forgotten.

The best value must start with the first window.

### Code
```py
def busiest_total(volume, n):
    total = sum(volume[:n])
    best = total
    for i in range(n, len(volume)):
        total += volume[i] - volume[i - n]
        best = max(best, total)
    return best
```
Test a window function with a list that is exactly as long as the window. It finds this mistake at once.

## Enough volume, as fast as possible
medium | 10 | windows, shortest stretch

`volume` holds the shares traded in each minute, all above 0. Write `fastest_fill(volume, qty)`, which returns the length of the shortest stretch of minutes with a total of at least `qty`, or 0 if there is none.

```py starter
def fastest_fill(volume, qty):
    return 0
```
```py tests
fastest_fill([2, 3, 1, 2, 4, 3], 7) == 2  # 4 and 3
fastest_fill([1, 1, 1], 3) == 3
fastest_fill([1, 1, 1], 4) == 0
fastest_fill([1, 9, 1], 9) == 1
fastest_fill([], 5) == 0
within(1.5, lambda: fastest_fill([1] * 200000, 100000))
```
```cpp starter
#include <vector>

int fastest_fill(const std::vector<int>& volume, long long qty) {
    return 0;
}
```
```cpp tests
fastest_fill({2, 3, 1, 2, 4, 3}, 7) == 2  // 4 and 3
fastest_fill({1, 1, 1}, 3) == 3
fastest_fill({1, 1, 1}, 4) == 0
fastest_fill({1, 9, 1}, 9) == 1
fastest_fill({}, 5) == 0
const std::vector<int> flat(200000, 1);
within(300, [&] { fastest_fill(flat, 100000); })
```

### Question
In 2, 3, 1, 2, 4, 3 you need 7 shares. 2 + 3 + 1 + 2 is enough but takes four minutes. The last two minutes have 4 + 3.

### Logic
1. Let the window grow on the right, minute by minute, and keep its total.
2. As soon as the total is enough, write down the length. Then let go on the left, and write down the shorter length as long as it is **still** enough.
3. When it is not enough any more, go on growing.
4. If you never had enough, the answer is 0.

Letting go on the left is safe. A longer window with the same right end can never be the shortest.

### Code
```py
def fastest_fill(volume, qty):
    best = 0
    left = total = 0
    for right, v in enumerate(volume):
        total += v
        while total >= qty and left <= right:
            length = right - left + 1
            if best == 0 or length < best:
                best = length
            total -= volume[left]
            left += 1
    return best
```
```cpp
#include <vector>

int fastest_fill(const std::vector<int>& volume, long long qty) {
    int best = 0;
    long long total = 0;
    for (int left = 0, right = 0; right < static_cast<int>(volume.size()); ++right) {
        total += volume[right];
        while (total >= qty && left <= right) {
            const int length = right - left + 1;
            if (best == 0 || length < best) best = length;
            total -= volume[left++];
        }
    }
    return best;
}
```
The question says that all volumes are above 0. Without that promise this answer is wrong, so say aloud that you use it.

## Pairs within the budget
medium | 9 | two pointers, counting

`prices` is sorted from low to high. Write `affordable_pairs(prices, budget)`, which returns how many pairs of different positions cost at most `budget` together. Count them in one pass.

```py starter
def affordable_pairs(prices, budget):
    count = 0
    for i in range(len(prices)):
        for j in range(i + 1, len(prices)):
            if prices[i] + prices[j] <= budget:
                count += 1
    return count
```
```py tests
affordable_pairs([1, 3, 5, 8], 8) == 3  # 1+3, 1+5, 3+5
affordable_pairs([1, 3, 5, 8], 9) == 4
affordable_pairs([2, 2, 2], 4) == 3
affordable_pairs([5], 100) == 0
affordable_pairs([5, 6], 1) == 0
within(0.3, lambda: affordable_pairs(list(range(6000)), 6000))
```
```cpp starter
#include <vector>

long long affordable_pairs(const std::vector<int>& prices, int budget) {
    long long count = 0;
    for (std::size_t i = 0; i < prices.size(); ++i)
        for (std::size_t j = i + 1; j < prices.size(); ++j)
            if (prices[i] + prices[j] <= budget) ++count;
    return count;
}
```
```cpp tests
affordable_pairs({1, 3, 5, 8}, 8) == 3  // 1+3, 1+5, 3+5
affordable_pairs({1, 3, 5, 8}, 9) == 4
affordable_pairs({2, 2, 2}, 4) == 3
affordable_pairs({5}, 100) == 0
affordable_pairs({5, 6}, 1) == 0
std::vector<int> many(50000);
std::iota(many.begin(), many.end(), 0);
within(100, [&] { affordable_pairs(many, 50000); })
```

### Question
Prices 1, 3, 5, 8 and a budget of 8: the pairs are 1+3, 1+5 and 3+5. The starter tries all pairs, which is too slow for long lists.

### Logic
1. Take the cheapest and the most expensive.
2. If they cost too much together, the expensive one is too expensive for **every** partner. Drop it.
3. If they fit, then the cheap one fits with everything between them as well. Add that whole number at once: right minus left. Then the cheap one is done.
4. Stop when the two positions meet.

### Code
```py
def affordable_pairs(prices, budget):
    count = 0
    left, right = 0, len(prices) - 1
    while left < right:
        if prices[left] + prices[right] <= budget:
            count += right - left
            left += 1
        else:
            right -= 1
    return count
```
```cpp
#include <vector>

long long affordable_pairs(const std::vector<int>& prices, int budget) {
    long long count = 0;
    int left = 0, right = static_cast<int>(prices.size()) - 1;
    while (left < right) {
        if (prices[left] + prices[right] <= budget) {
            count += right - left;
            ++left;
        } else {
            --right;
        }
    }
    return count;
}
```
In C++ convert the size to a signed number before you subtract. `prices.size() - 1` of an empty vector is not -1 but a huge positive number.

## At most two venues
hard | 12 | windows, hash maps

Each trade has a venue. Write `longest_with(venues, k)`, which returns the length of the longest stretch of trades that uses at most `k` different venues.

```py starter
def longest_with(venues, k):
    return 0
```
```py tests
longest_with(["N", "Q", "N", "N", "B", "B", "N"], 2) == 5  # N N B B N at the end is 5 long
longest_with(["N", "Q", "B"], 1) == 1
longest_with(["N", "N"], 5) == 2
longest_with(["N", "Q"], 0) == 0
longest_with([], 2) == 0
longest_with(["A", "B", "A", "C", "C", "C", "A"], 2) == 5  # A C C C A
within(1.5, lambda: longest_with(["A", "B", "C"] * 50000, 2))
```
```cpp starter
#include <string>
#include <vector>

int longest_with(const std::vector<std::string>& venues, int k) {
    return 0;
}
```
```cpp tests
longest_with({"N", "Q", "N", "N", "B", "B", "N"}, 2) == 5  // N N B B N at the end is 5 long
longest_with({"N", "Q", "B"}, 1) == 1
longest_with({"N", "N"}, 5) == 2
longest_with({"N", "Q"}, 0) == 0
longest_with({}, 2) == 0
longest_with({"A", "B", "A", "C", "C", "C", "A"}, 2) == 5  // A C C C A
std::vector<std::string> many;
for (int i = 0; i < 50000; ++i) many.push_back(i % 3 ? "B" : "A"), many.push_back("C");
within(800, [&] { longest_with(many, 2); })
```

### Question
In N, Q, N, N, B, B, N with at most two venues, the last five trades use only N and B.

### Logic
1. Use the window that breathes. The rule is: at most `k` different venues inside.
2. To know how many different ones are inside, count each venue in a table.
3. Take in a trade on the right: its count goes up.
4. While there are more than `k` venues in the table, let go on the left: its count goes down, and when it reaches 0 the venue **leaves the table**.
5. After each repair, compare the length of the window with the best one.

### Code
```py
def longest_with(venues, k):
    inside = {}
    left = best = 0
    for right, v in enumerate(venues):
        inside[v] = inside.get(v, 0) + 1
        while len(inside) > k:
            out = venues[left]
            inside[out] -= 1
            if inside[out] == 0:
                del inside[out]
            left += 1
        best = max(best, right - left + 1)
    return best
```
```cpp
#include <algorithm>
#include <string>
#include <unordered_map>
#include <vector>

int longest_with(const std::vector<std::string>& venues, int k) {
    std::unordered_map<std::string, int> inside;
    int left = 0, best = 0;
    for (int right = 0; right < static_cast<int>(venues.size()); ++right) {
        ++inside[venues[right]];
        while (static_cast<int>(inside.size()) > k) {
            const auto it = inside.find(venues[left++]);
            if (--it->second == 0) inside.erase(it);
        }
        best = std::max(best, right - left + 1);
    }
    return best;
}
```
Forgetting to remove a venue whose count is 0 is the usual mistake. The size of the table then says how many venues were ever inside, and the window shrinks far too much.
