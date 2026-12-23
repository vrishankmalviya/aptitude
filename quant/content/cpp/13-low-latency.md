---
title: Low latency
about: Where the nanoseconds go, how to lay out data, and how to measure without fooling yourself
minutes: 40
---
In this job "fast" means two things: a short typical time, and no bad surprises. A system that answers in 2 microseconds, but takes 500 when the market moves, is slow at the only moment that counts. This module is about both numbers.

All times in it were measured on one cloud server at 2.3 GHz, compiled with g++ and `-O2`. Yours will differ. The proportions will not differ much.

## What things cost

| Step | Nanoseconds |
|---|---|
| read memory from the first cache (up to 48 KB here) | 1.6 |
| read memory from the second cache (2 MB) | 5 |
| read somewhere in 64 MB | 170 |
| read somewhere in 512 MB | 240 |
| `new` and `delete` of 64 bytes | 10, sometimes far more |
| ask the clock, `steady_clock::now()` | 23 |
| the smallest call into the operating system | 87 |
| lock and unlock a free mutex | 18 |

A simple calculation takes less than a nanosecond. So a program rarely waits for its arithmetic. It waits for memory.

## Memory comes in lines

The processor loads 64 bytes at a time, a **cache line**, and guesses what you need next. If you go through an array in order, the next line is there before you ask. If you jump around, you wait every time.

Summing two million numbers took 0.3 ns per number in a vector. The same numbers in a `std::list` whose nodes were scattered over the heap: 154 ns. It is the same O(n).

If you need only one field of many objects, keep that field in an array of its own. Summing the prices of orders with 64 bytes each took 5.2 ns per order. From an array that held only prices it took 0.6.

## Holes in a struct

A number of 8 bytes must start at an address that can be divided by 8. The compiler fills the gap in front of it with unused bytes:

```cpp run
#include <cstdint>
#include <iostream>

struct Loose { char side; double price; char venue; std::int32_t qty; };
struct Tight { double price; std::int32_t qty; char side; char venue; };

int main() { std::cout << sizeof(Loose) << " " << sizeof(Tight) << "\n"; }
```
```out
24 16
```

Sort the members from large to small, and most holes disappear. Smaller objects mean more of them per cache line.

## No surprises: allocation

`new` is quick most of the time. Now and then it has to ask the operating system for more or wait for a lock, and then it takes many times longer. The rule for the hot path is: **no allocation**. Everything is reserved at the start.

Where allocations hide:

- a `std::string` with more than about 15 characters, also when it is only made for a lookup
- `push_back` without `reserve`
- every insert into a `map`, `list` or `unordered_map`
- `std::function` with a larger lambda
- `std::format`, streams, and exceptions

A pool solves it for objects that come and go: a fixed array of places, and a list of the free ones. You will build one below.

## Branches

The processor guesses which way an `if` goes and works ahead. If the guess is wrong, that work is thrown away. Going through 200,000 numbers with an `if (x >= 128)` took 3.5 ns per number in random order and 0.3 ns when they were sorted. The code was the same, only the guesses were better.

So put rare cases, such as errors, out of the way, and mark them with `[[unlikely]]`. A choice that never changes while the program runs belongs into a template parameter.

## Measure honestly

An average hides exactly what you are looking for. Collect every time and look at **percentiles**: the 50th is the typical case, the 99th and the maximum are your bad days.

```cpp native
#include <algorithm>
#include <chrono>
#include <cstdio>
#include <vector>

struct Quote { double bid, ask; long time; };

template <class F>
void measure(const char* name, F step) {
    using Clock = std::chrono::steady_clock;
    std::vector<long> ns(200'000);
    for (long& t : ns) {
        const auto start = Clock::now();
        step();
        t = std::chrono::nanoseconds(Clock::now() - start).count();
    }
    std::ranges::sort(ns);
    std::printf("%-16s median %4ld   99%% %5ld   max %8ld ns\n", name, ns[ns.size() / 2], ns[ns.size() * 99 / 100], ns.back());
}

int main() {
    std::vector<Quote> grows, ready;
    ready.reserve(300'000);
    measure("push_back", [&] { grows.push_back({190.1, 190.2, 1}); });
    measure("with reserve", [&] { ready.push_back({190.1, 190.2, 1}); });
}
```
```out ad45fa
push_back        median   22   99%    29   max  1411460 ns
with reserve     median   23   99%    24   max    42027 ns
```

Both have the same median, and most of it is the clock itself. The maximum tells them apart: now and then the first vector moves everything, and once that took 1.4 milliseconds. What remains in the second line is the operating system interrupting the program.

Things that ruin a measurement:

- The compiler removes work whose result nobody uses. Use the result, or a library such as Google Benchmark with `DoNotOptimize`.
- The clock itself takes 23 ns. Measure a batch if one step is shorter.
- The first rounds are slow, because nothing is in the cache. Warm up, or measure the cold case on purpose.
- Your test data is too friendly: sorted, small, always the same symbol.

First find out where the time goes, with `perf` for example. Then change one thing and measure again.

## Get out of the way

The thread that reacts to the market does nothing else. Writing a log line means formatting and a system call, so it only copies the raw numbers into a ring buffer, and another thread writes them later. The queue from the last module does that.

Beyond the language there is more: a thread that is pinned to its own core, looping instead of sleeping, network cards that hand packets to the program without the operating system in between. You do not need to have done all this. You should know what it is for.

> "How would you make this faster?" is a trap for people who start with tricks. Say it in this order: measure, better algorithm, less memory traffic, no allocation, then the small things. And ask what matters, the median or the worst case.

# Practice

## Time per message
easy | 3 | latency, arithmetic
kind: number
answer: 250
unit: nanoseconds

At the open a feed sends 4 million messages per second, and a single thread handles all of them. How many nanoseconds may one message take on average before the thread falls behind?

### Question
One second has a billion nanoseconds.

### Logic
1. A billion nanoseconds are shared by 4 million messages.
2. 1,000,000,000 / 4,000,000 = 250.

Look at the table in the lesson: this is one or two reads from main memory. If each message jumps around in memory more often than that, the thread is too slow, however clever the rest is.

### Code
```cpp
#include <iostream>

int main() {
    const long long messages_per_second = 4'000'000;
    std::cout << 1'000'000'000 / messages_per_second << "\n";
}
```
An average hides the bursts. If all messages of a millisecond arrive in its first tenth, you need a queue that can hold them, or ten times the speed.

## Holes in a struct
easy | 6 | padding, alignment
kind: trace

What does this program print?

```cpp trace
#include <cstddef>
#include <cstdint>
#include <iostream>

struct A { char side; std::int64_t id; char venue; };
struct B { std::int64_t id; char side; char venue; };
struct C { char side; std::int16_t lots; std::int32_t qty; char flags[4]; };

int main() {
    std::cout << sizeof(A) << " " << offsetof(A, venue) << "\n";
    std::cout << sizeof(B) << "\n";
    std::cout << sizeof(C) << " " << offsetof(C, qty) << "\n";
}
```
```out
24 16
16
12 4
```

### Question
Each member starts at an address that its own size divides. The size of the whole struct is a multiple of its largest alignment, so that the next one in an array fits too. `offsetof` is the distance from the start.

### Logic
1. `A`: `side` at 0, then 7 bytes of nothing, `id` at 8 to 15, `venue` at 16. The struct needs a multiple of 8: 24.
2. `B`: `id` at 0 to 7, the two letters at 8 and 9, filled up to 16.
3. `C`: `side` at 0, one byte of nothing, `lots` at 2 and 3, `qty` at 4 to 7, `flags` at 8 to 11. The largest alignment is 4, and 12 is a multiple of it.

### Code
```cpp
#include <iostream>

int main() {
    std::cout << "24 16\n16\n12 4\n";
}
```
`A` and `B` hold the same data. In a cache line of 64 bytes there is room for four `B` but only two whole `A`.

## Two orders per line
medium | 7 | padding, data layout

This struct takes 48 bytes. Change the order of the members so that two orders fit into one cache line of 64 bytes. Keep all names and types.

```cpp starter
#include <cstdint>

struct Order {
    bool is_buy;
    std::int64_t id;
    std::uint16_t venue;
    double price;
    std::uint8_t flags;
    std::int32_t qty;
    std::int32_t filled;
};
```
```cpp tests
sizeof(Order) == 32
64 / sizeof(Order) == 2
std::is_same_v<decltype(Order::id), std::int64_t> == true
std::is_same_v<decltype(Order::price), double> == true
std::is_same_v<decltype(Order::qty), std::int32_t> == true
std::is_same_v<decltype(Order::filled), std::int32_t> == true
std::is_same_v<decltype(Order::venue), std::uint16_t> == true
std::is_same_v<decltype(Order::flags), std::uint8_t> == true
std::is_same_v<decltype(Order::is_buy), bool> == true
```

### Question
Add up the sizes: 1 + 8 + 2 + 8 + 1 + 4 + 4 = 28 bytes of data. The other 20 are holes.

### Logic
1. Put the members with 8 bytes first. They need the strictest addresses.
2. Then those with 4 bytes, then 2, then 1.
3. In this order there is never a hole between two members. Only the end is filled up, from 28 to 32.

### Code
```cpp
#include <cstdint>

struct Order {
    std::int64_t id;
    double price;
    std::int32_t qty;
    std::int32_t filled;
    std::uint16_t venue;
    std::uint8_t flags;
    bool is_buy;
};
static_assert(sizeof(Order) == 32);
```
Keep the `static_assert`. The next person who adds a `bool` at the top gets an error instead of a slower program. If you use lists like `Order{true, 5, …}` somewhere, changing the order of the members changes their meaning, so check those places.

## The lookup that allocates
medium | 9 | allocation, maps, string_view, debugging
kind: bug

`of` is called for every order, and it asks for memory each time the symbol is long. Click the line that does it, then fix the class. Looking up must not allocate.

```cpp given
#include <functional>
#include <map>
#include <string>
#include <string_view>
```
```cpp buggy
class Limits {
public:
    void set(std::string_view symbol, int max_qty) {
        limits_[std::string(symbol)] = max_qty;
    }
    int of(std::string_view symbol) const {
        const auto it = limits_.find(std::string(symbol));  //!bug
        return it == limits_.end() ? 0 : it->second;
    }

private:
    std::map<std::string, int> limits_;
};
```
```cpp tests
Limits l;
l.set("AAPL", 1000);
l.set("ES 18DEC2026 6000 CALL CME", 50);
l.of("AAPL") == 1000
l.of("ES 18DEC2026 6000 CALL CME") == 50
l.of("ES 18DEC2026 6000 PUT CME") == 0
allocs_in([&] { l.of("ES 18DEC2026 6000 CALL CME"); }) == 0
allocs_in([&] { l.of("a name that is not in the map at all"); }) == 0
```

### Question
Why is there a `std::string` in a function that only looks something up?

### Logic
`find` of a normal map only takes the key type, so the view has to become a string first. A long string needs memory from the heap, which is freed again a moment later.

A map can compare its keys with other types if its comparison allows it. `std::less<>`, with empty brackets, does. Then `find` takes the view as it is.

### Code
```cpp
class Limits {
public:
    void set(std::string_view symbol, int max_qty) {
        limits_[std::string(symbol)] = max_qty;
    }
    int of(std::string_view symbol) const {
        const auto it = limits_.find(symbol);
        return it == limits_.end() ? 0 : it->second;
    }

private:
    std::map<std::string, int, std::less<>> limits_;
};
```
Better still: give every symbol a small number when the program starts, and use an array from then on. Most trading systems never compare a symbol as text in the hot path.

## Percentiles without a list
medium | 11 | histogram, percentiles, bit tricks

Storing every latency takes memory. A histogram does not. Write `Histogram` with 64 buckets, where bucket `k` counts the values that need exactly `k` bits: 0 in bucket 0, 1 in bucket 1, 2 and 3 in bucket 2, 4 to 7 in bucket 3, and so on.

- `add(ns)` counts one value, in constant time and without allocating.
- `percentile(p)`, with `p` from 0 to 1, finds the first bucket at which at least `p * count` values have been seen, and returns the largest value of that bucket: 0, 1, 3, 7, 15, and so on. Without any values it returns 0.

```cpp starter
#include <array>
#include <bit>
#include <cstdint>

class Histogram {
public:
    void add(std::uint64_t ns) {}
    std::uint64_t count() const { return 0; }
    std::uint64_t percentile(double p) const { return 0; }
};
```
```cpp tests
Histogram h;
h.percentile(0.5) == 0
for (int i = 0; i < 98; ++i) h.add(100);
h.add(5000), h.add(1000000);
h.count() == 100
h.percentile(0.5) == 127  // 100 lies in the bucket from 64 to 127
h.percentile(0.98) == 127
h.percentile(0.99) == 8191  // from 4096 to 8191
h.percentile(1.0) == 1048575
Histogram zero;
zero.add(0);
zero.percentile(1.0) == 0
zero.add(1);
zero.percentile(1.0) == 1
allocs_in([] { Histogram x; for (int i = 0; i < 1000; ++i) x.add(i); }) == 0
```

### Question
98 values of 100, one of 5,000 and one of 1,000,000. The median is about 100, but one in a hundred is fifty times slower. That is what you want to see.

### Logic
1. The number of bits a value needs is `std::bit_width(value)`. Use it as the index.
2. Count each value in its bucket, and all of them in a total.
3. For a percentile go through the buckets from small to large and add up the counts. Stop at the first bucket where the sum reaches `p * count`.
4. The largest number with `k` bits is `2^k - 1`.
5. Skip empty buckets at the start: for `p = 0` the sum 0 already reaches the goal. Decide that at least one value must have been seen.

### Code
```cpp
#include <array>
#include <bit>
#include <cstdint>

class Histogram {
public:
    void add(std::uint64_t ns) {
        ++buckets_[std::bit_width(ns)];
        ++count_;
    }
    std::uint64_t count() const { return count_; }
    std::uint64_t percentile(double p) const {
        std::uint64_t seen = 0;
        for (std::size_t k = 0; k < buckets_.size(); ++k) {
            seen += buckets_[k];
            if (seen > 0 && seen >= p * count_) return k == 0 ? 0 : ~0ull >> (64 - k);
        }
        return 0;
    }

private:
    std::array<std::uint64_t, 65> buckets_{};
    std::uint64_t count_ = 0;
};
```
There are 65 buckets, because a value can need 0 to 64 bits. The answer is only exact up to a factor of two. Real libraries such as HdrHistogram split each power of two into smaller steps and stay just as fast.

## A pool of orders
hard | 15 | object pool, placement new, free list

Write `Pool<T, N>` with room for `N` objects inside itself:

- `make(args...)` builds an object and returns a pointer, or `nullptr` if all places are taken
- `destroy(p)` destroys the object and makes its place free again. `nullptr` is ignored
- `free()` returns the number of free places
- both take constant time, and nothing ever comes from the heap

All objects are given back before the pool dies.

```cpp starter
#include <array>
#include <cstddef>
#include <new>
#include <utility>

template <class T, std::size_t N>
class Pool {
public:
    template <class... Args>
    T* make(Args&&... args) { return nullptr; }
    void destroy(T* p) {}
    std::size_t free() const { return 0; }
};
```
```cpp tests
struct Order { long id; int qty; int* alive; Order(long i, int q, int* a) : id(i), qty(q), alive(a) { ++*alive; } ~Order() { --*alive; } };
int alive = 0;
Pool<Order, 3> pool;
pool.free() == 3
Order* a = pool.make(1, 100, &alive);
Order* b = pool.make(2, 200, &alive);
Order* c = pool.make(3, 300, &alive);
(a && b && c) == true
(a != b && b != c && a != c) == true
pool.make(4, 1, &alive) == nullptr  // full
alive == 3
b->qty == 200
pool.destroy(b);
alive == 2
pool.free() == 1
Order* d = pool.make(5, 500, &alive);
d == b  // the same place again
a->id == 1
c->id == 3
pool.destroy(a), pool.destroy(c), pool.destroy(d), pool.destroy(nullptr);
alive == 0
pool.free() == 3
Pool<double, 1000> many;
allocs_in([&] { for (int k = 0; k < 5; ++k) { std::array<double*, 1000> p; for (auto& x : p) x = many.make(1.5); for (auto* x : p) many.destroy(x); } }) == 0
many.free() == 1000
```

### Question
You need to know in constant time which place is free. Searching through a list of flags would take longer the fuller the pool is.

### Logic
1. Keep raw space for `N` objects, with the right alignment.
2. Keep a stack with the numbers of the free places. At the start it holds all of them.
3. `make`: if the stack is empty, return `nullptr`. Otherwise take a number and build the object in that place with placement new.
4. `destroy`: call the destructor. The number of the place is the distance from the start of the array. Push it onto the stack.
5. The place that was freed last is used first. That is good, because it is still in the cache.

### Code
```cpp
#include <array>
#include <cstddef>
#include <new>
#include <utility>

template <class T, std::size_t N>
class Pool {
public:
    Pool() { for (std::size_t i = 0; i < N; ++i) free_[i] = N - 1 - i; }
    Pool(const Pool&) = delete;
    Pool& operator=(const Pool&) = delete;

    template <class... Args>
    T* make(Args&&... args) {
        if (count_ == 0) return nullptr;
        T* p = ::new (static_cast<void*>(&places_[free_[count_ - 1]])) T(std::forward<Args>(args)...);
        --count_;
        return p;
    }
    void destroy(T* p) {
        if (!p) return;
        p->~T();
        free_[count_++] = reinterpret_cast<Place*>(p) - places_.data();
    }
    std::size_t free() const { return count_; }

private:
    struct Place { alignas(T) std::byte space[sizeof(T)]; };
    std::array<Place, N> places_;
    std::array<std::size_t, N> free_;
    std::size_t count_ = N;
};
```
The count goes down only after the constructor has succeeded. If it throws, the place is still free. Many pools save the extra array: a free place has room for a pointer to the next free place.

## The next level with orders
hard | 14 | bitmaps, bit tricks, order book

A book keeps its price levels in an array with 4096 places. After the best level is empty, you need the next one that has orders. Write `LevelMap` with one **bit** per level:

- `set(i)` and `clear(i)` mark a level as used or empty
- `next(from)` returns the first used level at or above `from`, or -1

Do not look at the levels one by one.

```cpp starter
#include <array>
#include <bit>
#include <cstdint>

class LevelMap {
public:
    void set(int i) {}
    void clear(int i) {}
    int next(int from) const { return -1; }
};
```
```cpp tests
LevelMap m;
m.next(0) == -1
m.set(5), m.set(64), m.set(4095);
m.next(0) == 5
m.next(5) == 5
m.next(6) == 64  // in the next word
m.next(65) == 4095
m.clear(4095);
m.next(65) == -1
m.set(63);
m.next(6) == 63
m.next(64) == 64
m.next(4095) == -1
m.next(4096) == -1  // beyond the end
m.clear(5), m.clear(5);
m.next(0) == 63
LevelMap far;
far.set(4095);
within(400, [&] { int s = 0; for (int i = 0; i < 200000; ++i) s += far.next(i & 1023); if (s < 0) far.set(0); })
```

### Question
64 levels fit into one number of 64 bits. If the number is 0, all 64 are empty, and one comparison was enough to know it.

### Logic
1. Level `i` is bit `i % 64` of word `i / 64`.
2. `set` uses "or" with a single bit, `clear` uses "and" with its opposite.
3. `next`: in the first word, blank out the bits below `from`. Shift a number full of ones to the left by `from % 64` and use "and".
4. While the word is 0, take the next word. After the last word there is nothing: -1.
5. In a word that is not 0, the first used level is the number of zeros at the low end, `std::countr_zero`.

### Code
```cpp
#include <array>
#include <bit>
#include <cstdint>

class LevelMap {
public:
    void set(int i) { words_[i / 64] |= 1ull << (i % 64); }
    void clear(int i) { words_[i / 64] &= ~(1ull << (i % 64)); }
    int next(int from) const {
        if (from >= 4096) return -1;
        std::size_t w = from / 64;
        std::uint64_t word = words_[w] & (~0ull << (from % 64));
        while (word == 0) {
            if (++w == words_.size()) return -1;
            word = words_[w];
        }
        return static_cast<int>(w * 64) + std::countr_zero(word);
    }

private:
    std::array<std::uint64_t, 64> words_{};
};
```
```cpp alt
#include <array>
#include <bit>
#include <cstdint>

class LevelMap {
public:
    void set(int i) { words_[i / 64] |= 1ull << (i % 64); top_ |= 1ull << (i / 64); }
    void clear(int i) {
        words_[i / 64] &= ~(1ull << (i % 64));
        if (!words_[i / 64]) top_ &= ~(1ull << (i / 64));
    }
    int next(int from) const {
        if (from >= 4096) return -1;
        const int w = from / 64;
        if (const std::uint64_t word = words_[w] & (~0ull << (from % 64))) return w * 64 + std::countr_zero(word);
        const std::uint64_t rest = w == 63 ? 0 : top_ & (~0ull << (w + 1));
        if (!rest) return -1;
        const int next_word = std::countr_zero(rest);
        return next_word * 64 + std::countr_zero(words_[next_word]);
    }

private:
    std::array<std::uint64_t, 64> words_{};
    std::uint64_t top_ = 0;                        // which words are not 0
};
```
The second version adds a map of the map and needs at most three steps for any distance. Note `1ull`: a plain `1 << 40` is a shift in `int`, which is undefined.
