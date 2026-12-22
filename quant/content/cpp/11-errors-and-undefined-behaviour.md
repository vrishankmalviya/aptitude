---
title: Errors and undefined behaviour
about: Report failures properly, stay correct when something throws, and know what the compiler may assume
minutes: 35
---
There are two kinds of trouble. A **failure** is something you can foresee, such as a bad message or a missing price, and the program must handle it. **Undefined behaviour** is a broken promise in your own code, and after it nothing is guaranteed any more. This module covers both.

## Exceptions

`throw` leaves the function, and all functions above it, until somebody catches. On the way every local object is destroyed, so RAII keeps working:

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>

struct Lock {
    ~Lock() { std::cout << "unlocked\n"; }
};

double price_of(const std::string& symbol) {
    if (symbol != "AAPL") throw std::out_of_range("no price for " + symbol);
    return 190;
}

int main() {
    try {
        Lock lock;
        std::cout << price_of("AAPL") << "\n";
        std::cout << price_of("XOM") << "\n";
    } catch (const std::out_of_range& e) {
        std::cout << e.what() << "\n";
    }
}
```
```out
190
unlocked
no price for XOM
```

Catch by `const` reference. Catching by value cuts the object down to its base, the slicing you know from the last module. Use `throw;` to pass on the same exception.

A function marked `noexcept` promises not to throw. If an exception leaves it anyway, the program ends at once. Destructors are `noexcept` by default, and must stay so.

## Errors as values

An exception is good for rare failures that somebody far away handles. It is slow when it happens: in a small test, throwing and catching took about 1,300 nanoseconds, returning an error 1 to 2. For failures that are part of normal life, return them:

```cpp run
#include <charconv>
#include <expected>
#include <iostream>
#include <string>
#include <string_view>

enum class Error { empty, not_a_number, out_of_range };

std::expected<int, Error> parse_qty(std::string_view s) {
    if (s.empty()) return std::unexpected(Error::empty);
    int n = 0;
    const auto [end, code] = std::from_chars(s.data(), s.data() + s.size(), n);
    if (code != std::errc{} || end != s.data() + s.size()) return std::unexpected(Error::not_a_number);
    if (n <= 0 || n > 1'000'000) return std::unexpected(Error::out_of_range);
    return n;
}

int main() {
    for (std::string_view s : {"100", "", "12x", "-5"}) {
        if (const auto q = parse_qty(s)) std::cout << "qty " << *q << "\n";
        else std::cout << "error " << static_cast<int>(q.error()) << "\n";
    }
}
```
```out
qty 100
error 0
error 1
error 2
```

- `std::optional<T>`: a value or nothing. Enough if there is only one reason.
- `std::expected<T, E>`: a value or an error that says why. New in C++23.
- `[[nodiscard]]` in front of a function makes the compiler warn when somebody ignores the result. Put it on every function that can fail.

`assert(x > 0)` is for things that cannot happen unless the program itself is wrong. It disappears when you compile with `-DNDEBUG`, so never do real work inside an `assert`.

## What state is left behind?

If a function throws in the middle, what about the objects it was changing? People speak of three levels:

| Guarantee | Promise |
|---|---|
| basic | nothing leaks, every object is still valid, but the content may have changed |
| strong | either everything happened, or nothing |
| no-throw | it cannot fail |

You get the strong guarantee with one simple order: do everything that can fail **first**, on copies or new objects. Then change the real state with steps that cannot fail, such as `swap` or a move.

## Undefined behaviour

For some mistakes the standard makes no promise at all. The program may crash, print nonsense or seem to work. The compiler assumes that they never happen and optimises on that basis:

```cpp run fails
#include <iostream>
#include <limits>

int main() {
    int volume = std::numeric_limits<int>::max();
    volume += 1;                                    // overflow of a signed number
    std::cout << volume << "\n";
}
```
```out
Undefined behaviour: a signed integer addition overflowed.
```

This page stops there. An optimised program does not have to. A check like `if (x + 1 < x)` may be removed completely, because without overflow it can never be true.

The list to know by heart:

- reading or writing outside an array, or through a null or dangling pointer
- signed integer overflow (unsigned numbers wrap around, that is defined)
- using a variable before it has a value
- shifting by a negative number or by the width of the type or more
- dividing a whole number by zero
- a function with a return type that ends without `return`
- two threads using the same variable without protection, at least one writing
- changing a variable twice in one expression without a defined order, such as `i = i++ + i++`

## Tools that find it

A test that passes proves nothing here. Run your tests again with a sanitizer:

| Flag for g++ or clang | Finds |
|---|---|
| `-fsanitize=address` | out of bounds, use after free, double free, leaks |
| `-fsanitize=undefined` | overflow, bad shifts, null, missing return |
| `-fsanitize=thread` | data races |
| `-D_GLIBCXX_ASSERTIONS` | `vector[]` out of range, `front()` of an empty vector |
| `-Wall -Wextra -Werror` | much of it before the program even runs |

The address and the undefined sanitizer can run together. The address sanitizer alone makes a program about twice as slow, so it belongs in the tests, not in production.

> "What is undefined behaviour?" Give the definition, one surprising example such as the removed overflow check, and then say how you find it: sanitizers in every test run. The last part is what a team wants to hear.

# Practice

## The way out
easy | 6 | exceptions, destructors
kind: trace

What does this program print?

```cpp trace
#include <iostream>
#include <stdexcept>

struct G {
    char c;
    ~G() { std::cout << c; }
};

int risky(int n) {
    G a{'a'};
    if (n > 1) throw std::runtime_error("big");
    G b{'b'};
    return n;
}

int main() {
    for (int n = 0; n < 3; ++n) {
        try {
            G t{'t'};
            std::cout << risky(n);
        } catch (const std::exception& e) {
            std::cout << e.what();
        }
        std::cout << '|';
    }
    std::cout << "\n";
}
```
```out
ba0t|ba1t|atbig|
```

### Question
Each `G` prints its letter when it is destroyed. Go through the loop with `n` = 0, 1 and 2.

### Logic
1. For 0 and 1, `risky` creates `a` and `b` and returns. On the way out `b` dies first, then `a`. After that the number is printed, and then `t` dies.
2. For 2 the exception is thrown when only `a` exists. `b` was never created.
3. The exception leaves `risky`, so `a` dies. It leaves the `try` block, so `t` dies. Then the handler prints the text.

### Code
```cpp
#include <iostream>

int main() {
    std::cout << "ba0t|ba1t|atbig|\n";
}
```
The handler runs **after** the objects of the `try` block are gone. So you cannot use them there, but a lock among them has already been released.

## Read a quantity
easy | 9 | optional, parsing

Write `parse_qty(text)`, which returns the number if the text is a whole number from 1 to 1,000,000 and nothing else, otherwise `nullopt`. It must not throw.

```cpp starter
#include <optional>
#include <string_view>

std::optional<int> parse_qty(std::string_view text) {
    return 0;
}
```
```cpp tests
parse_qty("100") == 100
parse_qty("1") == 1
parse_qty("1000000") == 1000000
parse_qty("1000001") == std::nullopt
parse_qty("0") == std::nullopt
parse_qty("-5") == std::nullopt
parse_qty("") == std::nullopt
parse_qty("12x") == std::nullopt
parse_qty("x12") == std::nullopt
parse_qty(" 12") == std::nullopt  // no spaces
parse_qty("99999999999999999999") == std::nullopt  // does not fit into any int
parse_qty(std::string_view("1234").substr(0, 2)) == 12  // must stop at the end of the view
```

### Question
`"12x"` starts with a number, but it is not one. `"99999999999999999999"` is one, but it is far too large.

### Logic
1. `std::from_chars` reads a number from a range of characters. It tells you whether there was an error and where it stopped.
2. If there was an error, which includes "too large for the type", return nothing.
3. If it did not stop exactly at the end of the text, something is left over: return nothing.
4. Check the limits.

### Code
```cpp
#include <charconv>
#include <optional>
#include <string_view>

std::optional<int> parse_qty(std::string_view text) {
    int n = 0;
    const char* last = text.data() + text.size();
    const auto [end, error] = std::from_chars(text.data(), last, n);
    if (error != std::errc{} || end != last) return std::nullopt;
    if (n < 1 || n > 1'000'000) return std::nullopt;
    return n;
}
```
`atoi` returns 0 for garbage, so you cannot tell `"0"` from `"abc"`. For `"99999999999999999999"` its behaviour is undefined. Do not use it for input from outside.

## Half a transfer
medium | 11 | exception safety, strong guarantee, debugging
kind: bug

`rebalance` changes several positions. If one symbol is unknown it throws, and then **nothing** may have changed. At the moment, the changes before the bad one stay. Click the line that breaks the promise, then fix the function.

```cpp given
#include <map>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

using Book = std::map<std::string, int>;
```
```cpp buggy
void rebalance(Book& book, const std::vector<std::pair<std::string, int>>& changes) {
    for (const auto& [symbol, qty] : changes) {
        const auto it = book.find(symbol);
        if (it == book.end()) throw std::out_of_range("unknown symbol " + symbol);
        it->second += qty;  //!bug
    }
}
```
```cpp tests
Book b{{"AAPL", 100}, {"MSFT", 50}};
rebalance(b, {{"AAPL", -20}, {"MSFT", 30}});
b == {{"AAPL", 80}, {"MSFT", 80}}
throws<std::out_of_range>([&] { rebalance(b, {{"AAPL", -80}, {"XOM", 5}}); })
b == {{"AAPL", 80}, {"MSFT", 80}}  // nothing changed
rebalance(b, {{"AAPL", 1}, {"AAPL", 1}});
b.at("AAPL") == 82
throws<std::out_of_range>([&] { rebalance(b, {{"XOM", 1}}); })
b.size() == 2
```

### Question
AAPL is changed, then XOM is unknown, and the function throws. The caller thinks that nothing happened, but AAPL has already moved.

### Logic
The function mixes steps that can fail (looking up) with steps that change the state. Separate the two:

1. First do everything that can fail. Work on a copy of the book, or only collect the places to change.
2. When nothing can fail any more, make the change visible, for example with a `swap`.

If anything throws in the first part, the copy is thrown away, and the real book has never been touched.

### Code
```cpp
void rebalance(Book& book, const std::vector<std::pair<std::string, int>>& changes) {
    Book next = book;
    for (const auto& [symbol, qty] : changes) {
        const auto it = next.find(symbol);
        if (it == next.end()) throw std::out_of_range("unknown symbol " + symbol);
        it->second += qty;
    }
    book.swap(next);
}
```
```cpp alt
void rebalance(Book& book, const std::vector<std::pair<std::string, int>>& changes) {
    std::vector<int*> places;
    for (const auto& [symbol, qty] : changes) {
        const auto it = book.find(symbol);
        if (it == book.end()) throw std::out_of_range("unknown symbol " + symbol);
        places.push_back(&it->second);
    }
    for (std::size_t i = 0; i < changes.size(); ++i) *places[i] += changes[i].second;
}
```
The first version copies the whole book, the second only remembers the places. Databases solve the same problem with transactions. The idea is the same: prepare, then commit.

## Which line may do anything
medium | 9 | undefined behaviour, overflow, debugging
kind: bug

`mean_volume` returns the average of some daily volumes. It gives a wrong or no result for large numbers, although the average itself fits into an `int`. Click the line where the promise is broken, then fix the function. An empty input gives 0.

```cpp given
#include <span>
#include <vector>
```
```cpp buggy
int mean_volume(std::span<const int> volumes) {
    if (volumes.empty()) return 0;
    int total = 0;
    for (int v : volumes)
        total += v;  //!bug
    return total / static_cast<int>(volumes.size());
}
```
```cpp tests
const std::vector<int> small{10, 20, 30}, large(4, 2'000'000'000), down{-3, -4}, none;
mean_volume(small) == 20
mean_volume(large) == 2'000'000'000  // the sum is 8 billion
mean_volume(none) == 0
mean_volume(down) == -3  // cut towards zero
```

### Question
Four days with two billion shares each. Which number does not fit?

### Logic
The sum is eight billion. An `int` ends at about 2.1 billion, and going beyond that is undefined for signed numbers. It does not simply "wrap around".

Add up in a type that is large enough. A `long long` or `std::int64_t` has room for nine quintillion. Convert at the end, when the result is known to fit.

### Code
```cpp
int mean_volume(std::span<const int> volumes) {
    if (volumes.empty()) return 0;
    long long total = 0;
    for (int v : volumes) total += v;
    return static_cast<int>(total / static_cast<long long>(volumes.size()));
}
```
Divide by a signed number. If you write `total / volumes.size()`, then on a 64-bit machine the total is converted to an unsigned number first, and a negative average becomes a huge positive one.

## A chain that can fail
hard | 13 | expected, monadic functions, parsing

A message is `SYMBOL:QTY@PRICE`, for example `AAPL:100@190.25`. Write `parse_order(text)`, which returns an `Order` or the **first** error that applies, checked in this order: `Error::format` if there is no `:` or no `@` after it, `Error::symbol` if the symbol is empty, `Error::qty` if the quantity is not a whole number above 0, `Error::price` if the price is not a number above 0.

```cpp given
#include <charconv>
#include <expected>
#include <string>
#include <string_view>

enum class Error { format, symbol, qty, price };
struct Order { std::string symbol; int qty; double price; };
```
```cpp starter
std::expected<Order, Error> parse_order(std::string_view text) {
    return Order{};
}
```
```cpp tests
parse_order("AAPL:100@190.25").value().symbol == "AAPL"
parse_order("AAPL:100@190.25").value().qty == 100
parse_order("AAPL:100@190.25").value().price == 190.25
parse_order("AAPL-100@190.25").error() == Error::format
parse_order("AAPL:100").error() == Error::format
parse_order("A@B:5").error() == Error::format  // the @ must come after the :
parse_order(":100@190").error() == Error::symbol
parse_order(":x@y").error() == Error::symbol  // the first error counts
parse_order("AAPL:0@190").error() == Error::qty
parse_order("AAPL:10x@190").error() == Error::qty
parse_order("AAPL:@190").error() == Error::qty
parse_order("AAPL:10@").error() == Error::price
parse_order("AAPL:10@-5").error() == Error::price
parse_order("AAPL:10@1.5x").error() == Error::price
parse_order("").error() == Error::format
```

### Question
Cut the text into three pieces, then check each piece. The caller learns not only that it failed, but why.

### Logic
1. Find the `:`, then find the `@` behind it. If one is missing, the format is wrong.
2. Cut the three pieces as views, without copying.
3. Write one small function that reads a number of any type and insists that the whole piece is used up. It returns an `optional`.
4. Check symbol, quantity and price in this order and return the matching error.
5. Build the order only at the end. This is the only copy of text.

### Code
```cpp
#include <optional>

template <class T>
std::optional<T> number(std::string_view s) {
    T value{};
    const auto [end, error] = std::from_chars(s.data(), s.data() + s.size(), value);
    if (error != std::errc{} || end != s.data() + s.size()) return std::nullopt;
    return value;
}

std::expected<Order, Error> parse_order(std::string_view text) {
    const auto colon = text.find(':');
    if (colon == std::string_view::npos) return std::unexpected(Error::format);
    const auto at = text.find('@', colon + 1);
    if (at == std::string_view::npos) return std::unexpected(Error::format);

    const auto symbol = text.substr(0, colon);
    if (symbol.empty()) return std::unexpected(Error::symbol);
    const auto qty = number<int>(text.substr(colon + 1, at - colon - 1));
    if (!qty || *qty <= 0) return std::unexpected(Error::qty);
    const auto price = number<double>(text.substr(at + 1));
    if (!price || !(*price > 0)) return std::unexpected(Error::price);

    return Order{std::string(symbol), *qty, *price};
}
```
`from_chars` for `double` also accepts `inf` and `nan`. The check `!(*price > 0)` refuses `nan`, but `inf` passes. For real input add `std::isfinite`. `std::expected` also has `and_then` and `transform`, which chain such steps without an `if` for each one.
