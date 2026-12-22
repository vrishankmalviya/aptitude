---
title: Stacks and queues
about: Decide what comes next by when it arrived, last in first out or first in first out
minutes: 30
---
A stack gives you back the thing you put in **last**. A queue gives you the thing that has waited **longest**. Both are trivial to use. The skill is to notice that a question is about one of them.

## A stack

```py run
stack = []
stack.append("a")
stack.append("b")
print(stack[-1])        # look at the top
print(stack.pop())      # take it
print(stack)
```
```out
b
b
['a']
```

You need a stack when the **most recent open thing** must be dealt with first: brackets, undo, a function that calls a function. Listen for "nested", "matching", "the last one before".

In `a * (b + [c - d])` every closing bracket must match the most recent open one:

```py run
def balanced(text):
    pairs = {")": "(", "]": "["}
    open_ones = []
    for c in text:
        if c in "([":
            open_ones.append(c)
        elif c in pairs:
            if not open_ones or open_ones.pop() != pairs[c]:
                return False
    return not open_ones            # nothing may stay open

for t in ["a*(b+[c-d])", "(a]", "(("]:
    print(t, balanced(t))
```
```out
a*(b+[c-d]) True
(a] False
(( False
```

Three things can go wrong: a wrong partner, a closing bracket with nothing open, and something left open at the end. Forgetting the third is the usual mistake.

## A queue

For a queue use `collections.deque`, not a list. `list.pop(0)` moves all other elements one place to the left, each time.

You need a queue when things are served in the order in which they came. The tax and accounting rule "first in, first out" is one: if you sell, you sell the shares you bought first.

```py run
from collections import deque

lots = deque([[100, 10], [50, 12]])       # shares, price paid
sell, price, profit = 120, 15, 0
while sell:
    lot = lots[0]
    n = min(sell, lot[0])
    profit += n * (price - lot[1])
    sell -= n
    lot[0] -= n
    if lot[0] == 0:
        lots.popleft()
    print(n, "bought at", lot[1])
print("profit", profit, "left", list(lots))
```
```out
100 bought at 10
20 bought at 12
profit 560 left [[30, 12]]
```

The loop looks exactly like the matching loop of an order book, and for the same reason: take from the front, as much as fits, and drop what is used up.

## The next larger one

On how many days do you have to wait for a higher price? The slow way looks ahead from every day. Turn it around: keep a stack of days that are **still waiting**. When a new price comes, it answers all waiting days with a lower price. They are on top, because the stack is always sorted:

```py run
prices = [30, 28, 25, 27, 31]
wait = [0] * len(prices)
waiting = []                              # days without an answer yet
for day, p in enumerate(prices):
    while waiting and prices[waiting[-1]] < p:
        d = waiting.pop()
        wait[d] = day - d
    waiting.append(day)
    print(p, "still waiting:", [prices[d] for d in waiting])
print(wait)
```
```out
30 still waiting: [30]
28 still waiting: [30, 28]
25 still waiting: [30, 28, 25]
27 still waiting: [30, 28, 27]
31 still waiting: [31]
[4, 3, 1, 1, 0]
```

Every day goes onto the stack once and leaves it at most once. So this is O(n), although there is a loop in a loop. The idea is called a **monotonic stack**, and it solves every question about "the next larger", "the previous smaller" or "how far until".

| Words in the question | Use |
|---|---|
| nested, matching, undo, most recent | stack |
| first come first served, oldest, level by level | queue |
| next larger, previous smaller | stack that stays sorted |
| largest of every window | queue that stays sorted |

> When you use the sorted stack, explain what the elements on it have in common: "all days on the stack are still waiting for a higher price". One sentence like this convinces more than the code.

# Practice

## What is left
easy | 5 | stacks, queues, tracing
kind: trace

What does this program print?

```py trace
from collections import deque

stack, queue = [], deque()
for x in [1, 2, 3, 4]:
    stack.append(x)
    queue.append(x)
    if x % 2 == 0:
        print(stack.pop(), queue.popleft())
print(stack, list(queue))
```
```out
2 1
4 2
[1, 3] [3, 4]
```

### Question
Both get the same numbers. At 2 and at 4 one number is taken from each.

### Logic
1. After 1 and 2 both hold 1, 2. The stack gives the last one, 2. The queue gives the first one, 1.
2. Now the stack holds 1 and the queue holds 2. Then 3 and 4 are added.
3. The stack 1, 3, 4 gives 4. The queue 2, 3, 4 gives 2.
4. Left are 1, 3 in the stack and 3, 4 in the queue.

### Code
Write the content of both next to each other after every step. It takes a minute and is always right.

## Brackets in a formula
easy | 8 | stacks, matching

A formula may contain `()`, `[]` and `{}`. Write `is_balanced(text)`, which says whether every bracket is closed by the right partner in the right order. All other characters are ignored.

```py starter
def is_balanced(text):
    return text.count("(") == text.count(")")
```
```py tests
is_balanced("max(0, s - [k + {r}])") == True
is_balanced("(a]") == False
is_balanced("([)]") == False  # crossed
is_balanced(")(") == False
is_balanced("((") == False  # never closed
is_balanced("") == True
is_balanced("no brackets") == True
```
```cpp starter
#include <algorithm>
#include <string_view>

bool is_balanced(std::string_view text) {
    return std::ranges::count(text, '(') == std::ranges::count(text, ')');
}
```
```cpp tests
is_balanced("max(0, s - [k + {r}])") == true
is_balanced("(a]") == false
is_balanced("([)]") == false  // crossed
is_balanced(")(") == false
is_balanced("((") == false  // never closed
is_balanced("") == true
is_balanced("no brackets") == true
```

### Question
Counting is not enough. `)(` has one of each and is still wrong, and so is `([)]`.

### Logic
1. An opening bracket has to wait for its partner. Put it on a stack.
2. A closing bracket must belong to the bracket that was opened **last**. Take that one from the stack. If there is none, or it is of another kind, the answer is no.
3. At the end nothing may be left on the stack.

### Code
```py
def is_balanced(text):
    partner = {")": "(", "]": "[", "}": "{"}
    waiting = []
    for c in text:
        if c in "([{":
            waiting.append(c)
        elif c in partner:
            if not waiting or waiting.pop() != partner[c]:
                return False
    return not waiting
```
```cpp
#include <string>
#include <string_view>

bool is_balanced(std::string_view text) {
    std::string waiting;
    for (char c : text) {
        if (c == '(') waiting.push_back(')');
        else if (c == '[') waiting.push_back(']');
        else if (c == '{') waiting.push_back('}');
        else if (c == ')' || c == ']' || c == '}') {
            if (waiting.empty() || waiting.back() != c) return false;
            waiting.pop_back();
        }
    }
    return waiting.empty();
}
```
The C++ version stores the bracket it **expects** instead of the one it saw. Then the comparison is a simple "equal", and a table of partners is not needed.

## Days until a higher price
medium | 10 | monotonic stack

Write `days_until_higher(prices)`. For each day it returns how many days you have to wait until the price is **strictly** higher, or 0 if that never happens.

```py starter
def days_until_higher(prices):
    return [0] * len(prices)
```
```py tests
days_until_higher([30, 28, 25, 27, 31]) == [4, 3, 1, 1, 0]
days_until_higher([1, 2, 3]) == [1, 1, 0]
days_until_higher([3, 2, 1]) == [0, 0, 0]
days_until_higher([5, 5, 6]) == [2, 1, 0]  # equal is not higher
days_until_higher([]) == []
within(1.5, lambda: days_until_higher(list(range(100000, 0, -1)) + [200000]))
```
```cpp starter
#include <vector>

std::vector<int> days_until_higher(const std::vector<int>& prices) {
    return std::vector<int>(prices.size(), 0);
}
```
```cpp tests
days_until_higher({30, 28, 25, 27, 31}) == {4, 3, 1, 1, 0}
days_until_higher({1, 2, 3}) == {1, 1, 0}
days_until_higher({3, 2, 1}) == {0, 0, 0}
days_until_higher({5, 5, 6}) == {2, 1, 0}  // equal is not higher
days_until_higher({}).empty()
std::vector<int> falling(100000);
std::iota(falling.rbegin(), falling.rend(), 0);
falling.push_back(200000);
within(400, [&] { days_until_higher(falling); })
```

### Question
The day with 30 waits until 31, four days later. The day with 25 waits only one day.

### Logic
1. Keep the days that still wait for a higher price.
2. When a new price arrives, it is the answer for every waiting day with a lower price. The most recent waiting days have the lowest prices, so they are on top of the stack.
3. Take days from the top as long as their price is lower, and write down the distance.
4. Then the new day itself starts to wait.
5. Whoever is still waiting at the end keeps the 0.

Each day enters and leaves the stack once. That is why this is fast even for a price that falls for 100,000 days.

### Code
```py
def days_until_higher(prices):
    wait = [0] * len(prices)
    waiting = []
    for day, p in enumerate(prices):
        while waiting and prices[waiting[-1]] < p:
            d = waiting.pop()
            wait[d] = day - d
        waiting.append(day)
    return wait
```
```cpp
#include <vector>

std::vector<int> days_until_higher(const std::vector<int>& prices) {
    std::vector<int> wait(prices.size(), 0), waiting;
    for (int day = 0; day < static_cast<int>(prices.size()); ++day) {
        while (!waiting.empty() && prices[waiting.back()] < prices[day]) {
            wait[waiting.back()] = day - waiting.back();
            waiting.pop_back();
        }
        waiting.push_back(day);
    }
    return wait;
}
```
Store the **days**, not the prices. From a day you can always get its price, but not the other way round.

## First in, first out
medium | 12 | queues, realised profit

Each trade is a pair of shares and price, with negative shares for a sell. A sell always closes the oldest shares you still have. Write `realised(trades)`, which returns the total profit of all sells. You never sell more than you hold.

```py starter
def realised(trades):
    return 0
```
```py tests
realised([(100, 10), (50, 12), (-120, 15)]) == 560  # 100 * 5 + 20 * 3
realised([(100, 10)]) == 0  # nothing sold yet
realised([(10, 5), (-10, 4)]) == -10
realised([(10, 5), (-4, 6), (10, 7), (-10, 8)]) == 26  # 4*1, then 6*3 + 4*1
realised([]) == 0
within(1.5, lambda: realised([(1, 10)] * 60000 + [(-1, 11)] * 60000))
```
```cpp given
#include <vector>

struct Trade { int qty; long long price; };
```
```cpp starter
long long realised(const std::vector<Trade>& trades) {
    return 0;
}
```
```cpp tests
realised({{100, 10}, {50, 12}, {-120, 15}}) == 560  // 100 * 5 + 20 * 3
realised({{100, 10}}) == 0  // nothing sold yet
realised({{10, 5}, {-10, 4}}) == -10
realised({{10, 5}, {-4, 6}, {10, 7}, {-10, 8}}) == 26  // 4*1, then 6*3 + 4*1
realised({}) == 0
std::vector<Trade> many(60000, Trade{1, 10});
many.resize(120000, Trade{-1, 11});
within(400, [&] { realised(many); })
```

### Question
You buy 100 at 10 and 50 at 12, then sell 120 at 15. The first 100 are the ones bought at 10, a profit of 500. The other 20 were bought at 12, a profit of 60.

### Logic
1. Keep a queue of what you bought: how many are left, and at what price.
2. A buy goes to the back of the queue.
3. A sell takes from the front. Take the smaller of "still to sell" and "left in this lot". Its profit is this number times the difference of the prices.
4. If a lot is used up, remove it. Go on until everything is sold.

### Code
```py
from collections import deque

def realised(trades):
    lots = deque()
    profit = 0
    for qty, price in trades:
        if qty > 0:
            lots.append([qty, price])
            continue
        left = -qty
        while left:
            lot = lots[0]
            n = min(left, lot[0])
            profit += n * (price - lot[1])
            left -= n
            lot[0] -= n
            if lot[0] == 0:
                lots.popleft()
    return profit
```
```cpp
#include <algorithm>
#include <deque>

long long realised(const std::vector<Trade>& trades) {
    std::deque<Trade> lots;
    long long profit = 0;
    for (const Trade& t : trades) {
        if (t.qty > 0) { lots.push_back(t); continue; }
        int left = -t.qty;
        while (left > 0) {
            Trade& lot = lots.front();
            const int n = std::min(left, lot.qty);
            profit += n * (t.price - lot.price);
            left -= n;
            lot.qty -= n;
            if (lot.qty == 0) lots.pop_front();
        }
    }
    return profit;
}
```
With last in, first out you would use a stack instead, and the profit would be a different number for the same trades. That is why reports must say which rule they use.

## A calculator for signals
medium | 10 | stacks, parsing

Signals are often stored with the operator **behind** its two inputs, because then no brackets are needed: `3 4 + 2 *` means (3 + 4) * 2. Write `calculate(tokens)`. The operators are `+`, `-`, `*`, `min` and `max`, everything else is a whole number. The formula is always valid.

```py starter
def calculate(tokens):
    return int(tokens[0])
```
```py tests
calculate(["3", "4", "+", "2", "*"]) == 14
calculate(["5"]) == 5
calculate(["2", "10", "-"]) == -8  # the order matters
calculate(["1", "2", "3", "*", "+"]) == 7
calculate(["7", "-3", "max", "4", "min"]) == 4
calculate(["-3", "-4", "*"]) == 12
```
```cpp starter
#include <string>
#include <vector>

int calculate(const std::vector<std::string>& tokens) {
    return std::stoi(tokens[0]);
}
```
```cpp tests
calculate({"3", "4", "+", "2", "*"}) == 14
calculate({"5"}) == 5
calculate({"2", "10", "-"}) == -8  // the order matters
calculate({"1", "2", "3", "*", "+"}) == 7
calculate({"7", "-3", "max", "4", "min"}) == 4
calculate({"-3", "-4", "*"}) == 12
```

### Question
In `1 2 3 * +` the `*` takes the 2 and the 3, the two most recent values. The `+` then takes the 1 and the 6.

### Logic
1. A number has to wait until an operator needs it. Put it on a stack.
2. An operator takes the two most recent values. The one on top is the **second** input, the one below it the first.
3. Put the result back on the stack, where the next operator finds it.
4. At the end one value is left: the answer.

### Code
```py
def calculate(tokens):
    apply = {
        "+": lambda a, b: a + b,
        "-": lambda a, b: a - b,
        "*": lambda a, b: a * b,
        "min": min,
        "max": max,
    }
    stack = []
    for t in tokens:
        if t in apply:
            b = stack.pop()
            a = stack.pop()
            stack.append(apply[t](a, b))
        else:
            stack.append(int(t))
    return stack[0]
```
```cpp
#include <algorithm>
#include <functional>
#include <map>
#include <string>
#include <vector>

int calculate(const std::vector<std::string>& tokens) {
    static const std::map<std::string, std::function<int(int, int)>> apply{
        {"+", [](int a, int b) { return a + b; }},
        {"-", [](int a, int b) { return a - b; }},
        {"*", [](int a, int b) { return a * b; }},
        {"min", [](int a, int b) { return std::min(a, b); }},
        {"max", [](int a, int b) { return std::max(a, b); }},
    };
    std::vector<int> stack;
    for (const auto& t : tokens) {
        const auto op = apply.find(t);
        if (op == apply.end()) { stack.push_back(std::stoi(t)); continue; }
        const int b = stack.back();
        stack.pop_back();
        stack.back() = op->second(stack.back(), b);
    }
    return stack.back();
}
```
A table of operators keeps the loop short, and a new operator is one new line. Checking "is it a number" first would trip over `-3`, which starts with an operator.

## The highest price in every window
hard | 14 | monotonic queue, windows

Write `rolling_max(prices, n)`, which returns the highest price of every `n` neighbouring prices. The first window ends at position `n - 1`. If there are fewer than `n` prices, return an empty list. The work must not grow with `n`.

```py starter
def rolling_max(prices, n):
    return [max(prices[i:i + n]) for i in range(len(prices) - n + 1)]
```
```py tests
rolling_max([1, 3, -1, -3, 5, 3, 6, 7], 3) == [3, 3, 5, 5, 6, 7]
rolling_max([9, 8, 7, 6], 2) == [9, 8, 7]
rolling_max([1, 2], 3) == []
rolling_max([4], 1) == [4]
rolling_max([5, 5, 1, 1], 2) == [5, 5, 1]  # equal values
within(0.6, lambda: rolling_max(list(range(40000, 0, -1)), 20000))
```
```cpp starter
#include <algorithm>
#include <vector>

std::vector<int> rolling_max(const std::vector<int>& prices, std::size_t n) {
    std::vector<int> out;
    for (std::size_t i = 0; i + n <= prices.size(); ++i)
        out.push_back(*std::max_element(prices.begin() + i, prices.begin() + i + n));
    return out;
}
```
```cpp tests
rolling_max({1, 3, -1, -3, 5, 3, 6, 7}, 3) == {3, 3, 5, 5, 6, 7}
rolling_max({9, 8, 7, 6}, 2) == {9, 8, 7}
rolling_max({1, 2}, 3).empty()
rolling_max({4}, 1) == {4}
rolling_max({5, 5, 1, 1}, 2) == {5, 5, 1}  // equal values
std::vector<int> falling(100000);
std::iota(falling.rbegin(), falling.rend(), 0);
within(150, [&] { rolling_max(falling, 50000); })
```

### Question
For 1, 3, -1, -3, 5 with windows of 3 the highest are 3, 3, 5. The starter is right, but looks at every element `n` times.

### Logic
1. When a new price comes in, every earlier price that is **lower or equal** is out of the game. It is older, so it leaves the window sooner, and it can never be the highest again.
2. So keep a queue of candidates: positions whose prices fall from front to back.
3. For a new price first remove all candidates at the back that are not higher. Then add its position at the back.
4. If the candidate at the front is too old for the window, remove it.
5. The front is the highest price of the window. Write it down as soon as the first window is complete.

### Code
```py
from collections import deque

def rolling_max(prices, n):
    candidates = deque()
    out = []
    for i, p in enumerate(prices):
        while candidates and prices[candidates[-1]] <= p:
            candidates.pop()
        candidates.append(i)
        if candidates[0] <= i - n:
            candidates.popleft()
        if i >= n - 1:
            out.append(prices[candidates[0]])
    return out
```
```cpp
#include <deque>
#include <vector>

std::vector<int> rolling_max(const std::vector<int>& prices, std::size_t n) {
    std::deque<std::size_t> candidates;
    std::vector<int> out;
    for (std::size_t i = 0; i < prices.size(); ++i) {
        while (!candidates.empty() && prices[candidates.back()] <= prices[i]) candidates.pop_back();
        candidates.push_back(i);
        if (candidates.front() + n <= i) candidates.pop_front();
        if (i + 1 >= n) out.push_back(prices[candidates.front()]);
    }
    return out;
}
```
This is the moving average's harder sister. For a sum you can take the leaving value away again. For a maximum you cannot, so you must remember who could come next. In C++ write `front + n <= i` instead of `i - n`, which would wrap around at the start.
