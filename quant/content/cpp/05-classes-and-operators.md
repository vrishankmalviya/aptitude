---
title: Classes and operators
about: Types that cannot hold a wrong value, and that read like ordinary numbers
minutes: 35
---
A `double price` can be negative, can be a quantity by mistake, and can be added to a time. A good class makes such nonsense impossible to write. This module shows how to build small, safe types that cost nothing at run time.

## A class with a rule

```cpp run fails
#include <iostream>
#include <stdexcept>
#include <string>

class Order {
public:
    Order(std::string symbol, int qty) : symbol_(std::move(symbol)), qty_(qty) {
        if (qty_ <= 0) throw std::invalid_argument("quantity must be positive");
    }
    int left() const { return qty_ - filled_; }
    void fill(int n) {
        if (n <= 0 || n > left()) throw std::invalid_argument("bad fill");
        filled_ += n;
    }

private:
    std::string symbol_;
    int qty_;
    int filled_ = 0;
};

int main() {
    Order o("AAPL", 100);
    o.fill(60);
    std::cout << o.left() << "\n";
    o.fill(60);
}
```
```out
40
terminate called after throwing an instance of 'std::invalid_argument'
  what():  bad fill
```

- `private` members can only be touched by the class itself, so the rule "never filled more than ordered" can only break in these few lines.
- `const` after a member function promises that it does not change the object. Only such functions can be called on a `const Order&`.
- The list after the colon **initialises** the members. Use it instead of assigning in the body.

`struct` and `class` are the same thing, except that members of a struct are public by default. Use a struct for plain data without rules.

## The order of members

Members are initialised in the order in which they are **declared**, not in the order of your list. If one uses another, this matters:

```cpp run
#include <iostream>

struct Band {
    double low, high;                                   // low comes first
    Band(double mid, double width) : low(mid - width / 2), high(low + width) {}
};

int main() {
    Band b(100, 4);
    std::cout << b.low << " " << b.high << "\n";
}
```
```out
98 102
```

## explicit

A constructor with one parameter also works as a silent conversion. Then a function that takes an `Order` accepts a plain number, and nobody sees it. Write `explicit` in front of every constructor that can be called with one argument, unless you want the conversion.

## Strong types

A price and a quantity are both whole numbers. Wrap each in a type of its own, and the compiler finds swapped arguments for you:

```cpp run
#include <cstdint>
#include <iostream>

struct Price { std::int64_t ticks; };
struct Qty   { std::int64_t shares; };

std::int64_t notional(Price p, Qty q) { return p.ticks * q.shares; }

int main() {
    std::cout << notional(Price{19025}, Qty{100}) << "\n";
    // notional(Qty{100}, Price{19025});  does not compile
    std::cout << sizeof(Price) << " bytes, the same as the number inside\n";
}
```
```out
1902500
8 bytes, the same as the number inside
```

## Operators

You can say what `+`, `==`, `<` or `<<` mean for your type. With `<=>` and `= default` the compiler writes all six comparisons, member by member:

```cpp run
#include <compare>
#include <cstdint>
#include <iostream>

struct Price {
    std::int64_t ticks = 0;
    auto operator<=>(const Price&) const = default;
    Price& operator+=(Price o) { ticks += o.ticks; return *this; }
    friend Price operator+(Price a, Price b) { return a += b; }
    friend std::ostream& operator<<(std::ostream& out, Price p) {
        return out << p.ticks / 100 << "." << (p.ticks % 100 < 10 ? "0" : "") << p.ticks % 100;
    }
};

int main() {
    const Price bid{19025}, ask{19030};
    std::cout << bid << " " << ask << " " << (bid < ask) << " " << bid + Price{5} << "\n";
}
```
```out
190.25 190.30 1 190.30
```

Define only what makes sense. Two prices can be compared. Adding two prices is already doubtful, and multiplying them is nonsense, so leave it out.

## Rule of five, rule of zero

If your class owns something raw, such as a pointer from `new`, the compiler's copy is wrong: it copies the pointer, and two objects delete the same memory.

```cpp run fails
#include <cstddef>

struct Buffer {
    std::size_t n;
    double* data;
    explicit Buffer(std::size_t size) : n(size), data(new double[size]{}) {}
    ~Buffer() { delete[] data; }
};

int main() {
    Buffer a(10);
    Buffer b = a;      // copies the pointer, not the numbers
}
```
```out
Double delete: this memory was already freed.
```

If you write one of destructor, copy constructor, copy assignment, move constructor or move assignment, you nearly always need all five. Better: use a `std::vector` as the member and write **none**.

> Expect to be asked for the rule of five and then to be shown a class with a raw pointer and only a destructor. Name the double delete first, then the fix, then say that you would use a vector.

# Practice

## Which member comes first
easy | 5 | constructors, member order
kind: trace

What does this program print?

```cpp trace
#include <iostream>

struct Noisy {
    int id;
    Noisy(int i) : id(i) { std::cout << i; }
};

struct Engine {
    Noisy c;
    Noisy a;
    Noisy b;
    Engine() : a(1), b(a.id + 1), c(3) { std::cout << "E"; }
};

int main() {
    Engine e;
    std::cout << " " << e.a.id << e.b.id << e.c.id << "\n";
}
```
```out
312E 123
```

### Question
The list after the colon says a, b, c. The class declares c, a, b. Which one counts?

### Logic
1. Members are created in the order of the declaration: `c`, then `a`, then `b`.
2. So 3 is printed first, then 1. `b` gets `a.id + 1`, which is 2, and `a` exists already.
3. Then the body of the constructor prints `E`.

### Code
```cpp
#include <iostream>

int main() {
    std::cout << "312E 123\n";
}
```
Compilers warn when the two orders differ. Take the warning seriously, and write the list in the order of the declaration.

## A position with a memory
easy | 9 | classes, const

Write a class `Position` with `trade(qty, price)`, where `qty` is negative for a sell, and three functions that can be called on a constant object: `qty()`, `cash()`, and `value(price)`, the profit if everything were closed at this price: cash plus quantity times price. A trade with quantity 0 or a price that is not positive throws `std::invalid_argument` and changes nothing.

```cpp starter
#include <stdexcept>

class Position {
public:
    void trade(int qty, double price) {}
    int qty() const { return 0; }
    double cash() const { return 0; }
    double value(double price) const { return 0; }
};
```
```cpp tests
Position p;
p.trade(100, 190.0);
p.qty() == 100
p.cash() == -19000
p.value(191.0) == 100  // one dollar up on 100 shares
p.trade(-100, 192.0);
p.qty() == 0
p.value(500.0) == 200  // flat, so the price does not matter
throws<std::invalid_argument>([&] { p.trade(0, 100); })
throws<std::invalid_argument>([&] { p.trade(10, -1); })
p.cash() == 200  // the bad trades changed nothing
[](const Position& c) { return c.value(1.0); }(p) == 200  // works on a constant object
```

### Question
Buy 100 at 190: cash is -19,000. At a price of 191 the shares are worth 19,100, so the profit is 100.

### Logic
1. Store the quantity and the cash as private members that start at 0.
2. Check the arguments **before** you change anything.
3. A trade adds the quantity and subtracts quantity times price from the cash.
4. Mark the three questions as `const`.

### Code
```cpp
#include <stdexcept>

class Position {
public:
    void trade(int qty, double price) {
        if (qty == 0 || !(price > 0)) throw std::invalid_argument("bad trade");
        qty_ += qty;
        cash_ -= qty * price;
    }
    int qty() const { return qty_; }
    double cash() const { return cash_; }
    double value(double price) const { return cash_ + qty_ * price; }

private:
    int qty_ = 0;
    double cash_ = 0;
};
```
`!(price > 0)` also refuses `NaN`. The check `price <= 0` would let it through, because every comparison with `NaN` is false.

## A price type
medium | 11 | operators, spaceship, strong types

Write a struct `Price` that holds a number of ticks as `std::int64_t ticks`. It should support:

- all comparisons between prices
- `price + n` and `price - n`, where `n` is a number of ticks, giving a `Price`
- `price - price`, giving the distance in ticks as `std::int64_t`

`price + price` must not compile, and a plain number must not turn into a `Price` by itself.

```cpp starter
#include <compare>
#include <cstdint>

struct Price {
    std::int64_t ticks = 0;

    bool operator==(const Price&) const { return false; }
    std::strong_ordering operator<=>(const Price&) const { return std::strong_ordering::equal; }
    friend Price operator+(Price p, std::int64_t) { return p; }
    friend Price operator-(Price p, std::int64_t) { return p; }
    friend std::int64_t operator-(Price, Price) { return 0; }
};
```
```cpp tests
auto can_add = [](auto a, auto b) { return requires { a + b; }; };
(Price{100} < Price{101}) == true
(Price{100} == Price{100}) == true
(Price{100} >= Price{101}) == false
(Price{100} + 5).ticks == 105
(Price{100} - 5).ticks == 95
Price{105} - Price{100} == 5
Price{100} - Price{105} == -5
can_add(Price{1}, Price{2}) == false  // a price plus a price means nothing
can_add(Price{1}, 2) == true
std::is_convertible_v<std::int64_t, Price> == false
std::max(Price{3}, Price{7}).ticks == 7
```

### Question
A price is a point on a scale, and a number of ticks is a distance. Point minus point is a distance, point plus distance is a point, point plus point has no meaning. Times work the same way.

### Logic
1. Let the compiler write the comparisons: one defaulted `<=>` replaces both functions of the starter.
2. Add `+` and `-` with a number.
3. Add `-` between two prices, which returns the number.
4. Do not write `+` between prices.

A struct without constructors never converts from a plain number, so the last wish comes for free.

### Code
```cpp
#include <compare>
#include <cstdint>

struct Price {
    std::int64_t ticks = 0;

    auto operator<=>(const Price&) const = default;
    friend Price operator+(Price p, std::int64_t n) { return {p.ticks + n}; }
    friend Price operator-(Price p, std::int64_t n) { return {p.ticks - n}; }
    friend std::int64_t operator-(Price a, Price b) { return a.ticks - b.ticks; }
};
```
`std::chrono` is built on the same idea with `time_point` and `duration`. If you know it, mention it: it shows that you have seen this design at work.

## Two objects, one buffer
medium | 11 | rule of five, copies, debugging
kind: bug

`Samples` stores numbers in memory from `new`. As long as nobody copies an object, all is well. A copy leads to a double delete, and changing the copy changes the original. Click the line that makes copies dangerous, then fix the class. You may change the members.

```cpp given
#include <algorithm>
#include <cstddef>
#include <vector>
```
```cpp buggy
class Samples {
public:
    explicit Samples(std::size_t n) : n_(n), data_(new double[n]{}) {}
    ~Samples() { delete[] data_; }
    double& operator[](std::size_t i) { return data_[i]; }
    double operator[](std::size_t i) const { return data_[i]; }
    std::size_t size() const { return n_; }

private:
    std::size_t n_;
    double* data_;  //!bug
};
```
```cpp tests
Samples a(3);
a[0] = 1.5;
{ Samples b = a; b[0] = 9; }
a[0] == 1.5  // the copy had its own numbers
Samples c(1);
c = a;
c.size() == 3
c[0] == 1.5
c = *&c;
c[0] == 1.5  // assigned to itself
leaked_by([] { Samples x(5), y(2); y = x; Samples z(std::move(x)); }) == 0
```

### Question
What exactly does the compiler copy when it copies a `Samples`? And who deletes what afterwards?

### Logic
It copies the members one by one: the size and the **address**. Both objects then use the same block, and both delete it.

You could write a copy constructor, a copy assignment, a move constructor and a move assignment. But the class has no reason to manage memory itself. With a `std::vector` as its member, all five are right without a line of code.

### Code
```cpp
class Samples {
public:
    explicit Samples(std::size_t n) : data_(n) {}
    double& operator[](std::size_t i) { return data_[i]; }
    double operator[](std::size_t i) const { return data_[i]; }
    std::size_t size() const { return data_.size(); }

private:
    std::vector<double> data_;
};
```
```cpp alt
class Samples {
public:
    explicit Samples(std::size_t n) : n_(n), data_(new double[n]{}) {}
    Samples(const Samples& o) : n_(o.n_), data_(new double[o.n_]) { std::copy(o.data_, o.data_ + n_, data_); }
    Samples(Samples&& o) noexcept : n_(o.n_), data_(o.data_) { o.n_ = 0; o.data_ = nullptr; }
    Samples& operator=(Samples o) noexcept { std::swap(n_, o.n_); std::swap(data_, o.data_); return *this; }
    ~Samples() { delete[] data_; }
    double& operator[](std::size_t i) { return data_[i]; }
    double operator[](std::size_t i) const { return data_[i]; }
    std::size_t size() const { return n_; }

private:
    std::size_t n_;
    double* data_;
};
```
The second version shows "copy and swap": the assignment takes its argument **by value**, so the copy is made before anything is touched, and then the two swap their contents. Interviewers like it because it is short and safe.

## A window that never grows
hard | 15 | ring buffer, classes, running statistics

Write a class `RollingStats` for the last `n` values of a stream. `add(x)` takes a value and, when the window is full, drops the oldest. `mean()` and `max()` describe the values in the window, and `count()` says how many there are. `add` and `mean` take constant time, and `add` allocates nothing after construction. `mean()` and `max()` of an empty window return 0.

```cpp starter
#include <cstddef>
#include <vector>

class RollingStats {
public:
    explicit RollingStats(std::size_t n) {}
    void add(double x) {}
    std::size_t count() const { return 0; }
    double mean() const { return 0; }
    double max() const { return 0; }
};
```
```cpp tests
RollingStats r(3);
r.count() == 0
r.mean() == 0
r.add(5);
r.add(1);
r.mean() == 3  // two values so far
r.add(3);
r.max() == 5
r.add(2);
r.count() == 3
r.mean() == 2  // 1, 3, 2
r.max() == 3  // the 5 is gone
r.add(-4), r.add(-6), r.add(-5);
r.max() == -4
r.mean() == -5
allocs_in([&] { for (int i = 0; i < 100; ++i) r.add(i); }) == 0
r.mean() == 98
RollingStats big(1000);
within(400, [&] { for (int i = 0; i < 300000; ++i) big.add(i % 777); })
```

### Question
With a window of 3 and the values 5, 1, 3, 2, the 5 has left when 2 arrives. The window holds 1, 3, 2.

### Logic
1. Keep the values in a fixed array and a position that runs in a circle: after the last place comes the first again.
2. If the window is full, the value at this position is the oldest. Subtract it from the sum, then overwrite it.
3. The mean is the sum divided by the count.
4. For the maximum, look through the window when somebody asks. That is allowed, because only `add` and `mean` must be constant.

### Code
```cpp
#include <algorithm>
#include <cstddef>
#include <vector>

class RollingStats {
public:
    explicit RollingStats(std::size_t n) : buf_(n) {}

    void add(double x) {
        if (count_ == buf_.size()) sum_ -= buf_[at_];
        else ++count_;
        buf_[at_] = x;
        sum_ += x;
        if (++at_ == buf_.size()) at_ = 0;
    }
    std::size_t count() const { return count_; }
    double mean() const { return count_ ? sum_ / count_ : 0; }
    double max() const { return count_ ? *std::max_element(buf_.begin(), buf_.begin() + count_) : 0; }

private:
    std::vector<double> buf_;
    std::size_t at_ = 0, count_ = 0;
    double sum_ = 0;
};
```
While the window is filling, the values stand at the places 0 to `count - 1`, so the search over the first `count` places is right in both phases. If the maximum is needed after every value, keep a queue of candidates instead. The logic track has that question.
