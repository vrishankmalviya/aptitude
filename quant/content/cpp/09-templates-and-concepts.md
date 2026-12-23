---
title: Templates and concepts
about: Write code once for many types, with errors you can read and work done by the compiler
minutes: 35
---
A template is a pattern. The compiler fills in the types and produces ordinary code for each one you use. Nothing is decided at run time, so it costs nothing at run time. That is why low-latency code is full of templates.

## Function templates

```cpp run
#include <iostream>

template <class T>
T bounded(T x, T low, T high) { return x < low ? low : high < x ? high : x; }

int main() {
    std::cout << bounded(7, 0, 5) << " " << bounded(0.25, 0.5, 1.0) << "\n";
    std::cout << bounded<double>(7, 0.5, 6.5) << "\n";     // T given by hand
}
```
```out
5 0.5
6.5
```

The compiler deduces `T` from the arguments. If they disagree, as in `bounded(7, 0.5, 6.5)`, it gives up: "no matching function". Then name the type yourself.

A template must be visible in full where it is used. So templates live in header files, not in `.cpp` files.

Be careful with names from the library. If you call `clamp(a, b, c)` with strings, the compiler also looks into the namespace of the arguments, finds `std::clamp`, and may take that one. The rule is called argument-dependent lookup. A name of your own avoids the surprise.

## Class templates and numbers as parameters

A parameter can also be a value that is known when you compile. Here the capacity is part of the type, so the storage sits inside the object, and no heap is needed:

```cpp run
#include <array>
#include <cstddef>
#include <iostream>

template <class T, std::size_t N>
class Stack {
public:
    bool push(const T& x) { if (n_ == N) return false; data_[n_++] = x; return true; }
    T pop() { return data_[--n_]; }
    std::size_t size() const { return n_; }
private:
    std::array<T, N> data_{};
    std::size_t n_ = 0;
};

int main() {
    Stack<int, 2> s;
    std::cout << s.push(1) << s.push(2) << s.push(3) << " " << s.pop() << s.size() << " " << sizeof(s) << " bytes\n";
}
```
```out
110 21 12 bytes
```

`Stack<int, 2>` and `Stack<int, 3>` are two different types with nothing in common.

## Concepts: say what you need

Without rules, a wrong type leads to an error deep inside the template. A concept names the requirement, and the message points at the call:

```cpp run
#include <concepts>
#include <iostream>
#include <string>

template <class T>
concept Priced = requires(const T& x) {
    { x.price() } -> std::convertible_to<double>;
    { x.qty() } -> std::integral;
};

double notional(const Priced auto& x) { return x.price() * x.qty(); }

struct Trade { double price() const { return 190.5; } int qty() const { return 10; } };

int main() {
    std::cout << notional(Trade{}) << "\n";
    std::cout << Priced<Trade> << Priced<std::string> << "\n";
}
```
```out
1905
10
```

A concept is a question about a type that the compiler answers with true or false. `requires` lists expressions that must compile. The library brings many: `std::integral`, `std::floating_point`, `std::invocable`, `std::ranges::range`.

## if constexpr

A template can take a different path for each kind of type. The branch that is not taken is not even compiled for that type:

```cpp run
#include <concepts>
#include <iostream>
#include <string>

template <class T>
std::string field(const T& x) {
    if constexpr (std::same_as<T, bool>) return x ? "Y" : "N";
    else if constexpr (std::integral<T>) return std::to_string(x);
    else return std::string(x);
}

int main() { std::cout << field(true) << "|" << field(100) << "|" << field("AAPL") << "\n"; }
```
```out
Y|100|AAPL
```

## Any number of arguments

`class... Args` takes any number of types. A **fold expression** puts an operator between all of them:

```cpp run
#include <iostream>

template <class... Ts>
auto total(Ts... xs) { return (xs + ... + 0); }

template <class... Ts>
void line(const Ts&... xs) { ((std::cout << xs << '|'), ...); std::cout << "\n"; }

int main() {
    std::cout << total(1, 2, 3) << " " << total() << "\n";
    line("AAPL", 100, 190.25);
}
```
```out
6 0
AAPL|100|190.25|
```

## constexpr: let the compiler do it

A `constexpr` function can run while the program is compiled. The result is part of the program, and errors show up before it ever runs:

```cpp run
#include <array>
#include <iostream>

constexpr auto make_powers() {
    std::array<long long, 10> p{1};
    for (std::size_t i = 1; i < p.size(); ++i) p[i] = p[i - 1] * 10;
    return p;
}
constexpr auto POWERS = make_powers();
static_assert(POWERS[3] == 1000);               // checked by the compiler

int main() { std::cout << POWERS[9] << "\n"; }
```
```out
1000000000
```

`static_assert` costs nothing and documents what you rely on, for example `static_assert(sizeof(Order) == 32)`.

| Tool | Decides |
|---|---|
| template | which types, when compiling |
| concept | which types are allowed |
| `if constexpr` | which code belongs to a type |
| `constexpr` | what is computed when compiling |
| `virtual` | which function runs, at run time |

> A common question: template or virtual function? Template if the type is known when you compile. The call can be inlined and costs nothing. Virtual if the choice is made at run time, such as a strategy named in a config file.

# Practice

## Largest of anything
easy | 7 | function templates

Write a function template `largest(v)` that returns the largest element of a vector of any type that has `<`. If the vector is empty, throw `std::invalid_argument`. Use only `<` on the elements.

```cpp given
#include <stdexcept>
#include <string>
#include <vector>
```
```cpp starter
template <class T>
T largest(const std::vector<T>& v) {
    return T{};
}
```
```cpp tests
largest(std::vector<int>{3, 9, 2}) == 9
largest(std::vector<double>{-1.5, -0.5}) == -0.5  // all negative
largest(std::vector<std::string>{"MSFT", "AAPL", "XOM"}) == "XOM"
throws<std::invalid_argument>([] { largest(std::vector<int>{}); })
struct P { int t; bool operator<(const P& o) const { return t < o.t; } };
largest(std::vector<P>{{1}, {5}, {2}}).t == 5  // only < exists
```

### Question
The same function works for numbers, texts and prices of your own, as long as two of them can be compared with `<`.

### Logic
1. Nothing in the vector means there is no answer: throw.
2. Start with the first element as the best. Do not start with 0, because all values may be negative.
3. Go through the rest. If the best is less than the element, the element is the new best.

### Code
```cpp
template <class T>
T largest(const std::vector<T>& v) {
    if (v.empty()) throw std::invalid_argument("no elements");
    const T* best = &v[0];
    for (const T& x : v)
        if (*best < x) best = &x;
    return *best;
}
```
The pointer avoids copying elements on the way. For numbers it makes no difference, for strings it does.

## A ring in fixed memory
medium | 12 | class templates, ring buffer

Write `Ring<T, N>`, a queue with room for `N` elements that never uses the heap:

- `push(x)` appends and returns `true`, or returns `false` if it is full
- `pop()` returns the oldest element as `std::optional<T>`, `nullopt` if it is empty
- `size()`, and `capacity()` which can be used at compile time

`N` must be a power of two, checked by the compiler.

```cpp starter
#include <array>
#include <cstddef>
#include <optional>

template <class T, std::size_t N>
class Ring {
public:
    static constexpr std::size_t capacity() { return 0; }
    bool push(const T& x) { return false; }
    std::optional<T> pop() { return std::nullopt; }
    std::size_t size() const { return 0; }
};
```
```cpp tests
static_assert(Ring<int, 4>::capacity() >= 0);
Ring<int, 4>::capacity() == 4
Ring<int, 4> r;
r.pop() == std::nullopt
(r.push(1) && r.push(2) && r.push(3) && r.push(4)) == true
r.push(5) == false  // full
r.size() == 4
r.pop() == 1  // the oldest first
r.push(5) == true
r.pop() == 2
r.pop() == 3
r.pop() == 4
r.pop() == 5
r.pop() == std::nullopt
bool ok = true;
for (int i = 0; i < 1000; ++i) { ok = ok && r.push(i) && r.push(-i) && r.pop() == i && r.pop() == -i; }
ok == true  // many times around
allocs_in([] { Ring<int, 1024> big; big.push(1); big.pop(); }) == 0
```

### Question
Four places in a circle. After 1, 2, 3, 4 it is full. Take one out, and there is room for the 5, although it goes into the place where the 1 was.

### Logic
1. Keep two counters that only go up: how many were pushed, and how many were popped. Their difference is the size. Empty and full can never be confused.
2. The place of an element is its counter modulo `N`.
3. If `N` is a power of two, the modulo is a single `& (N - 1)`. Check this with a `static_assert`.
4. `push`: if the size is `N`, say no. Otherwise store and count.
5. `pop`: if the size is 0, say nothing. Otherwise read and count.

### Code
```cpp
#include <array>
#include <cstddef>
#include <optional>

template <class T, std::size_t N>
class Ring {
    static_assert(N > 0 && (N & (N - 1)) == 0, "N must be a power of two");

public:
    static constexpr std::size_t capacity() { return N; }

    bool push(const T& x) {
        if (size() == N) return false;
        data_[pushed_++ & (N - 1)] = x;
        return true;
    }
    std::optional<T> pop() {
        if (size() == 0) return std::nullopt;
        return data_[popped_++ & (N - 1)];
    }
    std::size_t size() const { return pushed_ - popped_; }

private:
    std::array<T, N> data_{};
    std::size_t pushed_ = 0, popped_ = 0;
};
```
The counters may overflow, and it still works: unsigned numbers wrap around, and because `N` divides the range of the type, the places fit. This queue with two atomic counters is the famous lock-free queue between two threads. You build it in the module on threads.

## Only numbers, please
medium | 9 | concepts, constraints

Write a concept `Number` that is true for whole numbers and floating-point numbers, but not for `bool` and `char`. Then write `mean(range)` for every range of numbers. It returns a `double`, and 0 for an empty range. It must not accept a range of anything else.

```cpp starter
#include <concepts>
#include <ranges>

template <class T>
concept Number = true;

template <std::ranges::input_range R>
double mean(const R& values) {
    return 0;
}
```
```cpp tests
Number<int> == true
Number<double> == true
Number<unsigned long> == true
Number<bool> == false
Number<char> == false
Number<std::string> == false
mean(std::vector<int>{1, 2}) == 1.5  // not 1
mean(std::vector<double>{}) == 0
mean(std::array<float, 2>{1.0f, 2.0f}) == 1.5
mean(std::set<int>{1, 2, 6}) == 3
auto accepts = [](auto x) { return requires { mean(x); }; };
accepts(std::vector<int>{}) == true
accepts(std::vector<std::string>{}) == false
accepts(std::vector<bool>{}) == false
accepts(5) == false
```

### Question
`mean(prices)` should work for vectors, arrays and sets of numbers. `mean(names)` should be refused at the call, not somewhere inside.

### Logic
1. `std::integral` is true for whole numbers, but also for `bool` and `char`. Take these two away.
2. Add `std::floating_point`.
3. The function takes a range. The type of its elements is `std::ranges::range_value_t<R>`. Require that it is a `Number`.
4. Add everything up in a `double` and count along, because not every range knows its size.

### Code
```cpp
#include <concepts>
#include <ranges>

template <class T>
concept Number = std::floating_point<T> || (std::integral<T> && !std::same_as<T, bool> && !std::same_as<T, char>);

template <std::ranges::input_range R>
    requires Number<std::ranges::range_value_t<R>>
double mean(const R& values) {
    double sum = 0;
    std::size_t n = 0;
    for (const auto x : values) { sum += x; ++n; }
    return n ? sum / n : 0;
}
```
The sum is a `double` from the start. With `auto sum = 0` a range of whole numbers would be divided as whole numbers, and the mean of 1 and 2 would be 1.

## A table made by the compiler
medium | 10 | constexpr, lookup tables

Fees depend on the price: 1 below 100, 2 from 100 to 499, 5 from 500 on. For a hot path the answer should come from a table with one entry for every price from 0 to 1023, filled by the compiler. Write the `constexpr` function `make_fees()` and `fee(price)`, which reads the table. Prices above 1023 cost the same as 1023, and negative ones the same as 0.

```cpp starter
#include <array>

constexpr std::array<int, 1024> make_fees() {
    return {};
}
constexpr auto FEES = make_fees();

constexpr int fee(int price) {
    return FEES[price];
}
```
```cpp tests
fee(0) == 1
fee(99) == 1
fee(100) == 2
fee(499) == 2
fee(500) == 5
fee(1023) == 5
fee(100000) == 5  // above the table
fee(-3) == 1
constexpr int at_compile_time = fee(250);
at_compile_time == 2
```

### Question
The table is part of the program file. At run time, `fee(250)` only reads one number.

### Logic
1. In the `constexpr` function create an array, go through all prices and write the right fee. An ordinary loop is allowed.
2. The variable `FEES` is `constexpr`, which forces the compiler to run the function.
3. In `fee`, bring the price into the range from 0 to 1023 before you use it as an index.

### Code
```cpp
#include <algorithm>
#include <array>

constexpr std::array<int, 1024> make_fees() {
    std::array<int, 1024> t{};
    for (int p = 0; p < 1024; ++p) t[p] = p < 100 ? 1 : p < 500 ? 2 : 5;
    return t;
}
constexpr auto FEES = make_fees();

constexpr int fee(int price) {
    return FEES[std::clamp(price, 0, 1023)];
}
```
A table is not always faster. It needs room in the cache, and two comparisons are cheap. It pays off when the calculation is long or when branches are hard to predict. Measure both.

## Sum up any mix
hard | 12 | variadic templates, fold expressions

Write two templates:

- `all_positive(xs...)` returns `true` if every argument is greater than 0. For no arguments it is `true`.
- `weighted(f, xs...)` calls `f(i, x)` for every argument with its position `i` from 0, and returns the sum of the results as a `double`. The calls happen from left to right.

The arguments can have different number types.

```cpp starter
#include <cstddef>

template <class... Ts>
constexpr bool all_positive(Ts... xs) {
    return false;
}

template <class F, class... Ts>
double weighted(F f, Ts... xs) {
    return 0;
}
```
```cpp tests
all_positive(1, 2.5, 3L) == true
all_positive(1, -2.5) == false
all_positive() == true
all_positive(0) == false
weighted([](std::size_t i, double x) { return i * x; }, 10, 20.5, 30) == 80.5  // 0*10 + 1*20.5 + 2*30
weighted([](std::size_t, double x) { return x; }) == 0
std::vector<std::size_t> order;
weighted([&](std::size_t i, int) { order.push_back(i); return 0; }, 7, 8, 9);
order == {0, 1, 2}
constexpr bool checked = all_positive(1, 2);
checked == true
```

### Question
`weighted(f, 10, 20.5, 30)` is `f(0, 10) + f(1, 20.5) + f(2, 30)`. A normal function cannot take "any number of arguments of any type".

### Logic
1. For "all of them" fold with `&&`. The empty fold over `&&` is `true` by definition.
2. For the sum you need a position. Keep a counter and increase it in every call.
3. Between the operands of `+`, the order of evaluation is not defined. So do not fold the calls with `+`. Fold with the comma operator, which goes strictly from left to right, and add to a variable each time.

### Code
```cpp
#include <cstddef>

template <class... Ts>
constexpr bool all_positive(Ts... xs) {
    return ((xs > 0) && ...);
}

template <class F, class... Ts>
double weighted(F f, Ts... xs) {
    double sum = 0;
    [[maybe_unused]] std::size_t i = 0;
    ((sum += f(i++, xs)), ...);
    return sum;
}
```
In a call `g(i++, i++)` the order is not defined either. The comma in a fold is the operator, not the separator between arguments, and that is why it is safe.
