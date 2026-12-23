---
title: Dynamic programming for trading
about: Positions as states, planning an order over the day, and finding hidden regimes
minutes: 35
---
Many questions of a trading desk have the same shape: at each moment you are in one of a few situations, each step costs or earns something, and you want the best way through all of them. A table with one row per moment and one column per situation solves this exactly. The method was invented for problems like these.

| Word | In plain words |
|---|---|
| position | flat (nothing), long (you own it), short (you owe it) |
| round trip | Buy and sell again |
| impact | Your own order moves the price against you |
| regime | A phase of the market, such as calm or nervous, that you cannot see directly |

## A position is a state

At the end of each day you are either flat or long. For each of the two, keep only the best amount of money you can have. The fee is paid for each buy:

```py run
prices = [10, 13, 12, 18, 17, 25]
fee = 2

flat, long = 0, float("-inf")
for p in prices:
    flat, long = max(flat, long + p), max(long, flat - p - fee)
    print(p, "flat", flat, "long", long)
```
```out
10 flat 0 long -12
13 flat 1 long -12
12 flat 1 long -12
18 flat 6 long -12
17 flat 6 long -12
25 flat 13 long -12
```

- `flat` today: you were flat already, or you sold today.
- `long` today: you were long already, or you bought today.
- Both new values use the **old** ones. Python calculates the right side first. In C++ and C# keep a copy of the old value.
- The result is the last `flat`. Two numbers of memory are enough.

New rules are new states. "After a sale you must wait one day" needs a third one: `waiting`. "You may go short" needs `short`. Draw the states as circles and the allowed moves as arrows, then write one line per circle.

This is also a useful tool for research. It gives the best possible profit with perfect knowledge of the future. If this number is small after costs, no strategy can work on this data.

## At most k round trips

A counter becomes part of the state: `flat[j]` and `long[j]` with `j` round trips begun:

```py run
def best(prices, k):
    flat = [0] * (k + 1)
    long = [float("-inf")] * (k + 1)
    for p in prices:
        for j in range(k, 0, -1):
            flat[j] = max(flat[j], long[j] + p)          # finish trip j
            long[j] = max(long[j], flat[j - 1] - p)      # begin trip j
    return flat[k]

prices = [3, 2, 6, 5, 0, 3]
print([best(prices, k) for k in range(4)])
```
```out
[0, 4, 7, 7]
```

The cost is days * k. If k is at least half the number of days, the limit does not matter, and the version without a counter is enough. Interviewers like to ask for this shortcut.

## Plan an order over the day

You have to sell 6 lots in 3 steps. A large piece moves the price: selling `x` lots in one step costs `x * x`. What you still hold at the end of a step is a risk and costs 2 per lot. How do you split the order?

State: the step, and the lots that are left. Go **backwards** in time: at the last step you must sell everything, so the cost is known. One step before, compare all possible pieces:

```py run
lots, steps, risk = 6, 3, 2

cost = [left * left for left in range(lots + 1)]          # last step: sell what is left
plan = []
for step in range(steps - 1):
    now, piece = [], []
    for left in range(lots + 1):
        options = [x * x + risk * (left - x) + cost[left - x] for x in range(left + 1)]
        now.append(min(options))
        piece.append(options.index(min(options)))
    cost = now
    plan.insert(0, piece)

left, pieces = lots, []
for piece in plan:
    pieces.append(piece[left])
    left -= piece[left]
print(cost[lots], pieces + [left])
```
```out
22 [3, 2, 1]
```

More at the beginning, less at the end, because holding is risky. Without the risk it would be three equal pieces. The famous model of Almgren and Chriss gives the same picture with a formula. The table also works when there is no formula, for example with a different impact at lunchtime.

## The most likely hidden path

You see only small and large moves. Behind them the market is calm or nervous. A nervous market makes large moves more often, and the regimes do not change every day. Which sequence of regimes explains best what you saw?

For each day and each regime, keep the probability of the best path that ends there:

```py run
stay = 0.8                                  # chance to stay in the same regime
large = {"calm": 0.1, "nervous": 0.6}       # chance of a large move
moves = "ssLLsLss"

best = {r: (0.5, "") for r in large}
for m in moves:
    new = {}
    for r in large:
        chance = large[r] if m == "L" else 1 - large[r]
        new[r] = max((p * (stay if q == r else 1 - stay) * chance, path + r[0]) for q, (p, path) in best.items())
    best = new
print(moves)
print(max(best.values())[1])
```
```out
ssLLsLss
ccnnnncc
```

The single small move in the middle does not end the nervous phase, because changing twice would be less likely than one small move in a nervous market. This method is called **Viterbi**. With many days the product becomes too small for a floating point number, so add logarithms in place of multiplying.

Careful in research: the path for day 5 uses what happened on days 6, 7 and 8. In a backtest this would be a look into the future.

## Sets as states

Sometimes you must know **which** elements are used up. With up to about 20 elements, a set fits into the bits of one number: bit i is 1 if element i is used.

```py run
fee = [[9, 2, 7], [6, 4, 3], [5, 8, 1]]     # fee[order][broker], each broker takes one order
n = 3
best = [float("inf")] * (1 << n)
best[0] = 0
for used in range(1 << n):
    order = used.bit_count()                 # so many orders have a broker already
    if order == n:
        continue
    for broker in range(n):
        if not used >> broker & 1:
            then = used | 1 << broker
            best[then] = min(best[then], best[used] + fee[order][broker])
print(best[-1], [f"{u:03b}: {b}" for u, b in enumerate(best)])
```
```out
9 ['000: 0', '001: 9', '010: 2', '011: 8', '100: 7', '101: 12', '110: 5', '111: 9']
```

2ⁿ states with n choices each. For 15 brokers this is half a million steps, while trying all orders would be 15! = 1.3 million million. In C++ use `std::popcount`, in C# `BitOperations.PopCount`.

# Practice

## One more rule
easy | 3 | dp, states
kind: choice
part: A position is a state

New rule: after you sell, you may not buy on the next day. Which states do you need at the end of a day?

```choices
- flat and long are still enough | From "flat" you could not tell whether buying is allowed tomorrow.
+ long, just sold, and free | From "just sold" the only way leads to "free". From "free" you may buy.
- One state for each past day | Only yesterday matters, not the whole history.
- long, short and flat | Nobody asked for short positions. The waiting is still missing.
```

### Question
Two traders own nothing. One sold today, the other one last week. Who may buy tomorrow?

### Logic
1. They have different possibilities, so they are in different states.
2. Everybody else who owns nothing is in the same situation.

### Code
Test for a good set of states: two histories in the same state must allow exactly the same future.

## Wait one day
medium | 10 | dp, states
part: A position is a state

Write `best_with_rest(prices, fee)`: the largest profit when you hold at most one share, pay `fee` for each buy, and may not buy on the day after a sale. You may buy and sell as often as you like within these rules.

```py starter
def best_with_rest(prices, fee):
    return sum(max(0, b - a) for a, b in zip(prices, prices[1:]))
```
```py tests
best_with_rest([1, 2, 3, 0, 2], 0) == 3
best_with_rest([1, 2, 3, 0, 2], 1) == 1
best_with_rest([5, 4, 3], 0) == 0
best_with_rest([], 0) == 0
best_with_rest([1, 9, 2, 9], 0) == 8
best_with_rest([1, 9, 9, 2, 9], 0) == 15
best_with_rest([6, 1, 3, 2, 4, 7], 0) == 6
```
```cpp starter
#include <vector>

int best_with_rest(const std::vector<int>& prices, int fee) {
    return 0;
}
```
```cpp tests
best_with_rest({1, 2, 3, 0, 2}, 0) == 3
best_with_rest({1, 2, 3, 0, 2}, 1) == 1
best_with_rest({5, 4, 3}, 0) == 0
best_with_rest({}, 0) == 0
best_with_rest({1, 9, 2, 9}, 0) == 8
best_with_rest({1, 9, 9, 2, 9}, 0) == 15
best_with_rest({6, 1, 3, 2, 4, 7}, 0) == 6
```
```cs starter
int BestWithRest(int[] prices, int fee)
{
    return 0;
}
```
```cs tests
BestWithRest([1, 2, 3, 0, 2], 0) == 3
BestWithRest([1, 2, 3, 0, 2], 1) == 1
BestWithRest([5, 4, 3], 0) == 0
BestWithRest([], 0) == 0
BestWithRest([1, 9, 2, 9], 0) == 8
BestWithRest([1, 9, 9, 2, 9], 0) == 15
BestWithRest([6, 1, 3, 2, 4, 7], 0) == 6
```

### Question
Which arrows lead into each of the three states long, sold today, and free?

### Logic
1. `long` = long before, or bought today, which is only possible from `free`.
2. `sold` = long before, plus today's price.
3. `free` = free before, or sold yesterday.
4. All three use the values of yesterday.
5. The answer is the better one of `sold` and `free` at the end.

### Code
```py
def best_with_rest(prices, fee):
    long, sold, free = float("-inf"), float("-inf"), 0
    for p in prices:
        long, sold, free = max(long, free - p - fee), long + p, max(free, sold)
    return max(sold, free)
```
```cpp
#include <algorithm>
#include <vector>

int best_with_rest(const std::vector<int>& prices, int fee) {
    const int never = -1'000'000'000;
    int hold = never, sold = never, free = 0;
    for (int p : prices) {
        int old_hold = hold, old_sold = sold;
        hold = std::max(hold, free - p - fee);
        sold = old_hold + p;
        free = std::max(free, old_sold);
    }
    return std::max(sold, free);
}
```
```cs
int BestWithRest(int[] prices, int fee)
{
    const int never = -1_000_000_000;
    int hold = never, sold = never, free = 0;
    foreach (int p in prices)
        (hold, sold, free) = (Math.Max(hold, free - p - fee), hold + p, Math.Max(free, sold));
    return Math.Max(sold, free);
}
```
`long` is a word of the language in C++ and C#, so the name is `hold` there. The start value "never" must be very small, but not the smallest number there is: adding a negative number to it would overflow.

## The best position path
medium | 11 | dp, long short flat
part: A position is a state

You know the return of the next days. On each day your position is -1, 0 or 1. Your profit on a day is position * return. Each change of the position by 1 costs `cost`, so from -1 to 1 it is twice the cost. You start at 0. Write `oracle(returns, cost)`: the largest total profit. The position at the end does not have to be 0.

```py starter
def oracle(returns, cost):
    return sum(abs(r) for r in returns)
```
```py tests
oracle([5, -4, 3], 0) == 12
oracle([5, -4, 3], 1) == 7
oracle([5, -4, 3], 10) == 0
oracle([5, -1, 5], 2) == 7  # holding through a small loss
oracle([-3, -3], 1) == 5
oracle([], 1) == 0
oracle([1, 1, 1, -9], 1) == 9
```
```cpp starter
#include <vector>

int oracle(const std::vector<int>& returns, int cost) {
    return 0;
}
```
```cpp tests
oracle({5, -4, 3}, 0) == 12
oracle({5, -4, 3}, 1) == 7
oracle({5, -4, 3}, 10) == 0
oracle({5, -1, 5}, 2) == 7
oracle({-3, -3}, 1) == 5
oracle({}, 1) == 0
oracle({1, 1, 1, -9}, 1) == 9
```
```cs starter
int Oracle(int[] returns, int cost)
{
    return 0;
}
```
```cs tests
Oracle([5, -4, 3], 0) == 12
Oracle([5, -4, 3], 1) == 7
Oracle([5, -4, 3], 10) == 0
Oracle([5, -1, 5], 2) == 7
Oracle([-3, -3], 1) == 5
Oracle([], 1) == 0
Oracle([1, 1, 1, -9], 1) == 9
```

### Question
There are three states. From how many states can each one be reached, and what does each way cost?

### Logic
1. `best[q]` = the best profit so far if the position is q. At the start, 0 for q = 0, and impossible for the others.
2. For a new day and each new position p: the best over all old positions q of `best[q] - cost * |p - q|`, plus `p * return`.
3. The answer is the largest of the three at the end.

### Code
```py
def oracle(returns, cost):
    best = {0: 0, 1: float("-inf"), -1: float("-inf")}
    for r in returns:
        best = {p: max(best[q] - cost * abs(p - q) for q in best) + p * r for p in best}
    return max(best.values())
```
```cpp
#include <algorithm>
#include <array>
#include <cstdlib>
#include <vector>

int oracle(const std::vector<int>& returns, int cost) {
    const int never = -1'000'000'000;
    std::array<int, 3> best{never, 0, never};          // place p + 1 for position p
    for (int r : returns) {
        std::array<int, 3> next{never, never, never};
        for (int p = 0; p < 3; ++p) {
            for (int q = 0; q < 3; ++q) next[p] = std::max(next[p], best[q] - cost * std::abs(p - q));
            next[p] += (p - 1) * r;
        }
        best = next;
    }
    return *std::ranges::max_element(best);
}
```
```cs
int Oracle(int[] returns, int cost)
{
    const int never = -1_000_000_000;
    int[] best = [never, 0, never];                     // place p + 1 for position p
    foreach (int r in returns)
        best = [.. Enumerable.Range(0, 3).Select(p =>
            Enumerable.Range(0, 3).Max(q => best[q] - cost * Math.Abs(p - q)) + (p - 1) * r)];
    return best.Max();
}
```
This is a good upper limit for research: if your strategy earns 80 percent of the oracle, there is a look into the future somewhere.

## Exactly the shortcut
easy | 3 | dp, limits
kind: choice
part: At most k round trips

There are 100 days of prices, and up to k = 5,000 round trips are allowed. What is the smartest way to solve it?

```choices
- Fill the table with 100 * 5,000 cells | It works, but nearly all cells hold the same value.
- Answer 0, because so many trips are impossible | Fewer trips are allowed, and they can earn money.
+ Ignore the limit | At most 50 round trips fit into 100 days, so the limit never matters.
- Use k = 100 | That is right as well, but still 100 times more work than needed.
```

### Question
How many round trips fit into 100 days at most, if buying and selling happen on different days?

### Logic
1. Each trip needs two days, so 50 at most.
2. A limit above that is no limit. Then every rise can be collected, in one pass.

### Code
In real interviews this is a hidden test case: k is a million and the table does not fit into memory.

## A limited number of trips
hard | 11 | dp, limits
part: At most k round trips

Write `best_trips(prices, k, fee)`: the largest profit with at most `k` round trips and a fee per round trip. At most one share at a time. `k` can be very large.

```py starter
def best_trips(prices, k, fee):
    return max((b - a - fee for i, a in enumerate(prices) for b in prices[i:]), default=0)
```
```py tests
best_trips([3, 2, 6, 5, 0, 3], 2, 0) == 7
best_trips([3, 2, 6, 5, 0, 3], 1, 0) == 4
best_trips([3, 2, 6, 5, 0, 3], 2, 3) == 1
best_trips([3, 2, 6, 5, 0, 3], 0, 0) == 0
best_trips([5, 4, 3], 3, 0) == 0
best_trips([1, 5, 2, 8, 3, 9], 2, 0) == 13
best_trips([1, 5, 2, 8, 3, 9], 10**9, 0) == 16
best_trips([1, 5, 2, 8, 3, 9], 10**9, 2) == 10
best_trips([], 2, 0) == 0
best_trips([1, 9, 8, 7], 2, 1) == 7  # one trip is enough
```
```cpp starter
#include <vector>

int best_trips(const std::vector<int>& prices, int k, int fee) {
    return 0;
}
```
```cpp tests
best_trips({3, 2, 6, 5, 0, 3}, 2, 0) == 7
best_trips({3, 2, 6, 5, 0, 3}, 1, 0) == 4
best_trips({3, 2, 6, 5, 0, 3}, 2, 3) == 1
best_trips({3, 2, 6, 5, 0, 3}, 0, 0) == 0
best_trips({5, 4, 3}, 3, 0) == 0
best_trips({1, 5, 2, 8, 3, 9}, 2, 0) == 13
best_trips({1, 5, 2, 8, 3, 9}, 1000000000, 0) == 16
best_trips({1, 5, 2, 8, 3, 9}, 1000000000, 2) == 10
best_trips({}, 2, 0) == 0
best_trips({1, 9, 8, 7}, 2, 1) == 7  // one trip is enough
```
```cs starter
int BestTrips(int[] prices, int k, int fee)
{
    return 0;
}
```
```cs tests
BestTrips([3, 2, 6, 5, 0, 3], 2, 0) == 7
BestTrips([3, 2, 6, 5, 0, 3], 1, 0) == 4
BestTrips([3, 2, 6, 5, 0, 3], 2, 3) == 1
BestTrips([3, 2, 6, 5, 0, 3], 0, 0) == 0
BestTrips([5, 4, 3], 3, 0) == 0
BestTrips([1, 5, 2, 8, 3, 9], 2, 0) == 13
BestTrips([1, 5, 2, 8, 3, 9], 1_000_000_000, 0) == 16
BestTrips([1, 5, 2, 8, 3, 9], 1_000_000_000, 2) == 10
BestTrips([], 2, 0) == 0
BestTrips([1, 9, 8, 7], 2, 1) == 7  // one trip is enough
```

### Question
Which two numbers do you keep for each j from 1 to k? And how do you prevent a table with a million million cells?

### Logic
1. Cut `k` down to half the number of days. More trips are impossible.
2. `long[j]` = the best amount while trip j is open, `flat[j]` = the best amount with at most j finished trips.
3. For each price, for each j: maybe finish trip j, `flat[j] = max(flat[j], long[j] + p - fee)`. Maybe begin it, `long[j] = max(long[j], flat[j-1] - p)`.
4. The answer is `flat[k]`.

### Code
```py
def best_trips(prices, k, fee):
    k = min(k, len(prices) // 2)
    flat, long = [0] * (k + 1), [float("-inf")] * (k + 1)
    for p in prices:
        for j in range(1, k + 1):
            flat[j] = max(flat[j], long[j] + p - fee, flat[j - 1])
            long[j] = max(long[j], flat[j - 1] - p)
    return flat[k]
```
```cpp
#include <algorithm>
#include <vector>

int best_trips(const std::vector<int>& prices, int k, int fee) {
    k = std::min(k, static_cast<int>(prices.size() / 2));
    std::vector<int> flat(k + 1, 0), hold(k + 1, -1'000'000'000);
    for (int p : prices)
        for (int j = 1; j <= k; ++j) {
            flat[j] = std::max({flat[j], hold[j] + p - fee, flat[j - 1]});
            hold[j] = std::max(hold[j], flat[j - 1] - p);
        }
    return flat[k];
}
```
```cs
int BestTrips(int[] prices, int k, int fee)
{
    k = Math.Min(k, prices.Length / 2);
    var flat = new int[k + 1];
    int[] hold = [.. Enumerable.Repeat(-1_000_000_000, k + 1)];
    foreach (int p in prices)
        for (int j = 1; j <= k; j++)
        {
            flat[j] = Math.Max(Math.Max(flat[j], hold[j] + p - fee), flat[j - 1]);
            hold[j] = Math.Max(hold[j], flat[j - 1] - p);
        }
    return flat[k];
}
```
Going up with j is harmless here: selling and buying at the same price on the same day changes nothing, and with a fee it only costs.

## Split the large order
medium | 11 | dp, execution
part: Plan an order over the day

Write `schedule(lots, impact, risk)`: `impact[t]` says how expensive step t is: selling `x` lots in it costs `impact[t] * x * x`. After each step except the last, every lot you still hold costs `risk`. After the last step nothing may be left. Return the smallest total cost.

```py starter
def schedule(lots, impact, risk):
    return impact[0] * lots * lots
```
```py tests
schedule(6, [1, 1, 1], 0) == 12
schedule(6, [1, 1, 1], 2) == 22
schedule(4, [3], 5) == 48
schedule(5, [1, 9, 1], 0) == 13  # lunchtime is expensive
schedule(0, [1, 1], 7) == 0
schedule(3, [1, 1], 100) == 9
schedule(4, [1, 3], 0) == 12
within(2.0, lambda: schedule(150, [1, 2, 1, 3] * 5, 1))
```
```cpp starter
#include <vector>

long long schedule(int lots, const std::vector<long long>& impact, long long risk) {
    return 0;
}
```
```cpp tests
schedule(6, {1, 1, 1}, 0) == 12
schedule(6, {1, 1, 1}, 2) == 22
schedule(4, {3}, 5) == 48
schedule(5, {1, 9, 1}, 0) == 13
schedule(0, {1, 1}, 7) == 0
schedule(3, {1, 1}, 100) == 9
schedule(4, {1, 3}, 0) == 12
```
```cs starter
long Schedule(int lots, long[] impact, long risk)
{
    return 0;
}
```
```cs tests
Schedule(6, [1, 1, 1], 0) == 12L
Schedule(6, [1, 1, 1], 2) == 22L
Schedule(4, [3], 5) == 48L
Schedule(5, [1, 9, 1], 0) == 13L
Schedule(0, [1, 1], 7) == 0L
Schedule(3, [1, 1], 100) == 9L
Schedule(4, [1, 3], 0) == 12L
```

### Question
At the last step there is nothing to decide. What does it cost, for each number of lots that could be left? What does the step before it have to compare?

### Logic
1. `cost[left]` for the last step: `impact * left * left`.
2. Go back step by step. For each `left` try every piece `x` from 0 to `left`: `impact[t] * x * x + risk * (left - x) + cost[left - x]`.
3. After the first step, the answer is `cost[lots]`.

### Code
```py
def schedule(lots, impact, risk):
    cost = [impact[-1] * left * left for left in range(lots + 1)]
    for i in reversed(impact[:-1]):
        cost = [min(i * x * x + risk * (left - x) + cost[left - x] for x in range(left + 1))
                for left in range(lots + 1)]
    return cost[lots]
```
```cpp
#include <algorithm>
#include <vector>

long long schedule(int lots, const std::vector<long long>& impact, long long risk) {
    std::vector<long long> cost(lots + 1);
    for (long long left = 0; left <= lots; ++left) cost[left] = impact.back() * left * left;
    for (int t = static_cast<int>(impact.size()) - 2; t >= 0; --t) {
        std::vector<long long> now(lots + 1);
        for (long long left = 0; left <= lots; ++left) {
            now[left] = impact[t] * left * left;
            for (long long x = 0; x < left; ++x)
                now[left] = std::min(now[left], impact[t] * x * x + risk * (left - x) + cost[left - x]);
        }
        cost = std::move(now);
    }
    return cost[lots];
}
```
```cs
long Schedule(int lots, long[] impact, long risk)
{
    long[] cost = [.. Enumerable.Range(0, lots + 1).Select(left => impact[^1] * left * left)];
    for (int t = impact.Length - 2; t >= 0; t--)
        cost = [.. Enumerable.Range(0, lots + 1).Select(left =>
            Enumerable.Range(0, left + 1).Min(x => impact[t] * x * x + risk * (left - x) + cost[left - x]))];
    return cost[lots];
}
```
The cost is steps * lots². For large orders count in blocks of 1,000 shares, the plan hardly changes.

## Why backwards
easy | 3 | dp, time
kind: choice
part: Plan an order over the day

Why does the plan for the order start with the last step?

```choices
- Because the last step is the most expensive one | It can be the cheapest one, this depends on the impact.
+ Because its cost is known without any decision | What is left has to go. Everything before builds on this.
- Because time runs backwards in a table | A table has no direction of its own.
- Because the first step cannot be calculated | It can, once all later costs are known.
```

### Question
At which moment do you know the cost for sure, without knowing what comes later?

### Logic
1. At step 1 the cost of a piece depends on how expensive the rest will be.
2. At the last step there is no rest.

### Code
"Begin where there is nothing left to decide" is how options, stopping problems and games are solved. With perfect information you could also go forward. As soon as chance is involved, only backward works.

## Name the regime
hard | 13 | dp, viterbi
part: The most likely hidden path

Write `regimes(moves, large, stay)`. `moves` is a text with `s` and `L`. `large` holds the chance of a large move in regime 0 and in regime 1. With probability `stay` the regime stays the same from one day to the next. Both regimes are equally likely on the first day. Return the most likely sequence of regimes as a text of 0 and 1. It must also work for 5,000 days.

```py starter
def regimes(moves, large, stay):
    return "".join("1" if m == "L" else "0" for m in moves)
```
```py tests
regimes("ssLLsLss", (0.1, 0.6), 0.8) == "00111100"
regimes("ssLLsLss", (0.1, 0.6), 0.5) == "00110100"
regimes("ssLsss", (0.1, 0.6), 0.95) == "000000"
regimes("L", (0.1, 0.6), 0.9) == "1"
regimes("s" * 2500 + "L" * 2500, (0.1, 0.6), 0.9) == "0" * 2500 + "1" * 2500
```
```cpp starter
#include <string>

std::string regimes(const std::string& moves, double large0, double large1, double stay) {
    return moves;
}
```
```cpp tests
regimes("ssLLsLss", 0.1, 0.6, 0.8) == "00111100"
regimes("ssLLsLss", 0.1, 0.6, 0.5) == "00110100"
regimes("ssLsss", 0.1, 0.6, 0.95) == "000000"
regimes("L", 0.1, 0.6, 0.9) == "1"
regimes(std::string(2500, 's') + std::string(2500, 'L'), 0.1, 0.6, 0.9) == std::string(2500, '0') + std::string(2500, '1')
```
```cs starter
string Regimes(string moves, double large0, double large1, double stay)
{
    return moves;
}
```
```cs tests
Regimes("ssLLsLss", 0.1, 0.6, 0.8) == "00111100"
Regimes("ssLLsLss", 0.1, 0.6, 0.5) == "00110100"
Regimes("ssLsss", 0.1, 0.6, 0.95) == "000000"
Regimes("L", 0.1, 0.6, 0.9) == "1"
Regimes(new string('s', 2500) + new string('L', 2500), 0.1, 0.6, 0.9) == new string('0', 2500) + new string('1', 2500)
```

### Question
What is 0.5 multiplied 5,000 times by numbers below 1, as a floating point number? What can you do in place of multiplying?

### Logic
1. Use logarithms: the best path has the largest **sum** of logarithms.
2. For each day and regime r: from which regime q is it best to come? `score[q] + log(stay or 1 - stay)`. Write down q.
3. Add the logarithm of the chance of today's move in regime r.
4. At the end take the better regime, and walk back over the notes.

### Code
```py
from math import log

def regimes(moves, large, stay):
    score, notes = [0.0, 0.0], []
    for day, m in enumerate(moves):
        new, note = [], []
        for r in (0, 1):
            ways = [score[q] + (log(stay if q == r else 1 - stay) if day else 0) for q in (0, 1)]
            q = r if ways[r] >= ways[1 - r] else 1 - r
            note.append(q)
            new.append(ways[q] + log(large[r] if m == "L" else 1 - large[r]))
        score = new
        notes.append(note)
    r = 0 if score[0] >= score[1] else 1
    path = []
    for note in reversed(notes):
        path.append(str(r))
        r = note[r]
    return "".join(reversed(path))
```
```cpp
#include <algorithm>
#include <array>
#include <cmath>
#include <string>
#include <vector>

std::string regimes(const std::string& moves, double large0, double large1, double stay) {
    const std::array<double, 2> large{large0, large1};
    std::array<double, 2> score{0, 0};
    std::vector<std::array<int, 2>> notes;
    for (size_t day = 0; day < moves.size(); ++day) {
        std::array<double, 2> next{};
        std::array<int, 2> note{};
        for (int r = 0; r < 2; ++r) {
            double same = score[r] + (day ? std::log(stay) : 0), other = score[1 - r] + (day ? std::log(1 - stay) : 0);
            note[r] = same >= other || day == 0 ? r : 1 - r;
            next[r] = (day ? std::max(same, other) : 0) + std::log(moves[day] == 'L' ? large[r] : 1 - large[r]);
        }
        score = next;
        notes.push_back(note);
    }
    std::string path(moves.size(), '0');
    int r = score[0] >= score[1] ? 0 : 1;
    for (size_t day = moves.size(); day-- > 0;) {
        path[day] = static_cast<char>('0' + r);
        r = notes[day][r];
    }
    return path;
}
```
```cs
string Regimes(string moves, double large0, double large1, double stay)
{
    double[] large = [large0, large1], score = [0, 0];
    var notes = new List<int[]>();
    for (int day = 0; day < moves.Length; day++)
    {
        var next = new double[2];
        var note = new int[2];
        for (int r = 0; r < 2; r++)
        {
            double same = score[r] + (day > 0 ? Math.Log(stay) : 0), other = score[1 - r] + (day > 0 ? Math.Log(1 - stay) : 0);
            note[r] = same >= other ? r : 1 - r;
            next[r] = Math.Max(same, other) + Math.Log(moves[day] == 'L' ? large[r] : 1 - large[r]);
        }
        score = next;
        notes.Add(note);
    }
    var path = new char[moves.Length];
    int now = score[0] >= score[1] ? 0 : 1;
    for (int day = moves.Length - 1; day >= 0; day--)
    {
        path[day] = (char)('0' + now);
        now = notes[day][now];
    }
    return new string(path);
}
```
With `stay = 0.5` the past says nothing about today, and each day is judged alone. The closer it comes to 1, the longer the regimes last.

## Regimes in a backtest
medium | 3 | viterbi, look-ahead
kind: choice
part: The most likely hidden path

A strategy trades only in calm regimes. The regimes were found with Viterbi over ten years of data. The backtest looks great. What is the first thing you check?

```choices
- Whether there are more than two regimes | Interesting, but it does not explain a result that is too good.
- Whether logarithms were used | Without them the path would fail visibly after a few hundred days.
+ Whether the regime of a day was found with later days | The path over all data knows the crisis before it begins.
- Whether calm days are more frequent than nervous ones | They are, in nearly every market.
```

### Question
When is the regime of the first day decided: on the first day, or at the end of the walk back?

### Logic
1. The walk back starts on the last day. So each regime depends on everything that came later.
2. Live, you only have the data up to today.

### Code
The honest version: for each day, run the method on the data up to this day, and take only its last regime. It will change its mind more often, and the profit will be smaller and real.

## Each order its broker
medium | 9 | dp, bitmask
part: Sets as states

`fee[i][b]` is the fee when broker `b` handles order `i`. There are at least as many brokers as orders, at most 14, and each broker takes at most one order. Write `cheapest_brokers(fee)`: the smallest total fee.

```py starter
def cheapest_brokers(fee):
    return sum(min(row) for row in fee)
```
```py tests
cheapest_brokers([[9, 2, 7], [6, 4, 3], [5, 8, 1]]) == 9
cheapest_brokers([[1, 2], [1, 9]]) == 3  # both want broker 0
cheapest_brokers([[5, 4, 3]]) == 3
cheapest_brokers([[7]]) == 7
cheapest_brokers([[(i * 7 + b * 5) % 11 + 1 for b in range(4)] for i in range(4)]) == 10
within(2.5, lambda: cheapest_brokers([[(i * i + b * 5) % 23 for b in range(12)] for i in range(12)]))
```
```cpp starter
#include <vector>

int cheapest_brokers(const std::vector<std::vector<int>>& fee) {
    return 0;
}
```
```cpp tests
cheapest_brokers({{9, 2, 7}, {6, 4, 3}, {5, 8, 1}}) == 9
cheapest_brokers({{1, 2}, {1, 9}}) == 3
cheapest_brokers({{5, 4, 3}}) == 3
cheapest_brokers({{7}}) == 7
cheapest_brokers({{4, 1, 3}, {2, 0, 5}}) == 3
```
```cs starter
int CheapestBrokers(int[][] fee)
{
    return 0;
}
```
```cs tests
CheapestBrokers([[9, 2, 7], [6, 4, 3], [5, 8, 1]]) == 9
CheapestBrokers([[1, 2], [1, 9]]) == 3
CheapestBrokers([[5, 4, 3]]) == 3
CheapestBrokers([[7]]) == 7
CheapestBrokers([[4, 1, 3], [2, 0, 5]]) == 3
```

### Question
If you know which brokers are used, do you also know which order comes next?

### Logic
1. The orders are handled in the order 0, 1, 2. So the number of used brokers is the number of the next order.
2. State: the set of used brokers as bits. `best[set]` = the smallest fee so far. The empty set costs 0.
3. For each set: if all orders are done, it is a candidate for the answer. Otherwise try each free broker for the next order.
4. Going through the sets as rising numbers is a right order, because adding a bit makes the number larger.

### Code
```py
def cheapest_brokers(fee):
    orders, brokers = len(fee), len(fee[0])
    best, answer = [float("inf")] * (1 << brokers), float("inf")
    best[0] = 0
    for used, cost in enumerate(best):
        order = used.bit_count()
        if order == orders:
            answer = min(answer, best[used])
        elif order < orders:
            for b in range(brokers):
                if not used >> b & 1:
                    then = used | 1 << b
                    best[then] = min(best[then], best[used] + fee[order][b])
    return answer
```
```cpp
#include <algorithm>
#include <bit>
#include <vector>

int cheapest_brokers(const std::vector<std::vector<int>>& fee) {
    const int orders = static_cast<int>(fee.size()), brokers = static_cast<int>(fee[0].size()), never = 1'000'000'000;
    std::vector<int> best(1u << brokers, never);
    best[0] = 0;
    int answer = never;
    for (unsigned used = 0; used < best.size(); ++used) {
        int order = std::popcount(used);
        if (order == orders) answer = std::min(answer, best[used]);
        if (order >= orders) continue;
        for (int b = 0; b < brokers; ++b)
            if (!(used >> b & 1)) {
                int& then = best[used | 1u << b];
                then = std::min(then, best[used] + fee[order][b]);
            }
    }
    return answer;
}
```
```cs
int CheapestBrokers(int[][] fee)
{
    int orders = fee.Length, brokers = fee[0].Length, answer = int.MaxValue;
    int[] best = [.. Enumerable.Repeat(1_000_000_000, 1 << brokers)];
    best[0] = 0;
    for (int used = 0; used < best.Length; used++)
    {
        int order = System.Numerics.BitOperations.PopCount((uint)used);
        if (order == orders) answer = Math.Min(answer, best[used]);
        if (order >= orders) continue;
        for (int b = 0; b < brokers; b++)
            if ((used >> b & 1) == 0)
                best[used | 1 << b] = Math.Min(best[used | 1 << b], best[used] + fee[order][b]);
    }
    return answer;
}
```
For hundreds of orders there is a special method, the Hungarian algorithm, O(n³). In Python it is ready as `scipy.optimize.linear_sum_assignment`.

## Read the set
easy | 3 | dp, bitmask
kind: number
part: Sets as states
answer: 13
unit:

Element i is in the set if bit i of the number is 1, and bit 0 is the last one. Which number stands for the set {0, 2, 3}?

### Question
What is the value of bit 0, bit 2 and bit 3?

### Logic
1. Bit 0 is worth 1, bit 2 is worth 4, bit 3 is worth 8.
2. Add them: 1 + 4 + 8 = 13.

### Code
```py
print(1 << 0 | 1 << 2 | 1 << 3)
```
Three tools are enough: `s >> i & 1` asks for element i, `s | 1 << i` adds it, `s & ~(1 << i)` takes it out.
