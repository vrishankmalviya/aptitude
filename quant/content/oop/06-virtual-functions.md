---
title: One call, many behaviours
about: Virtual functions let each object answer in its own way, and this is the heart of OOP
minutes: 35
---
You have a list of orders of different kinds and want the fee of all of them. Without OOP you write `if (kind == "limit") ... else if (kind == "stop") ...`, and you write it again in every function. With **polymorphism** you just say `order.fee()`, and each object knows for itself how to answer.

The word is Greek and means "many shapes". It is the third big word of OOP, and the most important one.

## The same call, a different answer

```cpp run
#include <iostream>
#include <memory>
#include <vector>

class Order {
public:
    virtual ~Order() = default;
    virtual double fee() const { return 1; }
};

class LimitOrder : public Order {
public:
    double fee() const override { return 2; }
};

class BlockOrder : public Order {
public:
    double fee() const override { return 50; }
};

int main() {
    std::vector<std::unique_ptr<Order>> day;
    day.push_back(std::make_unique<Order>());
    day.push_back(std::make_unique<LimitOrder>());
    day.push_back(std::make_unique<BlockOrder>());

    double sum = 0;
    for (const auto& o : day) sum += o->fee();
    std::cout << sum << "\n";
}
```
```out
53
```
```cs run same
List<Order> day = [new Order(), new LimitOrder(), new BlockOrder()];

decimal sum = 0;
foreach (var o in day) sum += o.Fee();
Console.WriteLine(sum);

class Order
{
    public virtual decimal Fee() => 1;
}

class LimitOrder : Order
{
    public override decimal Fee() => 2;
}

class BlockOrder : Order
{
    public override decimal Fee() => 50;
}
```
```out
53
```
```py run same
class Order:
    def fee(self):
        return 1

class LimitOrder(Order):
    def fee(self):
        return 2

class BlockOrder(Order):
    def fee(self):
        return 50

day = [Order(), LimitOrder(), BlockOrder()]
print(sum(o.fee() for o in day))
```
```out
53
```

- `virtual` in the base class: "derived classes may answer this in their own way."
- `override` in the derived class: "this is my own answer."
- Python needs neither of the two words. Every method may be replaced, just by writing one with the same name.
- The loop only knows `Order`. If somebody adds a fourth kind next year, **the loop does not change.** That is the whole point.

Always write `override`. The compiler then checks that there really is something to replace. Without it, a typing mistake in the name quietly makes a new function, and nobody ever calls it.

## Which function is called

There are two types for each call: the type of the **variable** and the type of the **object** behind it.

| | Chosen by | When |
|---|---|---|
| normal function | the type of the variable | when compiling |
| `virtual` function | the type of the object | while running |
| every method in Python | the type of the object | while running |

```cpp run
#include <iostream>

class Base {
public:
    virtual ~Base() = default;
    void plain() const { std::cout << "Base "; }
    virtual void own() const { std::cout << "Base "; }
};

class Derived : public Base {
public:
    void plain() const { std::cout << "Derived "; }
    void own() const override { std::cout << "Derived "; }
};

int main() {
    Derived d;
    Base& b = d;
    b.plain();
    b.own();
    d.plain();
    std::cout << "\n";
}
```
```out
Base Derived Derived
```
```cs run same
var d = new Derived();
Base b = d;
b.Plain();
b.Own();
d.Plain();
Console.WriteLine();

class Base
{
    public void Plain() => Console.Write("Base ");
    public virtual void Own() => Console.Write("Base ");
}

class Derived : Base
{
    public new void Plain() => Console.Write("Derived ");
    public override void Own() => Console.Write("Derived ");
}
```
```out
Base Derived Derived
```
```py run same
class Base:
    def own(self):
        print("Base", end=" ")

class Derived(Base):
    def own(self):
        print("Derived", end=" ")

d = Derived()
b = d
b.own()
Base.own(d)
print()
```
```out
Derived Base
```

How does the program find the right function while it runs? Each class with virtual functions has a small table with the addresses of its functions, the **vtable**. Each object carries a hidden pointer to the table of its class. A virtual call follows the pointer, looks into the table and jumps. That costs a few nanoseconds, and it prevents the compiler from inserting the function in place. In most programs that does not matter. In the inner loop of a fast trading program it does.

## Three traps in C++

**Trap one: slicing.** A variable of type `Order` only has room for the `Order` part. If you copy a derived object into it, the rest is cut off:

```cpp run
#include <iostream>

class Order {
public:
    virtual ~Order() = default;
    virtual int fee() const { return 1; }
};
class BlockOrder : public Order {
public:
    int fee() const override { return 50; }
};

int by_value(Order o) { return o.fee(); }
int by_reference(const Order& o) { return o.fee(); }

int main() {
    BlockOrder b;
    std::cout << by_value(b) << " " << by_reference(b) << "\n";
}
```
```out
1 50
```

So polymorphism in C++ needs a **reference or a pointer**. A `std::vector<Order>` cuts off every element. Use `std::vector<std::unique_ptr<Order>>`. In C# and Python this cannot happen, because variables of a class are always references.

**Trap two: the destructor.** If you delete a derived object through a pointer to the base class, and the destructor is not virtual, only the base part is cleaned up. So **every class with a virtual function needs `virtual ~Name() = default;`**.

**Trap three: calls in the constructor.** While the constructor of the base class runs, the derived part does not exist yet. A virtual call there goes to the base version. In C# and Python it goes to the derived version, whose fields are not filled yet, which is just as bad. Do not call virtual functions in constructors, in any of the languages.

## Use the base version too

Often you want the common part and a little more. Call the version of the base class by name:

```cpp run
#include <iostream>
#include <string>

class Order {
public:
    virtual ~Order() = default;
    virtual std::string text() const { return "100 AAPL"; }
};
class LimitOrder : public Order {
public:
    std::string text() const override { return Order::text() + " at 190 or better"; }
};

int main() {
    std::cout << LimitOrder().text() << "\n";
}
```
```out
100 AAPL at 190 or better
```
```cs run same
Console.WriteLine(new LimitOrder().Text());

class Order
{
    public virtual string Text() => "100 AAPL";
}

class LimitOrder : Order
{
    public override string Text() => base.Text() + " at 190 or better";
}
```
```out
100 AAPL at 190 or better
```
```py run same
class Order:
    def text(self):
        return "100 AAPL"

class LimitOrder(Order):
    def text(self):
        return super().text() + " at 190 or better"

print(LimitOrder().text())
```
```out
100 AAPL at 190 or better
```

Without `Order::`, `base.` or `super().`, the function would call itself for ever.

## In Python: duck typing

C++ and C# want a common base class before two kinds of objects may stand in the same list. Python does not. It looks for the method only when the call happens, and takes whatever has it:

```py run
class Share:
    def value(self):
        return 500

class Invoice:
    def value(self):
        return 70

things = [Share(), Invoice()]
print(sum(t.value() for t in things))
```
```out
570
```

The two classes know nothing of each other. The name for this comes from a saying: if it walks like a duck and quacks like a duck, treat it as a duck. So in Python you do not ask what an object **is**. You ask what it **can do**, or better still, you just do it.

That makes code useful in places you never thought of. A function that goes through lines with `for line in source` works with an open file, a list, a generator, and a test text.

The price: nobody warns you. If you misspell a method that should replace another one, Python has two methods, and the old one goes on answering. Two things help:

- Write `@override` above the method (`from typing import override`, Python 3.12 and newer). A type checker such as mypy then tells you when there is nothing to replace. When the program runs, it does nothing.
- Write a test that calls the method through the common name.

And one habit to avoid: `if isinstance(o, BlockOrder): ... elif isinstance(o, LimitOrder): ...`. This is the chain of `if` from above in new clothes.

# Practice

## Who answers
easy | 5 | virtual
kind: trace
part: Which function is called

What does this print?

```cpp trace
#include <iostream>

class Asset {
public:
    virtual ~Asset() = default;
    virtual const char* name() const { return "asset"; }
    const char* kind() const { return "general"; }
};
class Bond : public Asset {
public:
    const char* name() const override { return "bond"; }
    const char* kind() const { return "fixed"; }
};

int main() {
    Bond b;
    const Asset& a = b;
    std::cout << a.name() << " " << a.kind() << " " << b.kind() << "\n";
}
```
```out
bond general fixed
```

### Question
For each call: is the function virtual? If yes, what is the object? If no, what is the variable?

### Logic
1. `name` is virtual, and the object is a Bond.
2. `kind` is not virtual. a is an Asset for the compiler, so its version runs.
3. b is a Bond for the compiler.

### Code
A function with the same name that is not virtual **hides** the old one. It is not an override, and it is nearly always a mistake.

## New and override
medium | 5 | virtual, C#
kind: trace
part: Which function is called

What does this C# program print?

```cs trace
A x = new C();
Console.Write(x.F() + " " + x.G() + " ");
B y = new C();
Console.WriteLine(y.F() + " " + y.G());

class A
{
    public virtual string F() => "A";
    public virtual string G() => "A";
}
class B : A
{
    public override string F() => "B";
    public new virtual string G() => "B";
}
class C : B
{
    public override string F() => "C";
    public override string G() => "C";
}
```
```out
C A C C
```

### Question
`new` starts a new function that only shares the name. Which `G` does C replace: that of A or that of B?

### Logic
1. F is replaced all the way down, so both calls give C.
2. `new virtual` in B cuts the chain. The G of A has not been replaced by anybody.
3. x is an A, so it sees the old chain, whose last version is that of A. y is a B and sees the new chain, which ends in C.

### Code
This is a popular question for C# jobs. In real code, avoid `new` on methods. If you see it, somebody mostly wanted to silence a warning.

## Interest of all assets
easy | 8 | virtual, override
part: The same call, a different answer

`Asset` is given. Write `Bond`, whose income is the value times 0.04, and `Share`, whose income is the value times 0.02, but never below 5. Then write `total_income(assets)` for a list of assets. In C#: `Income` and `TotalIncome`.

```cpp given
#include <algorithm>
#include <memory>
#include <vector>

class Asset {
protected:
    double value_;
public:
    explicit Asset(double value) : value_(value) {}
    virtual ~Asset() = default;
    virtual double income() const { return 0; }
};
```
```cpp head
class Bond : public Asset {
public:
    using Asset::Asset;
    double income() const override;
};
class Share : public Asset {
public:
    using Asset::Asset;
    double income() const override;
};
double total_income(const std::vector<std::unique_ptr<Asset>>& assets);
```
```cpp tests
Bond(1000).income() == 40
Share(1000).income() == 20
Share(10).income() == 5
std::vector<std::unique_ptr<Asset>> all;
total_income(all) == 0
all.push_back(std::make_unique<Bond>(100));
all.push_back(std::make_unique<Share>(500));
all.push_back(std::make_unique<Asset>(9999));
total_income(all) == 14
```
```cs given
public class Asset(decimal value)
{
    protected decimal Value => value;
    public virtual decimal Income() => 0;
}
```
```cs head
decimal TotalIncome(List<Asset> assets)

public class Bond(decimal value) : Asset(value)
{
    public override decimal Income() => ...;
}
public class Share(decimal value) : Asset(value)
{
    public override decimal Income() => ...;
}
```
```cs tests
new Bond(1000m).Income() == 40m
new Share(1000m).Income() == 20m
new Share(10m).Income() == 5m
TotalIncome([]) == 0m
TotalIncome([new Bond(100m), new Share(500m), new Asset(9999m)]) == 14m
```

```py given
class Asset:
    def __init__(self, value):
        self._value = value

    def income(self):
        return 0
```

```py head
class Bond(Asset):
    def income(self): ...

class Share(Asset):
    def income(self): ...

def total_income(assets): ...
```

```py tests
Bond(1000).income() == 40
Share(1000).income() == 20
Share(10).income() == 5
total_income([]) == 0
total_income([Bond(100), Share(500), Asset(9999)]) == 14
```

### Question
Does the function for the total have to know which kinds of assets exist?

### Logic
1. Each class works out its own income.
2. The total goes through the list and asks each one. No `if` for the kind.

### Code
```cpp
class Bond : public Asset {
public:
    using Asset::Asset;
    double income() const override { return value_ * 0.04; }
};

class Share : public Asset {
public:
    using Asset::Asset;
    double income() const override { return std::max(value_ * 0.02, 5.0); }
};

double total_income(const std::vector<std::unique_ptr<Asset>>& assets) {
    double sum = 0;
    for (const auto& a : assets) sum += a->income();
    return sum;
}
```
```cs
decimal TotalIncome(List<Asset> assets)
{
    decimal sum = 0;
    foreach (var a in assets) sum += a.Income();
    return sum;
}

public class Bond(decimal value) : Asset(value)
{
    public override decimal Income() => Value * 0.04m;
}

public class Share(decimal value) : Asset(value)
{
    public override decimal Income() => Math.Max(Value * 0.02m, 5m);
}
```
```py
class Bond(Asset):
    def income(self):
        return self._value * 0.04


class Share(Asset):
    def income(self):
        return max(self._value * 0.02, 5)


def total_income(assets):
    return sum(a.income() for a in assets)
```
`using Asset::Asset;` in C++ takes over the constructors of the base class, so you do not have to write them again.

## Get rid of the switch
medium | 8 | virtual, design
part: The same call, a different answer

This function has to be changed for every new kind of message. Replace it by classes: a base class `Message` with `virtual int size() const`, and the classes `Heartbeat` (size 8), `Quote` (size 32) and `News`, which is made with a text and has a size of 16 plus the length of the text. In C#: the property `Size`, which you may declare as `public virtual int Size => 0;`.

```cpp
int size(const std::string& kind, const std::string& text) {
    if (kind == "heartbeat") return 8;
    if (kind == "quote") return 32;
    if (kind == "news") return 16 + text.size();
    return 0;
}
```

```cpp given
#include <memory>
#include <string>
```
```cpp head
class Message {
public:
    virtual ~Message() = default;
    virtual int size() const;
};
class Heartbeat : public Message { ... };
class Quote : public Message { ... };
class News : public Message { ... };
```
```cpp tests
std::unique_ptr<Message> m = std::make_unique<Heartbeat>();
m->size() == 8
m = std::make_unique<Quote>();
m->size() == 32
m = std::make_unique<News>("rates up");
m->size() == 24
m = std::make_unique<News>("");
m->size() == 16
std::has_virtual_destructor_v<Message>
```
```cs head
public class Message
{
    public virtual int Size => 0;
}
public class Heartbeat : Message { ... }
public class Quote : Message { ... }
public class News : Message { ... }
```
```cs tests
Message m = new Heartbeat();
m.Size == 8
m = new Quote();
m.Size == 32
m = new News("rates up");
m.Size == 24
m = new News("");
m.Size == 16
```

```py head
class Message:
    def size(self): ...

class Heartbeat(Message): ...
class Quote(Message): ...
class News(Message): ...
```

```py tests
m = Heartbeat()
m.size() == 8
isinstance(m, Message)
m = Quote()
m.size() == 32
m = News("rates up")
m.size() == 24
m = News("")
m.size() == 16
Message().size() == 0
```

### Question
Which of the four branches needs data of its own? Where does this data go?

### Logic
1. Each branch becomes a class with its own version of `size`.
2. Only `News` needs a text, so only it has a field and a constructor.
3. The base class gives 0, as the last line of the function does.

### Code
```cpp
class Message {
public:
    virtual ~Message() = default;
    virtual int size() const { return 0; }
};

class Heartbeat : public Message {
public:
    int size() const override { return 8; }
};

class Quote : public Message {
public:
    int size() const override { return 32; }
};

class News : public Message {
    std::string text_;
public:
    explicit News(std::string text) : text_(text) {}
    int size() const override { return 16 + text_.size(); }
};
```
```cs
public class Message
{
    public virtual int Size => 0;
}

public class Heartbeat : Message
{
    public override int Size => 8;
}

public class Quote : Message
{
    public override int Size => 32;
}

public class News(string text) : Message
{
    public override int Size => 16 + text.Length;
}
```
```py
class Message:
    def size(self):
        return 0


class Heartbeat(Message):
    def size(self):
        return 8


class Quote(Message):
    def size(self):
        return 32


class News(Message):
    def __init__(self, text):
        self._text = text

    def size(self):
        return 16 + len(self._text)
```
Look what else got better: a heartbeat does not carry an empty text around any more. A chain of `if` over a kind is the sign to look for. One such chain is fine. When the same chain stands in three functions, make classes.

## The list that cuts off
medium | 5 | slicing
kind: bug
part: Three traps in C++

`total_fee` always counts 1 per order, also for block orders. Click the line with the mistake, then repair the function so that the check passes. The head may change its parameter type.

```cpp given
#include <functional>
#include <vector>

class Order {
public:
    virtual ~Order() = default;
    virtual int fee() const { return 1; }
};
class BlockOrder : public Order {
public:
    int fee() const override { return 50; }
};
```
```cpp buggy
int total_fee(const std::vector<std::reference_wrapper<const Order>>& orders) {
    int sum = 0;
    for (Order o : orders) { //!bug
        sum += o.fee();
    }
    return sum;
}
```
```cpp tests
Order a;
BlockOrder b, c;
total_fee({a, b, c}) == 101
total_fee({a}) == 1
total_fee({}) == 0
```

### Question
`reference_wrapper` is a reference that can lie in a list, so the list is fine. What is `o` in each round?

### Logic
1. `Order o` makes a new object with room for an Order only.
2. The BlockOrder is cut off to its Order part, and that part answers 1.
3. With `const Order& o` there is no copy, and the real object answers.

### Code
```cpp
int total_fee(const std::vector<std::reference_wrapper<const Order>>& orders) {
    int sum = 0;
    for (const Order& o : orders) {
        sum += o.fee();
    }
    return sum;
}
```
Slicing compiles without a warning. A good protection: make the base class abstract, as in the next lesson. Then nobody can make a plain `Order`, not even by accident.

## What gets cleaned up
medium | 5 | virtual destructor
kind: choice
part: Three traps in C++

`class Base { public: ~Base() {} };` and `class File : public Base`, which closes a file in its destructor. Then: `std::unique_ptr<Base> p = std::make_unique<File>();`. What happens at the end of the block?

```choices
+ Only the destructor of Base is sure to run, and the file may stay open | The destructor is not virtual, so the type of the pointer decides. By the rules this is undefined behaviour
- Both destructors run, first File, then Base | That would be right with a virtual destructor in Base
- It does not compile, because Base has no virtual function | It compiles, and at best there is a warning
- Only the destructor of File runs, because the object is a File | The program does not know this without a vtable
```

### Question
How does `delete` through a Base pointer find out what the object really is?

### Logic
1. Without `virtual`, the compiler goes by the type of the pointer, Base.
2. So the part that belongs to File is not cleaned up.
3. `virtual ~Base() = default;` repairs it.

### Code
Rule: a base class either has a public virtual destructor, or a protected one, so that nobody can delete through it.

## Add to the old answer
easy | 6 | override, base call
part: Use the base version too

`Report` is given and has a virtual function `lines()`. Write `SignedReport`, which gives the same lines and one more at the end: `"signed by "` and the name. The name is given to the constructor. In C# the method is `Lines`.

```cpp given
#include <string>
#include <vector>

class Report {
public:
    virtual ~Report() = default;
    virtual std::vector<std::string> lines() const { return {"pnl 100", "fees 5"}; }
};
```
```cpp head
class SignedReport : public Report {
public:
    explicit SignedReport(std::string name);
    std::vector<std::string> lines() const override;
};
```
```cpp tests
SignedReport s("Mia");
const Report& r = s;
r.lines() == {"pnl 100", "fees 5", "signed by Mia"}
Report().lines().size() == 2
r.lines().size() == 3
```
```cs given
public class Report
{
    public virtual List<string> Lines() => ["pnl 100", "fees 5"];
}
```
```cs head
public class SignedReport : Report
{
    public SignedReport(string name) { ... }
    public override List<string> Lines() { ... }
}
```
```cs tests
Report r = new SignedReport("Mia");
r.Lines() == ["pnl 100", "fees 5", "signed by Mia"]
new Report().Lines().Count == 2
r.Lines().Count == 3
```

```py given
class Report:
    def lines(self):
        return ["pnl 100", "fees 5"]
```

```py head
class SignedReport(Report):
    def __init__(self, name): ...
    def lines(self): ...
```

```py tests
r = SignedReport("Mia")
r.lines() == ["pnl 100", "fees 5", "signed by Mia"]
len(Report().lines()) == 2
len(r.lines()) == 3
```

### Question
How do you get the old lines without copying their texts into your class?

### Logic
1. Call the version of the base class: `Report::lines()`, `base.Lines()` or `super().lines()`.
2. Add one line to the list and return it.

### Code
```cpp
class SignedReport : public Report {
    std::string name_;

public:
    explicit SignedReport(std::string name) : name_(name) {}

    std::vector<std::string> lines() const override {
        auto all = Report::lines();
        all.push_back("signed by " + name_);
        return all;
    }
};
```
```cs
public class SignedReport(string name) : Report
{
    public override List<string> Lines()
    {
        var all = base.Lines();
        all.Add($"signed by {name}");
        return all;
    }
}
```
```py
class SignedReport(Report):
    def __init__(self, name):
        self._name = name

    def lines(self):
        return super().lines() + [f"signed by {self._name}"]
```
If the report gets a third line tomorrow, the signed one has it as well.

## The call without end
easy | 4 | override, recursion
kind: choice
part: Use the base version too

In `class LimitOrder : public Order` somebody writes `int fee() const override { return fee() + 1; }`. What happens?

```choices
+ The function calls itself until the stack is full | fee() without a class name means the version of this object, which is this very function
- It gives the fee of Order plus 1 | For that it would have to say Order::fee()
- The compiler refuses it because of override | override only checks that there is something to replace
- It gives 1, because fee() starts at 0 | No value is there to begin with
```

### Question
Which `fee` is meant, if no class stands in front?

### Logic
1. The object is a LimitOrder, and its fee is this function.
2. So it calls itself, without a smallest case.
3. `Order::fee()` in C++, `base.Fee()` in C# or `super().fee()` in Python names the other one.

### Code
You know this picture from the lesson on recursion: no smallest case, and the pile grows until the program stops.

## The answer that nobody calls
easy | 4 | override, python
kind: bug
part: In Python: duck typing

Rush orders should cost 9, but they cost 1 like all the others. Click the line with the mistake, then repair the class.

```py buggy
class Order:
    def fee(self):
        return 1

    def bill(self, shares):
        return self.fee() * shares

class RushOrder(Order):
    def fees(self): #!bug
        return 9
```
```py tests
RushOrder().fee() == 9
RushOrder().bill(10) == 90
Order().bill(10) == 10
```

### Question
Which method does `bill` call, and does `RushOrder` have one with this name?

### Logic
1. `bill` calls `self.fee()`.
2. `RushOrder` offers `fees`, with an s. That is a new method.
3. So the `fee` of the base class is the only one there is.

### Code
```py
class Order:
    def fee(self):
        return 1

    def bill(self, shares):
        return self.fee() * shares

class RushOrder(Order):
    def fee(self):
        return 9
```
Note how `bill` in the base class calls the `fee` of the derived class. The object decides, no matter where the call stands.

## Prices from anywhere
easy | 6 | duck typing, python
part: In Python: duck typing

Write `load_prices(source)`. It gives a dictionary from symbol to price. Each line looks like `"AAPL,190.5"`. Lines that are empty, or hold only spaces, are skipped. `source` can be an open file, a list of texts, or anything else that gives lines.

```py given
import io
```
```py head
def load_prices(source): ...
```
```py tests
load_prices(["AAPL,190.5", "", "MSFT,400"]) == {"AAPL": 190.5, "MSFT": 400.0}
load_prices(io.StringIO("AAPL,190.5\n\n  \nMSFT,400\n")) == {"AAPL": 190.5, "MSFT": 400.0}
load_prices(line for line in ["X,1"]) == {"X": 1.0}
load_prices([]) == {}
```

### Question
What is the one thing that all these sources can do? Do you need to know which one you got?

### Logic
1. All of them can be used in `for line in source`.
2. Cut off spaces and the line end with `strip()`, and skip what is empty then.
3. Split at the comma and turn the second part into a number.

### Code
```py
def load_prices(source):
    prices = {}
    for line in source:
        line = line.strip()
        if not line:
            continue
        symbol, price = line.split(",")
        prices[symbol] = float(price)
    return prices
```
Do not open the file inside the function. Then a test can hand in a list, and nobody has to create files for it.
