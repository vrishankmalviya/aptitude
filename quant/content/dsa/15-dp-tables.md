---
title: Tables of smaller answers
about: Dynamic programming with two dimensions, and how to find the state
minutes: 35
---
The logic gym shows dynamic programming with one row: ways to fill an order, best stretch, fewest fills. This module adds the second dimension. You will see that every task is solved by the same four questions, and that the code is short once they are answered.

| Word | In plain words |
|---|---|
| state | What you must know to go on: for example "the first i assets, and w dollars left" |
| recurrence | How the answer of a state follows from smaller states |
| base case | The states whose answer you know at once |

## Four questions

Choose projects with a total cost of at most 10, so that the value is as large as possible. Each project can be done once. Greedy fails, and there are 2ⁿ choices.

1. **State**: `best[i][w]` = the largest value with the first `i` projects and at most `w` dollars.
2. **Choice**: project `i` is left out, or done.
3. **Recurrence**: `best[i][w] = max(best[i-1][w], best[i-1][w - cost] + value)`.
4. **Base case**: no projects, value 0.

```py run
projects = [(5, 60), (4, 40), (6, 70), (3, 50)]     # (cost, value)
money = 10

best = [[0] * (money + 1) for _ in range(len(projects) + 1)]
for i, (cost, value) in enumerate(projects, 1):
    for w in range(money + 1):
        best[i][w] = best[i - 1][w]
        if cost <= w:
            best[i][w] = max(best[i][w], best[i - 1][w - cost] + value)
for row in best:
    print(row)
```
```out
[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
[0, 0, 0, 0, 0, 60, 60, 60, 60, 60, 60]
[0, 0, 0, 0, 40, 60, 60, 60, 60, 100, 100]
[0, 0, 0, 0, 40, 60, 70, 70, 70, 100, 110]
[0, 0, 0, 50, 50, 60, 70, 90, 110, 120, 120]
```

The answer is in the last corner. The cost is the number of states times the work per state: n * money. That is small for 10 dollars and huge for a million. This task is called the **knapsack**.

## Go back for the choices

The table holds the value. Which projects are they? Walk back from the corner. If the value is the same as in the row above, the project was not needed:

```py run
projects = [(5, 60), (4, 40), (6, 70), (3, 50)]
money = 10
best = [[0] * (money + 1) for _ in range(len(projects) + 1)]
for i, (cost, value) in enumerate(projects, 1):
    for w in range(money + 1):
        best[i][w] = max(best[i - 1][w], best[i - 1][w - cost] + value if cost <= w else 0)

w, chosen = money, []
for i in range(len(projects), 0, -1):
    if best[i][w] != best[i - 1][w]:
        chosen.append(projects[i - 1])
        w -= projects[i - 1][0]
print(best[-1][-1], chosen[::-1])
```
```out
120 [(6, 70), (3, 50)]
```

This works for every table: ask at each step which choice gave this value, and go to the state it came from.

## One row is enough

Each row only needs the row above. So keep one row and overwrite it. For "each project once", go through the money **from high to low**. Then the smaller places still hold the values of the row above:

```py run
def one_row(projects, money, downwards):
    best = [0] * (money + 1)
    for cost, value in projects:
        places = range(money, cost - 1, -1) if downwards else range(cost, money + 1)
        for w in places:
            best[w] = max(best[w], best[w - cost] + value)
    return best[money]

projects = [(5, 60), (4, 40), (6, 70), (3, 50)]
print("each once:         ", one_row(projects, 10, True))
print("as often as wanted:", one_row(projects, 10, False))
```
```out
each once:          120
as often as wanted: 150
```

From low to high, `best[w - cost]` may already contain this project, so it is used again. Sometimes you want exactly that. One direction of a loop is the whole difference between two different problems.

## Two texts, one table

Compare two sequences with `state = the first i of a, the first j of b`. The longest common subsequence, in the same order but with gaps allowed:

```py run
a, b = "BUSBS", "UBBS"
t = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
for i in range(1, len(a) + 1):
    for j in range(1, len(b) + 1):
        if a[i - 1] == b[j - 1]:
            t[i][j] = t[i - 1][j - 1] + 1
        else:
            t[i][j] = max(t[i - 1][j], t[i][j - 1])
for row in t:
    print(row)
```
```out
[0, 0, 0, 0, 0]
[0, 0, 1, 1, 1]
[0, 1, 1, 1, 1]
[0, 1, 1, 1, 2]
[0, 1, 2, 2, 2]
[0, 1, 2, 2, 3]
```

If the last letters are equal, both go together. Otherwise one of them is given up, and the better case counts. The tool `diff`, and the red and green lines of git, are built on this.

## A stretch from i to j

Sometimes the state is a stretch, and the choice is where it is split. Then calculate the short stretches first:

```py run
# Merge neighbouring files. Merging costs the sum of both sizes. What is the cheapest total?
sizes = [10, 30, 5, 60]
n = len(sizes)
cost = [[0] * n for _ in range(n)]
for length in range(2, n + 1):
    for i in range(n - length + 1):
        j = i + length - 1
        cost[i][j] = sum(sizes[i:j + 1]) + min(cost[i][k] + cost[k + 1][j] for k in range(i, j))
print(cost[0][n - 1])
```
```out
185
```

n² stretches with up to n splits each: O(n³), fine up to about 400 elements.

> If you do not see the order of the loops, write the recurrence as a function that calls itself, and put `@functools.cache` above it. It does the same work. In an interview this is a good first version.

# Practice

## Fill the next cell
easy | 4 | dp, table
kind: number
part: Four questions
answer: 90
unit:

In a knapsack table, `best[2][7]` is 60 and `best[2][3]` is 40. The third project costs 4 and has the value 50. What is `best[3][7]`?

### Question
What are the two choices for the third project with 7 dollars?

### Logic
1. Leave it out: `best[2][7]` = 60.
2. Do it: 7 - 4 = 3 dollars are left for the first two, so 40 + 50 = 90.
3. Take the larger one.

### Code
```py
print(max(60, 40 + 50))
```
Each cell is only this: one comparison of two numbers that are there already.

## Name the state
easy | 5 | dp, state
kind: match
part: Four questions
labels: one number | two numbers | a set

What do you have to know at each point? How large is the state?

```pairs
Ways to fill an order of n shares with given lot sizes => one number | The shares that are left.
Best value with a budget, each project at most once => two numbers | Which projects were looked at, and the money left.
Changes needed to turn one text into another one => two numbers | How far you are in each text.
Best profit with at most k trades on day i, flat or not => two numbers | The day and the trades used. "Flat or not" only doubles it.
Shortest tour through 15 cities => a set | Which cities were visited already, and where you are. 2 to the power of 15 sets.
```

### Question
Imagine you have to stop, and somebody else goes on. What is the least you must tell them?

### Logic
1. How far you are in the input is nearly always a part.
2. Add what limits the future: money left, trades used.
3. How you got here does not belong into the state.

### Code
The cost is the number of states times the choices per state. If you know the state, you know the cost before writing any code.

## The research budget
medium | 10 | dp, knapsack
part: One row is enough

Write `best_plan(projects, money)`: each project is `(cost, value)` and can be done once. Return the largest total value for a total cost of at most `money`. Costs are whole numbers larger than 0. Use only one row of memory.

```py starter
def best_plan(projects, money):
    total = 0
    for cost, value in sorted(projects, key=lambda p: p[1] / p[0], reverse=True):
        if cost <= money:
            money -= cost
            total += value
    return total
```
```py tests
best_plan([(5, 60), (4, 40), (6, 70), (3, 50)], 10) == 120
best_plan([(5, 60), (4, 40), (6, 70), (3, 50)], 2) == 0
best_plan([(2, 10)], 9) == 10  # only once
best_plan([], 5) == 0
best_plan([(6, 30), (5, 24), (5, 24)], 10) == 48  # the best value per dollar is a trap
within(1.5, lambda: best_plan([(i % 50 + 1, i) for i in range(100)], 2000))
```
```cpp starter
#include <utility>
#include <vector>

int best_plan(const std::vector<std::pair<int, int>>& projects, int money) {
    return 0;
}
```
```cpp tests
std::vector<std::pair<int, int>> p{{5, 60}, {4, 40}, {6, 70}, {3, 50}};
best_plan(p, 10) == 120
best_plan(p, 2) == 0
best_plan({{2, 10}}, 9) == 10
best_plan({}, 5) == 0
best_plan({{6, 30}, {5, 24}, {5, 24}}, 10) == 48
```
```cs starter
int BestPlan(List<(int cost, int value)> projects, int money)
{
    return 0;
}
```
```cs tests
List<(int, int)> p = [(5, 60), (4, 40), (6, 70), (3, 50)];
BestPlan(p, 10) == 120
BestPlan(p, 2) == 0
BestPlan([(2, 10)], 9) == 10
BestPlan([], 5) == 0
BestPlan([(6, 30), (5, 24), (5, 24)], 10) == 48
```

### Question
You update `best[w]` from `best[w - cost]`. In which direction must you go so that `best[w - cost]` does not contain this project yet?

### Logic
1. `best[w]` for all w from 0 to `money`, at first 0.
2. For each project go from `money` down to `cost`.
3. `best[w] = max(best[w], best[w - cost] + value)`.
4. The last place is the answer.

### Code
```py
def best_plan(projects, money):
    best = [0] * (money + 1)
    for cost, value in projects:
        for w in range(money, cost - 1, -1):
            best[w] = max(best[w], best[w - cost] + value)
    return best[money]
```
```cpp
#include <algorithm>
#include <utility>
#include <vector>

int best_plan(const std::vector<std::pair<int, int>>& projects, int money) {
    std::vector<int> best(money + 1, 0);
    for (auto [cost, value] : projects)
        for (int w = money; w >= cost; --w) best[w] = std::max(best[w], best[w - cost] + value);
    return best[money];
}
```
```cs
int BestPlan(List<(int cost, int value)> projects, int money)
{
    var best = new int[money + 1];
    foreach (var (cost, value) in projects)
        for (int w = money; w >= cost; w--) best[w] = Math.Max(best[w], best[w - cost] + value);
    return best[money];
}
```
With amounts in dollars and cents the table gets large. Round the costs to units of 1,000 dollars, and say that you did.

## The wrong direction
easy | 4 | dp, knapsack
kind: bug
part: One row is enough

Each project may be done only once, but this function does the best one several times. Click the wrong line, then fix it.

```py buggy
def best_plan(projects, money):
    best = [0] * (money + 1)
    for cost, value in projects:
        for w in range(cost, money + 1):  #!bug
            best[w] = max(best[w], best[w - cost] + value)
    return best[money]
```
```py tests
best_plan([(2, 10)], 9) == 10
best_plan([(3, 5), (4, 6)], 7) == 11
best_plan([(1, 1)], 0) == 0
best_plan([(1, 1), (2, 2), (3, 3)], 6) == 6
```

### Question
For cost 2: what is in `best[2]` when the loop comes to `best[4]`?

### Logic
1. `best[2]` was changed in this round already, it contains the project.
2. `best[4]` adds it a second time.
3. From high to low, `best[2]` is still the old value when `best[4]` is calculated.

### Code
```py
def best_plan(projects, money):
    best = [0] * (money + 1)
    for cost, value in projects:
        for w in range(money, cost - 1, -1):
            best[w] = max(best[w], best[w - cost] + value)
    return best[money]
```
Always test with a single cheap project and a lot of money. This one test shows the mistake.

## A perfect split
medium | 9 | dp, subset sum
part: Go back for the choices

Write `split(sizes)`: the smallest possible difference between two accounts when each trade goes to one of them. The sum of all sizes is at most 100,000. This is the exact answer to the question that the greedy method gets wrong.

```py starter
def split(sizes):
    gap = 0
    for s in sorted(sizes, reverse=True):
        gap = abs(gap - s)
    return gap
```
```py tests
split([8, 7, 6, 5, 4]) == 0
split([3, 3, 2, 2, 2]) == 0
split([4, 3, 3]) == 2
split([5]) == 5
split([]) == 0
split([1, 1, 10]) == 8
within(1.5, lambda: split([(i * 37) % 200 + 1 for i in range(200)]))
```
```cpp starter
#include <vector>

int split(const std::vector<int>& sizes) {
    return 0;
}
```
```cpp tests
split({8, 7, 6, 5, 4}) == 0
split({3, 3, 2, 2, 2}) == 0
split({4, 3, 3}) == 2
split({5}) == 5
split({}) == 0
split({1, 1, 10}) == 8
split({7, 11, 13}) == 5
```
```cs starter
int Split(int[] sizes)
{
    return 0;
}
```
```cs tests
Split([8, 7, 6, 5, 4]) == 0
Split([3, 3, 2, 2, 2]) == 0
Split([4, 3, 3]) == 2
Split([5]) == 5
Split([]) == 0
Split([1, 1, 10]) == 8
Split([7, 11, 13]) == 5
```

### Question
If one account gets the sum s, what does the other one get? So which question about s do you have to answer?

### Logic
1. Which sums can be reached with some of the trades? At first only 0. Each trade adds "all sums so far, plus its size".
2. The gap for a sum s is `|total - 2 * s|`.
3. Take the smallest gap over all reachable sums.

### Code
```py
def split(sizes):
    total, reachable = sum(sizes), 1          # bit s is set if the sum s can be reached
    for s in sizes:
        reachable |= reachable << s
    return min(total - 2 * s for s in range(total // 2 + 1) if reachable >> s & 1)
```
```cpp
#include <algorithm>
#include <cstdlib>
#include <numeric>
#include <vector>

int split(const std::vector<int>& sizes) {
    int total = std::accumulate(sizes.begin(), sizes.end(), 0), best = total;
    std::vector<char> reachable(total + 1, 0);
    reachable[0] = 1;
    for (int s : sizes)
        for (int w = total; w >= s; --w) reachable[w] |= reachable[w - s];
    for (int s = 0; s <= total; ++s)
        if (reachable[s]) best = std::min(best, std::abs(total - 2 * s));
    return best;
}
```
```cs
int Split(int[] sizes)
{
    int total = sizes.Sum(), best = total;
    var reachable = new bool[total + 1];
    reachable[0] = true;
    foreach (int s in sizes)
        for (int w = total; w >= s; w--) reachable[w] |= reachable[w - s];
    for (int s = 0; s <= total; s++)
        if (reachable[s]) best = Math.Min(best, Math.Abs(total - 2 * s));
    return best;
}
```
In Python one large number does the job of the whole row: shifting it by `s` adds `s` to every reachable sum at once. In C++, `std::bitset` does the same trick, 64 sums per step.

## Which row did it
easy | 3 | dp, walk back
kind: choice
part: Go back for the choices

You walk back through a knapsack table. In row 4, at 9 dollars, the value is 130. In row 3, at 9 dollars, it is 130 as well. What does this tell you?

```choices
- Project 4 is part of every best plan | A plan with the same value exists without it.
- The table is wrong, each row must be larger | A new project can be useless for this amount.
+ There is a best plan without project 4 | The first three reach 130 as well. Go to row 3, still with 9 dollars.
- The plan has only three projects | It uses some of the first three, maybe only one.
```

### Question
What does row 3 stand for? Which projects may it use?

### Logic
1. Row 3 is the best with only the first three projects.
2. It reaches the same value, so project 4 is not needed.

### Code
With equal values there can be several best plans. This walk finds one of them, and always the one that prefers earlier projects.

## What changed in the file
medium | 11 | dp, two sequences
part: Two texts, one table

Write `keep(old, new)`: the longest list of lines that are in both files in the same order, gaps allowed. These are the lines that a tool like `diff` shows as unchanged. If there are several longest lists, any one is fine.

```py starter
def keep(old, new):
    return [x for x in old if x in new]
```
```py tests
keep(["load", "clean", "save"], ["load", "check", "clean", "save"]) == ["load", "clean", "save"]
keep(["a", "b", "c"], ["c", "a", "b"]) == ["a", "b"]
keep(["a"], ["b"]) == []
keep([], ["b"]) == []
keep(["x", "x", "y"], ["x", "y", "x"]) in (["x", "y"], ["x", "x"])
len(keep(list("BUSBSUBS"), list("UBBSSUBB"))) == 5
within(2.0, lambda: keep(list(range(700)), list(range(700, 0, -1))))
```
```cpp starter
#include <string>
#include <vector>

std::vector<std::string> keep(const std::vector<std::string>& before, const std::vector<std::string>& after) {
    return {};
}
```
```cpp tests
keep({"load", "clean", "save"}, {"load", "check", "clean", "save"}) == {"load", "clean", "save"}
keep({"a", "b", "c"}, {"c", "a", "b"}) == {"a", "b"}
keep({"a"}, {"b"}).empty()
keep({}, {"b"}).empty()
keep({"B", "U", "S", "B", "S", "U", "B", "S"}, {"U", "B", "B", "S", "S", "U", "B", "B"}).size() == 5u
```
```cs starter
List<string> Keep(string[] before, string[] after)
{
    return [];
}
```
```cs tests
Keep(["load", "clean", "save"], ["load", "check", "clean", "save"]) == ["load", "clean", "save"]
Keep(["a", "b", "c"], ["c", "a", "b"]) == ["a", "b"]
Keep(["a"], ["b"]) == []
Keep([], ["b"]) == []
Keep(["B", "U", "S", "B", "S", "U", "B", "S"], ["U", "B", "B", "S", "S", "U", "B", "B"]).Count == 5
```

### Question
If the last lines are equal, they can be kept as a pair. If not, which two smaller questions are left?

### Logic
1. `t[i][j]` = the length for the first i lines of old and the first j of new. The edges are 0.
2. Equal lines: `t[i-1][j-1] + 1`. Otherwise the larger one of `t[i-1][j]` and `t[i][j-1]`.
3. Walk back from the corner. Equal lines: note the line, go diagonally. Otherwise go to the neighbour with the larger value.
4. Turn the notes round.

### Code
```py
def keep(old, new):
    n, m = len(old), len(new)
    t = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            t[i][j] = t[i - 1][j - 1] + 1 if old[i - 1] == new[j - 1] else max(t[i - 1][j], t[i][j - 1])
    lines, i, j = [], n, m
    while i and j:
        if old[i - 1] == new[j - 1]:
            lines.append(old[i - 1])
            i, j = i - 1, j - 1
        elif t[i - 1][j] >= t[i][j - 1]:
            i -= 1
        else:
            j -= 1
    return lines[::-1]
```
```cpp
#include <algorithm>
#include <string>
#include <vector>

std::vector<std::string> keep(const std::vector<std::string>& before, const std::vector<std::string>& after) {
    size_t n = before.size(), m = after.size();
    std::vector<std::vector<int>> t(n + 1, std::vector<int>(m + 1, 0));
    for (size_t i = 1; i <= n; ++i)
        for (size_t j = 1; j <= m; ++j)
            t[i][j] = before[i - 1] == after[j - 1] ? t[i - 1][j - 1] + 1 : std::max(t[i - 1][j], t[i][j - 1]);
    std::vector<std::string> lines;
    for (size_t i = n, j = m; i && j;) {
        if (before[i - 1] == after[j - 1]) {
            lines.push_back(before[i - 1]);
            --i;
            --j;
        } else if (t[i - 1][j] >= t[i][j - 1]) {
            --i;
        } else {
            --j;
        }
    }
    std::ranges::reverse(lines);
    return lines;
}
```
```cs
List<string> Keep(string[] before, string[] after)
{
    int n = before.Length, m = after.Length;
    var t = new int[n + 1, m + 1];
    for (int i = 1; i <= n; i++)
        for (int j = 1; j <= m; j++)
            t[i, j] = before[i - 1] == after[j - 1] ? t[i - 1, j - 1] + 1 : Math.Max(t[i - 1, j], t[i, j - 1]);
    var lines = new List<string>();
    for (int i = n, j = m; i > 0 && j > 0;)
    {
        if (before[i - 1] == after[j - 1])
        {
            lines.Add(before[i - 1]);
            i--;
            j--;
        }
        else if (t[i - 1, j] >= t[i, j - 1]) i--;
        else j--;
    }
    lines.Reverse();
    return lines;
}
```
All lines of the old file that are not in the result are shown in red, all lines of the new file that are not in it in green.

## Read the table
easy | 4 | dp, two sequences
kind: trace
part: Two texts, one table

What does this print?

```py trace
a, b = "ABA", "BA"
t = [[0] * 3 for _ in range(4)]
for i in range(1, 4):
    for j in range(1, 3):
        t[i][j] = t[i - 1][j - 1] + 1 if a[i - 1] == b[j - 1] else max(t[i - 1][j], t[i][j - 1])
    print(t[i])
```
```out
[0, 0, 1]
[0, 1, 1]
[0, 1, 2]
```

### Question
In row 1 only the "A" of a is used. Which column has an "A"?

### Logic
1. Row 1 (A): B does not fit, A fits: 0, 0, 1.
2. Row 2 (AB): B fits: 1. A does not: the larger of 1 (above) and 1 (left).
3. Row 3 (ABA): B: take over 1. A fits: 1 + 1 = 2.

### Code
Filling a small table by hand is the fastest way to find a wrong index. Interviewers like to see it.

## Multiply the matrices
hard | 13 | dp, stretches
part: A stretch from i to j

A chain of matrices is multiplied: `dims = [10, 30, 5, 60]` means a 10 x 30, a 30 x 5 and a 5 x 60 matrix. Multiplying p x q with q x r costs p * q * r steps. The result does not depend on where you begin, but the cost does. Write `cheapest(dims)`: the smallest total cost. There is at least one matrix.

```py starter
def cheapest(dims):
    cost = 0
    for k in range(1, len(dims) - 1):
        cost += dims[0] * dims[k] * dims[k + 1]
    return cost
```
```py tests
cheapest([10, 30, 5, 60]) == 4500
cheapest([60, 5, 30, 10]) == 4500
cheapest([7, 3]) == 0
cheapest([2, 3, 4]) == 24
cheapest([40, 20, 30, 10, 30]) == 26000
cheapest([30, 35, 15, 5, 10, 20, 25]) == 15125
```
```cpp starter
#include <vector>

long long cheapest(const std::vector<long long>& dims) {
    return 0;
}
```
```cpp tests
cheapest({10, 30, 5, 60}) == 4500
cheapest({60, 5, 30, 10}) == 4500
cheapest({7, 3}) == 0
cheapest({2, 3, 4}) == 24
cheapest({40, 20, 30, 10, 30}) == 26000
cheapest({30, 35, 15, 5, 10, 20, 25}) == 15125
```
```cs starter
long Cheapest(long[] dims)
{
    return 0;
}
```
```cs tests
Cheapest([10, 30, 5, 60]) == 4500L
Cheapest([60, 5, 30, 10]) == 4500L
Cheapest([7, 3]) == 0L
Cheapest([2, 3, 4]) == 24L
Cheapest([40, 20, 30, 10, 30]) == 26000L
Cheapest([30, 35, 15, 5, 10, 20, 25]) == 15125L
```

### Question
Think of the **last** multiplication. It joins a left part and a right part. What does it cost, and what is left to solve?

### Logic
1. State: the matrices between border i and border j. `dims[i]` is the number of rows, `dims[j]` the number of columns.
2. If j is i + 1, it is one matrix: cost 0.
3. Otherwise try each border k between them: cost of the left part + cost of the right part + `dims[i] * dims[k] * dims[j]`.
4. Calculate by the distance `j - i`, the small ones first.

### Code
```py
def cheapest(dims):
    n = len(dims)
    cost = [[0] * n for _ in range(n)]
    for gap in range(2, n):
        for i in range(n - gap):
            j = i + gap
            cost[i][j] = min(cost[i][k] + cost[k][j] + dims[i] * dims[k] * dims[j] for k in range(i + 1, j))
    return cost[0][-1]
```
```cpp
#include <algorithm>
#include <limits>
#include <vector>

long long cheapest(const std::vector<long long>& dims) {
    size_t n = dims.size();
    std::vector<std::vector<long long>> cost(n, std::vector<long long>(n, 0));
    for (size_t gap = 2; gap < n; ++gap)
        for (size_t i = 0; i + gap < n; ++i) {
            size_t j = i + gap;
            cost[i][j] = std::numeric_limits<long long>::max();
            for (size_t k = i + 1; k < j; ++k)
                cost[i][j] = std::min(cost[i][j], cost[i][k] + cost[k][j] + dims[i] * dims[k] * dims[j]);
        }
    return cost[0][n - 1];
}
```
```cs
long Cheapest(long[] dims)
{
    int n = dims.Length;
    var cost = new long[n, n];
    for (int gap = 2; gap < n; gap++)
        for (int i = 0; i + gap < n; i++)
        {
            int j = i + gap;
            cost[i, j] = long.MaxValue;
            for (int k = i + 1; k < j; k++)
                cost[i, j] = Math.Min(cost[i, j], cost[i, k] + cost[k, j] + dims[i] * dims[k] * dims[j]);
        }
    return cost[0, n - 1];
}
```
"What is the last step?" is the best question for all tasks with stretches. NumPy's `linalg.multi_dot` uses this method for products of several matrices.

## Which cells come first
easy | 3 | dp, stretches
kind: choice
part: A stretch from i to j

`cost[i][j]` needs `cost[i][k]` and `cost[k + 1][j]` for all k between i and j. In which order can the table be filled?

```choices
- i from 0 up, and for each i all j from i up | `cost[k + 1][j]` lies in a later row, which is still empty.
- j from the last one down, and for each j all i | The shorter stretches with a smaller j are still missing.
+ By the length of the stretch, the short ones first | Both parts are always shorter than the whole.
- Any order, the table is filled twice | One extra round is not enough for long stretches.
```

### Question
What do both cells on the right side of the recurrence have in common, compared with the one you calculate?

### Logic
1. Both stretches are shorter.
2. So "short ones first" is always right.

### Code
Another order works as well: i from the last one **down**, j from i up. Then the rows below are finished. If you are not sure, use the function with a cache, it finds the order by itself.
