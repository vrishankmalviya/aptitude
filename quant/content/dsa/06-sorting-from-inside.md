---
title: Sorting from the inside
about: Merge sort, quicksort, counting, and what your language really does
minutes: 30
---
You will nearly always call the ready sort. But interviewers ask how it works, and its ideas return everywhere: divide and combine, split around a value, count instead of compare. This module builds the three that matter and shows what each of them is used for.

| Word | In plain words |
|---|---|
| stable | Elements that count as equal keep their old order |
| in place | Works inside the array itself, without a second one |
| pivot | The value around which quicksort splits the data |

## Divide and merge

Two sorted halves are easy to combine: always take the smaller one of the two fronts. So cut the data in half, sort both halves the same way, and merge:

```py run
def merge_sort(a, depth=0):
    if len(a) <= 1:
        return a
    mid = len(a) // 2
    left = merge_sort(a[:mid], depth + 1)
    right = merge_sort(a[mid:], depth + 1)
    out, i, j = [], 0, 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            out.append(left[i]); i += 1
        else:
            out.append(right[j]); j += 1
    out += left[i:] + right[j:]
    print("  " * depth, left, right, "->", out)
    return out

merge_sort([5, 2, 9, 1])
```
```out
   [5] [2] -> [2, 5]
   [9] [1] -> [1, 9]
 [2, 5] [1, 9] -> [1, 2, 5, 9]
[1, 2, 5, 9]
```

- log₂(n) levels, on each level every element is moved once: O(n log n), always.
- `<=` makes it stable: with equal values the left one comes first, and it was first before.
- It needs a second array of the same size.
- It reads and writes from start to end. So it is the method for files that do not fit into memory: sort pieces, write them down, merge the files.

## Split around a value

Quicksort does the work before the division. Choose a pivot. Everything smaller goes to the left, everything larger to the right. Then the pivot is at its final place, and both sides are sorted separately. The splitting works inside the array:

```py run
def partition(a, lo, hi):
    pivot = a[hi]
    edge = lo                      # everything before edge is smaller than the pivot
    for i in range(lo, hi):
        if a[i] < pivot:
            a[i], a[edge] = a[edge], a[i]
            edge += 1
    a[edge], a[hi] = a[hi], a[edge]
    return edge

a = [7, 2, 9, 4, 1, 5]
p = partition(a, 0, 5)
print(a, "pivot at", p)
```
```out
[2, 4, 1, 5, 9, 7] pivot at 3
```

- On average O(n log n) and very fast, because it works in place on neighbours in memory.
- If the pivot is always the smallest or largest value, one side is empty and the cost becomes O(n²). With the last element as the pivot this happens for data that is **already sorted**. So choose the pivot at random, or the middle one of three.

## Only the element at place k

For the median or a percentile you do not need everything in order. After one split you know on which side the wanted place is, and you go on only there. This is **quickselect**: n + n/2 + n/4 + ... is less than 2n, so O(n) on average.

```py run
import random

def partition(a, lo, hi):
    r = random.randint(lo, hi)
    a[r], a[hi] = a[hi], a[r]
    edge = lo
    for i in range(lo, hi):
        if a[i] < a[hi]:
            a[i], a[edge] = a[edge], a[i]
            edge += 1
    a[edge], a[hi] = a[hi], a[edge]
    return edge

def kth(a, k):
    a = list(a)
    lo, hi = 0, len(a) - 1
    while True:
        p = partition(a, lo, hi)
        if p == k:
            return a[p]
        if p < k:
            lo = p + 1
        else:
            hi = p - 1

latency = [12, 7, 95, 8, 9, 11, 300, 10, 8]
print("median", kth(latency, 4), "sorted:", sorted(latency))
```
```out
median 10 sorted: [7, 8, 8, 9, 10, 11, 12, 95, 300]
```

C++ has it ready: `std::nth_element`. In Python, `numpy.partition` does the same. In C# you sort, or write it yourself.

## Count, do not compare

Sorting by comparing cannot be faster than O(n log n). If the values are whole numbers from a small range, you do not have to compare. Count how often each one appears:

```py run
sizes = [3, 1, 3, 0, 2, 3, 1]
count = [0] * 4
for s in sizes:
    count[s] += 1
print(count)
print([value for value, times in enumerate(count) for _ in range(times)])
```
```out
[1, 2, 1, 3]
[0, 1, 1, 2, 3, 3, 3]
```

O(n + number of possible values). **Radix sort** uses this for large numbers: sort by the last digit, then by the one before it, and so on, each time with a stable counting sort. Databases and analytics engines sort timestamps this way.

## What your language does

| | Method | Stable |
|---|---|---|
| Python `sorted`, `list.sort` | merge sort that uses stretches that are already sorted (Timsort) | yes |
| C++ `std::sort` | quicksort, changes to heapsort if it goes badly | no |
| C++ `std::stable_sort` | merge sort | yes |
| C# `Array.Sort`, `List.Sort` | quicksort, changes to heapsort if it goes badly | no |
| C# `OrderBy` (LINQ) | quicksort that also compares the old positions | yes |

Stable matters when you sort by one column and want to keep the order of another one: trades sorted by time, then by symbol, are still in the order of time within each symbol.

For several criteria, compare tuples: `key=lambda t: (t.symbol, -t.size)`. And a comparison must be strict: "a comes before b" has to be false for two equal elements. In C++, `<=` in the comparison function is undefined behaviour and can crash.

# Practice

## Which half is taken
easy | 3 | merge sort
kind: choice
part: Divide and merge

In the merge step, `left[i] <= right[j]` is changed to `left[i] < right[j]`. What changes?

```choices
- Nothing at all | The sorted values look the same, but equal elements now swap their order.
- The result is no longer sorted | Of two equal values, any can come first.
+ The sort is no longer stable | With equal values the right one is taken first, and it came later before.
- It becomes O(n²) | The number of steps stays the same.
```

### Question
Two trades have the same symbol. One is in the left half, one in the right half. Which one is taken first?

### Logic
1. With `<=`, an equal left one is taken first. The left half came first in the old order.
2. With `<`, the right one goes first.

### Code
You cannot see it with plain numbers. Test stability with pairs: sort by the first part, and look at the second.

## Sort the log from many machines
hard | 14 | merge sort, divide and conquer
part: Divide and merge

Each machine writes its own sorted list of timestamps. Write `merge_all(lists)`: one sorted list of everything. Do it like merge sort: merge two lists at a time in rounds, until one is left. Do not simply add one list after the other to the result, and do not use a ready sort.

```py starter
def merge_all(lists):
    result = []
    return result
```
```py tests
merge_all([[1, 5], [2, 3], [4]]) == [1, 2, 3, 4, 5]
merge_all([]) == []
merge_all([[], [7], []]) == [7]
merge_all([[1, 1], [1]]) == [1, 1, 1]
many = [[i, i + 5000] for i in range(5000)]
within(1.5, lambda: merge_all(many))
merge_all(many) == list(range(10000))
```
```cpp starter
#include <vector>

std::vector<int> merge_all(std::vector<std::vector<int>> lists) {
    return {};
}
```
```cpp tests
merge_all({{1, 5}, {2, 3}, {4}}) == {1, 2, 3, 4, 5}
merge_all({}).empty()
merge_all({{}, {7}, {}}) == {7}
merge_all({{1, 1}, {1}}) == {1, 1, 1}
std::vector<std::vector<int>> many;
for (int i = 0; i < 5000; ++i) { many.push_back({i, i + 5000}); }
within(200, [&] { merge_all(many); })
auto r = merge_all(many);
r.size() == 10000u
std::ranges::is_sorted(r)
```
```cs starter
List<int> MergeAll(List<List<int>> lists)
{
    return [];
}
```
```cs tests
MergeAll([[1, 5], [2, 3], [4]]) == [1, 2, 3, 4, 5]
MergeAll([]) == []
MergeAll([[], [7], []]) == [7]
MergeAll([[1, 1], [1]]) == [1, 1, 1]
List<List<int>> many = [.. Enumerable.Range(0, 5000).Select(i => new List<int> { i, i + 5000 })];
Within(600, () => MergeAll(many))
MergeAll(many) == [.. Enumerable.Range(0, 10000)]
```

### Question
If you add the lists one by one to a growing result, how often is the first element copied? How often if you merge in pairs?

### Logic
1. A helper merges two sorted lists.
2. One round: merge list 0 with 1, 2 with 3, and so on. A list without a partner goes on unchanged.
3. Repeat until at most one list is left. Each round halves the number of lists, so an element is copied log₂(k) times, not k times.
4. No lists at all: return an empty list.

### Code
```py
def merge_all(lists):
    def merge(a, b):
        out, i, j = [], 0, 0
        while i < len(a) and j < len(b):
            if a[i] <= b[j]:
                out.append(a[i])
                i += 1
            else:
                out.append(b[j])
                j += 1
        return out + a[i:] + b[j:]

    while len(lists) > 1:
        pairs = [merge(lists[i], lists[i + 1]) for i in range(0, len(lists) - 1, 2)]
        lists = pairs + lists[len(pairs) * 2:]
    return lists[0] if lists else []
```
```cpp
#include <algorithm>
#include <iterator>
#include <vector>

std::vector<int> merge_all(std::vector<std::vector<int>> lists) {
    while (lists.size() > 1) {
        std::vector<std::vector<int>> next;
        for (size_t i = 0; i < lists.size(); i += 2) {
            if (i + 1 == lists.size()) {
                next.push_back(std::move(lists[i]));
                continue;
            }
            std::vector<int> out;
            out.reserve(lists[i].size() + lists[i + 1].size());
            std::ranges::merge(lists[i], lists[i + 1], std::back_inserter(out));
            next.push_back(std::move(out));
        }
        lists = std::move(next);
    }
    return lists.empty() ? std::vector<int>{} : lists[0];
}
```
```cs
List<int> MergeAll(List<List<int>> lists)
{
    static List<int> Merge(List<int> a, List<int> b)
    {
        var result = new List<int>(a.Count + b.Count);
        int i = 0, j = 0;
        while (i < a.Count || j < b.Count)
            result.Add(j == b.Count || (i < a.Count && a[i] <= b[j]) ? a[i++] : b[j++]);
        return result;
    }

    while (lists.Count > 1)
    {
        var next = new List<List<int>>();
        for (int i = 0; i < lists.Count; i += 2)
            next.Add(i + 1 < lists.Count ? Merge(lists[i], lists[i + 1]) : lists[i]);
        lists = next;
    }
    return lists.Count == 0 ? [] : lists[0];
}
```
With n elements in k lists this is O(n log k). A heap with the front of each list has the same cost and can start to give results before everything is read.

## Three colours
medium | 9 | quicksort, partition
part: Split around a value

`sides` contains only -1 (sell), 0 (cancelled) and 1 (buy). Write `arrange(sides)`: sort it **in place**, in one single pass, without counting and without a ready sort. This is the split step of quicksort for data with many equal values.

```py starter
def arrange(sides):
    pass
```
```py tests
a = [1, 0, -1, 1, -1, 0, 0]
_ = arrange(a)
a == [-1, -1, 0, 0, 0, 1, 1]
b = [1, 1, -1]
_ = arrange(b)
b == [-1, 1, 1]
c = [0]
_ = arrange(c)
c == [0]
d = []
_ = arrange(d)
d == []
e = [1, -1, 0] * 20000
within(0.5, lambda: arrange(e))
e == [-1] * 20000 + [0] * 20000 + [1] * 20000
```
```cpp starter
#include <vector>

void arrange(std::vector<int>& sides) {
}
```
```cpp tests
std::vector<int> a{1, 0, -1, 1, -1, 0, 0};
arrange(a);
a == {-1, -1, 0, 0, 0, 1, 1}
std::vector<int> b{1, 1, -1};
arrange(b);
b == {-1, 1, 1}
std::vector<int> c{0};
arrange(c);
c == {0}
std::vector<int> d;
arrange(d);
d.empty()
```
```cs starter
void Arrange(int[] sides)
{
}
```
```cs tests
int[] a = [1, 0, -1, 1, -1, 0, 0];
Arrange(a);
a == [-1, -1, 0, 0, 0, 1, 1]
int[] b = [1, 1, -1];
Arrange(b);
b == [-1, 1, 1]
int[] c = [0];
Arrange(c);
c == [0]
int[] d = [];
Arrange(d);
d == []
```

### Question
Imagine three finished areas: -1 at the left, 1 at the right, 0 between them. Where is the part that you have not looked at yet?

### Logic
1. `low` is the next place for a -1, `high` the next place for a 1, `i` the element you look at.
2. A -1: swap with `low`, both `low` and `i` move on.
3. A 1: swap with `high`, `high` moves back. `i` stays, because the element that came from there is still unknown.
4. A 0: `i` moves on. Stop when `i` is past `high`.

### Code
```py
def arrange(sides):
    low, i, high = 0, 0, len(sides) - 1
    while i <= high:
        if sides[i] < 0:
            sides[i], sides[low] = sides[low], sides[i]
            low += 1
            i += 1
        elif sides[i] > 0:
            sides[i], sides[high] = sides[high], sides[i]
            high -= 1
        else:
            i += 1
```
```cpp
#include <utility>
#include <vector>

void arrange(std::vector<int>& sides) {
    int low = 0, i = 0, high = static_cast<int>(sides.size()) - 1;
    while (i <= high) {
        if (sides[i] < 0) std::swap(sides[i++], sides[low++]);
        else if (sides[i] > 0) std::swap(sides[i], sides[high--]);
        else ++i;
    }
}
```
```cs
void Arrange(int[] sides)
{
    int low = 0, i = 0, high = sides.Length - 1;
    while (i <= high)
    {
        if (sides[i] < 0)
        {
            (sides[i], sides[low]) = (sides[low], sides[i]);
            i++;
            low++;
        }
        else if (sides[i] > 0)
        {
            (sides[i], sides[high]) = (sides[high], sides[i]);
            high--;
        }
        else i++;
    }
}
```
This is known as the Dutch national flag problem. A quicksort that splits into smaller, equal and larger stays fast when many values are the same.

## When quicksort is slow
medium | 4 | quicksort
kind: choice
part: Split around a value

A quicksort takes the **last** element as the pivot. It sorts a million random numbers in a moment. For a list of timestamps it takes for ever or the stack overflows. Why?

```choices
- Timestamps are larger than other numbers | The size of the numbers does not matter for the comparison.
- There are too many equal values | It would be a problem as well, but timestamps differ.
+ The timestamps are sorted already | The last one is the largest. One side is empty each time, and only one element is finished per round.
- Quicksort cannot sort in rising order | It does nothing else.
```

### Question
Where does the pivot end up when the data is in order already? How many elements are left for the next round?

### Logic
1. All others are smaller, so the left side has n - 1 elements.
2. n rounds with n, n - 1, n - 2 ... steps: O(n²), and n calls inside each other.

### Code
Sorted data is not a rare accident, it is the normal case on a trading desk. A random pivot solves it: then no fixed input is bad.

## The latency that 99 of 100 stay below
medium | 10 | quickselect
part: Only the element at place k

Write `smallest(a, k)`: the value that would be at place `k` (starting with 0) if the list were sorted. Do not sort. On average it should take O(n), also for data that is sorted already. The list may be changed.

```py starter
def smallest(a, k):
    return a[k]
```
```py tests
smallest([12, 7, 95, 8, 9], 0) == 7
smallest([12, 7, 95, 8, 9], 2) == 9
smallest([12, 7, 95, 8, 9], 4) == 95
smallest([3, 3, 3], 1) == 3
smallest([5], 0) == 5
smallest(list(range(100000, 0, -1)), 99000) == 99001
within(1.5, lambda: smallest(list(range(100000)), 50000))
```
```cpp starter
#include <vector>

int smallest(std::vector<int>& a, int k) {
    return a[k];
}
```
```cpp tests
std::vector<int> a{12, 7, 95, 8, 9}, b = a, c = a, d{3, 3, 3}, e{5};
smallest(a, 0) == 7
smallest(b, 2) == 9
smallest(c, 4) == 95
smallest(d, 1) == 3
smallest(e, 0) == 5
std::vector<int> f(100000);
std::iota(f.rbegin(), f.rend(), 1);
within(200, [&] { smallest(f, 99000); })
smallest(f, 99000) == 99001
```
```cs starter
int Smallest(int[] a, int k)
{
    return a[k];
}
```
```cs tests
Smallest([12, 7, 95, 8, 9], 0) == 7
Smallest([12, 7, 95, 8, 9], 2) == 9
Smallest([12, 7, 95, 8, 9], 4) == 95
Smallest([3, 3, 3], 1) == 3
Smallest([5], 0) == 5
int[] f = [.. Enumerable.Range(1, 100_000)];
Within(500, () => Smallest(f, 99_000))
Smallest(f, 99_000) == 99_001
```

### Question
After a split you know the final place of the pivot. In which of the two parts do you go on?

### Logic
1. Choose a random pivot and split the current part around it.
2. If the pivot lands at `k`, this is the answer.
3. If it lands before `k`, go on with the right part, otherwise with the left part. The other part is never touched again.

### Code
```py
import random

def smallest(a, k):
    lo, hi = 0, len(a) - 1
    while True:
        r = random.randint(lo, hi)
        a[r], a[hi] = a[hi], a[r]
        edge = lo
        for i in range(lo, hi):
            if a[i] < a[hi]:
                a[i], a[edge] = a[edge], a[i]
                edge += 1
        a[edge], a[hi] = a[hi], a[edge]
        if edge == k:
            return a[k]
        if edge < k:
            lo = edge + 1
        else:
            hi = edge - 1
```
```cpp
#include <random>
#include <utility>
#include <vector>

int smallest(std::vector<int>& a, int k) {
    static std::mt19937 rng(7);
    int lo = 0, hi = static_cast<int>(a.size()) - 1;
    while (true) {
        std::swap(a[std::uniform_int_distribution<int>(lo, hi)(rng)], a[hi]);
        int edge = lo;
        for (int i = lo; i < hi; ++i)
            if (a[i] < a[hi]) std::swap(a[i], a[edge++]);
        std::swap(a[edge], a[hi]);
        if (edge == k) return a[k];
        if (edge < k) lo = edge + 1;
        else hi = edge - 1;
    }
}
```
```cs
int Smallest(int[] a, int k)
{
    int lo = 0, hi = a.Length - 1;
    while (true)
    {
        int r = Random.Shared.Next(lo, hi + 1);
        (a[r], a[hi]) = (a[hi], a[r]);
        int edge = lo;
        for (int i = lo; i < hi; i++)
            if (a[i] < a[hi])
            {
                (a[i], a[edge]) = (a[edge], a[i]);
                edge++;
            }
        (a[edge], a[hi]) = (a[hi], a[edge]);
        if (edge == k) return a[k];
        if (edge < k) lo = edge + 1;
        else hi = edge - 1;
    }
}
```
In C++ you would write `std::nth_element(a.begin(), a.begin() + k, a.end())`. If an interviewer asks for the median "without sorting", this is the answer.

## Sort or select
easy | 4 | quickselect
kind: match
part: Only the element at place k
labels: sort everything | select place k | keep the best k in a heap

n is large. What is the cheapest way?

```pairs
The median of a list that is in memory, asked once => select place k | O(n) on average.
Fifty different percentiles of the same list => sort everything | Sort once, then each percentile is one access.
The ten largest trades of a stream that does not fit into memory => keep the best k in a heap | Only ten elements are stored.
A report with all trades from large to small => sort everything | Every place is needed.
```

### Question
Do you need one place, many places, or the best few of a stream?

### Logic
1. One place, all data in memory: select.
2. Many places: sorting pays off.
3. A stream: only a small heap fits.

### Code
The heap comes in one of the next modules.

## Sort a million sizes
easy | 8 | counting sort
part: Count, do not compare

Order sizes are whole numbers from 1 to 1000. Write `sort_sizes(sizes)`: a new sorted list, without comparing two sizes with each other and without a ready sort.

```py starter
def sort_sizes(sizes):
    return list(sizes)
```
```py tests
sort_sizes([5, 1000, 1, 5]) == [1, 5, 5, 1000]
sort_sizes([]) == []
sort_sizes([2]) == [2]
many = [(i * 37) % 1000 + 1 for i in range(200000)]
sort_sizes(many) == sorted(many)
within(0.6, lambda: sort_sizes(many))
```
```cpp starter
#include <vector>

std::vector<int> sort_sizes(const std::vector<int>& sizes) {
    return sizes;
}
```
```cpp tests
sort_sizes({5, 1000, 1, 5}) == {1, 5, 5, 1000}
sort_sizes({}).empty()
sort_sizes({2}) == {2}
std::vector<int> many;
for (int i = 0; i < 200000; ++i) { many.push_back(i * 37 % 1000 + 1); }
auto r = sort_sizes(many);
r.size() == many.size()
std::ranges::is_sorted(r)
```
```cs starter
int[] SortSizes(int[] sizes)
{
    return [.. sizes];
}
```
```cs tests
SortSizes([5, 1000, 1, 5]) == [1, 5, 5, 1000]
SortSizes([]) == []
SortSizes([2]) == [2]
int[] many = [.. Enumerable.Range(0, 200_000).Select(i => i * 37 % 1000 + 1)];
SortSizes(many) == [.. many.Order()]
```

### Question
If you know that 5 appears twice and 1000 once, do you still need the original list?

### Logic
1. An array with one counter for each possible size, 1001 places.
2. One pass over the sizes: raise the counter.
3. Go through the counters from small to large and write each size as often as it was counted.

### Code
```py
def sort_sizes(sizes):
    count = [0] * 1001
    for s in sizes:
        count[s] += 1
    result = []
    for size, times in enumerate(count):
        result += [size] * times
    return result
```
```cpp
#include <vector>

std::vector<int> sort_sizes(const std::vector<int>& sizes) {
    std::vector<int> count(1001, 0), result;
    for (int s : sizes) ++count[s];
    result.reserve(sizes.size());
    for (int s = 0; s <= 1000; ++s) result.insert(result.end(), count[s], s);
    return result;
}
```
```cs
int[] SortSizes(int[] sizes)
{
    var count = new int[1001];
    foreach (int s in sizes) count[s]++;
    var result = new int[sizes.Length];
    int at = 0;
    for (int s = 0; s <= 1000; s++)
        for (int k = 0; k < count[s]; k++) result[at++] = s;
    return result;
}
```
The same counters give the median and every percentile without writing the list down. Latencies are measured this way in production.

## May I count here
medium | 4 | counting sort
kind: choice
part: Count, do not compare

Which data is a good case for sorting by counting?

```choices
+ 50 million trades by the exchange code, a number from 1 to 40 | 40 counters, and one pass.
- 1,000 prices as floating point numbers | There are far too many possible values, and they are not places in an array.
- 5,000 order ids between 1 and 10 to the power of 18 | The array of counters would need a million million million places.
- 200 company names | Texts have no small range of values. For 200 of them, any sort is fast.
```

### Question
How many different values are possible, compared with the number of elements?

### Logic
1. The cost is O(n + number of possible values).
2. It pays off if the range is not much larger than n.

### Code
To sort whole trades and not only the codes, turn the counters into running totals. Then each counter says at which place the trades with this code begin.

## Two sorts in a row
easy | 5 | stable sort
kind: trace
part: What your language does

What does this print?

```py trace
trades = [("MSFT", 30), ("AAPL", 10), ("MSFT", 20), ("AAPL", 40)]
trades.sort(key=lambda t: t[1])
trades.sort(key=lambda t: t[0])
for t in trades:
    print(t[0], t[1])
```
```out
AAPL 10
AAPL 40
MSFT 20
MSFT 30
```

### Question
In which order are the two AAPL trades before the second sort? Does the second sort change this?

### Logic
1. After the first sort: 10, 20, 30, 40.
2. The second one sorts by name. For equal names it keeps the order, because Python's sort is stable.

### Code
So sort by the least important criterion first and by the most important one last. In C++ this only works with `std::stable_sort`, in C# only with `OrderBy`.

## The comparison that crashes
medium | 8 | comparators
part: What your language does

Write `ranking(rows)`: each row is `(name, score, trades)`. Order: higher score first. With equal score, more trades first. With equal trades, the name from A to Z. Return the names.

```py starter
def ranking(rows):
    return [name for name, score, trades in sorted(rows)]
```
```py tests
ranking([("trend", 5, 10), ("mean", 7, 3), ("carry", 5, 12)]) == ["mean", "carry", "trend"]
ranking([("b", 1, 1), ("a", 1, 1), ("c", 1, 2)]) == ["c", "a", "b"]
ranking([]) == []
```
```cpp starter
#include <algorithm>
#include <string>
#include <vector>

struct Row { std::string name; int score, trades; };

std::vector<std::string> ranking(std::vector<Row> rows) {
    std::sort(rows.begin(), rows.end(), [](const Row& a, const Row& b) { return a.name < b.name; });
    std::vector<std::string> names;
    for (const Row& r : rows) names.push_back(r.name);
    return names;
}
```
```cpp tests
ranking({{"trend", 5, 10}, {"mean", 7, 3}, {"carry", 5, 12}}) == {"mean", "carry", "trend"}
ranking({{"b", 1, 1}, {"a", 1, 1}, {"c", 1, 2}}) == {"c", "a", "b"}
ranking({}).empty()
std::vector<Row> same(100, Row{"x", 1, 1});
ranking(same).size() == 100u
```
```cs starter
List<string> Ranking(List<(string name, int score, int trades)> rows)
{
    return [.. rows.Select(r => r.name).Order()];
}
```
```cs tests
Ranking([("trend", 5, 10), ("mean", 7, 3), ("carry", 5, 12)]) == ["mean", "carry", "trend"]
Ranking([("b", 1, 1), ("a", 1, 1), ("c", 1, 2)]) == ["c", "a", "b"]
Ranking([]) == []
```

### Question
Which criterion decides first? How do you turn "higher first" into something that is sorted from small to large?

### Logic
1. Compare the scores. Only if they are equal, compare the trades. Only if these are equal, the names.
2. For "higher first", use the negative number, or swap the two sides.
3. For two equal rows the comparison must say "no, a does not come before b".

### Code
```py
def ranking(rows):
    ordered = sorted(rows, key=lambda r: (-r[1], -r[2], r[0]))
    return [name for name, score, trades in ordered]
```
```cpp
#include <algorithm>
#include <string>
#include <tuple>
#include <vector>

struct Row { std::string name; int score, trades; };

std::vector<std::string> ranking(std::vector<Row> rows) {
    std::sort(rows.begin(), rows.end(), [](const Row& a, const Row& b) {
        return std::tie(b.score, b.trades, a.name) < std::tie(a.score, a.trades, b.name);
    });
    std::vector<std::string> names;
    for (const Row& r : rows) names.push_back(r.name);
    return names;
}
```
```cs
List<string> Ranking(List<(string name, int score, int trades)> rows)
{
    return [.. rows.OrderByDescending(r => r.score)
                   .ThenByDescending(r => r.trades)
                   .ThenBy(r => r.name, StringComparer.Ordinal)
                   .Select(r => r.name)];
}
```
In the C++ version `a` and `b` are swapped for "higher first". A hand-written `if (a.score >= b.score) return true;` is the classic crash: for equal rows, both "a before b" and "b before a" are true.
