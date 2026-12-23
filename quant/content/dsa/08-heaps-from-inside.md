---
title: Heaps from the inside
about: The next event, the best price, and how to change a priority
minutes: 25
---
"What comes next?" is the central question in a simulator, a scheduler and an order book. A heap always has the answer on top and stays cheap while elements come and go. You have used `heapq` and `priority_queue` already. Here you build one, so that you can also do what the ready ones cannot: change an element inside.

| Word | In plain words |
|---|---|
| min-heap | The smallest element is on top |
| max-heap | The largest element is on top |
| priority queue | What a heap is used for: you put anything in, and the most important comes out |

## A tree in an array

A heap has only one rule: **each parent is at most as large as its children**. So the smallest is at the top. Between left and right there is no rule at all. The tree is stored in an array without any pointers, level by level:

```py run
heap = [1, 4, 2, 9, 5, 7, 3]

for i in range(3):
    print("parent", heap[i], "children", heap[2 * i + 1], heap[2 * i + 2])
print("parent of place 6 is place", (6 - 1) // 2)
print(all(heap[(i - 1) // 2] <= heap[i] for i in range(1, len(heap))))
```
```out
parent 1 children 4 2
parent 4 children 9 5
parent 2 children 7 3
parent of place 6 is place 2
True
```

- The children of place `i` are at `2 * i + 1` and `2 * i + 2`. The parent is at `(i - 1) // 2`.
- A million elements make only 20 levels.
- A sorted array is a heap as well, but a heap is usually not sorted. This is why it is cheaper.

## Up and down

**Push**: put the new element at the end and let it go up as long as it is smaller than its parent. **Pop**: take the top away, put the last element there and let it go down, always to the smaller child.

```py run
def up(heap, i):
    while i > 0 and heap[i] < heap[(i - 1) // 2]:
        parent = (i - 1) // 2
        heap[i], heap[parent] = heap[parent], heap[i]
        i = parent

heap = [2, 4, 3, 9, 5]
heap.append(1)
print(heap)
up(heap, len(heap) - 1)
print(heap)
```
```out
[2, 4, 3, 9, 5, 1]
[1, 4, 2, 9, 5, 3]
```

Both ways are at most as long as the tree is high: O(log n). Looking at the top costs O(1).

To make a heap out of a whole array, let the elements go down, starting from the last parent. Half of all elements are at the bottom and do nothing, a quarter can move one level, an eighth two levels. Together this is O(n), cheaper than n times push. Python: `heapq.heapify`, C++: `std::make_heap`.

## The ready ones

| | On top | Push, pop, look |
|---|---|---|
| Python `heapq` | the smallest | `heappush(h, x)`, `heappop(h)`, `h[0]` |
| C++ `std::priority_queue<T>` | the **largest** | `push`, `pop`, `top`. Smallest on top: `priority_queue<T, vector<T>, greater<T>>` |
| C# `PriorityQueue<TElement, TPriority>` | the smallest priority | `Enqueue(x, p)`, `Dequeue()`, `Peek()` |

For the largest in Python, push the negative number. When two priorities are equal, no order is guaranteed in C#. If the order of arrival matters, use the pair (priority, running number).

## Events in the right order

A simulator does not go through every microsecond. It jumps from event to event. All events that are known lie in a heap, sorted by time, and each event may create new ones:

```py run
import heapq

events = [(0, 1, "quote"), (5, 2, "quote")]
number = 3
while events:
    time, _, what = heapq.heappop(events)
    print(time, what)
    if what == "quote":
        heapq.heappush(events, (time + 3, number, "our order arrives"))
        number += 1
    elif what == "our order arrives":
        heapq.heappush(events, (time + 4, number, "answer"))
        number += 1
```
```out
0 quote
3 our order arrives
5 quote
7 answer
8 our order arrives
12 answer
```

The running number in the middle decides when two events have the same time: the one that was planned first comes first. Without it the result of a backtest could depend on the names of the events.

## Changing something inside

An order is cancelled. It is somewhere in the heap, not on top. Two ways:

1. **Lazy deletion**: leave it there and note that it is dead. When it reaches the top, throw it away. Easy, works with every ready heap, and needs more memory.
2. **An indexed heap**: a second table says at which place each element is. After each swap, both places are updated. Then an element can be changed and sent up or down: O(log n).

```py run
import heapq

heap, live = [], {}

def add(id, price):
    live[id] = price
    heapq.heappush(heap, (price, id))

def best():
    while heap and live.get(heap[0][1]) != heap[0][0]:
        heapq.heappop(heap)          # dead or changed: throw it away
    return heap[0] if heap else None

add("A", 101); add("B", 100); add("C", 102)
print(best())
del live["B"]
print(best())
add("A", 103)
print(best(), "entries in the heap:", len(heap))
```
```out
(100, 'B')
(101, 'A')
(102, 'C') entries in the heap: 2
```

Each entry is pushed once and thrown away once, so everything stays O(log n) on average.

# Practice

## Family tree
easy | 3 | heaps
kind: number
part: A tree in an array
answer: 49
unit:

A heap lies in an array that starts at place 0. One element is at place 100. At which place is its parent?

### Question
The children of place i are at 2i + 1 and 2i + 2. Which i gives 100?

### Logic
1. 2i + 2 = 100, so i = 49.
2. The formula: (100 - 1) // 2 = 49.

### Code
```py
print((100 - 1) // 2)
```
If the array starts at place 1, as in many books, the formulas are 2i, 2i + 1 and i // 2.

## Is this a heap
easy | 6 | heaps
part: A tree in an array

Write `broken_at(heap)`: the first place whose element is smaller than its parent, or -1 if the array is a correct min-heap.

```py starter
def broken_at(heap):
    return -1
```
```py tests
broken_at([1, 4, 2, 9, 5, 7, 3]) == -1
broken_at([1, 4, 2, 3, 5, 7, 3]) == 3
broken_at([5, 1]) == 1
broken_at([5, 6, 1]) == 2
broken_at([2, 2, 2]) == -1
broken_at([]) == -1
broken_at([9]) == -1
```
```cpp starter
#include <vector>

int broken_at(const std::vector<int>& heap) {
    return -1;
}
```
```cpp tests
broken_at({1, 4, 2, 9, 5, 7, 3}) == -1
broken_at({1, 4, 2, 3, 5, 7, 3}) == 3
broken_at({5, 1}) == 1
broken_at({5, 6, 1}) == 2
broken_at({2, 2, 2}) == -1
broken_at({}) == -1
broken_at({9}) == -1
```
```cs starter
int BrokenAt(int[] heap)
{
    return -1;
}
```
```cs tests
BrokenAt([1, 4, 2, 9, 5, 7, 3]) == -1
BrokenAt([1, 4, 2, 3, 5, 7, 3]) == 3
BrokenAt([5, 1]) == 1
BrokenAt([5, 6, 1]) == 2
BrokenAt([2, 2, 2]) == -1
BrokenAt([]) == -1
BrokenAt([9]) == -1
```

### Question
Is it easier to compare each parent with two children, or each child with its one parent?

### Logic
1. Go through all places from 1 on. Place 0 has no parent.
2. Compare with the element at `(i - 1) // 2`.
3. The first one that is smaller is the answer.

### Code
```py
def broken_at(heap):
    for i in range(1, len(heap)):
        if heap[i] < heap[(i - 1) // 2]:
            return i
    return -1
```
```cpp
#include <vector>

int broken_at(const std::vector<int>& heap) {
    for (size_t i = 1; i < heap.size(); ++i)
        if (heap[i] < heap[(i - 1) / 2]) return static_cast<int>(i);
    return -1;
}
```
```cs
int BrokenAt(int[] heap)
{
    for (int i = 1; i < heap.Length; i++)
        if (heap[i] < heap[(i - 1) / 2]) return i;
    return -1;
}
```
A check like this belongs into the tests of every structure you build: after each step, is the rule still true?

## Push and pop by hand
hard | 13 | heaps
part: Up and down

Build a min-heap of whole numbers without a ready one: `push(x)`, `pop()` (returns the smallest and removes it), `size()`. `pop` is only called if there is something in it.

```py starter
class Heap:
    def __init__(self):
        self.a = []

    def push(self, x):
        self.a.append(x)

    def pop(self):
        return self.a.pop()

    def size(self):
        return len(self.a)
```
```py tests
h = Heap()
for x in [5, 3, 8, 1, 9, 2]: h.push(x)
h.size() == 6
[h.pop(), h.pop()] == [1, 2]
h.push(0)
[h.pop() for _ in range(5)] == [0, 3, 5, 8, 9]
h.size() == 0
big = Heap()
data = [(i * 7919) % 20011 for i in range(20000)]
for x in data: big.push(x)
[big.pop() for _ in data] == sorted(data)
from itertools import product
def drain(p): q = Heap(); [q.push(x) for x in p]; return [q.pop() for _ in p]
all(drain(p) == sorted(p) for p in product(range(5), repeat=5))  # every order of five numbers
heap = Heap()
for x in range(15000, 0, -1): heap.push(x)
within(0.8, lambda: [heap.pop() for _ in range(15000)])
```
```cpp starter
#include <vector>

class Heap {
    std::vector<int> a;

public:
    void push(int x) { a.push_back(x); }
    int pop() {
        int x = a.back();
        a.pop_back();
        return x;
    }
    int size() const { return static_cast<int>(a.size()); }
};
```
```cpp tests
Heap h;
for (int x : {5, 3, 8, 1, 9, 2}) { h.push(x); }
h.size() == 6
h.pop() == 1
h.pop() == 2
h.push(0);
h.pop() == 0
h.pop() == 3
h.pop() == 5
h.pop() == 8
h.pop() == 9
h.size() == 0
Heap big;
std::vector<int> in, out;
for (int i = 0; i < 20000; ++i) { in.push_back(static_cast<int>(i * 7919LL % 20011)); big.push(in.back()); }
within(100, [&] { while (big.size()) out.push_back(big.pop()); })
std::ranges::sort(in);
in == out
bool all = true;
for (int n = 0; n < 3125; ++n) { Heap q; std::vector<int> p{n % 5, n / 5 % 5, n / 25 % 5, n / 125 % 5, n / 625}; for (int x : p) q.push(x); std::ranges::sort(p); for (int x : p) all = all && q.pop() == x; }
all  // every order of five numbers
```
```cs starter
public class Heap
{
    private readonly List<int> a = [];

    public void Push(int x) => a.Add(x);

    public int Pop()
    {
        int x = a[^1];
        a.RemoveAt(a.Count - 1);
        return x;
    }

    public int Size() => a.Count;
}
```
```cs tests
var h = new Heap();
foreach (int x in new[] { 5, 3, 8, 1, 9, 2 }) { h.Push(x); }
h.Size() == 6
h.Pop() == 1
h.Pop() == 2
h.Push(0);
h.Pop() == 0
h.Pop() == 3
h.Pop() == 5
h.Pop() == 8
h.Pop() == 9
h.Size() == 0
var big = new Heap();
int[] data = [.. Enumerable.Range(0, 20_000).Select(i => (int)(i * 7919L % 20_011))];
foreach (int x in data) { big.Push(x); }
var result = new List<int>();
Within(400, () => { while (big.Size() > 0) result.Add(big.Pop()); })
result == [.. data.Order()]
bool all = true;
for (int n = 0; n < 3125; n++) { var q = new Heap(); int[] p = [n % 5, n / 5 % 5, n / 25 % 5, n / 125 % 5, n / 625]; foreach (int x in p) q.Push(x); foreach (int x in p.Order()) all &= q.Pop() == x; }
all  // every order of five numbers
```

### Question
After `pop`, there is a hole at the top. Which element can fill it without leaving another hole?

### Logic
1. `push`: add at the end. While it is smaller than its parent, swap the two.
2. `pop`: remember the top. Take the last element away from the end. If the heap is not empty now, put it at the top.
3. Let it go down: find the smaller child, if there is one. If it is smaller than the element, swap and go on from there, otherwise stop.

### Code
```py
class Heap:
    def __init__(self):
        self.a = []

    def push(self, x):
        a, i = self.a, len(self.a)
        a.append(x)
        while i > 0 and a[i] < a[(i - 1) // 2]:
            p = (i - 1) // 2
            a[i], a[p] = a[p], a[i]
            i = p

    def pop(self):
        a = self.a
        top, last = a[0], a.pop()
        if a:
            a[0] = last
            i = 0
            while 2 * i + 1 < len(a):
                c = 2 * i + 1
                if c + 1 < len(a) and a[c + 1] < a[c]:
                    c += 1
                if a[i] <= a[c]:
                    break
                a[i], a[c] = a[c], a[i]
                i = c
        return top

    def size(self):
        return len(self.a)
```
```cpp
#include <utility>
#include <vector>

class Heap {
    std::vector<int> a;

public:
    void push(int x) {
        size_t i = a.size();
        a.push_back(x);
        while (i > 0 && a[i] < a[(i - 1) / 2]) {
            std::swap(a[i], a[(i - 1) / 2]);
            i = (i - 1) / 2;
        }
    }
    int pop() {
        int top = a[0];
        a[0] = a.back();
        a.pop_back();
        size_t i = 0, n = a.size();
        while (2 * i + 1 < n) {
            size_t c = 2 * i + 1;
            if (c + 1 < n && a[c + 1] < a[c]) ++c;
            if (a[i] <= a[c]) break;
            std::swap(a[i], a[c]);
            i = c;
        }
        return top;
    }
    int size() const { return static_cast<int>(a.size()); }
};
```
```cs
public class Heap
{
    private readonly List<int> a = [];

    public void Push(int x)
    {
        int i = a.Count;
        a.Add(x);
        while (i > 0 && a[i] < a[(i - 1) / 2])
        {
            int p = (i - 1) / 2;
            (a[i], a[p]) = (a[p], a[i]);
            i = p;
        }
    }

    public int Pop()
    {
        int top = a[0];
        a[0] = a[^1];
        a.RemoveAt(a.Count - 1);
        int i = 0;
        while (2 * i + 1 < a.Count)
        {
            int c = 2 * i + 1;
            if (c + 1 < a.Count && a[c + 1] < a[c]) c++;
            if (a[i] <= a[c]) break;
            (a[i], a[c]) = (a[c], a[i]);
            i = c;
        }
        return top;
    }

    public int Size() => a.Count;
}
```
Push everything, then pop everything: that is heapsort, O(n log n) in every case. `std::sort` changes to it when quicksort goes badly.

## Down the wrong side
easy | 5 | heaps
kind: bug
part: Up and down

`down` should repair a min-heap whose top was replaced. Sometimes the result breaks the rule. Click the wrong line, then fix it.

```py buggy
def down(a):
    i = 0
    while 2 * i + 1 < len(a):
        child = 2 * i + 1
        if child + 1 < len(a) and a[child + 1] > a[child]:  #!bug
            child += 1
        if a[i] <= a[child]:
            break
        a[i], a[child] = a[child], a[i]
        i = child
```
```py tests
a = [9, 2, 1, 5, 6]
_ = down(a)
a == [1, 2, 9, 5, 6]
b = [9, 1, 2, 5, 6]
_ = down(b)
b == [1, 5, 2, 9, 6]
c = [1, 2]
_ = down(c)
c == [1, 2]
d = [9, 1, 2, 5]  # a parent with only one child
_ = down(d)
d == [1, 5, 2, 9]
e = [9, 2, 1]
_ = down(e)
e == [1, 2, 9]
```

### Question
Two children, 2 and 1. If the 2 goes up, what is its relation to the 1?

### Logic
1. The one that goes up becomes the parent of the other one.
2. So it has to be the smaller of the two.
3. The code moves to the right child when it is **larger**. It must be when it is smaller.

### Code
```py
def down(a):
    i = 0
    while 2 * i + 1 < len(a):
        child = 2 * i + 1
        if child + 1 < len(a) and a[child + 1] < a[child]:
            child += 1
        if a[i] <= a[child]:
            break
        a[i], a[child] = a[child], a[i]
        i = child
```
With only one level of children this mistake is seen at once. Deep in a large heap it only shows up as a wrong order of events now and then.

## Which one is on top
easy | 4 | heaps
kind: match
part: The ready ones
labels: 1 | 9 | -9

The numbers 9, 1 and 5 are pushed. What do you see on top?

```pairs
Python: `heappush(h, x)`, then `h[0]` => 1 | heapq is a min-heap.
C++: `priority_queue<int> q`, then `q.top()` => 9 | The default is the largest on top.
C++: `priority_queue<int, vector<int>, greater<int>> q`, then `q.top()` => 1 | With `greater` the smallest is on top.
C#: `PriorityQueue<int, int> q`, `q.Enqueue(x, x)`, then `q.Peek()` => 1 | The smallest priority comes first.
C#: `q.Enqueue(x, -x)`, then `q.Peek()` => 9 | The element is x, only the priority is negative.
Python: `heappush(h, -x)`, then `h[0]` => -9 | The stored number itself is negative. Turn it round again when you take it out.
```

### Question
Is the default the smallest or the largest? What exactly was stored?

### Logic
1. Python and C#: smallest first. C++: largest first.
2. In C# the element and the priority are separate, so the element keeps its sign.

### Code
When you change between the languages, write a test with three numbers before you use the heap. It takes ten seconds.

## First come, first served
medium | 5 | heaps, ties
kind: choice
part: The ready ones

Bids are kept in a C# `PriorityQueue<Order, int>` with the negative price as the priority. In a test, two orders at the same price come out in the wrong order: the later one first. What helps?

```choices
- Use a `lock` around the queue | Only one thread is working here. The order is not a race.
- Sort the whole queue again after each order | A heap has no sort, and the ties would still be undecided.
- Use a max-heap | The price is right. Only the equal prices are a problem.
+ Take (negative price, running number) as the priority | Equal prices are then decided by the arrival.
```

### Question
What does the heap know about the time of arrival?

### Logic
1. Nothing. For equal priorities any order is correct for the heap.
2. So the second criterion must be part of the priority.

### Code
```cs
var bids = new PriorityQueue<string, (int, long)>();
bids.Enqueue("first", (-100, 1));
bids.Enqueue("second", (-100, 2));
Console.WriteLine(bids.Dequeue());
```
In Python the tuple `(-price, number, order)` does the same. It also prevents an error: without the number, equal prices would make Python compare the orders themselves.

## Waiting for a free machine
medium | 10 | heaps, simulation
part: Events in the right order

Backtests arrive at certain times and run on `k` machines. Each one takes the machine that is free first, and starts as soon as it has arrived and the machine is free. Write `finish_times(jobs, k)`: each job is `(arrival, duration)`, sorted by arrival. Return for each job when it is finished.

```py starter
def finish_times(jobs, k):
    return [arrival + duration for arrival, duration in jobs]
```
```py tests
finish_times([(0, 10), (1, 5), (2, 1)], 2) == [10, 6, 7]
finish_times([(0, 10), (1, 5), (2, 1)], 1) == [10, 15, 16]
finish_times([(0, 1), (5, 1)], 1) == [1, 6]
finish_times([(0, 4), (0, 2), (0, 2), (0, 2)], 3) == [4, 2, 2, 4]
finish_times([], 3) == []
within(1.0, lambda: finish_times([(i, 5000) for i in range(20000)], 5000))
```
```cpp starter
#include <utility>
#include <vector>

std::vector<int> finish_times(const std::vector<std::pair<int, int>>& jobs, int k) {
    std::vector<int> done;
    for (auto [arrival, duration] : jobs) done.push_back(arrival + duration);
    return done;
}
```
```cpp tests
finish_times({{0, 10}, {1, 5}, {2, 1}}, 2) == {10, 6, 7}
finish_times({{0, 10}, {1, 5}, {2, 1}}, 1) == {10, 15, 16}
finish_times({{0, 1}, {5, 1}}, 1) == {1, 6}
finish_times({{0, 4}, {0, 2}, {0, 2}, {0, 2}}, 3) == {4, 2, 2, 4}
finish_times({}, 3).empty()
```
```cs starter
List<int> FinishTimes(List<(int arrival, int duration)> jobs, int k)
{
    return [.. jobs.Select(j => j.arrival + j.duration)];
}
```
```cs tests
FinishTimes([(0, 10), (1, 5), (2, 1)], 2) == [10, 6, 7]
FinishTimes([(0, 10), (1, 5), (2, 1)], 1) == [10, 15, 16]
FinishTimes([(0, 1), (5, 1)], 1) == [1, 6]
FinishTimes([(0, 4), (0, 2), (0, 2), (0, 2)], 3) == [4, 2, 2, 4]
FinishTimes([], 3) == []
```

### Question
What do you have to know about the machines: which one it is, or only when it becomes free?

### Logic
1. A min-heap with the times at which the machines become free. At the start: k zeros.
2. For each job take the earliest time out. The job starts at the later one of this time and its arrival.
3. It ends after its duration. Put this end back as the new free time of the machine.

### Code
```py
import heapq

def finish_times(jobs, k):
    free = [0] * k
    done = []
    for arrival, duration in jobs:
        end = max(arrival, heapq.heappop(free)) + duration
        heapq.heappush(free, end)
        done.append(end)
    return done
```
```cpp
#include <algorithm>
#include <functional>
#include <queue>
#include <utility>
#include <vector>

std::vector<int> finish_times(const std::vector<std::pair<int, int>>& jobs, int k) {
    std::priority_queue<int, std::vector<int>, std::greater<int>> free;
    for (int i = 0; i < k; ++i) free.push(0);
    std::vector<int> done;
    for (auto [arrival, duration] : jobs) {
        int end = std::max(arrival, free.top()) + duration;
        free.pop();
        free.push(end);
        done.push_back(end);
    }
    return done;
}
```
```cs
List<int> FinishTimes(List<(int arrival, int duration)> jobs, int k)
{
    var free = new PriorityQueue<int, int>();
    for (int i = 0; i < k; i++) free.Enqueue(0, 0);
    var done = new List<int>();
    foreach (var (arrival, duration) in jobs)
    {
        int end = Math.Max(arrival, free.Dequeue()) + duration;
        free.Enqueue(end, end);
        done.Add(end);
    }
    return done;
}
```
If the waiting times matter to you: finish minus arrival minus duration. A few machines more can shorten the waiting far more than faster machines.

## Two events at the same time
easy | 4 | heaps, simulation
kind: trace
part: Events in the right order

What does this print?

```py trace
import heapq
events = []
heapq.heappush(events, (5, 0, "fill"))
heapq.heappush(events, (2, 1, "quote"))
heapq.heappush(events, (5, 2, "cancel"))
heapq.heappush(events, (2, 3, "alarm"))
print([heapq.heappop(events)[2] for _ in range(4)])
```
```out
['quote', 'alarm', 'fill', 'cancel']
```

### Question
Which part of the tuple is compared first, and which one decides for equal times?

### Logic
1. Time 2 before time 5.
2. For equal times the running number: 1 before 3, and 0 before 2.

### Code
Without the running number the texts would decide, and "cancel" would come before "fill". In a simulation this changes the profit.

## The best offer with cancels
medium | 10 | heaps, lazy deletion
part: Changing something inside

Write a class for sell orders: `add(id, price)`, `cancel(id)` and `best()`, the lowest price of the orders that are still there, or -1. An id can be used again after it was cancelled. Use a ready heap. On average every call costs at most O(log n).

```py starter
class Offers:
    def __init__(self):
        self.orders = {}

    def add(self, id, price):
        self.orders[id] = price

    def cancel(self, id):
        self.orders.pop(id, None)

    def best(self):
        return -1
```
```py tests
o = Offers()
o.best() == -1
for id, price in [("A", 105), ("B", 101), ("C", 103)]: o.add(id, price)
o.best() == 101
o.cancel("B")
o.best() == 103
o.cancel("nobody")
o.add("B", 104)  # used again, at another price
o.cancel("C")
o.best() == 104
o.cancel("B")
o.cancel("A")
o.best() == -1
big = Offers()
for i in range(20000): big.add(i, i)
within(0.6, lambda: [(big.cancel(i), big.best()) for i in range(19999)])
big.best() == 19999
```
```cpp starter
#include <string>
#include <unordered_map>

class Offers {
    std::unordered_map<std::string, int> orders;

public:
    void add(const std::string& id, int price) { orders[id] = price; }
    void cancel(const std::string& id) { orders.erase(id); }
    int best() { return -1; }
};
```
```cpp tests
Offers o;
o.best() == -1
o.add("A", 105); o.add("B", 101); o.add("C", 103);
o.best() == 101
o.cancel("B");
o.best() == 103
o.cancel("nobody");
o.add("B", 104);
o.cancel("C");
o.best() == 104
o.cancel("B");
o.cancel("A");
o.best() == -1
Offers big;
for (int i = 0; i < 20000; ++i) { big.add(std::to_string(i), i); }
within(200, [&] { for (int i = 0; i < 19999; ++i) { big.cancel(std::to_string(i)); big.best(); } })
big.best() == 19999
```
```cs starter
public class Offers
{
    private readonly Dictionary<string, int> orders = [];

    public void Add(string id, int price) => orders[id] = price;
    public void Cancel(string id) => orders.Remove(id);
    public int Best() => -1;
}
```
```cs tests
var o = new Offers();
o.Best() == -1
o.Add("A", 105); o.Add("B", 101); o.Add("C", 103);
o.Best() == 101
o.Cancel("B");
o.Best() == 103
o.Cancel("nobody");
o.Add("B", 104);
o.Cancel("C");
o.Best() == 104
o.Cancel("B");
o.Cancel("A");
o.Best() == -1
var big = new Offers();
for (int i = 0; i < 20000; i++) { big.Add(i.ToString(), i); }
Within(600, () => { for (int i = 0; i < 19999; i++) { big.Cancel(i.ToString()); big.Best(); } })
big.Best() == 19999
```

### Question
How do you see at the top of the heap that an entry is no longer true?

### Logic
1. A dictionary with the orders that are alive, and a heap with pairs (price, id).
2. `cancel` only changes the dictionary.
3. `best`: while the top of the heap does not match the dictionary (id missing, or another price), pop it. Then the top is the answer.

### Code
```py
import heapq

class Offers:
    def __init__(self):
        self.orders, self.heap = {}, []

    def add(self, id, price):
        self.orders[id] = price
        heapq.heappush(self.heap, (price, id))

    def cancel(self, id):
        self.orders.pop(id, None)

    def best(self):
        while self.heap and self.orders.get(self.heap[0][1]) != self.heap[0][0]:
            heapq.heappop(self.heap)
        return self.heap[0][0] if self.heap else -1
```
```cpp
#include <functional>
#include <queue>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

class Offers {
    using Entry = std::pair<int, std::string>;
    std::unordered_map<std::string, int> orders;
    std::priority_queue<Entry, std::vector<Entry>, std::greater<Entry>> heap;

public:
    void add(const std::string& id, int price) {
        orders[id] = price;
        heap.push({price, id});
    }
    void cancel(const std::string& id) { orders.erase(id); }
    int best() {
        while (!heap.empty()) {
            auto it = orders.find(heap.top().second);
            if (it != orders.end() && it->second == heap.top().first) return heap.top().first;
            heap.pop();
        }
        return -1;
    }
};
```
```cs
public class Offers
{
    private readonly Dictionary<string, int> orders = [];
    private readonly PriorityQueue<string, int> heap = new();

    public void Add(string id, int price)
    {
        orders[id] = price;
        heap.Enqueue(id, price);
    }

    public void Cancel(string id) => orders.Remove(id);

    public int Best()
    {
        while (heap.TryPeek(out string? id, out int price))
        {
            if (orders.TryGetValue(id, out int now) && now == price) return price;
            heap.Dequeue();
        }
        return -1;
    }
}
```
Dead entries pile up if the best price is never touched and orders far away are cancelled all the time. If the heap has more than twice as many entries as there are orders, build it again from the dictionary.

## A heap that finds its elements
hard | 15 | heaps, indexed heap
part: Changing something inside

Several feeds send messages, and the feed that has been silent for longest should be checked first. Write a class with `update(feed, time)`: the feed gets this time, whether it was there or not. `oldest()` returns the name of the feed with the smallest time. There must never be more than one entry per feed, so lazy deletion is not allowed. All times differ. Let `a` be the array of the heap.

```py starter
class Feeds:
    def __init__(self):
        self.a = []       # pairs [time, feed]

    def update(self, feed, time):
        self.a = [p for p in self.a if p[1] != feed] + [[time, feed]]

    def oldest(self):
        return min(self.a)[1]
```
```py tests
f = Feeds()
for feed, time in [("NYSE", 5), ("CME", 3), ("LSE", 9), ("EUREX", 4)]: f.update(feed, time)
f.oldest() == "CME"
f.update("CME", 10)
f.oldest() == "EUREX"
f.update("LSE", 1)  # a time can also go back
f.oldest() == "LSE"
f.update("LSE", 11)
f.update("EUREX", 12)
f.oldest() == "NYSE"
len(f.a) == 4
mix, x = Feeds(), 1
for i in range(2000): x = x * 5 % 10007; mix.update(i % 9, x); assert mix.a[0] == min(mix.a) and all(mix.a[(k - 1) // 2] < mix.a[k] for k in range(1, len(mix.a))), "the rule of the heap is broken"
len(mix.a) == 9
big = Feeds()
for i in range(3000): big.update(i, i)
within(0.5, lambda: [big.update(big.oldest(), t) for t in range(3000, 9000)])
big.oldest() == 0
```
```cpp starter
#include <string>
#include <utility>
#include <vector>

class Feeds {
public:
    std::vector<std::pair<long, std::string>> a;

    void update(const std::string& feed, long time) {}
    std::string oldest() const { return ""; }
};
```
```cpp tests
Feeds f;
f.update("NYSE", 5); f.update("CME", 3); f.update("LSE", 9); f.update("EUREX", 4);
f.oldest() == "CME"
f.update("CME", 10);
f.oldest() == "EUREX"
f.update("LSE", 1);
f.oldest() == "LSE"
f.update("LSE", 11);
f.update("EUREX", 12);
f.oldest() == "NYSE"
f.a.size() == 4u
Feeds mix;
bool rule = true;
long x = 1;
for (int i = 0; i < 2000; ++i) { x = x * 5 % 10007; mix.update(std::to_string(i % 9), x); for (size_t k = 1; k < mix.a.size(); ++k) rule = rule && mix.a[(k - 1) / 2].first < mix.a[k].first; }
rule  // no child is smaller than its parent
mix.a.size() == 9u
Feeds big;
for (int i = 0; i < 3000; ++i) { big.update(std::to_string(i), i); }
within(150, [&] { for (int t = 3000; t < 9000; ++t) big.update(big.oldest(), t); })
big.oldest() == "0"
```
```cs starter
public class Feeds
{
    public readonly List<(long time, string feed)> A = [];

    public void Update(string feed, long time) { }
    public string Oldest() => "";
}
```
```cs tests
var f = new Feeds();
f.Update("NYSE", 5); f.Update("CME", 3); f.Update("LSE", 9); f.Update("EUREX", 4);
f.Oldest() == "CME"
f.Update("CME", 10);
f.Oldest() == "EUREX"
f.Update("LSE", 1);
f.Oldest() == "LSE"
f.Update("LSE", 11);
f.Update("EUREX", 12);
f.Oldest() == "NYSE"
f.A.Count == 4
var mix = new Feeds();
bool rule = true;
long x = 1;
for (int i = 0; i < 2000; i++) { x = x * 5 % 10007; mix.Update((i % 9).ToString(), x); for (int k = 1; k < mix.A.Count; k++) rule &= mix.A[(k - 1) / 2].time < mix.A[k].time; }
rule  // no child is smaller than its parent
mix.A.Count == 9
var big = new Feeds();
for (int i = 0; i < 3000; i++) { big.Update(i.ToString(), i); }
Within(500, () => { for (int t = 3000; t < 9000; t++) big.Update(big.Oldest(), t); })
big.Oldest() == "0"
```

### Question
Which step in a normal heap moves elements? What has to be written down each time this happens?

### Logic
1. A dictionary `place`: feed to position in the array.
2. One helper `swap(i, j)` that swaps two entries **and** updates both places. Nothing else moves elements.
3. `update`: a new feed goes to the end. A known one gets the new time at its place.
4. Then let it go up as far as possible, and after that down as far as possible. One of the two does nothing.

### Code
```py
class Feeds:
    def __init__(self):
        self.a, self.place = [], {}

    def _swap(self, i, j):
        a = self.a
        a[i], a[j] = a[j], a[i]
        self.place[a[i][1]], self.place[a[j][1]] = i, j

    def update(self, feed, time):
        a = self.a
        if feed not in self.place:
            self.place[feed] = len(a)
            a.append([time, feed])
        i = self.place[feed]
        a[i][0] = time
        while i > 0 and a[i][0] < a[(i - 1) // 2][0]:
            self._swap(i, (i - 1) // 2)
            i = (i - 1) // 2
        while 2 * i + 1 < len(a):
            c = 2 * i + 1
            if c + 1 < len(a) and a[c + 1][0] < a[c][0]:
                c += 1
            if a[i][0] <= a[c][0]:
                break
            self._swap(i, c)
            i = c

    def oldest(self):
        return self.a[0][1]
```
```cpp
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

class Feeds {
    std::unordered_map<std::string, size_t> place;

    void swap(size_t i, size_t j) {
        std::swap(a[i], a[j]);
        place[a[i].second] = i;
        place[a[j].second] = j;
    }

public:
    std::vector<std::pair<long, std::string>> a;

    void update(const std::string& feed, long time) {
        auto [it, fresh] = place.try_emplace(feed, a.size());
        if (fresh) a.push_back({time, feed});
        size_t i = it->second;
        a[i].first = time;
        while (i > 0 && a[i].first < a[(i - 1) / 2].first) {
            swap(i, (i - 1) / 2);
            i = (i - 1) / 2;
        }
        while (2 * i + 1 < a.size()) {
            size_t c = 2 * i + 1;
            if (c + 1 < a.size() && a[c + 1].first < a[c].first) ++c;
            if (a[i].first <= a[c].first) break;
            swap(i, c);
            i = c;
        }
    }
    std::string oldest() const { return a[0].second; }
};
```
```cs
public class Feeds
{
    public readonly List<(long time, string feed)> A = [];
    private readonly Dictionary<string, int> place = [];

    private void Swap(int i, int j)
    {
        (A[i], A[j]) = (A[j], A[i]);
        place[A[i].feed] = i;
        place[A[j].feed] = j;
    }

    public void Update(string feed, long time)
    {
        if (place.TryAdd(feed, A.Count)) A.Add((time, feed));
        int i = place[feed];
        A[i] = (time, feed);
        while (i > 0 && A[i].time < A[(i - 1) / 2].time)
        {
            Swap(i, (i - 1) / 2);
            i = (i - 1) / 2;
        }
        while (2 * i + 1 < A.Count)
        {
            int c = 2 * i + 1;
            if (c + 1 < A.Count && A[c + 1].time < A[c].time) c++;
            if (A[i].time <= A[c].time) break;
            Swap(i, c);
            i = c;
        }
    }

    public string Oldest() => A[0].feed;
}
```
Two structures that point at each other are only safe if all changes go through one place. Here it is `swap`.
