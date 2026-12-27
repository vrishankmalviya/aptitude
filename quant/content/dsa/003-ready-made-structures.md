---
title: The ready-made structures
about: List, dictionary, set, stack, queue and heap: what each one is good at, in C++, C# and Python
minutes: 30
---
Before you build data structures yourself, learn to use the ones that every language brings along. In a coding round nobody expects you to build a dictionary. They expect that you see within seconds: "this needs a dictionary". That is what this lesson trains. **Each structure is good at one question.**

| The question you ask often | Structure | C++ | C# | Python |
|---|---|---|---|---|
| What is at place 7? | list | `vector` | `List` | `list` |
| What belongs to this key? | dictionary | `unordered_map` | `Dictionary` | `dict` |
| Have I seen this before? | set | `unordered_set` | `HashSet` | `set` |
| What came in last? | stack | `stack` or `vector` | `Stack` | `list` |
| What has waited longest? | queue | `queue` | `Queue` | `deque` |
| What is the smallest right now? | heap | `priority_queue` | `PriorityQueue` | `heapq` |

## Dictionary: find by a key

In a list you have to walk through everything to find the entry for "MSFT". A dictionary goes there directly, whether it holds ten entries or ten million:

```cpp run
#include <iostream>
#include <string>
#include <unordered_map>

int main() {
    std::unordered_map<std::string, int> position;
    position["AAPL"] = 100;
    position["MSFT"] += 50;
    position["AAPL"] += 25;
    std::cout << position["AAPL"] << " " << position["MSFT"] << " " << position.size() << "\n";

    if (position.contains("TSLA")) std::cout << "TSLA is there\n";
    else std::cout << "no TSLA\n";
}
```
```out
125 50 2
no TSLA
```
```cs run same
Dictionary<string, int> position = [];
position["AAPL"] = 100;
position["MSFT"] = position.GetValueOrDefault("MSFT") + 50;
position["AAPL"] += 25;
Console.WriteLine($"{position["AAPL"]} {position["MSFT"]} {position.Count}");

if (position.ContainsKey("TSLA")) Console.WriteLine("TSLA is there");
else Console.WriteLine("no TSLA");
```
```out
125 50 2
no TSLA
```
```py run same
position = {}
position["AAPL"] = 100
position["MSFT"] = position.get("MSFT", 0) + 50
position["AAPL"] += 25
print(position["AAPL"], position["MSFT"], len(position))

if "TSLA" in position:
    print("TSLA is there")
else:
    print("no TSLA")
```
```out
125 50 2
no TSLA
```

What happens when you **read** a key that is not there is different in each language, and it is a favourite trap:

| Language | `position["TSLA"]` on a missing key |
|---|---|
| C++ | quietly makes the entry, with 0 |
| C# | throws an exception |
| Python | throws an exception |

So in C++ ask with `contains` when you only want to look. For counting, the behaviour of C++ is handy: `count[x]++` simply works.

An `unordered_map` has no order that you can rely on. `std::map` keeps its keys sorted, and pays for it with slower access.

## Set: have I seen this before

A set is a dictionary without values. It only knows whether something is in it. Adding something twice changes nothing:

```cpp run
#include <iostream>
#include <unordered_set>
#include <vector>

int main() {
    std::unordered_set<int> seen;
    for (int id : {7, 3, 7, 5, 3}) {
        if (seen.contains(id)) std::cout << id << " again\n";
        seen.insert(id);
    }
    std::cout << seen.size() << " different ones\n";
}
```
```out
7 again
3 again
3 different ones
```
```cs run same
HashSet<int> seen = [];
foreach (int id in new[] { 7, 3, 7, 5, 3 })
{
    if (seen.Contains(id)) Console.WriteLine($"{id} again");
    seen.Add(id);
}
Console.WriteLine($"{seen.Count} different ones");
```
```out
7 again
3 again
3 different ones
```
```py run same
seen = set()
for i in [7, 3, 7, 5, 3]:
    if i in seen:
        print(i, "again")
    seen.add(i)
print(len(seen), "different ones")
```
```out
7 again
3 again
3 different ones
```

"Is x in the list?" walks through the whole list. "Is x in the set?" is one step. If you ask this inside a loop, that is the difference between seconds and hours.

## Stack and queue: who comes out next

Both take things in one by one. They differ in what comes out:

- A **stack** is a pile of plates. The last one put on is the first one taken. Undo works like this.
- A **queue** is the line at a counter. Who came first is served first. Orders at the same price work like this.

```cpp run
#include <iostream>
#include <queue>
#include <stack>

int main() {
    std::stack<int> pile;
    std::queue<int> line;
    for (int x : {1, 2, 3}) {
        pile.push(x);
        line.push(x);
    }
    std::cout << pile.top() << " " << line.front() << "\n";
    pile.pop();
    line.pop();
    std::cout << pile.top() << " " << line.front() << "\n";
}
```
```out
3 1
2 2
```
```cs run same
Stack<int> pile = new();
Queue<int> line = new();
foreach (int x in new[] { 1, 2, 3 })
{
    pile.Push(x);
    line.Enqueue(x);
}
Console.WriteLine($"{pile.Peek()} {line.Peek()}");
pile.Pop();
line.Dequeue();
Console.WriteLine($"{pile.Peek()} {line.Peek()}");
```
```out
3 1
2 2
```
```py run same
from collections import deque

pile = []
line = deque()
for x in [1, 2, 3]:
    pile.append(x)
    line.append(x)
print(pile[-1], line[0])
pile.pop()
line.popleft()
print(pile[-1], line[0])
```
```out
3 1
2 2
```

In C++, `pop()` removes and gives **nothing** back, so read `top()` or `front()` before. In C# and Python, `Pop` gives you the element. In all three, taking from an empty one is an error, so check first.

## Heap: always the smallest first

A heap keeps things so that the smallest (or the largest) can be taken out quickly, while new ones keep coming. The best price in an order book is such a question.

```cpp run
#include <functional>
#include <iostream>
#include <queue>
#include <vector>

int main() {
    std::priority_queue<int> largest_first;
    std::priority_queue<int, std::vector<int>, std::greater<int>> smallest_first;
    for (int p : {103, 101, 105, 102}) {
        largest_first.push(p);
        smallest_first.push(p);
    }
    std::cout << largest_first.top() << " " << smallest_first.top() << "\n";
    smallest_first.pop();
    std::cout << smallest_first.top() << "\n";
}
```
```out
105 101
102
```
```cs run same
PriorityQueue<string, int> asks = new();
asks.Enqueue("order A", 103);
asks.Enqueue("order B", 101);
asks.Enqueue("order C", 105);
asks.Enqueue("order D", 102);
Console.WriteLine(asks.Dequeue());
Console.WriteLine(asks.Peek());
```
```out
order B
order D
```
```py run same
import heapq

heap = []
for p in [103, 101, 105, 102]:
    heapq.heappush(heap, p)
print(heap[0])
heapq.heappop(heap)
print(heap[0])
```
```out
101
102
```

Watch the direction: C++ gives you the **largest** first, C# and Python the **smallest**. In C# each element has a priority of its own. In Python, people push the negative number to get the largest first.

If all values are there from the start and you need them in order once, simply sort. A heap is for the case that values come and go.

# Practice

## Which structure
easy | 5 | data structures
kind: match
part: Dictionary: find by a key
labels: list | dictionary | set | stack | queue | heap

What do you reach for?

```pairs
Find the account that belongs to a client number => dictionary | A key leads to a value
Notice that a trade id arrives for the second time => set | Only one question: seen or not
Take back the last change, then the one before => stack | The last one in comes out first
Handle requests in the order they came => queue | The first one in comes out first
Always serve the most urgent order next, while new ones come in => heap | The most important one, again and again
Show the price of day 7 => list | A place with a number
Count how often each symbol was traded => dictionary | The symbol is the key, the count is the value
```

### Question
Read each line and find the question that is asked again and again.

### Logic
1. "Belongs to" and "per symbol" point to a dictionary.
2. "Again" and "seen" point to a set.
3. "Last" points to a stack, "in the order they came" to a queue, "most urgent" to a heap.

### Code
Say the reason aloud in an interview: "I ask for a key often, so I take a dictionary." The reason counts more than the name.

## A missing key
easy | 4 | dictionary
kind: trace
part: Dictionary: find by a key

What does this C++ program print?

```cpp trace
#include <iostream>
#include <string>
#include <unordered_map>

int main() {
    std::unordered_map<std::string, int> m;
    m["A"] = 5;
    if (m["B"] == 0) std::cout << "none ";
    std::cout << m.size() << " " << m.contains("B") << " " << m.contains("C") << "\n";
}
```
```out
none 2 1 0
```

### Question
What does the line with `m["B"]` do to the map?

### Logic
1. Reading `m["B"]` makes an entry with the value 0.
2. So the comparison is true, and afterwards there are two entries.
3. `contains` only looks and makes nothing.

### Code
In a program that checks a million unknown keys in this way, the map grows by a million entries. Use `contains` or `find` for looking.

## First one that repeats
easy | 6 | set, search
part: Set: have I seen this before

Write a function that gives the first id that arrives for the second time. If there is none, it gives -1. In 7, 3, 5, 3, 7 it is 3.

```cpp given
#include <unordered_set>
#include <vector>
```
```cpp head
int first_repeat(const std::vector<int>& ids)
```
```cpp tests
first_repeat({7, 3, 5, 3, 7}) == 3
first_repeat({1, 2, 3}) == -1
first_repeat({}) == -1
first_repeat({4, 4}) == 4
```
```cs head
int FirstRepeat(int[] ids)
```
```cs tests
FirstRepeat([7, 3, 5, 3, 7]) == 3
FirstRepeat([1, 2, 3]) == -1
FirstRepeat([]) == -1
FirstRepeat([4, 4]) == 4
```
```py head
def first_repeat(ids):
```
```py tests
first_repeat([7, 3, 5, 3, 7]) == 3
first_repeat([1, 2, 3]) == -1
first_repeat([]) == -1
first_repeat([4, 4]) == 4
```

### Question
It is a search. What do you have to remember about the ids that came before?

### Logic
1. A set holds all ids so far.
2. For each id: is it in the set? Then return it. Otherwise put it in.
3. After the loop, return -1.

### Code
```cpp
int first_repeat(const std::vector<int>& ids) {
    std::unordered_set<int> seen;
    for (int id : ids) {
        if (seen.contains(id)) return id;
        seen.insert(id);
    }
    return -1;
}
```
```cs
int FirstRepeat(int[] ids)
{
    HashSet<int> seen = [];
    foreach (int id in ids)
    {
        if (!seen.Add(id)) return id;
    }
    return -1;
}
```
```py
def first_repeat(ids):
    seen = set()
    for i in ids:
        if i in seen:
            return i
        seen.add(i)
    return -1
```
In C#, `Add` tells you whether the element was new, so one call does both jobs.

## In both lists
easy | 7 | set, build
part: Set: have I seen this before

Two traders each have a list of symbols, as numbers. Write a function that gives those that are in **both** lists, each once, in the order of the first list. Both lists can be long.

```cpp given
#include <unordered_set>
#include <vector>
```
```cpp head
std::vector<int> in_both(const std::vector<int>& a, const std::vector<int>& b)
```
```cpp tests
in_both({1, 2, 3, 2}, {2, 4, 1}) == {1, 2}
in_both({5}, {6}) == {}
in_both({}, {1}) == {}
in_both({3, 3, 3}, {3}) == {3}
```
```cs head
List<int> InBoth(int[] a, int[] b)
```
```cs tests
InBoth([1, 2, 3, 2], [2, 4, 1]) == [1, 2]
InBoth([5], [6]) == []
InBoth([], [1]) == []
InBoth([3, 3, 3], [3]) == [3]
```
```py head
def in_both(a, b):
```
```py tests
in_both([1, 2, 3, 2], [2, 4, 1]) == [1, 2]
in_both([5], [6]) == []
in_both([], [1]) == []
in_both([3, 3, 3], [3]) == [3]
```

### Question
The simple way asks for each element of a: is it in b? How do you make this question cheap? And how do you avoid giving the 2 twice?

### Logic
1. Put all of b into a set.
2. Go through a. If the element is in the set, add it to the answer and **remove** it from the set.
3. Because it is gone from the set, it cannot be added a second time.

### Code
```cpp
std::vector<int> in_both(const std::vector<int>& a, const std::vector<int>& b) {
    std::unordered_set<int> open(b.begin(), b.end());
    std::vector<int> result;
    for (int x : a) {
        if (open.erase(x) > 0) result.push_back(x);
    }
    return result;
}
```
```cs
List<int> InBoth(int[] a, int[] b)
{
    HashSet<int> open = [.. b];
    List<int> result = [];
    foreach (int x in a)
    {
        if (open.Remove(x)) result.Add(x);
    }
    return result;
}
```
```py
def in_both(a, b):
    open_ones = set(b)
    result = []
    for x in a:
        if x in open_ones:
            result.append(x)
            open_ones.remove(x)
    return result
```
With two lists of 100,000 elements, the loop in a loop needs up to ten billion steps. This one needs 200,000.

## Undo
medium | 8 | stack
part: Stack and queue: who comes out next

A trader types quantities, and `0` means "take back the last one that is still there". Write a function that gives the sum of what is left. A `0` with nothing left is ignored. From 5, 3, 0, 2 remain 5 and 2, so 7.

```cpp given
#include <stack>
#include <vector>
```
```cpp head
int after_undo(const std::vector<int>& typed)
```
```cpp tests
after_undo({5, 3, 0, 2}) == 7
after_undo({5, 3, 0, 0, 0, 4}) == 4
after_undo({0}) == 0
after_undo({1, 2, 3, 0, 0}) == 1
```
```cs head
int AfterUndo(int[] typed)
```
```cs tests
AfterUndo([5, 3, 0, 2]) == 7
AfterUndo([5, 3, 0, 0, 0, 4]) == 4
AfterUndo([0]) == 0
AfterUndo([1, 2, 3, 0, 0]) == 1
```
```py head
def after_undo(typed):
```
```py tests
after_undo([5, 3, 0, 2]) == 7
after_undo([5, 3, 0, 0, 0, 4]) == 4
after_undo([0]) == 0
after_undo([1, 2, 3, 0, 0]) == 1
```

### Question
Which entry does the second `0` in a row take back? Why is one box for "the last one" not enough?

### Logic
1. After taking back one entry, you need the one before it, and so on. That is a stack.
2. For a number: put it on the stack and add it to the sum.
3. For a 0: if the stack is not empty, take the top one off and subtract it.

### Code
```cpp
int after_undo(const std::vector<int>& typed) {
    std::stack<int> kept;
    int sum = 0;
    for (int q : typed) {
        if (q != 0) {
            kept.push(q);
            sum += q;
        } else if (!kept.empty()) {
            sum -= kept.top();
            kept.pop();
        }
    }
    return sum;
}
```
```cs
int AfterUndo(int[] typed)
{
    Stack<int> kept = new();
    int sum = 0;
    foreach (int q in typed)
    {
        if (q != 0)
        {
            kept.Push(q);
            sum += q;
        }
        else if (kept.Count > 0) sum -= kept.Pop();
    }
    return sum;
}
```
```py
def after_undo(typed):
    kept = []
    for q in typed:
        if q != 0:
            kept.append(q)
        elif kept:
            kept.pop()
    return sum(kept)
```
Whenever a task says "the last one that is still open", think of a stack. Matching brackets is the most famous example.

## Stack or queue
easy | 4 | stack, queue
kind: trace
part: Stack and queue: who comes out next

What does this print?

```cpp trace
#include <iostream>
#include <queue>
#include <stack>

int main() {
    std::queue<int> q;
    std::stack<int> s;
    for (int i = 1; i <= 3; ++i) q.push(i);
    while (!q.empty()) {
        s.push(q.front());
        q.pop();
    }
    while (!s.empty()) {
        std::cout << s.top() << " ";
        s.pop();
    }
    std::cout << "\n";
}
```
```out
3 2 1
```

### Question
In which order do the numbers leave the queue? And in which order the stack?

### Logic
1. The queue gives 1, 2, 3.
2. They are piled up in this order, so the 3 is on top.
3. The stack gives 3, 2, 1.

### Code
A stack turns an order around. "Build a queue out of two stacks" is a classic question that uses exactly this.

## The three cheapest
medium | 8 | heap
part: Heap: always the smallest first

Write a function that gives the `k` smallest prices of a list, the smallest first. If there are fewer than `k`, give all of them. Use a heap.

```cpp given
#include <functional>
#include <queue>
#include <vector>
```
```cpp head
std::vector<int> cheapest(const std::vector<int>& prices, int k)
```
```cpp tests
cheapest({103, 101, 105, 102}, 2) == {101, 102}
cheapest({5, 5, 1}, 3) == {1, 5, 5}
cheapest({9}, 4) == {9}
cheapest({}, 2) == {}
cheapest({3, 2, 1}, 0) == {}
```
```cs head
List<int> Cheapest(int[] prices, int k)
```
```cs tests
Cheapest([103, 101, 105, 102], 2) == [101, 102]
Cheapest([5, 5, 1], 3) == [1, 5, 5]
Cheapest([9], 4) == [9]
Cheapest([], 2) == []
Cheapest([3, 2, 1], 0) == []
```
```py head
def cheapest(prices, k):
```
```py tests
cheapest([103, 101, 105, 102], 2) == [101, 102]
cheapest([5, 5, 1], 3) == [1, 5, 5]
cheapest([9], 4) == [9]
cheapest([], 2) == []
cheapest([3, 2, 1], 0) == []
```

### Question
What does the heap give you each time you take one out? When do you have to stop?

### Logic
1. Put all prices into a heap that gives the smallest first.
2. As long as the answer is shorter than k and the heap is not empty, move the top one to the answer.

### Code
```cpp
std::vector<int> cheapest(const std::vector<int>& prices, int k) {
    std::priority_queue<int, std::vector<int>, std::greater<int>> heap(prices.begin(), prices.end());
    std::vector<int> result;
    while (std::ssize(result) < k && !heap.empty()) {
        result.push_back(heap.top());
        heap.pop();
    }
    return result;
}
```
```cs
List<int> Cheapest(int[] prices, int k)
{
    PriorityQueue<int, int> heap = new();
    foreach (int p in prices) heap.Enqueue(p, p);
    List<int> result = [];
    while (result.Count < k && heap.Count > 0) result.Add(heap.Dequeue());
    return result;
}
```
```py
import heapq

def cheapest(prices, k):
    heap = list(prices)
    heapq.heapify(heap)
    result = []
    while len(result) < k and heap:
        result.append(heapq.heappop(heap))
    return result
```
Sorting everything and taking the first k is just as correct, and shorter. The heap wins when the list is huge and k is small, or when new prices keep coming.

## Top of the heap
easy | 3 | heap
kind: choice
part: Heap: always the smallest first

You push 5, 9 and 1 into each of these. What comes out first?

```choices
+ 9 from std::priority_queue<int> in C++, and 1 from heapq in Python | The two languages have opposite directions
- 5 from both, because it went in first | That would be a queue
- 1 from both, because a heap is always sorted upwards | In C++ the default is the largest one
- 1 from both, because it went in last | That would be a stack, and it is only by chance the smallest here
```

### Question
What is the default order in each language?

### Logic
1. C++: the largest is on top, unless you add `std::greater`.
2. Python: the smallest is on top.

### Code
If you mix this up, all your answers are turned around. One small test with three numbers shows it in seconds.

## Same pair again
medium | 8 | dictionary, counting
part: Dictionary: find by a key

Write a function that counts the pairs of equal numbers: how many pairs of places (i, j) with i before j hold the same number? In 1, 2, 1, 1 there are three. The list can have 100,000 numbers, so go through it only once.

```cpp given
#include <unordered_map>
#include <vector>
```
```cpp head
long long equal_pairs(const std::vector<int>& v)
```
```cpp tests
equal_pairs({1, 2, 1, 1}) == 3
equal_pairs({1, 2, 3}) == 0
equal_pairs({}) == 0
std::vector<int> many(100000, 7);
equal_pairs(many) == 4999950000
```
```cs head
long EqualPairs(int[] v)
```
```cs tests
EqualPairs([1, 2, 1, 1]) == 3
EqualPairs([1, 2, 3]) == 0
EqualPairs([]) == 0
int[] many = new int[100_000];
EqualPairs(many) == 4999950000
```
```py head
def equal_pairs(v):
```
```py tests
equal_pairs([1, 2, 1, 1]) == 3
equal_pairs([1, 2, 3]) == 0
equal_pairs([]) == 0
equal_pairs([7] * 100000) == 4999950000
```

### Question
A new 1 arrives, and you have seen two of them so far. How many new pairs does it make?

### Logic
1. A new number makes one pair with each equal number before it.
2. So for each number you need the count so far. That is a dictionary from the number to its count.
3. Add the old count to the answer, then raise the count by 1.

### Code
```cpp
long long equal_pairs(const std::vector<int>& v) {
    std::unordered_map<int, int> count;
    long long pairs = 0;
    for (int x : v) pairs += count[x]++;
    return pairs;
}
```
```cs
long EqualPairs(int[] v)
{
    Dictionary<int, int> count = [];
    long pairs = 0;
    foreach (int x in v)
    {
        int before = count.GetValueOrDefault(x);
        pairs += before;
        count[x] = before + 1;
    }
    return pairs;
}
```
```py
def equal_pairs(v):
    count = {}
    pairs = 0
    for x in v:
        pairs += count.get(x, 0)
        count[x] = count.get(x, 0) + 1
    return pairs
```
The inner loop asked "how many equal ones came before?". The dictionary knows it. The answer can be above 2 billion, so it needs a `long long` in C++ and a `long` in C#.
