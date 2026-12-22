---
title: Recursion and backtracking
about: Let a function solve the smaller version of its own question, and try choices with a way back
minutes: 35
---
A recursive function calls itself with a smaller question. That sounds like a trick, but it is the most natural way to deal with things that contain smaller things of the same kind: a fund that holds funds, a folder with folders, all ways to split an order.

## Two sentences

Every recursive function consists of two sentences. The **base case**: what is the answer when there is nothing left to split? And the **step**: if somebody gave me the answer for the smaller parts, how would I build mine?

A fund has some money of its own and holds other funds:

```py run
fund = {"own": 5, "parts": [
    {"own": 10, "parts": []},
    {"own": 2, "parts": [{"own": 1, "parts": []}]},
]}

def value(f):
    return f["own"] + sum(value(p) for p in f["parts"])

print(value(fund))
```
```out
18
```

Read it as a sentence: the value of a fund is its own money plus the values of its parts. A fund without parts is the base case, because the sum of nothing is 0.

**Trust the call.** While you write the step, do not follow the inner calls in your head. Assume that `value(p)` is right and only check that you use it correctly. That is the whole secret.

## See the calls

When you do have to follow it, print the depth:

```py run
def halve(n, depth=0):
    print("  " * depth + f"halve({n})")
    if n <= 1:
        return 0
    result = 1 + halve(n // 2, depth + 1)
    print("  " * depth + f"halve({n}) gives {result}")
    return result

halve(6)
```
```out
halve(6)
  halve(3)
    halve(1)
  halve(3) gives 1
halve(6) gives 2
2
```

Each call waits until the inner one is finished. The waiting calls need memory. Python stops at about 1,000 of them. In C++ the stack overflows at some depth between ten thousand and a few hundred thousand, depending on the function, and without a friendly message. For something as deep as a million, use a loop.

## Try all choices

Many questions ask for all ways to do something. Go through the decisions one after the other. For each: **choose, go on, undo**.

```py run
def baskets(prices, budget):
    out, chosen = [], []

    def go(i, left):
        if i == len(prices):
            out.append(chosen[:])               # a copy, because chosen goes on changing
            return
        go(i + 1, left)                         # decision 1: leave it out
        if prices[i] <= left:
            chosen.append(prices[i])            # decision 2: take it
            go(i + 1, left - prices[i])
            chosen.pop()                        # and undo that

    go(0, budget)
    return out

print(baskets([3, 5, 4], 8))
```
```out
[[], [4], [5], [3], [3, 4], [3, 5]]
```

This is **backtracking**. The calls form a tree, and you walk through all of it with a single list `chosen` that always describes the place where you are.

## Cut early

With 30 elements there are a billion baskets. The only thing that helps is not to enter branches that cannot succeed. `if prices[i] <= left` does this. Good cuts are: the budget is used up, the rest can no longer reach the goal, and "this is the same case as before with two equal elements swapped".

Sorting first often helps to cut. When the cheapest one no longer fits, none of the others does.

## The same question again

Sometimes different branches lead to the same smaller question. Then store the answers, and an impossible run turns into a quick one. That idea is the next module.

| The question says | Shape |
|---|---|
| a thing made of things of the same kind | one call for each part, combine |
| all subsets | take it or leave it |
| all orders | choose the next one among those left |
| all ways to reach a sum | choose a piece, go on with the rest |
| place things without conflict | next place, try each option, undo |

> Interviewers ask two things after a recursive answer: how many calls are there, and how deep does it go? For subsets it is 2 to the power of n calls and a depth of n.

# Practice

## In and out again
easy | 6 | recursion, tracing
kind: trace

What does this program print?

```py trace
def go(n):
    if n == 0:
        print("stop")
        return 0
    print("in", n)
    x = go(n - 1) + n
    print("out", n, x)
    return x

print(go(3))
```
```out
in 3
in 2
in 1
stop
out 1 1
out 2 3
out 3 6
6
```

### Question
The line after the inner call runs only when the inner call has finished.

### Logic
1. `go(3)` prints "in 3" and then calls `go(2)`, which prints "in 2", and so on.
2. `go(0)` prints "stop" and returns 0.
3. Now the waiting calls continue in reverse order. `go(1)` computes 0 + 1 = 1, `go(2)` 1 + 2 = 3, `go(3)` 3 + 3 = 6.
4. The last line prints the result, 6.

### Code
Everything before the inner call happens on the way down, everything after it on the way back up.

## The value of a fund of funds
easy | 8 | recursion, trees

A fund has money of its own and shares in other funds, given with the fraction it owns. Write `fund_value(fund)`, which returns its own money plus, for each part, the fraction times the value of that fund.

```py starter
def fund_value(fund):
    return fund["own"]
```
```py tests
fund_value({"own": 100, "parts": []}) == 100
fund_value({"own": 10, "parts": [(0.5, {"own": 100, "parts": []})]}) == 60
near(fund_value({"own": 0, "parts": [(0.5, {"own": 20, "parts": [(0.1, {"own": 1000, "parts": []})]}), (1.0, {"own": 7, "parts": []})]}), 67)
```
```cpp given
#include <utility>
#include <vector>

struct Fund {
    double own;
    std::vector<std::pair<double, Fund>> parts;
};
```
```cpp starter
double fund_value(const Fund& fund) {
    return fund.own;
}
```
```cpp tests
fund_value(Fund{100, {}}) == 100
fund_value(Fund{10, {{0.5, Fund{100, {}}}}}) == 60
near(fund_value(Fund{0, {{0.5, Fund{20, {{0.1, Fund{1000, {}}}}}}, {1.0, Fund{7, {}}}}}), 67)
```

### Question
Third check: the inner fund has 20 of its own plus a tenth of 1,000, together 120. Half of that is 60. The other part is worth 7, so 67 in total.

### Logic
1. Start with the fund's own money.
2. For each part, ask the **same function** for its value and multiply by the fraction.
3. A fund without parts has nothing to add. That is the base case, and the loop takes care of it by itself.

### Code
```py
def fund_value(fund):
    total = fund["own"]
    for fraction, part in fund["parts"]:
        total += fraction * fund_value(part)
    return total
```
```cpp
double fund_value(const Fund& fund) {
    double total = fund.own;
    for (const auto& [fraction, part] : fund.parts) total += fraction * fund_value(part);
    return total;
}
```
What if two funds own a part of each other? Then this never ends. Real holdings do have such circles, and they need a system of equations instead.

## The list that forgets
medium | 8 | backtracking, copies, debugging
kind: bug

The function should return all baskets, the empty one included, in any order. It returns the right number of them, but all are empty. Click the line that is wrong, then fix the function.

```py buggy
def all_baskets(symbols):
    out, chosen = [], []

    def go(i):
        if i == len(symbols):
            out.append(chosen)  #!bug
            return
        go(i + 1)
        chosen.append(symbols[i])
        go(i + 1)
        chosen.pop()

    go(0)
    return out
```
```py tests
sorted(all_baskets(["A", "B"])) == [[], ["A"], ["A", "B"], ["B"]]
all_baskets([]) == [[]]
len(all_baskets(list("ABCDEFGH"))) == 256
sorted(all_baskets(["X"])) == [[], ["X"]]
```

### Question
How many lists exist while the function runs? What does `out` contain at the end?

### Logic
There is only one list, `chosen`. It is put into `out` four times, but always the same object. Afterwards the function goes on changing it, and at the end every choice has been undone. So `out` holds four references to one empty list.

What you want to keep is the state at this moment. Store a copy.

### Code
```py
def all_baskets(symbols):
    out, chosen = [], []

    def go(i):
        if i == len(symbols):
            out.append(chosen[:])
            return
        go(i + 1)
        chosen.append(symbols[i])
        go(i + 1)
        chosen.pop()

    go(0)
    return out
```
In C++ this mistake cannot happen, because `out.push_back(chosen)` copies the vector. In Python, a name is only a label on the list.

## All ways to fill an order
medium | 11 | backtracking, combinations

An order for `qty` lots can be filled with pieces of certain sizes, each as often as you like. Write `ways(qty, sizes)`, which returns all combinations as lists. The pieces in a combination go from small to large, and the combinations are sorted. `sizes` is sorted, and all sizes are different and above 0.

```py starter
def ways(qty, sizes):
    return []
```
```py tests
ways(5, [1, 2]) == [[1, 1, 1, 1, 1], [1, 1, 1, 2], [1, 2, 2]]
ways(7, [2, 3, 7]) == [[2, 2, 3], [7]]
ways(3, [2]) == []
ways(0, [1, 2]) == [[]]  # one way: nothing at all
ways(4, [4, 5]) == [[4]]
len(ways(60, [5, 10, 20])) == 16
```
```cpp starter
#include <vector>

std::vector<std::vector<int>> ways(int qty, const std::vector<int>& sizes) {
    return {};
}
```
```cpp tests
ways(5, {1, 2}) == {{1, 1, 1, 1, 1}, {1, 1, 1, 2}, {1, 2, 2}}
ways(7, {2, 3, 7}) == {{2, 2, 3}, {7}}
ways(3, {2}).empty()
ways(0, {1, 2}).size() == 1  // one way: nothing at all
ways(4, {4, 5}).size() == 1
ways(60, {5, 10, 20}).size() == 16
```

### Question
5 lots with pieces of 1 and 2: five ones, three ones and a two, or a one and two twos. `[2, 1, 2]` is the same as `[1, 2, 2]` and must not appear again.

### Logic
1. Decide on one piece after the other. After choosing a piece the question is the same with a smaller quantity.
2. To avoid the same combination in another order, never go back to a smaller size. So pass on the position from which you may choose.
3. If nothing is left, you have a complete combination. Store a copy.
4. If a size is larger than what is left, stop. The sizes are sorted, so all later ones are too large as well.
5. After each try, take the piece away again.

### Code
```py
def ways(qty, sizes):
    out, chosen = [], []

    def go(start, left):
        if left == 0:
            out.append(chosen[:])
            return
        for i in range(start, len(sizes)):
            if sizes[i] > left:
                break
            chosen.append(sizes[i])
            go(i, left - sizes[i])
            chosen.pop()

    go(0, qty)
    return out
```
```cpp
#include <vector>

void go(std::size_t start, int left, const std::vector<int>& sizes, std::vector<int>& chosen, std::vector<std::vector<int>>& out) {
    if (left == 0) { out.push_back(chosen); return; }
    for (std::size_t i = start; i < sizes.size() && sizes[i] <= left; ++i) {
        chosen.push_back(sizes[i]);
        go(i, left - sizes[i], sizes, chosen, out);
        chosen.pop_back();
    }
}

std::vector<std::vector<int>> ways(int qty, const std::vector<int>& sizes) {
    std::vector<std::vector<int>> out;
    std::vector<int> chosen;
    go(0, qty, sizes, chosen, out);
    return out;
}
```
If every piece may be used only once, pass on `i + 1` instead of `i`. If you only need the **number** of ways, do not list them. The next module does that in a blink.

## Every basket that costs exactly
medium | 10 | backtracking, subsets

`prices` holds different numbers above 0, sorted. Write `exact_baskets(prices, money)`, which returns all baskets that cost exactly `money`, using each price at most once. Each basket is sorted, and so is the list of baskets.

```py starter
def exact_baskets(prices, money):
    return []
```
```py tests
exact_baskets([1, 2, 3, 4], 5) == [[1, 4], [2, 3]]
exact_baskets([2, 4, 6], 5) == []
exact_baskets([1, 2, 3], 6) == [[1, 2, 3]]
exact_baskets([5], 5) == [[5]]
len(exact_baskets(list(range(1, 21)), 30)) == 263
```
```cpp starter
#include <vector>

std::vector<std::vector<int>> exact_baskets(const std::vector<int>& prices, int money) {
    return {};
}
```
```cpp tests
exact_baskets({1, 2, 3, 4}, 5) == {{1, 4}, {2, 3}}
exact_baskets({2, 4, 6}, 5).empty()
exact_baskets({1, 2, 3}, 6).size() == 1
exact_baskets({5}, 5).size() == 1
std::vector<int> twenty(20);
std::iota(twenty.begin(), twenty.end(), 1);
exact_baskets(twenty, 30).size() == 263
```

### Question
With the prices 1, 2, 3, 4 and 5 to spend: 1 + 4 and 2 + 3.

### Logic
1. Choose the first price of the basket, then ask the same question for the rest of the money and the prices **behind** it.
2. If the money is used up exactly, store a copy of the basket.
3. If the next price is too expensive, stop the loop, because the following ones cost even more.
4. Undo each choice before you try the next one.

### Code
```py
def exact_baskets(prices, money):
    out, chosen = [], []

    def go(start, left):
        if left == 0:
            out.append(chosen[:])
            return
        for i in range(start, len(prices)):
            if prices[i] > left:
                break
            chosen.append(prices[i])
            go(i + 1, left - prices[i])
            chosen.pop()

    go(0, money)
    return out
```
```cpp
#include <functional>
#include <vector>

std::vector<std::vector<int>> exact_baskets(const std::vector<int>& prices, int money) {
    std::vector<std::vector<int>> out;
    std::vector<int> chosen;
    const std::function<void(std::size_t, int)> go = [&](std::size_t start, int left) {
        if (left == 0) { out.push_back(chosen); return; }
        for (std::size_t i = start; i < prices.size() && prices[i] <= left; ++i) {
            chosen.push_back(prices[i]);
            go(i + 1, left - prices[i]);
            chosen.pop_back();
        }
    };
    go(0, money);
    return out;
}
```
Compare it with the question before. One character is different, `i + 1` instead of `i`. Many backtracking questions differ in exactly such a detail, so learn the frame and think about the detail.

## A fair allocation
hard | 18 | backtracking, pruning

At the end of the day the blocks you have traded are given to `k` accounts. Every account must get the same number of shares, and no block may be split. Write `can_allocate(blocks, k)`, which says whether that is possible.

```py starter
def can_allocate(blocks, k):
    return sum(blocks) % k == 0
```
```py tests
can_allocate([4, 3, 2, 3, 5, 2, 1], 4) == True  # 5, 4+1, 3+2, 3+2
can_allocate([1, 2, 3, 4], 3) == False
can_allocate([2, 2, 2, 2, 3, 4, 5], 4) == False  # 20 / 4 = 5, but it cannot be done
can_allocate([7], 1) == True
can_allocate([5, 5, 5, 5], 2) == True
can_allocate([10, 1, 1], 2) == False  # one block is too large
within(3, lambda: can_allocate([3, 3, 10, 2, 6, 5, 10, 6, 8, 3, 2, 1, 6, 10, 7, 2], 6))
can_allocate([3, 3, 10, 2, 6, 5, 10, 6, 8, 3, 2, 1, 6, 10, 7, 2], 6) == False
```
```cpp starter
#include <numeric>
#include <vector>

bool can_allocate(std::vector<int> blocks, int k) {
    return std::accumulate(blocks.begin(), blocks.end(), 0) % k == 0;
}
```
```cpp tests
can_allocate({4, 3, 2, 3, 5, 2, 1}, 4) == true  // 5, 4+1, 3+2, 3+2
can_allocate({1, 2, 3, 4}, 3) == false
can_allocate({2, 2, 2, 2, 3, 4, 5}, 4) == false  // 20 / 4 = 5, but it cannot be done
can_allocate({7}, 1) == true
can_allocate({5, 5, 5, 5}, 2) == true
can_allocate({10, 1, 1}, 2) == false  // one block is too large
within(1500, [] { can_allocate({3, 3, 10, 2, 6, 5, 10, 6, 8, 3, 2, 1, 6, 10, 7, 2}, 6); })
can_allocate({3, 3, 10, 2, 6, 5, 10, 6, 8, 3, 2, 1, 6, 10, 7, 2}, 6) == false
```

### Question
4, 3, 2, 3, 5, 2, 1 for four accounts: the total is 20, so each gets 5. That works as 5, 4 + 1, 3 + 2 and 3 + 2.

### Logic
1. If the total cannot be divided by `k`, the answer is no. Otherwise you know how much each account gets.
2. Take one block after the other and try to put it into each account where it still fits. Then go on with the next block. If that fails, take it out again.
3. Without cuts this takes forever. Three cuts make it fast:
   - Begin with the **largest** blocks. They have few places, so wrong ideas fail early.
   - If two accounts hold the same amount at the moment, trying the second one is a repetition. Skip it.
   - If a block is larger than the goal, stop at once.
4. When all blocks are placed, every account is full, because the total fits exactly.

### Code
```py
def can_allocate(blocks, k):
    goal, rest = divmod(sum(blocks), k)
    if rest:
        return False
    blocks = sorted(blocks, reverse=True)
    accounts = [0] * k

    def place(i):
        if i == len(blocks):
            return True
        tried = set()
        for a in range(k):
            if accounts[a] in tried or accounts[a] + blocks[i] > goal:
                continue
            tried.add(accounts[a])
            accounts[a] += blocks[i]
            if place(i + 1):
                return True
            accounts[a] -= blocks[i]
        return False

    return place(0)
```
```cpp
#include <algorithm>
#include <functional>
#include <numeric>
#include <vector>

bool can_allocate(std::vector<int> blocks, int k) {
    const int total = std::accumulate(blocks.begin(), blocks.end(), 0);
    if (total % k) return false;
    const int goal = total / k;
    std::sort(blocks.rbegin(), blocks.rend());
    std::vector<int> accounts(k, 0);
    const std::function<bool(std::size_t)> place = [&](std::size_t i) {
        if (i == blocks.size()) return true;
        for (int a = 0; a < k; ++a) {
            if (accounts[a] + blocks[i] > goal) continue;
            if (std::find(accounts.begin(), accounts.begin() + a, accounts[a]) != accounts.begin() + a) continue;
            accounts[a] += blocks[i];
            if (place(i + 1)) return true;
            accounts[a] -= blocks[i];
        }
        return false;
    };
    return place(0);
}
```
No fast method is known that works for every input. This question belongs to the family called NP-complete. Say that in an interview, and then talk about the cuts. That is what the question is for.
