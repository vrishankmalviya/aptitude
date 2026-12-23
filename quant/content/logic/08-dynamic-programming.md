---
title: Dynamic programming
about: Answer each smaller question once, store it, and build the large answer from it
minutes: 40
---
This topic has a frightening name and a simple idea: do not compute the same thing twice. If you can write the recursive version, you are two small steps away from the fast one. So always start there.

## From slow to fast in three steps

In how many ways can you fill an order of `n` lots with pieces of 1 and 2, when the order of the pieces matters? The last piece was a 1 or a 2. So the ways for `n` are the ways for `n - 1` plus the ways for `n - 2`.

**Step 1**, the recursion, just as the sentence says. **Step 2**, store the answers. **Step 3**, turn the direction around and fill a table from small to large:

```py run
from functools import cache

def slow(n):
    return 1 if n <= 1 else slow(n - 1) + slow(n - 2)

@cache
def stored(n):
    return 1 if n <= 1 else stored(n - 1) + stored(n - 2)

def table(n):
    ways = [1, 1]
    for i in range(2, n + 1):
        ways.append(ways[i - 1] + ways[i - 2])
    return ways[n]

print(slow(20), stored(20), table(20))
print(table(90))
```
```out
10946 10946 10946
4660046610375530309
```

`slow(90)` would need 9 billion billion calls, `table(90)` needs 90 additions. In an interview, step 2 is often enough. Step 3 needs less memory and no deep recursion.

## Four questions

Answer these on paper before you write anything:

1. **State.** What do I need to know to answer a smaller question? Usually one or two numbers: "the best result for the first `i` days", "the fewest pieces for `q` shares".
2. **Choice.** What was the last decision? Take the best, or the sum, over all of them.
3. **Start.** Which answers are known without thinking?
4. **Order.** In which order do I fill the table, so that everything I need is already there?

Example: the fewest pieces for exactly `q` shares, with the sizes 1, 5 and 8. State: `q`. Choice: the last piece was a 1, a 5 or an 8, and before it there were `q - 1`, `q - 5` or `q - 8` shares. Start: 0 shares need 0 pieces. Order: from small to large.

```py run
def fewest(q, sizes):
    best = [0]
    for i in range(1, q + 1):
        best.append(min((best[i - s] + 1 for s in sizes if s <= i), default=None))
    return best

print(fewest(10, [1, 5, 8]))
```
```out
[0, 1, 2, 3, 4, 1, 2, 3, 1, 2, 2]
```

For 10 the answer is 2, namely 5 + 5. The greedy way, "always take the largest piece", gives 8 + 1 + 1 and needs 3. When you feel tempted to be greedy, look for such an example.

## Only the last step matters

Often the new answer depends only on the previous one. Then you need no table, just one or two variables. The best stretch of days: the best one that **ends today** is either today alone, or today added to the best one that ended yesterday.

```py run
daily = [2, -5, 4, -1, 3, -6, 2]

ending_today = best = daily[0]
for d in daily[1:]:
    ending_today = max(d, ending_today + d)
    best = max(best, ending_today)
    print(d, ending_today, best)
```
```out
-5 -3 2
4 4 4
-1 3 4
3 6 6
-6 0 6
2 2 6
```

"The best that ends here" is the most useful state of all for questions about stretches.

## Being in a state

With trades, the state is what you hold. At the end of each day, you are either without a position or in one. Each of these two has one best value, and each comes from the two values of the day before:

```py run
prices, fee = [1, 3, 2, 8, 4, 9], 2

flat, holding = 0, -prices[0]
for p in prices[1:]:
    flat, holding = max(flat, holding + p - fee), max(holding, flat - p)
print(flat)
```
```out
8
```

`flat` today: I was flat already, or I sold today. `holding` today: I held already, or I bought today. Two variables, one line, and the trading question that people fear is solved.

| Question | State |
|---|---|
| ways or fewest pieces for a sum | the sum |
| best stretch | the best that ends here |
| best trades with fees, limits or pauses | day, holding or not, trades left |
| compare two texts or two series | first `i` of one, first `j` of the other |
| choose items for a budget | first `i` items, money left |

> Say the state as a full sentence: "best[i] is the largest profit up to day i when I hold nothing". If the sentence is clear, the code is easy. If you cannot say it, do not start to type.

# Practice

## Ways to fill an order
easy | 8 | counting ways, dynamic programming

You fill an order of `n` lots with pieces of 1, 2 or 3 lots, one after the other. Write `count_ways(n)`, which returns in how many different sequences this can be done.

```py starter
def count_ways(n):
    if n < 0:
        return 0
    if n == 0:
        return 1
    return count_ways(n - 1) + count_ways(n - 2) + count_ways(n - 3)
```
```py tests
count_ways(1) == 1
count_ways(3) == 4  # 1+1+1, 1+2, 2+1, 3
count_ways(4) == 7
count_ways(0) == 1
within(0.1, lambda: count_ways(24))
count_ways(24) == 1389537
```
```cpp starter
long long count_ways(int n) {
    if (n < 0) return 0;
    if (n == 0) return 1;
    return count_ways(n - 1) + count_ways(n - 2) + count_ways(n - 3);
}
```
```cpp tests
count_ways(1) == 1
count_ways(3) == 4  // 1+1+1, 1+2, 2+1, 3
count_ways(4) == 7
count_ways(0) == 1
within(50, [] { count_ways(30); })
count_ways(30) == 53798080
```

### Question
For 3 lots: 1 + 1 + 1, 1 + 2, 2 + 1, 3. The starter is right, but it asks for the same small numbers millions of times.

### Logic
1. The last piece was 1, 2 or 3 lots. So the number of ways for `n` is the sum of the ways for `n - 1`, `n - 2` and `n - 3`.
2. There is one way for 0 lots: do nothing.
3. Fill in the numbers from small to large. Each needs only the three before it.
4. So three variables are enough.

### Code
```py
def count_ways(n):
    a, b, c = 0, 0, 1
    for _ in range(n):
        a, b, c = b, c, a + b + c
    return c
```
```cpp
long long count_ways(int n) {
    long long a = 0, b = 0, c = 1;
    for (int i = 0; i < n; ++i) {
        const long long next = a + b + c;
        a = b;
        b = c;
        c = next;
    }
    return c;
}
```
Putting `@cache` above the Python starter also passes all checks. It is a perfectly good first answer. Then say what it costs: memory for `n` numbers and a recursion of depth `n`.

## The best stretch of days
easy | 8 | maximum subarray

`daily` holds the profit of each day. Write `best_stretch(daily)`, which returns the largest total of one or more days in a row. There is at least one day.

```py starter
def best_stretch(daily):
    return max(daily)
```
```py tests
best_stretch([2, -5, 4, -1, 3, -6, 2]) == 6  # 4 - 1 + 3
best_stretch([-3, -1, -2]) == -1  # one day at least
best_stretch([1, 2, 3]) == 6
best_stretch([5]) == 5
best_stretch([5, -9, 6]) == 6
within(1, lambda: best_stretch([1, -1] * 100000))
```
```cpp starter
#include <algorithm>
#include <vector>

long long best_stretch(const std::vector<int>& daily) {
    return *std::max_element(daily.begin(), daily.end());
}
```
```cpp tests
best_stretch({2, -5, 4, -1, 3, -6, 2}) == 6  // 4 - 1 + 3
best_stretch({-3, -1, -2}) == -1  // one day at least
best_stretch({1, 2, 3}) == 6
best_stretch({5}) == 5
best_stretch({5, -9, 6}) == 6
const std::vector<int> big(100000, 1000000);
best_stretch(big) == 100000000000
```

### Question
In 2, -5, 4, -1, 3, -6, 2 the best stretch is 4, -1, 3 with a total of 6. A losing day in the middle can be worth it.

### Logic
1. Ask for each day: what is the best stretch that **ends today**?
2. There are two choices. Continue the best stretch that ended yesterday, or begin a new one today.
3. Beginning a new one is better exactly when yesterday's total was negative.
4. The answer is the largest of these daily numbers.

### Code
```py
def best_stretch(daily):
    ending = best = daily[0]
    for d in daily[1:]:
        ending = max(d, ending + d)
        best = max(best, ending)
    return best
```
```cpp
#include <algorithm>
#include <vector>

long long best_stretch(const std::vector<int>& daily) {
    long long ending = daily[0], best = daily[0];
    for (std::size_t i = 1; i < daily.size(); ++i) {
        ending = std::max<long long>(daily[i], ending + daily[i]);
        best = std::max(best, ending);
    }
    return best;
}
```
Starting with 0 instead of the first day gives 0 for a week with only losses. If an empty stretch is allowed that is right, here it is not. The name to know is Kadane's algorithm.

## The fewest fills
medium | 10 | coin change, dynamic programming

An order must be filled exactly, with pieces of certain sizes, each as often as you like. Write `fewest_fills(qty, sizes)`, which returns the smallest number of pieces, or -1 if it cannot be done.

```py starter
def fewest_fills(qty, sizes):
    count = 0
    for s in sorted(sizes, reverse=True):
        count += qty // s
        qty %= s
    return count if qty == 0 else -1
```
```py tests
fewest_fills(10, [1, 5, 8]) == 2  # 5 + 5, not 8 + 1 + 1
fewest_fills(7, [2, 4]) == -1
fewest_fills(0, [3]) == 0
fewest_fills(12, [5, 4]) == 3  # 4 + 4 + 4
fewest_fills(1, [2]) == -1
within(1.5, lambda: fewest_fills(20000, [3, 7, 11, 50]))
```
```cpp starter
#include <algorithm>
#include <vector>

int fewest_fills(int qty, std::vector<int> sizes) {
    std::sort(sizes.rbegin(), sizes.rend());
    int count = 0;
    for (int s : sizes) {
        count += qty / s;
        qty %= s;
    }
    return qty == 0 ? count : -1;
}
```
```cpp tests
fewest_fills(10, {1, 5, 8}) == 2  // 5 + 5, not 8 + 1 + 1
fewest_fills(7, {2, 4}) == -1
fewest_fills(0, {3}) == 0
fewest_fills(12, {5, 4}) == 3  // 4 + 4 + 4
fewest_fills(1, {2}) == -1
within(400, [] { fewest_fills(200000, {3, 7, 11, 50}); })
```

### Question
The starter always takes the largest piece that fits. For 10 with 1, 5 and 8 that gives 8 + 1 + 1. For 12 with 5 and 4 it takes 5 + 5 and then cannot go on.

### Logic
1. State: the fewest pieces for exactly `q` shares.
2. Choice: the last piece. If it was `s`, then before it there were `q - s` shares, filled as well as possible. Take the smallest over all sizes, plus 1.
3. Start: 0 shares need 0 pieces.
4. Order: from 1 up to `qty`.
5. If no size leads to a quantity that can be filled, this one cannot be filled either. Use a very large number for "impossible".

### Code
```py
def fewest_fills(qty, sizes):
    impossible = float('inf')
    best = [0] + [impossible] * qty
    for q in range(1, qty + 1):
        for s in sizes:
            if s <= q and best[q - s] + 1 < best[q]:
                best[q] = best[q - s] + 1
    return best[qty] if best[qty] != impossible else -1
```
```cpp
#include <algorithm>
#include <vector>

int fewest_fills(int qty, std::vector<int> sizes) {
    const int impossible = qty + 1;
    std::vector<int> best(qty + 1, impossible);
    best[0] = 0;
    for (int q = 1; q <= qty; ++q)
        for (int s : sizes)
            if (s <= q) best[q] = std::min(best[q], best[q - s] + 1);
    return best[qty] == impossible ? -1 : best[qty];
}
```
`qty + 1` is a good "impossible", because no answer can need more than `qty` pieces. `INT_MAX` is a trap: adding 1 to it overflows.

## Trade as often as you like
medium | 11 | states, dynamic programming, fees

You can buy and sell one share as often as you want, but you hold at most one at a time, and every sell costs a fee. Write `best_profit(prices, fee)`, which returns the largest total profit.

```py starter
def best_profit(prices, fee):
    return 0
```
```py tests
best_profit([1, 3, 2, 8, 4, 9], 2) == 8  # 1 to 8 and 4 to 9, minus two fees
best_profit([1, 3, 2, 8, 4, 9], 100) == 0
best_profit([1, 2, 3, 4], 0) == 3
best_profit([5, 4, 3], 1) == 0
best_profit([], 1) == 0
best_profit([1, 3, 1, 3], 1) == 2
best_profit([1, 5, 4, 8], 3) == 4  # one long trade beats two short ones
```
```cpp starter
#include <vector>

int best_profit(const std::vector<int>& prices, int fee) {
    return 0;
}
```
```cpp tests
best_profit({1, 3, 2, 8, 4, 9}, 2) == 8  // 1 to 8 and 4 to 9, minus two fees
best_profit({1, 3, 2, 8, 4, 9}, 100) == 0
best_profit({1, 2, 3, 4}, 0) == 3
best_profit({5, 4, 3}, 1) == 0
best_profit({}, 1) == 0
best_profit({1, 3, 1, 3}, 1) == 2
best_profit({1, 5, 4, 8}, 3) == 4  // one long trade beats two short ones
```

### Question
With the prices 1, 5, 4, 8 and a fee of 3, selling at 5 and buying again at 4 gains 1 but costs another 3. Holding from 1 to 8 is better: 7 - 3 = 4.

### Logic
1. At the end of each day you are in one of two states: flat, or holding a share. Keep the best amount of money for each.
2. Flat today: you were flat already, or you held a share and sold it today for the price minus the fee.
3. Holding today: you held already, or you were flat and bought today.
4. At the start you are flat with 0. Holding is impossible before the first price.
5. At the end you want to be flat.

### Code
```py
def best_profit(prices, fee):
    flat, holding = 0, float('-inf')
    for p in prices:
        flat, holding = max(flat, holding + p - fee), max(holding, flat - p)
    return flat
```
```cpp
#include <algorithm>
#include <vector>

int best_profit(const std::vector<int>& prices, int fee) {
    if (prices.empty()) return 0;
    int flat = 0, holding = -prices[0];
    for (std::size_t i = 1; i < prices.size(); ++i) {
        const int was_flat = flat;
        flat = std::max(flat, holding + prices[i] - fee);
        holding = std::max(holding, was_flat - prices[i]);
    }
    return flat;
}
```
The new values must be computed from the **old** ones. In Python the double assignment does that. In C++ you need to remember one of them. The same frame solves the versions with a pause after each sale or with a limited number of trades: just add states.

## At most two round trips
hard | 14 | states, dynamic programming

Now you may buy and sell at most `k` times in total, holding at most one share at a time, without fees. Write `best_with(prices, k)`, which returns the largest total profit.

```py starter
def best_with(prices, k):
    return 0
```
```py tests
best_with([3, 3, 5, 0, 0, 3, 1, 4], 2) == 6  # 0 to 3 and 1 to 4
best_with([1, 2, 3, 4, 5], 2) == 4  # one trade is enough
best_with([7, 6, 4, 3, 1], 2) == 0
best_with([3, 2, 6, 5, 0, 3], 2) == 7
best_with([3, 2, 6, 5, 0, 3], 1) == 4
best_with([1, 5], 0) == 0
best_with([], 2) == 0
within(1.5, lambda: best_with([i % 10 for i in range(1000)], 100))
```
```cpp starter
#include <vector>

int best_with(const std::vector<int>& prices, int k) {
    return 0;
}
```
```cpp tests
best_with({3, 3, 5, 0, 0, 3, 1, 4}, 2) == 6  // 0 to 3 and 1 to 4
best_with({1, 2, 3, 4, 5}, 2) == 4  // one trade is enough
best_with({7, 6, 4, 3, 1}, 2) == 0
best_with({3, 2, 6, 5, 0, 3}, 2) == 7
best_with({3, 2, 6, 5, 0, 3}, 1) == 4
best_with({1, 5}, 0) == 0
best_with({}, 2) == 0
std::vector<int> waves;
for (int i = 0; i < 5000; ++i) waves.push_back(i % 10);
within(400, [&] { best_with(waves, 100); })
```

### Question
In 3, 2, 6, 5, 0, 3 the best two trades are 2 to 6 and 0 to 3, together 7. With only one trade it is 4.

### Logic
1. The state needs one more number: how many trades you have already started.
2. For each trade `j` from 1 to `k` keep two values. `holding[j]`: the best money while holding the share of trade `j`. `flat[j]`: the best money after selling it.
3. `holding[j]` comes from itself, or from `flat[j - 1]` minus today's price.
4. `flat[j]` comes from itself, or from `holding[j]` plus today's price.
5. `flat[0]` is always 0. The answer is `flat[k]`, because a trade that brings nothing does not hurt.

### Code
```py
def best_with(prices, k):
    flat = [0] * (k + 1)
    holding = [float('-inf')] * (k + 1)
    for p in prices:
        for j in range(1, k + 1):
            holding[j] = max(holding[j], flat[j - 1] - p)
            flat[j] = max(flat[j], holding[j] + p)
    return flat[k]
```
```cpp
#include <algorithm>
#include <limits>
#include <vector>

int best_with(const std::vector<int>& prices, int k) {
    std::vector<int> flat(k + 1, 0), holding(k + 1, std::numeric_limits<int>::min() / 2);
    for (int p : prices)
        for (int j = 1; j <= k; ++j) {
            holding[j] = std::max(holding[j], flat[j - 1] - p);
            flat[j] = std::max(flat[j], holding[j] + p);
        }
    return flat[k];
}
```
Within one day the values are updated in place. It is allowed here: buying and selling on the same day changes nothing, so using today's value instead of yesterday's cannot give a wrong result. Half of the smallest `int` leaves room, so that subtracting a price does not overflow.

## How far apart are two names
hard | 15 | edit distance, dynamic programming

Two data sources spell company names differently. Write `distance(a, b)`, which returns the smallest number of single changes that turn `a` into `b`. A change inserts a letter, deletes a letter, or replaces one letter by another.

```py starter
def distance(a, b):
    return sum(x != y for x, y in zip(a, b)) + abs(len(a) - len(b))
```
```py tests
distance("kitten", "sitting") == 3
distance("ALPHABET", "ALPHBET") == 1  # one letter is missing
distance("", "ABC") == 3
distance("SAME", "SAME") == 0
distance("AB", "BA") == 2
distance("BERKSHIRE", "BERKSHIER") == 2
within(1.5, lambda: distance("AB" * 200, "BA" * 200))
```
```cpp starter
#include <algorithm>
#include <string_view>

int distance(std::string_view a, std::string_view b) {
    int d = static_cast<int>(std::max(a.size(), b.size()) - std::min(a.size(), b.size()));
    for (std::size_t i = 0; i < std::min(a.size(), b.size()); ++i) d += a[i] != b[i];
    return d;
}
```
```cpp tests
distance("kitten", "sitting") == 3
distance("ALPHABET", "ALPHBET") == 1  // one letter is missing
distance("", "ABC") == 3
distance("SAME", "SAME") == 0
distance("AB", "BA") == 2
distance("BERKSHIRE", "BERKSHIER") == 2
const std::string x(2000, 'A'), y(2000, 'B');
within(600, [&] { distance(x, y); })
```

### Question
From "kitten" to "sitting": k becomes s, e becomes i, and a g is added. Three changes. The starter compares place by place, so one missing letter makes everything behind it look wrong.

### Logic
1. State: the distance between the first `i` letters of `a` and the first `j` letters of `b`.
2. Look at the last letters of these two parts. If they are equal, they cost nothing, and the answer is that of `i - 1` and `j - 1`.
3. Otherwise there are three choices, each costs 1: replace (`i - 1`, `j - 1`), delete from `a` (`i - 1`, `j`), or insert into `a` (`i`, `j - 1`). Take the smallest.
4. Start: from or to an empty text it takes as many changes as there are letters.
5. Fill the table row by row. Each row needs only the row before it, so keep two rows.

### Code
```py
def distance(a, b):
    before = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        row = [i]
        for j, y in enumerate(b, 1):
            if x == y:
                row.append(before[j - 1])
            else:
                row.append(1 + min(before[j - 1], before[j], row[j - 1]))
        before = row
    return before[-1]
```
```cpp
#include <algorithm>
#include <numeric>
#include <string_view>
#include <vector>

int distance(std::string_view a, std::string_view b) {
    std::vector<int> before(b.size() + 1), row(b.size() + 1);
    std::iota(before.begin(), before.end(), 0);
    for (std::size_t i = 1; i <= a.size(); ++i) {
        row[0] = static_cast<int>(i);
        for (std::size_t j = 1; j <= b.size(); ++j)
            row[j] = a[i - 1] == b[j - 1] ? before[j - 1] : 1 + std::min({before[j - 1], before[j], row[j - 1]});
        before.swap(row);
    }
    return before.back();
}
```
Draw the table for two short words once, by hand. It takes five minutes and stays in your memory. The same table, with other costs, compares two price series that run at different speeds. That is called dynamic time warping.
