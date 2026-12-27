---
title: Patterns that choose and create
about: Strategy, factory, builder and singleton, each one from the problem to the code
minutes: 35
---
A **design pattern** is a solution that so many people have found that it got a name. You have already used some without knowing: the list of rules, the fake, the common way with a gap. The names are useful because one word replaces five sentences: "make it a strategy".

Do not learn them as drawings. Learn the **problem** each one solves. If you do not have the problem, you do not need the pattern.

| Pattern | The problem |
|---|---|
| Strategy | One step of the work should be replaceable |
| Factory | The caller should not have to know which class to make |
| Builder | An object needs many settings, most of them optional |
| Singleton | There must be exactly one of it |

## Strategy: replace one step

A program sends a large order in pieces. How large is each piece? There are several ideas, and the user picks one. So put the idea into an object of its own:

```cpp run
#include <iostream>
#include <memory>

class Slicer {
public:
    virtual ~Slicer() = default;
    virtual int next(int left) const = 0;
};
class Even : public Slicer {
public:
    int next(int left) const override { return left < 100 ? left : 100; }
};
class Half : public Slicer {
public:
    int next(int left) const override { return (left + 1) / 2; }
};

void send(int quantity, const Slicer& how) {
    while (quantity > 0) {
        int piece = how.next(quantity);
        std::cout << piece << " ";
        quantity -= piece;
    }
    std::cout << "\n";
}

int main() {
    send(250, Even());
    send(250, Half());
}
```
```out
100 100 50
125 63 31 16 8 4 2 1
```
```cs run same
void Send(int quantity, ISlicer how)
{
    while (quantity > 0)
    {
        int piece = how.Next(quantity);
        Console.Write($"{piece} ");
        quantity -= piece;
    }
    Console.WriteLine();
}

Send(250, new Even());
Send(250, new Half());

interface ISlicer
{
    int Next(int left);
}
class Even : ISlicer
{
    public int Next(int left) => Math.Min(left, 100);
}
class Half : ISlicer
{
    public int Next(int left) => (left + 1) / 2;
}
```
```out
100 100 50
125 63 31 16 8 4 2 1
```
```py run same
class Even:
    def next(self, left):
        return min(left, 100)

class Half:
    def next(self, left):
        return (left + 1) // 2

def send(quantity, how):
    while quantity > 0:
        piece = how.next(quantity)
        print(piece, end=" ")
        quantity -= piece
    print()

send(250, Even())
send(250, Half())
```
```out
100 100 50
125 63 31 16 8 4 2 1
```

If the step is a single function, you can hand in the function itself: `std::function<int(int)>` in C++, `Func<int, int>` in C#, for example `Send(250, left => left)`. In Python every function can be handed over just like that. That is the same pattern with less to write. Take a class when the strategy has settings, a name or several functions.

## Factory: who decides which class

The kind of an object is often only known while the program runs: it stands in a file or in a message. One place, the **factory**, turns the word into an object:

```cpp run
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>

class Order {
public:
    virtual ~Order() = default;
    virtual std::string name() const = 0;
};
class Market : public Order {
public:
    std::string name() const override { return "market order"; }
};
class Limit : public Order {
public:
    std::string name() const override { return "limit order"; }
};

std::unique_ptr<Order> make_order(const std::string& kind) {
    if (kind == "M") return std::make_unique<Market>();
    if (kind == "L") return std::make_unique<Limit>();
    throw std::invalid_argument("unknown kind " + kind);
}

int main() {
    std::cout << make_order("L")->name() << "\n";
    try {
        make_order("X");
    } catch (const std::exception& e) {
        std::cout << e.what() << "\n";
    }
}
```
```out
limit order
unknown kind X
```
```cs run same
IOrder MakeOrder(string kind) => kind switch
{
    "M" => new Market(),
    "L" => new Limit(),
    _ => throw new ArgumentException($"unknown kind {kind}"),
};

Console.WriteLine(MakeOrder("L").Name);
try
{
    MakeOrder("X");
}
catch (ArgumentException e)
{
    Console.WriteLine(e.Message);
}

interface IOrder
{
    string Name { get; }
}
class Market : IOrder
{
    public string Name => "market order";
}
class Limit : IOrder
{
    public string Name => "limit order";
}
```
```out
limit order
unknown kind X
```
```py run same
class Market:
    name = "market order"

class Limit:
    name = "limit order"

KINDS = {"M": Market, "L": Limit}

def make_order(kind):
    if kind not in KINDS:
        raise ValueError(f"unknown kind {kind}")
    return KINDS[kind]()

print(make_order("L").name)
try:
    make_order("X")
except ValueError as e:
    print(e)
```
```out
limit order
unknown kind X
```

Yes, there is an `if` over the kind. But it is the **only** one in the program. In Python a dictionary does it, because a class is a value like any other: `KINDS["L"]` is the class, and the brackets behind it make the object. Everything behind it works with the promise.

An unknown word must be an error. A factory that gives back a market order when in doubt will buy something one day that nobody wanted.

## Builder: many settings

`Order("AAPL", 100, 0, true, false, 5, "")` cannot be read. What is `true`? A **builder** collects the settings by name and makes the finished object at the end:

```cpp run
#include <iostream>
#include <stdexcept>
#include <string>

struct Order { std::string symbol; int quantity; double limit; bool day_only; };

class OrderBuilder {
    Order o_{"", 0, 0, true};
public:
    OrderBuilder& symbol(std::string s) { o_.symbol = s; return *this; }
    OrderBuilder& quantity(int q) { o_.quantity = q; return *this; }
    OrderBuilder& limit(double l) { o_.limit = l; return *this; }
    Order build() const {
        if (o_.symbol.empty() || o_.quantity <= 0) throw std::logic_error("symbol or quantity is missing");
        return o_;
    }
};

int main() {
    Order o = OrderBuilder().symbol("AAPL").quantity(100).limit(190).build();
    std::cout << o.symbol << " " << o.quantity << " " << o.limit << " " << o.day_only << "\n";
}
```
```out
AAPL 100 190 1
```
```cs run same
var o = new Order { Symbol = "AAPL", Quantity = 100, Limit = 190 };
Console.WriteLine(o);

record Order
{
    public required string Symbol { get; init; }
    public required int Quantity { get; init; }
    public decimal Limit { get; init; }
    public bool DayOnly { get; init; } = true;
}
```
```out
Order { Symbol = AAPL, Quantity = 100, Limit = 190, DayOnly = True }
```
```py run same
from dataclasses import dataclass

@dataclass(frozen=True, kw_only=True)
class Order:
    symbol: str
    quantity: int
    limit: float = 0
    day_only: bool = True

print(Order(symbol="AAPL", quantity=100, limit=190))
```
```out
Order(symbol='AAPL', quantity=100, limit=190, day_only=True)
```

Each setter gives back `*this`, the builder itself. So the calls can be chained. The check for missing values stands in `build`.

C# has most of this built in: named settings with `{ }`, and `required` makes the compiler complain about missing ones. So you rarely write a builder there. Python has named arguments with default values, and `kw_only=True` forces everybody to write the names.

## Singleton: exactly one

A **singleton** makes sure that there is only one object of a class, and that everybody can reach it:

```cpp run
#include <iostream>

class Settings {
    Settings() { std::cout << "loaded once\n"; }
public:
    static Settings& get() {
        static Settings one;
        return one;
    }
    Settings(const Settings&) = delete;
    int limit = 100;
};

int main() {
    Settings::get().limit = 50;
    std::cout << Settings::get().limit << "\n";
}
```
```out
loaded once
50
```
```cs run same
Settings.One.Limit = 50;
Console.WriteLine(Settings.One.Limit);

sealed class Settings
{
    public static Settings One { get; } = new();
    Settings() => Console.WriteLine("loaded once");
    public int Limit = 100;
}
```
```out
loaded once
50
```
```py run same
from functools import cache

class Settings:
    def __init__(self):
        print("loaded once")
        self.limit = 100

@cache
def settings():
    return Settings()

settings().limit = 50
print(settings().limit)
```
```out
loaded once
50
```

In C++ and C# the constructor is private, so nobody else can make one. Both versions are safe when several threads ask at the same time. In Python, `@cache` remembers the result of the first call and gives it back every time. Often even that is not needed: a module is loaded only once, so an object at the top of a file exists only once too.

You should know it, because it is asked for. And you should know why many people avoid it: it is a **global variable**. Every class can change it, tests influence each other, and you cannot see from outside who depends on it. The better way is mostly: make one object at the start of the program, and hand it to those who need it.

## In Python: patterns that shrink

Many patterns were invented for languages in which a function could not be passed around. In Python functions, classes and modules are values like numbers, and some patterns shrink to one line:

| Pattern | What is mostly enough in Python |
|---|---|
| Strategy | hand in a function |
| Factory | a dictionary from the word to the class |
| Builder | named arguments with default values, or a dataclass |
| Singleton | an object at the top of a module |

Sometimes a strategy needs settings, but you still want a plain function. Then write a function that **makes** one. The inner function remembers the values around it. This is called a **closure**:

```py run
def discount(percent):
    def price(base, quantity):
        return base * quantity * (1 - percent / 100)
    return price

five, ten = discount(5), discount(10)
print(five(2, 100), ten(2, 100))
```
```out
190.0 180.0
```

One trap comes with it: the inner function remembers the **variable**, not its value at that moment. If you make several of them in a loop, all see the last value. A default value catches the current one: `lambda x, p=p: x * p`.

In an interview, name the pattern and then say how you would write it in Python. That shows more than a class diagram.

# Practice

## Name the pattern
easy | 4 | patterns
kind: match
part: Factory: who decides which class
labels: strategy | factory | builder | singleton

Which pattern fits the problem?

```pairs
A message says "bond" or "share", and the right object has to be made => factory | From a word to a class, in one place
The user picks how fees are worked out => strategy | One step is replaceable
A chart has 15 settings, and mostly three are used => builder | Named settings, and a check at the end
There may be only one connection to the licence server => singleton | Exactly one, or better one object that is handed around
Sorting should work by price, by time or by size => strategy | The comparison is the replaceable step
```

### Question
Is it about choosing a class, replacing a step, many settings, or the number of objects?

### Logic
1. A word becomes an object: factory.
2. A step is exchanged: strategy.
3. Many optional values: builder.

### Code
You have used strategies for a long time: the function that you give to `std::sort` or `OrderBy` is one.

## Three ways to a price
easy | 8 | strategy
part: Strategy: replace one step

`Pricing` promises `price(base, quantity)`. Write `Plain` (base times quantity), `Bulk` (from 100 pieces on, 10 percent less) and `Member`, made with a discount in percent. Then write `cheapest(options, base, quantity)`, which gives the lowest price of all strategies in a list. The list has at least one. In C#: `IPricing`, `Price` and `Cheapest`.

```cpp given
#include <memory>
#include <vector>

class Pricing {
public:
    virtual ~Pricing() = default;
    virtual double price(double base, int quantity) const = 0;
};
using Options = std::vector<std::unique_ptr<Pricing>>;
```
```cpp head
class Plain : public Pricing { ... };
class Bulk : public Pricing { ... };
class Member : public Pricing {
public:
    explicit Member(double percent);
};
double cheapest(const Options& options, double base, int quantity);
```
```cpp tests
Plain().price(2, 100) == 200
near(Bulk().price(2, 100), 180)
Bulk().price(2, 99) == 198
near(Member(5).price(2, 100), 190)
Options all;
all.push_back(std::make_unique<Plain>());
cheapest(all, 2, 100) == 200
all.push_back(std::make_unique<Bulk>());
all.push_back(std::make_unique<Member>(5));
near(cheapest(all, 2, 100), 180)
near(cheapest(all, 2, 10), 19)
```
```cs given
public interface IPricing
{
    decimal Price(decimal basePrice, int quantity);
}
```
```cs head
decimal Cheapest(List<IPricing> options, decimal basePrice, int quantity)

public class Plain : IPricing { ... }
public class Bulk : IPricing { ... }
public class Member : IPricing
{
    public Member(decimal percent) { ... }
}
```
```cs tests
new Plain().Price(2m, 100) == 200m
new Bulk().Price(2m, 100) == 180m
new Bulk().Price(2m, 99) == 198m
new Member(5m).Price(2m, 100) == 190m
Cheapest([new Plain()], 2m, 100) == 200m
List<IPricing> all = [new Plain(), new Bulk(), new Member(5m)];
Cheapest(all, 2m, 100) == 180m
Cheapest(all, 2m, 10) == 19m
```

```py head
class Plain:
    def price(self, base, quantity): ...

class Bulk:
    def price(self, base, quantity): ...

class Member:
    def __init__(self, percent): ...
    def price(self, base, quantity): ...

def cheapest(options, base, quantity): ...
```

```py tests
Plain().price(2, 100) == 200
near(Bulk().price(2, 100), 180)
Bulk().price(2, 99) == 198
near(Member(5).price(2, 100), 190)
cheapest([Plain()], 2, 100) == 200
every = [Plain(), Bulk(), Member(5)]
near(cheapest(every, 2, 100), 180)
near(cheapest(every, 2, 10), 19)
```

### Question
Which strategy needs data of its own? Which of the five loops is `cheapest`?

### Logic
1. Each strategy is a small class with one function.
2. Only `Member` has a field.
3. `cheapest` is "best so far", and starts with the first one.

### Code
```cpp
class Plain : public Pricing {
public:
    double price(double base, int quantity) const override { return base * quantity; }
};

class Bulk : public Pricing {
public:
    double price(double base, int quantity) const override {
        return base * quantity * (quantity >= 100 ? 0.9 : 1.0);
    }
};

class Member : public Pricing {
    double percent_;
public:
    explicit Member(double percent) : percent_(percent) {}
    double price(double base, int quantity) const override {
        return base * quantity * (1 - percent_ / 100);
    }
};

double cheapest(const Options& options, double base, int quantity) {
    double best = options[0]->price(base, quantity);
    for (const auto& o : options) {
        double p = o->price(base, quantity);
        if (p < best) best = p;
    }
    return best;
}
```
```cs
decimal Cheapest(List<IPricing> options, decimal basePrice, int quantity)
{
    decimal best = options[0].Price(basePrice, quantity);
    foreach (var o in options) best = Math.Min(best, o.Price(basePrice, quantity));
    return best;
}

public class Plain : IPricing
{
    public decimal Price(decimal basePrice, int quantity) => basePrice * quantity;
}

public class Bulk : IPricing
{
    public decimal Price(decimal basePrice, int quantity) =>
        basePrice * quantity * (quantity >= 100 ? 0.9m : 1m);
}

public class Member(decimal percent) : IPricing
{
    public decimal Price(decimal basePrice, int quantity) =>
        basePrice * quantity * (1 - percent / 100);
}
```
```py
class Plain:
    def price(self, base, quantity):
        return base * quantity


class Bulk:
    def price(self, base, quantity):
        return base * quantity * (0.9 if quantity >= 100 else 1)


class Member:
    def __init__(self, percent):
        self._percent = percent

    def price(self, base, quantity):
        return base * quantity * (1 - self._percent / 100)


def cheapest(options, base, quantity):
    return min(o.price(base, quantity) for o in options)
```
`cheapest` could itself be a strategy that contains others. Patterns fit into each other.

## A function is enough
easy | 6 | strategy, functions
part: Strategy: replace one step

Write `pick(prices, good)`: it gives all prices for which the function `good` says yes, in the same order. In C# it is called `Pick`.

```cpp given
#include <functional>
#include <vector>
```
```cpp head
std::vector<int> pick(const std::vector<int>& prices, const std::function<bool(int)>& good)
```
```cpp tests
pick({5, 20, 8, 30}, [](int p) { return p > 10; }) == {20, 30}
pick({5, 20, 8}, [](int p) { return p % 2 == 0; }) == {20, 8}
pick({}, [](int) { return true; }) == {}
int limit = 8;
pick({5, 20, 8}, [&](int p) { return p <= limit; }) == {5, 8}
```
```cs head
List<int> Pick(int[] prices, Func<int, bool> good)
```
```cs tests
Pick([5, 20, 8, 30], p => p > 10) == [20, 30]
Pick([5, 20, 8], p => p % 2 == 0) == [20, 8]
Pick([], p => true) == []
int limit = 8;
Pick([5, 20, 8], p => p <= limit) == [5, 8]
```

```py head
def pick(prices, good): ...
```

```py tests
pick([5, 20, 8, 30], lambda p: p > 10) == [20, 30]
pick([5, 20, 8], lambda p: p % 2 == 0) == [20, 8]
pick([], lambda p: True) == []
limit = 8
pick([5, 20, 8], lambda p: p <= limit) == [5, 8]
```

### Question
How do you call a function that came in as a parameter?

### Logic
1. It is the loop "build".
2. The condition is `good(p)`. You call it like any other function.

### Code
```cpp
std::vector<int> pick(const std::vector<int>& prices, const std::function<bool(int)>& good) {
    std::vector<int> result;
    for (int p : prices) {
        if (good(p)) result.push_back(p);
    }
    return result;
}
```
```cs
List<int> Pick(int[] prices, Func<int, bool> good)
{
    List<int> result = [];
    foreach (int p in prices)
    {
        if (good(p)) result.Add(p);
    }
    return result;
}
```
```py
def pick(prices, good):
    result = []
    for p in prices:
        if good(p):
            result.append(p)
    return result
```
You have just written `Where` from LINQ, and `filter` from Python. The loop is written once, and the condition is the strategy.

## From a line to an object
medium | 9 | factory, parsing
part: Factory: who decides which class

`Event` promises `effect()`, the change of the balance. Write `Deposit` (plus the amount), `Fee` (minus the amount) and the factory `make_event(line)` for lines such as `"deposit 100"` or `"fee 5"`. For an unknown word it throws `std::invalid_argument`, `ArgumentException` or `ValueError`. In C#: `IEvent`, `Effect` and `MakeEvent`.

```cpp given
#include <memory>
#include <sstream>
#include <stdexcept>
#include <string>

class Event {
public:
    virtual ~Event() = default;
    virtual int effect() const = 0;
};
```
```cpp head
class Deposit : public Event { ... };
class Fee : public Event { ... };
std::unique_ptr<Event> make_event(const std::string& line);
```
```cpp tests
make_event("deposit 100")->effect() == 100
make_event("fee 5")->effect() == -5
make_event("fee 0")->effect() == 0
throws<std::invalid_argument>([] { make_event("gift 9"); })
throws<std::invalid_argument>([] { make_event(""); })
dynamic_cast<Fee*>(make_event("fee 5").get()) != nullptr
```
```cs given
public interface IEvent
{
    int Effect { get; }
}
```
```cs head
IEvent MakeEvent(string line)

public class Deposit : IEvent { ... }
public class Fee : IEvent { ... }
```
```cs tests
MakeEvent("deposit 100").Effect == 100
MakeEvent("fee 5").Effect == -5
MakeEvent("fee 0").Effect == 0
Throws<ArgumentException>(() => MakeEvent("gift 9"))
Throws<ArgumentException>(() => MakeEvent(""))
MakeEvent("fee 5") is Fee
```

```py head
class Deposit:
    def effect(self): ...

class Fee:
    def effect(self): ...

def make_event(line): ...
```

```py tests
make_event("deposit 100").effect() == 100
make_event("fee 5").effect() == -5
make_event("fee 0").effect() == 0
raises(ValueError, lambda: make_event("gift 9"))
raises(ValueError, lambda: make_event(""))
isinstance(make_event("fee 5"), Fee)
```

### Question
Where is the only place in which the words "deposit" and "fee" may stand?

### Logic
1. Cut the line into a word and a number.
2. Choose the class by the word, and hand the number to its constructor.
3. Everything else is an error.

### Code
```cpp
class Deposit : public Event {
    int amount_;
public:
    explicit Deposit(int amount) : amount_(amount) {}
    int effect() const override { return amount_; }
};

class Fee : public Event {
    int amount_;
public:
    explicit Fee(int amount) : amount_(amount) {}
    int effect() const override { return -amount_; }
};

std::unique_ptr<Event> make_event(const std::string& line) {
    std::istringstream in(line);
    std::string kind;
    int amount = 0;
    in >> kind >> amount;
    if (kind == "deposit") return std::make_unique<Deposit>(amount);
    if (kind == "fee") return std::make_unique<Fee>(amount);
    throw std::invalid_argument("unknown event: " + line);
}
```
```cs
IEvent MakeEvent(string line)
{
    string[] parts = line.Split(' ');
    return parts[0] switch
    {
        "deposit" => new Deposit(int.Parse(parts[1])),
        "fee" => new Fee(int.Parse(parts[1])),
        _ => throw new ArgumentException($"unknown event: {line}"),
    };
}

public class Deposit(int amount) : IEvent
{
    public int Effect => amount;
}

public class Fee(int amount) : IEvent
{
    public int Effect => -amount;
}
```
```py
class Deposit:
    def __init__(self, amount):
        self._amount = amount

    def effect(self):
        return self._amount


class Fee:
    def __init__(self, amount):
        self._amount = amount

    def effect(self):
        return -self._amount


KINDS = {"deposit": Deposit, "fee": Fee}


def make_event(line):
    kind, _, amount = line.partition(" ")
    if kind not in KINDS:
        raise ValueError(f"unknown event: {line}")
    return KINDS[kind](int(amount))
```
For many kinds, a dictionary from the word to a function that makes the object replaces the chain. New kinds can then sign up by themselves.

## A builder for a filter
medium | 9 | builder
part: Builder: many settings

`Filter` is given. Write `FilterBuilder` with `min_price(v)`, `max_price(v)` and `symbol(s)`, which can be chained, and `build()`. If the lowest price is above the highest one, `build` throws an exception (`std::logic_error`, `InvalidOperationException`, `ValueError`). What is not set keeps the default of `Filter`. In C#: `MinPrice`, `MaxPrice`, `Symbol`, `Build`.

```cpp given
#include <stdexcept>
#include <string>

struct Filter {
    int min = 0;
    int max = 1000000;
    std::string symbol = "*";
};
```
```cpp head
class FilterBuilder {
public:
    FilterBuilder& min_price(int v);
    FilterBuilder& max_price(int v);
    FilterBuilder& symbol(std::string s);
    Filter build() const;
};
```
```cpp tests
Filter f = FilterBuilder().min_price(10).symbol("AAPL").build();
f.min == 10
f.max == 1000000
f.symbol == "AAPL"
FilterBuilder().build().symbol == "*"
throws<std::logic_error>([] { FilterBuilder().min_price(5).max_price(4).build(); })
FilterBuilder().max_price(4).min_price(4).build().max == 4
```
```cs given
public record Filter(int Min = 0, int Max = 1000000, string Symbol = "*");
```
```cs head
public class FilterBuilder
{
    public FilterBuilder MinPrice(int v) { ... }
    public FilterBuilder MaxPrice(int v) { ... }
    public FilterBuilder Symbol(string s) { ... }
    public Filter Build() { ... }
}
```
```cs tests
var f = new FilterBuilder().MinPrice(10).Symbol("AAPL").Build();
f.Min == 10
f.Max == 1000000
f.Symbol == "AAPL"
new FilterBuilder().Build().Symbol == "*"
Throws<InvalidOperationException>(() => new FilterBuilder().MinPrice(5).MaxPrice(4).Build())
new FilterBuilder().MaxPrice(4).MinPrice(4).Build().Max == 4
```

```py given
from dataclasses import dataclass

@dataclass
class Filter:
    min: int = 0
    max: int = 1000000
    symbol: str = "*"
```

```py head
class FilterBuilder:
    def min_price(self, v): ...
    def max_price(self, v): ...
    def symbol(self, s): ...
    def build(self): ...
```

```py tests
f = FilterBuilder().min_price(10).symbol("AAPL").build()
f.min == 10
f.max == 1000000
f.symbol == "AAPL"
FilterBuilder().build().symbol == "*"
raises(ValueError, lambda: FilterBuilder().min_price(5).max_price(4).build())
FilterBuilder().max_price(4).min_price(4).build().max == 4
```

### Question
What must each setter give back, so that a dot can follow? Why does the check not stand in `min_price`?

### Logic
1. Keep an unfinished filter as a field, with the defaults.
2. Each setter changes one value and gives back the builder itself.
3. Only at the end are all values known, so the check belongs into `build`.

### Code
```cpp
class FilterBuilder {
    Filter f_;

public:
    FilterBuilder& min_price(int v) { f_.min = v; return *this; }
    FilterBuilder& max_price(int v) { f_.max = v; return *this; }
    FilterBuilder& symbol(std::string s) { f_.symbol = s; return *this; }

    Filter build() const {
        if (f_.min > f_.max) throw std::logic_error("min is above max");
        return f_;
    }
};
```
```cs
public class FilterBuilder
{
    Filter f = new();

    public FilterBuilder MinPrice(int v) { f = f with { Min = v }; return this; }
    public FilterBuilder MaxPrice(int v) { f = f with { Max = v }; return this; }
    public FilterBuilder Symbol(string s) { f = f with { Symbol = s }; return this; }

    public Filter Build()
    {
        if (f.Min > f.Max) throw new InvalidOperationException("min is above max");
        return f;
    }
}
```
```py
class FilterBuilder:
    def __init__(self):
        self._values = {}

    def min_price(self, v):
        self._values["min"] = v
        return self

    def max_price(self, v):
        self._values["max"] = v
        return self

    def symbol(self, s):
        self._values["symbol"] = s
        return self

    def build(self):
        f = Filter(**self._values)
        if f.min > f.max:
            raise ValueError("min is above max")
        return f
```
In C++, forgetting the `&` in the return type is a nasty mistake: then each call works on a copy of the builder.

## The builder that forgets
medium | 5 | builder, references
kind: bug
part: Builder: many settings

`Mail().to("Mia").to("Ben")` works in a chain. But when the calls stand in separate lines, all receivers are lost. Click the line with the mistake, then repair the class.

```cpp given
#include <string>
#include <vector>
```
```cpp buggy
class Mail {
    std::vector<std::string> to_;
public:
    Mail to(std::string who) { //!bug
        to_.push_back(who);
        return *this;
    }
    int count() const { return to_.size(); }
};
```
```cpp tests
Mail m;
m.to("Mia").to("Ben");
m.to("Asha");
m.count() == 3
Mail().to("Mia").to("Ben").count() == 2
```

### Question
What does the function give back: the mail itself, or a copy of it? To which one does the second `.to` add?

### Logic
1. The return type is `Mail`, so `return *this` makes a copy.
2. The second call in the chain changes the copy, and the copy is thrown away.
3. With `Mail&` the whole chain works on the same mail.

### Code
```cpp
class Mail {
    std::vector<std::string> to_;
public:
    Mail& to(std::string who) {
        to_.push_back(who);
        return *this;
    }
    int count() const { return to_.size(); }
};
```
The mistake hides because a chain in one line, whose result is used at once, looks right.

## Why people avoid it
easy | 4 | singleton
kind: choice
part: Singleton: exactly one

What are real disadvantages of a singleton? Pick every one that is right.

```choices
+ Tests influence each other, because the state stays from one test to the next | There is no way to get a fresh one
+ You cannot see from the head of a class that it depends on it | The access is hidden inside the methods
- It needs much more memory than other objects | It is one normal object
- Two threads could each get an object of their own | The versions shown here are safe. This holds for a hand-made check with if (one == null)
```

### Question
What is the difference between a singleton and a global variable, seen from the rest of the program?

### Logic
1. Everybody can reach and change it, from everywhere.
2. That makes tests and changes hard.
3. Memory and threads are not the problem if it is written properly.

### Code
A good answer in an interview: write it correctly, name the disadvantages, and add that you would rather make one object and hand it in.

## One counter for all
medium | 7 | singleton
part: Singleton: exactly one

Write a singleton `Ids` that gives out numbers: `next()` gives 1, then 2, then 3 and so on, no matter from where it is called. The only object is reached with `Ids::get()`. Nobody may make or copy one. In C#: `Ids.One` and `Next()`. Python cannot lock the constructor, so there it is enough that `Ids.get()` always gives the same object.

```cpp head
class Ids {
public:
    static Ids& get();
    int next();
};
```
```cpp tests
int a = Ids::get().next();
Ids& same = Ids::get();
same.next() == a + 1
Ids::get().next() == a + 2
&same == &Ids::get()
std::is_default_constructible_v<Ids> == false
std::is_copy_constructible_v<Ids> == false
```
```cs head
public sealed class Ids
{
    public static Ids One { get; }
    public int Next() { ... }
}
```
```cs tests
int a = Ids.One.Next();
var same = Ids.One;
same.Next() == a + 1
Ids.One.Next() == a + 2
ReferenceEquals(same, Ids.One)
typeof(Ids).GetConstructors().Length == 0
```

```py head
class Ids:
    @classmethod
    def get(cls): ...
    def next(self): ...
```

```py tests
a = Ids.get().next()
same = Ids.get()
same.next() == a + 1
Ids.get().next() == a + 2
same is Ids.get()
isinstance(same, Ids)
```

### Question
Where does the one object live, if nobody can make one from outside?

### Logic
1. A private constructor locks the door.
2. A static function or property holds the one object. In C++ a `static` variable inside the function is made at the first call.
3. In C++, forbid the copy as well.

### Code
```cpp
class Ids {
    int last_ = 0;
    Ids() = default;

public:
    Ids(const Ids&) = delete;
    Ids& operator=(const Ids&) = delete;

    static Ids& get() {
        static Ids one;
        return one;
    }

    int next() { return ++last_; }
};
```
```cs
public sealed class Ids
{
    public static Ids One { get; } = new();
    Ids() { }

    int last;
    public int Next() => Interlocked.Increment(ref last);
}
```
```py
class Ids:
    _one = None

    def __init__(self):
        self._last = 0

    @classmethod
    def get(cls):
        if cls._one is None:
            cls._one = cls()
        return cls._one

    def next(self):
        self._last += 1
        return self._last
```
There is one object, but that does not make its methods safe for several threads. `Interlocked.Increment` in C# and `std::atomic<int>` in C++ take care of that.

## Small tools for large names
easy | 4 | patterns, python
kind: match
part: In Python: patterns that shrink
labels: a function | a dictionary | named arguments | a module

What is enough in Python for this task?

```pairs
Sort trades by a rule that the caller chooses => a function | sorted(trades, key=...) takes the rule as a function
The first word of a message decides which class is made => a dictionary | {"M": Market, "L": Limit}, and an error for everything else
A report has twelve settings, and nearly all have a usual value => named arguments | report(width=80), and the rest keeps its default
All parts of the program should use the same connection pool => a module | A file is loaded once, so its object exists once
The way to round a price differs from exchange to exchange => a function | One step is replaceable, that is a strategy
```

### Question
Is it about one step, about the kind of object, about many settings, or about a single object for all?

### Logic
1. One step that changes: hand in a function.
2. A word that chooses a class: a dictionary.
3. Many optional values: named arguments.
4. One for all: a module.

### Code
The rule about the global variable stays true, also for a module. For tests it is still better to hand the object in as a parameter.

## Fees made to order
medium | 7 | closure, strategy, python
part: In Python: patterns that shrink

Write `tiered(steps)`. It gets a list such as `[(0, 0.002), (10000, 0.001)]`: from this value on, this rate applies to the whole value. It gives back a **function** `fee(value)`. The steps can come in any order, and there is always one with 0. Then write `cheapest(fees, value)`: `fees` is a dictionary from a name to such a function, and the result is the name with the lowest fee.

```py head
def tiered(steps): ...
def cheapest(fees, value): ...
```
```py tests
fee = tiered([(0, 0.002), (10000, 0.001)])
near(fee(5000), 10)
near(fee(10000), 10)
near(fee(20000), 20)
near(tiered([(100, 0.5), (0, 1)])(100), 50)
fees = {"step": fee, "flat": lambda value: 12}
cheapest(fees, 5000) == "step"
cheapest(fees, 9000) == "flat"
near(fee(5000), 10) # the first function still knows its own steps
```

### Question
Which part of the work can be done once in `tiered`, and which part for each value in `fee`?

### Logic
1. `tiered` sorts the steps once and defines the inner function.
2. `fee` looks for the last step whose limit is not above the value, and takes its rate.
3. `cheapest` is `min` over the names, with the fee as the key.

### Code
```py
def tiered(steps):
    steps = sorted(steps)

    def fee(value):
        rate = [r for limit, r in steps if value >= limit][-1]
        return value * rate

    return fee


def cheapest(fees, value):
    return min(fees, key=lambda name: fees[name](value))
```
A class `Tiered` with one method `fee` would be just as right. As soon as you want to print the steps or save them, the class is the better choice.

## All the same in the end
medium | 5 | closure, python
kind: bug
part: In Python: patterns that shrink

`rules` should hold three checks, for the limits 10, 100 and 1000. But all three check against 1000. Click the line with the mistake, then repair the function.

```py buggy
def make_rules(limits):
    rules = []
    for limit in limits:
        rules.append(lambda quantity: quantity <= limit) #!bug
    return rules
```
```py tests
a, b, c = make_rules([10, 100, 1000])
a(10) == True
a(11) == False
b(100) == True
b(101) == False
c(1000) == True
make_rules([]) == []
```

### Question
When does the lambda look at `limit`: when it is made, or when it is called?

### Logic
1. All three functions remember the same variable.
2. When they are called, the loop is over, and the variable holds the last limit.
3. Catch the value while the function is made: `lambda quantity, limit=limit: ...`.

### Code
```py
def make_rules(limits):
    rules = []
    for limit in limits:
        rules.append(lambda quantity, limit=limit: quantity <= limit)
    return rules
```
A function that makes the check, such as `def at_most(limit): return lambda quantity: quantity <= limit`, works as well, because each call has a `limit` of its own.
