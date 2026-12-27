---
title: Interfaces and abstract classes
about: Ask for a promise instead of a certain class, and make your code easy to test and to extend
minutes: 30
---
A strategy needs a price. Does it matter whether the price comes from the exchange, from a file, or from a test? No. All it needs is somebody who **promises**: "ask me for a price, and I will give you one." Such a promise is called an **interface**. This is the fourth big word of OOP, abstraction: depend on what something can do, not on what it is.

## A promise without code

```cpp run
#include <iostream>
#include <string>

class PriceSource {
public:
    virtual ~PriceSource() = default;
    virtual double price(const std::string& symbol) = 0;
};

class FixedPrices : public PriceSource {
public:
    double price(const std::string& symbol) override { return symbol == "AAPL" ? 190 : 100; }
};

double value(PriceSource& source, const std::string& symbol, int quantity) {
    return source.price(symbol) * quantity;
}

int main() {
    FixedPrices fixed;
    std::cout << value(fixed, "AAPL", 10) << "\n";
}
```
```out
1900
```
```cs run same
decimal Value(IPriceSource source, string symbol, int quantity)
{
    return source.Price(symbol) * quantity;
}

Console.WriteLine(Value(new FixedPrices(), "AAPL", 10));

interface IPriceSource
{
    decimal Price(string symbol);
}

class FixedPrices : IPriceSource
{
    public decimal Price(string symbol) => symbol == "AAPL" ? 190 : 100;
}
```
```out
1900
```
```py run same
from abc import ABC, abstractmethod

class PriceSource(ABC):
    @abstractmethod
    def price(self, symbol): ...

class FixedPrices(PriceSource):
    def price(self, symbol):
        return 190 if symbol == "AAPL" else 100

def value(source, symbol, quantity):
    return source.price(symbol) * quantity

print(value(FixedPrices(), "AAPL", 10))
```
```out
1900
```

- C# has the word `interface`. It lists the methods, without code. By custom the name starts with an `I`.
- C++ has no such word. There you use a class with only **pure virtual** functions, `= 0`, and a virtual destructor.
- Python has the module `abc`. The class builds on `ABC`, and `@abstractmethod` marks each gap. The three dots `...` stand where the code would be.
- `value` works with **every** class that keeps the promise, also with one that does not exist yet.

You cannot make an object of an interface. If a class forgets one of the promised methods, the compiler refuses it. Python refuses it too, but only at the moment when somebody tries to make an object.

## Abstract class or interface

Between "no code at all" and "a normal class" there is something in the middle: a class with some code and some gaps. This is an **abstract class**. It writes down the common way and leaves the steps open:

```cpp run
#include <iostream>

class Fee {
public:
    virtual ~Fee() = default;
    double charge(double value) const {
        double fee = raw(value);
        return fee < 1 ? 1 : fee;
    }
private:
    virtual double raw(double value) const = 0;
};

class Percent : public Fee {
    double raw(double value) const override { return value * 0.001; }
};
class Flat : public Fee {
    double raw(double) const override { return 5; }
};

int main() {
    std::cout << Percent().charge(5000) << " " << Percent().charge(10) << " " << Flat().charge(10) << "\n";
}
```
```out
5 1 5
```
```cs run same
Console.WriteLine($"{new Percent().Charge(5000)} {new Percent().Charge(10)} {new Flat().Charge(10)}");

abstract class Fee
{
    public decimal Charge(decimal value) => Math.Max(Raw(value), 1);
    protected abstract decimal Raw(decimal value);
}

class Percent : Fee
{
    protected override decimal Raw(decimal value) => value * 0.001m;
}

class Flat : Fee
{
    protected override decimal Raw(decimal value) => 5;
}
```
```out
5.000 1 5
```
```py run same
from abc import ABC, abstractmethod

class Fee(ABC):
    def charge(self, value):
        return max(self._raw(value), 1)

    @abstractmethod
    def _raw(self, value): ...

class Percent(Fee):
    def _raw(self, value):
        return value * 0.001

class Flat(Fee):
    def _raw(self, value):
        return 5

print(Percent().charge(5000), Percent().charge(10), Flat().charge(10))
```
```out
5.0 1 5
```

The minimum of 1 stands in one place, and no derived class can forget it. This way of working is called the **template method**.

| | Interface | Abstract class |
|---|---|---|
| Says | what it can do | what it is, and how the common part works |
| Has fields | no | yes |
| How many per class in C# | as many as you like | one |
| Take it when | different things share an ability | close relatives share code |

## The great gain: tests

A strategy that calls the real exchange cannot be tested. The price changes, the exchange is closed at night, and an order would cost real money. If the strategy asks for an **interface**, the test hands in a **fake**, a simple stand-in that gives what the test needs and writes down what was asked of it:

```cpp run
#include <iostream>
#include <string>
#include <vector>

class Exchange {
public:
    virtual ~Exchange() = default;
    virtual void buy(const std::string& symbol, int quantity) = 0;
};

void rebalance(Exchange& exchange, int have, int want) {
    if (have < want) exchange.buy("AAPL", want - have);
}

class FakeExchange : public Exchange {
public:
    std::vector<int> bought;
    void buy(const std::string&, int quantity) override { bought.push_back(quantity); }
};

int main() {
    FakeExchange fake;
    rebalance(fake, 100, 150);
    rebalance(fake, 150, 150);
    std::cout << fake.bought.size() << " order for " << fake.bought[0] << "\n";
}
```
```out
1 order for 50
```
```cs run same
void Rebalance(IExchange exchange, int have, int want)
{
    if (have < want) exchange.Buy("AAPL", want - have);
}

var fake = new FakeExchange();
Rebalance(fake, 100, 150);
Rebalance(fake, 150, 150);
Console.WriteLine($"{fake.Bought.Count} order for {fake.Bought[0]}");

interface IExchange
{
    void Buy(string symbol, int quantity);
}

class FakeExchange : IExchange
{
    public List<int> Bought = [];
    public void Buy(string symbol, int quantity) => Bought.Add(quantity);
}
```
```out
1 order for 50
```
```py run same
def rebalance(exchange, have, want):
    if have < want:
        exchange.buy("AAPL", want - have)

class FakeExchange:
    def __init__(self):
        self.bought = []

    def buy(self, symbol, quantity):
        self.bought.append(quantity)

fake = FakeExchange()
rebalance(fake, 100, 150)
rebalance(fake, 150, 150)
print(f"{len(fake.bought)} order for {fake.bought[0]}")
```
```out
1 order for 50
```

Handing in what a class needs from outside, instead of letting it make it itself, is called **dependency injection**. The big name hides a simple idea: it is a parameter.

## Several promises

A class may keep several promises at once. In C#, one base class and any number of interfaces are allowed. In C++ a class may have several base classes. As long as at most one of them has data, this is harmless.

It becomes difficult when two bases both come from a common one. Then the common part is there **twice**, which is known as the **diamond problem**. In C++ `virtual` inheritance solves it, `class B : public virtual A`. C# does not allow several base classes, so the problem does not exist there. In Python the common part is there only once, and the lesson on inheritance showed the order in which `super()` goes through the classes.

Keep promises small. `IReadable` with one method is easier to fulfil, to fake and to understand than `IEverything` with twenty.

## In Python: ABC, Protocol or a function

Python offers three ways to write a promise down. Take the smallest one that is enough:

| Way | How it works | Take it when |
|---|---|---|
| A plain function as a parameter | `def run(clock): now = clock()` | the promise is one single call |
| `Protocol` | Lists the methods. A class fits if it has them, without naming the protocol | you want a type checker to watch over duck typing |
| `ABC` | A real base class with gaps. Each class has to name it | the base class also has common code, or nobody shall forget a method |

A `Protocol` looks like this. `Feed` has never heard of it, and fits all the same:

```py run
from typing import Protocol

class PriceSource(Protocol):
    def price(self, symbol: str) -> float: ...

class Feed:
    def price(self, symbol: str) -> float:
        return 190.0

def value(source: PriceSource, quantity: int) -> float:
    return source.price("AAPL") * quantity

print(value(Feed(), 10))
```
```out
1900.0
```

A checker such as mypy reads the types and complains when `Feed` lacks a method, or has one with other parameters. When the program runs, Python pays no attention to it.

The first row of the table is the one that people forget. Time, random numbers, "send this text": often a function is all you need, and a fake for the test is then one `lambda`.

# Practice

## Can you make one
easy | 4 | abstract, interface
kind: choice
part: A promise without code

`class Shape { public: virtual double area() const = 0; virtual ~Shape() = default; };` Which lines compile? Pick every one that is right.

```choices
+ const Shape& s = some_circle; | A reference to an object of a derived class is the normal way to use it
+ std::vector<std::unique_ptr<Shape>> all; | A list of pointers, and each may point at another kind
- Shape s; | Shape has a gap. What should s.area() do?
- std::vector<Shape> all; all.push_back(some_circle); | A list of Shape objects would have to contain plain Shapes
```

### Question
Which lines need a real object of exactly the type Shape?

### Logic
1. An object with a missing function cannot exist.
2. References and pointers to it are fine, because they point at complete objects.

### Code
This is a nice side effect: with an abstract base class, slicing cannot happen any more.

## Keep the promise
easy | 7 | interface
part: A promise without code

The interface `Signal` promises `decide(price)`, which gives 1 for buy, -1 for sell and 0 for nothing. Write `Above`, made with a limit: buy when the price is above the limit, otherwise nothing. And write `Opposite`, made with another signal: it gives the opposite of what the other one says. In C#: `ISignal` and `Decide`.

```cpp given
class Signal {
public:
    virtual ~Signal() = default;
    virtual int decide(double price) const = 0;
};
```
```cpp head
class Above : public Signal {
public:
    explicit Above(double limit);
    int decide(double price) const override;
};
class Opposite : public Signal {
public:
    explicit Opposite(const Signal& other);
    int decide(double price) const override;
};
```
```cpp tests
Above a(100);
a.decide(101) == 1
a.decide(100) == 0
Opposite o(a);
o.decide(101) == -1
o.decide(50) == 0
Opposite back(static_cast<const Signal&>(o));
back.decide(101) == 1
```
```cs given
public interface ISignal
{
    int Decide(decimal price);
}
```
```cs head
public class Above : ISignal
{
    public Above(decimal limit) { ... }
    public int Decide(decimal price) { ... }
}
public class Opposite : ISignal
{
    public Opposite(ISignal other) { ... }
    public int Decide(decimal price) { ... }
}
```
```cs tests
var a = new Above(100m);
a.Decide(101m) == 1
a.Decide(100m) == 0
var o = new Opposite(a);
o.Decide(101m) == -1
o.Decide(50m) == 0
new Opposite(o).Decide(101m) == 1
```

```py given
from abc import ABC, abstractmethod

class Signal(ABC):
    @abstractmethod
    def decide(self, price): ...
```

```py head
class Above(Signal):
    def __init__(self, limit): ...
    def decide(self, price): ...

class Opposite(Signal):
    def __init__(self, other): ...
    def decide(self, price): ...
```

```py tests
a = Above(100)
a.decide(101) == 1
a.decide(100) == 0
o = Opposite(a)
o.decide(101) == -1
o.decide(50) == 0
Opposite(o).decide(101) == 1
```

### Question
What does `Opposite` have to know about the other signal? Does it matter which class it is?

### Logic
1. `Above` stores the limit and compares.
2. `Opposite` stores a reference to **any** signal, asks it, and turns the sign around.

### Code
```cpp
class Above : public Signal {
    double limit_;

public:
    explicit Above(double limit) : limit_(limit) {}
    int decide(double price) const override { return price > limit_ ? 1 : 0; }
};

class Opposite : public Signal {
    const Signal& other_;

public:
    explicit Opposite(const Signal& other) : other_(other) {}
    int decide(double price) const override { return -other_.decide(price); }
};
```
```cs
public class Above(decimal limit) : ISignal
{
    public int Decide(decimal price) => price > limit ? 1 : 0;
}

public class Opposite(ISignal other) : ISignal
{
    public int Decide(decimal price) => -other.Decide(price);
}
```
```py
class Above(Signal):
    def __init__(self, limit):
        self._limit = limit

    def decide(self, price):
        return 1 if price > self._limit else 0


class Opposite(Signal):
    def __init__(self, other):
        self._other = other

    def decide(self, price):
        return -self._other.decide(price)
```
An object that keeps a promise and uses another one that keeps the same promise: this is the pattern "decorator". You will meet it again soon. The last check wraps one Opposite in another. In C++ that needs the cast, because otherwise the compiler makes a copy instead of wrapping.

## Which one do you take
easy | 4 | abstract class, interface
kind: match
part: Abstract class or interface
labels: interface | abstract class

What fits better?

```pairs
A report, a trade and a chart can all be printed => interface | Very different things share one ability
All fee rules round in the same way and differ only in the formula => abstract class | Relatives with common code
A class has a base class already and shall be comparable as well => interface | In C# there can only be one base class
Every order has an id and a time, and each kind checks itself differently => abstract class | Common fields and one gap
A test wants to replace the clock => interface | One small promise: tell me the time
```

### Question
Is there common code or data? Or only a common ability?

### Logic
1. Only an ability: interface.
2. Common fields or a common way of working: abstract class.

### Code
Both together is common: an interface for the outside, and an abstract class with the shared code for those who want it.

## The common way
medium | 8 | abstract class, template method
part: Abstract class or interface

Write an abstract class `Check` with a public function `run(value)`. It gives `"skipped"` if the value is 0. Otherwise it asks the gap `ok(value)` and gives `"passed"` or `"failed"`. Then write `MaxCheck`, made with a limit: ok when the value is at most the limit. And `EvenCheck`: ok when the value is even. In C#: `Run` and `Ok`.

```cpp given
#include <string>
```
```cpp head
class Check {
public:
    virtual ~Check() = default;
    std::string run(int value) const;
private:
    virtual bool ok(int value) const = 0;
};
class MaxCheck : public Check { ... };
class EvenCheck : public Check { ... };
```
```cpp tests
MaxCheck m(10);
const Check& c = m;
c.run(10) == "passed"
c.run(11) == "failed"
c.run(0) == "skipped"
EvenCheck e;
e.run(4) == "passed"
e.run(3) == "failed"
std::is_abstract_v<Check>
```
```cs head
public abstract class Check
{
    public string Run(int value) { ... }
    protected abstract bool Ok(int value);
}
public class MaxCheck : Check { ... }
public class EvenCheck : Check { ... }
```
```cs tests
Check c = new MaxCheck(10);
c.Run(10) == "passed"
c.Run(11) == "failed"
c.Run(0) == "skipped"
var e = new EvenCheck();
e.Run(4) == "passed"
e.Run(3) == "failed"
typeof(Check).IsAbstract
```

```py given
from abc import ABC, abstractmethod
```

```py head
class Check(ABC):
    def run(self, value): ...
    @abstractmethod
    def ok(self, value): ...

class MaxCheck(Check): ...
class EvenCheck(Check): ...
```

```py tests
c = MaxCheck(10)
c.run(10) == "passed"
c.run(11) == "failed"
c.run(0) == "skipped"
e = EvenCheck()
e.run(4) == "passed"
e.run(3) == "failed"
raises(TypeError, lambda: Check())
```

### Question
Which part is the same for all checks? Which single question is different?

### Logic
1. `run` is a normal function in the base class: 0 first, then the gap, then the text.
2. `ok` has no code in the base class.
3. The derived classes only fill the gap.

### Code
```cpp
class Check {
public:
    virtual ~Check() = default;

    std::string run(int value) const {
        if (value == 0) return "skipped";
        return ok(value) ? "passed" : "failed";
    }

private:
    virtual bool ok(int value) const = 0;
};

class MaxCheck : public Check {
    int limit_;
    bool ok(int value) const override { return value <= limit_; }

public:
    explicit MaxCheck(int limit) : limit_(limit) {}
};

class EvenCheck : public Check {
    bool ok(int value) const override { return value % 2 == 0; }
};
```
```cs
public abstract class Check
{
    public string Run(int value)
    {
        if (value == 0) return "skipped";
        return Ok(value) ? "passed" : "failed";
    }

    protected abstract bool Ok(int value);
}

public class MaxCheck(int limit) : Check
{
    protected override bool Ok(int value) => value <= limit;
}

public class EvenCheck : Check
{
    protected override bool Ok(int value) => value % 2 == 0;
}
```
```py
class Check(ABC):
    def run(self, value):
        if value == 0:
            return "skipped"
        return "passed" if self.ok(value) else "failed"

    @abstractmethod
    def ok(self, value): ...


class MaxCheck(Check):
    def __init__(self, limit):
        self._limit = limit

    def ok(self, value):
        return value <= self._limit


class EvenCheck(Check):
    def ok(self, value):
        return value % 2 == 0
```
`run` is not virtual on purpose. Nobody can leave out the rule for 0.

## A fake for the test
medium | 9 | interface, testing
part: The great gain: tests

`Mailer` is an interface with `send(to, text)`. The function `warn` is given and must send a mail to `"desk"` only when the loss is above the limit. Write a class `FakeMailer` that keeps the promise and writes down what was sent: `count()` gives the number of mails, `last_to()` the last receiver, or an empty text. In C#: `IMailer`, `Send`, `Count`, `LastTo`.

```cpp given
#include <string>
#include <vector>

class Mailer {
public:
    virtual ~Mailer() = default;
    virtual void send(const std::string& to, const std::string& text) = 0;
};
void warn(Mailer& mailer, int loss, int limit) {
    if (loss > limit) mailer.send("desk", "loss " + std::to_string(loss));
}
```
```cpp head
class FakeMailer : public Mailer {
public:
    void send(const std::string& to, const std::string& text) override;
    int count() const;
    std::string last_to() const;
};
```
```cpp tests
FakeMailer f;
warn(f, 50, 100);
f.count() == 0
f.last_to() == ""
warn(f, 150, 100);
f.count() == 1
f.last_to() == "desk"
f.send("Mia", "hi");
f.last_to() == "Mia"
f.count() == 2
```
```cs given
void Warn(IMailer mailer, int loss, int limit)
{
    if (loss > limit) mailer.Send("desk", $"loss {loss}");
}

public interface IMailer
{
    void Send(string to, string text);
}
```
```cs head
public class FakeMailer : IMailer
{
    public void Send(string to, string text) { ... }
    public int Count => ...;
    public string LastTo => ...;
}
```
```cs tests
var f = new FakeMailer();
Warn(f, 50, 100);
f.Count == 0
f.LastTo == ""
Warn(f, 150, 100);
f.Count == 1
f.LastTo == "desk"
f.Send("Mia", "hi");
f.LastTo == "Mia"
f.Count == 2
```

```py given
from abc import ABC, abstractmethod

class Mailer(ABC):
    @abstractmethod
    def send(self, to, text): ...

def warn(mailer, loss, limit):
    if loss > limit:
        mailer.send("desk", f"loss {loss}")
```

```py head
class FakeMailer(Mailer):
    def send(self, to, text): ...
    def count(self): ...
    def last_to(self): ...
```

```py tests
f = FakeMailer()
_ = warn(f, 50, 100)
f.count() == 0
f.last_to() == ""
_ = warn(f, 150, 100)
f.count() == 1
f.last_to() == "desk"
f.send("Mia", "hi")
f.last_to() == "Mia"
f.count() == 2
isinstance(f, Mailer)
```

### Question
What does the test want to know afterwards? What is the least you have to remember for that?

### Logic
1. Keep a list of receivers. `send` only adds to it, no mail goes out.
2. The count is the length of the list.
3. The last receiver is the last element, if there is one.

### Code
```cpp
class FakeMailer : public Mailer {
    std::vector<std::string> to_;

public:
    void send(const std::string& to, const std::string&) override { to_.push_back(to); }
    int count() const { return to_.size(); }
    std::string last_to() const { return to_.empty() ? "" : to_.back(); }
};
```
```cs
public class FakeMailer : IMailer
{
    readonly List<string> to = [];

    public void Send(string to, string text) => this.to.Add(to);
    public int Count => to.Count;
    public string LastTo => to.Count == 0 ? "" : to[^1];
}
```
```py
class FakeMailer(Mailer):
    def __init__(self):
        self._to = []

    def send(self, to, text):
        self._to.append(to)

    def count(self):
        return len(self._to)

    def last_to(self):
        return self._to[-1] if self._to else ""
```
The first check is the important one: with a small loss, **nothing** may be sent. Without a fake you could hardly test that something does not happen.

## Why is this hard to test
easy | 4 | dependency injection
kind: choice
part: The great gain: tests

A class `Strategy` has the line `Exchange exchange = new Exchange("live");` inside its constructor. What is the best change?

```choices
+ The constructor gets an IExchange as a parameter | The program hands in the real one, a test hands in a fake
- An if with a test flag decides which exchange is made | Then test code runs in the live program, and one wrong flag is enough for a disaster
- The test starts the live exchange with small orders | Slow, expensive, and closed at night
- The field becomes public, so the test can replace it | By then the constructor has already connected to the live exchange
```

### Question
Who should decide which exchange is used: the strategy, or the one who starts it?

### Logic
1. The strategy needs something that can buy and sell. It should not care what that is.
2. So it asks for the promise, and gets it from outside.

### Code
A rule of thumb: `new` for something that talks to the outside world does not belong inside the class that uses it.

## Two of the same
medium | 5 | diamond problem
kind: trace
part: Several promises

What does this print?

```cpp trace
#include <iostream>

struct Logger { int lines = 0; void log() { ++lines; } };
struct Sender : Logger {};
struct Receiver : Logger {};
struct Gateway : Sender, Receiver {};

struct VSender : virtual Logger {};
struct VReceiver : virtual Logger {};
struct VGateway : VSender, VReceiver {};

int main() {
    Gateway g;
    g.Sender::log();
    g.Receiver::log();
    std::cout << g.Sender::lines << " ";
    VGateway v;
    v.VSender::log();
    v.VReceiver::log();
    std::cout << v.lines << "\n";
}
```
```out
1 2
```

### Question
How many Logger parts does a Gateway contain? And a VGateway?

### Logic
1. Without `virtual`, Sender and Receiver each bring a Logger of their own. So there are two counters, each at 1.
2. With `virtual`, both share one. Its counter is at 2.

### Code
In Gateway, `g.log()` does not even compile, because the compiler does not know which of the two is meant. The simple way out: do not inherit the logger, have one as a field.

## Split the promise
medium | 5 | interface segregation
kind: choice
part: Several promises

`IBroker` has the methods `Buy`, `Sell`, `GetHistory`, `Deposit` and `Withdraw`. A report class only needs `GetHistory`. What do you change?

```choices
+ Give the report a small interface with GetHistory only | A fake for the test then needs one method, and the report cannot trade by accident
- Nothing, the report may ignore the other four | Every fake has to write five methods, and the report could sell something
- The report gets a copy of the history as a text | Then it has to read the text again, and it is old at once
- The report inherits from IBroker | A report is not a broker, and would have to fulfil all five
```

### Question
What is the least that the report has to know?

### Logic
1. A class should only ask for what it uses.
2. The class that is the real broker can keep both promises, the small one and the large one.

### Code
In C# you write `interface IBroker : IHistory`, and every broker is a history as well. The caller decides how much of it a class gets to see.

## When does it complain
easy | 4 | abstract, python
kind: choice
part: In Python: ABC, Protocol or a function

`Feed` builds on `ABC` and has an abstract method `next`. Somebody writes `class Broken(Feed): pass` and forgets the method. When does Python complain?

```choices
+ When somebody calls Broken() to make an object | TypeError: Can't instantiate abstract class Broken without an implementation for abstract method 'next'
- When it reads the line class Broken(Feed) | The class itself is allowed. It could be an abstract class as well, with gaps for others to fill
- When somebody calls next() on a Broken object | It never gets that far, because there is no such object
- Never, because Python does not check anything | It does check, only later than a compiler
```

### Question
Could a class with a gap be meant that way? What can surely not be meant?

### Logic
1. A class may leave gaps for its own children, so the class alone is no mistake.
2. An object with a gap makes no sense. That is where Python stops you.

### Code
Without `ABC` as a base, `@abstractmethod` does nothing at all, and `Broken()` works. The error then comes at the first call. Forgetting `(ABC)` is a common mistake.

## A clock you can turn
medium | 9 | dependency injection, python
part: In Python: ABC, Protocol or a function

An exchange allows only a few orders per second. Write a class `Limiter`, made with `limit`, `seconds` and `clock`. `allow()` gives `True` and counts the call if fewer than `limit` calls were allowed in the last `seconds`, otherwise it gives `False`. A call that is exactly `seconds` old does not count any more. `clock` is a function that gives the time in seconds. If it is left out, `time.monotonic` is used.

```py given
import time
from collections import deque
```
```py head
class Limiter:
    def __init__(self, limit, seconds, clock=time.monotonic): ...
    def allow(self): ...
```
```py tests
now = [0]
r = Limiter(2, 10, lambda: now[0])
r.allow() == True
now[0] = 4
r.allow() == True
r.allow() == False
now[0] = 9
r.allow() == False
now[0] = 10
r.allow() == True
r.allow() == False
now[0] = 14
r.allow() == True
Limiter(1, 60).allow() == True
```

### Question
What do you have to remember about each allowed call? Which ones can be thrown away before you count?

### Logic
1. Keep the times of the allowed calls in a queue, the oldest one in front.
2. At each call ask the clock, and drop times from the front that are `seconds` old or older.
3. If there are fewer than `limit` left, add the time and say yes.
4. A refused call is not written down.

### Code
```py
class Limiter:
    def __init__(self, limit, seconds, clock=time.monotonic):
        self._limit = limit
        self._seconds = seconds
        self._clock = clock
        self._times = deque()

    def allow(self):
        now = self._clock()
        while self._times and now - self._times[0] >= self._seconds:
            self._times.popleft()
        if len(self._times) >= self._limit:
            return False
        self._times.append(now)
        return True
```
The checks turn the clock by hand, and need no waiting. With `time.sleep` in them, they would take 14 seconds and fail now and then. `time.monotonic` is right here, because the normal clock of a computer can be set back.
