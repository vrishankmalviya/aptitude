---
title: Stacks, queues and rings
about: Who comes out first, and how to keep the last thousand messages in fixed memory
minutes: 25
---
Two simple rules are behind many programs: "the last one in comes out first" and "the first one in comes out first". This module shows where you meet them on a trading desk, and how a ring gives you a queue that never asks for new memory.

| Word | In plain words |
|---|---|
| stack | Like plates: you put on top and take from the top. Last in, first out |
| queue | Like a line at a counter: join at the end, leave at the front. First in, first out |
| deque | Open at both ends |
| ring buffer | An array whose end is connected to its start |

## A stack remembers the way back

A stack is right whenever something has to be undone in the opposite order: undo in an editor, leaving nested functions, closing brackets, walking back out of a folder.

```py run
sizes = {"A": 100}
done = []

def change(id, size):
    done.append((id, sizes.get(id)))
    sizes[id] = size

def undo():
    id, old = done.pop()
    if old is None:
        del sizes[id]
    else:
        sizes[id] = old

change("A", 80)
change("B", 10)
change("A", 60)
print(sizes)
undo(); print(sizes)
undo(); print(sizes)
```
```out
{'A': 60, 'B': 10}
{'A': 80, 'B': 10}
{'A': 80}
```

Each entry on the stack holds exactly what is needed to go back one step. `append` and `pop` at the end of a list are O(1), so a Python list, `std::vector` and `Stack<T>` in C# are all good stacks.

The computer uses a stack itself: each function call puts its local variables on top, and leaving the function takes them away. A function that calls itself without end fills this memory up. That is the "stack overflow".

## A stack with an answer ready

How do you ask a stack for its smallest value in O(1)? Store with each element the smallest value **up to this point**:

```py run
stack = []
for price in [50, 40, 60, 30]:
    low = min(price, stack[-1][1]) if stack else price
    stack.append((price, low))
print(stack)
stack.pop()
print("smallest now:", stack[-1][1])
```
```out
[(50, 50), (40, 40), (60, 40), (30, 30)]
smallest now: 40
```

When the 30 leaves, its answer leaves with it, and the answer below is right again. This works for everything that you can combine step by step: minimum, maximum, sum, "are all of them valid".

## A queue from two stacks

Put new elements on stack `inn`. Take elements from stack `out`. If `out` is empty, tip all of `inn` over: the order turns round, and the oldest is on top.

```py run
inn, out = [], []
moved = 0

def push(x):
    inn.append(x)

def pop():
    global moved
    if not out:
        while inn:
            out.append(inn.pop())
            moved += 1
    return out.pop()

for x in range(5):
    push(x)
print(pop(), pop())
push(5)
print([pop() for _ in range(4)], "moved", moved)
```
```out
0 1
[2, 3, 4, 5] moved 6
```

Each element is moved over only once in its life, so all actions together are O(n), and one action is O(1) on average. Together with the trick above you get a **queue** that knows its minimum: the answer is the smaller one of both stacks. This is how you compute the maximum, minimum or any other combined value of a moving window.

## A ring in fixed memory

Taking the first element out of an array moves all others. Do not move them. Move the start instead:

```py run
size = 4
ring, start, count = [None] * size, 0, 0

def push(x):
    global count
    ring[(start + count) % size] = x
    count += 1

def pop():
    global start, count
    x = ring[start]
    start = (start + 1) % size
    count -= 1
    return x

for x in "abc":
    push(x)
pop(); pop()
for x in "def":
    push(x)
print(ring, "start", start, "count", count)
print([pop() for _ in range(4)])
```
```out
['e', 'f', 'c', 'd'] start 2 count 4
['c', 'd', 'e', 'f']
```

- `% size` leads from the last place back to the first.
- No element ever moves, and after the start no memory is requested. So every step takes the same short time.
- What should happen when it is full? You have to decide: **refuse** the new one (orders, nothing may be lost), or **overwrite** the oldest (the last 1,000 prices for a chart).
- If the size is a power of two, `& (size - 1)` does the same as `% size` and is much faster than a division.

`collections.deque(maxlen=4)` in Python is a ring that overwrites. `std::deque` and `std::queue` in C++ grow, `Queue<T>` in C# is a ring that takes a larger array when it is full.

# Practice

## Who is next
easy | 4 | stacks, queues
kind: match
part: A stack remembers the way back
labels: stack | queue | ring that overwrites

What fits?

```pairs
Orders at the same price are filled in the order in which they arrived => queue | First in, first out.
A program walks into nested baskets and has to come back out => stack | The last one opened is finished first.
A chart shows the last 500 prices, older ones do not matter => ring that overwrites | Fixed memory, and the oldest gives way.
Messages wait until the risk check has time for them, none may be lost => queue | The order of arrival, and nothing is overwritten.
The trader presses "undo" several times => stack | The latest change goes back first.
```

### Question
Which element should come out next: the newest or the oldest? And may something get lost?

### Logic
1. Newest first: stack.
2. Oldest first: queue.
3. Only the last n are interesting: ring.

### Code
A queue without a limit is a danger: if the reader is slower than the writer, it grows until the memory is used up. Decide on a limit and on what happens when it is reached.

## What is left on the stack
easy | 4 | stacks
kind: trace
part: A stack remembers the way back

What does this print?

```py trace
stack = []
for x in [5, 3, 8, 1]:
    while stack and stack[-1] < x:
        stack.pop()
    stack.append(x)
print(stack)
```
```out
[8, 1]
```

### Question
What does the 8 do with everything below it?

### Logic
1. 5, then 3 on top of it: 3 removes nothing.
2. 8 removes the 3 and the 5.
3. 1 goes on top.

### Code
What stays is always falling from bottom to top. The logic gym uses exactly this for "how many days until a higher price".

## Orders that meet
medium | 10 | stacks
part: A stack with an answer ready

Orders arrive one after the other in a very simple market without prices. A positive number is a buy order, a negative number a sell order. A new order trades with the **latest** open order of the other side, then with the one before it, and so on, until it is used up or there is nothing left on the other side. What is left of it stays open. Write `open_orders(orders)`: the open orders at the end, from oldest to newest.

`[100, 50, -70]`: the sell of 70 trades with the 50, then takes 20 of the 100. Left: `[80]`.

```py starter
def open_orders(orders):
    return orders
```
```py tests
open_orders([100, 50, -70]) == [80]
open_orders([100, -100]) == []
open_orders([10, 20, -50]) == [-20]
open_orders([10, 20]) == [10, 20]
open_orders([-5, -5, 3, 4, 10]) == [7]
open_orders([]) == []
within(1.0, lambda: open_orders([1] * 50000 + [-1] * 50000))
```
```cpp starter
#include <vector>

std::vector<int> open_orders(const std::vector<int>& orders) {
    return orders;
}
```
```cpp tests
open_orders({100, 50, -70}) == {80}
open_orders({100, -100}).empty()
open_orders({10, 20, -50}) == {-20}
open_orders({10, 20}) == {10, 20}
open_orders({-5, -5, 3, 4, 10}) == {7}
open_orders({}).empty()
```
```cs starter
List<int> OpenOrders(int[] orders)
{
    return [.. orders];
}
```
```cs tests
OpenOrders([100, 50, -70]) == [80]
OpenOrders([100, -100]) == []
OpenOrders([10, 20, -50]) == [-20]
OpenOrders([10, 20]) == [10, 20]
OpenOrders([-5, -5, 3, 4, 10]) == [7]
OpenOrders([]) == []
```

### Question
Can the stack ever hold buy and sell orders at the same time?

### Logic
1. The open orders are a stack, all of the same side.
2. As long as the new order has something left and the top is of the other side: compare the sizes. The smaller one disappears, the larger one is reduced. Adding the two numbers does this, because they have different signs.
3. What is left goes on top, if it is not zero.

### Code
```py
def open_orders(orders):
    stack = []
    for order in orders:
        while order and stack and (order > 0) != (stack[-1] > 0):
            top = stack.pop()
            rest = order + top
            if abs(top) > abs(order):
                stack.append(rest)
                order = 0
            else:
                order = rest
        if order:
            stack.append(order)
    return stack
```
```cpp
#include <cstdlib>
#include <vector>

std::vector<int> open_orders(const std::vector<int>& orders) {
    std::vector<int> stack;
    for (int order : orders) {
        while (order != 0 && !stack.empty() && (order > 0) != (stack.back() > 0)) {
            int top = stack.back(), rest = order + top;
            stack.pop_back();
            if (std::abs(top) > std::abs(order)) {
                stack.push_back(rest);
                order = 0;
            } else {
                order = rest;
            }
        }
        if (order != 0) stack.push_back(order);
    }
    return stack;
}
```
```cs
List<int> OpenOrders(int[] orders)
{
    var stack = new List<int>();
    foreach (int next in orders)
    {
        int order = next;
        while (order != 0 && stack.Count > 0 && (order > 0) != (stack[^1] > 0))
        {
            int top = stack[^1], rest = order + top;
            stack.RemoveAt(stack.Count - 1);
            if (Math.Abs(top) > Math.Abs(order))
            {
                stack.Add(rest);
                order = 0;
            }
            else order = rest;
        }
        if (order != 0) stack.Add(order);
    }
    return stack;
}
```
There is a loop in a loop, and still it is O(n): each order goes on the stack at most once and is taken off at most once for good. Count over the whole run, not per round.

## The stack that forgets its minimum
medium | 6 | stacks
kind: bug
part: A stack with an answer ready

This stack should always know its smallest value. After some `pop` calls it answers wrong. Click the wrong line, then fix it.

```py buggy
class LowStack:
    def __init__(self):
        self.items, self.lows = [], []

    def push(self, x):
        self.items.append(x)
        if not self.lows or x < self.lows[-1]:  #!bug
            self.lows.append(x)

    def pop(self):
        x = self.items.pop()
        if x == self.lows[-1]:
            self.lows.pop()
        return x

    def low(self):
        return self.lows[-1]
```
```py tests
s = LowStack()
for x in [5, 3, 3, 7]: s.push(x)
s.low() == 3
s.pop() == 7
s.pop() == 3
s.low() == 3  # one 3 is still there
s.pop() == 3
s.low() == 5
```

### Question
What happens with two equal smallest values?

### Logic
1. The second 3 is not stored in `lows`, because it is not smaller.
2. But when it leaves, `pop` removes the 3 from `lows`. One is stored, two are removed.
3. Store it as well when it is equal: `<=`.

### Code
```py
class LowStack:
    def __init__(self):
        self.items, self.lows = [], []

    def push(self, x):
        self.items.append(x)
        if not self.lows or x <= self.lows[-1]:
            self.lows.append(x)

    def pop(self):
        x = self.items.pop()
        if x == self.lows[-1]:
            self.lows.pop()
        return x

    def low(self):
        return self.lows[-1]
```
This version saves memory: it stores a low only when there is a new one. The version from the lesson stores one with every element and cannot make this mistake.

## A window that knows its extremes
hard | 14 | queues, stacks, window
part: A queue from two stacks

Write a queue of prices with `push(x)`, `pop()` (the oldest one leaves) and `spread()`: the largest minus the smallest price that is in the queue. All of them O(1) on average. For an empty queue `spread()` is 0, and `pop()` is only called if there is something.

```py starter
class Window:
    def push(self, x):
        pass

    def pop(self):
        return 0

    def spread(self):
        return 0
```
```py tests
w = Window()
w.spread() == 0
for x in [5, 9, 2, 6]: w.push(x)
w.spread() == 7
[w.pop(), w.pop()] == [5, 9]
w.spread() == 4  # 2 and 6
w.push(20)
w.spread() == 18
[w.pop(), w.pop(), w.spread()] == [2, 6, 0]
[w.pop(), w.spread()] == [20, 0]
for x in [1, 8, 9]: w.push(x)
w.spread() == 8
big = Window()
for x in range(20000): big.push(x)
within(0.6, lambda: [(big.push(1), big.pop(), big.spread()) for _ in range(20000)])
```
```cpp starter
class Window {
public:
    void push(int x) {}
    int pop() { return 0; }
    int spread() const { return 0; }
};
```
```cpp tests
Window w;
w.spread() == 0
w.push(5); w.push(9); w.push(2); w.push(6);
w.spread() == 7
w.pop() == 5
w.pop() == 9
w.spread() == 4  // 2 and 6
w.push(20);
w.spread() == 18
w.pop() == 2
w.pop() == 6
w.spread() == 0
w.pop() == 20
w.spread() == 0
w.push(1); w.push(8); w.push(9);
w.spread() == 8
Window big;
for (int i = 0; i < 20000; ++i) { big.push(i); }
within(100, [&] { for (int i = 0; i < 20000; ++i) { big.push(1); big.pop(); big.spread(); } })
```
```cs starter
public class Window
{
    public void Push(int x) { }
    public int Pop() => 0;
    public int Spread() => 0;
}
```
```cs tests
var w = new Window();
w.Spread() == 0
w.Push(5); w.Push(9); w.Push(2); w.Push(6);
w.Spread() == 7
w.Pop() == 5
w.Pop() == 9
w.Spread() == 4  // 2 and 6
w.Push(20);
w.Spread() == 18
w.Pop() == 2
w.Pop() == 6
w.Spread() == 0
w.Pop() == 20
w.Spread() == 0
w.Push(1); w.Push(8); w.Push(9);
w.Spread() == 8
var big = new Window();
for (int i = 0; i < 20000; i++) { big.Push(i); }
Within(400, () => { for (int i = 0; i < 20000; i++) { big.Push(1); big.Pop(); big.Spread(); } })
```

### Question
A stack can know its smallest and largest value. How does a queue made of two stacks know them?

### Logic
1. Each stack stores `(value, smallest so far, largest so far)`.
2. `push` puts on the first stack. The new smallest is the smaller one of x and the top.
3. `pop` takes from the second stack. If it is empty, move everything over with the same `push` rule, so the extremes are worked out again for the new order.
4. `spread`: look at the tops of both stacks. An empty stack does not count.

### Code
```py
class Window:
    def __init__(self):
        self.inn, self.out = [], []

    def _put(self, stack, x):
        low, high = (min(x, stack[-1][1]), max(x, stack[-1][2])) if stack else (x, x)
        stack.append((x, low, high))

    def push(self, x):
        self._put(self.inn, x)

    def pop(self):
        if not self.out:
            while self.inn:
                self._put(self.out, self.inn.pop()[0])
        return self.out.pop()[0]

    def spread(self):
        tops = [s[-1] for s in (self.inn, self.out) if s]
        return max(t[2] for t in tops) - min(t[1] for t in tops) if tops else 0
```
```cpp
#include <algorithm>
#include <limits>
#include <vector>

class Window {
    struct Entry { int value, low, high; };
    std::vector<Entry> inn, out;

    static void put(std::vector<Entry>& stack, int x) {
        if (stack.empty()) stack.push_back({x, x, x});
        else stack.push_back({x, std::min(x, stack.back().low), std::max(x, stack.back().high)});
    }

public:
    void push(int x) { put(inn, x); }
    int pop() {
        if (out.empty())
            while (!inn.empty()) {
                put(out, inn.back().value);
                inn.pop_back();
            }
        int x = out.back().value;
        out.pop_back();
        return x;
    }
    int spread() const {
        if (inn.empty() && out.empty()) return 0;
        int low = std::numeric_limits<int>::max(), high = std::numeric_limits<int>::min();
        for (const auto* s : {&inn, &out})
            if (!s->empty()) {
                low = std::min(low, s->back().low);
                high = std::max(high, s->back().high);
            }
        return high - low;
    }
};
```
```cs
public class Window
{
    private readonly Stack<(int value, int low, int high)> inn = new(), @out = new();

    private static void Put(Stack<(int value, int low, int high)> stack, int x)
    {
        if (stack.TryPeek(out var top)) stack.Push((x, Math.Min(x, top.low), Math.Max(x, top.high)));
        else stack.Push((x, x, x));
    }

    public void Push(int x) => Put(inn, x);

    public int Pop()
    {
        if (@out.Count == 0)
            while (inn.Count > 0) Put(@out, inn.Pop().value);
        return @out.Pop().value;
    }

    public int Spread()
    {
        if (inn.Count + @out.Count == 0) return 0;
        int low = int.MaxValue, high = int.MinValue;
        foreach (var stack in new[] { inn, @out })
            if (stack.TryPeek(out var top))
            {
                low = Math.Min(low, top.low);
                high = Math.Max(high, top.high);
            }
        return high - low;
    }
}
```
The logic gym solves the largest value of a window with a queue that throws away hopeless candidates. That one is faster for minimum and maximum. The two stacks work for **any** combination, for example the greatest common divisor of a window.

## How often is it moved
easy | 3 | amortised cost
kind: choice
part: A queue from two stacks

You push a million elements into a queue made of two stacks, then you pop all of them. How often is one element moved from one stack to the other?

```choices
- Never, only the names of the stacks are swapped | A swap would leave the newest on top.
+ Once | With the first pop everything goes over, and after that the second stack only gets shorter.
- With each pop, about a million times | It only happens when the second stack is empty.
- About 20 times, once per doubling | That would be a tree or a growing list.
```

### Question
When does something go back to the first stack?

### Logic
1. Nothing ever goes back.
2. So each element goes: on the first stack, over to the second, out. Three steps in its whole life.

### Code
But the one pop that moves a million elements takes long. For a program that must react in time, a ring is better: it has no such step.

## Where is it in the ring
easy | 4 | ring buffer
kind: number
part: A ring in fixed memory
answer: 2
unit:

A ring has 8 places, numbered 0 to 7. The oldest element is at place 5, and there are 5 elements in it. At which place does the next element go?

### Question
Which places are taken: 5, 6, 7, and then?

### Logic
1. The elements stand at 5, 6, 7, 0, 1.
2. The next free place is (5 + 5) % 8.

### Code
```py
print((5 + 5) % 8)
```
With a size that is a power of two: `10 & 7` is 2 as well.

## The last n prices
medium | 9 | ring buffer
part: A ring in fixed memory

Write a ring that keeps the last `n` prices. `add(price)` stores one, and if the ring is full, the oldest is overwritten. `ago(k)` returns the price that came `k` steps before the latest one: `ago(0)` is the latest. If there is no such price any more, return -1. Do not move any elements, and store them in one array of size `n`.

```py starter
class LastPrices:
    def __init__(self, n):
        self.ring = [0] * n

    def add(self, price):
        pass

    def ago(self, k):
        return -1
```
```py tests
r = LastPrices(3)
r.ago(0) == -1
for p in [10, 11]: r.add(p)
[r.ago(0), r.ago(1), r.ago(2)] == [11, 10, -1]
for p in [12, 13, 14]: r.add(p)
[r.ago(0), r.ago(1), r.ago(2)] == [14, 13, 12]
r.ago(3) == -1
len(r.ring) == 3
```
```cpp starter
#include <vector>

class LastPrices {
public:
    explicit LastPrices(size_t n) {}
    void add(int price) {}
    int ago(size_t k) const { return -1; }
};
```
```cpp tests
LastPrices r(3);
r.ago(0) == -1
r.add(10); r.add(11);
r.ago(0) == 11
r.ago(1) == 10
r.ago(2) == -1
r.add(12); r.add(13); r.add(14);
r.ago(0) == 14
r.ago(1) == 13
r.ago(2) == 12
r.ago(3) == -1
```
```cs starter
public class LastPrices(int n)
{
    public void Add(int price) { }
    public int Ago(int k) => -1;
}
```
```cs tests
var r = new LastPrices(3);
r.Ago(0) == -1
r.Add(10); r.Add(11);
r.Ago(0) == 11
r.Ago(1) == 10
r.Ago(2) == -1
r.Add(12); r.Add(13); r.Add(14);
r.Ago(0) == 14
r.Ago(1) == 13
r.Ago(2) == 12
r.Ago(3) == -1
```

### Question
If you count all prices that ever arrived, at which place is price number 0, 1, 2, 3, 4?

### Logic
1. Keep one counter `seen` of all prices. Price number i lies at place `i % n`.
2. The latest is number `seen - 1`, the one from k steps ago `seen - 1 - k`.
3. It is there if `k < seen` and `k < n`.

### Code
```py
class LastPrices:
    def __init__(self, n):
        self.ring = [0] * n
        self.seen = 0

    def add(self, price):
        self.ring[self.seen % len(self.ring)] = price
        self.seen += 1

    def ago(self, k):
        if k >= min(self.seen, len(self.ring)):
            return -1
        return self.ring[(self.seen - 1 - k) % len(self.ring)]
```
```cpp
#include <algorithm>
#include <vector>

class LastPrices {
    std::vector<int> ring;
    size_t seen = 0;

public:
    explicit LastPrices(size_t n) : ring(n) {}
    void add(int price) { ring[seen++ % ring.size()] = price; }
    int ago(size_t k) const {
        if (k >= std::min(seen, ring.size())) return -1;
        return ring[(seen - 1 - k) % ring.size()];
    }
};
```
```cs
public class LastPrices(int n)
{
    private readonly int[] ring = new int[n];
    private long seen;

    public void Add(int price) => ring[seen++ % ring.Length] = price;

    public int Ago(int k) =>
        k >= Math.Min(seen, ring.Length) ? -1 : ring[(seen - 1 - k) % ring.Length];
}
```
One counter that only grows is easier than a start and a count. With 64 bits it does not overflow in any realistic time: a billion prices per second would take almost 300 years.

## Full or empty
medium | 5 | ring buffer
kind: choice
part: A ring in fixed memory

A ring stores only two places: `start` (the oldest element) and `end` (the next free place), both between 0 and size - 1. What is the problem?

```choices
- The last element is always lost | Nothing is lost as long as you do not write into a full ring.
- It needs twice the memory | Two numbers do not matter.
- After one round the order is reversed | The order stays, only the start moves.
+ `start == end` means full and empty | With no element and with `size` elements the two are at the same place.
```

### Question
Where do the two stand at the very beginning? And after as many `push` calls as there are places?

### Logic
1. At the beginning: 0 and 0.
2. After `size` pushes the end is back at 0. The start is still 0.

### Code
Three ways out: store a count, leave one place always empty, or use counters that only grow and take the remainder when you access the array. The last way is the usual one between two threads, because each counter is written by only one of them.
