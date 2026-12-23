---
title: Strings, views and vectors
about: Cut up messages without copying, and use the one container you need most
minutes: 35
---
Market data arrives as text or bytes, and prices end up in vectors. This module covers both: how to read text without making a mess in memory, and how a vector really works.

## std::string

```cpp run
#include <format>
#include <iostream>
#include <string>

int main() {
    std::string s = "AAPL";
    s += ".N";
    std::cout << s << " " << s.size() << " " << s.substr(0, 4) << "\n";
    std::cout << (s.find("MSFT") == std::string::npos ? "not found" : "found") << "\n";
    std::cout << s.starts_with("AAPL") << " " << s.ends_with(".O") << "\n";
    std::cout << std::format("{:>8} {:8.2f} {:6d}\n", s, 190.256, 100);
}
```
```out
AAPL.N 6 AAPL
not found
1 0
  AAPL.N   190.26    100
```

`find` returns a position, or `npos` if there is none. Test for it, because `npos` is a huge number and not -1. `std::format` works like f-strings in Python.

## string_view: look without copying

`substr` makes a new string, and long strings need memory from the heap. A `std::string_view` is a pointer and a length. It costs nothing to pass or to cut:

```cpp run
#include <iostream>
#include <string>
#include <string_view>

int main() {
    const std::string line = "2026-01-05T09:30:00.123456789Z,AAPL,190.25,100";
    std::string_view rest = line;
    while (true) {
        const auto comma = rest.find(',');
        std::cout << "[" << rest.substr(0, comma) << "] ";
        if (comma == std::string_view::npos) break;
        rest.remove_prefix(comma + 1);
    }
    std::cout << "\n";
}
```
```out
[2026-01-05T09:30:00.123456789Z] [AAPL] [190.25] [100]
```

A view owns nothing, so the string behind it must stay alive. As a parameter it is nearly always safe. Think twice before you store one in an object or return one.

## Text to numbers

`std::stoi` and `std::stod` are short, throw an exception on bad input and ignore garbage at the end: `stoi("12abc")` is 12. In a fast path use `std::from_chars`. It allocates nothing, throws nothing, and tells you where it stopped:

```cpp run
#include <charconv>
#include <iostream>
#include <string_view>

bool parse(std::string_view s, int& out) {
    const auto [end, error] = std::from_chars(s.data(), s.data() + s.size(), out);
    return error == std::errc{} && end == s.data() + s.size();   // no error, nothing left over
}

int main() {
    for (std::string_view s : {"100", "12abc", "", "99999999999"}) {
        int qty = 0;
        if (parse(s, qty)) std::cout << qty << "\n";
        else std::cout << "cannot read '" << s << "'\n";
    }
}
```
```out
100
cannot read '12abc'
cannot read ''
cannot read '99999999999'
```

## How a vector grows

A vector keeps its elements side by side in one block. `size()` is how many there are, and `capacity()` how many fit. When it is full, it takes a larger block and moves everything:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    std::size_t last = 99;
    for (int i = 0; i < 1000; ++i) {
        if (v.capacity() != last) { last = v.capacity(); std::cout << last << " "; }
        v.push_back(i);
    }
    std::cout << "\n";
    std::vector<int> w;
    w.reserve(1000);
    std::cout << w.size() << " " << w.capacity() << "\n";
}
```
```out
0 1 2 4 8 16 32 64 128 256 512 1024
0 1000
```

The capacity doubles here, so a thousand `push_back`s need only eleven blocks. If you know the size, call `reserve` first. Do not confuse it with `resize`, which creates elements.

| Operation | Cost |
|---|---|
| `v[i]`, `v.back()` | constant |
| `push_back` | constant on average, sometimes a move of everything |
| `insert` or `erase` in the middle | moves everything behind it |
| `pop_back` | constant |

## Remove while you look

Erasing inside a loop skips elements or runs past the end. Let the library do it:

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> qtys{100, 0, 0, 50, 0};
    const auto removed = std::erase_if(qtys, [](int q) { return q == 0; });
    std::cout << removed << " removed, " << qtys.size() << " left\n";
}
```
```out
3 removed, 2 left
```

In code from before C++20 you see `v.erase(std::remove_if(v.begin(), v.end(), f), v.end())`. It does the same.

## Tables

`std::vector<std::vector<double>>` stores every row somewhere else in memory. For numbers, one flat vector and a formula are faster, because neighbours in the table are neighbours in memory: element `(row, col)` is at `row * cols + col`.

If the size is known when you compile, `std::array<double, 10>` needs no heap at all.

> For every container, know what one operation costs and what it does to your iterators. A follow-up you should expect: why is `push_back` constant on average although it sometimes copies everything? Because the block doubles, the moves add up to less than two per element.

# Practice

## Split a line
easy | 8 | string_view, parsing

Write `split(line, sep)`, which returns the pieces between the separators as views into the line. Two separators next to each other give an empty piece. A line without a separator gives one piece.

```cpp starter
#include <string_view>
#include <vector>

std::vector<std::string_view> split(std::string_view line, char sep) {
    return {};
}
```
```cpp tests
split("AAPL,190.25,100", ',') == {"AAPL", "190.25", "100"}
split("a,,b", ',') == {"a", "", "b"}
split("a,b,", ',') == {"a", "b", ""}  // a separator at the end
split("abc", ',') == {"abc"}
split("", ',') == {""}
split("8=FIX|35=D", '|') == {"8=FIX", "35=D"}
```

### Question
`"a,,b"` has two commas, so three pieces: `a`, nothing, `b`. The number of pieces is always one more than the number of separators.

### Logic
1. Find the next separator from the current start.
2. If there is one, store the piece before it and continue right after it.
3. If there is none, the rest is the last piece, also when it is empty.

### Code
```cpp
#include <string_view>
#include <vector>

std::vector<std::string_view> split(std::string_view line, char sep) {
    std::vector<std::string_view> out;
    std::size_t start = 0;
    while (true) {
        const std::size_t end = line.find(sep, start);
        out.push_back(line.substr(start, end - start));
        if (end == std::string_view::npos) return out;
        start = end + 1;
    }
}
```
If nothing is found, `end - start` is still a huge number, and `substr` simply stops at the end of the text. The views point into `line`. Whoever keeps them must keep the line too.

## Read a tag from a FIX message
medium | 11 | parsing, string_view, interview

FIX messages are lists of `tag=value` fields. In logs they are separated by `|`. Write `tag_value(msg, tag)`, which returns the value of the first field with this tag, or an empty view if there is none.

```cpp starter
#include <string_view>

std::string_view tag_value(std::string_view msg, std::string_view tag) {
    return {};
}
```
```cpp tests
const std::string m = "8=FIX.4.4|35=D|55=AAPL|38=100|44=190.25|";
tag_value(m, "55") == "AAPL"
tag_value(m, "8") == "FIX.4.4"  // the first field
tag_value(m, "44") == "190.25"
tag_value(m, "5") == ""  // must not match inside 55
tag_value(m, "4") == ""
tag_value("35=D|58=a=b|", "58") == "a=b"  // the value may contain =
tag_value("155=x|55=y", "55") == "y"  // no separator at the end
tag_value("", "55") == ""
allocs_in([&] { tag_value(m, "44"); }) == 0
```

### Question
The tag must be the **whole** text before the first `=` of a field. A search for `"5="` would find something inside `55=AAPL`.

### Logic
1. Take one field after the other: from the current start to the next `|` or to the end.
2. Within the field, find the first `=`.
3. If the text before it is exactly the tag, return what comes after it.
4. If you reach the end, return an empty view.

### Code
```cpp
#include <string_view>

std::string_view tag_value(std::string_view msg, std::string_view tag) {
    while (!msg.empty()) {
        const auto bar = msg.find('|');
        const auto field = msg.substr(0, bar);
        const auto eq = field.find('=');
        if (eq != std::string_view::npos && field.substr(0, eq) == tag) return field.substr(eq + 1);
        if (bar == std::string_view::npos) break;
        msg.remove_prefix(bar + 1);
    }
    return {};
}
```
An empty result can mean "no such tag" or "tag with an empty value". If the difference matters, return a `std::optional<std::string_view>`.

## The zeros that survive
medium | 8 | vectors, erase, debugging
kind: bug

This function should remove all orders with quantity 0. Sometimes a zero is left. Click the line that is wrong, then fix the function.

```cpp given
#include <vector>
```
```cpp buggy
std::vector<int> drop_zeros(std::vector<int> qtys) {
    for (std::size_t i = 0; i < qtys.size(); ++i) {
        if (qtys[i] == 0)
            qtys.erase(qtys.begin() + i);  //!bug
    }
    return qtys;
}
```
```cpp tests
drop_zeros({5, 0, 7}) == {5, 7}
drop_zeros({0, 0, 3}) == {3}  // two in a row
drop_zeros({1, 0, 0, 0, 2, 0, 0}) == {1, 2}
drop_zeros({0, 0, 0, 0}).empty()
drop_zeros({}).empty()
within(100, [] { drop_zeros(std::vector<int>(200000, 0)); })  // not one move per element
```

### Question
Follow the vector 0, 0, 3 by hand. What stands at position 0 after the first erase, and which position is looked at next?

### Logic
After an erase, everything behind moves one place to the left. The next element now stands at the **same** index, but the loop goes on to the following one. The neighbour is never looked at.

You could increase `i` only when nothing was erased. That fixes the result, but each erase still moves the whole rest. `std::erase_if` moves every kept element once.

### Code
```cpp
std::vector<int> drop_zeros(std::vector<int> qtys) {
    std::erase(qtys, 0);
    return qtys;
}
```
```cpp alt
std::vector<int> drop_zeros(std::vector<int> qtys) {
    std::size_t kept = 0;
    for (int q : qtys)
        if (q != 0) qtys[kept++] = q;
    qtys.resize(kept);
    return qtys;
}
```
The second version shows what the library does: one position reads, another one writes. This pattern, "two pointers", solves many interview questions about arrays.

## Moving average in one pass
medium | 9 | vectors, running sum

Write `moving_average(x, n)`, which returns the average of each window of `n` neighbours. The result has `x.size() - n + 1` values. If `n` is 0 or larger than the input, return an empty vector. The work must not depend on `n`.

```cpp starter
#include <span>
#include <vector>

std::vector<double> moving_average(std::span<const double> x, std::size_t n) {
    return {};
}
```
```cpp tests
const std::vector<double> x{1, 2, 3, 4, 5};
moving_average(x, 2) == {1.5, 2.5, 3.5, 4.5}
moving_average(x, 5) == {3}
moving_average(x, 1) == {1, 2, 3, 4, 5}
moving_average(x, 6).empty()
moving_average(x, 0).empty()
const std::vector<double> big(200000, 2.0);
within(400, [&] { moving_average(big, 100000); })
```

### Question
For 1 2 3 4 5 and `n = 2`: 1.5, 2.5, 3.5, 4.5. The window moves by one step, so only one value enters and one leaves.

### Logic
1. Deal with the two special cases first. `x.size() - n` would wrap around if `n` were larger.
2. Add up the first `n` values and store the first average.
3. For each further value add the new one and subtract the one that leaves the window.
4. Reserve the space for the result, since you know its size.

### Code
```cpp
#include <span>
#include <vector>

std::vector<double> moving_average(std::span<const double> x, std::size_t n) {
    if (n == 0 || n > x.size()) return {};
    std::vector<double> out;
    out.reserve(x.size() - n + 1);
    double sum = 0;
    for (std::size_t i = 0; i < x.size(); ++i) {
        sum += x[i];
        if (i >= n) sum -= x[i - n];
        if (i + 1 >= n) out.push_back(sum / n);
    }
    return out;
}
```
Adding and subtracting many times collects rounding errors. For long streams of `double`, recompute the sum now and then, or keep prices as whole ticks, where the sum stays exact.

## Prices to ticks, exactly
hard | 15 | parsing, fixed point, edge cases

Exchanges send prices as text. Turning them into a `double` first costs time and can lose the last digit. Write `parse_ticks(text, decimals)`, which returns the price in units of `10^-decimals` as a whole number, so `"190.25"` with 2 decimals is `19025`.

- Fewer digits after the point are filled up: `"190.5"` is `19050`, `"190"` is `19000`.
- A leading `-` is allowed.
- Return `nullopt` for everything else: an empty text, other characters, a second point, no digit at all, or more digits after the point than `decimals` allows.

```cpp starter
#include <cstdint>
#include <optional>
#include <string_view>

std::optional<std::int64_t> parse_ticks(std::string_view text, int decimals) {
    return std::nullopt;
}
```
```cpp tests
parse_ticks("190.25", 2) == 19025
parse_ticks("190.5", 2) == 19050
parse_ticks("190", 2) == 19000
parse_ticks("-0.01", 2) == -1
parse_ticks("0.1", 1) == 1
parse_ticks(".5", 2) == 50
parse_ticks("5.", 2) == 500
parse_ticks("1234567890.123456", 6) == 1234567890123456  // a double could not hold two more digits
parse_ticks("190.255", 2) == std::nullopt  // too precise
parse_ticks("", 2) == std::nullopt
parse_ticks("-", 2) == std::nullopt
parse_ticks(".", 2) == std::nullopt
parse_ticks("1.2.3", 2) == std::nullopt
parse_ticks("12a", 2) == std::nullopt
parse_ticks("--5", 2) == std::nullopt
```

### Question
Treat the text as one long whole number and remember how many digits came after the point. `"190.5"` is 1905 with one decimal, and one more is needed, so 19050.

### Logic
1. Take off a minus sign and remember it.
2. Go through the characters. A digit extends the number: value times 10 plus digit. Count the digits, and separately those after the point.
3. A point is allowed once. Every other character is an error.
4. At the end there must have been at least one digit, and not too many after the point.
5. Multiply by 10 for each missing decimal. Apply the sign.

### Code
```cpp
#include <cstdint>
#include <optional>
#include <string_view>

std::optional<std::int64_t> parse_ticks(std::string_view text, int decimals) {
    const bool negative = text.starts_with('-');
    if (negative) text.remove_prefix(1);

    std::int64_t value = 0;
    int digits = 0, after = 0;
    bool point = false;
    for (char c : text) {
        if (c == '.') {
            if (point) return std::nullopt;
            point = true;
        } else if (c >= '0' && c <= '9') {
            value = value * 10 + (c - '0');
            ++digits;
            if (point) ++after;
        } else {
            return std::nullopt;
        }
    }
    if (digits == 0 || after > decimals) return std::nullopt;
    for (; after < decimals; ++after) value *= 10;
    return negative ? -value : value;
}
```
This version trusts the length: 19 or more digits overflow. For input from outside, refuse texts that are too long. Say so in an interview even if nobody asks.
