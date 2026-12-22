---
title: Binary search
about: Halve what is left, in sorted data and in the space of possible answers
minutes: 30
---
A million sorted prices need only 20 comparisons, because each one throws away half of what is left. Everybody knows the idea. Few write it correctly at the first attempt. This module gives you one version that always works, and shows where else you can use it.

## One question instead of three

The usual version asks "smaller, equal or larger?" and gets tangled in `+ 1` and `- 1`. Ask only one question with yes or no, chosen so that the answers look like this:

```text
position   0    1    2    3    4    5
price     90   95  100  100  107  120
>= 100?   no   no  yes  yes  yes  yes
```

First only no, then only yes. You look for the **first yes**:

```py run
def first_yes(n, ok):
    lo, hi = 0, n                   # the answer is somewhere from lo to hi
    while lo < hi:
        mid = (lo + hi) // 2
        if ok(mid):
            hi = mid                # mid could be the answer
        else:
            lo = mid + 1            # mid is not, so it lies further right
    return lo                       # n means: no yes at all

prices = [90, 95, 100, 100, 107, 120]
print(first_yes(6, lambda i: prices[i] >= 100))
print(first_yes(6, lambda i: prices[i] > 100))
print(first_yes(6, lambda i: prices[i] >= 500))
```
```out
2
4
6
```

Three details make it work. `hi` starts at `n`, not at `n - 1`, because "nowhere" is a possible answer. `lo = mid + 1` guarantees that every round gets smaller. And there is a single way out, `lo == hi`.

## Everything else follows

| You want | Question to ask | Answer |
|---|---|---|
| first element `>= x` | `a[i] >= x` | the first yes |
| first element `> x` | `a[i] > x` | the first yes |
| last element `<= x` | `a[i] > x` | the first yes, minus 1 |
| is `x` in there? | `a[i] >= x` | the first yes, then check that it is equal |
| how many equal `x`? | both of the first two | their difference |

The library has these: `bisect_left` and `bisect_right` in Python, `lower_bound` and `upper_bound` in C++. Use them in daily work, and be able to write your own.

## Search for the answer itself

The data does not have to be a list. If the answer is a **number**, and you can check a guess, and "enough" stays enough when the number grows, then the possible answers look like no, no, no, yes, yes. So you can search among them.

You must buy three blocks of 300, 700 and 450 shares, one after the other, and each minute you trade the same number of shares, but never from two blocks. What is the smallest number per minute that finishes within 8 minutes?

```py run
blocks, minutes = [300, 700, 450], 8

def needs(rate):
    return sum((b + rate - 1) // rate for b in blocks)      # rounded up

lo, hi = 1, max(blocks)
while lo < hi:
    mid = (lo + hi) // 2
    if needs(mid) <= minutes:
        hi = mid
    else:
        lo = mid + 1
print(lo, needs(lo), needs(lo - 1))
```
```out
225 8 9
```

You did not have to find a formula. Checking a guess is much easier than computing the answer, and 10 checks were enough for 700 possible rates. Many hard questions that ask for "the smallest … such that" or "the largest … such that" become easy this way.

## Real numbers

For prices, yields and volatilities there is no "next" number. Then simply halve the range a fixed number of times. After 60 rounds the range is smaller by a factor of a billion billions:

```py run
def bond(y):                                   # pays 5 for three years, and 100 back
    return 5 / (1 + y) + 5 / (1 + y) ** 2 + 105 / (1 + y) ** 3

lo, hi = 0.0, 1.0
for _ in range(60):
    mid = (lo + hi) / 2
    if bond(mid) > 97:
        lo = mid                               # still too expensive: the yield is higher
    else:
        hi = mid
print(round(lo, 6), round(bond(lo), 6))
```
```out
0.061249 97.0
```

This finds the implied volatility of an option as well. It is slower than Newton's method, but it cannot run away.

> Before you write a line, say what the answers look like: "for small rates no, from some rate on yes". If you cannot say this sentence, binary search is the wrong tool.

# Practice

## Follow the search
easy | 6 | binary search, tracing
kind: trace

What does this program print?

```py trace
prices = [10, 20, 30, 40, 50, 60, 70]
lo, hi = 0, 7
while lo < hi:
    mid = (lo + hi) // 2
    print(lo, hi, prices[mid])
    if prices[mid] >= 45:
        hi = mid
    else:
        lo = mid + 1
print(lo)
```
```out
0 7 40
4 7 60
4 5 50
4
```

### Question
One row per round: `lo`, `hi`, and the price in the middle. At the end the position is printed.

### Logic
1. `lo` 0, `hi` 7, so `mid` is 3, price 40. Not enough, so `lo` becomes 4.
2. `lo` 4, `hi` 7, `mid` is 5, price 60. Enough, so `hi` becomes 5.
3. `lo` 4, `hi` 5, `mid` is 4, price 50. Enough, `hi` becomes 4.
4. Now both are 4. That is the position of the first price of at least 45.

### Code
Seven prices, three rounds. Each round halves what is left, rounded in one direction or the other.

## The first day at or above
easy | 7 | binary search
avoid: bisect, lower_bound

`prices` is sorted from low to high. Write `first_at_least(prices, x)`, which returns the position of the first price that is at least `x`. If there is none, return the number of prices. Write the search yourself, without `bisect` or `lower_bound`.

```py starter
def first_at_least(prices, x):
    return 0
```
```py tests
first_at_least([90, 95, 100, 100, 107], 100) == 2  # the first of the two
first_at_least([90, 95, 100, 100, 107], 101) == 4
first_at_least([90, 95], 50) == 0
first_at_least([90, 95], 200) == 2
first_at_least([], 5) == 0
big = list(range(1000000));
within(0.2, lambda: [first_at_least(big, x) for x in range(0, 1000000, 5000)])
```
```cpp starter
#include <vector>

int first_at_least(const std::vector<int>& prices, int x) {
    return 0;
}
```
```cpp tests
first_at_least({90, 95, 100, 100, 107}, 100) == 2  // the first of the two
first_at_least({90, 95, 100, 100, 107}, 101) == 4
first_at_least({90, 95}, 50) == 0
first_at_least({90, 95}, 200) == 2
first_at_least({}, 5) == 0
std::vector<int> big(1000000);
std::iota(big.begin(), big.end(), 0);
within(100, [&] { for (int x = 0; x < 1000000; x += 500) first_at_least(big, x); })
```

### Question
In 90, 95, 100, 100, 107 the first price of at least 100 is at position 2. For 101 it is the 107 at position 4.

### Logic
1. The answer lies between 0 and the number of prices, both included.
2. Look in the middle. If the price there is large enough, the answer is there or further left.
3. Otherwise it is further right, and the middle itself is out.
4. Stop when only one position is left.

### Code
```py
def first_at_least(prices, x):
    lo, hi = 0, len(prices)
    while lo < hi:
        mid = (lo + hi) // 2
        if prices[mid] >= x:
            hi = mid
        else:
            lo = mid + 1
    return lo
```
```cpp
#include <vector>

int first_at_least(const std::vector<int>& prices, int x) {
    int lo = 0, hi = static_cast<int>(prices.size());
    while (lo < hi) {
        const int mid = lo + (hi - lo) / 2;
        if (prices[mid] >= x) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}
```
In C++ write `lo + (hi - lo) / 2`. The sum `lo + hi` can overflow for very long arrays. That bug sat in the standard library of Java for nine years.

## The last quote before
medium | 9 | binary search, as-of lookup

`times` holds the times of quotes, sorted. For each trade time you need the last quote that was known **at or before** it. Write `last_known(times, trades)`, which returns the position of that quote for each trade, or -1 if there was none yet. The trades are not sorted.

```py starter
def last_known(times, trades):
    return [0] * len(trades)
```
```py tests
last_known([10, 20, 20, 30], [25, 20, 5, 99, 10]) == [2, 2, -1, 3, 0]
last_known([], [1]) == [-1]
last_known([5], []) == []
t = list(range(0, 400000, 2));
within(1, lambda: last_known(t, t[::20]))
```
```cpp starter
#include <vector>

std::vector<int> last_known(const std::vector<int>& times, const std::vector<int>& trades) {
    return std::vector<int>(trades.size(), 0);
}
```
```cpp tests
last_known({10, 20, 20, 30}, {25, 20, 5, 99, 10}) == {2, 2, -1, 3, 0}
last_known({}, {1}) == {-1}
last_known({5}, {}).empty()
std::vector<int> t(200000);
std::iota(t.begin(), t.end(), 0);
within(400, [&] { last_known(t, t); })
```

### Question
Quotes at 10, 20, 20, 30. A trade at 25 sees the second quote of time 20. A trade at 5 sees nothing.

### Logic
1. "The last one that is not later" is the neighbour of "the first one that is later".
2. So search for the first quote time that is **greater** than the trade time.
3. The position just before it is the answer. If the search returns 0, that is -1, which is exactly what you want.

### Code
```py
from bisect import bisect_right

def last_known(times, trades):
    return [bisect_right(times, t) - 1 for t in trades]
```
```cpp
#include <algorithm>
#include <vector>

std::vector<int> last_known(const std::vector<int>& times, const std::vector<int>& trades) {
    std::vector<int> out;
    out.reserve(trades.size());
    for (int t : trades) out.push_back(static_cast<int>(std::upper_bound(times.begin(), times.end(), t) - times.begin()) - 1);
    return out;
}
```
Taking `bisect_left` instead gives the last quote **strictly before** the trade. Both can be right. If quotes and trades can carry the same time, ask which came first, because using a quote that came later is looking into the future.

## The slowest pace that still works
medium | 11 | binary search on the answer

You work through blocks of shares one after the other. Every minute you trade up to `rate` shares of the current block. A new block starts in a new minute. Write `slowest_rate(blocks, minutes)`, which returns the smallest rate that finishes all blocks in time. `minutes` is at least the number of blocks.

```py starter
def slowest_rate(blocks, minutes):
    return max(blocks)
```
```py tests
slowest_rate([300, 700, 450], 8) == 225
slowest_rate([300, 700, 450], 3) == 700  # one minute each
slowest_rate([10], 10) == 1
slowest_rate([3, 6, 7, 11], 8) == 4
slowest_rate([1000000000], 2) == 500000000
```
```cpp starter
#include <algorithm>
#include <vector>

int slowest_rate(const std::vector<int>& blocks, long long minutes) {
    return *std::max_element(blocks.begin(), blocks.end());
}
```
```cpp tests
slowest_rate({300, 700, 450}, 8) == 225
slowest_rate({300, 700, 450}, 3) == 700  // one minute each
slowest_rate({10}, 10) == 1
slowest_rate({3, 6, 7, 11}, 8) == 4
slowest_rate({1000000000}, 2) == 500000000
```

### Question
With 225 shares a minute, the blocks 300, 700 and 450 take 2, 4 and 2 minutes, together 8. With 224 the last one takes 3 minutes, and that is one too many.

### Logic
1. Checking a rate is easy: divide each block by the rate, round **up**, and add everything.
2. If a rate is fast enough, every larger rate is too. So the rates look like no, no, no, yes, yes.
3. The smallest possible rate is 1. The largest one you ever need is the largest block, because a block takes at least one minute.
4. Search for the first yes between these two.

### Code
```py
def slowest_rate(blocks, minutes):
    lo, hi = 1, max(blocks)
    while lo < hi:
        rate = (lo + hi) // 2
        if sum((b + rate - 1) // rate for b in blocks) <= minutes:
            hi = rate
        else:
            lo = rate + 1
    return lo
```
```cpp
#include <algorithm>
#include <vector>

int slowest_rate(const std::vector<int>& blocks, long long minutes) {
    int lo = 1, hi = *std::max_element(blocks.begin(), blocks.end());
    while (lo < hi) {
        const int rate = lo + (hi - lo) / 2;
        long long needed = 0;
        for (int b : blocks) needed += (b - 1) / rate + 1;
        if (needed <= minutes) hi = rate;
        else lo = rate + 1;
    }
    return lo;
}
```
`(b + rate - 1) // rate` rounds up without floating point. The C++ version uses `(b - 1) / rate + 1`, which is the same for `b` above 0 and cannot overflow.

## The yield that fits the price
medium | 11 | bisection, bonds

A bond pays `coupon` at the end of each year for `years` years, and 100 at the end. Write `bond_yield(price, coupon, years)`, which returns the yearly rate `y` at which the payments are worth exactly `price` today. A payment after `t` years is worth `payment / (1 + y) ** t`. The answer lies between -0.5 and 1.

```py starter
def bond_yield(price, coupon, years):
    return coupon / price
```
```py tests
near(bond_yield(100, 5, 3), 0.05, 1e-7)
near(bond_yield(97, 5, 3), 0.0612492, 1e-6)
near(bond_yield(110, 5, 10), 0.0378052, 1e-6)
near(bond_yield(120, 0, 10), -0.0180670, 1e-6)  # the yield is negative
near(bond_yield(50, 0, 1), 1.0, 1e-7)
```
```cpp starter
double bond_yield(double price, double coupon, int years) {
    return coupon / price;
}
```
```cpp tests
near(bond_yield(100, 5, 3), 0.05, 1e-7)
near(bond_yield(97, 5, 3), 0.0612492, 1e-6)
near(bond_yield(110, 5, 10), 0.0378052, 1e-6)
near(bond_yield(120, 0, 10), -0.0180670, 1e-6)  // the yield is negative
near(bond_yield(50, 0, 1), 1.0, 1e-7)
```

### Question
At a yield of 5 percent, a bond that pays 5 per year is worth exactly 100. If it costs only 97, you earn more than 5 percent.

### Logic
1. For a given yield you can compute the value: add up all payments, each divided by `(1 + y)` to the power of its year.
2. The higher the yield, the lower the value. So the question "is the value above the price?" changes its answer exactly once.
3. Start with the range from -0.5 to 1. Take the middle.
4. If the value there is above the price, the yield must be higher. Otherwise it is lower or right.
5. Repeat 60 times. Then the range is far smaller than any rounding error.

### Code
```py
def bond_yield(price, coupon, years):
    def value(y):
        payments = sum(coupon / (1 + y) ** t for t in range(1, years + 1))
        return payments + 100 / (1 + y) ** years

    lo, hi = -0.5, 1.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if value(mid) > price:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2
```
```cpp
double bond_yield(double price, double coupon, int years) {
    const auto value = [&](double y) {
        double sum = 0, discount = 1;
        for (int t = 1; t <= years; ++t) {
            discount /= 1 + y;
            sum += coupon * discount;
        }
        return sum + 100 * discount;
    };
    double lo = -0.5, hi = 1.0;
    for (int i = 0; i < 60; ++i) {
        const double mid = (lo + hi) / 2;
        if (value(mid) > price) lo = mid;
        else hi = mid;
    }
    return (lo + hi) / 2;
}
```
Do not write `while value(mid) != price`. With floating point it may never be exactly equal, and the loop runs forever. A fixed number of rounds always ends.

## Split the day fairly
hard | 15 | binary search on the answer, greedy

A day's volume per minute must be cut into `k` parts of neighbouring minutes, one for each worker. Write `fair_split(volume, k)`, which returns the smallest possible size of the **largest** part. Parts may be empty.

```py starter
def fair_split(volume, k):
    return sum(volume)
```
```py tests
fair_split([7, 2, 5, 10, 8], 2) == 18  # 7 2 5 and 10 8
fair_split([1, 2, 3, 4, 5], 3) == 6  # 1 2 3, 4, 5
fair_split([5, 5, 5], 1) == 15
fair_split([5, 9, 1], 10) == 9  # never below the largest minute
fair_split([4], 1) == 4
within(1.5, lambda: fair_split([i % 100 + 1 for i in range(50000)], 7))
```
```cpp starter
#include <vector>

long long fair_split(const std::vector<int>& volume, int k) {
    long long all = 0;
    for (int v : volume) all += v;
    return all;
}
```
```cpp tests
fair_split({7, 2, 5, 10, 8}, 2) == 18  // 7 2 5 and 10 8
fair_split({1, 2, 3, 4, 5}, 3) == 6  // 1 2 3, 4, 5
fair_split({5, 5, 5}, 1) == 15
fair_split({5, 9, 1}, 10) == 9  // never below the largest minute
fair_split({4}, 1) == 4
std::vector<int> many;
for (int i = 0; i < 200000; ++i) many.push_back(i % 100 + 1);
within(400, [&] { fair_split(many, 7); })
```

### Question
7, 2, 5, 10, 8 for two workers: cutting after the 5 gives 14 and 18. Every other cut has a larger maximum, so the answer is 18.

### Logic
1. Turn the question around. Suppose no part may be larger than some limit. How many parts do you need then?
2. That is easy to answer: go from left to right and fill the current part. When the next minute does not fit any more, begin a new part.
3. The larger the limit, the fewer parts you need. So the limits look like no, no, no, yes, yes, where yes means "at most `k` parts".
4. The limit cannot be below the largest single minute, and never has to be above the total.
5. Search for the first yes.

### Code
```py
def fair_split(volume, k):
    def parts(limit):
        count, current = 1, 0
        for v in volume:
            if current + v > limit:
                count += 1
                current = 0
            current += v
        return count

    lo, hi = max(volume), sum(volume)
    while lo < hi:
        limit = (lo + hi) // 2
        if parts(limit) <= k:
            hi = limit
        else:
            lo = limit + 1
    return lo
```
```cpp
#include <algorithm>
#include <vector>

long long fair_split(const std::vector<int>& volume, int k) {
    long long lo = 0, hi = 0;
    for (int v : volume) {
        lo = std::max<long long>(lo, v);
        hi += v;
    }
    const auto parts = [&](long long limit) {
        int count = 1;
        long long current = 0;
        for (int v : volume) {
            if (current + v > limit) { ++count; current = 0; }
            current += v;
        }
        return count;
    };
    while (lo < hi) {
        const long long limit = lo + (hi - lo) / 2;
        if (parts(limit) <= k) hi = limit;
        else lo = limit + 1;
    }
    return lo;
}
```
"Make the largest as small as possible" and "make the smallest as large as possible" are the sentences to listen for. They almost always mean: guess the limit, check it, search.
