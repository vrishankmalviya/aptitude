---
title: Arrays and running totals
about: Answer thousands of questions about stretches of data after one pass
minutes: 30
---
The array is the simplest structure and the fastest one. Every other structure in this course is built from it. This module shows what an array is good at, what it is bad at, and one trick that you will use all the time: do one pass in advance, and every later question about a stretch of data costs nothing.

## One block of memory

An array lies in memory as one block, element next to element. So the place of element `i` is a small calculation: start of the block + `i` * size of an element. Reading any element costs O(1).

The price for this is order without gaps. To put something in the middle, everything behind it moves by one place:

```py run
prices = [10, 11, 13, 14]
moved = 0
prices.append(None)
for i in range(len(prices) - 1, 2, -1):
    prices[i] = prices[i - 1]
    moved += 1
prices[2] = 12
print(prices, "moved", moved)
```
```out
[10, 11, 12, 13, 14] moved 2
```

- At the end: O(1). At the front or in the middle: O(n).
- The processor loads memory in pieces of 64 bytes. When you read an array in order, the next elements are there already. This makes one pass over an array far faster than the same number of steps through scattered objects.
- A Python list holds references to objects somewhere else. `std::vector<double>`, `double[]` in C# and a NumPy array hold the numbers themselves.

If the order of the elements does not matter, removing is cheap: write the last element into the gap and shorten the array by one.

## Totals in advance

"What was the volume from day 3 to day 7?" One loop per question is fine for one question, and too slow for a million. Write down the running total once:

```py run
volume = [5, 2, 7, 1, 4, 6]
total = [0]
for v in volume:
    total.append(total[-1] + v)
print(total)

print(total[5] - total[2], sum(volume[2:5]))
```
```out
[0, 5, 7, 14, 15, 19, 25]
12 12
```

`total[i]` is the sum of the **first** `i` elements. The sum of the elements from `i` up to, but not including, `j` is `total[j] - total[i]`: everything before `j` minus everything before `i`.

- The list of totals has one element more than the data, and starts with 0. Without this 0, every question that starts at the first day needs a special case.
- One pass, O(n). After that each question is O(1).
- It works for everything that you can take away again: sums, counts, sums of squares, XOR. It does not work for the maximum, because you cannot take a value out of a maximum.

With the totals of `price * volume` and the totals of `volume` you have the VWAP of any stretch. With the totals of returns and squared returns you have the volatility of any window.

## Write down only the changes

Now the other way round: many changes to whole stretches, and at the end one look at all values. "From day 1 to day 3 this order adds 100 shares." Do not add 100 to each day. Write down where it starts and where it stops:

```py run
days = 6
change = [0] * (days + 1)
for start, stop, shares in [(1, 4, 100), (2, 6, 50), (0, 2, 10)]:
    change[start] += shares
    change[stop] -= shares
print(change)

position, now = [], 0
for c in change[:-1]:
    now += c
    position.append(now)
print(position)
```
```out
[10, 100, 40, 0, -100, 0, -50]
[10, 110, 150, 150, 50, 50]
```

`stop` is the first day on which the shares are **gone**. Each order costs two steps, no matter how long it lasts. The running total of the changes gives the values. This is called a difference array, and it is the exact opposite of the totals.

## Totals of a table

The same works in two directions. `t[r][c]` holds the sum of everything above and to the left. A box is then four look-ups: the large corner, minus the part above, minus the part to the left, plus the corner that was taken away twice.

```py run
grid = [[1, 2, 3],
        [4, 5, 6],
        [7, 8, 9]]
rows, cols = 3, 3
t = [[0] * (cols + 1) for _ in range(rows + 1)]
for r in range(rows):
    for c in range(cols):
        t[r + 1][c + 1] = grid[r][c] + t[r][c + 1] + t[r + 1][c] - t[r][c]

r1, c1, r2, c2 = 1, 1, 3, 3
print(t[r2][c2] - t[r1][c2] - t[r2][c1] + t[r1][c1])
```
```out
28
```

The result is 5 + 6 + 8 + 9. In trading, such a table is a heat map: strikes against expiry dates, or price levels against time.

> All of this assumes that the data does not change. If one value changes, all totals behind it are wrong. For data that keeps changing there is a structure with O(log n) for both, which comes later in this course.

# Practice

## Where does it cost
easy | 4 | arrays
kind: match
part: One block of memory
labels: O(1) | O(n)

An array holds n orders. What does each action cost?

```pairs
Read the order in the middle => O(1) | Its place is calculated, not searched.
Add an order at the end, with a free place => O(1) | Nothing has to move.
Remove the first order and keep the sequence of the others => O(n) | All others move one place forward.
Remove any order whose place you know, the sequence does not matter => O(1) | The last one takes its place.
Find the order with the number 4711 in unsorted data => O(n) | You have to look at one after the other.
```

### Question
For each action: does anything have to move, or to be looked at one by one?

### Logic
1. Reading and writing at a known place costs one step.
2. Keeping the elements without gaps and in order costs moves.
3. Searching without any order means looking at all.

### Code
"Swap with the last one and shorten" is used in many fast systems, for example for the list of open connections.

## Turn it in place
medium | 8 | arrays, reversal
part: One block of memory

Write `rotate(a, k)`: move the last `k` elements to the front, and change the array itself. `[1, 2, 3, 4, 5]` with `k = 2` becomes `[4, 5, 1, 2, 3]`. `k` can be larger than the length. Use only a fixed number of extra variables, no second array.

```py starter
def rotate(a, k):
    pass
```
```py tests
a = [1, 2, 3, 4, 5]
_ = rotate(a, 2)
a == [4, 5, 1, 2, 3]
_ = rotate(a, 5)
a == [4, 5, 1, 2, 3]
_ = rotate(a, 8)  # 8 is once around and 3 more
a == [1, 2, 3, 4, 5]
b = []
_ = rotate(b, 3)
b == []
c = list(range(100000))
within(1.0, lambda: rotate(c, 50000))
c[0] == 50000
```
```cpp starter
#include <vector>

void rotate(std::vector<int>& a, int k) {
}
```
```cpp tests
std::vector<int> a{1, 2, 3, 4, 5};
rotate(a, 2);
a == {4, 5, 1, 2, 3}
rotate(a, 5);
a == {4, 5, 1, 2, 3}
rotate(a, 8);
a == {1, 2, 3, 4, 5}
std::vector<int> b;
rotate(b, 3);
b.empty()
std::vector<int> c(100000);
std::iota(c.begin(), c.end(), 0);
within(100, [&] { rotate(c, 50000); })
c[0] == 50000
```
```cs starter
void Rotate(int[] a, int k)
{
}
```
```cs tests
int[] a = [1, 2, 3, 4, 5];
Rotate(a, 2);
a == [4, 5, 1, 2, 3]
Rotate(a, 5);
a == [4, 5, 1, 2, 3]
Rotate(a, 8);
a == [1, 2, 3, 4, 5]
int[] b = [];
Rotate(b, 3);
b == []
int[] c = Enumerable.Range(0, 100_000).ToArray();
Within(300, () => Rotate(c, 50_000))
c[0] == 50_000
```

### Question
Write the array backwards: 5 4 3 2 1. How far is this from 4 5 1 2 3?

### Logic
1. An empty array: nothing to do. Otherwise take `k` modulo the length.
2. Reverse the whole array: 5 4 3 2 1. Now the last `k` elements are at the front, but in the wrong order.
3. Reverse the first `k`: 4 5. Reverse the rest: 1 2 3.
4. To reverse a part, swap its first and last element and move inwards.

### Code
```py
def rotate(a, k):
    def flip(i, j):
        while i < j:
            a[i], a[j] = a[j], a[i]
            i, j = i + 1, j - 1

    if not a:
        return
    k %= len(a)
    flip(0, len(a) - 1)
    flip(0, k - 1)
    flip(k, len(a) - 1)
```
```cpp
#include <algorithm>
#include <vector>

void rotate(std::vector<int>& a, int k) {
    if (a.empty()) return;
    k %= static_cast<int>(a.size());
    std::reverse(a.begin(), a.end());
    std::reverse(a.begin(), a.begin() + k);
    std::reverse(a.begin() + k, a.end());
}
```
```cs
void Rotate(int[] a, int k)
{
    if (a.Length == 0) return;
    k %= a.Length;
    Array.Reverse(a);
    Array.Reverse(a, 0, k);
    Array.Reverse(a, k, a.Length - k);
}
```
Every element moves twice, so O(n) time and O(1) memory. Moving everything by one place `k` times would be O(n * k).

## Follow the totals
easy | 4 | prefix sums
kind: trace
part: Totals in advance

What does this print?

```py trace
trades = [3, -1, 4, -2]
total = [0]
for t in trades:
    total.append(total[-1] + t)
print(total)
print(total[3] - total[1])
print(total[4] - total[0])
```
```out
[0, 3, 2, 6, 4]
3
4
```

### Question
What does `total[3]` stand for: the value of day 3, or a sum? Of which days?

### Logic
1. The totals are 0, 3, 2, 6, 4.
2. `total[3] - total[1]` is the sum of the elements 1 and 2: -1 + 4.
3. `total[4] - total[0]` is the sum of all.

### Code
If the elements are trades with a sign, the running total is the position after each trade.

## VWAP of any stretch
medium | 9 | prefix sums, vwap
part: Totals in advance

Write a class that gets the prices and sizes of all trades of a day once, and then answers many questions: `between(i, j)` is the VWAP of the trades from `i` up to, but not including, `j`: sum of price * size divided by sum of size. If the size is 0 in this stretch, return 0.

```py starter
class Vwap:
    def __init__(self, prices, sizes):
        pass

    def between(self, i, j):
        return 0
```
```py tests
v = Vwap([10, 12, 11, 20], [100, 300, 100, 0])
v.between(0, 2) == 11.5
v.between(0, 4) == 11.4
v.between(1, 2) == 12
v.between(3, 4) == 0
v.between(2, 2) == 0
big = Vwap([10, 20] * 50000, [1, 3] * 50000)
big.between(0, 100000) == 17.5
within(1.0, lambda: [big.between(i, 100000) for i in range(0, 20000)])
```
```cpp starter
#include <vector>

class Vwap {
public:
    Vwap(const std::vector<long long>& prices, const std::vector<long long>& sizes) {}
    double between(size_t i, size_t j) const { return 0; }
};
```
```cpp tests
Vwap v({10, 12, 11, 20}, {100, 300, 100, 0});
v.between(0, 2) == 11.5
near(v.between(0, 4), 11.4, 1e-9)
v.between(1, 2) == 12.0
v.between(3, 4) == 0.0
v.between(2, 2) == 0.0
std::vector<long long> p, s;
for (int i = 0; i < 100000; ++i) { p.push_back(i % 2 ? 20 : 10); s.push_back(i % 2 ? 3 : 1); }
Vwap big(p, s);
big.between(0, 100000) == 17.5
within(200, [&] { double x = 0; for (int i = 0; i < 20000; ++i) x += big.between(i, 100000); })
```
```cs starter
public class Vwap(long[] prices, long[] sizes)
{
    public double Between(int i, int j) => 0;
}
```
```cs tests
var v = new Vwap([10, 12, 11, 20], [100, 300, 100, 0]);
v.Between(0, 2) == 11.5
Near(v.Between(0, 4), 11.4, 1e-9)
v.Between(1, 2) == 12.0
v.Between(3, 4) == 0.0
v.Between(2, 2) == 0.0
var big = new Vwap([.. Enumerable.Range(0, 100_000).Select(i => i % 2 == 0 ? 10L : 20L)], [.. Enumerable.Range(0, 100_000).Select(i => i % 2 == 0 ? 1L : 3L)]);
big.Between(0, 100_000) == 17.5
Within(400, () => { for (int i = 0; i < 20_000; i++) big.Between(i, 100_000); })
```

### Question
Which two sums does the formula need? Can you prepare both in the constructor?

### Logic
1. In the constructor, build two lists of totals: one of `price * size`, one of `size`. Both start with 0.
2. `between` takes the difference in both lists.
3. If the size is 0, return 0. Otherwise divide.

### Code
```py
class Vwap:
    def __init__(self, prices, sizes):
        self.value, self.size = [0], [0]
        for p, s in zip(prices, sizes):
            self.value.append(self.value[-1] + p * s)
            self.size.append(self.size[-1] + s)

    def between(self, i, j):
        size = self.size[j] - self.size[i]
        return (self.value[j] - self.value[i]) / size if size else 0
```
```cpp
#include <vector>

class Vwap {
    std::vector<long long> value{0}, size{0};

public:
    Vwap(const std::vector<long long>& prices, const std::vector<long long>& sizes) {
        for (size_t i = 0; i < prices.size(); ++i) {
            value.push_back(value.back() + prices[i] * sizes[i]);
            size.push_back(size.back() + sizes[i]);
        }
    }
    double between(size_t i, size_t j) const {
        long long n = size[j] - size[i];
        return n ? static_cast<double>(value[j] - value[i]) / static_cast<double>(n) : 0.0;
    }
};
```
```cs
public class Vwap
{
    private readonly long[] value, size;

    public Vwap(long[] prices, long[] sizes)
    {
        value = new long[prices.Length + 1];
        size = new long[prices.Length + 1];
        for (int i = 0; i < prices.Length; i++)
        {
            value[i + 1] = value[i] + prices[i] * sizes[i];
            size[i + 1] = size[i] + sizes[i];
        }
    }

    public double Between(int i, int j)
    {
        long n = size[j] - size[i];
        return n == 0 ? 0 : (double)(value[j] - value[i]) / n;
    }
}
```
Keep prices as whole numbers, in cents or ticks. With floating point numbers, the difference of two very large totals loses digits, and a short stretch late in the day gets a wrong value.

## One day too many
easy | 5 | prefix sums
kind: bug
part: Totals in advance

`volume_between(volume, first, last)` should give the volume from day `first` to day `last`, both **included**. The result is wrong. Click the wrong line, then fix it.

```py buggy
def volume_between(volume, first, last):
    total = [0]
    for v in volume:
        total.append(total[-1] + v)
    return total[last] - total[first]  #!bug
```
```py tests
volume_between([5, 2, 7, 1], 0, 0) == 5
volume_between([5, 2, 7, 1], 1, 2) == 9
volume_between([5, 2, 7, 1], 0, 3) == 15
volume_between([5, 2, 7, 1], 3, 3) == 1
```

### Question
`total[last]` is the sum of the first `last` elements. Is day `last` part of it?

### Logic
1. The days up to and including `last` are the first `last + 1` elements.
2. Everything before `first` is `total[first]`.
3. So it is `total[last + 1] - total[first]`.

### Code
```py
def volume_between(volume, first, last):
    total = [0]
    for v in volume:
        total.append(total[-1] + v)
    return total[last + 1] - total[first]
```
Most programmers use stretches where the end is not included, as Python slices do. Then the length is `j - i`, neighbouring stretches fit together, and there is no `+ 1` to forget.

## Orders over many days
medium | 8 | difference array
part: Write down only the changes

Write `peak(days, orders)`. Each order is `(first, last, shares)` and holds its shares from day `first` to day `last`, both included. Return the largest total position of any day. There are up to 100,000 days and 100,000 orders. Shares can be negative.

```py starter
def peak(days, orders):
    position = [0] * days
    for first, last, shares in orders:
        for d in range(first, last + 1):
            position[d] += shares
    return max(position)
```
```py tests
peak(5, [(0, 2, 100), (2, 4, 50)]) == 150
peak(5, [(0, 1, 100), (2, 4, 50)]) == 100
peak(3, [(0, 2, -10), (1, 1, 4)]) == -6
peak(1, [(0, 0, 7)]) == 7
peak(4, []) == 0
within(1.0, lambda: peak(3000, [(0, 2999, 1)] * 20000))
```
```cpp starter
#include <algorithm>
#include <vector>

struct Order { int first, last; long long shares; };

long long peak(int days, const std::vector<Order>& orders) {
    std::vector<long long> position(days, 0);
    return *std::max_element(position.begin(), position.end());
}
```
```cpp tests
peak(5, {{0, 2, 100}, {2, 4, 50}}) == 150
peak(5, {{0, 1, 100}, {2, 4, 50}}) == 100
peak(3, {{0, 2, -10}, {1, 1, 4}}) == -6
peak(1, {{0, 0, 7}}) == 7
peak(4, {}) == 0
std::vector<Order> many(100000, Order{0, 99999, 1});
within(200, [&] { peak(100000, many); })
```
```cs starter
long Peak(int days, List<(int first, int last, long shares)> orders)
{
    var position = new long[days];
    return position.Max();
}
```
```cs tests
Peak(5, [(0, 2, 100), (2, 4, 50)]) == 150L
Peak(5, [(0, 1, 100), (2, 4, 50)]) == 100L
Peak(3, [(0, 2, -10), (1, 1, 4)]) == -6L
Peak(1, [(0, 0, 7)]) == 7L
Peak(4, []) == 0L
var many = Enumerable.Repeat((0, 99_999, 1L), 100_000).ToList();
Within(500, () => Peak(100_000, many))
```

### Question
What changes on the day an order starts, and on which day does it change back?

### Logic
1. An array of changes with one place more than there are days.
2. Add the shares at `first`, take them away at `last + 1`, because the last day still counts.
3. One pass with a running total gives the position of each day. Remember the largest.
4. Do not start the maximum with 0: the position could be negative every day.

### Code
```py
def peak(days, orders):
    change = [0] * (days + 1)
    for first, last, shares in orders:
        change[first] += shares
        change[last + 1] -= shares
    now, best = 0, change[0]
    for d in range(days):
        now += change[d]
        best = max(best, now)
    return best
```
```cpp
#include <algorithm>
#include <vector>

struct Order { int first, last; long long shares; };

long long peak(int days, const std::vector<Order>& orders) {
    std::vector<long long> change(days + 1, 0);
    for (const Order& o : orders) {
        change[o.first] += o.shares;
        change[o.last + 1] -= o.shares;
    }
    long long now = 0, best = change[0];
    for (int d = 0; d < days; ++d) {
        now += change[d];
        best = std::max(best, now);
    }
    return best;
}
```
```cs
long Peak(int days, List<(int first, int last, long shares)> orders)
{
    var change = new long[days + 1];
    foreach (var (first, last, shares) in orders)
    {
        change[first] += shares;
        change[last + 1] -= shares;
    }
    long now = 0, best = change[0];
    for (int d = 0; d < days; d++)
    {
        now += change[d];
        best = Math.Max(best, now);
    }
    return best;
}
```
If the times are not days but microseconds, an array would be too large. Then sort the starts and ends and walk along them. It is the same idea with a sorted list of changes.

## Read the changes
easy | 3 | difference array
kind: choice
part: Write down only the changes

After all orders are written down, the array of changes is `[5, 0, -2, 0, -3]`. The last place is the extra one behind the last day. How many shares are held on day 2?

```choices
- -2 | That is the change on this day, not the position.
- 5 | That was the position until day 1. Two shares are gone since then.
+ 3 | 5 + 0 - 2.
- 0 | It is zero only behind the last day, after the change of -3.
```

### Question
How do you get from changes to values?

### Logic
1. Add up all changes up to and including day 2.
2. 5 + 0 - 2 = 3.

### Code
The sum of all changes, with the extra place, must be 0: everything that starts also ends. This makes a good check in a program.

## The hottest box
hard | 14 | prefix sums, grid
part: Totals of a table

A heat map shows the traded volume per price level (rows) and minute (columns). Write `hottest(grid, h, w)`: the largest total volume in any box with `h` rows and `w` columns. The box must fit into the grid, and it does. The grid can have 300 * 300 cells.

```py starter
def hottest(grid, h, w):
    return 0
```
```py tests
hottest([[1, 2, 3], [4, 5, 6], [7, 8, 9]], 2, 2) == 28
hottest([[1, 2, 3], [4, 5, 6], [7, 8, 9]], 1, 3) == 24
hottest([[9, 0], [0, 0]], 1, 1) == 9
hottest([[-5, -1], [-2, -3]], 1, 2) == -5  # values can be negative
hottest([[1, 2], [3, 4]], 2, 2) == 10
big = [[(r * 31 + c * 17) % 101 for c in range(300)] for r in range(300)]
within(2.0, lambda: hottest(big, 150, 150))
```
```cpp starter
#include <vector>

long long hottest(const std::vector<std::vector<int>>& grid, int h, int w) {
    return 0;
}
```
```cpp tests
std::vector<std::vector<int>> g{{1, 2, 3}, {4, 5, 6}, {7, 8, 9}};
hottest(g, 2, 2) == 28
hottest(g, 1, 3) == 24
hottest({{9, 0}, {0, 0}}, 1, 1) == 9
hottest({{-5, -1}, {-2, -3}}, 1, 2) == -5  // values can be negative
hottest({{1, 2}, {3, 4}}, 2, 2) == 10
std::vector<std::vector<int>> big(300, std::vector<int>(300, 1));
within(200, [&] { hottest(big, 150, 150); })
```
```cs starter
long Hottest(int[][] grid, int h, int w)
{
    return 0;
}
```
```cs tests
int[][] g = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
Hottest(g, 2, 2) == 28L
Hottest(g, 1, 3) == 24L
Hottest([[9, 0], [0, 0]], 1, 1) == 9L
Hottest([[-5, -1], [-2, -3]], 1, 2) == -5L  // values can be negative
Hottest([[1, 2], [3, 4]], 2, 2) == 10L
int[][] big = [.. Enumerable.Range(0, 300).Select(r => Enumerable.Repeat(1, 300).ToArray())];
Within(700, () => Hottest(big, 150, 150))
```

### Question
How many boxes are there, and what may one box cost, if the whole thing should be done at once?

### Logic
1. Build the table of totals `t` with one row and one column more, all zeros at the edge.
2. `t[r + 1][c + 1]` = own cell + above + left - the corner that both contain.
3. Go through all lower right corners `(r, c)` with `r >= h` and `c >= w`. The box is `t[r][c] - t[r - h][c] - t[r][c - w] + t[r - h][c - w]`.
4. Remember the largest. Start with nothing, not with 0, because all values can be negative.

### Code
```py
def hottest(grid, h, w):
    rows, cols = len(grid), len(grid[0])
    t = [[0] * (cols + 1) for _ in range(rows + 1)]
    for r in range(rows):
        for c in range(cols):
            t[r + 1][c + 1] = grid[r][c] + t[r][c + 1] + t[r + 1][c] - t[r][c]
    return max(t[r][c] - t[r - h][c] - t[r][c - w] + t[r - h][c - w]
               for r in range(h, rows + 1) for c in range(w, cols + 1))
```
```cpp
#include <algorithm>
#include <limits>
#include <vector>

long long hottest(const std::vector<std::vector<int>>& grid, int h, int w) {
    int rows = static_cast<int>(grid.size()), cols = static_cast<int>(grid[0].size());
    std::vector<std::vector<long long>> t(rows + 1, std::vector<long long>(cols + 1, 0));
    long long best = std::numeric_limits<long long>::min();
    for (int r = 1; r <= rows; ++r)
        for (int c = 1; c <= cols; ++c) {
            t[r][c] = grid[r - 1][c - 1] + t[r - 1][c] + t[r][c - 1] - t[r - 1][c - 1];
            if (r >= h && c >= w) best = std::max(best, t[r][c] - t[r - h][c] - t[r][c - w] + t[r - h][c - w]);
        }
    return best;
}
```
```cs
long Hottest(int[][] grid, int h, int w)
{
    int rows = grid.Length, cols = grid[0].Length;
    var t = new long[rows + 1, cols + 1];
    long best = long.MinValue;
    for (int r = 1; r <= rows; r++)
        for (int c = 1; c <= cols; c++)
        {
            t[r, c] = grid[r - 1][c - 1] + t[r - 1, c] + t[r, c - 1] - t[r - 1, c - 1];
            if (r >= h && c >= w) best = Math.Max(best, t[r, c] - t[r - h, c] - t[r, c - w] + t[r - h, c - w]);
        }
    return best;
}
```
Adding up every box from scratch would be 150 * 150 cells for each of 22,801 boxes, about 500 million steps. With the totals it is 90,000.

## A value changes
medium | 4 | prefix sums, updates
kind: choice
part: Totals of a table

You keep the totals of the volume of 1,000 price levels. The volume of one level changes 10,000 times per second, and somebody asks for the total of a range 10 times per second. What do you do?

```choices
- Keep the totals and repair them after each change | Up to 1,000 repairs for each of 10,000 changes: 10 million steps per second.
+ Store the plain volumes and add up a range when somebody asks | 10,000 cheap changes and 10 sums of at most 1,000 values.
- Build all totals again for each question | It works, and costs a second list for no gain over adding up the range.
- Use a table with totals in two directions | The data has one direction. It would only make the changes more expensive.
```

### Question
What is frequent here, changes or questions? Which side should be the cheap one?

### Logic
1. With totals: question O(1), change O(n).
2. With plain values: question O(n), change O(1).
3. Changes are a thousand times more frequent.

### Code
There is no structure that is best at everything. Ask first how often each action happens. If both are frequent, a Fenwick tree does both in O(log n). You build one later in this course.
