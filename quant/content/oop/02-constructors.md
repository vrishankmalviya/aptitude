---
title: Born complete, cleaned up in time
about: Constructors make sure that no half-finished object exists, and destructors clean up behind it
minutes: 30
---
In the last lesson you built an object and then filled its fields one by one. Between these lines there was an order without a price. Somebody will forget a line one day. A **constructor** closes this gap: an object is finished when it is born, or it is not born at all.

## A constructor fills the fields

```cpp run
#include <iostream>
#include <string>

class Order {
public:
    std::string symbol;
    int quantity;
    double price;

    Order(std::string s, int q, double p) : symbol(s), quantity(q), price(p) {}

    double value() const { return quantity * price; }
};

int main() {
    Order o("AAPL", 100, 190.5);
    std::cout << o.symbol << " " << o.value() << "\n";
}
```
```out
AAPL 19050
```
```cs run same
var o = new Order("AAPL", 100, 190.5m);
Console.WriteLine($"{o.Symbol} {o.Value}");

class Order
{
    public string Symbol;
    public int Quantity;
    public decimal Price;

    public Order(string symbol, int quantity, decimal price)
    {
        Symbol = symbol;
        Quantity = quantity;
        Price = price;
    }

    public decimal Value => Quantity * Price;
}
```
```out
AAPL 19050.0
```
```py run same
class Order:
    def __init__(self, symbol, quantity, price):
        self.symbol = symbol
        self.quantity = quantity
        self.price = price

    @property
    def value(self):
        return self.quantity * self.price

o = Order("AAPL", 100, 190.5)
print(o.symbol, o.value)
```
```out
AAPL 19050.0
```

- A constructor has the **name of the class** and no return type, not even `void`. In Python it is always called `__init__`, with two underscores on each side.
- It runs by itself when the object is made. The values in the brackets go to it.
- In C++, `: symbol(s), quantity(q)` is the **initialiser list**. It fills the fields right when they are made. Prefer it to `=` in the body: some fields, such as a `const` or a reference, can only be filled there.
- As soon as you write a constructor, `Order o;` and `new Order()` without values stop working. That is what you want: nobody can make an order without a price any more.

C# has a short form with the values right behind the class name: `class Order(string symbol, int quantity)`.

## Refuse what makes no sense

A constructor is the door into the class. Check there, and everybody inside can rely on it:

```cpp run
#include <iostream>
#include <stdexcept>

class Quantity {
public:
    int value;
    explicit Quantity(int v) : value(v) {
        if (v <= 0) throw std::invalid_argument("quantity must be above 0");
    }
};

int main() {
    Quantity ok(100);
    std::cout << ok.value << "\n";
    try {
        Quantity bad(-5);
        std::cout << "never printed\n";
    } catch (const std::invalid_argument& e) {
        std::cout << e.what() << "\n";
    }
}
```
```out
100
quantity must be above 0
```
```cs run same
var ok = new Quantity(100);
Console.WriteLine(ok.Value);
try
{
    var bad = new Quantity(-5);
    Console.WriteLine("never printed");
}
catch (ArgumentException e)
{
    Console.WriteLine(e.Message);
}

class Quantity
{
    public int Value;

    public Quantity(int value)
    {
        if (value <= 0) throw new ArgumentException("quantity must be above 0");
        Value = value;
    }
}
```
```out
100
quantity must be above 0
```
```py run same
class Quantity:
    def __init__(self, value):
        if value <= 0:
            raise ValueError("quantity must be above 0")
        self.value = value

ok = Quantity(100)
print(ok.value)
try:
    bad = Quantity(-5)
    print("never printed")
except ValueError as e:
    print(e)
```
```out
100
quantity must be above 0
```

`throw`, in Python `raise`, stops the constructor, and the object never comes into existence. The program jumps to the nearest `catch` or `except`. If there is none, it ends with an error message. That is much better than a wrong order that causes damage an hour later and far away.

`explicit` in C++ forbids that a plain `5` is turned into a `Quantity` in secret. Write it in front of every constructor with one parameter.

## Several ways to be born

A class may have more than one constructor, as long as the parameters differ. Let one of them do the work, and let the others call it:

```cpp run
#include <iostream>

class Candle {
public:
    double open, high, low, close;

    Candle(double o, double h, double l, double c) : open(o), high(h), low(l), close(c) {}
    explicit Candle(double first) : Candle(first, first, first, first) {}
};

int main() {
    Candle c(100);
    std::cout << c.open << " " << c.high << " " << c.close << "\n";
}
```
```out
100 100 100
```
```cs run same
var c = new Candle(100);
Console.WriteLine($"{c.Open} {c.High} {c.Close}");

class Candle
{
    public decimal Open, High, Low, Close;

    public Candle(decimal open, decimal high, decimal low, decimal close)
    {
        Open = open; High = high; Low = low; Close = close;
    }

    public Candle(decimal first) : this(first, first, first, first) { }
}
```
```out
100 100 100
```
```py run same
class Candle:
    def __init__(self, open, high, low, close):
        self.open, self.high, self.low, self.close = open, high, low, close

    @classmethod
    def starting_at(cls, first):
        return cls(first, first, first, first)

c = Candle.starting_at(100)
print(c.open, c.high, c.close)
```
```out
100 100 100
```

If a check changes later, it changes in one place only. Python allows just one `__init__` per class. For the other ways you write a **class method** with a name that says what it does. It gets the class itself as `cls`, and builds the object with it.

## Cleaning up at the end

Some objects hold something that must be given back: an open file, a lock, a connection. Here the languages go different ways.

In **C++** an object of a block is destroyed exactly at the closing `}`. Its **destructor**, `~Name()`, runs then. In **C#** the garbage collector removes objects at some later time. So for things that must be given back at once, you write a method `Dispose`, and `using` calls it at the end of the block. In **Python** it is the word `with`: it calls `__enter__` at the start of the block and `__exit__` at its end:

```cpp run
#include <iostream>
#include <string>

class Session {
    std::string name;
public:
    explicit Session(std::string n) : name(n) { std::cout << "open " << name << "\n"; }
    ~Session() { std::cout << "close " << name << "\n"; }
};

int main() {
    Session a("A");
    {
        Session b("B");
        std::cout << "working\n";
    }
    Session c("C");
    std::cout << "end\n";
}
```
```out
open A
open B
working
close B
open C
end
close C
close A
```
```cs run same
using var a = new Session("A");
{
    using var b = new Session("B");
    Console.WriteLine("working");
}
using var c = new Session("C");
Console.WriteLine("end");

class Session : IDisposable
{
    string name;

    public Session(string name)
    {
        this.name = name;
        Console.WriteLine($"open {name}");
    }

    public void Dispose() => Console.WriteLine($"close {name}");
}
```
```out
open A
open B
working
close B
open C
end
close C
close A
```
```py run same
class Session:
    def __init__(self, name):
        self.name = name

    def __enter__(self):
        print(f"open {self.name}")
        return self

    def __exit__(self, kind, error, trace):
        print(f"close {self.name}")

with Session("A") as a:
    with Session("B") as b:
        print("working")
    with Session("C") as c:
        print("end")
```
```out
open A
open B
working
close B
open C
end
close C
close A
```

Two things to remember:

- **The last one made is the first one destroyed.** C is closed before A.
- It also happens when an exception flies through the block. So nothing stays open, no matter how the block ends.

In C++ this idea has a famous name: **RAII**. You get hold of a thing in the constructor and give it back in the destructor. You will read about it in the lesson on memory.

## In Python: defaults and dataclasses

Python has no second constructor, but it has **default values**: `def __init__(self, symbol, quantity=100)`. That covers most cases. One of them is a famous trap, though:

```py run
class Basket:
    def __init__(self, items=[]):
        self.items = items

a = Basket()
a.items.append("AAPL")
b = Basket()
print(b.items)
```
```out
['AAPL']
```

The basket b is new, and there is something in it. The reason: Python makes the default value **once**, when it reads the class. All baskets share this one list. Numbers and texts are harmless, because nobody can change them. For lists, dictionaries and sets you write `None` and make a new one inside:

```py
def __init__(self, items=None):
    self.items = [] if items is None else items
```

For classes that mostly hold data, Python writes the constructor for you. `@dataclass` turns a list of fields into `__init__`, a readable output and a comparison:

```py run
from dataclasses import dataclass, field

@dataclass
class Order:
    symbol: str
    quantity: int
    tags: list = field(default_factory=list)

    def __post_init__(self):
        if self.quantity <= 0:
            raise ValueError("quantity must be above 0")

print(Order("AAPL", 100))
print(Order("AAPL", 100) == Order("AAPL", 100))
```
```out
Order(symbol='AAPL', quantity=100, tags=[])
True
```

The checks go into `__post_init__`, which runs right after the fields are filled. `default_factory=list` makes a new list for each object. If you write `tags: list = []` here, Python refuses it, so the trap from above cannot happen.

# Practice

## Order of birth and death
easy | 4 | constructor, destructor
kind: trace
part: Cleaning up at the end

What does this print?

```cpp trace
#include <iostream>

class T {
    int id;
public:
    explicit T(int i) : id(i) { std::cout << "+" << id << " "; }
    ~T() { std::cout << "-" << id << " "; }
};

int main() {
    T a(1);
    {
        T b(2);
        T c(3);
    }
    T d(4);
    std::cout << "end ";
}
```
```out
+1 +2 +3 -3 -2 +4 end -4 -1
```

### Question
Which objects are gone at the inner closing bracket, and in which order?

### Logic
1. 1, 2 and 3 are born.
2. At the inner `}` c goes first, then b.
3. 4 is born, "end" is printed, and at the outer `}` d goes first, then a.

### Code
Think of a pile. The one put on last is taken off first. This matters when c uses something that belongs to b.

## Does it compile
easy | 4 | constructor
kind: choice
part: A constructor fills the fields

A class `Order` has exactly one constructor: `Order(int id, double price)`. Which lines are refused by the compiler? Pick every one that is right.

```choices
+ Order o; | There is no constructor without values any more
+ Order o(7); | One value is not enough, and none of the two has a default
- Order o(7, 99.5); | Both values are there
- Order o(7, 99); | The whole number 99 turns into a double by itself
```

### Question
What disappears as soon as you write a constructor of your own?

### Logic
1. Without your own constructor, the compiler gives you an empty one.
2. With your own, the empty one is gone.
3. So every order must bring an id and a price.

### Code
In C# it is the same with `new Order()`. If you still want it, write the empty constructor yourself. But ask first whether an empty order makes any sense.

## A quote is born correct
easy | 7 | constructor, checks
part: Refuse what makes no sense

Write a class `Quote` with a bid and an ask, given to the constructor. If the bid is not above 0, or the ask is below the bid, it throws an exception: `std::invalid_argument` in C++, `ArgumentException` in C#, `ValueError` in Python. `bid()`, `ask()` and `spread()` give the values. In C# they are the properties `Bid`, `Ask` and `Spread`.

```cpp given
#include <stdexcept>
```
```cpp head
class Quote {
public:
    Quote(double bid, double ask);
    double bid() const;
    double ask() const;
    double spread() const;
};
```
```cpp tests
Quote q(99.5, 100);
q.bid() == 99.5
q.ask() == 100
q.spread() == 0.5
throws<std::invalid_argument>([] { Quote x(0, 1); })
throws<std::invalid_argument>([] { Quote x(100, 99); })
Quote same(5, 5);
same.spread() == 0
```
```cs head
public class Quote
{
    public Quote(decimal bid, decimal ask) { ... }
    public decimal Bid { get; }
    public decimal Ask { get; }
    public decimal Spread => ...;
}
```
```cs tests
var q = new Quote(99.5m, 100m);
q.Bid == 99.5m
q.Ask == 100m
q.Spread == 0.5m
Throws<ArgumentException>(() => new Quote(0m, 1m))
Throws<ArgumentException>(() => new Quote(100m, 99m))
new Quote(5m, 5m).Spread == 0m
```

```py head
class Quote:
    def __init__(self, bid, ask): ...
    def bid(self): ...
    def ask(self): ...
    def spread(self): ...
```

```py tests
q = Quote(99.5, 100)
q.bid() == 99.5
q.ask() == 100
q.spread() == 0.5
raises(ValueError, lambda: Quote(0, 1))
raises(ValueError, lambda: Quote(100, 99))
Quote(5, 5).spread() == 0
```

### Question
Which two conditions make a quote impossible? Are equal prices allowed?

### Logic
1. Check both conditions in the constructor and throw if one of them holds.
2. `ask < bid` is wrong, equal is fine.
3. Store bid and ask. Work out the spread.

### Code
```cpp
class Quote {
    double bid_, ask_;

public:
    Quote(double bid, double ask) : bid_(bid), ask_(ask) {
        if (bid <= 0) throw std::invalid_argument("bid must be above 0");
        if (ask < bid) throw std::invalid_argument("ask is below bid");
    }

    double bid() const { return bid_; }
    double ask() const { return ask_; }
    double spread() const { return ask_ - bid_; }
};
```
```cs
public class Quote
{
    public decimal Bid { get; }
    public decimal Ask { get; }
    public decimal Spread => Ask - Bid;

    public Quote(decimal bid, decimal ask)
    {
        if (bid <= 0) throw new ArgumentException("bid must be above 0");
        if (ask < bid) throw new ArgumentException("ask is below bid");
        Bid = bid;
        Ask = ask;
    }
}
```
```py
class Quote:
    def __init__(self, bid, ask):
        if bid <= 0:
            raise ValueError("bid must be above 0")
        if ask < bid:
            raise ValueError("ask is below bid")
        self._bid = bid
        self._ask = ask

    def bid(self):
        return self._bid

    def ask(self):
        return self._ask

    def spread(self):
        return self._ask - self._bid
```
In Python the values are kept in `_bid` and `_ask`. The underscore says "please do not touch from outside", and the next lesson is about that. `{ get; }` in C# is a property that can only be filled in the constructor. After that, a quote never changes. Such objects are the easiest ones to work with.

## Where the check belongs
easy | 4 | constructor, checks
kind: choice
part: Refuse what makes no sense

An order with a quantity of 0 makes no sense. Orders are created in five places of the program. Where do you put the check?

```choices
+ In the constructor of Order | Nobody gets past it, and every order that exists is known to be right
- In each of the five places, before the order is made | The sixth place will forget it
- In the method that sends the order | Then a wrong order wanders through the program until it is sent
- In a method is_valid() that everybody should call first | Somebody will not call it, and nothing reminds them
```

### Question
Through which single line does every order have to go?

### Logic
1. Every object goes through a constructor.
2. If it throws there, no wrong object can exist.
3. All other code may rely on it and needs no check.

### Code
The rule is often said like this: "make wrong states impossible". An object that exists is a correct one.

## The field that stays zero
easy | 5 | constructor, this
kind: bug
part: A constructor fills the fields

Every account of this class has a balance of 0, no matter what you hand over. Click the line with the mistake, then repair the class.

```cs buggy
public class Account
{
    decimal balance;

    public Account(decimal balance)
    {
        balance = balance; //!bug
    }

    public decimal Balance => balance;
}
```
```cs tests
new Account(100m).Balance == 100m
new Account(0m).Balance == 0m
new Account(-5m).Balance == -5m
```

### Question
Two things are called `balance`. Which one does the line mean, on the left and on the right?

### Logic
1. Inside the constructor the parameter hides the field of the same name.
2. The line puts the parameter into itself.
3. `this.balance` means the field of the object.

### Code
```cs
public class Account
{
    decimal balance;

    public Account(decimal balance)
    {
        this.balance = balance;
    }

    public decimal Balance => balance;
}
```
The compiler warns: "Assignment made to same variable". In C++ the same mistake is possible in the body. In the initialiser list `balance(balance)` it works, because the outer name always means the field there.

## The order of the fields
medium | 5 | initialiser list
kind: trace
part: A constructor fills the fields

The fields are filled in the order in which they stand in the **class**, not in the order of the list. What does this print?

```cpp trace
#include <iostream>

int note(const char* name, int v) {
    std::cout << name << " ";
    return v;
}

class Range {
    int low;
    int high;
public:
    Range(int a, int b) : high(note("high", b)), low(note("low", a)) {}
    int width() const { return high - low; }
};

int main() {
    Range r(3, 10);
    std::cout << r.width() << "\n";
}
```
```out
low high 7
```

### Question
Which field stands first in the class?

### Logic
1. `low` is declared first, so it is filled first, whatever the list says.
2. Then comes `high`.
3. The width is 10 - 3.

### Code
Here it does no harm. But in `: high(b), low(high - 5)` the field `low` would read a `high` that is still garbage. Write the list in the order of the class, and the question never comes up.

## Two ways to make a price
medium | 8 | constructor, chaining
part: Several ways to be born

Write a class `Price` that stores cents in a whole number. It can be made from cents, `Price(1050)`, or from dollars and cents, `Price(10, 50)`. In both cases negative values, and cents above 99 in the second case, throw an exception (`std::invalid_argument`, `ArgumentException`, `ValueError`). `cents()` gives the total in cents, `text()` gives `"10.50"`. In C# these are the properties `Cents` and `Text`. In Python the second way is the class method `Price.of(10, 50)`.

```cpp given
#include <stdexcept>
#include <string>
```
```cpp head
class Price {
public:
    explicit Price(int cents);
    Price(int dollars, int cents);
    int cents() const;
    std::string text() const;
};
```
```cpp tests
Price(1050).text() == "10.50"
Price(10, 50).cents() == 1050
Price(7).text() == "0.07"
Price(3, 5).text() == "3.05"
throws<std::invalid_argument>([] { Price p(-1); })
throws<std::invalid_argument>([] { Price p(1, 100); })
throws<std::invalid_argument>([] { Price p(1, -1); })
```
```cs head
public class Price
{
    public Price(int cents) { ... }
    public Price(int dollars, int cents) { ... }
    public int Cents { get; }
    public string Text => ...;
}
```
```cs tests
new Price(1050).Text == "10.50"
new Price(10, 50).Cents == 1050
new Price(7).Text == "0.07"
new Price(3, 5).Text == "3.05"
Throws<ArgumentException>(() => new Price(-1))
Throws<ArgumentException>(() => new Price(1, 100))
Throws<ArgumentException>(() => new Price(1, -1))
```

```py head
class Price:
    def __init__(self, cents): ...
    @classmethod
    def of(cls, dollars, cents): ...
    def cents(self): ...
    def text(self): ...
```

```py tests
Price(1050).text() == "10.50"
Price.of(10, 50).cents() == 1050
Price(7).text() == "0.07"
Price.of(3, 5).text() == "3.05"
raises(ValueError, lambda: Price(-1))
raises(ValueError, lambda: Price.of(1, 100))
raises(ValueError, lambda: Price.of(1, -1))
```

### Question
Which constructor can do the work for the other one? Which check is still missing then?

### Logic
1. The one with dollars and cents calls the other one with `dollars * 100 + cents`.
2. It also checks in its own body that the cents are between 0 and 99.
3. For the text: dollars are `cents / 100`, the rest is `cents % 100`, with a zero in front if it is below 10.

### Code
```cpp
class Price {
    int cents_;

public:
    explicit Price(int cents) : cents_(cents) {
        if (cents < 0) throw std::invalid_argument("negative price");
    }

    Price(int dollars, int cents) : Price(dollars * 100 + cents) {
        if (cents < 0 || cents > 99) throw std::invalid_argument("cents must be 0 to 99");
    }

    int cents() const { return cents_; }

    std::string text() const {
        int rest = cents_ % 100;
        return std::to_string(cents_ / 100) + (rest < 10 ? ".0" : ".") + std::to_string(rest);
    }
};
```
```cs
public class Price
{
    public int Cents { get; }
    public string Text => $"{Cents / 100}.{Cents % 100:00}";

    public Price(int cents)
    {
        if (cents < 0) throw new ArgumentException("negative price");
        Cents = cents;
    }

    public Price(int dollars, int cents) : this(dollars * 100 + cents)
    {
        if (cents < 0 || cents > 99) throw new ArgumentException("cents must be 0 to 99");
    }
}
```
```py
class Price:
    def __init__(self, cents):
        if cents < 0:
            raise ValueError("negative price")
        self._cents = cents

    @classmethod
    def of(cls, dollars, cents):
        if not 0 <= cents <= 99:
            raise ValueError("cents must be 0 to 99")
        return cls(dollars * 100 + cents)

    def cents(self):
        return self._cents

    def text(self):
        return f"{self._cents // 100}.{self._cents % 100:02}"
```
`Price(1, -1)` would give 99 cents without the second check. That is a value that looks fine and is wrong, the worst kind.

## Which one runs
easy | 4 | constructor, chaining
kind: trace
part: Several ways to be born

What does this print?

```cpp trace
#include <iostream>

class Order {
public:
    Order(int quantity, int price) { std::cout << "A" << quantity * price << " "; }
    explicit Order(int quantity) : Order(quantity, 10) { std::cout << "B "; }
    Order() : Order(1) { std::cout << "C "; }
};

int main() {
    Order x;
    Order y(3);
    std::cout << "\n";
}
```
```out
A10 B C A30 B
```

### Question
Each constructor hands over to another one before its own body runs. Where does the chain end?

### Logic
1. `Order x` calls the one with one value, and that one calls the one with two values.
2. The bodies run from the inside out: A, then B, then C.
3. `Order y(3)` starts in the middle: A with 30, then B.

### Code
In C#, `: this(quantity, 10)` does the same, in the same order.

## Give the seat back
medium | 8 | destructor, RAII
part: Cleaning up at the end

A `Room` counts how many people are in it. Write a class `Seat`: its constructor takes a room and raises `taken` by 1, and the seat is given back at the end of the block. In C++ this is the destructor, in C# the method `Dispose`, in Python `__exit__`.

```cpp given
struct Room {
    int taken = 0;
};
```
```cpp head
class Seat {
public:
    explicit Seat(Room& room);
    ~Seat();
};
```
```cpp tests
Room r;
{ Seat a(r); Seat b(r); }
r.taken == 0
int inside = 0;
{ Seat a(r); Seat b(r); inside = r.taken; }
inside == 2
try { Seat a(r); throw 1; } catch (int) {}
r.taken == 0
```
```cs given
public class Room
{
    public int Taken;
}
```
```cs head
public class Seat : IDisposable
{
    public Seat(Room room) { ... }
    public void Dispose() { ... }
}
```
```cs tests
var r = new Room();
using (var a = new Seat(r)) { }
r.Taken == 0
int inside = 0;
using (var a = new Seat(r)) { using var b = new Seat(r); inside = r.Taken; }
inside == 2
try { using var a = new Seat(r); throw new Exception(); } catch { }
r.Taken == 0
```

```py given
class Room:
    def __init__(self):
        self.taken = 0
```

```py head
class Seat:
    def __init__(self, room): ...
    def __enter__(self): ...
    def __exit__(self, kind, error, trace): ...
```

```py tests
r = Room()
with Seat(r) as a: pass
r.taken == 0
inside = 0
with Seat(r) as a, Seat(r) as b: inside = r.taken
inside == 2
def fail():
    with Seat(r) as a:
        raise KeyError("x")

raises(KeyError, fail)
r.taken == 0
```

### Question
The seat must know its room at the end as well. How does it remember the room without copying it?

### Logic
1. Keep the room in a field. In C++ this must be a reference, `Room& room`, otherwise you count in a copy.
2. The constructor raises the count, the destructor or `Dispose` lowers it. In Python, `__enter__` raises it and `__exit__` lowers it.
3. A reference field can only be filled in the initialiser list.

### Code
```cpp
class Seat {
    Room& room;

public:
    explicit Seat(Room& r) : room(r) { ++room.taken; }
    ~Seat() { --room.taken; }

    Seat(const Seat&) = delete;
    Seat& operator=(const Seat&) = delete;
};
```
```cs
public class Seat : IDisposable
{
    readonly Room room;

    public Seat(Room room)
    {
        this.room = room;
        room.Taken++;
    }

    public void Dispose() => room.Taken--;
}
```
```py
class Seat:
    def __init__(self, room):
        self.room = room

    def __enter__(self):
        self.room.taken += 1
        return self

    def __exit__(self, kind, error, trace):
        self.room.taken -= 1
```
The third check throws an exception, and the seat is still given back. Locks work exactly like this. `= delete` forbids copies in C++, because two copies of one seat would give it back twice.

## Who cleans up
easy | 4 | destructor, garbage collector
kind: match
part: Cleaning up at the end
labels: C++ | C# | both

For which language is this true?

```pairs
An object of a block is destroyed exactly at the closing bracket => C++ | That is the rule RAII is built on
A garbage collector removes objects that nobody can reach => C# | You do not know exactly when
using calls Dispose at the end of the block => C# | For things that must be given back at once
The last one made is the first one cleaned up => both | Destructors, and also several using variables
~Session() runs even if an exception is thrown => C++ | The blocks are left one by one, and each cleans up
A constructor may throw, and then there is no object => both | A half-finished object never gets out
```

### Question
Which language knows the exact moment at which an object ends?

### Logic
1. C++ ties the life of an object to its block.
2. C# leaves the memory to the collector, and offers `using` for everything else.

### Code
"What is the difference between a destructor and Dispose?" is a common interview question. Answer with the moment: the destructor of C++ runs at a known point, a finalizer in C# does not, and that is why Dispose exists.

## The basket that remembers
medium | 6 | defaults, python
kind: bug
part: In Python: defaults and dataclasses

Every new watchlist should be empty. After the first one was used, the second one already contains symbols. Click the line with the mistake, then repair the class.

```py buggy
class Watchlist:
    def __init__(self, owner, symbols=[]): #!bug
        self.owner = owner
        self.symbols = symbols

    def add(self, symbol):
        self.symbols.append(symbol)
```
```py tests
a = Watchlist("Mia")
a.add("AAPL")
b = Watchlist("Ben")
b.symbols == []
a.symbols == ["AAPL"]
Watchlist("Asha", ["MSFT"]).symbols == ["MSFT"]
```

### Question
How often is the empty list made: once per object, or once in all?

### Logic
1. The line with `def` runs once. The list in it is made then.
2. All objects without their own list get this same one.
3. Use `None` as the default, and make a new list in the body.

### Code
```py
class Watchlist:
    def __init__(self, owner, symbols=None):
        self.owner = owner
        self.symbols = [] if symbols is None else symbols

    def add(self, symbol):
        self.symbols.append(symbol)
```
This is asked in nearly every Python interview. A good answer names the reason (made once, when the function is defined), not only the repair.

## A limit order in ten lines
medium | 8 | dataclass, python
part: In Python: defaults and dataclasses

Write a dataclass `LimitOrder` with the fields `symbol`, `quantity`, `price` and `tags`, which is an empty list if nothing is given. A quantity or a price that is not above 0 raises `ValueError`. The property `value` is quantity times price.

```py given
from dataclasses import dataclass, field
```
```py tests
o = LimitOrder("AAPL", 10, 2.5)
o.value == 25
o.tags.append("urgent")
LimitOrder("AAPL", 10, 2.5).tags == []
LimitOrder("X", 1, 1) == LimitOrder("X", 1, 1)
raises(ValueError, lambda: LimitOrder("X", 0, 1))
raises(ValueError, lambda: LimitOrder("X", 1, -1))
"AAPL" in repr(o)
```

### Question
Which parts does `@dataclass` write for you, and which three things do you still have to do?

### Logic
1. The fields with their types, in this order.
2. `tags` needs `field(default_factory=list)`.
3. The two checks go into `__post_init__`.
4. `value` is a method with `@property` above it.

### Code
```py
@dataclass
class LimitOrder:
    symbol: str
    quantity: int
    price: float
    tags: list = field(default_factory=list)

    def __post_init__(self):
        if self.quantity <= 0 or self.price <= 0:
            raise ValueError("quantity and price must be above 0")

    @property
    def value(self):
        return self.quantity * self.price
```
With `@dataclass(frozen=True)` nobody can change a field afterwards. For orders and prices that is usually the better choice.
