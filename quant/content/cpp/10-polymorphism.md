---
title: Polymorphism
about: One interface, many behaviours, decided at run time or at compile time
minutes: 30
---
A backtester runs many strategies, and it should not know them all. It needs one way to say "here is a price, what do you want to do?". C++ has three tools for that: virtual functions, `std::variant`, and templates. This module compares them.

## Virtual functions

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Strategy {
    virtual ~Strategy() = default;
    virtual int on_price(double price) = 0;      // = 0: every strategy must write this
};

struct BuyBelow : Strategy {
    double limit;
    explicit BuyBelow(double l) : limit(l) {}
    int on_price(double price) override { return price < limit ? 1 : 0; }
};

struct Momentum : Strategy {
    double last = 0;
    int on_price(double price) override {
        const int side = last == 0 ? 0 : price > last ? 1 : -1;
        last = price;
        return side;
    }
};

int main() {
    std::vector<std::unique_ptr<Strategy>> all;
    all.push_back(std::make_unique<BuyBelow>(100));
    all.push_back(std::make_unique<Momentum>());
    for (double p : {101.0, 99.0, 99.5}) {
        for (auto& s : all) std::cout << s->on_price(p) << " ";
        std::cout << "\n";
    }
}
```
```out
0 0
1 -1
1 1
```

- A class with a function `= 0` is **abstract**. You cannot create one, only classes that fill the gap.
- Write `override` always. A small difference in the parameters would otherwise create a new function that nobody calls. With `override` the compiler complains.
- The call goes through a table of function addresses, one per class. Each object holds a pointer to its table.

## The destructor must be virtual

If you delete an object through a pointer to its base, the base needs a virtual destructor. Without it only the base part is cleaned up:

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Strategy { virtual void run() = 0; };          // no virtual destructor

struct Model : Strategy {
    std::vector<int> weights = std::vector<int>(100);
    void run() override { std::cout << weights.size() << " weights\n"; }
};

int main() {
    std::unique_ptr<Strategy> s = std::make_unique<Model>();
    s->run();
}
```
```out
100 weights
Note: 1 block (400 bytes) allocated with new was never deleted.
```

By the standard this is undefined behaviour. Here you see the usual effect: the vector inside is never freed.

## Slicing

A variable of the base type has only room for the base part. Copy a derived object into it, and the rest is cut off, along with its behaviour:

```cpp run
#include <iostream>

struct Fee {
    virtual ~Fee() = default;
    virtual double of(double) const { return 0; }
};
struct Flat : Fee { double of(double) const override { return 1; } };

double by_value(Fee f)            { return f.of(100); }
double by_reference(const Fee& f) { return f.of(100); }

int main() { std::cout << by_value(Flat{}) << " " << by_reference(Flat{}) << "\n"; }
```
```out
0 1
```

So polymorphic objects travel by reference or by pointer, and a `std::vector<Fee>` can never hold a `Flat`. Take `std::vector<std::unique_ptr<Fee>>`.

## std::variant: a closed list

If all the possible types are known, a `variant` holds one of them by value, without heap and without a base class. `std::visit` picks the right function, and it does not compile if you forget a case:

```cpp run
#include <iostream>
#include <variant>
#include <vector>

struct Add    { int id, qty; };
struct Cancel { int id; };
struct Trade  { int id, qty; };
using Message = std::variant<Add, Cancel, Trade>;

template <class... Fs> struct overloaded : Fs... { using Fs::operator()...; };

int main() {
    int open = 0;
    for (const Message& m : std::vector<Message>{Add{1, 100}, Trade{1, 40}, Cancel{1}, Add{2, 50}}) {
        std::visit(overloaded{
            [&](const Add& a)    { open += a.qty; },
            [&](const Trade& t)  { open -= t.qty; },
            [&](const Cancel& c) { std::cout << "cancel " << c.id << "\n"; },
        }, m);
    }
    std::cout << open << "\n";
}
```
```out
cancel 1
110
```

The small `overloaded` template puts several lambdas into one object. You find it in nearly every code base.

## Decide when compiling

If the strategy is known when you build the program, make it a template parameter. There is no table and no pointer, and the compiler can inline the call:

```cpp run
#include <concepts>
#include <iostream>

template <class S>
concept StrategyLike = requires(S s, double p) { { s.on_price(p) } -> std::same_as<int>; };

struct BuyBelow {
    double limit;
    int on_price(double price) { return price < limit ? 1 : 0; }
};

template <StrategyLike S>
int run(S strategy) {
    int position = 0;
    for (double p : {101.0, 99.0, 98.0}) position += strategy.on_price(p);
    return position;
}

int main() { std::cout << run(BuyBelow{100}) << "\n"; }
```
```out
2
```

In older code the same idea is called CRTP: a base class template that gets the derived class as its parameter, `struct Mine : Base<Mine>`.

| | virtual | variant | template |
|---|---|---|---|
| Chosen | at run time | at run time | when compiling |
| New types | anywhere, any time | change the list | anywhere |
| New operations | change every class | one more `visit` | easy |
| Storage | usually the heap | in place, size of the largest | in place |
| Call | through a pointer | a jump by index | can be inlined |

> "What does a virtual call cost?" The jump itself is a few cycles. The real price is that the compiler cannot look inside, and that the processor may guess the target wrong. Say that you would measure before you remove one.

# Practice

## Which function runs
easy | 6 | virtual functions, override
kind: trace

What does this program print?

```cpp trace
#include <iostream>

struct Base {
    virtual ~Base() = default;
    virtual void a() const { std::cout << "Ba "; }
    void b() const { std::cout << "Bb "; }
    void both() const { a(); b(); }
};

struct Derived : Base {
    void a() const override { std::cout << "Da "; }
    void b() const { std::cout << "Db "; }
};

int main() {
    Derived d;
    const Base& r = d;
    r.a();
    r.b();
    d.b();
    d.both();
    const Base copy = d;
    copy.a();
    std::cout << "\n";
}
```
```out
Da Bb Db Da Bb Ba
```

### Question
`a` is virtual, `b` is not. For each call ask: does the type of the **object** decide, or the type of the **variable**?

### Logic
1. `r.a()`: virtual, the object is a `Derived`, so `Da`.
2. `r.b()`: not virtual, the variable is a `Base`, so `Bb`.
3. `d.b()`: the variable is a `Derived`, so `Db`.
4. `d.both()` runs inside `Base`: `a` is virtual, so `Da`. `b` is not, so `Bb`.
5. `copy` is a real `Base` object, everything else was cut off: `Ba`.

### Code
```cpp
#include <iostream>

int main() {
    std::cout << "Da Bb Db Da Bb Ba \n";
}
```
Hiding a function that is not virtual, as `Derived::b` does, is nearly always a mistake. Two people call `b` on the same object and get different results.

## A menu of fees
easy | 9 | interfaces, inheritance

A `FeeModel` has one function, `fee(qty, price)`. Write two models: `PerShare`, which takes a rate and a minimum and costs `rate * |qty|` but at least the minimum, and `Percent`, which costs a fraction of the notional `|qty| * price`. `total_fees` adds up the fees of a trade over a list of models.

```cpp given
#include <algorithm>
#include <cstdlib>
#include <memory>
#include <vector>

struct FeeModel {
    virtual ~FeeModel() = default;
    virtual double fee(int qty, double price) const = 0;
};
```
```cpp starter
struct PerShare : FeeModel {
    PerShare(double rate, double minimum) {}
    double fee(int qty, double price) const override { return 0; }
};

struct Percent : FeeModel {
    explicit Percent(double fraction) {}
    double fee(int qty, double price) const override { return 0; }
};

double total_fees(const std::vector<std::unique_ptr<FeeModel>>& models, int qty, double price) {
    return 0;
}
```
```cpp tests
near(PerShare(0.005, 1.0).fee(1000, 50), 5.0)
near(PerShare(0.005, 1.0).fee(10, 50), 1.0)  // the minimum
near(PerShare(0.005, 1.0).fee(-1000, 50), 5.0)  // a sell costs too
near(Percent(0.0001).fee(-100, 200), 2.0)
std::vector<std::unique_ptr<FeeModel>> m;
total_fees(m, 100, 10) == 0
m.push_back(std::make_unique<PerShare>(0.01, 0));
m.push_back(std::make_unique<Percent>(0.001));
near(total_fees(m, 100, 10), 2.0)
```

### Question
1,000 shares at 0.005 cost 5. Ten shares would cost 0.05, so the minimum of 1 applies.

### Logic
1. Each model stores its parameters in the constructor.
2. `fee` works with the absolute quantity, because selling is not free.
3. `total_fees` goes over the pointers and adds up what each model says. It does not need to know which models there are.

### Code
```cpp
struct PerShare : FeeModel {
    PerShare(double rate, double minimum) : rate_(rate), minimum_(minimum) {}
    double fee(int qty, double) const override { return std::max(minimum_, rate_ * std::abs(qty)); }

private:
    double rate_, minimum_;
};

struct Percent : FeeModel {
    explicit Percent(double fraction) : fraction_(fraction) {}
    double fee(int qty, double price) const override { return fraction_ * std::abs(qty) * price; }

private:
    double fraction_;
};

double total_fees(const std::vector<std::unique_ptr<FeeModel>>& models, int qty, double price) {
    double sum = 0;
    for (const auto& m : models) sum += m->fee(qty, price);
    return sum;
}
```
Write `const auto& m` in the loop. A `unique_ptr` cannot be copied, so `auto m` does not compile here. With a `shared_ptr` it would compile and count up and down for nothing.

## The strategy that never trades
medium | 8 | override, signatures, debugging
kind: bug

`Reversal` should buy when the price falls and sell when it rises. The backtest runs without an error, and the position stays 0. Click the line that is wrong, then fix the class.

```cpp given
#include <vector>

struct Strategy {
    virtual ~Strategy() = default;
    virtual int on_price(double) { return 0; }
};

inline int run(Strategy& s, const std::vector<double>& prices) {
    int position = 0;
    for (double p : prices) position += s.on_price(p);
    return position;
}
```
```cpp buggy
struct Reversal : Strategy {
    double last = 0;
    int on_price(const double& price) {  //!bug
        const int side = last == 0 ? 0 : price < last ? 1 : price > last ? -1 : 0;
        last = price;
        return side;
    }
};
```
```cpp tests
Reversal a, b, c;
run(a, {100, 99, 98, 97}) == 3
run(b, {100, 101, 100, 100}) == 0  // one sell, one buy
run(c, {100, 101, 102}) == -2
```

### Question
`run` calls `on_price` on a `Strategy&`. Which function is that, and does `Reversal` replace it?

### Logic
The base class takes a `double`, this one takes a `const double&`. For C++ these are two different functions with the same name. The virtual one is still the empty version from the base, and that is what `run` calls.

Make the parameters equal. And write `override`, because then the compiler would have refused the first version.

### Code
```cpp
struct Reversal : Strategy {
    double last = 0;
    int on_price(double price) override {
        const int side = last == 0 ? 0 : price < last ? 1 : price > last ? -1 : 0;
        last = price;
        return side;
    }
};
```
The same happens when you forget the `const` at the end of a function. Compilers have a warning for it, `-Woverloaded-virtual`, but `override` is an error, and errors get fixed.

## Apply the messages
medium | 11 | variant, visit, order book

An exchange sends three kinds of messages. Write `on_message(open, message)`, which updates a map from order id to open quantity: `Add` creates an order, `Trade` reduces it and removes it at 0, `Cancel` removes it. A `Trade` or `Cancel` for an unknown id changes nothing. The function returns the change of the total open quantity.

```cpp given
#include <map>
#include <variant>

struct Add    { int id; int qty; };
struct Cancel { int id; };
struct Trade  { int id; int qty; };
using Message = std::variant<Add, Cancel, Trade>;
```
```cpp starter
int on_message(std::map<int, int>& open, const Message& message) {
    return 0;
}
```
```cpp tests
std::map<int, int> open;
on_message(open, Add{1, 100}) == 100
on_message(open, Add{2, 50}) == 50
on_message(open, Trade{1, 40}) == -40
open == {{1, 60}, {2, 50}}
on_message(open, Trade{1, 60}) == -60
open.contains(1) == false  // completely traded
on_message(open, Cancel{2}) == -50
open.empty()
on_message(open, Cancel{9}) == 0
on_message(open, Trade{9, 5}) == 0
open.empty()  // an unknown trade must not create an order
```

### Question
Add 100, trade 40: the order has 60 left, and the total open quantity went down by 40.

### Logic
1. Visit the message with one function for each kind.
2. `Add`: store the quantity and return it.
3. `Trade`: find the order. If it does not exist, return 0. Otherwise subtract, remove it if nothing is left, and return the change.
4. `Cancel`: find the order, remember its quantity, remove it, return the change.
5. Look up with `find`, never with `[]`, which would create an order.

### Code
```cpp
template <class... Fs> struct overloaded : Fs... { using Fs::operator()...; };

int on_message(std::map<int, int>& open, const Message& message) {
    return std::visit(overloaded{
        [&](const Add& m) {
            open[m.id] = m.qty;
            return m.qty;
        },
        [&](const Trade& m) {
            const auto it = open.find(m.id);
            if (it == open.end()) return 0;
            it->second -= m.qty;
            if (it->second <= 0) open.erase(it);
            return -m.qty;
        },
        [&](const Cancel& m) {
            const auto it = open.find(m.id);
            if (it == open.end()) return 0;
            const int left = it->second;
            open.erase(it);
            return -left;
        },
    }, message);
}
```
```cpp alt
int on_message(std::map<int, int>& open, const Message& message) {
    if (const Add* m = std::get_if<Add>(&message)) { open[m->id] = m->qty; return m->qty; }
    const Trade* t = std::get_if<Trade>(&message);
    const auto it = open.find(t ? t->id : std::get<Cancel>(message).id);
    if (it == open.end()) return 0;
    const int gone = t ? t->qty : it->second;
    if ((it->second -= gone) <= 0) open.erase(it);
    return -gone;
}
```
Real feeds send trades for unknown orders after a gap in the data. Doing nothing is only the first step. Count such cases and raise an alarm, because your book is wrong from then on.

## Any callable, no heap
hard | 15 | type erasure, function pointers

`std::function` can hold any callable, but it may allocate memory for a large one. Write `FunctionRef<R(Args...)>`, a light **view** of a callable: it does not own it, it never allocates, and it is the size of two pointers. It is used for parameters, like `string_view` for strings.

```cpp starter
template <class Signature>
class FunctionRef;

template <class R, class... Args>
class FunctionRef<R(Args...)> {
public:
    template <class F>
    FunctionRef(F&& f) {}
    R operator()(Args... args) const { return R(); }
};
```
```cpp tests
auto twice = [](FunctionRef<int(int)> f, int x) { return f(f(x)); };
twice([](int x) { return x + 3; }, 1) == 7
int calls = 0;
auto counting = [&calls](int x) { ++calls; return x * 2; };
twice(counting, 5) == 20
calls == 2  // the same object was used, not a copy
struct Big { double data[50]; int operator()(int x) const { return x + int(data[49]); } } big{};
big.data[49] = 100;
twice(big, 1) == 201
allocs_in([&] { twice(big, 1); }) == 0
sizeof(FunctionRef<int(int)>) == 2 * sizeof(void*)
FunctionRef<double(double, double)> mul = [](double a, double b) { return a * b; };
auto stateful = [n = 0]() mutable { return ++n; };
FunctionRef<int()> next(stateful);
next() == 1
next() == 2
stateful() == 3  // it really is a view
```

### Question
A function wants to call something it is given. It does not care whether that is a lambda, an object with `()`, or something with a large state. It only needs the address of the thing and a way to call it.

### Logic
1. Store the address of the callable as a `void*`. The type is forgotten.
2. Also store a pointer to a small function that knows the type. It turns the `void*` back into the real type and makes the call.
3. The constructor is a template, so it knows the type at this moment. Here you create the small function: a lambda without captures converts to a function pointer.
4. The call operator passes the address and the arguments to the small function.

This trick, "forget the type but keep a function that remembers it", is called type erasure. `std::function` and `shared_ptr` use it too.

### Code
```cpp
#include <memory>
#include <type_traits>
#include <utility>

template <class Signature>
class FunctionRef;

template <class R, class... Args>
class FunctionRef<R(Args...)> {
public:
    template <class F>
        requires (!std::is_same_v<std::remove_cvref_t<F>, FunctionRef>)
    FunctionRef(F&& f)
        : object_(const_cast<void*>(static_cast<const void*>(std::addressof(f)))),
          call_([](void* o, Args... args) -> R {
              return (*static_cast<std::add_pointer_t<std::remove_reference_t<F>>>(o))(std::forward<Args>(args)...);
          }) {}

    R operator()(Args... args) const { return call_(object_, std::forward<Args>(args)...); }

private:
    void* object_;
    R (*call_)(void*, Args...);
};
```
The `requires` line stops the constructor from catching a copy of another `FunctionRef`. And because it is only a view, do not store one that was made from a temporary. In the checks above, `mul` dangles after its line, which is why it is never called.
