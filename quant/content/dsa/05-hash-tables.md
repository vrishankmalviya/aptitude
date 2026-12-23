---
title: Hash tables from the inside
about: How a dictionary finds a key in one step, and when it suddenly does not
minutes: 30
---
A dictionary finds one symbol among a million in one step. This looks like magic, and it is only an array with a clever calculation. When you know how it works, you also know why it can be slow at the worst moment, why a key must not change, and what to say when an interviewer asks you to build one.

| Word | In plain words |
|---|---|
| hash function | Turns any key into a whole number, always the same one for the same key |
| bucket | One place in the array behind the dictionary |
| collision | Two different keys that want the same place |
| load factor | How full the array is: number of keys divided by number of places |

## From the key to its place

```py run
def hash_text(text):
    h = 0
    for ch in text:
        h = (h * 31 + ord(ch)) % 2**32
    return h

for symbol in ["AAPL", "MSFT", "F"]:
    h = hash_text(symbol)
    print(symbol, h, "place", h % 8)
```
```out
AAPL 2001436 place 4
MSFT 2375924 place 4
F 70 place 6
```

1. The hash function makes a large number out of the key.
2. The remainder of the division by the number of places gives the place.
3. Look there. No search, no matter how many keys there are.

A good hash function spreads similar keys far apart and is fast. All three languages bring one: `hash(x)` in Python, `std::hash<T>` in C++, `x.GetHashCode()` in C#. The numbers they return can change with the next start of the program, so never store them in a file.

## Two keys, one place

With 8 places and 9 keys, two must share a place. It happens much earlier than most people think. There are two ways to deal with it:

- **Chaining**: each place holds a short list of entries. C++ `std::unordered_map` and C# `Dictionary` do this.
- **Probing**: if the place is taken, try the next one. Python does this, and so do the fast hash tables in trading systems, because neighbours in memory are cheap.

```py run
places = [None] * 8

def put(key, value, start):
    i = start
    steps = 1
    while places[i] is not None and places[i][0] != key:
        i = (i + 1) % 8
        steps += 1
    places[i] = (key, value)
    return steps

print(put("A", 1, 6), put("B", 2, 6), put("C", 3, 7), put("A", 9, 6))
print(places)
```
```out
1 2 2 1
[('C', 3), None, None, None, None, None, ('A', 9), ('B', 2)]
```

The `start` place is given by hand here, so that you can see what happens: `B` wants 6 and lands at 7. `C` wants 7, finds B there, and goes round to 0. The second `A` finds its own entry and replaces the value.

Because of collisions the table stores the key next to the value and compares it. The hash only says where to begin.

## When it gets full

The fuller the table, the longer the search for a free place. So at a load factor of about 0.7 to 1 it takes an array of double the size, and **every** key gets a new place:

```py run
import random

def average_steps(load, size=4096):
    random.seed(1)
    taken = [False] * size
    steps = 0
    n = int(size * load)
    for _ in range(n):
        i = random.randrange(size)
        steps += 1
        while taken[i]:
            i = (i + 1) % size
            steps += 1
        taken[i] = True
    return steps / n

for load in [0.25, 0.5, 0.75, 0.95]:
    print(load, round(average_steps(load), 1))
```
```out
0.25 1.2
0.5 1.5
0.75 2.6
0.95 8.0
```

- With enough free places, one or two steps are the average. That is why a dictionary counts as O(1).
- The growing is one expensive step, like with a list. With ten million orders it takes a second or more, and in this second no order is sent. So reserve the space in the morning: `map.reserve(n)` in C++, `new Dictionary<K, V>(n)` in C#. Python has no such call.
- If somebody chooses keys that all want the same place, each look-up becomes O(n). Python and .NET mix a secret random number into the hash of texts against this.

## Keys of your own

Two rules for everything that is used as a key:

1. **Equal keys have the same hash.** Otherwise the table looks at the wrong place.
2. **A key never changes while it is in the table.** Otherwise it lies at the place of its old hash and is lost.

```py run
class Bad:
    def __init__(self, symbol):
        self.symbol = symbol
    def __eq__(self, other):
        return self.symbol == other.symbol
    def __hash__(self):
        return hash(self.symbol)

key = Bad("AAPL")
table = {key: 100}
key.symbol = "MSFT"
print(key in table, Bad("AAPL") in table, len(table))
```
```out
False False 1
```

The entry is still there, and nobody can find it. Use things that cannot change as keys:

| | Key made of several parts |
|---|---|
| Python | a tuple `(symbol, day)`, or `@dataclass(frozen=True)`. Lists are refused |
| C++ | a `struct` with `operator==` and a hash of your own |
| C# | a tuple `(symbol, day)` or a `record struct` |

Floating point numbers are bad keys: `0.1 + 0.2` and `0.3` are different keys. For prices, use the number of ticks.

## What it cannot do

A hash table knows nothing about neighbours. These questions need all keys, O(n):

- the smallest or largest key ("best price")
- all keys between two values
- the next key after this one ("last quote before 10:30")

For them you need order: a sorted array, a search tree or a heap. They come in the next modules.

# Practice

## Where does it land
easy | 5 | hashing, probing
kind: trace
part: From the key to its place

Whole numbers are their own hash here. What does this print?

```py trace
places = [None] * 5
for key in [12, 7, 20]:
    i = key % 5
    while places[i] is not None:
        i = (i + 1) % 5
    places[i] = key
print(places)
```
```out
[20, None, 12, 7, None]
```

### Question
Which place does each key want? Which one is already taken?

### Logic
1. 12 % 5 = 2: free.
2. 7 % 5 = 2: taken, so 3.
3. 20 % 5 = 0: free.

### Code
To find the 7 again, the search has to go the same way: begin at 2, see the 12, go on to 3. It stops at the first empty place.

## The hash that says nothing
easy | 4 | hashing
kind: choice
part: From the key to its place

A colleague writes a hash function for order ids like "2026-05-04-000123": it returns the first four digits as a number. The table is correct but terribly slow. Why?

```choices
- A hash must be larger than the number of places | The remainder makes every number fit.
- Numbers are not allowed as a hash | A hash is always a number.
+ All orders of a year get the same hash | They all want one place, and each look-up goes through all of them.
- Two equal ids get different hashes | Equal ids give equal digits. This rule is kept.
```

### Question
How many different values does this function give for a whole year of orders?

### Logic
1. One value, 2026.
2. So everything lies in one bucket, and the table has become a list.

### Code
A hash should use all parts of the key that differ. If you only return 0 for everything, the table still gives right answers. So tests do not find this mistake, only a measurement does.

## A dictionary of your own
hard | 16 | hashing, chaining
part: Two keys, one place

Build a hash table for texts and whole numbers without using a dictionary or a set. `put(key, value)` stores or replaces, `get(key)` returns the value or -1, `remove(key)` returns whether the key was there, and `count()` is the number of keys. It must stay fast with 20,000 keys, so it has to grow. A simple way: a list of buckets, each bucket a small list of pairs.

```py starter
class Table:
    def __init__(self):
        self.buckets = [[] for _ in range(8)]

    def put(self, key, value):
        pass

    def get(self, key):
        return -1

    def remove(self, key):
        return False

    def count(self):
        return 0
```
```py tests
t = Table()
for k, v in [("AAPL", 1), ("MSFT", 2), ("AAPL", 3)]: t.put(k, v)
[t.get("AAPL"), t.get("MSFT"), t.get("F")] == [3, 2, -1]
t.count() == 2
t.remove("AAPL") == True
t.remove("AAPL") == False
[t.get("AAPL"), t.count()] == [-1, 1]
big = Table()
within(0.6, lambda: [big.put(f"id{i}", i) for i in range(20000)])
all(big.get(f"id{i}") == i for i in range(20000))
big.count() == 20000
all(big.remove(f"id{i}") for i in range(0, 20000, 2))
all(big.get(f"id{i}") == (i if i % 2 else -1) for i in range(20000))  # the others are still there
```
```cpp starter
#include <string>
#include <utility>
#include <vector>

class Table {
    std::vector<std::vector<std::pair<std::string, int>>> buckets{8};

public:
    void put(const std::string& key, int value) {}
    int get(const std::string& key) const { return -1; }
    bool remove(const std::string& key) { return false; }
    int count() const { return 0; }
};
```
```cpp tests
Table t;
t.put("AAPL", 1); t.put("MSFT", 2); t.put("AAPL", 3);
t.get("AAPL") == 3
t.get("MSFT") == 2
t.get("F") == -1
t.count() == 2
t.remove("AAPL")
!t.remove("AAPL")
t.get("AAPL") == -1
t.count() == 1
Table big;
within(400, [&] { for (int i = 0; i < 20000; ++i) big.put("id" + std::to_string(i), i); })
bool all = true;
for (int i = 0; i < 20000; ++i) { all = all && big.get("id" + std::to_string(i)) == i; }
all
big.count() == 20000
for (int i = 0; i < 20000; i += 2) { all = all && big.remove("id" + std::to_string(i)); }
for (int i = 0; i < 20000; ++i) { all = all && big.get("id" + std::to_string(i)) == (i % 2 ? i : -1); }
all  // the others are still there
```
```cs starter
public class Table
{
    private List<(string key, int value)>[] buckets = [.. Enumerable.Range(0, 8).Select(_ => new List<(string, int)>())];

    public void Put(string key, int value) { }
    public int Get(string key) => -1;
    public bool Remove(string key) => false;
    public int Count() => 0;
}
```
```cs tests
var t = new Table();
t.Put("AAPL", 1); t.Put("MSFT", 2); t.Put("AAPL", 3);
t.Get("AAPL") == 3
t.Get("MSFT") == 2
t.Get("F") == -1
t.Count() == 2
t.Remove("AAPL")
!t.Remove("AAPL")
t.Get("AAPL") == -1
t.Count() == 1
var big = new Table();
Within(800, () => { for (int i = 0; i < 20000; i++) big.Put("id" + i, i); })
bool all = Enumerable.Range(0, 20000).All(i => big.Get("id" + i) == i);
all
big.Count() == 20000
bool gone = Enumerable.Range(0, 10000).All(i => big.Remove("id" + 2 * i));
gone
bool kept = Enumerable.Range(0, 20000).All(i => big.Get("id" + i) == (i % 2 == 1 ? i : -1));
kept
```

### Question
How do you get from a key to its bucket? What has to happen to all entries when the number of buckets changes?

### Logic
1. One helper: `bucket(key)` = the list at `hash(key) % number of buckets`.
2. `put`: look through the bucket. If the key is there, replace the value. Otherwise add the pair and count.
3. When there are more keys than buckets: make double the number of buckets and put every pair into its **new** place. The remainder is a different one now.
4. `get` and `remove` look only into one bucket.

### Code
```py
class Table:
    def __init__(self):
        self.buckets = [[] for _ in range(8)]
        self.n = 0

    def _bucket(self, key):
        return self.buckets[hash(key) % len(self.buckets)]

    def put(self, key, value):
        bucket = self._bucket(key)
        for pair in bucket:
            if pair[0] == key:
                pair[1] = value
                return
        bucket.append([key, value])
        self.n += 1
        if self.n > len(self.buckets):
            pairs = [p for b in self.buckets for p in b]
            self.buckets = [[] for _ in range(2 * len(self.buckets))]
            for pair in pairs:
                self._bucket(pair[0]).append(pair)

    def get(self, key):
        return next((v for k, v in self._bucket(key) if k == key), -1)

    def remove(self, key):
        bucket = self._bucket(key)
        for i, (k, _) in enumerate(bucket):
            if k == key:
                bucket[i] = bucket[-1]
                bucket.pop()
                self.n -= 1
                return True
        return False

    def count(self):
        return self.n
```
```cpp
#include <functional>
#include <string>
#include <utility>
#include <vector>

class Table {
    using Pair = std::pair<std::string, int>;
    std::vector<std::vector<Pair>> buckets{8};
    int n = 0;

    size_t place(const std::string& key) const { return std::hash<std::string>{}(key) % buckets.size(); }

public:
    void put(const std::string& key, int value) {
        for (Pair& p : buckets[place(key)])
            if (p.first == key) {
                p.second = value;
                return;
            }
        buckets[place(key)].push_back({key, value});
        if (++n <= static_cast<int>(buckets.size())) return;
        std::vector<std::vector<Pair>> old(2 * buckets.size());
        old.swap(buckets);
        for (auto& bucket : old)
            for (Pair& p : bucket) buckets[place(p.first)].push_back(std::move(p));
    }
    int get(const std::string& key) const {
        for (const Pair& p : buckets[place(key)])
            if (p.first == key) return p.second;
        return -1;
    }
    bool remove(const std::string& key) {
        auto& bucket = buckets[place(key)];
        for (Pair& p : bucket)
            if (p.first == key) {
                std::swap(p, bucket.back());
                bucket.pop_back();
                --n;
                return true;
            }
        return false;
    }
    int count() const { return n; }
};
```
```cs
public class Table
{
    private List<(string key, int value)>[] buckets = Empty(8);
    private int n;

    private static List<(string, int)>[] Empty(int size) => [.. Enumerable.Range(0, size).Select(_ => new List<(string, int)>())];

    private List<(string key, int value)> Bucket(string key) => buckets[(uint)key.GetHashCode() % buckets.Length];

    public void Put(string key, int value)
    {
        var bucket = Bucket(key);
        int i = bucket.FindIndex(p => p.key == key);
        if (i >= 0)
        {
            bucket[i] = (key, value);
            return;
        }
        bucket.Add((key, value));
        if (++n <= buckets.Length) return;
        var old = buckets;
        buckets = Empty(2 * old.Length);
        foreach (var pair in old.SelectMany(b => b)) Bucket(pair.key).Add(pair);
    }

    public int Get(string key)
    {
        foreach (var (k, v) in Bucket(key))
            if (k == key) return v;
        return -1;
    }

    public bool Remove(string key)
    {
        if (Bucket(key).RemoveAll(p => p.key == key) == 0) return false;
        n--;
        return true;
    }

    public int Count() => n;
}
```
In C#, `GetHashCode` can be negative, and so can the remainder. The cast to `uint` prevents an index of -3. Python's `%` never gives a negative result for a positive size.

## The key that vanished
medium | 7 | hashing, probing
kind: bug
part: Two keys, one place

A table with probing stores whole numbers. After removing one key, another one can no longer be found, although it is still in the array. The function `remove` puts a marker there, so that a search does not stop at the hole. Something else is wrong. Click the wrong line, then fix it.

```py given
SIZE = 8
EMPTY, GONE = "empty", "gone"

def fresh():
    return [EMPTY] * SIZE

def add(places, key):
    i = key % SIZE
    while places[i] not in (EMPTY, GONE):
        i = (i + 1) % SIZE
    places[i] = key
```
```py buggy
def find(places, key):
    i = key % SIZE
    for _ in range(SIZE):
        if places[i] == key:
            return i
        if places[i] in (EMPTY, GONE):  #!bug
            return -1
        i = (i + 1) % SIZE
    return -1

def remove(places, key):
    i = find(places, key)
    if i >= 0:
        places[i] = GONE
```
```py tests
p = fresh()
for k in [3, 11, 19]: add(p, k)
[find(p, 3), find(p, 11), find(p, 19)] == [3, 4, 5]
_ = remove(p, 11)
find(p, 19) == 5
find(p, 11) == -1
_ = add(p, 27)
find(p, 27) == 4  # the hole is used again
find(p, 35) == -1
_ = add(p, 8)
_ = remove(p, 8)  # it was at place 0
find(p, 8) == -1
```

### Question
A hole says "here was something once". What does this mean for the keys that came after it?

### Logic
1. 19 wanted place 3, found 3 and 4 taken, and landed at 5.
2. Now 4 is a hole. A search for 19 must go on across it.
3. Only a place that was never used may end the search.

### Code
```py
def find(places, key):
    i = key % SIZE
    for _ in range(SIZE):
        if places[i] == key:
            return i
        if places[i] == EMPTY:
            return -1
        i = (i + 1) % SIZE
    return -1

def remove(places, key):
    i = find(places, key)
    if i >= 0:
        places[i] = GONE
```
Such markers are called tombstones. Too many of them make every search long, so a table that removes a lot is rebuilt from time to time. An order book with millions of cancels per day is exactly this case.

## Late once a day
medium | 4 | hashing, latency
kind: choice
part: When it gets full

A gateway stores every open order in a `std::unordered_map`. Usually an insert takes 50 nanoseconds. At 10:42, one insert takes 300 milliseconds. The map then holds 1.4 million orders. What do you change?

```choices
- Use a better hash function, so that there are fewer collisions | The usual insert is fast, so the keys are spread well.
- Use `std::map` instead | It never rehashes, but every single step costs 20 comparisons and jumps in memory.
+ Call `reserve` for the whole day before the opening | The table gets its final size while nobody is waiting.
- Remove the old orders in the evening | They are gone in the evening anyway. The jump happens in the morning.
```

### Question
What does the table do when it has more keys than buckets, and how much work is this with 1.4 million keys?

### Logic
1. It takes a larger array and puts every key into a new bucket.
2. That is O(n) in the middle of the trading day.
3. With enough buckets from the start it never happens.

### Code
The same in C#: `new Dictionary<long, Order>(2_000_000)`. In the interview, say "O(1) on average, amortised, and O(n) in the worst case". Each of the three parts is a different effect.

## How full is it
easy | 3 | load factor
kind: number
part: When it gets full
answer: 16384
unit: places

A table starts with 8 places and doubles as soon as an insert would make it more than 3/4 full. How many places does it have after 10,000 inserts?

### Question
Which power of two is the first one whose 3/4 is at least 10,000?

### Logic
1. 8192 * 3/4 = 6144: too small.
2. 16384 * 3/4 = 12288: enough.

### Code
```py
size = 8
while 10_000 > size * 3 / 4:
    size *= 2
print(size)
```
More than a third of the places stays empty. A hash table pays for speed with memory.

## Volume per symbol and side
medium | 9 | hashing, custom keys
part: Keys of your own

Write `volume(trades)`: each trade is `(symbol, side, size)`. Return a table from the key (symbol and side together) to the total size. In C++ the key is a `struct Key`, and `std::unordered_map` needs to know when two keys are equal and how to hash one. Write both. In Python and C# a tuple does this for you.

```py starter
def volume(trades):
    return {}
```
```py tests
v = volume([("AAPL", "B", 100), ("AAPL", "S", 40), ("F", "B", 5), ("AAPL", "B", 1)])
v[("AAPL", "B")] == 101
v[("AAPL", "S")] == 40
v[("F", "B")] == 5
len(v) == 3
len(volume([])) == 0
```
```cpp starter
#include <string>
#include <unordered_map>
#include <vector>

struct Trade { std::string symbol; char side; int size; };

struct Key {
    std::string symbol;
    char side;
    bool operator==(const Key& other) const { return true; }  // when are they equal?
};

struct KeyHash {
    size_t operator()(const Key& k) const { return 0; }
};

std::unordered_map<Key, int, KeyHash> volume(const std::vector<Trade>& trades) {
    return {};
}
```
```cpp tests
auto v = volume({{"AAPL", 'B', 100}, {"AAPL", 'S', 40}, {"F", 'B', 5}, {"AAPL", 'B', 1}});
v[Key{"AAPL", 'B'}] == 101
v[Key{"AAPL", 'S'}] == 40
v[Key{"F", 'B'}] == 5
v.size() == 3u
volume({}).empty()
KeyHash h;
h(Key{"AAPL", 'B'}) == h(Key{"AAPL", 'B'})
h(Key{"AAPL", 'B'}) != h(Key{"AAPL", 'S'})
h(Key{"AAPL", 'B'}) != h(Key{"MSFT", 'B'})
```
```cs starter
Dictionary<(string symbol, char side), int> Volume(List<(string symbol, char side, int size)> trades)
{
    return [];
}
```
```cs tests
var v = Volume([("AAPL", 'B', 100), ("AAPL", 'S', 40), ("F", 'B', 5), ("AAPL", 'B', 1)]);
v.GetValueOrDefault(("AAPL", 'B')) == 101
v.GetValueOrDefault(("AAPL", 'S')) == 40
v.GetValueOrDefault(("F", 'B')) == 5
v.Count == 3
Volume([]).Count == 0
```

### Question
What makes two keys equal? How can one number contain both parts?

### Logic
1. Two keys are equal if both parts are equal. In C++20 `bool operator==(const Key&) const = default;` says exactly this.
2. Hash both parts and combine them so that each part changes the result: for example `h1 * 31 + h2`.
3. The rest is counting: add the size to the entry of the key, a new one starts with 0.

### Code
```py
def volume(trades):
    total = {}
    for symbol, side, size in trades:
        key = (symbol, side)
        total[key] = total.get(key, 0) + size
    return total
```
```cpp
#include <functional>
#include <string>
#include <unordered_map>
#include <vector>

struct Trade { std::string symbol; char side; int size; };

struct Key {
    std::string symbol;
    char side;
    bool operator==(const Key&) const = default;
};

struct KeyHash {
    size_t operator()(const Key& k) const {
        return std::hash<std::string>{}(k.symbol) * 31 + static_cast<size_t>(k.side);
    }
};

std::unordered_map<Key, int, KeyHash> volume(const std::vector<Trade>& trades) {
    std::unordered_map<Key, int, KeyHash> total;
    for (const Trade& t : trades) total[Key{t.symbol, t.side}] += t.size;
    return total;
}
```
```cs
Dictionary<(string symbol, char side), int> Volume(List<(string symbol, char side, int size)> trades)
{
    var total = new Dictionary<(string, char), int>();
    foreach (var (symbol, side, size) in trades)
        total[(symbol, side)] = total.GetValueOrDefault((symbol, side)) + size;
    return total;
}
```
A popular shortcut is the text `symbol + side` as the key. It makes a new text for each look-up, and "A" + "BC" and "AB" + "C" become the same key.

## Good key, bad key
easy | 4 | hashing, custom keys
kind: match
part: Keys of your own
labels: good key | bad key

Which of these is a good key for a dictionary?

```pairs
The price in ticks, a whole number => good key | Exact and cheap.
A price like 101.25 + 0.05 as a floating point number => bad key | A tiny rounding difference makes it another key.
The tuple (symbol, trading day) => good key | Both parts cannot change.
A position object whose quantity changes during the day, with the quantity in its hash => bad key | After the first change it cannot be found any more.
The order id from the exchange => good key | One order, one id, for ever.
```

### Question
Does it stay exactly the same as long as it is in the table? Do two that mean the same compare as equal?

### Logic
1. Whole numbers, texts and tuples of them: good.
2. Floating point numbers compare exactly, bit by bit: bad.
3. Everything that changes: bad.

### Code
If an object changes but has an id that does not, use the id as the key.

## The right question
easy | 4 | choosing a structure
kind: match
part: What it cannot do
labels: hash table | something sorted

What do you need to answer it fast?

```pairs
Where is order 81723? => hash table | One exact key.
What is the best bid now? => something sorted | The largest key. A hash table has to look at all of them.
Did we see this trade id before? => hash table | A set is enough.
What was the last quote before 10:30:00? => something sorted | A neighbour of a key that is not in the table itself.
How many levels are between 100 and 101? => something sorted | A range of keys.
```

### Question
Do you ask for one exact key, or for a neighbour, an end, or a range?

### Logic
1. Exact key: hash table.
2. Everything with "next to", "largest", "between": order.

### Code
An order book needs both at once: a table from id to order, and prices in order. This is not a contradiction. Many good designs are two structures that point into the same data.

## Dense numbers
medium | 5 | hashing, arrays
kind: choice
part: What it cannot do

An exchange numbers its 9,000 instruments from 1 to 9,000. For each message you look up the state of the instrument by this number. What is the fastest structure?

```choices
- A hash table from number to state | It works. But it calculates a hash, takes a remainder and compares keys for nothing.
+ An array with 9,001 places | The number is the place. One access, no collisions, no comparison.
- A sorted array with binary search | 13 steps for each message.
- A linked list in the order of the numbers | On average 4,500 steps.
```

### Question
What is the job of the hash function? Is there anything left to do for it here?

### Logic
1. A hash function turns a key into a place.
2. These keys are places already: small whole numbers without large gaps.

### Code
One empty place at 0 costs nothing. The same idea works for prices: place = (price - lowest price) in ticks. The fast order book at the end of this course is built this way.
