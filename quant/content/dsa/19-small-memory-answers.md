---
title: Good answers with little memory
about: Counting, finding and measuring streams that are too large to store
minutes: 30
---
An options feed sends billions of messages a day. You want to know which ids were seen, which contracts are the busiest, and what the 99th percentile of the latency is. The exact answers need gigabytes. If a small, known error is allowed, a few kilobytes are enough.

| Structure | Question | Its mistake |
|---|---|---|
| Bloom filter | Have I seen this? | sometimes says yes by mistake, never says no by mistake |
| count-min sketch | How often did I see this? | sometimes too high, never too low |
| heavy hitters | Which are the most frequent? | may keep a few that are not |
| buckets | What is the 99th percentile? | off by a few percent |

The direction of the mistake is the most important thing to know about each of them.

## Probably seen

A **Bloom filter** is a row of bits, all 0. To add an element, calculate three hash values and set these three bits. To ask, look at the same three bits. If one of them is 0, the element was never added:

```py run
import hashlib

BITS = 64
def places(x):
    h = hashlib.sha256(x.encode()).digest()
    return [int.from_bytes(h[4 * i:4 * i + 4]) % BITS for i in range(3)]

bits = 0
for order_id in ["A1", "B2", "C3", "D4", "E5"]:
    for p in places(order_id):
        bits |= 1 << p

seen = lambda x: all(bits >> p & 1 for p in places(x))
print(f"{bits:064b}")
print(seen("B2"), seen("Z9"))
wrong = sum(seen(f"new{i}") for i in range(10000))
print("wrong yes:", wrong, "of 10000")
```
```out
0000010000100101100000000010100100000100010100100100010001000000
True False
wrong yes: 129 of 10000
```

Five elements in 8 bytes, whatever their length. "No" is certain. "Yes" means "probably", because the three bits may come from other elements. With 10 bits per element and 7 hash functions, about 1 percent of the answers are a wrong yes.

It is used **in front of** something slow: "Is this key in the file at all?" If the filter says no, you save the way to the disk. If it says yes, you look, and a mistake only costs time. You cannot remove an element, because its bits may belong to others too.

## Probably so many

A **count-min sketch** has several rows of counters. Each row has its own hash function. To count, add 1 in each row. To ask, take the **smallest** of the counters, because it has the fewest strangers in it:

```py run
import hashlib

ROWS, WIDTH = 3, 20
def place(row, x):
    return int.from_bytes(hashlib.sha256(f"{row}/{x}".encode()).digest()[:4]) % WIDTH

table = [[0] * WIDTH for _ in range(ROWS)]
stream = ["AAPL"] * 50 + ["MSFT"] * 30 + [f"S{i}" for i in range(40)]
for x in stream:
    for row in range(ROWS):
        table[row][place(row, x)] += 1

for x in ["AAPL", "MSFT", "S7", "never"]:
    print(x, [table[r][place(r, x)] for r in range(ROWS)], "->", min(table[r][place(r, x)] for r in range(ROWS)))
```
```out
AAPL [54, 50, 52] -> 50
MSFT [31, 33, 33] -> 31
S7 [2, 33, 33] -> 2
never [31, 33, 1] -> 1
```

The large ones are nearly exact, the small ones are drowned in noise. So use it for the question "which ones are large".

## The most frequent ones

Is there one element that makes up **more than half** of the stream? One counter is enough. Different elements cancel each other out, and the majority survives:

```py run
candidate, count = None, 0
for x in "ABACABAAD":
    if count == 0:
        candidate = x
    count += 1 if x == candidate else -1
    print(x, candidate, count)
```
```out
A A 1
B A 0
A A 1
C A 0
A A 1
B A 0
A A 1
A A 2
D A 1
```

The candidate is only certain if a majority exists. So count it in a second pass, if you can.

With `k - 1` counters the same idea finds every element that makes up more than 1/k of the stream: a new element without a free counter lowers **all** counters by 1. This is the method of Misra and Gries.

## Percentiles from buckets

The mean of the latency tells you little, you want the 99th percentile. Do not store all values. Count them in buckets whose borders grow by a factor. With factor 1.1, each answer is off by at most 10 percent, and about 240 buckets cover everything from 1 nanosecond to 10 seconds:

```py run
import math

FACTOR = 1.1
buckets = {}
values = [i * i % 9973 + 1 for i in range(100000)]
for v in values:
    b = math.ceil(math.log(v, FACTOR))
    buckets[b] = buckets.get(b, 0) + 1

def percentile(p):
    left = p * len(values)
    for b in sorted(buckets):
        left -= buckets[b]
        if left <= 0:
            return FACTOR ** b                    # upper border of the bucket

exact = sorted(values)
for p in (0.5, 0.99):
    print(p, round(percentile(p)), "exact", exact[int(p * len(values)) - 1])
print(len(buckets), "buckets")
```
```out
0.5 5313 exact 4984
0.99 10354 exact 9870
73 buckets
```

Another great advantage: the buckets of ten servers can simply be **added**. Percentiles themselves cannot be averaged. The mean of ten 99th percentiles is not the 99th percentile of anything.

# Practice

## Which mistake can happen
easy | 5 | sketches
kind: match
part: Probably seen
labels: possible | impossible

```pairs
A Bloom filter says yes, but the element was never added => possible | Its bits were set by other elements.
A Bloom filter says no, but the element was added => impossible | Adding sets all its bits, and bits never go back to 0.
A count-min sketch says 12, the truth is 9 => possible | Others landed on the same counters.
A count-min sketch says 9, the truth is 12 => impossible | Each of the 12 raised all its counters.
A percentile from buckets with factor 1.1 is 5 percent too high => possible | The answer is a border of the bucket, not the value itself.
```

Can this happen?

### Question
Which operations ever make a bit or a counter smaller?

### Logic
1. None. So mistakes only go upwards.
2. Too many bits set: a wrong yes. Counter too high: a number that is too large.

### Code
Before using one of these structures, ask: what happens at a wrong yes? For "skip the disk" it is harmless. For "this trade was booked already, ignore it" it loses a trade.

## Build the filter
medium | 10 | bloom filter
part: Probably seen

Write a Bloom filter with `size` bits. The `k` places for an element come from the given function `places(x, k, size)`. `add(x)` sets the bits, `maybe(x)` returns whether all of them are set. Also `full()`: the share of bits that are 1. Use a compact store: about one bit per place, not a list of numbers.

```py given
def places(x, k, size):
    h, out = 1469598103934665603, []
    for c in str(x).encode():
        h = (h ^ c) * 1099511628211 % 2**64
    step = (h >> 32) | 1
    return [(h + i * step) % 2**64 % size for i in range(k)]
```
```py starter
class Bloom:
    def __init__(self, size, k):
        self.size, self.k = size, k

    def add(self, x):
        pass

    def maybe(self, x):
        return True

    def full(self):
        return 0.0
```
```py tests
b = Bloom(1000, 4)
b.maybe("A1") == False
b.full() == 0
b.add("A1")
b.maybe("A1") == True
b.full() == len(set(places("A1", 4, 1000))) / 1000
for i in range(100): b.add(f"id{i}")
all(b.maybe(f"id{i}") for i in range(100))
wrong = sum(b.maybe(f"other{i}") for i in range(3000)) / 3000
0.002 < wrong < 0.03  # ten bits per element, four places
0.28 < b.full() < 0.38
import sys
c = Bloom(80000, 3)
c.add("x")
sum(sys.getsizeof(v) for v in vars(c).values()) < 40000  # a list of 80,000 numbers is too large
```
```cpp given
#include <cstdint>
#include <string>
#include <vector>

std::vector<size_t> places(const std::string& x, int k, size_t size) {
    std::uint64_t h = 1469598103934665603ULL;
    for (unsigned char c : x) h = (h ^ c) * 1099511628211ULL;
    std::uint64_t step = (h >> 32) | 1;
    std::vector<size_t> out;
    for (int i = 0; i < k; ++i) out.push_back((h + i * step) % size);
    return out;
}
```
```cpp starter
class Bloom {
public:
    Bloom(size_t size, int k) {}
    void add(const std::string& x) {}
    bool maybe(const std::string& x) const { return true; }
    double full() const { return 0; }
};
```
```cpp tests
Bloom b(1000, 4);
b.maybe("A1") == false
b.full() == 0.0
b.add("A1");
b.maybe("A1") == true
b.full() > 0.0009
b.full() < 0.0041
for (int i = 0; i < 100; ++i) { b.add("id" + std::to_string(i)); }
bool good = true;
for (int i = 0; i < 100; ++i) { good = good && b.maybe("id" + std::to_string(i)); }
good
int wrong = 0;
for (int i = 0; i < 3000; ++i) { wrong += b.maybe("other" + std::to_string(i)); }
wrong > 6
wrong < 90
b.full() > 0.28
b.full() < 0.38
```
```cs given
int[] Places(string x, int k, int size)
{
    ulong h = 1469598103934665603;
    foreach (char c in x) h = unchecked((h ^ c) * 1099511628211);
    ulong step = (h >> 32) | 1;
    return [.. Enumerable.Range(0, k).Select(i => (int)(unchecked(h + (ulong)i * step) % (ulong)size))];
}
```
```cs starter
public class Bloom(int size, Func<string, int[]> places)
{
    public void Add(string x) { }
    public bool Maybe(string x) => true;
    public double Full() => 0;
}
```
```cs tests
var b = new Bloom(1000, x => Places(x, 4, 1000));
b.Maybe("A1") == false
b.Full() == 0.0
b.Add("A1");
b.Maybe("A1") == true
b.Full() == Places("A1", 4, 1000).Distinct().Count() / 1000.0
for (int i = 0; i < 100; i++) { b.Add($"id{i}"); }
Enumerable.Range(0, 100).All(i => b.Maybe($"id{i}"))
double wrong = Enumerable.Range(0, 3000).Count(i => b.Maybe($"other{i}")) / 3000.0;
wrong > 0.002 && wrong < 0.03
b.Full() > 0.28 && b.Full() < 0.38
```

### Question
In which byte is bit number 1234, and at which place inside this byte?

### Logic
1. An array of bytes with `size / 8` places, rounded up.
2. Bit p is in byte `p // 8`, at place `p % 8`. Set it with `|= 1 << (p % 8)`.
3. `maybe`: all bits are set. As soon as one is 0, the answer is no.
4. `full`: count the ones, divide by `size`.

### Code
```py
class Bloom:
    def __init__(self, size, k):
        self.size, self.k, self.bits = size, k, bytearray((size + 7) // 8)

    def add(self, x):
        for p in places(x, self.k, self.size):
            self.bits[p // 8] |= 1 << p % 8

    def maybe(self, x):
        return all(self.bits[p // 8] >> p % 8 & 1 for p in places(x, self.k, self.size))

    def full(self):
        return int.from_bytes(self.bits).bit_count() / self.size
```
```cpp
#include <algorithm>

class Bloom {
    std::vector<bool> bits;                       // one bit per place
    int k;

public:
    Bloom(size_t size, int k) : bits(size), k(k) {}
    void add(const std::string& x) {
        for (size_t p : places(x, k, bits.size())) bits[p] = true;
    }
    bool maybe(const std::string& x) const {
        return std::ranges::all_of(places(x, k, bits.size()), [&](size_t p) { return bits[p]; });
    }
    double full() const { return static_cast<double>(std::ranges::count(bits, true)) / bits.size(); }
};
```
```cs
public class Bloom(int size, Func<string, int[]> places)
{
    private readonly System.Collections.BitArray bits = new(size);

    public void Add(string x)
    {
        foreach (int p in places(x)) bits[p] = true;
    }

    public bool Maybe(string x) => places(x).All(p => bits[p]);

    public double Full() => bits.Cast<bool>().Count(b => b) / (double)size;
}
```
The share of a wrong yes is about `full ** k`. When the filter is half full, it is at its best. After that it gets worse quickly, so choose the size for the largest number of elements you expect.

## Where to put the filter
easy | 3 | bloom filter
kind: choice
part: Probably seen

For which task is a Bloom filter alone the wrong tool?

```choices
- Before looking for a key in 40 files, skip the files that cannot contain it | A wrong yes only costs one look too many.
- Before asking a remote server for a symbol, skip unknown symbols | The server gives the final answer.
+ Throw away a trade message if its id was seen before | A wrong yes throws away a real trade, and nobody notices.
- Estimate how many different words a text has | Not exact, but the number of set bits gives a usable estimate.
```

### Question
In which of these tasks does a wrong yes do harm that is not repaired later?

### Logic
1. In front of an exact check, a wrong yes only costs time.
2. Without an exact check behind it, a wrong yes becomes a wrong result.

### Code
One percent sounds small. Out of 20 million trades, it is 200,000 lost ones. If a "yes" has consequences, check it exactly.

## Bits per element
easy | 3 | bloom filter
kind: number
part: Probably seen
answer: 12.5
unit: megabytes

You want to remember 10 million ids with about 1 percent wrong yes, which takes 10 bits per id. How many megabytes is this? (1 megabyte = 1,000,000 bytes)

### Question
How many bits are there in total, and how many of them fit into a byte?

### Logic
1. 10 million * 10 bits = 100 million bits.
2. 8 bits per byte: 12.5 million bytes.

### Code
```py
print(10_000_000 * 10 / 8 / 1_000_000)
```
A Python set with the same ids as text takes more than a gigabyte.

## Count in a few kilobytes
medium | 10 | count-min sketch
part: Probably so many

Write a count-min sketch with `rows` rows of `width` counters. The place of `x` in a row comes from the given function `place(row, x, width)`. Methods: `add(x, n)` counts x n times, `count(x)` gives the estimate, and `merge(other)` adds the counts of another sketch with the same size.

```py given
def place(row, x, width):
    h = 1469598103934665603 + row * 7919
    for c in str(x).encode():
        h = (h ^ c) * 1099511628211 % 2**64
    return (h >> 17) % width
```
```py starter
class Sketch:
    def __init__(self, rows, width):
        self.rows, self.width = rows, width

    def add(self, x, n):
        pass

    def count(self, x):
        return 0

    def merge(self, other):
        pass
```
```py tests
s = Sketch(4, 200)
s.add("AAPL", 500)
s.add("AAPL", 20)
[s.count("AAPL"), s.count("MSFT")] == [520, 0]
for i in range(300): s.add(f"S{i}", i % 5)
s.count("AAPL") >= 520
s.count("AAPL") <= 525
all(s.count(f"S{i}") >= i % 5 for i in range(300))
sum(s.count(f"S{i}") - i % 5 for i in range(300)) / 300 < 2.0  # the mean error is small
t = Sketch(4, 200)
t.add("AAPL", 80); t.add("XOM", 9)
s.merge(t)
[600 <= s.count("AAPL") <= 605, s.count("XOM") >= 9, t.count("AAPL")] == [True, True, 80]
```
```cpp given
#include <cstdint>
#include <string>
#include <vector>

size_t place(int row, const std::string& x, size_t width) {
    std::uint64_t h = 1469598103934665603ULL + row * 7919ULL;
    for (unsigned char c : x) h = (h ^ c) * 1099511628211ULL;
    return (h >> 17) % width;
}
```
```cpp starter
class Sketch {
public:
    Sketch(int rows, size_t width) {}
    void add(const std::string& x, int n) {}
    int count(const std::string& x) const { return 0; }
    void merge(const Sketch& other) {}
};
```
```cpp tests
Sketch s(4, 200);
s.add("AAPL", 500);
s.add("AAPL", 20);
s.count("AAPL") == 520
s.count("MSFT") == 0
for (int i = 0; i < 300; ++i) { s.add("S" + std::to_string(i), i % 5); }
s.count("AAPL") >= 520
s.count("AAPL") <= 525
bool low = false;
int error = 0;
for (int i = 0; i < 300; ++i) { int e = s.count("S" + std::to_string(i)) - i % 5; low = low || e < 0; error += e; }
low == false
error < 600
Sketch t(4, 200);
t.add("AAPL", 80); t.add("XOM", 9);
s.merge(t);
s.count("AAPL") >= 600
s.count("AAPL") <= 605
s.count("XOM") >= 9
```
```cs given
int Place(int row, string x, int width)
{
    ulong h = 1469598103934665603 + (ulong)row * 7919;
    foreach (char c in x) h = unchecked((h ^ c) * 1099511628211);
    return (int)((h >> 17) % (ulong)width);
}
```
```cs starter
public class Sketch(int rows, int width, Func<int, string, int> place)
{
    public void Add(string x, int n) { }
    public int Count(string x) => 0;
    public void Merge(Sketch other) { }
}
```
```cs tests
Sketch Make() => new(4, 200, (row, x) => Place(row, x, 200));
var s = Make();
s.Add("AAPL", 500);
s.Add("AAPL", 20);
s.Count("AAPL") == 520
s.Count("MSFT") == 0
for (int i = 0; i < 300; i++) { s.Add($"S{i}", i % 5); }
s.Count("AAPL") >= 520 && s.Count("AAPL") <= 525
Enumerable.Range(0, 300).All(i => s.Count($"S{i}") >= i % 5)
Enumerable.Range(0, 300).Sum(i => s.Count($"S{i}") - i % 5) < 600
var t = Make();
t.Add("AAPL", 80); t.Add("XOM", 9);
s.Merge(t);
s.Count("AAPL") >= 600 && s.Count("AAPL") <= 605
s.Count("XOM") >= 9
```

### Question
Each counter of x is its true number plus the numbers of strangers. Which of the four counters is closest to the truth?

### Logic
1. A table with `rows` rows and `width` columns, all 0.
2. `add`: in each row, add n at the place of x.
3. `count`: the smallest of the counters of x.
4. `merge`: add the tables place by place. It works because both use the same places.

### Code
```py
class Sketch:
    def __init__(self, rows, width):
        self.rows, self.width = rows, width
        self.t = [[0] * width for _ in range(rows)]

    def add(self, x, n):
        for r in range(self.rows):
            self.t[r][place(r, x, self.width)] += n

    def count(self, x):
        return min(self.t[r][place(r, x, self.width)] for r in range(self.rows))

    def merge(self, other):
        for mine, theirs in zip(self.t, other.t):
            for i, n in enumerate(theirs):
                mine[i] += n
```
```cpp
#include <algorithm>
#include <limits>

class Sketch {
    std::vector<std::vector<int>> t;

public:
    Sketch(int rows, size_t width) : t(rows, std::vector<int>(width, 0)) {}
    void add(const std::string& x, int n) {
        for (size_t r = 0; r < t.size(); ++r) t[r][place(static_cast<int>(r), x, t[r].size())] += n;
    }
    int count(const std::string& x) const {
        int least = std::numeric_limits<int>::max();
        for (size_t r = 0; r < t.size(); ++r) least = std::min(least, t[r][place(static_cast<int>(r), x, t[r].size())]);
        return least;
    }
    void merge(const Sketch& other) {
        for (size_t r = 0; r < t.size(); ++r)
            for (size_t i = 0; i < t[r].size(); ++i) t[r][i] += other.t[r][i];
    }
};
```
```cs
public class Sketch(int rows, int width, Func<int, string, int> place)
{
    private readonly int[,] t = new int[rows, width];

    public void Add(string x, int n)
    {
        for (int r = 0; r < rows; r++) t[r, place(r, x)] += n;
    }

    public int Count(string x) => Enumerable.Range(0, rows).Min(r => t[r, place(r, x)]);

    public void Merge(Sketch other)
    {
        for (int r = 0; r < rows; r++)
            for (int i = 0; i < width; i++) t[r, i] += other.t[r, i];
    }
}
```
"Can be merged" is the property that makes a structure useful for many servers. Always ask for it.

## The smallest counter
easy | 3 | count-min sketch
kind: number
part: Probably so many
answer: 41
unit: trades

For a symbol, the four counters of a count-min sketch are 57, 41, 120 and 44. How many trades did this symbol have at most?

### Question
Every trade of the symbol raised all four counters. Can the true number be 45?

### Logic
1. Each counter is the true number, plus strangers. So the true number is not larger than any of them.
2. The smallest one is the strictest limit: 41.
3. It can be less than 41, if there were strangers in every row.

### Code
```py
print(min(57, 41, 120, 44))
```
How large the error can be depends on the width: with 2,000 counters per row, the mean number of strangers is one 2,000th of the whole stream.

## The busy ones
medium | 11 | heavy hitters, streams
part: The most frequent ones

Write `busy(stream, k)`: all symbols that make up **more than** 1/k of the stream, in alphabetical order. You may go through the stream twice, but you may never hold more than `k - 1` counters. `k` is at least 2.

```py starter
def busy(stream, k):
    from collections import Counter
    return sorted(x for x, n in Counter(stream).items() if n * k > len(stream))
```
```py tests
busy(["A", "B", "A", "C", "A"], 2) == ["A"]
busy(["A", "B", "A", "B"], 2) == []  # exactly half is not more than half
busy(["A", "B", "C", "A", "B", "D", "A", "B"], 3) == ["A", "B"]
busy([], 3) == []
busy(["Z"], 5) == ["Z"]
busy(list("ABCDEFGH"), 4) == []
busy(["B"] * 30 + ["A"] * 40 + [f"S{i}" for i in range(29)], 4) == ["A", "B"]
import inspect
"Counter(" not in inspect.getsource(busy)  # it would hold one counter for each symbol
```
```cpp starter
#include <string>
#include <vector>

std::vector<std::string> busy(const std::vector<std::string>& stream, int k) {
    return {};
}
```
```cpp tests
busy({"A", "B", "A", "C", "A"}, 2) == {"A"}
busy({"A", "B", "A", "B"}, 2).empty()
busy({"A", "B", "C", "A", "B", "D", "A", "B"}, 3) == {"A", "B"}
busy({}, 3).empty()
busy({"Z"}, 5) == {"Z"}
busy({"A", "B", "C", "D", "E", "F", "G", "H"}, 4).empty()
std::vector<std::string> s(30, "B");
s.insert(s.end(), 40, "A");
for (int i = 0; i < 29; ++i) { s.push_back("S" + std::to_string(i)); }
busy(s, 4) == {"A", "B"}
```
```cs starter
string[] Busy(string[] stream, int k)
{
    return [];
}
```
```cs tests
Busy(["A", "B", "A", "C", "A"], 2) == ["A"]
Busy(["A", "B", "A", "B"], 2) == []
Busy(["A", "B", "C", "A", "B", "D", "A", "B"], 3) == ["A", "B"]
Busy([], 3) == []
Busy(["Z"], 5) == ["Z"]
Busy(["A", "B", "C", "D", "E", "F", "G", "H"], 4) == []
Busy([.. Enumerable.Repeat("B", 30), .. Enumerable.Repeat("A", 40), .. Enumerable.Range(0, 29).Select(i => $"S{i}")], 4) == ["A", "B"]
```

### Question
How many symbols can make up more than 1/k at most? What does it mean if all counters are taken and a new symbol comes?

### Logic
1. First pass. If the symbol has a counter, add 1. If a counter is free, give it to the symbol with 1.
2. Otherwise lower all counters by 1, and free those that reach 0. The new symbol is lost as well.
3. Every such step removes k different elements from the stream. This can happen at most n / k times, so a symbol with more than n / k elements survives.
4. The survivors are only candidates. Count them exactly in the second pass.

### Code
```py
def busy(stream, k):
    counters = {}
    for x in stream:
        if x in counters:
            counters[x] += 1
        elif len(counters) < k - 1:
            counters[x] = 1
        else:
            counters = {y: n - 1 for y, n in counters.items() if n > 1}
    exact = dict.fromkeys(counters, 0)
    for x in stream:
        if x in exact:
            exact[x] += 1
    return sorted(x for x, n in exact.items() if n * k > len(stream))
```
```cpp
#include <map>
#include <string>
#include <vector>

std::vector<std::string> busy(const std::vector<std::string>& stream, int k) {
    std::map<std::string, size_t> counters;
    for (const auto& x : stream) {
        if (auto it = counters.find(x); it != counters.end()) ++it->second;
        else if (counters.size() + 1 < static_cast<size_t>(k)) counters[x] = 1;
        else std::erase_if(counters, [](auto& c) { return --c.second == 0; });
    }
    for (auto& [x, n] : counters) n = 0;
    for (const auto& x : stream)
        if (auto it = counters.find(x); it != counters.end()) ++it->second;
    std::vector<std::string> result;
    for (const auto& [x, n] : counters)
        if (n * k > stream.size()) result.push_back(x);
    return result;
}
```
```cs
string[] Busy(string[] stream, int k)
{
    var counters = new Dictionary<string, int>();
    foreach (string x in stream)
    {
        if (counters.ContainsKey(x)) counters[x]++;
        else if (counters.Count < k - 1) counters[x] = 1;
        else
            foreach (string y in counters.Keys.ToArray())
                if (--counters[y] == 0) counters.Remove(y);
    }
    var exact = counters.Keys.ToDictionary(x => x, _ => 0L);
    foreach (string x in stream)
        if (exact.ContainsKey(x)) exact[x]++;
    return [.. exact.Where(e => e.Value * k > stream.Length).Select(e => e.Key).Order(StringComparer.Ordinal)];
}
```
With k = 2 this is the majority vote with one counter. For a live feed without a second pass, take more counters than you need and accept a few wrong candidates.

## The candidate that lost
easy | 4 | majority vote
kind: trace
part: The most frequent ones

What does this print?

```py trace
candidate, count = None, 0
for x in "AABBC":
    if count == 0:
        candidate = x
    count += 1 if x == candidate else -1
print(candidate, count)
```
```out
C 1
```

### Question
What is the count after the fourth letter? What does the next letter do then?

### Logic
1. A, A: count 2. B, B: count 0.
2. C arrives with count 0: C becomes the candidate, count 1.
3. C appears once in five letters. No letter has a majority here.

### Code
This is why the second pass is not optional. The method says: "**If** there is a majority, it is this one."

## Latency buckets
medium | 11 | percentiles, histogram
part: Percentiles from buckets

Write a class for latencies (whole numbers from 1 up). `add(v)` counts a value. `percentile(p)` with p from above 0 up to 1 returns an upper border: at least a share p of all values is not larger than it. Use buckets by powers of two: bucket b holds the values from 2ᵇ to 2ᵇ⁺¹ - 1, and its upper border is 2ᵇ⁺¹ - 1. `merge(other)` adds the values of another one. Without values, the answer is 0.

```py starter
class Latency:
    def __init__(self):
        self.values = []

    def add(self, v):
        self.values.append(v)

    def percentile(self, p):
        return 0

    def merge(self, other):
        self.values += other.values
```
```py tests
a = Latency()
a.percentile(0.5) == 0
for v in (1, 2, 3, 4, 100): a.add(v)
[a.percentile(p) for p in (0.2, 0.4, 0.6, 0.8, 0.81, 1)] == [1, 3, 3, 7, 127, 127]
b = Latency()
for v in range(1, 101): b.add(v)
[b.percentile(0.5), b.percentile(0.63), b.percentile(0.64)] == [63, 63, 127]
c = Latency()
for i in range(100): c.add(1000)
b.merge(c)
[b.percentile(0.5), b.percentile(0.51), c.percentile(0.01)] == [127, 1023, 1023]
import sys
sum(sys.getsizeof(x) for x in vars(b).values()) < 3000
```
```cpp starter
class Latency {
public:
    void add(unsigned v) {}
    unsigned percentile(double p) const { return 0; }
    void merge(const Latency& other) {}
};
```
```cpp tests
Latency a;
a.percentile(0.5) == 0u
for (unsigned v : {1, 2, 3, 4, 100}) { a.add(v); }
std::vector<unsigned> r;
for (double p : {0.2, 0.4, 0.6, 0.8, 0.81, 1.0}) { r.push_back(a.percentile(p)); }
r == {1u, 3u, 3u, 7u, 127u, 127u}
Latency b, c;
for (unsigned v = 1; v <= 100; ++v) { b.add(v); c.add(1000); }
b.percentile(0.5) == 63u
b.percentile(0.64) == 127u
b.merge(c);
b.percentile(0.5) == 127u
b.percentile(0.51) == 1023u
c.percentile(0.01) == 1023u
sizeof(Latency) < 1000u
```
```cs starter
public class Latency
{
    public void Add(uint v) { }
    public uint Percentile(double p) => 0;
    public void Merge(Latency other) { }
}
```
```cs tests
var a = new Latency();
a.Percentile(0.5) == 0u
foreach (uint v in new uint[] { 1, 2, 3, 4, 100 }) { a.Add(v); }
new[] { 0.2, 0.4, 0.6, 0.8, 0.81, 1.0 }.Select(a.Percentile).ToArray() == [1u, 3u, 3u, 7u, 127u, 127u]
var b = new Latency();
var c = new Latency();
for (uint v = 1; v <= 100; v++) { b.Add(v); c.Add(1000); }
b.Percentile(0.5) == 63u
b.Percentile(0.64) == 127u
b.Merge(c);
b.Percentile(0.5) == 127u
b.Percentile(0.51) == 1023u
c.Percentile(0.01) == 1023u
```

### Question
Which bucket does the value 100 belong to? How do you get the number of the highest bit without a logarithm?

### Logic
1. 32 counters. The bucket of v is the number of its highest bit: `bit_length() - 1` in Python, `std::bit_width(v) - 1` in C++, `BitOperations.Log2` in C#.
2. `percentile`: go through the buckets and add up. Stop as soon as the sum is at least `p * total`.
3. Return the upper border of this bucket.
4. `merge`: add the counters.
5. With p = 0.6 and 5 values, `p * total` is 3 or a tiny bit more than 3 as a floating point number. Subtract something very small before you compare.

### Code
```py
class Latency:
    def __init__(self):
        self.n = [0] * 32

    def add(self, v):
        self.n[v.bit_length() - 1] += 1

    def percentile(self, p):
        need, so_far = p * sum(self.n) - 1e-9, 0
        for b, n in enumerate(self.n):
            so_far += n
            if n and so_far >= need:
                return (2 << b) - 1
        return 0

    def merge(self, other):
        self.n = [x + y for x, y in zip(self.n, other.n)]
```
```cpp
#include <array>
#include <bit>
#include <cstdint>
#include <numeric>

class Latency {
    std::array<std::uint64_t, 32> n{};

public:
    void add(unsigned v) { ++n[std::bit_width(v) - 1]; }
    unsigned percentile(double p) const {
        double need = p * static_cast<double>(std::accumulate(n.begin(), n.end(), std::uint64_t{0})) - 1e-9, so_far = 0;
        for (size_t b = 0; b < n.size(); ++b) {
            so_far += static_cast<double>(n[b]);
            if (n[b] && so_far >= need) return (2u << b) - 1;
        }
        return 0;
    }
    void merge(const Latency& other) {
        for (size_t b = 0; b < n.size(); ++b) n[b] += other.n[b];
    }
};
```
```cs
public class Latency
{
    private readonly long[] n = new long[32];

    public void Add(uint v) => n[System.Numerics.BitOperations.Log2(v)]++;

    public uint Percentile(double p)
    {
        double need = p * n.Sum() - 1e-9, soFar = 0;
        for (int b = 0; b < n.Length; b++)
        {
            soFar += n[b];
            if (n[b] > 0 && soFar >= need) return (2u << b) - 1;
        }
        return 0;
    }

    public void Merge(Latency other)
    {
        for (int b = 0; b < n.Length; b++) n[b] += other.n[b];
    }
}
```
Powers of two are coarse, an answer can be nearly twice the truth. Real tools such as HdrHistogram divide each power of two into 16 or more equal parts: the same idea, a few more bits.

## The average percentile
easy | 3 | percentiles
kind: choice
part: Percentiles from buckets

Ten servers each report their 99th percentile of the last minute. You want the 99th percentile of all requests together. What do you do?

```choices
- Take the mean of the ten numbers | A quiet server would count as much as a busy one, and even that is not the reason it is wrong.
- Take the largest of the ten numbers | It is never too low, but it can be far too high.
+ Add the buckets of all ten servers | Counters can be added, percentiles cannot. Read the result from the sum.
- Take the median of the ten numbers | A percentile of percentiles means nothing.
```

### Question
One server has 1,000,000 fast requests, another one 100 slow requests. What does the mean of both percentiles tell you?

### Logic
1. A percentile has forgotten how many values there were and how they were spread.
2. The buckets still know it.

### Code
Many dashboards make this mistake. If you see "avg(p99)", ask where the buckets are.
