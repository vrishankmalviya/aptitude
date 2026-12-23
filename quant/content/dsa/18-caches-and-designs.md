---
title: Caches and small designs
about: Put two simple structures together and get one that can do everything at once
minutes: 35
---
"Design a class that can do A, B and C, each in constant time." This is a favourite type of question in interviews, and it is everyday work on a desk. No single structure can do it. The trick is nearly always the same: a dictionary that points **into** a second structure.

| Word | In plain words |
|---|---|
| cache | A small, fast store in front of something slow |
| hit, miss | The answer was in the cache, or it was not |
| evict | Throw something out because the cache is full |
| TTL | Time to live: how long an entry may be used |

## Two structures, one class

Each structure is good at one thing:

| You need | Use |
|---|---|
| Find by key | dictionary |
| Take out in the middle, move to the end | linked list |
| Pick by position | array |
| Smallest or oldest | heap, sorted structure |
| The last one at or before a time | sorted array with binary search |

Now combine. A cache must find by key **and** know which entry was not used for the longest time. So: a linked list in the order of use, and a dictionary from the key to the node. In Python, `OrderedDict` is exactly this pair:

```py run
from collections import OrderedDict

class Lru:
    def __init__(self, size):
        self.size, self.d = size, OrderedDict()

    def get(self, key):
        if key not in self.d:
            return None
        self.d.move_to_end(key)             # used just now
        return self.d[key]

    def put(self, key, value):
        self.d[key] = value
        self.d.move_to_end(key)
        if len(self.d) > self.size:
            self.d.popitem(last=False)      # the one at the front was not used for the longest time

c = Lru(2)
c.put("AAPL", 190); c.put("MSFT", 410)
c.get("AAPL")
c.put("XOM", 105)
print(list(c.d))
```
```out
['AAPL', 'XOM']
```

In C++ it is a `std::list` and an `std::unordered_map` with iterators. In C#, `LinkedList<T>` and `Dictionary` with `LinkedListNode<T>`. All operations are O(1).

The danger of all these designs: **two structures must always agree**. Every method that changes one must change the other. Write one private function for "remove", and use it everywhere.

## What to throw out

- **LRU**, least recently used: throw out what was not used for the longest time. The usual choice.
- **LFU**, least frequently used: throw out what was used the least often. Good if a few keys are popular all the time.
- **FIFO**: throw out the oldest entry. Very simple.

```py run
from collections import OrderedDict

def hits(keys, size, on_use):
    cache, count = OrderedDict(), 0
    for k in keys:
        if k in cache:
            count += 1
            if on_use: cache.move_to_end(k)
        else:
            cache[k] = 1
            if len(cache) > size: cache.popitem(last=False)
    return count

normal = list("ABACABADABACABAD") * 50
scan = [k for i in range(100) for k in ("A", "B", "A", "B", f"old{3 * i}", f"old{3 * i + 1}", f"old{3 * i + 2}")]
for name, keys in [("normal", normal), ("scan", scan)]:
    print(name, len(keys), "LRU:", hits(keys, 3, True), "FIFO:", hits(keys, 3, False))
```
```out
normal 800 LRU: 598 FIFO: 400
scan 700 LRU: 200 FIFO: 200
```

The second line shows the weak point of LRU. Somebody reads a lot of old data once, and all useful entries are pushed out. LFU keeps A and B in this case, and reaches 398 hits instead of 200. But LFU has its own weakness: yesterday's star stays for ever, because its counter is so high.

## Too old to use

A quote from two seconds ago may be worse than none. So store the time together with the value, and check it **when somebody reads**:

```py run
class Fresh:
    def __init__(self, ttl):
        self.ttl, self.d = ttl, {}

    def put(self, key, value, now):
        self.d[key] = (value, now + self.ttl)

    def get(self, key, now):
        value, end = self.d.get(key, (None, 0))
        return value if now < end else None

f = Fresh(ttl=5)
f.put("AAPL", 190, now=100)
print(f.get("AAPL", now=104), f.get("AAPL", now=105))
```
```out
190 None
```

The answer is right, but the memory is not: keys that nobody asks for stay for ever. If every entry lives equally long, the entries end in the order in which they were written. A queue is enough to clean up, and each entry costs O(1) once.

Pass the time as an argument, as here. A class that asks the clock itself cannot be tested, and cannot run over old data.

## What did we know then

Never overwrite, add a new version. For each key keep a list of `(time, value)`. The times only go up, so a binary search finds the last version at or before a time:

```py run
from bisect import bisect_right
from collections import defaultdict

times, values = defaultdict(list), defaultdict(list)
for t, key, v in [(9, "rate", 4.5), (12, "rate", 4.25), (15, "rate", 4.0)]:
    times[key].append(t)
    values[key].append(v)

def at(key, t):
    i = bisect_right(times[key], t)
    return values[key][i - 1] if i else None

print(at("rate", 8), at("rate", 12), at("rate", 14))
```
```out
None 4.25 4.25
```

This small class is the heart of every honest backtest: it can only answer with what was known at that time.

## One at random

Take a random element from a set, add and remove, all in O(1). A dictionary cannot pick by position, and an array cannot remove from the middle quickly. Together they can: to remove, move the **last** element into the hole.

```py run
items, place = ["A", "B", "C", "D"], {"A": 0, "B": 1, "C": 2, "D": 3}

def remove(x):
    i, last = place.pop(x), items.pop()
    if last != x:
        items[i] = last
        place[last] = i

remove("B")
print(items, place)
remove("C")
print(items, place)
```
```out
['A', 'D', 'C'] {'A': 0, 'C': 2, 'D': 1}
['A', 'D'] {'A': 0, 'D': 1}
```

"Swap with the last one, then drop the last one" is useful whenever the order of an array does not matter. Game engines and order pools live on it.

# Practice

## Which pair
easy | 5 | design
kind: match
part: Two structures, one class
labels: dictionary + linked list | dictionary + array | dictionary + heap | dictionary + sorted lists

The class must be fast in everything it does. Which pair fits?

```pairs
Find an entry by key, throw out the one that was not used for the longest time => dictionary + linked list | A use moves a node to the end, in constant time.
Add, remove, and pick one at random => dictionary + array | Only an array can jump to a random position.
Change the priority of a job, take the most important one => dictionary + heap | The dictionary knows where each job stands in the heap.
Value of a key at any time in the past => dictionary + sorted lists | Binary search in the versions of one key.
Cancel an order by id, serve the oldest one first => dictionary + linked list | The id leads to the node, and the node can be cut out.
```

### Question
Every pair has a dictionary for "find by key". What is the second need?

### Logic
1. Write down every operation the class needs.
2. "By key" is always the dictionary.
3. For the other operation, look at the table at the beginning of the lesson.

### Code
In an interview, say this aloud: "I need to find by key, so a dictionary. I also need the oldest one, so ...". This is most of the answer.

## Who is still there
easy | 4 | lru, trace
kind: choice
part: Two structures, one class

An LRU cache has room for three entries. The keys are used in this order: A, B, C, A, D, B. A miss puts the key into the cache. Which three keys are in the cache at the end?

```choices
- B, C, D | C was not used for the longest time when B came back.
+ A, D, B | D pushed out B, and then B pushed out C.
- A, B, C | D was used after C, so it cannot be the one that is missing.
- A, C, D | The last key used is always in the cache.
```

### Question
After the second A: in which order were the three used? Who is first in line when D arrives?

### Logic
1. A, B, C are in. A is used again, so the order is B, C, A.
2. D: B goes. Now C, A, D.
3. B is a miss again: C goes. Now A, D, B.

### Code
Note that B was thrown out just before it was needed. No rule that only looks at the past can prevent this.

## Does it pay off
easy | 3 | cache, average
kind: number
part: What to throw out
answer: 3
unit: microseconds

A hit costs 1 microsecond, a miss costs 101 microseconds. 98 percent of all calls are hits. What does a call cost on average?

### Question
How many of 100 calls are misses, and what do they cost together?

### Logic
1. 98 calls cost 98 microseconds together.
2. 2 calls cost 202 microseconds together.
3. 300 microseconds for 100 calls.

### Code
```py
print((98 * 1 + 2 * 101) / 100)
```
At 96 percent it would be 5. The few misses decide nearly everything, so "from 96 to 98 percent" is a big step, although it sounds small.

## The report that ruined the cache
easy | 3 | lru, lfu
kind: choice
part: What to throw out

A price service has an LRU cache for 1,000 symbols and 99 percent hits. Every evening at 6 a report reads 50,000 old symbols once. After that, the service is slow for a while. What is the best repair?

```choices
- A larger cache, with room for 2,000 symbols | The report also fills this one completely.
- Change the rule from LRU to FIFO | FIFO throws out the useful entries as well.
+ The report reads past the cache, without storing | They are never needed again, so they should not push anything out.
- Empty the whole cache right after the report | It holds nothing useful at that moment, but it does not get faster either.
```

### Question
Which entries does the report put into the cache, and will anybody ask for them again?

### Logic
1. 50,000 new entries go through 1,000 places. Nothing old survives.
2. The harm comes from storing them, not from reading them.

### Code
Good caches do this by themselves: a new key goes into a small waiting area and only moves to the main part when it is used a second time.

## Limited by weight
medium | 13 | lru, design
part: Two structures, one class

Files have different sizes. Write a cache with a limit for the **total size**, not for the number of entries. `get(name)` returns the size, or -1 for a miss. `put(name, size)` stores or replaces an entry. While the total is too large, throw out what was not used for the longest time. A file that is larger than the whole cache is not stored, and an older version of it is removed. Both calls count as a use.

```py starter
class FileCache:
    def __init__(self, limit):
        self.limit, self.d = limit, {}

    def get(self, name):
        return self.d.get(name, -1)

    def put(self, name, size):
        self.d[name] = size
```
```py tests
c = FileCache(10)
c.put("a", 4); c.put("b", 3); c.put("c", 3)
c.get("a") == 4
c.put("d", 5)
[c.get(x) for x in "abcd"] == [4, -1, -1, 5]  # b and c had to go
c.put("a", 1)
c.put("e", 4)
[c.get(x) for x in "ade"] == [1, 5, 4]  # exactly 10
c.put("d", 99)
[c.get(x) for x in "ade"] == [1, -1, 4]  # too large, and the old version is gone
c.put("f", 6)
[c.get(x) for x in "aef"] == [-1, 4, 6]
c.put("g", 10)
[c.get(x) for x in "efg"] == [-1, -1, 10]  # fits exactly
```
```cpp starter
#include <string>
#include <unordered_map>

class FileCache {
    int limit;
    std::unordered_map<std::string, int> d;

public:
    explicit FileCache(int limit) : limit(limit) {}
    int get(const std::string& name) { return d.contains(name) ? d[name] : -1; }
    void put(const std::string& name, int size) { d[name] = size; }
};
```
```cpp tests
FileCache c(10);
auto all = [&](std::vector<std::string> names) { std::vector<int> r; for (auto& n : names) r.push_back(c.get(n)); return r; };
c.put("a", 4); c.put("b", 3); c.put("c", 3);
c.get("a") == 4
c.put("d", 5);
all({"a", "b", "c", "d"}) == {4, -1, -1, 5}  // b and c had to go
c.put("a", 1);
c.put("e", 4);
all({"a", "d", "e"}) == {1, 5, 4}  // exactly 10
c.put("d", 99);
all({"a", "d", "e"}) == {1, -1, 4}  // too large, and the old version is gone
c.put("f", 6);
all({"a", "e", "f"}) == {-1, 4, 6}
c.put("g", 10);
all({"e", "f", "g"}) == {-1, -1, 10}  // fits exactly
```
```cs starter
public class FileCache(int limit)
{
    private readonly Dictionary<string, int> d = [];

    public int Get(string name) => d.GetValueOrDefault(name, -1);
    public void Put(string name, int size) => d[name] = size;
}
```
```cs tests
var c = new FileCache(10);
int[] All(string names) => [.. names.Select(n => c.Get(n.ToString()))];
c.Put("a", 4); c.Put("b", 3); c.Put("c", 3);
c.Get("a") == 4
c.Put("d", 5);
All("abcd") == [4, -1, -1, 5]  // b and c had to go
c.Put("a", 1);
c.Put("e", 4);
All("ade") == [1, 5, 4]  // exactly 10
c.Put("d", 99);
All("ade") == [1, -1, 4]  // too large, and the old version is gone
c.Put("f", 6);
All("aef") == [-1, 4, 6]
c.Put("g", 10);
All("efg") == [-1, -1, 10]  // fits exactly
```

### Question
How do you replace an entry without counting its old size? Which function would you like to have for this?

### Logic
1. A list in the order of use, a dictionary to its nodes, and the total size as one number.
2. Write `remove(name)`: takes the entry out of both structures and subtracts its size.
3. `put`: first remove the old version, if there is one. If the new size is above the limit, stop.
4. Append the new entry, add its size. While the total is above the limit, remove the first one in the list.
5. `get`: move the entry to the end.

### Code
```py
from collections import OrderedDict

class FileCache:
    def __init__(self, limit):
        self.limit, self.total, self.d = limit, 0, OrderedDict()

    def get(self, name):
        if name not in self.d:
            return -1
        self.d.move_to_end(name)
        return self.d[name]

    def put(self, name, size):
        self.total -= self.d.pop(name, 0)
        if size > self.limit:
            return
        self.d[name] = size
        self.total += size
        while self.total > self.limit:
            _, old = self.d.popitem(last=False)
            self.total -= old
```
```cpp
#include <list>
#include <string>
#include <unordered_map>
#include <utility>

class FileCache {
    int limit, total = 0;
    std::list<std::pair<std::string, int>> order;                                  // front: longest unused
    std::unordered_map<std::string, std::list<std::pair<std::string, int>>::iterator> at;

    void remove(const std::string& name) {
        auto it = at.find(name);
        if (it == at.end()) return;
        auto node = it->second;
        total -= node->second;
        at.erase(it);
        order.erase(node);                                                          // last: name may live inside the node
    }

public:
    explicit FileCache(int limit) : limit(limit) {}
    int get(const std::string& name) {
        auto it = at.find(name);
        if (it == at.end()) return -1;
        order.splice(order.end(), order, it->second);
        return it->second->second;
    }
    void put(const std::string& name, int size) {
        remove(name);
        if (size > limit) return;
        order.emplace_back(name, size);
        at[name] = std::prev(order.end());
        total += size;
        while (total > limit) remove(order.front().first);
    }
};
```
```cs
public class FileCache(int limit)
{
    private readonly LinkedList<(string name, int size)> order = new();       // first: longest unused
    private readonly Dictionary<string, LinkedListNode<(string name, int size)>> at = [];
    private int total;

    private void Remove(string name)
    {
        if (!at.Remove(name, out var node)) return;
        total -= node.Value.size;
        order.Remove(node);
    }

    public int Get(string name)
    {
        if (!at.TryGetValue(name, out var node)) return -1;
        order.Remove(node);
        order.AddLast(node);
        return node.Value.size;
    }

    public void Put(string name, int size)
    {
        Remove(name);
        if (size > limit) return;
        at[name] = order.AddLast((name, size));
        total += size;
        while (total > limit) Remove(order.First!.Value.name);
    }
}
```
In C++ be careful: `remove(order.front().first)` passes a reference to a text inside the node that is being deleted. So the node must be erased last.

## Never too old
medium | 6 | ttl, cache
kind: bug
part: Too old to use

An entry may be used for `ttl` seconds after it was **written**. Traders complain about old prices for popular symbols. Click the wrong line, then fix it.

```py buggy
class Fresh:
    def __init__(self, ttl):
        self.ttl, self.d = ttl, {}

    def put(self, key, value, now):
        self.d[key] = (value, now + self.ttl)

    def get(self, key, now):
        if key not in self.d:
            return None
        value, end = self.d[key]
        if now >= end:
            del self.d[key]
            return None
        self.d[key] = (value, now + self.ttl)  #!bug
        return value
```
```py tests
f = Fresh(5)
f.put("AAPL", 190, 0)
[f.get("AAPL", t) for t in (3, 4, 5, 6)] == [190, 190, None, None]
f.put("AAPL", 191, 7)
[f.get("AAPL", t) for t in (7, 11, 12)] == [191, 191, None]
f.get("XOM", 0) is None
```

### Question
A popular symbol is read every second. When does its entry end?

### Logic
1. Each read moves the end into the future.
2. With one read per second it never ends, although the price is hours old.
3. Only writing may set the end.

### Code
```py
class Fresh:
    def __init__(self, ttl):
        self.ttl, self.d = ttl, {}

    def put(self, key, value, now):
        self.d[key] = (value, now + self.ttl)

    def get(self, key, now):
        if key not in self.d:
            return None
        value, end = self.d[key]
        if now >= end:
            del self.d[key]
            return None
        return value
```
For logins the wrong version is wanted: whoever is active stays logged in. It is called sliding expiration. For prices it is a mistake that no test with one read will find.

## Seen this message before
medium | 11 | ttl, queue, design
part: Too old to use

A feed sometimes sends the same message twice. Write a class with `is_new(id, now)`: it returns `False` if the same id was accepted in the last `window` seconds (`now - time < window`), otherwise it accepts the id and returns `True`. Also `size()`: the number of stored ids. Ids that are too old must be deleted, otherwise the memory fills up during the day. Times never go down.

```py starter
class Filter:
    def __init__(self, window):
        self.seen = set()

    def is_new(self, id, now):
        if id in self.seen:
            return False
        self.seen.add(id)
        return True

    def size(self):
        return len(self.seen)
```
```py tests
f = Filter(10)
[f.is_new("a", 0), f.is_new("a", 9), f.is_new("a", 10), f.is_new("a", 19), f.is_new("a", 20)] == [True, False, True, False, True]
[f.is_new("b", 21), f.is_new("c", 25), f.size()] == [True, True, 3]
[f.is_new("d", 31), f.size()] == [True, 2]  # only c and d are left
g = Filter(5)
for i in range(10000): _ = g.is_new(i, i)
g.size() == 5
within(1.0, lambda: [g.is_new(-i, 10000 + i) for i in range(20000)])
```
```cpp starter
#include <unordered_set>

class Filter {
    std::unordered_set<int> seen;

public:
    explicit Filter(int window) {}
    bool is_new(int id, int now) { return seen.insert(id).second; }
    size_t size() const { return seen.size(); }
};
```
```cpp tests
Filter f(10);
std::vector<bool> r{f.is_new(1, 0), f.is_new(1, 9), f.is_new(1, 10), f.is_new(1, 19), f.is_new(1, 20)};
r == {true, false, true, false, true}
f.is_new(2, 21) == true
f.is_new(3, 25) == true
f.size() == 3u
f.is_new(4, 31) == true
f.size() == 2u  // only 3 and 4 are left
Filter g(5);
for (int i = 0; i < 10000; ++i) { g.is_new(i, i); }
g.size() == 5u
```
```cs starter
public class Filter(int window)
{
    private readonly HashSet<int> seen = [];

    public bool IsNew(int id, int now) => seen.Add(id);
    public int Size() => seen.Count;
}
```
```cs tests
var f = new Filter(10);
bool[] r = [f.IsNew(1, 0), f.IsNew(1, 9), f.IsNew(1, 10), f.IsNew(1, 19), f.IsNew(1, 20)];
r == [true, false, true, false, true]
f.IsNew(2, 21) == true
f.IsNew(3, 25) == true
f.Size() == 3
f.IsNew(4, 31) == true
f.Size() == 2  // only 3 and 4 are left
var g = new Filter(5);
for (int i = 0; i < 10_000; i++) { g.IsNew(i, i); }
g.Size() == 5
```

### Question
All ids live equally long. In which order do they become too old? Do you ever have to search?

### Logic
1. A set of the ids, and a queue of `(id, time)` in the order in which they were accepted.
2. At each call, first clean up: while the first one in the queue is too old, remove it from the queue and from the set.
3. Then: if the id is still in the set, return `False`. Otherwise put it into both.

### Code
```py
from collections import deque

class Filter:
    def __init__(self, window):
        self.window, self.seen, self.queue = window, set(), deque()

    def is_new(self, id, now):
        while self.queue and now - self.queue[0][1] >= self.window:
            self.seen.remove(self.queue.popleft()[0])
        if id in self.seen:
            return False
        self.seen.add(id)
        self.queue.append((id, now))
        return True

    def size(self):
        return len(self.seen)
```
```cpp
#include <queue>
#include <unordered_set>
#include <utility>

class Filter {
    int window;
    std::unordered_set<int> seen;
    std::queue<std::pair<int, int>> order;

public:
    explicit Filter(int window) : window(window) {}
    bool is_new(int id, int now) {
        while (!order.empty() && now - order.front().second >= window) {
            seen.erase(order.front().first);
            order.pop();
        }
        if (!seen.insert(id).second) return false;
        order.emplace(id, now);
        return true;
    }
    size_t size() const { return seen.size(); }
};
```
```cs
public class Filter(int window)
{
    private readonly HashSet<int> seen = [];
    private readonly Queue<(int id, int time)> order = new();

    public bool IsNew(int id, int now)
    {
        while (order.TryPeek(out var first) && now - first.time >= window)
        {
            seen.Remove(first.id);
            order.Dequeue();
        }
        if (!seen.Add(id)) return false;
        order.Enqueue((id, now));
        return true;
    }

    public int Size() => seen.Count;
}
```
Each id is added once and removed once, so a call costs O(1) on average, although it contains a loop. If the entries lived differently long, you would need a heap in place of the queue.

## The book as it was
medium | 11 | versions, binary search
part: What did we know then

Write a class for `n` price levels, all 0 at the start:

- `set(level, size)` changes a level.
- `snap()` takes a snapshot and returns its number: 0, 1, 2 and so on.
- `get(level, snap)` returns the size of the level at the moment of this snapshot.

There are 100,000 levels and many snapshots, and between two of them only a few levels change. So you cannot copy all levels each time.

```py starter
class Book:
    def __init__(self, n):
        self.now, self.snaps = [0] * n, []

    def set(self, level, size):
        self.now[level] = size

    def snap(self):
        self.snaps.append(self.now[:])
        return len(self.snaps) - 1

    def get(self, level, snap):
        return self.snaps[snap][level]
```
```py tests
b = Book(3)
b.set(0, 5)
b.snap() == 0
b.set(0, 6)
b.set(0, 7)
[b.snap(), b.snap()] == [1, 2]
b.set(0, 8)
b.set(2, 1)
[b.get(0, s) for s in (0, 1, 2)] == [5, 7, 7]
[b.get(1, 2), b.get(2, 2)] == [0, 0]
b.snap() == 3
[b.get(0, 3), b.get(2, 3), b.get(2, 0)] == [8, 1, 0]
big = Book(100000)
within(0.4, lambda: [(big.set(i % 50, i), big.snap()) for i in range(3000)])
[big.get(7, 6), big.get(7, 7), big.get(7, 56), big.get(7, 57), big.get(7, 2999)] == [0, 7, 7, 57, 2957]
```
```cpp starter
#include <vector>

class Book {
public:
    explicit Book(int n) {}
    void set(int level, int size) {}
    int snap() { return 0; }
    int get(int level, int snap) const { return 0; }
};
```
```cpp tests
Book b(3);
b.set(0, 5);
b.snap() == 0
b.set(0, 6);
b.set(0, 7);
b.snap() == 1
b.snap() == 2
b.set(0, 8);
b.set(2, 1);
std::vector<int>{b.get(0, 0), b.get(0, 1), b.get(0, 2)} == {5, 7, 7}
b.get(1, 2) == 0
b.get(2, 2) == 0
b.snap() == 3
std::vector<int>{b.get(0, 3), b.get(2, 3), b.get(2, 0)} == {8, 1, 0}
Book big(100000);
within(100, [&] { for (int i = 0; i < 3000; ++i) { big.set(i % 50, i); big.snap(); } })
std::vector<int>{big.get(7, 6), big.get(7, 7), big.get(7, 56), big.get(7, 57), big.get(7, 2999)} == {0, 7, 7, 57, 2957}
```
```cs starter
public class Book(int n)
{
    public void Set(int level, int size) { }
    public int Snap() => 0;
    public int Get(int level, int snap) => 0;
}
```
```cs tests
var b = new Book(3);
b.Set(0, 5);
b.Snap() == 0
b.Set(0, 6);
b.Set(0, 7);
b.Snap() == 1
b.Snap() == 2
b.Set(0, 8);
b.Set(2, 1);
new[] { b.Get(0, 0), b.Get(0, 1), b.Get(0, 2) } == [5, 7, 7]
b.Get(1, 2) == 0
b.Get(2, 2) == 0
b.Snap() == 3
new[] { b.Get(0, 3), b.Get(2, 3), b.Get(2, 0) } == [8, 1, 0]
var big = new Book(100_000);
for (int i = 0; i < 3000; i++) { big.Set(i % 50, i); big.Snap(); }
new[] { big.Get(7, 6), big.Get(7, 7), big.Get(7, 56), big.Get(7, 57), big.Get(7, 2999) } == [0, 7, 7, 57, 2957]
```

### Question
What does a snapshot really have to do, if every change is written down together with the number of the next snapshot?

### Logic
1. Keep a counter, the number of the next snapshot. `snap()` returns it and raises it by 1. Nothing else.
2. Each level has a list of versions `(snapshot number, size)`. At the start it is empty, which means 0.
3. `set`: if the last version has the current number already, overwrite it. Otherwise append.
4. `get`: binary search for the last version with a number at most `snap`.

### Code
```py
from bisect import bisect_right
from collections import defaultdict

class Book:
    def __init__(self, n):
        self.count, self.numbers, self.sizes = 0, defaultdict(list), defaultdict(list)

    def set(self, level, size):
        numbers, sizes = self.numbers[level], self.sizes[level]
        if numbers and numbers[-1] == self.count:
            sizes[-1] = size
        else:
            numbers.append(self.count)
            sizes.append(size)

    def snap(self):
        self.count += 1
        return self.count - 1

    def get(self, level, snap):
        if level not in self.numbers:
            return 0
        i = bisect_right(self.numbers[level], snap)
        return self.sizes[level][i - 1] if i else 0
```
```cpp
#include <algorithm>
#include <utility>
#include <vector>

class Book {
    int count = 0;
    std::vector<std::vector<std::pair<int, int>>> versions;

public:
    explicit Book(int n) : versions(n) {}
    void set(int level, int size) {
        auto& v = versions[level];
        if (!v.empty() && v.back().first == count) v.back().second = size;
        else v.emplace_back(count, size);
    }
    int snap() { return count++; }
    int get(int level, int snap) const {
        const auto& v = versions[level];
        auto it = std::ranges::upper_bound(v, snap, {}, &std::pair<int, int>::first);
        return it == v.begin() ? 0 : std::prev(it)->second;
    }
};
```
```cs
public class Book(int n)
{
    private readonly Dictionary<int, List<(int number, int size)>> versions = [];
    private int count;

    public void Set(int level, int size)
    {
        if (!versions.TryGetValue(level, out var v)) versions[level] = v = [];
        if (v.Count > 0 && v[^1].number == count) v[^1] = (count, size);
        else v.Add((count, size));
    }

    public int Snap() => count++;

    public int Get(int level, int snap)
    {
        if (!versions.TryGetValue(level, out var v)) return 0;
        int lo = 0, hi = v.Count;
        while (lo < hi)
        {
            int mid = (lo + hi) / 2;
            if (v[mid].number <= snap) lo = mid + 1;
            else hi = mid;
        }
        return lo == 0 ? 0 : v[lo - 1].size;
    }
}
```
Databases do the same for many users at once: each transaction sees the versions that were there when it began, and nobody has to wait.

## Exactly at that time
easy | 4 | versions, binary search
kind: trace
part: What did we know then

What does this print?

```py trace
from bisect import bisect_left, bisect_right
times = [9, 12, 15]
rates = [4.5, 4.25, 4.0]
for find in (bisect_right, bisect_left):
    print([rates[find(times, t) - 1] for t in (11, 12, 13)])
```
```out
[4.5, 4.25, 4.25]
[4.5, 4.5, 4.25]
```

### Question
Which times in the list are "at or before 12"? Which are "before 12"?

### Logic
1. `bisect_right` counts the times that are at most t. For 12 this is 2, so the second rate.
2. `bisect_left` counts the times that are smaller than t. For 12 this is 1, so the first rate.
3. For 11 and 13 both give the same.

### Code
Both are used. With `bisect_left` a value that is published at 12:00 is only known after 12:00. If you are not sure that your order could have used it, take this stricter version.

## Add, remove, pick
medium | 10 | array, hash map, interview
part: One at random

Write a class for a set of symbols: `add(x)` returns `False` if it is there already, `remove(x)` returns `False` if it is not there, and `pick(rand)` returns one of them, all equally likely. `rand(n)` returns a number from 0 to `n - 1`. All three in O(1).

```py starter
class Pool:
    def __init__(self):
        self.d = set()

    def add(self, x):
        if x in self.d: return False
        self.d.add(x)
        return True

    def remove(self, x):
        if x not in self.d: return False
        self.d.remove(x)
        return True

    def pick(self, rand):
        return sorted(self.d)[rand(len(self.d))]
```
```py tests
p = Pool()
[p.add("A"), p.add("B"), p.add("A"), p.add("C"), p.add("D")] == [True, True, False, True, True]
def everything(p, n): return sorted(p.pick(lambda size: i % size) for i in range(n))
everything(p, 4) == ["A", "B", "C", "D"]
[p.remove("B"), p.remove("B"), p.remove("X")] == [True, False, False]
everything(p, 3) == ["A", "C", "D"]
[p.remove("D"), p.add("B"), p.remove("A")] == [True, True, True]
everything(p, 2) == ["B", "C"]
[p.remove("C"), p.remove("B"), p.add("E")] == [True, True, True]
everything(p, 1) == ["E"]
big = Pool()
for i in range(20000): _ = big.add(i)
within(0.5, lambda: [(big.pick(lambda n: n // 3), big.remove(i)) for i in range(5000)])
```
```cpp starter
#include <functional>
#include <string>

class Pool {
public:
    bool add(const std::string& x) { return false; }
    bool remove(const std::string& x) { return false; }
    std::string pick(const std::function<int(int)>& rand) const { return ""; }
};
```
```cpp tests
Pool p;
auto everything = [&](int n) { std::string s; for (int i = 0; i < n; ++i) s += p.pick([i](int size) { return i % size; }); std::ranges::sort(s); return s; };
std::vector<bool>{p.add("A"), p.add("B"), p.add("A"), p.add("C"), p.add("D")} == {true, true, false, true, true}
everything(4) == "ABCD"
std::vector<bool>{p.remove("B"), p.remove("B"), p.remove("X")} == {true, false, false}
everything(3) == "ACD"
std::vector<bool>{p.remove("D"), p.add("B"), p.remove("A")} == {true, true, true}
everything(2) == "BC"
std::vector<bool>{p.remove("C"), p.remove("B"), p.add("E")} == {true, true, true}
everything(1) == "E"
```
```cs starter
public class Pool
{
    public bool Add(string x) => false;
    public bool Remove(string x) => false;
    public string Pick(Func<int, int> rand) => "";
}
```
```cs tests
var p = new Pool();
string Everything(int n) => string.Concat(Enumerable.Range(0, n).Select(i => p.Pick(size => i % size)).Order());
new[] { p.Add("A"), p.Add("B"), p.Add("A"), p.Add("C"), p.Add("D") } == [true, true, false, true, true]
Everything(4) == "ABCD"
new[] { p.Remove("B"), p.Remove("B"), p.Remove("X") } == [true, false, false]
Everything(3) == "ACD"
new[] { p.Remove("D"), p.Add("B"), p.Remove("A") } == [true, true, true]
Everything(2) == "BC"
new[] { p.Remove("C"), p.Remove("B"), p.Add("E") } == [true, true, true]
Everything(1) == "E"
```

### Question
Removing from the middle of an array leaves a hole. Which element can fill it without moving all the others?

### Logic
1. An array with the elements, and a dictionary from the element to its place.
2. `add`: append, and write down the place.
3. `remove`: put the last element into the place of the removed one, write down its new place, then drop the last place of the array.
4. Check the special case: the removed element **is** the last one.

### Code
```py
class Pool:
    def __init__(self):
        self.items, self.place = [], {}

    def add(self, x):
        if x in self.place:
            return False
        self.place[x] = len(self.items)
        self.items.append(x)
        return True

    def remove(self, x):
        if x not in self.place:
            return False
        i, last = self.place.pop(x), self.items.pop()
        if last != x:
            self.items[i] = last
            self.place[last] = i
        return True

    def pick(self, rand):
        return self.items[rand(len(self.items))]
```
```cpp
#include <functional>
#include <string>
#include <unordered_map>
#include <vector>

class Pool {
    std::vector<std::string> items;
    std::unordered_map<std::string, size_t> place;

public:
    bool add(const std::string& x) {
        if (!place.try_emplace(x, items.size()).second) return false;
        items.push_back(x);
        return true;
    }
    bool remove(const std::string& x) {
        auto it = place.find(x);
        if (it == place.end()) return false;
        size_t i = it->second;
        items[i] = items.back();
        place[items[i]] = i;                    // when x is the last one, the next line removes it anyway
        place.erase(x);
        items.pop_back();
        return true;
    }
    std::string pick(const std::function<int(int)>& rand) const {
        return items[rand(static_cast<int>(items.size()))];
    }
};
```
```cs
public class Pool
{
    private readonly List<string> items = [];
    private readonly Dictionary<string, int> place = [];

    public bool Add(string x)
    {
        if (!place.TryAdd(x, items.Count)) return false;
        items.Add(x);
        return true;
    }

    public bool Remove(string x)
    {
        if (!place.Remove(x, out int i)) return false;
        string last = items[^1];
        items.RemoveAt(items.Count - 1);
        if (last != x)
        {
            items[i] = last;
            place[last] = i;
        }
        return true;
    }

    public string Pick(Func<int, int> rand) => items[rand(items.Count)];
}
```
The random function comes from outside. So a test can give fixed numbers, and a simulation can be repeated exactly.

## Mind the hole
easy | 3 | array, swap
kind: number
part: One at random
answer: 2
unit: elements

An array holds 1,000,000 order ids, and their order does not matter. You remove the id at place 17 in the way of this lesson. How many elements of the array are read or written at most?

### Question
Which two places does the trick touch?

### Logic
1. The last element is read.
2. It is written to place 17. Everything else stays where it is.

### Code
```py
print(len({17, 999_999}))
```
With `del items[17]` nearly a million elements move one place to the left.

## The least often used
hard | 16 | lfu, design, interview
part: What to throw out

Write an LFU cache for `size` entries (at least 1). `get(key)` returns the value or -1. `put(key, value)` stores or replaces. Both count as a use of the key. If a new key does not fit, throw out the key with the fewest uses. If several have the fewest, throw out the one of them that was not used for the longest time. All in O(1).

```py starter
class Lfu:
    def __init__(self, size):
        self.d = {}

    def get(self, key):
        return self.d.get(key, -1)

    def put(self, key, value):
        self.d[key] = value
```
```py tests
c = Lfu(2)
c.put("A", 1); c.put("B", 2)
c.get("A") == 1
c.put("C", 3)
[c.get("B"), c.get("C")] == [-1, 3]  # B had one use, A had two
c.put("D", 4)
[c.get("A"), c.get("C"), c.get("D")] == [-1, 3, 4]  # A and C had two each, A was used earlier
c.put("D", 5)
c.put("E", 6)
[c.get("C"), c.get("D"), c.get("E")] == [-1, 5, 6]  # C and D had three each, C was used earlier
one = Lfu(1)
one.put("A", 1); one.put("A", 2)
one.get("A") == 2
one.put("B", 3)
[one.get("A"), one.get("B")] == [-1, 3]
big = Lfu(3000)
within(1.0, lambda: [(big.put(i, i), big.get(i // 2)) for i in range(15000)])
```
```cpp starter
#include <string>

class Lfu {
public:
    explicit Lfu(int size) {}
    int get(const std::string& key) { return -1; }
    void put(const std::string& key, int value) {}
};
```
```cpp tests
Lfu c(2);
auto all = [&](std::string keys) { std::vector<int> r; for (char k : keys) r.push_back(c.get(std::string(1, k))); return r; };
c.put("A", 1); c.put("B", 2);
c.get("A") == 1
c.put("C", 3);
all("BC") == {-1, 3}  // B had one use, A had two
c.put("D", 4);
all("ACD") == {-1, 3, 4}  // A and C had two each, A was used earlier
c.put("D", 5);
c.put("E", 6);
all("CDE") == {-1, 5, 6}  // C and D had three each, C was used earlier
Lfu one(1);
one.put("A", 1); one.put("A", 2);
one.get("A") == 2
one.put("B", 3);
one.get("A") == -1
one.get("B") == 3
```
```cs starter
public class Lfu(int size)
{
    public int Get(string key) => -1;
    public void Put(string key, int value) { }
}
```
```cs tests
var c = new Lfu(2);
int[] All(string keys) => [.. keys.Select(k => c.Get(k.ToString()))];
c.Put("A", 1); c.Put("B", 2);
c.Get("A") == 1
c.Put("C", 3);
All("BC") == [-1, 3]  // B had one use, A had two
c.Put("D", 4);
All("ACD") == [-1, 3, 4]  // A and C had two each, A was used earlier
c.Put("D", 5);
c.Put("E", 6);
All("CDE") == [-1, 5, 6]  // C and D had three each, C was used earlier
var one = new Lfu(1);
one.Put("A", 1); one.Put("A", 2);
one.Get("A") == 2
one.Put("B", 3);
one.Get("A") == -1
one.Get("B") == 3
```

### Question
Think of one waiting line per number of uses. What happens to a key when it is used? How do you know which line has the smallest number without searching?

### Logic
1. A dictionary from the key to its value and number of uses.
2. For each number of uses, an ordered group of keys: the one that was not used for the longest time is first.
3. A use moves the key from group n to the end of group n + 1. If group n was the smallest one and is now empty, the smallest is n + 1.
4. A new key when the cache is full: throw out the first key of the smallest group. Then the new key goes into group 1, and the smallest is 1.

### Code
```py
from collections import OrderedDict, defaultdict

class Lfu:
    def __init__(self, size):
        self.size, self.least = size, 0
        self.data, self.groups = {}, defaultdict(OrderedDict)      # key -> (value, uses)

    def _use(self, key, value):
        uses = self.data[key][1]
        del self.groups[uses][key]
        if not self.groups[uses]:
            del self.groups[uses]
            if self.least == uses:
                self.least += 1
        self.groups[uses + 1][key] = True
        self.data[key] = (value, uses + 1)

    def get(self, key):
        if key not in self.data:
            return -1
        value = self.data[key][0]
        self._use(key, value)
        return value

    def put(self, key, value):
        if key in self.data:
            return self._use(key, value)
        if len(self.data) == self.size:
            old, _ = self.groups[self.least].popitem(last=False)
            del self.data[old]
        self.data[key] = (value, 1)
        self.groups[1][key] = True
        self.least = 1
```
```cpp
#include <list>
#include <string>
#include <unordered_map>

class Lfu {
    struct Entry { int value, uses; std::list<std::string>::iterator at; };
    size_t size;
    int least = 0;
    std::unordered_map<std::string, Entry> data;
    std::unordered_map<int, std::list<std::string>> groups;

    void use(Entry& e) {
        auto& from = groups[e.uses];
        auto& to = groups[e.uses + 1];
        to.splice(to.end(), from, e.at);              // the iterator stays valid
        if (from.empty()) {
            groups.erase(e.uses);
            if (least == e.uses) ++least;
        }
        ++e.uses;
    }

public:
    explicit Lfu(int size) : size(size) {}
    int get(const std::string& key) {
        auto it = data.find(key);
        if (it == data.end()) return -1;
        use(it->second);
        return it->second.value;
    }
    void put(const std::string& key, int value) {
        if (auto it = data.find(key); it != data.end()) {
            it->second.value = value;
            use(it->second);
            return;
        }
        if (data.size() == size) {
            data.erase(groups[least].front());
            groups[least].pop_front();
        }
        auto& first = groups[least = 1];
        first.push_back(key);
        data[key] = {value, 1, std::prev(first.end())};
    }
};
```
```cs
public class Lfu(int size)
{
    private class Entry
    {
        public int Value, Uses = 1;
        public required LinkedListNode<string> Node;
    }

    private readonly Dictionary<string, Entry> data = [];
    private readonly Dictionary<int, LinkedList<string>> groups = [];
    private int least;

    private LinkedList<string> Group(int uses) =>
        groups.TryGetValue(uses, out var g) ? g : groups[uses] = new LinkedList<string>();

    private void Use(Entry e)
    {
        var from = groups[e.Uses];
        from.Remove(e.Node);
        if (from.Count == 0)
        {
            groups.Remove(e.Uses);
            if (least == e.Uses) least++;
        }
        Group(++e.Uses).AddLast(e.Node);
    }

    public int Get(string key)
    {
        if (!data.TryGetValue(key, out var e)) return -1;
        Use(e);
        return e.Value;
    }

    public void Put(string key, int value)
    {
        if (data.TryGetValue(key, out var e))
        {
            e.Value = value;
            Use(e);
            return;
        }
        if (data.Count == size)
        {
            data.Remove(groups[least].First!.Value);
            groups[least].RemoveFirst();
        }
        least = 1;
        data[key] = new Entry { Value = value, Node = Group(1).AddLast(key) };
    }
}
```
Why may you simply add 1 to `least`? The key that emptied the group has just moved to the next one, so that group is not empty. No search is needed.
