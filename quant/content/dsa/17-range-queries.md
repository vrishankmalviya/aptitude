---
title: Range queries on live data
about: The sum, the best and the depth of any range, while the data keeps changing
minutes: 35
---
"How many shares are offered between 100.00 and 100.50?" With totals in advance the answer is one subtraction, but every new order destroys the totals. A plain array takes new orders at once, but adding up a range is slow. The structures of this module do **both** in about 20 steps for a million levels.

| | Change one value | Ask for a range | Works for |
|---|---|---|---|
| plain array | O(1) | O(n) | everything |
| totals in advance | O(n) | O(1) | sums, counts |
| sparse table | not possible | O(1) | minimum, maximum |
| Fenwick tree | O(log n) | O(log n) | sums, counts |
| segment tree | O(log n) | O(log n) | everything that can be combined |

## Any minimum at once

The data does not change, and you need the smallest value of thousands of ranges. Prepare the minimum of all blocks with the lengths 1, 2, 4, 8 and so on. Any range is covered by **two** such blocks, which may overlap, because a minimum does not mind counting an element twice:

```py run
prices = [7, 3, 9, 4, 8, 2, 6, 5]
table = [prices]
while 2 ** len(table) <= len(prices):
    last, half = table[-1], 2 ** (len(table) - 1)
    table.append([min(last[i], last[i + half]) for i in range(len(last) - half)])
for row in table:
    print(row)

def lowest(i, j):                       # from i up to, but not including, j
    k = (j - i).bit_length() - 1        # the largest block that fits
    return min(table[k][i], table[k][j - 2 ** k])

print(lowest(1, 5), lowest(2, 5), lowest(0, 8))
```
```out
[7, 3, 9, 4, 8, 2, 6, 5]
[3, 3, 4, 4, 2, 2, 5]
[3, 3, 2, 2, 2]
[2]
3 4 2
```

This is called a **sparse table**: O(n log n) to build, O(1) per question. It is right for the history of finished days.

## Sums that change

A **Fenwick tree** is an array of the same length as the data. Place `i` (counted from 1) holds the sum of the last `i & -i` elements up to `i`. This strange expression is the lowest bit of i that is 1:

```py run
for i in range(1, 9):
    low = i & -i
    print(i, f"{i:04b}", "holds the sum of", list(range(i - low + 1, i + 1)))
```
```out
1 0001 holds the sum of [1]
2 0010 holds the sum of [1, 2]
3 0011 holds the sum of [3]
4 0100 holds the sum of [1, 2, 3, 4]
5 0101 holds the sum of [5]
6 0110 holds the sum of [5, 6]
7 0111 holds the sum of [7]
8 1000 holds the sum of [1, 2, 3, 4, 5, 6, 7, 8]
```

To get the sum of the first 7, take place 7 (element 7), then place 6 (elements 5 and 6), then place 4 (elements 1 to 4). Each step removes the lowest bit. To change an element, go the other way and add the lowest bit: all places you pass contain this element.

```py run
class Fenwick:
    def __init__(self, n):
        self.t = [0] * (n + 1)

    def add(self, i, amount):           # i counts from 0
        i += 1
        while i < len(self.t):
            self.t[i] += amount
            i += i & -i

    def first(self, n):                 # sum of the first n elements
        total = 0
        while n > 0:
            total += self.t[n]
            n -= n & -n
        return total

depth = Fenwick(8)
for level, size in [(1, 100), (3, 50), (6, 70)]:
    depth.add(level, size)
print(depth.first(4), depth.first(7) - depth.first(2))
depth.add(3, -50)
print(depth.first(7) - depth.first(2))
```
```out
150 120
70
```

Two short loops, and no pointers. Learn it by heart: no other structure gives so much for ten lines.

## Count and rank

Put a 1 at the place of each value that you have seen. Then `first(x)` says how many seen values are smaller than x. While you walk through the data, this answers questions like "how many earlier trades had a lower price?":

```py run
class Fenwick:
    def __init__(self, n): self.t = [0] * (n + 1)
    def add(self, i, amount):
        i += 1
        while i < len(self.t): self.t[i] += amount; i += i & -i
    def first(self, n):
        total = 0
        while n > 0: total += self.t[n]; n -= n & -n
        return total

prices = [103, 101, 104, 101, 102]
place = {p: i for i, p in enumerate(sorted(set(prices)))}
seen = Fenwick(len(place))
for p in prices:
    print(p, "earlier and lower:", seen.first(place[p]))
    seen.add(place[p], 1)
```
```out
103 earlier and lower: 0
101 earlier and lower: 0
104 earlier and lower: 2
101 earlier and lower: 0
102 earlier and lower: 2
```

The step with `sorted(set(...))` turns any values into the numbers 0, 1, 2 and so on, without changing their order. It is called **coordinate compression** and lets you use arrays for prices, times or ids of any size.

## Any combination, live

A **segment tree** stores for each block of the data the combined answer. Changing one element changes only the blocks above it, about log₂(n) many. In an array of length 2n, the elements stand at n to 2n - 1, and the block `i` combines `2i` and `2i + 1`:

```py run
class Tree:
    def __init__(self, values, combine):
        self.n, self.f = len(values), combine
        self.t = [None] * self.n + list(values)
        for i in range(self.n - 1, 0, -1):
            self.t[i] = combine(self.t[2 * i], self.t[2 * i + 1])

    def set(self, i, value):
        i += self.n
        self.t[i] = value
        while i > 1:
            i //= 2
            self.t[i] = self.f(self.t[2 * i], self.t[2 * i + 1])

    def ask(self, i, j):                       # from i up to, but not including, j
        i, j, left, right = i + self.n, j + self.n, [], []
        while i < j:
            if i & 1: left.append(self.t[i]); i += 1
            if j & 1: j -= 1; right.append(self.t[j])
            i, j = i // 2, j // 2
        parts = left + right[::-1]
        result = parts[0]
        for p in parts[1:]:
            result = self.f(result, p)
        return result

spread = Tree([3, 1, 4, 1, 5, 9, 2, 6], max)
print(spread.ask(1, 5), spread.ask(4, 7))
spread.set(5, 0)
print(spread.ask(4, 7))
```
```out
5 9
5
```

`combine` can be `max`, `min`, a sum, or a function on several numbers at once. The only condition: `f(f(a, b), c)` must equal `f(a, f(b, c))`. With tuples you can even keep things like "the best stretch inside this block".

If a change concerns a whole range ("add 5 to all from i to j"), there is an extension called lazy propagation: write the change down at the large blocks and hand it on only when somebody looks inside. It is enough to know that it exists.

# Practice

## Choose the structure
easy | 5 | range queries
kind: match
part: Any minimum at once
labels: totals in advance | sparse table | Fenwick tree | segment tree

What is the simplest structure that is fast enough?

```pairs
Volume between any two minutes of yesterday => totals in advance | The day is over, and it is a sum.
Lowest price between any two minutes of yesterday => sparse table | No changes. A minimum cannot be subtracted, so totals do not help.
Shares offered between two prices in the live book => Fenwick tree | A sum with changes all the time.
Highest latency of any range of servers, updated every second => segment tree | A maximum with changes.
How many of today's trades so far were smaller than this one => Fenwick tree | Count with a 1 at each size that was seen.
```

### Question
Does the data change? Can you take a part away again, as with a sum, or not, as with a maximum?

### Logic
1. No changes: totals for sums, sparse table for minimum and maximum.
2. Changes and sums or counts: Fenwick tree.
3. Changes and anything else: segment tree.

### Code
A segment tree can do everything the others can. The others are shorter and faster, and there is less to get wrong.

## The lowest low
medium | 10 | sparse table
part: Any minimum at once

Write a class that gets the prices once and answers `drop(i, j)`: the price at `i` minus the lowest price from `i` up to, but not including, `j`. Always `i < j`. There are many more questions than prices, so each answer must take O(1).

```py starter
class Drops:
    def __init__(self, prices):
        self.prices = prices

    def drop(self, i, j):
        return self.prices[i] - min(self.prices[i:j])
```
```py tests
d = Drops([7, 3, 9, 4, 8, 2, 6, 5])
[d.drop(0, 1), d.drop(0, 2), d.drop(2, 5), d.drop(2, 8), d.drop(7, 8), d.drop(0, 8)] == [0, 4, 5, 7, 0, 5]
Drops([5]).drop(0, 1) == 0
p = [(i * 7919) % 1009 for i in range(12000)]
big = Drops(p)
all(big.drop(i, j) == p[i] - min(p[i:j]) for i in range(0, 12000, 1311) for j in range(i + 1, 12001, 397))
within(0.5, lambda: [big.drop(i, 12000) for i in range(11000)])
```
```cpp starter
#include <vector>

class Drops {
public:
    explicit Drops(const std::vector<int>& prices) {}
    int drop(int i, int j) const { return 0; }
};
```
```cpp tests
Drops d({7, 3, 9, 4, 8, 2, 6, 5});
d.drop(0, 1) == 0
d.drop(0, 2) == 4
d.drop(2, 5) == 5
d.drop(2, 8) == 7
d.drop(7, 8) == 0
d.drop(0, 8) == 5
Drops({5}).drop(0, 1) == 0
std::vector<int> p;
for (int i = 0; i < 20000; ++i) { p.push_back(static_cast<int>(i * 7919LL % 1009)); }
Drops big(p);
bool good = true;
for (int i = 0; i < 20000; i += 3331) { for (int j = i + 1; j <= 20000; j += 577) good = good && big.drop(i, j) == p[i] - *std::min_element(p.begin() + i, p.begin() + j); }
good
within(50, [&] { int x = 0; for (int i = 0; i < 19000; ++i) x += big.drop(i, 20000); if (x == 1) p.clear(); })
```
```cs starter
public class Drops(int[] prices)
{
    public int Drop(int i, int j) => 0;
}
```
```cs tests
var d = new Drops([7, 3, 9, 4, 8, 2, 6, 5]);
d.Drop(0, 1) == 0
d.Drop(0, 2) == 4
d.Drop(2, 5) == 5
d.Drop(2, 8) == 7
d.Drop(7, 8) == 0
d.Drop(0, 8) == 5
new Drops([5]).Drop(0, 1) == 0
int[] p = [.. Enumerable.Range(0, 5000).Select(i => (int)(i * 7919L % 1009))];
var big = new Drops(p);
bool good = true;
for (int i = 0; i < 5000; i += 977) { for (int j = i + 1; j <= 5000; j += 577) good &= big.Drop(i, j) == p[i] - p[i..j].Min(); }
good
Within(250, () => { for (int i = 0; i < 4500; i++) big.Drop(i, 5000); })
```

### Question
A range with 6 elements: which block length fits, and where do the two blocks begin?

### Logic
1. Build the rows as in the lesson. Row k holds the minimum of all blocks of length 2ᵏ.
2. For a range of length n, k is the largest number with 2ᵏ <= n.
3. One block begins at `i`, the other one ends at `j`, so it begins at `j - 2ᵏ`.

### Code
```py
class Drops:
    def __init__(self, prices):
        self.table = [prices]
        half = 1
        while 2 * half <= len(prices):
            last = self.table[-1]
            self.table.append([min(last[i], last[i + half]) for i in range(len(last) - half)])
            half *= 2

    def drop(self, i, j):
        k = (j - i).bit_length() - 1
        row = self.table[k]
        return self.table[0][i] - min(row[i], row[j - (1 << k)])
```
```cpp
#include <algorithm>
#include <bit>
#include <vector>

class Drops {
    std::vector<std::vector<int>> table;

public:
    explicit Drops(const std::vector<int>& prices) : table{prices} {
        for (size_t half = 1; 2 * half <= prices.size(); half *= 2) {
            const auto& last = table.back();
            std::vector<int> row(last.size() - half);
            for (size_t i = 0; i < row.size(); ++i) row[i] = std::min(last[i], last[i + half]);
            table.push_back(std::move(row));
        }
    }
    int drop(int i, int j) const {
        int k = std::bit_width(static_cast<unsigned>(j - i)) - 1;
        return table[0][i] - std::min(table[k][i], table[k][j - (1 << k)]);
    }
};
```
```cs
public class Drops
{
    private readonly List<int[]> table;

    public Drops(int[] prices)
    {
        table = [prices];
        for (int half = 1; 2 * half <= prices.Length; half *= 2)
        {
            int[] last = table[^1], row = new int[last.Length - half];
            for (int i = 0; i < row.Length; i++) row[i] = Math.Min(last[i], last[i + half]);
            table.Add(row);
        }
    }

    public int Drop(int i, int j)
    {
        int k = System.Numerics.BitOperations.Log2((uint)(j - i));
        return table[0][i] - Math.Min(table[k][i], table[k][j - (1 << k)]);
    }
}
```
The same table with `max` gives the highest price. Sums do not work this way: the two blocks overlap, and the elements in the middle would count twice.

## Which places does it touch
easy | 4 | fenwick tree
kind: trace
part: Sums that change

What does this print?

```py trace
n = 11
while n > 0:
    print(n, end=" ")
    n -= n & -n
print()
i = 5
while i < 17:
    print(i, end=" ")
    i += i & -i
```
```out
11 10 8
5 6 8 16
```

### Question
What is 11 in binary? Which bit disappears first?

### Logic
1. 11 is 1011. Remove the lowest 1 each time: 1010 = 10, 1000 = 8, 0.
2. 5 is 0101. Add the lowest 1 each time: 0110 = 6, 1000 = 8, 10000 = 16.

### Code
The first row is the way of a question, the second one the way of a change. Both meet exactly once if the changed element belongs to the asked part: here at 8, because element 5 is among the first 11.

## The live depth
medium | 10 | fenwick tree, order book
part: Sums that change

Price levels are numbered from 0 to `n - 1`. Write a class with `change(level, shares)`, which adds shares to a level (negative: takes away), and `between(a, b)`: all shares on the levels from a to b, both included.

```py starter
class Depth:
    def __init__(self, n):
        self.size = [0] * n

    def change(self, level, shares):
        self.size[level] += shares

    def between(self, a, b):
        return sum(self.size[a:b + 1])
```
```py tests
d = Depth(8)
for level, shares in [(0, 5), (3, 10), (7, 2), (3, -4)]: d.change(level, shares)
[d.between(0, 7), d.between(1, 3), d.between(4, 6), d.between(7, 7), d.between(0, 0)] == [13, 6, 0, 2, 5]
one = Depth(1)
one.change(0, 9)
one.between(0, 0) == 9
big = Depth(60000)
for i in range(60000): big.change(i, i % 7)
big.between(100, 59000) == sum(i % 7 for i in range(100, 59001))
within(0.5, lambda: [(big.change(i, 1), big.between(5, 59990)) for i in range(4000)])
```
```cpp starter
#include <vector>

class Depth {
    std::vector<long long> size;

public:
    explicit Depth(int n) : size(n, 0) {}
    void change(int level, int shares) { size[level] += shares; }
    long long between(int a, int b) const {
        long long sum = 0;
        for (int i = a; i <= b; ++i) sum += size[i];
        return sum;
    }
};
```
```cpp tests
Depth d(8);
d.change(0, 5); d.change(3, 10); d.change(7, 2); d.change(3, -4);
d.between(0, 7) == 13
d.between(1, 3) == 6
d.between(4, 6) == 0
d.between(7, 7) == 2
d.between(0, 0) == 5
Depth big(100000);
long long want = 0;
for (int i = 0; i < 100000; ++i) { big.change(i, i % 7); if (i >= 100 && i <= 99000) want += i % 7; }
big.between(100, 99000) == want
within(100, [&] { long long x = 0; for (int i = 0; i < 20000; ++i) { big.change(i, 1); x += big.between(5, 99990); } if (x == 1) big.change(0, 1); })
```
```cs starter
public class Depth(int n)
{
    private readonly long[] size = new long[n];

    public void Change(int level, int shares) => size[level] += shares;
    public long Between(int a, int b) => size[a..(b + 1)].Sum();
}
```
```cs tests
var d = new Depth(8);
d.Change(0, 5); d.Change(3, 10); d.Change(7, 2); d.Change(3, -4);
d.Between(0, 7) == 13L
d.Between(1, 3) == 6L
d.Between(4, 6) == 0L
d.Between(7, 7) == 2L
d.Between(0, 0) == 5L
var big = new Depth(50_000);
for (int i = 0; i < 50_000; i++) { big.Change(i, i % 7); }
big.Between(100, 49_000) == Enumerable.Range(100, 48_901).Sum(i => (long)(i % 7))
Within(300, () => { for (int i = 0; i < 5_000; i++) { big.Change(i, 1); big.Between(5, 49_990); } })
```

### Question
The tree gives the sum of the first n levels. How do you get the sum from a to b out of this?

### Logic
1. An array with n + 1 places. Level i has the place i + 1.
2. `change`: from place `level + 1` go up with `i += i & -i`, and add the shares at each place.
3. `first(n)`: from n go down with `n -= n & -n`, and add up.
4. `between(a, b)` = `first(b + 1) - first(a)`.

### Code
```py
class Depth:
    def __init__(self, n):
        self.t = [0] * (n + 1)

    def change(self, level, shares):
        i = level + 1
        while i < len(self.t):
            self.t[i] += shares
            i += i & -i

    def _first(self, n):
        total = 0
        while n > 0:
            total += self.t[n]
            n -= n & -n
        return total

    def between(self, a, b):
        return self._first(b + 1) - self._first(a)
```
```cpp
#include <vector>

class Depth {
    std::vector<long long> t;

    long long first(int n) const {
        long long sum = 0;
        for (; n > 0; n -= n & -n) sum += t[n];
        return sum;
    }

public:
    explicit Depth(int n) : t(n + 1, 0) {}
    void change(int level, int shares) {
        for (int i = level + 1; i < static_cast<int>(t.size()); i += i & -i) t[i] += shares;
    }
    long long between(int a, int b) const { return first(b + 1) - first(a); }
};
```
```cs
public class Depth(int n)
{
    private readonly long[] t = new long[n + 1];

    private long First(int n)
    {
        long sum = 0;
        for (; n > 0; n -= n & -n) sum += t[n];
        return sum;
    }

    public void Change(int level, int shares)
    {
        for (int i = level + 1; i < t.Length; i += i & -i) t[i] += shares;
    }

    public long Between(int a, int b) => First(b + 1) - First(a);
}
```
For two directions, for example strike and expiry, put one loop inside the other: a Fenwick tree of Fenwick trees, with O(log² n) per call.

## How deep does it go
hard | 13 | fenwick tree, order book
part: Sums that change

You are given a Fenwick tree `t` over the price levels, with `n` levels, where n is a power of two. A buy order over `shares` eats the levels from level 0 upwards. Write `last_level(t, shares)`: the number of the level on which the order is completely filled, or -1 if the book does not have enough shares. `shares` is at least 1. Do it in O(log n), without a binary search around `first`.

```py given
def build(sizes):
    t = [0] + list(sizes)
    for i in range(1, len(t)):
        if i + (i & -i) < len(t):
            t[i + (i & -i)] += t[i]
    return t
```
```py starter
def last_level(t, shares):
    return -1
```
```py tests
t = build([100, 0, 50, 30, 0, 0, 70, 10])
[last_level(t, s) for s in (1, 100, 101, 150, 151, 180, 181, 250, 251, 260)] == [0, 0, 2, 2, 3, 3, 6, 6, 7, 7]
last_level(t, 261) == -1
last_level(build([5]), 5) == 0
last_level(build([5]), 6) == -1
sizes = [(i * 31) % 17 for i in range(1024)]
big = build(sizes)
def slow(s): return next((i for i in range(1024) if sum(sizes[: i + 1]) >= s), -1)
all(last_level(big, s) == slow(s) for s in range(1, 8300, 463))
```
```cpp given
#include <vector>

std::vector<long long> build(const std::vector<int>& sizes) {
    std::vector<long long> t{0};
    t.insert(t.end(), sizes.begin(), sizes.end());
    for (size_t i = 1; i < t.size(); ++i)
        if (i + (i & -i) < t.size()) t[i + (i & -i)] += t[i];
    return t;
}
```
```cpp starter
int last_level(const std::vector<long long>& t, long long shares) {
    return -1;
}
```
```cpp tests
auto t = build({100, 0, 50, 30, 0, 0, 70, 10});
std::vector<int> found;
for (int s : {1, 100, 101, 150, 151, 180, 181, 250, 251, 260}) { found.push_back(last_level(t, s)); }
found == {0, 0, 2, 2, 3, 3, 6, 6, 7, 7}
last_level(t, 261) == -1
last_level(build({5}), 5) == 0
last_level(build({5}), 6) == -1
std::vector<int> sizes;
for (int i = 0; i < 1024; ++i) { sizes.push_back(i * 31 % 17); }
auto big = build(sizes);
auto slow = [&](long long s) { long long sum = 0; for (int i = 0; i < 1024; ++i) { sum += sizes[i]; if (sum >= s) return i; } return -1; };
bool good = true;
for (int s = 1; s < 8300; s += 463) { good = good && last_level(big, s) == slow(s); }
good
```
```cs given
long[] Build(int[] sizes)
{
    long[] t = [0, .. sizes.Select(s => (long)s)];
    for (int i = 1; i < t.Length; i++)
        if (i + (i & -i) < t.Length) t[i + (i & -i)] += t[i];
    return t;
}
```
```cs starter
int LastLevel(long[] t, long shares)
{
    return -1;
}
```
```cs tests
long[] t = Build([100, 0, 50, 30, 0, 0, 70, 10]);
new[] { 1, 100, 101, 150, 151, 180, 181, 250, 251, 260 }.Select(s => LastLevel(t, s)).ToArray() == [0, 0, 2, 2, 3, 3, 6, 6, 7, 7]
LastLevel(t, 261) == -1
LastLevel(Build([5]), 5) == 0
LastLevel(Build([5]), 6) == -1
int[] sizes = [.. Enumerable.Range(0, 1024).Select(i => i * 31 % 17)];
long[] big = Build(sizes);
int Slow(long s) { long sum = 0; for (int i = 0; i < 1024; i++) { sum += sizes[i]; if (sum >= s) return i; } return -1; }
Enumerable.Range(0, 18).All(k => LastLevel(big, 1 + 463 * k) == Slow(1 + 463 * k))
```

### Question
Place n holds the sum of all levels, place n / 2 the sum of the first half. If the order needs more than the first half has, what do you know?

### Logic
1. If `t[n]` is smaller than `shares`, the answer is -1.
2. `done` = levels that are eaten completely, at first 0. Try steps of n / 2, n / 4, down to 1.
3. If `t[done + step]` is smaller than what is still needed, all of these levels are eaten: subtract them, and `done += step`.
4. At the end, the next level is the one where the order is filled. Its number, counted from 0, is `done`.

### Code
```py
def last_level(t, shares):
    n = len(t) - 1
    if t[n] < shares:
        return -1
    done, step = 0, n // 2
    while step:
        if t[done + step] < shares:
            done += step
            shares -= t[done]
        step //= 2
    return done
```
```cpp
int last_level(const std::vector<long long>& t, long long shares) {
    int n = static_cast<int>(t.size()) - 1, done = 0;
    if (t[n] < shares) return -1;
    for (int step = n / 2; step > 0; step /= 2)
        if (t[done + step] < shares) {
            done += step;
            shares -= t[done];
        }
    return done;
}
```
```cs
int LastLevel(long[] t, long shares)
{
    int n = t.Length - 1, done = 0;
    if (t[n] < shares) return -1;
    for (int step = n / 2; step > 0; step /= 2)
        if (t[done + step] < shares)
        {
            done += step;
            shares -= t[done];
        }
    return done;
}
```
With a 1 for each seen value, the same walk finds the k-th smallest value, so also the median and every percentile of a live stream.

## Earlier and lower
medium | 10 | fenwick tree, counting
part: Count and rank

Write `ranks(prices)`: for each price, how many of the earlier prices were strictly lower. There can be 100,000 prices of any size.

```py starter
def ranks(prices):
    return [sum(q < p for q in prices[:i]) for i, p in enumerate(prices)]
```
```py tests
ranks([103, 101, 104, 101, 102]) == [0, 0, 2, 0, 2]
ranks([5, 5, 5]) == [0, 0, 0]
ranks([]) == []
ranks([-1, 0, 10**12]) == [0, 1, 2]
data = [(i * 7919) % 10007 for i in range(6000)]
within(0.8, lambda: ranks(data))
r = ranks(data)
all(r[i] == sum(q < data[i] for q in data[:i]) for i in range(0, 6000, 499))
```
```cpp starter
#include <vector>

std::vector<int> ranks(const std::vector<long long>& prices) {
    return std::vector<int>(prices.size(), 0);
}
```
```cpp tests
ranks({103, 101, 104, 101, 102}) == {0, 0, 2, 0, 2}
ranks({5, 5, 5}) == {0, 0, 0}
ranks({}).empty()
ranks({-1, 0, 1000000000000}) == {0, 1, 2}
std::vector<long long> data;
for (long long i = 0; i < 30000; ++i) { data.push_back(i * 7919 % 100003); }
within(150, [&] { ranks(data); })
auto r = ranks(data);
bool good = true;
for (int i = 0; i < 30000; i += 1999) { good = good && r[i] == std::count_if(data.begin(), data.begin() + i, [&](long long q) { return q < data[i]; }); }
good
```
```cs starter
int[] Ranks(long[] prices)
{
    return new int[prices.Length];
}
```
```cs tests
Ranks([103, 101, 104, 101, 102]) == [0, 0, 2, 0, 2]
Ranks([5, 5, 5]) == [0, 0, 0]
Ranks([]) == []
Ranks([-1, 0, 1_000_000_000_000]) == [0, 1, 2]
long[] data = [.. Enumerable.Range(0, 20_000).Select(i => i * 7919L % 100_003)];
Within(500, () => Ranks(data))
int[] r = Ranks(data);
Enumerable.Range(0, 10).All(k => r[k * 1999] == data.Take(k * 1999).Count(q => q < data[k * 1999]))
```

### Question
The prices can be huge. How do you make small places out of them without changing which one is larger?

### Logic
1. Sort the different prices. The place of a price in this list is its number.
2. A Fenwick tree with one place for each different price, all 0.
3. For each price: ask for the sum of all places before its own, then add 1 at its own place.

### Code
```py
def ranks(prices):
    place = {p: i for i, p in enumerate(sorted(set(prices)), 1)}
    tree, result = [0] * (len(place) + 1), []
    for p in prices:
        n, count = place[p] - 1, 0
        while n > 0:
            count += tree[n]
            n -= n & -n
        result.append(count)
        i = place[p]
        while i < len(tree):
            tree[i] += 1
            i += i & -i
    return result
```
```cpp
#include <algorithm>
#include <vector>

std::vector<int> ranks(const std::vector<long long>& prices) {
    std::vector<long long> sorted(prices);
    std::ranges::sort(sorted);
    sorted.erase(std::unique(sorted.begin(), sorted.end()), sorted.end());
    std::vector<int> tree(sorted.size() + 1, 0), result;
    for (long long p : prices) {
        int place = static_cast<int>(std::ranges::lower_bound(sorted, p) - sorted.begin()) + 1, count = 0;
        for (int n = place - 1; n > 0; n -= n & -n) count += tree[n];
        result.push_back(count);
        for (int i = place; i < static_cast<int>(tree.size()); i += i & -i) ++tree[i];
    }
    return result;
}
```
```cs
int[] Ranks(long[] prices)
{
    long[] sorted = [.. prices.Distinct().Order()];
    var tree = new int[sorted.Length + 1];
    var result = new int[prices.Length];
    for (int k = 0; k < prices.Length; k++)
    {
        int place = Array.BinarySearch(sorted, prices[k]) + 1;
        for (int n = place - 1; n > 0; n -= n & -n) result[k] += tree[n];
        for (int i = place; i < tree.Length; i += i & -i) tree[i]++;
    }
    return result;
}
```
Here all prices are known in advance. In a live stream you do not know them, but you know the tick size and a range, so the place is `(price - lowest) / tick`.

## The longest rise
hard | 11 | longest increasing subsequence
part: Count and rank

Write `longest_rise(prices)`: the length of the longest strictly rising sequence that you get by leaving out prices, without changing the order. In `[5, 1, 4, 2, 3, 9]` it is 4: 1, 2, 3, 9. There can be 100,000 prices.

```py starter
def longest_rise(prices):
    best = []
    for i, p in enumerate(prices):
        best.append(1 + max((best[j] for j in range(i) if prices[j] < p), default=0))
    return max(best, default=0)
```
```py tests
longest_rise([5, 1, 4, 2, 3, 9]) == 4
longest_rise([3, 2, 1]) == 1
longest_rise([2, 2, 2]) == 1
longest_rise([]) == 0
longest_rise([1, 2, 3]) == 3
longest_rise([10, 20, 11, 12, 13]) == 4
within(0.4, lambda: longest_rise([(i * 7919) % 10007 for i in range(5000)]))
longest_rise(list(range(4000))) == 4000
```
```cpp starter
#include <vector>

int longest_rise(const std::vector<int>& prices) {
    return 0;
}
```
```cpp tests
longest_rise({5, 1, 4, 2, 3, 9}) == 4
longest_rise({3, 2, 1}) == 1
longest_rise({2, 2, 2}) == 1
longest_rise({}) == 0
longest_rise({1, 2, 3}) == 3
longest_rise({10, 20, 11, 12, 13}) == 4
std::vector<int> all(50000);
std::iota(all.begin(), all.end(), 0);
within(100, [&] { longest_rise(all); })
longest_rise(all) == 50000
```
```cs starter
int LongestRise(int[] prices)
{
    return 0;
}
```
```cs tests
LongestRise([5, 1, 4, 2, 3, 9]) == 4
LongestRise([3, 2, 1]) == 1
LongestRise([2, 2, 2]) == 1
LongestRise([]) == 0
LongestRise([1, 2, 3]) == 3
LongestRise([10, 20, 11, 12, 13]) == 4
int[] all = [.. Enumerable.Range(0, 30_000)];
Within(300, () => LongestRise(all))
LongestRise(all) == 30_000
```

### Question
Two rising sequences both have length 3. One ends with 9, the other one with 4. Which one do you want to keep for the future?

### Logic
1. For each length, keep only the **smallest last price** with which a rising sequence of this length can end. This list `ends` is always sorted.
2. A new price: find the first place in `ends` with a value `>= price` by binary search.
3. If there is none, the price makes the longest sequence longer: append it.
4. Otherwise it replaces this value: the same length with a smaller end.
5. The length of the list is the answer.

### Code
```py
from bisect import bisect_left

def longest_rise(prices):
    ends = []
    for p in prices:
        i = bisect_left(ends, p)
        if i == len(ends):
            ends.append(p)
        else:
            ends[i] = p
    return len(ends)
```
```cpp
#include <algorithm>
#include <vector>

int longest_rise(const std::vector<int>& prices) {
    std::vector<int> ends;
    for (int p : prices) {
        auto it = std::ranges::lower_bound(ends, p);
        if (it == ends.end()) ends.push_back(p);
        else *it = p;
    }
    return static_cast<int>(ends.size());
}
```
```cs
int LongestRise(int[] prices)
{
    var ends = new List<int>();
    foreach (int p in prices)
    {
        int i = ends.BinarySearch(p);
        if (i < 0) i = ~i;
        if (i == ends.Count) ends.Add(p);
        else ends[i] = p;
    }
    return ends.Count;
}
```
`ends` itself is usually not one of the sequences, only its length is right. The other way to O(n log n): a Fenwick tree with a maximum in place of the sum, where place p holds the longest sequence that ends with price p.

## Which part changes
easy | 3 | segment tree
kind: number
part: Any combination, live
answer: 20
unit: blocks

A segment tree covers 1,048,576 elements (2 to the power of 20). One element changes. How many blocks above it have to be calculated again?

### Question
How often can you halve the place number until you are at block 1?

### Logic
1. Each step up halves the number of the block.
2. 2²⁰ elements need 20 steps.

### Code
```py
print((1_048_576).bit_length() - 1)
```
Each step reads two neighbours and writes one value. This is so little that a million changes per second are no problem.

## The best stretch, live
hard | 15 | segment tree
part: Any combination, live

The daily profits of a strategy are corrected all the time. Write a class with `set(day, profit)` and `best()`: the largest sum of a stretch of neighbouring days, with at least one day. `set` may take O(log n), `best` must be immediate.

```py starter
class BestStretch:
    def __init__(self, profits):
        self.p = list(profits)

    def set(self, day, profit):
        self.p[day] = profit

    def best(self):
        now = best = self.p[0]
        for x in self.p[1:]:
            now = max(x, now + x)
            best = max(best, now)
        return best
```
```py tests
s = BestStretch([1, -3, 4, -1, 2, -9, 3])
s.best() == 5
s.set(5, 1)
s.best() == 9
s.set(2, -20)
s.best() == 6
one = BestStretch([-4])
one.best() == -4
one.set(0, 3)
one.best() == 3
all_bad = BestStretch([-5, -2, -7])
all_bad.best() == -2
def slow(p): return max(sum(p[i:j]) for i in range(len(p)) for j in range(i + 1, len(p) + 1))
p = [(i * 37) % 19 - 9 for i in range(11)]
t = BestStretch(p)
for k in range(40): p[k * 7 % 11] = k * 13 % 17 - 8; t.set(k * 7 % 11, k * 13 % 17 - 8); assert t.best() == slow(p), p
big = BestStretch([(i * 37) % 19 - 9 for i in range(20000)])
within(0.6, lambda: [(big.set(i * 13, 5), big.best()) for i in range(1000)])
```
```cpp starter
#include <vector>

class BestStretch {
public:
    explicit BestStretch(const std::vector<int>& profits) {}
    void set(int day, int profit) {}
    int best() const { return 0; }
};
```
```cpp tests
BestStretch s({1, -3, 4, -1, 2, -9, 3});
s.best() == 5
s.set(5, 1);
s.best() == 9
s.set(2, -20);
s.best() == 6
BestStretch one({-4});
one.best() == -4
one.set(0, 3);
one.best() == 3
BestStretch({-5, -2, -7}).best() == -2
auto slow = [](const std::vector<int>& p) { int best = p[0]; for (size_t i = 0; i < p.size(); ++i) for (int sum = 0; int x : std::vector<int>(p.begin() + i, p.end())) { sum += x; best = std::max(best, sum); } return best; };
std::vector<int> p;
for (int i = 0; i < 11; ++i) { p.push_back(i * 37 % 19 - 9); }
BestStretch t(p);
bool good = true;
for (int k = 0; k < 40; ++k) { p[k * 7 % 11] = k * 13 % 17 - 8; t.set(k * 7 % 11, k * 13 % 17 - 8); good = good && t.best() == slow(p); }
good
BestStretch big(std::vector<int>(100000, 1));
within(100, [&] { for (int i = 0; i < 5000; ++i) { big.set(i * 13, -5); big.best(); } })
```
```cs starter
public class BestStretch(int[] profits)
{
    public void Set(int day, int profit) { }
    public int Best() => 0;
}
```
```cs tests
var s = new BestStretch([1, -3, 4, -1, 2, -9, 3]);
s.Best() == 5
s.Set(5, 1);
s.Best() == 9
s.Set(2, -20);
s.Best() == 6
var one = new BestStretch([-4]);
one.Best() == -4
one.Set(0, 3);
one.Best() == 3
new BestStretch([-5, -2, -7]).Best() == -2
int Slow(int[] q) { int best = q[0]; for (int i = 0; i < q.Length; i++) { int sum = 0; for (int j = i; j < q.Length; j++) { sum += q[j]; best = Math.Max(best, sum); } } return best; }
int[] p = [.. Enumerable.Range(0, 11).Select(i => i * 37 % 19 - 9)];
var t = new BestStretch(p);
bool good = true;
for (int k = 0; k < 40; k++) { p[k * 7 % 11] = k * 13 % 17 - 8; t.Set(k * 7 % 11, k * 13 % 17 - 8); good &= t.Best() == Slow(p); }
good
```

### Question
Two blocks stand next to each other, and you know the best stretch inside each of them. Which stretch are you missing, and what must a block tell you so that you can find it?

### Logic
1. The best stretch can lie across the border: the best **end** of the left block plus the best **beginning** of the right block.
2. So each block stores four numbers: sum, best beginning, best end, best stretch.
3. Combining a and b: sum = a.sum + b.sum. Beginning = the larger one of a.beginning and a.sum + b.beginning. End = the larger one of b.end and b.sum + a.end. Best = the largest of a.best, b.best and a.end + b.beginning.
4. A single day x is (x, x, x, x).
5. The order matters here, so use a tree with a real root: fill the number of places up to a power of two with blocks that change nothing, or build the tree recursively.

### Code
```py
def join(a, b):
    if a is None or b is None:
        return a or b
    return (a[0] + b[0], max(a[1], a[0] + b[1]), max(b[2], b[0] + a[2]), max(a[3], b[3], a[2] + b[1]))

class BestStretch:
    def __init__(self, profits):
        self.n = 1
        while self.n < len(profits):
            self.n *= 2
        self.t = [None] * (2 * self.n)
        for i, x in enumerate(profits):
            self.t[self.n + i] = (x, x, x, x)
        for i in range(self.n - 1, 0, -1):
            self.t[i] = join(self.t[2 * i], self.t[2 * i + 1])

    def set(self, day, profit):
        i = self.n + day
        self.t[i] = (profit,) * 4
        while i > 1:
            i //= 2
            self.t[i] = join(self.t[2 * i], self.t[2 * i + 1])

    def best(self):
        return self.t[1][3]
```
```cpp
#include <algorithm>
#include <bit>
#include <vector>

class BestStretch {
    static constexpr int low = -1'000'000'000;
    struct Block { int sum = 0, begin = low, end = low, best = low; };      // an empty block changes nothing
    size_t n;
    std::vector<Block> t;

    static Block join(const Block& a, const Block& b) {
        return {a.sum + b.sum, std::max(a.begin, a.sum + b.begin), std::max(b.end, b.sum + a.end),
                std::max({a.best, b.best, a.end + b.begin})};
    }

public:
    explicit BestStretch(const std::vector<int>& p) : n(std::bit_ceil(p.size())), t(2 * n) {
        for (size_t i = 0; i < p.size(); ++i) t[n + i] = {p[i], p[i], p[i], p[i]};
        for (size_t i = n - 1; i > 0; --i) t[i] = join(t[2 * i], t[2 * i + 1]);
    }
    void set(int day, int x) {
        size_t i = n + day;
        t[i] = {x, x, x, x};
        while (i > 1) {
            i /= 2;
            t[i] = join(t[2 * i], t[2 * i + 1]);
        }
    }
    int best() const { return t[1].best; }
};
```
```cs
public class BestStretch
{
    private const int Low = -1_000_000_000;
    private readonly int n;
    private readonly (int sum, int begin, int end, int best)[] t;

    public BestStretch(int[] p)
    {
        n = (int)System.Numerics.BitOperations.RoundUpToPowerOf2((uint)p.Length);
        t = new (int, int, int, int)[2 * n];
        Array.Fill(t, (0, Low, Low, Low));                      // an empty block changes nothing
        for (int i = 0; i < p.Length; i++) t[n + i] = (p[i], p[i], p[i], p[i]);
        for (int i = n - 1; i > 0; i--) t[i] = Join(t[2 * i], t[2 * i + 1]);
    }

    private static (int, int, int, int) Join((int sum, int begin, int end, int best) a, (int sum, int begin, int end, int best) b) =>
        (a.sum + b.sum, Math.Max(a.begin, a.sum + b.begin), Math.Max(b.end, b.sum + a.end),
         Math.Max(Math.Max(a.best, b.best), a.end + b.begin));

    public void Set(int day, int x)
    {
        int i = n + day;
        t[i] = (x, x, x, x);
        while (i > 1)
        {
            i /= 2;
            t[i] = Join(t[2 * i], t[2 * i + 1]);
        }
    }

    public int Best() => t[1].best;
}
```
"What must a block tell its parent?" is the only question in segment trees. The same four numbers let you calculate the result on many machines and join them at the end.
