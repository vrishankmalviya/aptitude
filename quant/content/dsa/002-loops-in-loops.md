---
title: Loops inside loops
about: Look at all pairs, walk through a grid, and feel why that gets slow
minutes: 25
---
One loop goes through a list. A loop inside a loop goes through **pairs**, or through a **table** with rows and columns. This is the first thing that confuses most people, so here it gets a lesson of its own. At the end you also see why programmers try to avoid it.

## One round outside, all rounds inside

```cpp run
#include <iostream>

int main() {
    for (int row = 0; row < 3; ++row) {
        for (int col = 0; col < 4; ++col) {
            std::cout << row << col << " ";
        }
        std::cout << "\n";
    }
}
```
```out
00 01 02 03
10 11 12 13
20 21 22 23
```
```cs run same
for (int row = 0; row < 3; row++)
{
    for (int col = 0; col < 4; col++)
    {
        Console.Write($"{row}{col} ");
    }
    Console.WriteLine();
}
```
```out
00 01 02 03
10 11 12 13
20 21 22 23
```
```py run same
for row in range(3):
    for col in range(4):
        print(f"{row}{col}", end=" ")
    print()
```
```out
00 01 02 03
10 11 12 13
20 21 22 23
```

Think of a clock. The outer loop is the hour hand, the inner loop the minute hand. For **one** step of the outer one, the inner one goes **all the way round** and then starts again from 0.

Here the outer loop has 3 rounds and the inner one 4, so the innermost line runs 3 * 4 = 12 times. Rounds are multiplied, not added.

## All pairs

"Are there two prices that add up to 9?" By hand, you take the first price and try it with each of the others. Then you take the second price, and so on:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v = {3, 8, 5, 1};
    for (int i = 0; i < std::ssize(v); ++i) {
        for (int j = i + 1; j < std::ssize(v); ++j) {
            std::cout << v[i] << "+" << v[j] << (v[i] + v[j] == 9 ? "! " : " ");
        }
        std::cout << "\n";
    }
}
```
```out
3+8 3+5 3+1
8+5 8+1!
5+1
```
```cs run same
int[] v = [3, 8, 5, 1];
for (int i = 0; i < v.Length; i++)
{
    for (int j = i + 1; j < v.Length; j++)
    {
        Console.Write($"{v[i]}+{v[j]}{(v[i] + v[j] == 9 ? "! " : " ")}");
    }
    Console.WriteLine();
}
```
```out
3+8 3+5 3+1
8+5 8+1!
5+1
```
```py run same
v = [3, 8, 5, 1]
for i in range(len(v)):
    for j in range(i + 1, len(v)):
        print(f"{v[i]}+{v[j]}", end="! " if v[i] + v[j] == 9 else " ")
    print()
```
```out
3+8 3+5 3+1
8+5 8+1!
5+1
```

The important detail is `j = i + 1`. The partner is always **to the right**. So no element is paired with itself, and no pair comes twice. With `j = 0` you would get 3+8 and 8+3, and also 3+3.

## A grid is a list of lists

A table is stored as a list in which each element is a row, and each row is a list again:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<std::vector<int>> grid = {
        {1, 2, 3},
        {4, 5, 6},
    };
    std::cout << grid[1][2] << " " << grid.size() << " rows, " << grid[0].size() << " columns\n";

    int sum = 0;
    for (const auto& row : grid)
        for (int x : row) sum += x;
    std::cout << sum << "\n";
}
```
```out
6 2 rows, 3 columns
21
```
```cs run same
int[][] grid =
[
    [1, 2, 3],
    [4, 5, 6],
];
Console.WriteLine($"{grid[1][2]} {grid.Length} rows, {grid[0].Length} columns");

int sum = 0;
foreach (int[] row in grid)
    foreach (int x in row) sum += x;
Console.WriteLine(sum);
```
```out
6 2 rows, 3 columns
21
```
```py run same
grid = [
    [1, 2, 3],
    [4, 5, 6],
]
print(grid[1][2], len(grid), "rows,", len(grid[0]), "columns")

total = 0
for row in grid:
    for x in row:
        total += x
print(total)
```
```out
6 2 rows, 3 columns
21
```

`grid[1][2]` is read from left to right: take row 1, and from it the element 2. **Row first, then column.** To go down a column, keep the column and let the row change: `grid[0][2]`, `grid[1][2]`.

## Why it gets slow

With all pairs, the inner line runs about n * n / 2 times for n elements:

| Elements | One loop | All pairs |
|---|---|---|
| 10 | 10 | 45 |
| 1,000 | 1,000 | 499,500 |
| 100,000 | 100,000 | about 5 billion |

A computer does very roughly a few hundred million such small steps in a second. So 1,000 elements are no problem at all, and with 100,000 you wait for many seconds. Ten times the data means **a hundred times** the work.

So here is the plan for every question from now on: first find the simple solution, often with a loop in a loop. Say it out loud. Then ask: **what does the inner loop look for, and could I have remembered it?** For the largest profit in the last lesson, the inner loop would have looked for the lowest price before today. You carried it in a box instead, and the inner loop was gone.

# Practice

## Count the inner line
easy | 3 | nested loops
kind: number
part: One round outside, all rounds inside
answer: 60

A program goes through 5 desks. For each desk it goes through 4 traders, and for each trader through 3 orders. How often does the innermost line run?

### Question
How many traders are there in total? And how many orders does each of them have?

### Logic
1. 5 desks with 4 traders each are 20 traders.
2. Each has 3 orders, so 20 * 3.

### Code
```cpp
#include <iostream>

int main() {
    int runs = 0;
    for (int d = 0; d < 5; ++d)
        for (int t = 0; t < 4; ++t)
            for (int o = 0; o < 3; ++o) ++runs;
    std::cout << runs << "\n";
}
```
The rounds of loops inside each other are multiplied. The rounds of loops one after the other are added.

## A staircase
easy | 4 | nested loops, dry run
kind: trace
part: One round outside, all rounds inside

What does this print?

```cpp trace
#include <iostream>

int main() {
    for (int i = 1; i <= 3; ++i) {
        for (int j = 0; j < i; ++j) {
            std::cout << i;
        }
        std::cout << "\n";
    }
}
```
```out
1
22
333
```

### Question
How many rounds does the inner loop have when i is 1? And when i is 3?

### Logic
1. The end of the inner loop depends on i.
2. For i = 1 it runs once, for i = 2 twice, for i = 3 three times.
3. The end of the line comes after the inner loop.

### Code
1 + 2 + 3 = 6 characters. The inner line of "all pairs" has the same shape, only upside down.

## Where does j start
easy | 3 | pairs
kind: choice
part: All pairs

You want to compare every order with every **other** order, each pair once. The outer loop is `for (int i = 0; i < n; ++i)`. What is the right inner loop?

```choices
+ for (int j = i + 1; j < n; ++j) | The partner always stands to the right, so each pair comes exactly once
- for (int j = 0; j < n; ++j) | Each pair comes twice, and each order meets itself
- for (int j = i; j < n; ++j) | Each order is compared with itself first
- for (int j = 1; j < n; ++j) | Many pairs come twice, and most orders meet themselves
```

### Question
Write down the pairs for n = 3 by hand. How many are there?

### Logic
1. The pairs are 0-1, 0-2 and 1-2.
2. In each of them the second number is larger than the first.
3. So j starts one after i.

### Code
There are n * (n - 1) / 2 such pairs. For 10 people that is 45 handshakes.

## The closest two prices
easy | 7 | pairs, best so far
part: All pairs

Write a function that gives the smallest distance between any two prices of a list. The list has at least two elements. Look at all pairs.

```cpp given
#include <vector>
#include <cstdlib>
```
```cpp head
int closest(const std::vector<int>& prices)
```
```cpp tests
closest({10, 3, 7, 25}) == 3
closest({5, 5}) == 0
closest({1, 100}) == 99
closest({-4, 4, 1}) == 3
```
```cs head
int Closest(int[] prices)
```
```cs tests
Closest([10, 3, 7, 25]) == 3
Closest([5, 5]) == 0
Closest([1, 100]) == 99
Closest([-4, 4, 1]) == 3
```
```py head
def closest(prices):
```
```py tests
closest([10, 3, 7, 25]) == 3
closest([5, 5]) == 0
closest([1, 100]) == 99
closest([-4, 4, 1]) == 3
```

### Question
It is "best so far" over pairs. Which pair can you use as the start value?

### Logic
1. Start with the distance of the first two prices.
2. Go through all pairs, with j starting at i + 1.
3. The distance is the absolute value of the difference: `std::abs`, `Math.Abs`, `abs`.

### Code
```cpp
int closest(const std::vector<int>& prices) {
    int best = std::abs(prices[0] - prices[1]);
    for (int i = 0; i < std::ssize(prices); ++i) {
        for (int j = i + 1; j < std::ssize(prices); ++j) {
            int d = std::abs(prices[i] - prices[j]);
            if (d < best) best = d;
        }
    }
    return best;
}
```
```cs
int Closest(int[] prices)
{
    int best = Math.Abs(prices[0] - prices[1]);
    for (int i = 0; i < prices.Length; i++)
        for (int j = i + 1; j < prices.Length; j++)
            best = Math.Min(best, Math.Abs(prices[i] - prices[j]));
    return best;
}
```
```py
def closest(prices):
    best = abs(prices[0] - prices[1])
    for i in range(len(prices)):
        for j in range(i + 1, len(prices)):
            best = min(best, abs(prices[i] - prices[j]))
    return best
```
There is a faster way: sort the prices first. Then the closest two are neighbours, and one loop is enough. Remember that idea, it comes back often.

## Row or column
easy | 4 | grids
kind: trace
part: A grid is a list of lists

What does this print?

```cpp trace
#include <iostream>
#include <vector>

int main() {
    std::vector<std::vector<int>> g = {{1, 2, 3}, {4, 5, 6}, {7, 8, 9}};
    int a = 0, b = 0;
    for (int i = 0; i < 3; ++i) {
        a += g[1][i];
        b += g[i][1];
    }
    std::cout << a << " " << b << "\n";
}
```
```out
15 15
```

### Question
In `g[1][i]`, what stays and what changes? And in `g[i][1]`?

### Logic
1. `g[1][i]` stays in row 1: 4 + 5 + 6.
2. `g[i][1]` stays in column 1: 2 + 5 + 8.

### Code
Both sums are 15, because the 5 is in the middle of an even grid. When a test gives the same number for two different things, choose another test.

## Total of each row
easy | 6 | grids, build
part: A grid is a list of lists

Each row holds the results of one trader, one number per day. Write a function that gives a list with the total of each trader.

```cpp given
#include <vector>
```
```cpp head
std::vector<int> row_totals(const std::vector<std::vector<int>>& grid)
```
```cpp tests
std::vector<std::vector<int>> g = {{1, 2, 3}, {10, -10}, {}};
row_totals(g) == {6, 0, 0}
std::vector<std::vector<int>> none;
row_totals(none).empty()
```
```cs head
List<int> RowTotals(int[][] grid)
```
```cs tests
int[][] g = [[1, 2, 3], [10, -10], []];
RowTotals(g) == [6, 0, 0]
int[][] none = [];
RowTotals(none).Count == 0
```
```py head
def row_totals(grid):
```
```py tests
row_totals([[1, 2, 3], [10, -10], []]) == [6, 0, 0]
row_totals([]) == []
```

### Question
Two loops, two boxes. Which box belongs before the outer loop, and which one before the inner loop?

### Logic
1. The list of the answer is made once, before everything.
2. The sum starts again at 0 for **each** row, so it is made inside the outer loop.
3. After the inner loop, hang the sum onto the list.

### Code
```cpp
std::vector<int> row_totals(const std::vector<std::vector<int>>& grid) {
    std::vector<int> result;
    for (const auto& row : grid) {
        int sum = 0;
        for (int x : row) sum += x;
        result.push_back(sum);
    }
    return result;
}
```
```cs
List<int> RowTotals(int[][] grid)
{
    List<int> result = [];
    foreach (int[] row in grid)
    {
        int sum = 0;
        foreach (int x in row) sum += x;
        result.Add(sum);
    }
    return result;
}
```
```py
def row_totals(grid):
    result = []
    for row in grid:
        total = 0
        for x in row:
            total += x
        result.append(total)
    return result
```
Where a box is made decides how long it remembers. This is the question to ask with every nested loop.

## The sum that never starts again
easy | 5 | nested loops, scope
kind: bug
part: A grid is a list of lists

`best_trader` should give the index of the row with the largest total. The later rows always win. Click the line with the mistake, then repair the function.

```cpp given
#include <vector>
```
```cpp buggy
int best_trader(const std::vector<std::vector<int>>& grid) {
    int best = 0, best_total = -1000000;
    int total = 0; //!bug
    for (int r = 0; r < std::ssize(grid); ++r) {
        for (int x : grid[r]) total += x;
        if (total > best_total) {
            best_total = total;
            best = r;
        }
    }
    return best;
}
```
```cpp tests
std::vector<std::vector<int>> a = {{5, 5}, {1, 1}, {2, 2}};
best_trader(a) == 0
std::vector<std::vector<int>> b = {{1}, {9}, {3}};
best_trader(b) == 1
std::vector<std::vector<int>> c = {{-5}, {-2}};
best_trader(c) == 1
```

### Question
What does `total` hold when the second row begins?

### Logic
1. `total` is made once, so it still holds the sum of the first row.
2. The second trader gets the results of the first one on top.
3. Move the line into the outer loop.

### Code
```cpp
int best_trader(const std::vector<std::vector<int>>& grid) {
    int best = 0, best_total = -1000000;
    for (int r = 0; r < std::ssize(grid); ++r) {
        int total = 0;
        for (int x : grid[r]) total += x;
        if (total > best_total) {
            best_total = total;
            best = r;
        }
    }
    return best;
}
```
This is the most common mistake with nested loops. The test with the best trader in the first row finds it.

## Ten times the data
easy | 3 | cost
kind: choice
part: Why it gets slow

A program compares all pairs of 2,000 orders and needs 1 second. How long does it need for 20,000 orders?

```choices
+ about 100 seconds | Ten times the orders, ten times the partners for each. 10 * 10
- about 10 seconds | That would be right for a single loop
- about 20 seconds | The work is multiplied for both loops, not added
- still about 1 second | Then the number of orders would not matter
```

### Question
How does the number of outer rounds change, and how the number of inner ones?

### Logic
1. The outer loop has ten times as many rounds.
2. Each round has ten times as many inner ones.
3. Together that is a hundred times the work.

### Code
Programmers call this "quadratic" and write O(n * n). The lesson "What code costs" goes on from here.

## Turn the table
medium | 7 | grids, build
part: A grid is a list of lists

Rows become columns: the first **column** of the table becomes the first **row** of the answer. All rows have the same length, and there is at least one row.

```cpp given
#include <vector>
```
```cpp head
std::vector<std::vector<int>> turned(const std::vector<std::vector<int>>& grid)
```
```cpp tests
std::vector<std::vector<int>> a = {{1, 2, 3}, {4, 5, 6}};
std::vector<std::vector<int>> b = {{1, 4}, {2, 5}, {3, 6}};
turned(a) == b
turned(b) == a
std::vector<std::vector<int>> one = {{7}};
turned(one) == one
```
```cs head
int[][] Turned(int[][] grid)
```
```cs tests
int[][] a = [[1, 2, 3], [4, 5, 6]];
Turned(a).Length == 3
Turned(a)[0] == [1, 4]
Turned(a)[2] == [3, 6]
Turned([[7]])[0] == [7]
```
```py head
def turned(grid):
```
```py tests
turned([[1, 2, 3], [4, 5, 6]]) == [[1, 4], [2, 5], [3, 6]]
turned([[1, 4], [2, 5], [3, 6]]) == [[1, 2, 3], [4, 5, 6]]
turned([[7]]) == [[7]]
```

### Question
How many rows does the answer have? Which old places fill its first row?

### Logic
1. The outer loop goes over the columns of the old table. Each gives one new row.
2. The inner loop goes down that column, over all old rows.
3. The element is `grid[row][col]`, with the row in the inner loop.

### Code
```cpp
std::vector<std::vector<int>> turned(const std::vector<std::vector<int>>& grid) {
    std::vector<std::vector<int>> result;
    for (int col = 0; col < std::ssize(grid[0]); ++col) {
        std::vector<int> line;
        for (const auto& row : grid) line.push_back(row[col]);
        result.push_back(line);
    }
    return result;
}
```
```cs
int[][] Turned(int[][] grid)
{
    var result = new int[grid[0].Length][];
    for (int col = 0; col < result.Length; col++)
    {
        result[col] = new int[grid.Length];
        for (int row = 0; row < grid.Length; row++) result[col][row] = grid[row][col];
    }
    return result;
}
```
```py
def turned(grid):
    result = []
    for col in range(len(grid[0])):
        result.append([row[col] for row in grid])
    return result
```
This is called transposing. You need it when prices come one row per day and you want one row per stock.

## Get rid of the inner loop
medium | 9 | cost, best so far
part: Why it gets slow

For each day, the **drawdown** is how far the price is below the highest price up to that day. Write a function that gives the largest drawdown. The simple way looks back from each day over all days before. The list can have 200,000 prices, so find a way with one loop.

```cpp given
#include <vector>
```
```cpp head
int max_drawdown(const std::vector<int>& prices)
```
```cpp tests
max_drawdown({100, 120, 90, 110, 80}) == 40
max_drawdown({1, 2, 3}) == 0
max_drawdown({}) == 0
max_drawdown({50, 40, 60, 55}) == 10
std::vector<int> many(200000, 5);
within(200, [&] { max_drawdown(many); })
```
```cs head
int MaxDrawdown(int[] prices)
```
```cs tests
MaxDrawdown([100, 120, 90, 110, 80]) == 40
MaxDrawdown([1, 2, 3]) == 0
MaxDrawdown([]) == 0
MaxDrawdown([50, 40, 60, 55]) == 10
int[] many = new int[200_000];
Within(500, () => MaxDrawdown(many))
```
```py head
def max_drawdown(prices):
```
```py tests
max_drawdown([100, 120, 90, 110, 80]) == 40
max_drawdown([1, 2, 3]) == 0
max_drawdown([]) == 0
max_drawdown([50, 40, 60, 55]) == 10
max_drawdown(list(range(100000)) + list(range(100000, 0, -1))) == 99999
```

### Question
What does the inner loop look for, each time again? How does that value change from one day to the next?

### Logic
1. The inner loop looks for the highest price so far.
2. That value only changes when a new high comes, so carry it in a box.
3. For each price: update the high, then compare `high - price` with the largest drawdown so far.

### Code
```cpp
int max_drawdown(const std::vector<int>& prices) {
    if (prices.empty()) return 0;
    int high = prices[0], worst = 0;
    for (int p : prices) {
        if (p > high) high = p;
        if (high - p > worst) worst = high - p;
    }
    return worst;
}
```
```cs
int MaxDrawdown(int[] prices)
{
    if (prices.Length == 0) return 0;
    int high = prices[0], worst = 0;
    foreach (int p in prices)
    {
        high = Math.Max(high, p);
        worst = Math.Max(worst, high - p);
    }
    return worst;
}
```
```py
def max_drawdown(prices):
    if not prices:
        return 0
    high, worst = prices[0], 0
    for p in prices:
        high = max(high, p)
        worst = max(worst, high - p)
    return worst
```
Every risk report contains this number. And the step from "look back each time" to "carry it with you" is the most important idea of this whole course.
