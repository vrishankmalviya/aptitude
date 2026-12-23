---
title: Types, control flow and functions
about: The parts of C++ that already differ from Python on day one
minutes: 40
---
C++ runs the parts of trading where a microsecond counts: market data, order books, execution. You say exactly what the machine should do, and the compiler turns it into machine code. In return it trusts you, and some mistakes compile without a word. This module shows the basics and the first of those mistakes.

The code here is compiled by a real C++ compiler (clang) inside your browser. The first run downloads it, and after that it stays on your device.

## A whole program

```cpp run
#include <iostream>
#include <string>

int main() {
    std::string symbol = "AAPL";
    int qty = 100;
    double price = 190.25;
    bool is_buy = true;

    std::cout << symbol << " " << qty * price << " " << is_buy << "\n";
}
```
```out
AAPL 19025 1
```

- `#include` brings in a part of the standard library.
- `main` is where the program starts.
- Every variable has a type, fixed when you write it.
- `std::` is the namespace of the standard library. Write it out. `using namespace std;` in a shared header can break other people's code.

`auto` lets the compiler take the type from the value. `const` promises that a value will not change, and you should use it by default.

```cpp run
#include <iostream>

int main() {
    const auto tick = 0.05;       // double
    const auto levels = 10;       // int
    auto best = 190.25 - tick;    // double, may change later
    best -= tick;
    std::cout << best << " " << levels << "\n";
}
```
```out
190.15 10
```

## Whole numbers have a size

| Type | Size here | Use |
|---|---|---|
| `int` | 32 bits, up to about 2.1 billion | counters, small quantities |
| `std::int64_t` | 64 bits | prices in ticks, notionals, nanoseconds |
| `std::size_t` | unsigned, the size of things | what `.size()` returns |
| `double` | 64 bits, about 15 digits | analytics |

Three traps show up in almost every code review.

**Integer division cuts.** `7 / 2` is `3`. Make one side a `double` to keep the fraction.

```cpp run
#include <iostream>

int main() {
    int filled = 45, qty = 60;
    std::cout << filled / qty << " " << static_cast<double>(filled) / qty << "\n";
    std::cout << -7 / 2 << " " << -7 % 2 << "\n";
}
```
```out
0 0.75
-3 -1
```

**Signed overflow is undefined behaviour.** The language says nothing about what happens next, and the compiler may assume it never happens. This page adds a check that stops the program. A normal build would just carry on with a wrong number.

```cpp run fails
#include <iostream>

int main() {
    int qty = 50'000;
    int price_cents = 190'25'0;
    std::cout << "before\n";
    int notional = qty * price_cents;
    std::cout << notional << "\n";
}
```
```out
before
Undefined behaviour: a signed integer multiplication overflowed.
```

The product is 9.5 billion, far over the limit of an `int`. Use `std::int64_t` for anything that multiplies.

**Unsigned numbers wrap around.** `size()` is unsigned, so an empty vector gives `0 - 1`, which is a huge number.

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> fills;
    std::cout << fills.size() - 1 << "\n";
    std::cout << std::ssize(fills) - 1 << "\n";
}
```
```out
4294967295
-1
```

`std::ssize` returns a signed size, and comparisons with it behave the way you expect.

## Uninitialised variables

`int x;` inside a function has no value. Reading it is undefined behaviour too. Always give a value: `int x = 0;` or `int x{};`. Braces also refuse conversions that lose data, so `int n{3.7};` does not compile.

## Decisions and loops

```cpp run
#include <iostream>
#include <vector>

int main() {
    const std::vector<double> prices{190.0, 191.5, 189.0, 192.25};

    double high = prices[0];
    for (double p : prices) {              // every element
        if (p > high) high = p;
    }
    std::cout << "high " << high << "\n";

    for (std::size_t i = 1; i < prices.size(); ++i) {   // when you need the position
        const double move = prices[i] - prices[i - 1];
        std::cout << (move >= 0 ? "up " : "down ") << move << "\n";
    }
}
```
```out
high 192.25
up 1.5
down -2.5
up 3.25
```

`condition ? a : b` picks one of two values. A `switch` needs a `break` after every case, or it falls into the next one.

## Functions

The return type comes first. A function must be declared above the place where it is used.

```cpp run
#include <iostream>

enum class Side { Buy, Sell };

double cash_flow(Side side, int qty, double price, double fee_bps = 1.0) {
    const double gross = qty * price;
    const double fee = gross * fee_bps / 10'000;
    return side == Side::Buy ? -(gross + fee) : gross - fee;
}

int main() {
    std::cout << cash_flow(Side::Buy, 100, 190.25) << "\n";
    std::cout << cash_flow(Side::Sell, 100, 190.25, 2.5) << "\n";
}
```
```out
-19026.9
19020.2
```

`enum class` gives names to a small set of choices. It beats a `bool is_buy` or a string, because `cash_flow(true, 100, 190.25)` says nothing to the reader and `"BUY "` with a stray space compiles.

Two functions can share a name if their parameters differ. That is called overloading, and the compiler picks the closest match.

> Interview favourites from this page: what `-7 / 2` gives in C++ and in Python, what happens when an `int` overflows compared with an `unsigned`, and why `for (size_t i = v.size() - 1; i >= 0; --i)` never ends.

# Practice

## Notional in cents
easy | 6 | integer types, overflow

Write `notional_cents(qty, price_cents)` that returns quantity times price without overflowing, for quantities and prices that each fit in an `int`.

```cpp starter
#include <cstdint>

std::int64_t notional_cents(int qty, int price_cents) {
    return 0;
}
```
```cpp tests
notional_cents(100, 19025) == 1902500
notional_cents(50000, 190250) == 9512500000LL  // over the range of an int
notional_cents(-50000, 190250) == -9512500000LL
notional_cents(0, 19025) == 0
```

### Question
50,000 shares at 1,902.50 is 95,125,000.00, or 9,512,500,000 cents. That does not fit in 32 bits, which end at 2,147,483,647.

### Logic
The return type is already 64 bits wide, but that is not enough. `qty * price_cents` multiplies two `int` values, so the multiplication itself happens in 32 bits and overflows before the result is widened. Widen one of them **before** multiplying.

### Code
```cpp
#include <cstdint>

std::int64_t notional_cents(int qty, int price_cents) {
    return static_cast<std::int64_t>(qty) * price_cents;
}
```
The type of an expression depends on its operands, never on the variable that receives it. `std::int64_t x = a * b;` with two `int`s is one of the most common overflow bugs in trading code.

## Count the up days
easy | 7 | loops, vectors

Write `up_days(closes)` that counts the days whose close is higher than the day before.

```cpp starter
#include <vector>

int up_days(const std::vector<double>& closes) {
    return 0;
}
```
```cpp tests
up_days({190.0, 191.5, 189.0, 192.25}) == 2
up_days({5.0, 5.0, 5.0}) == 0  // equal is not up
up_days({7.0}) == 0
up_days({}) == 0  // an empty list must not crash
```

### Question
Compare each close with the one before it. The first day has nothing before it, so it never counts.

### Logic
1. Start a counter at 0.
2. Walk the positions from 1 to the end.
3. When the value at `i` is larger than the value at `i - 1`, add one.

Starting at 1 also takes care of lists with no element or one element, because the loop never runs.

### Code
```cpp
#include <vector>

int up_days(const std::vector<double>& closes) {
    int count = 0;
    for (std::size_t i = 1; i < closes.size(); ++i) {
        if (closes[i] > closes[i - 1]) ++count;
    }
    return count;
}
```
Writing the condition as `i < closes.size() - 1` and reading `closes[i + 1]` looks the same. With an empty vector `size() - 1` wraps to a huge number and the loop runs off the end.

## The loop that never ends
medium | 8 | unsigned, debugging
kind: bug

This function should return the position of the last fill of at least `min_qty` shares, or -1. It crashes when there is no such fill. Click the line that is wrong, then fix it.

```cpp buggy
#include <vector>

int last_big_fill(const std::vector<int>& fills, int min_qty) {
    for (std::size_t i = fills.size() - 1; i >= 0; --i) {  //!bug
        if (fills[i] >= min_qty) return static_cast<int>(i);
    }
    return -1;
}
```
```cpp tests
last_big_fill({50, 200, 30}, 100) == 1
last_big_fill({50, 200, 300}, 100) == 2
last_big_fill({50, 20, 30}, 100) == -1  // nothing is big enough
last_big_fill({}, 100) == -1
```

### Question
The search goes backwards. When something is found it works. When nothing is found, the loop should stop after position 0.

### Logic
`std::size_t` has no negative values, so `i >= 0` is always true. After position 0 the counter wraps around to the largest possible number and `fills[i]` reads far outside the vector. For an empty vector it starts out wrong as well. Count with a signed number.

### Code
```cpp
#include <vector>

int last_big_fill(const std::vector<int>& fills, int min_qty) {
    for (int i = static_cast<int>(std::ssize(fills)) - 1; i >= 0; --i) {
        if (fills[i] >= min_qty) return i;
    }
    return -1;
}
```
Compilers warn about this with `-Wextra`. Treat warnings as errors in your own projects: `-Wall -Wextra -Werror`.

## Digits of a price
medium | 8 | integers, while
kind: trace

Type exactly what this prints.

```cpp trace
#include <iostream>

int main() {
    int price = 19025;
    int sum = 0;
    while (price > 0) {
        sum += price % 10;
        price /= 10;
    }
    std::cout << sum << "\n";
    std::cout << 19025 / 100 << "." << 19025 % 100 << "\n";
    std::cout << 19005 / 100 << "." << 19005 % 100 << "\n";
}
```
```out
17
190.25
190.5
```

### Question
Three lines. The loop does something with the digits of the number, and the last two lines print a price held in cents.

### Logic
`% 10` is the last digit and `/= 10` drops it, so the loop adds up the digits. For the last two lines, work out the whole-number division and the remainder separately, and print the remainder as it is.

### Code
- The digits of 19025 are 1, 9, 0, 2 and 5, which add up to 17.
- `19025 / 100` is 190 and the remainder is 25, so it prints `190.25`.
- `19005 % 100` is 5, not 05, so the last line prints `190.5`.

That last line is a real bug that has reached real reports. Pad with `std::format("{}.{:02}", c / 100, c % 100)`.

## Round to the tick, in whole numbers
hard | 14 | integers, negatives, interview

Prices are held as whole cents. Write `to_tick(cents, tick, side)`: a `Buy` rounds down to a multiple of `tick`, a `Sell` rounds up. Prices can be negative.

```cpp starter
#include <cstdint>

enum class Side { Buy, Sell };

std::int64_t to_tick(std::int64_t cents, std::int64_t tick, Side side) {
    return cents;
}
```
```cpp tests
to_tick(19003, 5, Side::Buy) == 19000
to_tick(19003, 5, Side::Sell) == 19005
to_tick(19005, 5, Side::Buy) == 19005  // already on the grid
to_tick(19005, 5, Side::Sell) == 19005
to_tick(-3, 5, Side::Buy) == -5  // down means more negative
to_tick(-3, 5, Side::Sell) == 0
to_tick(-10, 5, Side::Sell) == -10
```

### Question
On a grid of 5, the neighbours of 19003 are 19000 and 19005. A buy takes the lower one and a sell takes the higher one. For -3 the neighbours are -5 and 0.

### Logic
1. In C++ the remainder has the sign of the left side: `-3 % 5` is `-3`.
2. If the remainder is 0, the price is on the grid. Return it.
3. Subtracting the remainder moves the price **towards zero** onto the grid. For a positive price that is the lower neighbour. For a negative price it is the upper one.
4. So a buy with a negative remainder needs one more tick down, and a sell with a positive remainder needs one more tick up.

### Code
```cpp
#include <cstdint>

enum class Side { Buy, Sell };

std::int64_t to_tick(std::int64_t cents, std::int64_t tick, Side side) {
    const std::int64_t rest = cents % tick;
    std::int64_t grid = cents - rest;
    if (side == Side::Buy && rest < 0) grid -= tick;
    if (side == Side::Sell && rest > 0) grid += tick;
    return grid;
}
```
No floats, no rounding errors, and it runs in a few nanoseconds. Interviewers usually ask for the positive version first and then say "what if the price is negative?". Now you have the answer ready.
