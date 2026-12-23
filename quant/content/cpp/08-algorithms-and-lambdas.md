---
title: Algorithms and lambdas
about: Sort, search and sum with the standard library, and pass small functions around
minutes: 30
---
The standard library has more than a hundred algorithms. You need about fifteen of them. They are shorter than loops, they are tested, and their names tell the reader what happens.

## Lambdas

A lambda is a function without a name, written right where it is used. The brackets say what it may use from outside:

```cpp run
#include <iostream>
#include <vector>

int main() {
    const double limit = 100;
    int breaches = 0;
    auto check = [limit, &breaches](double exposure) {   // limit copied, breaches by reference
        if (exposure > limit) ++breaches;
        return exposure <= limit;
    };
    std::cout << check(50) << check(150) << check(101) << " " << breaches << "\n";
}
```
```out
100 2
```

| Brackets | The lambda gets |
|---|---|
| `[]` | nothing |
| `[x]` | a copy of `x`, taken now |
| `[&x]` | `x` itself |
| `[=]`, `[&]` | everything it uses, copied or by reference |
| `[p = std::move(p)]` | a new variable, here moved in |

A lambda that captures by reference must not live longer than the variable. Take `[&]` for a lambda that is used at once, and name your captures for one that is stored or runs in another thread.

## Sorting

`std::ranges::sort` takes the container, a comparison, and a **projection** that says what to compare:

```cpp run
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct Trade { std::string symbol; int qty; double price; };

int main() {
    std::vector<Trade> t{{"MSFT", 50, 410}, {"AAPL", 100, 190}, {"AAPL", 20, 191}};
    std::ranges::sort(t, std::greater{}, &Trade::price);
    std::cout << t[0].symbol << " " << t[0].price << "\n";
    std::ranges::sort(t, {}, [](const Trade& x) { return std::tie(x.symbol, x.qty); });
    for (const auto& x : t) std::cout << x.symbol << x.qty << " ";
    std::cout << "\n";
}
```
```out
MSFT 410
AAPL20 AAPL100 MSFT50
```

Sorting by several fields is easiest with a tuple, made by `std::tie`. `sort` may swap equal elements, `stable_sort` keeps their order.

A comparison must answer "does `a` come **strictly before** `b`?". For equal elements it must say no. With `<=` it says yes in both directions, and `sort` may run out of the array:

```cpp run fails
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v(200, 5);
    std::sort(v.begin(), v.end(), [](int a, int b) { return a <= b; });
    std::cout << "sorted\n";
}
```
```out
Stopped by a library safety check: Would read out of bounds, does your comparator satisfy the strict-weak ordering requirement?
```

This page has the library's checks switched on. Without them it can crash, or worse, not crash. A `NaN` breaks the rule too, because it is neither smaller nor larger than anything. Remove missing values before you sort.

## When a full sort is too much

- `nth_element` puts the element that belongs at place `n` there, with smaller ones before it and larger ones behind. It takes O(n). That is all a median needs.
- `partial_sort` sorts only the first `k`. Good for a top ten.
- `lower_bound` and `upper_bound` search in sorted data, in O(log n).

```cpp run
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{9, 1, 8, 2, 7, 3};
    std::ranges::partial_sort(v, v.begin() + 2, std::greater{});
    std::cout << v[0] << " " << v[1] << "\n";
    std::ranges::sort(v);                                        // 1 2 3 7 8 9
    std::cout << std::ranges::upper_bound(v, 3) - v.begin() << " values are 3 or less\n";
}
```
```out
9 8
3 values are 3 or less
```

## Sums

```cpp run
#include <functional>
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    const std::vector<double> px{100, 101, 102}, qty{10, 20, 10};
    std::cout << std::accumulate(px.begin(), px.end(), 0) << " " << std::accumulate(px.begin(), px.end(), 0.0) << "\n";
    const std::vector<double> half{0.5, 0.5, 0.5};
    std::cout << std::accumulate(half.begin(), half.end(), 0) << " " << std::accumulate(half.begin(), half.end(), 0.0) << "\n";
    std::cout << std::transform_reduce(px.begin(), px.end(), qty.begin(), 0.0) << "\n";
    std::vector<double> total(3);
    std::partial_sum(qty.begin(), qty.end(), total.begin());
    std::cout << total[1] << " " << total[2] << "\n";
}
```
```out
303 303
0 1.5
4040
30 40
```

The start value decides the type of the sum. With `0` the sum is an `int`, and every step cuts off the fraction. Look at the second line: three halves add up to 0. Write `0.0`.

`transform_reduce` with two ranges multiplies in pairs and adds up. That is the scalar product. The value of a portfolio is one: weights times prices.

## Views

Views describe a computation without doing it. The work happens when you go through the result, element by element, and nothing is stored in between:

```cpp run
#include <iostream>
#include <ranges>
#include <vector>

int main() {
    const std::vector<int> qtys{100, -50, 0, 200, -30, 10};
    auto buys = qtys | std::views::filter([](int q) { return q > 0; })
                     | std::views::transform([](int q) { return q * 190; });
    for (int notional : buys | std::views::take(2)) std::cout << notional << " ";
    std::cout << "\n";
}
```
```out
19000 38000
```

| You want | Write |
|---|---|
| any, all, none | `any_of`, `all_of`, `none_of` |
| how many | `count`, `count_if` |
| where | `find`, `find_if`, `lower_bound` in sorted data |
| largest, smallest | `max_element`, `min_element` (iterator, check for `end`) |
| remove | `std::erase`, `std::erase_if` |
| without doubles | `sort`, then `unique` and `erase` |
| in groups | `sort` by the key, then `chunk_by` or a loop |

> In an interview, use the algorithm and say its cost. If you are asked to write it yourself, do so without a fight. Nobody doubts that you know `std::sort`, they want to see how you think.

# Practice

## Top trades
easy | 8 | sorting, projections

Write `top_symbols(trades, n)`, which returns the symbols of the `n` trades with the largest notional (`qty * price`), largest first. If two are equal, the symbol that comes first in the alphabet wins. If there are fewer than `n` trades, return all.

```cpp given
#include <string>
#include <vector>

struct Trade { std::string symbol; int qty; double price; };
```
```cpp starter
std::vector<std::string> top_symbols(std::vector<Trade> trades, std::size_t n) {
    return {};
}
```
```cpp tests
const std::vector<Trade> t{{"AAPL", 100, 190}, {"MSFT", 100, 400}, {"XOM", 10, 100}, {"GLD", 5, 200}};
top_symbols(t, 2) == {"MSFT", "AAPL"}
top_symbols(t, 4) == {"MSFT", "AAPL", "GLD", "XOM"}  // GLD and XOM are equal
top_symbols(t, 10).size() == 4
top_symbols({}, 3).empty()
top_symbols(t, 0).empty()
```

### Question
AAPL has 19,000, MSFT 40,000, XOM and GLD 1,000 each. The top two are MSFT and AAPL.

### Logic
1. Sort by notional from high to low, and for equal notionals by symbol from low to high.
2. Compare two trades: if the notionals differ, the larger goes first. Otherwise the smaller symbol goes first.
3. Take the first `n`, or all if there are fewer.

### Code
```cpp
#include <algorithm>

std::vector<std::string> top_symbols(std::vector<Trade> trades, std::size_t n) {
    std::ranges::sort(trades, [](const Trade& a, const Trade& b) {
        const double x = a.qty * a.price, y = b.qty * b.price;
        return x != y ? x > y : a.symbol < b.symbol;
    });
    std::vector<std::string> out;
    for (std::size_t i = 0; i < std::min(n, trades.size()); ++i) out.push_back(trades[i].symbol);
    return out;
}
```
For a small `n` and many trades, `partial_sort` does less work. The comparison stays the same.

## Volume-weighted price
easy | 7 | transform_reduce, numerics

Write `vwap(prices, qtys)`: the sum of price times quantity, divided by the total quantity. Both have the same length. If the total quantity is 0, return 0.

```cpp starter
#include <numeric>
#include <span>

double vwap(std::span<const double> prices, std::span<const int> qtys) {
    return 0;
}
```
```cpp tests
const std::vector<double> p{100, 101, 102};
const std::vector<int> q{10, 20, 10};
near(vwap(p, q), 101.0)
const std::vector<double> p2{0.5, 0.25};
const std::vector<int> q2{1, 3};
near(vwap(p2, q2), 0.3125)  // the fractions must survive
const std::vector<int> none{0, 0};
vwap(p2, none) == 0
vwap({}, {}) == 0
```

### Question
10 at 100, 20 at 101, 10 at 102: the money is 4,040 for 40 shares, so 101.

### Logic
1. Multiply in pairs and add up, starting from `0.0`.
2. Add up the quantities. Here a whole number is right.
3. Divide, unless the total is 0.

### Code
```cpp
#include <numeric>
#include <span>

double vwap(std::span<const double> prices, std::span<const int> qtys) {
    const double money = std::transform_reduce(prices.begin(), prices.end(), qtys.begin(), 0.0);
    const long long shares = std::accumulate(qtys.begin(), qtys.end(), 0LL);
    return shares ? money / shares : 0;
}
```
Two traps in one line each. A start value of `0` turns the money into an `int`. And a start value of `0` for the shares adds in `int`, which overflows above 2.1 billion shares.

## Median without a full sort
medium | 9 | nth_element, statistics

Write `median(x)`. For an odd number of values it is the one in the middle, for an even number the average of the two in the middle. An empty input gives `nullopt`. It should take O(n) on average, so do not sort. The caller's data must stay as it is.

```cpp starter
#include <algorithm>
#include <optional>
#include <vector>

std::optional<double> median(std::vector<double> x) {
    return std::nullopt;
}
```
```cpp tests
median({3, 1, 2}) == 2.0
median({4, 1, 3, 2}) == 2.5
median({7}) == 7.0
median({}) == std::nullopt
median({5, 5, 5, 1}) == 5.0
median({-1, 10}) == 4.5
const std::vector<double> data{9, 1, 5};
median(data) == 5.0
data == {9, 1, 5}
```

### Question
For 4, 1, 3, 2 the values in the middle are 2 and 3, so the answer is 2.5.

### Logic
1. An empty input has no median.
2. `nth_element` puts the right element at place `n / 2`. Everything before it is not larger.
3. If the count is odd, this is the answer.
4. If it is even, you also need the element just before in sorted order. That is the **largest** of the front part.

### Code
```cpp
#include <algorithm>
#include <optional>
#include <vector>

std::optional<double> median(std::vector<double> x) {
    if (x.empty()) return std::nullopt;
    const auto mid = x.begin() + x.size() / 2;
    std::nth_element(x.begin(), mid, x.end());
    if (x.size() % 2) return *mid;
    return (*std::max_element(x.begin(), mid) + *mid) / 2;
}
```
The function takes the vector by value on purpose: it needs a copy that it may rearrange. After `nth_element` the front part is **not** sorted, so `x[n/2 - 1]` would be wrong.

## Runs out of the array
medium | 8 | comparators, strict weak ordering, debugging
kind: bug

The orders should be sorted by price from high to low, and for equal prices by time from early to late. It works in a small test and stops the program on real data. Click the line that is wrong, then fix the function.

```cpp given
#include <algorithm>
#include <vector>

struct Order { int price; int time; };

inline std::vector<Order> many() {
    std::vector<Order> v;
    for (int i = 0; i < 300; ++i) v.push_back({100, 300 - i});
    return v;
}
inline std::vector<int> times(const std::vector<Order>& v) {
    std::vector<int> t;
    for (const Order& o : v) t.push_back(o.time);
    return t;
}
```
```cpp buggy
std::vector<Order> by_priority(std::vector<Order> orders) {
    std::sort(orders.begin(), orders.end(), [](const Order& a, const Order& b) {
        if (a.price > b.price) return true;
        return a.time <= b.time;  //!bug
    });
    return orders;
}
```
```cpp tests
times(by_priority({{100, 2}, {101, 3}, {100, 1}})) == {3, 1, 2}
times(by_priority({{100, 1}, {101, 2}})) == {2, 1}  // the later order has the better price
times(by_priority({{100, 5}, {100, 5}})) == {5, 5}
by_priority(many())[0].time == 1
by_priority(std::vector<Order>(300, Order{100, 7})).size() == 300  // all equal
```

### Question
Take `a` with price 100 and time 1, and `b` with price 101 and time 2. What does the function say for (a, b), and what for (b, a)?

### Logic
For (b, a) the price decides: true. For (a, b) the price is not larger, so the time is compared: 1 is less than 2, also true. Both come before each other, which is impossible. Equal orders have the same problem because of `<=`.

The time may only decide if the prices are **equal**. And the comparison must be strict.

### Code
```cpp
std::vector<Order> by_priority(std::vector<Order> orders) {
    std::sort(orders.begin(), orders.end(), [](const Order& a, const Order& b) {
        if (a.price != b.price) return a.price > b.price;
        return a.time < b.time;
    });
    return orders;
}
```
```cpp alt
#include <tuple>

std::vector<Order> by_priority(std::vector<Order> orders) {
    std::ranges::sort(orders, {}, [](const Order& o) { return std::tuple(-o.price, o.time); });
    return orders;
}
```
Write such comparisons always in the same form: "if the first field differs, compare it, otherwise the next". Then you cannot forget the case in the middle.

## Merge the feeds
hard | 14 | heap, k-way merge, streams

Several exchanges send ticks. Each feed is sorted by time. Write `merge_feeds(feeds)`, which returns all ticks sorted by time. For equal times, the feed with the smaller index goes first, and ticks of one feed keep their order. With `n` ticks in `k` feeds it should take O(n log k).

```cpp given
#include <cstddef>
#include <functional>
#include <queue>
#include <tuple>
#include <vector>

struct Tick { long time; int feed; int price; bool operator==(const Tick&) const = default; };
```
```cpp starter
std::vector<Tick> merge_feeds(const std::vector<std::vector<Tick>>& feeds) {
    return {};
}
```
```cpp tests
const std::vector<std::vector<Tick>> f{{{1, 0, 10}, {4, 0, 11}}, {{2, 1, 20}, {4, 1, 21}, {4, 1, 22}}, {}};
merge_feeds(f).size() == 5
merge_feeds(f)[0].price == 10
merge_feeds(f)[1].price == 20
merge_feeds(f)[2].price == 11  // equal times: feed 0 first
merge_feeds(f)[3].price == 21
merge_feeds(f)[4].price == 22
merge_feeds({}).empty()
merge_feeds({{}, {}}).empty()
```

### Question
At time 4 there are three ticks: one from feed 0 and two from feed 1. The order is feed 0, then the two of feed 1 as they came.

### Logic
1. The next tick is always one of the first unread ticks of the `k` feeds. So you need the smallest of `k` candidates, again and again. That is a heap.
2. Put the first tick of each feed that is not empty into the heap: its time, the number of the feed, and its position in the feed.
3. Take the smallest one out, append its tick to the result, and put the next tick of the same feed in.
4. If the heap compares first the time and then the feed, equal times come out in the right order. From each feed only one tick is in the heap, so its own order is safe.

### Code
```cpp
std::vector<Tick> merge_feeds(const std::vector<std::vector<Tick>>& feeds) {
    using Item = std::tuple<long, std::size_t, std::size_t>;
    std::priority_queue<Item, std::vector<Item>, std::greater<>> heap;
    std::size_t total = 0;
    for (std::size_t f = 0; f < feeds.size(); ++f) {
        total += feeds[f].size();
        if (!feeds[f].empty()) heap.emplace(feeds[f][0].time, f, 0);
    }
    std::vector<Tick> out;
    out.reserve(total);
    while (!heap.empty()) {
        const auto [time, f, i] = heap.top();
        heap.pop();
        out.push_back(feeds[f][i]);
        if (i + 1 < feeds[f].size()) heap.emplace(feeds[f][i + 1].time, f, i + 1);
    }
    return out;
}
```
`priority_queue` gives the **largest** element by default, so `std::greater` is needed here. The starter returns nothing, and "put everything together and sort" also gives the right result, in O(n log n). But it needs all data at once. The heap works on live streams too.
