---
title: Containers and iterators
about: Pick map, unordered_map, set or a plain vector, and know what each one costs
minutes: 35
---
Half of all coding questions come down to one choice: where do I keep the data? This module goes through the standard containers, what they cost, and the traps that come with each.

## The map of containers

| Container | Inside | Find | Insert | Order |
|---|---|---|---|---|
| `vector` | one block | O(n), or O(log n) if sorted | end: O(1), middle: O(n) | as inserted |
| `deque` | several blocks | O(n) | both ends: O(1) | as inserted |
| `list` | nodes with two pointers | O(n) | O(1) if you have the place | as inserted |
| `map`, `set` | balanced tree | O(log n) | O(log n) | sorted by key |
| `unordered_map`, `unordered_set` | hash table | O(1) on average | O(1) on average | none |
| `priority_queue` | heap in a vector | top: O(1) | O(log n) | only the top is known |

Start with `vector`. It is one block of memory, and processors love that. In a small test with text keys, a plain search through a vector was as fast as a hash table for up to 16 entries. With 64 entries the hash table was more than four times faster.

## map and unordered_map

```cpp run
#include <iostream>
#include <map>
#include <string>
#include <unordered_map>

int main() {
    std::map<std::string, int> volume;
    volume["MSFT"] += 50;                 // creates the entry with 0, then adds
    volume["AAPL"] += 100;
    volume["MSFT"] += 25;
    for (const auto& [symbol, qty] : volume) std::cout << symbol << " " << qty << "\n";

    std::unordered_map<std::string, double> last{{"AAPL", 190.2}};
    if (const auto it = last.find("XOM"); it == last.end()) std::cout << "no price for XOM\n";
    std::cout << last.contains("AAPL") << " " << last.at("AAPL") << "\n";
}
```
```out
AAPL 100
MSFT 75
no price for XOM
1 190.2
```

Three ways to read an entry, and they differ:

- `m[key]` **creates** the entry if it is missing. Good for counting, wrong for looking. It does not work on a `const` map.
- `m.at(key)` throws if it is missing.
- `m.find(key)` returns an iterator, or `end()` if it is missing. Going through `end()` is undefined behaviour.

To insert, `emplace` and `insert` do nothing when the key exists. `insert_or_assign` overwrites.

## A sorted map is an order book

With `std::greater` the largest key comes first. So bids and asks are two maps whose first element is the best price:

```cpp run
#include <functional>
#include <iostream>
#include <map>

int main() {
    std::map<int, int, std::greater<int>> bids{{18990, 300}, {19020, 100}, {19010, 200}};
    std::map<int, int> asks{{19040, 500}, {19030, 100}};
    std::cout << bids.begin()->first << " / " << asks.begin()->first << "\n";
    const auto from = asks.lower_bound(19035);          // first key that is not smaller
    std::cout << from->first << " " << from->second << "\n";
}
```
```out
19020 / 19030
19040 500
```

`lower_bound(k)` finds the first key not less than `k`, and `upper_bound(k)` the first key greater than `k`. A hash table cannot do either.

## Iterators

An iterator points to a place in a container. `begin()` is the first element, `end()` is **one past** the last. Every algorithm in the library works on such pairs.

What happens to your iterators when the container changes?

| Container | insert | erase |
|---|---|---|
| `vector` | all dead if it grows, otherwise those behind | those at and behind the place |
| `map`, `set`, `list` | all stay alive | only the erased one |
| `unordered_map` | iterators may die, pointers to elements stay | only the erased one |

`erase` returns the next valid iterator, so this loop is correct:

```cpp run
#include <iostream>
#include <map>

int main() {
    std::map<int, int> levels{{1, 0}, {2, 5}, {3, 0}, {4, 0}};
    for (auto it = levels.begin(); it != levels.end(); ) {
        if (it->second == 0) it = levels.erase(it);
        else ++it;
    }
    std::cout << levels.size() << " left, " << std::erase_if(levels, [](const auto& kv) { return kv.second > 3; }) << " removed\n";
}
```
```out
1 left, 1 removed
```

`std::erase_if(map, condition)` does it in one line.

## A key of your own

A `map` needs `<` for its key, and `= default` for `<=>` gives you that. An `unordered_map` needs `==` and a hash function:

```cpp run
#include <cstdint>
#include <functional>
#include <iostream>
#include <string>
#include <unordered_map>

struct Key {
    std::string symbol; int venue;
    bool operator==(const Key&) const = default;
};
struct KeyHash {
    std::size_t operator()(const Key& k) const {
        const std::size_t h = std::hash<std::string>{}(k.symbol);
        return h ^ (std::hash<int>{}(k.venue) + 0x9e3779b9 + (h << 6) + (h >> 2));
    }
};

int main() {
    std::unordered_map<Key, double, KeyHash> last;
    last[{"AAPL", 1}] = 190.20;
    last[{"AAPL", 2}] = 190.21;
    std::cout << last.size() << " " << last[{"AAPL", 2}] << "\n";
}
```
```out
2 190.21
```

Do not write `hash(a) ^ hash(b)` alone. Then `(1, 2)` and `(2, 1)` collide, and `(x, x)` is always 0.

## What fast code does

A `map` and an `unordered_map` ask for memory with every insert and spread their elements all over the heap. In a hot path people use sorted vectors, `std::flat_map` from C++23, arrays indexed by price, or hash tables that keep everything in one block. First get it right with the standard ones, then measure.

> "map or unordered_map?" is not answered by "unordered_map is faster". Say: hash table for pure lookups, tree if I need the order, the best price or a range. And: a sorted vector if the data hardly changes.

# Practice

## Volume per symbol
easy | 7 | map, counting

Write `volume_by_symbol(fills)`, which returns the total number of shares per symbol, sorted by symbol. Buys and sells both count as volume, so use the absolute quantity.

```cpp given
#include <map>
#include <string>
#include <vector>

struct Fill { std::string symbol; int qty; };
```
```cpp starter
std::map<std::string, int> volume_by_symbol(const std::vector<Fill>& fills) {
    return {};
}
```
```cpp tests
volume_by_symbol({{"MSFT", 50}, {"AAPL", 100}, {"MSFT", -30}}) == {{"AAPL", 100}, {"MSFT", 80}}
volume_by_symbol({}).empty()
volume_by_symbol({{"XOM", -10}}).at("XOM") == 10
volume_by_symbol({{"B", 1}, {"A", 1}}).begin()->first == "A"  // sorted
```

### Question
50 bought and 30 sold in MSFT is a volume of 80.

### Logic
1. Start with an empty map from symbol to number.
2. For each fill add the absolute quantity to the entry of its symbol. A new entry starts at 0 by itself.
3. A `std::map` keeps its keys sorted, so there is nothing else to do.

### Code
```cpp
#include <cstdlib>

std::map<std::string, int> volume_by_symbol(const std::vector<Fill>& fills) {
    std::map<std::string, int> volume;
    for (const Fill& f : fills) volume[f.symbol] += std::abs(f.qty);
    return volume;
}
```
Write `const Fill&` in the loop. With `auto f` you would copy a string for every fill.

## The best price on each side
easy | 8 | map, ordered keys

Two maps hold a book, price in ticks to quantity, bids and asks both sorted from low to high. Write `spread(bids, asks)`, which returns the distance between the best ask (lowest) and the best bid (highest), or `nullopt` if one side is empty.

```cpp starter
#include <map>
#include <optional>

std::optional<int> spread(const std::map<int, int>& bids, const std::map<int, int>& asks) {
    return std::nullopt;
}
```
```cpp tests
spread({{18990, 5}, {19020, 1}}, {{19025, 3}, {19100, 9}}) == 5
spread({{100, 1}}, {{101, 1}}) == 1
spread({}, {{101, 1}}) == std::nullopt
spread({{100, 1}}, {}) == std::nullopt
```

### Question
Bids at 18990 and 19020, asks at 19025 and 19100. The best bid is 19020, the best ask 19025, so the spread is 5.

### Logic
1. If one side is empty, there is no spread.
2. The best ask is the first element of its map.
3. The best bid is the last element of its map. `rbegin()` points to it.

### Code
```cpp
#include <map>
#include <optional>

std::optional<int> spread(const std::map<int, int>& bids, const std::map<int, int>& asks) {
    if (bids.empty() || asks.empty()) return std::nullopt;
    return asks.begin()->first - bids.rbegin()->first;
}
```
`*bids.end()` is not the last element but one past it. Reading it is undefined behaviour, and with a tree you often get a plausible number instead of a crash.

## The lookup that writes
medium | 8 | map, operator[], debugging
kind: bug

`exposure` adds up quantity times last price. A symbol without a price should make the function return `nullopt`. Instead it returns a number that is too small, and the price table grows. Click the line that is wrong, then fix the function.

```cpp given
#include <map>
#include <optional>
#include <string>
```
```cpp buggy
std::optional<double> exposure(const std::map<std::string, int>& positions, std::map<std::string, double>& last) {
    double total = 0;
    for (const auto& [symbol, qty] : positions) {
        const double price = last[symbol];  //!bug
        total += qty * price;
    }
    return total;
}
```
```cpp tests
std::map<std::string, double> last{{"AAPL", 190.0}, {"MSFT", 400.0}};
exposure({{"AAPL", 10}, {"MSFT", -2}}, last) == 1100.0
exposure({{"AAPL", 10}, {"XOM", 5}}, last) == std::nullopt  // no price for XOM
last.size() == 2  // looking must not change the table
exposure({}, last) == 0.0
```

### Question
What does `last["XOM"]` do when there is no such entry?

### Logic
It creates one with the value 0 and returns it. The position in XOM counts as worth nothing, no error appears, and from now on the table claims that XOM has a price.

Look with `find`, and treat "not found" as what it is. Then the table can be `const` as well, and the compiler refuses `[]` from the start.

### Code
```cpp
std::optional<double> exposure(const std::map<std::string, int>& positions, const std::map<std::string, double>& last) {
    double total = 0;
    for (const auto& [symbol, qty] : positions) {
        const auto it = last.find(symbol);
        if (it == last.end()) return std::nullopt;
        total += qty * it->second;
    }
    return total;
}
```
A missing price that silently becomes 0 is a real and expensive kind of mistake. A risk report should say "I do not know", never "no risk".

## Two sum with prices
medium | 9 | hash map, interview

Given a list of prices in ticks and a target, write `pair_with_sum(prices, target)`. It returns the positions of two different elements that add up to the target, the smaller position first, or `nullopt`. If there are several pairs, return the one whose second position comes first. Do it in one pass.

```cpp starter
#include <optional>
#include <unordered_map>
#include <utility>
#include <vector>

std::optional<std::pair<std::size_t, std::size_t>> pair_with_sum(const std::vector<int>& prices, int target) {
    return std::nullopt;
}
```
```cpp tests
pair_with_sum({30, 10, 20, 40}, 50) == std::pair{0, 2}
pair_with_sum({25, 25}, 50) == std::pair{0, 1}  // two equal prices
pair_with_sum({25, 10}, 50) == std::nullopt  // not the same element twice
pair_with_sum({}, 5) == std::nullopt
pair_with_sum({5, 1, 4, 2, 3}, 5) == std::pair{1, 2}
std::vector<int> many(200000);
std::iota(many.begin(), many.end(), 0);
within(1500, [&] { pair_with_sum(many, 399997); })
```

### Question
In 30, 10, 20, 40 with target 50, the elements at 0 and 2 fit (30 + 20). So do 1 and 3 (10 + 40), but the first pair is complete earlier.

### Logic
1. For each price you know exactly which partner it needs: target minus price.
2. Keep a hash table of the prices you have seen, with their positions.
3. First ask for the partner, then store the current price. In this order an element can never pair up with itself.

### Code
```cpp
#include <optional>
#include <unordered_map>
#include <utility>
#include <vector>

std::optional<std::pair<std::size_t, std::size_t>> pair_with_sum(const std::vector<int>& prices, int target) {
    std::unordered_map<int, std::size_t> seen;
    for (std::size_t i = 0; i < prices.size(); ++i) {
        if (const auto it = seen.find(target - prices[i]); it != seen.end())
            return std::pair{it->second, i};
        seen.emplace(prices[i], i);
    }
    return std::nullopt;
}
```
The two nested loops of the obvious answer take twenty billion steps for 200,000 prices. Say the simple answer aloud, give its cost, then improve it. That is what the interviewer wants to hear.

## The least recently used price goes
hard | 18 | LRU cache, list, hash map, interview

Write `LruCache` with a fixed capacity. `get(key)` returns the value or `nullopt`, and `put(key, value)` stores one. Both count as a use. When a new key does not fit, the key that was not used for the longest time is thrown out. All operations take constant time on average.

```cpp starter
#include <cstddef>
#include <list>
#include <optional>
#include <string>
#include <unordered_map>

class LruCache {
public:
    explicit LruCache(std::size_t capacity) {}
    std::optional<double> get(const std::string& key) { return std::nullopt; }
    void put(const std::string& key, double value) {}
    std::size_t size() const { return 0; }
};
```
```cpp tests
LruCache c(2);
c.put("AAPL", 190);
c.put("MSFT", 410);
c.get("AAPL") == 190.0
c.put("XOM", 105);
c.get("MSFT") == std::nullopt  // AAPL was used later, so MSFT had to go
c.get("AAPL") == 190.0
c.get("XOM") == 105.0
c.size() == 2
c.put("AAPL", 191);
c.size() == 2  // an update is not a new entry
c.put("NVDA", 180);
c.get("XOM") == std::nullopt  // the update of AAPL was a use
c.get("AAPL") == 191.0
LruCache big(1000);
within(1500, [&] { for (int i = 0; i < 100000; ++i) { big.put(std::to_string(i % 1500), i); big.get(std::to_string(i % 700)); } })
big.size() == 1000
```

### Question
You need two things at the same speed: find an entry by its key, and know which one was used longest ago. No single container does both.

### Logic
1. A linked list keeps the entries in the order of their last use, the newest at the front.
2. A hash table leads from a key to the entry's place in the list. Iterators of a list stay valid while other entries come and go.
3. `get`: look up the place, move this node to the front with `splice`, return the value.
4. `put`: if the key exists, change the value and move the node to the front.
5. Otherwise, if the cache is full, take the last node, remove its key from the table and the node from the list. For this the node must know its key.
6. Then add the new entry at the front and to the table.

### Code
```cpp
#include <cstddef>
#include <list>
#include <optional>
#include <string>
#include <unordered_map>

class LruCache {
public:
    explicit LruCache(std::size_t capacity) : capacity_(capacity) {}

    std::optional<double> get(const std::string& key) {
        const auto it = where_.find(key);
        if (it == where_.end()) return std::nullopt;
        order_.splice(order_.begin(), order_, it->second);
        return it->second->value;
    }

    void put(const std::string& key, double value) {
        if (const auto it = where_.find(key); it != where_.end()) {
            it->second->value = value;
            order_.splice(order_.begin(), order_, it->second);
            return;
        }
        if (capacity_ == 0) return;
        if (order_.size() == capacity_) {
            where_.erase(order_.back().key);
            order_.pop_back();
        }
        order_.push_front({key, value});
        where_[key] = order_.begin();
    }

    std::size_t size() const { return order_.size(); }

private:
    struct Entry { std::string key; double value; };
    std::size_t capacity_;
    std::list<Entry> order_;
    std::unordered_map<std::string, std::list<Entry>::iterator> where_;
};
```
`splice` only changes pointers. It moves no data and no iterator dies. The same pair of a list and a table gives you an order book with cancels in constant time, which is module 14.
