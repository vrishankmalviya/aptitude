---
title: Building an order book
about: Levels, queues, matching and cancels, the exercise that trading interviews come back to
minutes: 45
---
An order book is the list of everybody who wants to trade and at what price. Nearly every electronic exchange runs one, and the firms that trade there keep a copy. Building one uses all you have learned so far, and that is why interviewers love it.

## What is in it

On one side are the buyers, the **bids**, on the other the sellers, the **asks**. At each price there may be several orders. They wait in a queue, and who came first is served first. So two rules decide who trades: better price, then earlier time. This is **price-time priority**.

```text
 bids                asks
 300 @ 190.20        100 @ 190.22    <- best prices
 500 @ 190.19        400 @ 190.23
 200 @ 190.17        250 @ 190.25
```

- The **spread** is the distance between the two best prices, here 0.02.
- The **mid** is the point in between, 190.21.
- A feed with only the total per price is called level 2. A feed with every single order is called level 3.

## Levels from a feed

Level 2 messages usually say "at this price there are **now** this many shares". Zero means that the level is gone. Two sorted maps are enough:

```cpp run
#include <functional>
#include <iostream>
#include <map>

struct Book {
    std::map<int, int, std::greater<int>> bids;     // price in cents -> shares, highest first
    std::map<int, int> asks;                        // lowest first

    void update(char side, int price, int qty) {
        const auto change = [&](auto& levels) { if (qty == 0) levels.erase(price); else levels[price] = qty; };
        if (side == 'B') change(bids); else change(asks);
    }
};

int main() {
    Book b;
    b.update('B', 19020, 300);
    b.update('B', 19019, 500);
    b.update('S', 19022, 100);
    b.update('S', 19023, 400);
    b.update('S', 19022, 0);                        // the best ask is gone
    std::cout << b.bids.begin()->first << " / " << b.asks.begin()->first << "\n";
}
```
```out
19020 / 19023
```

Prices are whole cents. Never use a `double` as the key of a map: two ways to compute 190.20 can give two different keys.

## What you read from it

If you buy more than the best level offers, you go on to the next one. The average price tells you what the trade really costs:

```cpp run
#include <algorithm>
#include <iostream>
#include <map>

double average_price(const std::map<int, int>& asks, int qty) {
    double money = 0;
    int left = qty;
    for (const auto& [price, there] : asks) {
        const int n = std::min(left, there);
        money += static_cast<double>(n) * price;
        left -= n;
        if (left == 0) return money / qty / 100;
    }
    return -1;                                      // not enough in the book
}

int main() {
    const std::map<int, int> asks{{19022, 100}, {19023, 400}, {19025, 250}};
    std::cout << average_price(asks, 100) << " " << average_price(asks, 600) << "\n";
}
```
```out
190.22 190.232
```

Another common number is the **imbalance**: `bid_qty / (bid_qty + ask_qty)` at the best prices. If far more people want to buy than to sell, the next move is more often up.

## Matching

When a new order arrives, the exchange looks at the other side of the book:

1. As long as the order has shares left and the best opposite price is acceptable, trade.
2. The trade happens at the price of the order that was **waiting**, not at the price of the new one.
3. The size is the smaller of the two. If the waiting order is used up, it leaves the queue. If its level is empty, the level goes too.
4. Whatever is left of a limit order joins the queue at its price.

```cpp run
#include <algorithm>
#include <deque>
#include <iostream>
#include <map>

struct Order { int id, qty; };

int main() {
    std::map<int, std::deque<Order>> asks{{100, {{1, 50}, {2, 30}}}, {101, {{3, 70}}}};
    int price = 101, qty = 100;                     // buy 100, pay at most 101
    while (qty > 0 && !asks.empty() && asks.begin()->first <= price) {
        auto& [level, queue] = *asks.begin();
        Order& first = queue.front();
        const int n = std::min(qty, first.qty);
        std::cout << n << " from order " << first.id << " at " << level << "\n";
        qty -= n;
        first.qty -= n;
        if (first.qty == 0) queue.pop_front();
        if (queue.empty()) asks.erase(asks.begin());
    }
    std::cout << qty << " left, order 3 still has " << asks[101].front().qty << "\n";
}
```
```out
50 from order 1 at 100
30 from order 2 at 100
20 from order 3 at 101
0 left, order 3 still has 50
```

| Order type | What happens to the part that cannot trade at once |
|---|---|
| limit | waits in the book |
| market | takes any price until it is filled |
| immediate or cancel (IOC) | is cancelled |
| fill or kill (FOK) | if not everything can trade at once, nothing does |
| post only | is rejected if it would trade at once |

## Choosing the containers

Most messages on a real exchange are new orders and cancels, not trades. So a cancel must be fast:

| Design | New order | Cancel | Best price |
|---|---|---|---|
| map of price to `deque` | O(log levels) | O(length of the queue) | O(1) |
| map of price to `list`, plus hash table from id to place | O(log levels) | O(1) on average | O(1) |
| array with one place per tick, plus the hash table | O(1) | O(1) | O(1), with a search when a level becomes empty |

The second design is what you should be able to write in an interview. The third is what fast systems use: prices near the market lie next to each other in memory, and the bitmap from the last module finds the next level.

## Keeping it right

A book that is a little wrong is worse than none, because you trade on it. So check it all the time:

- The best bid is below the best ask. If not, a message got lost.
- The total of a level is the sum of its orders.
- Every message has a sequence number. If one is missing, the book is wrong from then on. Throw it away and start from a **snapshot**.

And test it against a second version that is slow but obviously right. Feed both with 100,000 random messages and compare after each one. This finds mistakes that no hand-written test would.

> How to do this in an interview: ask which operations are needed and how often. Write the simple version with maps first and say what each operation costs. Then improve the cancel. Test it aloud with a partial fill and with an order that crosses two levels.

# Practice

## What does it really cost
easy | 4 | order book, average price
kind: number
answer: 190.122
tolerance: 0.0005

The asks are 100 shares at 190.10, 300 at 190.12 and 200 at 190.15. You buy 500 shares at once. What is your average price?

### Question
The first two levels hold 400 shares. The rest comes from the third.

### Logic
1. 100 at 190.10 cost 19,010.
2. 300 at 190.12 cost 57,036.
3. The last 100 at 190.15 cost 19,015.
4. Together 95,061 for 500 shares, which is 190.122.

### Code
```cpp
#include <cstdio>

int main() {
    const double money = 100 * 190.10 + 300 * 190.12 + 100 * 190.15;
    std::printf("%.3f\n", money / 500);
}
```
A backtest that assumes the best price for the whole order is too optimistic by 2.2 cents per share here. That is more than many strategies earn.

## The two best prices
easy | 9 | order book, maps

Write a class `Book` for level 2 messages. `update(side, price, qty)` sets the quantity at a price, `'B'` for bids and `'S'` for asks, and 0 removes the level. `best_bid()` and `best_ask()` return the price or `nullopt`. `crossed()` says whether the best bid is at or above the best ask, which must not happen in a healthy book.

```cpp starter
#include <map>
#include <optional>

class Book {
public:
    void update(char side, int price, int qty) {}
    std::optional<int> best_bid() const { return std::nullopt; }
    std::optional<int> best_ask() const { return std::nullopt; }
    bool crossed() const { return false; }
};
```
```cpp tests
Book b;
b.best_bid() == std::nullopt
b.crossed() == false  // empty
b.update('B', 100, 5), b.update('B', 102, 1), b.update('S', 105, 3), b.update('S', 104, 2);
b.best_bid() == 102
b.best_ask() == 104
b.update('B', 102, 0);
b.best_bid() == 100
b.update('B', 90, 0);
b.best_bid() == 100  // removing what is not there
b.update('S', 104, 7);
b.best_ask() == 104  // a new quantity, not a new level
b.crossed() == false
b.update('B', 104, 1);
b.crossed() == true  // equal counts as crossed
b.update('S', 104, 0);
b.crossed() == false
b.best_ask() == 105
```

### Question
Bids at 100 and 102: the best is the **highest**. Asks at 105 and 104: the best is the **lowest**.

### Logic
1. Keep two sorted maps from price to quantity. Sort the bids from high to low, so the best is the first element on both sides.
2. An update with 0 erases the level, everything else sets it. `erase` does nothing if the key is missing.
3. The best price is the key of the first element, if there is one.
4. The book is crossed if both sides exist and the bid is not below the ask.

### Code
```cpp
#include <functional>
#include <map>
#include <optional>

class Book {
public:
    void update(char side, int price, int qty) {
        if (side == 'B') set(bids_, price, qty);
        else set(asks_, price, qty);
    }
    std::optional<int> best_bid() const { return first(bids_); }
    std::optional<int> best_ask() const { return first(asks_); }
    bool crossed() const { return best_bid() && best_ask() && *best_bid() >= *best_ask(); }

private:
    template <class Levels>
    static void set(Levels& levels, int price, int qty) {
        if (qty == 0) levels.erase(price);
        else levels[price] = qty;
    }
    template <class Levels>
    static std::optional<int> first(const Levels& levels) {
        if (levels.empty()) return std::nullopt;
        return levels.begin()->first;
    }

    std::map<int, int, std::greater<int>> bids_;
    std::map<int, int> asks_;
};
```
The two maps have different types because of the comparison. A small template handles both, so the logic exists only once. Copying the code for the second side is how a `<` ends up the wrong way round.

## Buy through the levels
medium | 10 | order book, sweeping

Write `sweep(asks, qty, limit)`: buy up to `qty` shares from the asks, never paying more than `limit` per share. Remove what you take from the book. Return how many shares you got and what they cost in total. Levels that become empty disappear.

```cpp given
#include <map>

struct Result { int qty; long long cost; bool operator==(const Result&) const = default; };
```
```cpp starter
Result sweep(std::map<int, int>& asks, int qty, int limit) {
    return {0, 0};
}
```
```cpp tests
std::map<int, int> a{{100, 50}, {101, 30}, {105, 100}};
sweep(a, 60, 101) == Result{60, 6010}  // 50 at 100, 10 at 101
a == {{101, 20}, {105, 100}}
sweep(a, 100, 101) == Result{20, 2020}  // the rest is too expensive
a == {{105, 100}}
sweep(a, 10, 104) == Result{0, 0}
sweep(a, 100, 200) == Result{100, 10500}
a.empty()
sweep(a, 5, 200) == Result{0, 0}  // nothing there
std::map<int, int> big{{1'000'000, 100'000}};
sweep(big, 100'000, 2'000'000) == Result{100'000, 100'000'000'000}  // more than an int can hold
```

### Question
Asks: 50 at 100, 30 at 101, 100 at 105. You want 60 and pay at most 101. You get 50 at 100 and 10 at 101 and leave 20 at 101.

### Logic
1. Repeat while you still want shares, the book is not empty, and the best ask is within the limit.
2. Take the smaller of what you want and what is there.
3. Add price times quantity to the cost, in a type that is large enough.
4. Reduce both. If the level is empty, erase it.
5. The best ask is always `begin()`, also after an erase.

### Code
```cpp
#include <algorithm>

Result sweep(std::map<int, int>& asks, int qty, int limit) {
    Result got{0, 0};
    while (qty > 0 && !asks.empty() && asks.begin()->first <= limit) {
        const auto best = asks.begin();
        const int n = std::min(qty, best->second);
        got.qty += n;
        got.cost += static_cast<long long>(best->first) * n;
        qty -= n;
        best->second -= n;
        if (best->second == 0) asks.erase(best);
    }
    return got;
}
```
`best->first * n` without the cast multiplies two `int`s and overflows before the result reaches the `long long`. Convert one of the factors, not the product.

## The price that is too good
medium | 9 | matching, price-time priority, debugging
kind: bug

This function matches an incoming buy order against the waiting sell orders. The quantities are right, but the seller complains about some of the fills. Click the line that is wrong, then fix the function.

```cpp given
#include <algorithm>
#include <deque>
#include <map>
#include <vector>

struct Resting { int id, qty; };
struct Fill { int id, price, qty; bool operator==(const Fill&) const = default; };
using Asks = std::map<int, std::deque<Resting>>;
```
```cpp buggy
std::vector<Fill> buy(Asks& asks, int limit, int qty) {
    std::vector<Fill> fills;
    while (qty > 0 && !asks.empty() && asks.begin()->first <= limit) {
        auto& queue = asks.begin()->second;
        const int n = std::min(qty, queue.front().qty);
        fills.push_back({queue.front().id, limit, n});  //!bug
        qty -= n;
        queue.front().qty -= n;
        if (queue.front().qty == 0) queue.pop_front();
        if (queue.empty()) asks.erase(asks.begin());
    }
    return fills;
}
```
```cpp tests
Asks a{{100, {{1, 50}, {2, 30}}}, {101, {{3, 70}}}};
const std::vector<Fill> f = buy(a, 101, 100);
f.size() == 3
f[0] == Fill{1, 100, 50}  // the waiting order had 100
f[1] == Fill{2, 100, 30}
f[2] == Fill{3, 101, 20}
a.size() == 1
a[101].front().qty == 50
buy(a, 99, 10).empty()
```

### Question
Order 1 offered to sell at 100. The buyer was willing to pay up to 101. At which price do they trade?

### Logic
The rule of nearly every exchange: the price of the order that was already in the book counts. The buyer named a **limit**, the most they would pay, and gets a better price if one is there. The buggy line records the limit instead.

The price is the key of the level you are taking from.

### Code
```cpp
std::vector<Fill> buy(Asks& asks, int limit, int qty) {
    std::vector<Fill> fills;
    while (qty > 0 && !asks.empty() && asks.begin()->first <= limit) {
        const int price = asks.begin()->first;
        auto& queue = asks.begin()->second;
        const int n = std::min(qty, queue.front().qty);
        fills.push_back({queue.front().id, price, n});
        qty -= n;
        queue.front().qty -= n;
        if (queue.front().qty == 0) queue.pop_front();
        if (queue.empty()) asks.erase(asks.begin());
    }
    return fills;
}
```
Read the price before you erase the level. A reference to the key or to the queue is dead after `erase`.

## A small exchange
hard | 20 | matching engine, order book, interview

Write `Exchange` with `submit(id, side, price, qty)`. The side is `'B'` or `'S'`. The order trades with the opposite side as far as its price allows, best price first and for equal prices the oldest first. What is left waits in the book. The function returns the fills in the order in which they happen. `open(side, price)` returns the total quantity that waits at a price.

```cpp given
#include <algorithm>
#include <deque>
#include <functional>
#include <map>
#include <vector>

struct Fill { int resting_id, price, qty; bool operator==(const Fill&) const = default; };
```
```cpp starter
class Exchange {
public:
    std::vector<Fill> submit(int id, char side, int price, int qty) { return {}; }
    int open(char side, int price) const { return 0; }
};
```
```cpp tests
Exchange x;
x.submit(1, 'S', 101, 50).empty()
x.submit(2, 'S', 100, 30).empty()
x.submit(3, 'S', 100, 20).empty()
x.open('S', 100) == 50
x.submit(4, 'B', 99, 10).empty()  // too low, waits
x.open('B', 99) == 10
x.submit(5, 'B', 101, 60) == {Fill{2, 100, 30}, Fill{3, 100, 20}, Fill{1, 101, 10}}
x.open('S', 101) == 40
x.open('S', 100) == 0
x.open('B', 101) == 0  // completely filled, nothing left to wait
x.submit(6, 'B', 101, 100) == {Fill{1, 101, 40}}
x.open('B', 101) == 60  // the rest waits
x.submit(7, 'S', 98, 65) == {Fill{6, 101, 60}, Fill{4, 99, 5}}  // the seller gets the better prices
x.open('B', 99) == 5
x.open('S', 98) == 0
Exchange y;
within(2000, [&] { for (int i = 0; i < 100000; ++i) y.submit(i, i % 2 ? 'B' : 'S', 1000 + i % 7 - 3, 1 + i % 5); })
```

### Question
Asks: orders 2 and 3 at 100, order 1 at 101. A buy of 60 up to 101 takes 30 and 20 at 100, then 10 at 101.

### Logic
1. Keep both sides as maps from price to a queue of orders. Sort the bids from high to low, so on both sides the best level comes first.
2. An incoming buy looks at the asks, an incoming sell at the bids. The loop is the same, only the test "is this price acceptable" differs: for a buy the level must not be above the limit, for a sell not below.
3. In the loop take the first order of the best level, trade the smaller quantity at the level's price, reduce both, remove what is empty.
4. If something is left at the end, append it to the queue of its own side.
5. Write the loop once as a template and pass the test in, so there are no two versions of it.

### Code
```cpp
class Exchange {
public:
    std::vector<Fill> submit(int id, char side, int price, int qty) {
        std::vector<Fill> fills;
        if (side == 'B') {
            match(asks_, qty, fills, [price](int level) { return level <= price; });
            if (qty > 0) bids_[price].push_back({id, qty});
        } else {
            match(bids_, qty, fills, [price](int level) { return level >= price; });
            if (qty > 0) asks_[price].push_back({id, qty});
        }
        return fills;
    }
    int open(char side, int price) const {
        const auto total = [price](const auto& levels) {
            const auto it = levels.find(price);
            int sum = 0;
            if (it != levels.end()) for (const Order& o : it->second) sum += o.qty;
            return sum;
        };
        return side == 'B' ? total(bids_) : total(asks_);
    }

private:
    struct Order { int id, qty; };

    template <class Levels, class Accept>
    static void match(Levels& levels, int& qty, std::vector<Fill>& fills, Accept accept) {
        while (qty > 0 && !levels.empty() && accept(levels.begin()->first)) {
            const auto best = levels.begin();
            Order& first = best->second.front();
            const int n = std::min(qty, first.qty);
            fills.push_back({first.id, best->first, n});
            qty -= n;
            first.qty -= n;
            if (first.qty == 0) best->second.pop_front();
            if (best->second.empty()) levels.erase(best);
        }
    }

    std::map<int, std::deque<Order>, std::greater<int>> bids_;
    std::map<int, std::deque<Order>> asks_;
};
```
Interviewers now ask for the next feature: cancel, market orders, or "what if the same trader is on both sides?". Leave room for that. And never let an order trade with an empty level: the erase at the end of the loop keeps the book clean.

## Cancel in constant time
hard | 18 | order book, list iterators, hash map, interview

Write `OrderBook` for a feed with single orders:

- `add(id, side, price, qty)` puts an order at the end of the queue at its price
- `cancel(id)` removes it and returns `true`, or returns `false` if it is unknown
- `front(side, price)` returns the id of the oldest order at a price, or -1
- `total(side, price)` returns the quantity at a price
- `best(side)` returns the best price, or -1

A cancel must take the same time whether ten or a hundred thousand orders wait at the price. `total` must not add up the orders.

```cpp given
#include <functional>
#include <list>
#include <map>
#include <unordered_map>
```
```cpp starter
class OrderBook {
public:
    void add(int id, char side, int price, int qty) {}
    bool cancel(int id) { return false; }
    int front(char side, int price) const { return -1; }
    int total(char side, int price) const { return 0; }
    int best(char side) const { return -1; }
};
```
```cpp tests
OrderBook b;
b.best('B') == -1
b.add(1, 'B', 100, 10), b.add(2, 'B', 100, 20), b.add(3, 'B', 100, 30), b.add(4, 'B', 99, 5), b.add(5, 'S', 103, 7);
b.best('B') == 100
b.best('S') == 103
b.total('B', 100) == 60
b.cancel(2) == true  // from the middle
b.total('B', 100) == 40
b.front('B', 100) == 1
b.cancel(1) == true
b.front('B', 100) == 3
b.cancel(1) == false  // already gone
b.cancel(3) == true
b.best('B') == 99  // the level is empty and gone
b.total('B', 100) == 0
b.front('B', 100) == -1
b.cancel(5) == true
b.best('S') == -1
OrderBook big;
for (int i = 0; i < 60000; ++i) big.add(i, 'B', 100, 1);
within(1500, [&] { for (int i = 30000; i < 60000; ++i) big.cancel(i); for (int i = 29999; i >= 0; --i) big.cancel(i); })
big.best('B') == -1
```

### Question
In a queue of 60,000 orders, the one to cancel can be anywhere. Searching for it takes far too long. You need to know its place before you start.

### Logic
1. Each level has a **linked list** of its orders and a running total. An element can be removed from a list in constant time, and all other iterators stay valid.
2. A hash table leads from the id to everything a cancel needs: the side, the price, and the iterator into the list.
3. `add`: append to the list of the level, add to the total, and store the place in the table.
4. `cancel`: find the id in the table. If it is missing, return `false`. Otherwise reduce the total, erase the element from the list, and erase the level if the list is empty. Then remove the id from the table.
5. For the best price keep the levels in sorted maps, as before.

### Code
```cpp
class OrderBook {
public:
    void add(int id, char side, int price, int qty) {
        Level& level = side == 'B' ? bids_[price] : asks_[price];
        level.orders.push_back({id, qty});
        level.total += qty;
        where_[id] = {side, price, std::prev(level.orders.end())};
    }
    bool cancel(int id) {
        const auto it = where_.find(id);
        if (it == where_.end()) return false;
        const Place& p = it->second;
        if (p.side == 'B') remove(bids_, p);
        else remove(asks_, p);
        where_.erase(it);
        return true;
    }
    int front(char side, int price) const {
        const Level* level = find(side, price);
        return level ? level->orders.front().id : -1;
    }
    int total(char side, int price) const {
        const Level* level = find(side, price);
        return level ? level->total : 0;
    }
    int best(char side) const {
        if (side == 'B') return bids_.empty() ? -1 : bids_.begin()->first;
        return asks_.empty() ? -1 : asks_.begin()->first;
    }

private:
    struct Order { int id, qty; };
    struct Level { std::list<Order> orders; int total = 0; };
    struct Place { char side; int price; std::list<Order>::iterator at; };

    template <class Levels>
    static void remove(Levels& levels, const Place& p) {
        const auto it = levels.find(p.price);
        it->second.total -= p.at->qty;
        it->second.orders.erase(p.at);
        if (it->second.orders.empty()) levels.erase(it);
    }
    const Level* find(char side, int price) const {
        if (side == 'B') { const auto it = bids_.find(price); return it == bids_.end() ? nullptr : &it->second; }
        const auto it = asks_.find(price);
        return it == asks_.end() ? nullptr : &it->second;
    }

    std::map<int, Level, std::greater<int>> bids_;
    std::map<int, Level> asks_;
    std::unordered_map<int, Place> where_;
};
```
Finding the level still takes O(log levels). Store a pointer to the level in `Place`, and that is gone as well, because elements of a `std::map` never move. When an order trades completely, its id must leave the table too. Forgetting that is a leak that grows all day.
