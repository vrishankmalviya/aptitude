---
title: Static members, equality and operators
about: What belongs to the class itself, when two objects are the same, and how to give them signs like +
minutes: 25
---
Three smaller topics that every OOP interview touches, and that cause real mistakes in daily work: things that exist once per class, the question "are these two equal?", and operators for your own types.

## One for the whole class

A normal field exists once per object. A **static** field exists once for the class, and all objects share it:

```cpp run
#include <iostream>

class Order {
    static inline int next_id_ = 1;
    int id_;
public:
    Order() : id_(next_id_++) {}
    int id() const { return id_; }
    static int made() { return next_id_ - 1; }
};

int main() {
    Order a, b, c;
    std::cout << a.id() << b.id() << c.id() << " made " << Order::made() << "\n";
}
```
```out
123 made 3
```
```cs run same
Order a = new(), b = new(), c = new();
Console.WriteLine($"{a.Id}{b.Id}{c.Id} made {Order.Made}");

class Order
{
    static int nextId = 1;
    public int Id { get; } = nextId++;
    public static int Made => nextId - 1;
}
```
```out
123 made 3
```

- A static method belongs to the class. It is called with the class name, `Order::made()` or `Order.Made`, and has no `this`. So it cannot use normal fields: of which object?
- Good uses: constants, small helpers such as `Math.Max`, methods that make objects, such as `Price::from_text("10.50")`.
- Bad use: changing state that everybody shares. It is a global variable in disguise. Two tests disturb each other, and two threads even more. The counter above is already such a case.

## When are two objects equal

Two notes of 10 dollars have the same **value**, but they are two **different** notes. In a program you have to decide which of the two you mean:

```cpp run
#include <iostream>

struct Price {
    int cents;
    bool operator==(const Price&) const = default;
};

int main() {
    Price a{1050}, b{1050};
    std::cout << (a == b) << " " << (&a == &b) << "\n";
}
```
```out
1 0
```
```cs run same
var a = new Plain(1050);
var b = new Plain(1050);
Console.WriteLine(a == b);

var c = new Price(1050);
var d = new Price(1050);
Console.WriteLine($"{c == d} {ReferenceEquals(c, d)}");

class Plain(int cents)
{
    public int Cents => cents;
}

record Price(int Cents);
```
```out
False
True False
```

- **C++**: without `operator==` two objects of your class cannot be compared at all. `= default` compares all fields. Whether it is the very same object is a question of the address: `&a == &b`.
- **C#**: for a `class`, `==` asks "is it the same object?". A `record` compares the values.

What do you want? Ask: do two of them with the same content mean the same? Two prices of 10.50: yes, compare values. Two orders with the same symbol and quantity: no, they are two orders. Orders are compared by their id.

In C#, when you write `Equals` yourself, you must write `GetHashCode` as well: **equal objects need equal hash codes.** Otherwise a dictionary looks in the wrong drawer and does not find an entry that is there. A record does both for you.

## Operators for your own types

`price + price` reads better than `price.add(price)`. You can say what a sign means for your class:

```cpp run
#include <compare>
#include <iostream>

struct Money {
    int cents;
    Money operator+(Money o) const { return {cents + o.cents}; }
    Money operator*(int n) const { return {cents * n}; }
    auto operator<=>(const Money&) const = default;
};

std::ostream& operator<<(std::ostream& out, Money m) {
    return out << m.cents / 100 << (m.cents % 100 < 10 ? ".0" : ".") << m.cents % 100;
}

int main() {
    Money a{1050}, b{2525};
    std::cout << a + b * 2 << " " << (a < b) << "\n";
}
```
```out
61.00 1
```
```cs run same
var a = new Money(1050);
var b = new Money(2525);
Console.WriteLine($"{a + b * 2} {a < b}");

readonly record struct Money(int Cents)
{
    public static Money operator +(Money a, Money b) => new(a.Cents + b.Cents);
    public static Money operator *(Money a, int n) => new(a.Cents * n);
    public static bool operator <(Money a, Money b) => a.Cents < b.Cents;
    public static bool operator >(Money a, Money b) => a.Cents > b.Cents;
    public override string ToString() => $"{Cents / 100}.{Cents % 100:00}";
}
```
```out
61.00 True
```

- In C++, `<=>` with `= default` gives you `<`, `<=`, `>` and `>=` in one line, and `==` as well.
- In C#, `<` and `>` must come as a pair.
- An operator should not change its operands. `a + b` gives something new.
- **Only define what makes sense.** Money plus money: yes. Money times money: no. If a sign needs an explanation, use a method with a name.

## Two functions with the same name

Three words that sound alike and are asked about again and again:

| Word | What it is | Chosen |
|---|---|---|
| **overload** | the same name, other parameters, in the same class | when compiling, by the parameters |
| **override** | a derived class replaces a virtual function with the same head | while running, by the object |
| **hide** | a derived class has a function with the same name that is not an override | when compiling, by the type of the variable |

# Practice

## Shared or own
easy | 4 | static
kind: trace
part: One for the whole class

What does this print?

```cpp trace
#include <iostream>

class Session {
    static inline int open_ = 0;
    int uses_ = 0;
public:
    Session() { ++open_; }
    ~Session() { --open_; }
    void use() { ++uses_; }
    int uses() const { return uses_; }
    static int open() { return open_; }
};

int main() {
    Session a;
    a.use();
    {
        Session b;
        b.use();
        b.use();
        std::cout << Session::open() << " " << b.uses() << " ";
    }
    std::cout << Session::open() << " " << a.uses() << "\n";
}
```
```out
2 2 1 1
```

### Question
Which number exists once per object, and which one only once?

### Logic
1. `open_` is shared. Inside the inner block two sessions are open, afterwards one.
2. `uses_` belongs to each object.

### Code
Counting in the constructor and the destructor is a neat way to find objects that nobody cleaned up. A copy would break the count here, because it goes through another constructor.

## What a static method can see
easy | 4 | static
kind: choice
part: One for the whole class

A class `Trade` has a normal field `price` and a static field `count`. What may its static method `reset()` do? Pick every one that is right.

```choices
+ Set count to 0 | It belongs to the class, and so does the method
+ Set the price of a trade that it gets as a parameter | With an object in hand, the fields are there, even the private ones
- Set price to 0 | Of which trade? A static method has no object of its own
- Use this | There is no this without an object
```

### Question
How is a static method called? Is there an object in front of the dot?

### Logic
1. It is called with the class name, so there is no object.
2. Everything that needs an object has to be handed in.

### Code
The compiler message in C# is "An object reference is required for the non-static field". You see it often when you call a normal method from a static `Main`.

## Made from a text
medium | 8 | static, factory
part: One for the whole class

Write a class `Price` that stores cents. The static method `from_text(text)` makes one from a text such as `"10.50"`. The text always has a dot and two digits behind it. `cents()` gives the cents. The constructor is private, so `from_text` is the only way in. In C#: `FromText`, which returns `null` for a text without a dot, and the property `Cents`. In C++ a text without a dot throws `std::invalid_argument`.

```cpp given
#include <stdexcept>
#include <string>
```
```cpp head
class Price {
public:
    static Price from_text(const std::string& text);
    int cents() const;
};
```
```cpp tests
Price::from_text("10.50").cents() == 1050
Price::from_text("0.07").cents() == 7
Price::from_text("123.00").cents() == 12300
throws<std::invalid_argument>([] { Price::from_text("12"); })
std::is_constructible_v<Price, int> == false
```
```cs head
public class Price
{
    public int Cents { get; }
    public static Price? FromText(string text) { ... }
}
```
```cs tests
Price.FromText("10.50")!.Cents == 1050
Price.FromText("0.07")!.Cents == 7
Price.FromText("123.00")!.Cents == 12300
Price.FromText("12") == null
typeof(Price).GetConstructors().Length == 0
```

### Question
What is left if you take the dot out of `"10.50"`?

### Logic
1. Find the dot. If there is none, refuse the text.
2. The digits before and after it, put together, are the cents.
3. Turn them into a number and call the private constructor. A static method of the class may do that.

### Code
```cpp
class Price {
    int cents_;
    explicit Price(int cents) : cents_(cents) {}

public:
    static Price from_text(const std::string& text) {
        auto dot = text.find('.');
        if (dot == std::string::npos) throw std::invalid_argument("no dot in " + text);
        return Price(std::stoi(text.substr(0, dot) + text.substr(dot + 1)));
    }

    int cents() const { return cents_; }
};
```
```cs
public class Price
{
    public int Cents { get; }
    Price(int cents) => Cents = cents;

    public static Price? FromText(string text)
    {
        if (!text.Contains('.')) return null;
        return new Price(int.Parse(text.Replace(".", "")));
    }
}
```
A named method has two advantages over a constructor: the name says what goes in, and it can refuse without an exception.

## Same value or same object
easy | 4 | equality
kind: trace
part: When are two objects equal

What does this C# program print?

```cs trace
var a = new Tag("x");
var b = new Tag("x");
var c = a;
var r = new Note("x");
var s = new Note("x");
Console.WriteLine($"{a == b} {a == c} {r == s} {ReferenceEquals(r, s)}");

class Tag(string text) { public string Text => text; }
record Note(string Text);
```
```out
False True True False
```

### Question
What does `==` ask for a class, and what for a record?

### Logic
1. a and b are two objects of a class: not equal.
2. c is another name for the object of a: equal.
3. r and s are records with the same content: equal, but still two objects.

### Code
`string` is a class as well, but it brings its own `==` that compares the text. That is why `"ab" == "a" + "b"` works as you would expect.

## The entry that cannot be found
medium | 6 | equality, hash code
kind: bug
part: When are two objects equal

A position is put into a dictionary under an account key, but cannot be found again with an equal key. Click the line with the mistake, then repair the class.

```cs buggy
public class AccountKey
{
    public string Bank;
    public int Number;

    public AccountKey(string bank, int number)
    {
        Bank = bank;
        Number = number;
    }

    public override bool Equals(object? o) => o is AccountKey k && k.Bank == Bank && k.Number == Number;
    public override int GetHashCode() => base.GetHashCode(); //!bug
}
```
```cs tests
var a = new AccountKey("north", 7);
var b = new AccountKey("north", 7);
a.Equals(b) == true
a.GetHashCode() == b.GetHashCode()
var d = new Dictionary<AccountKey, int> { [a] = 100 };
d.ContainsKey(b) == true
d.ContainsKey(new AccountKey("south", 7)) == false
```

### Question
A dictionary first asks for the hash code to choose a drawer, and only then compares. What does the hash code of `object` depend on?

### Logic
1. The version of `object` gives each object a number of its own, whatever the content.
2. So a and b land in different drawers, and are never compared.
3. The hash code has to be made from the same fields as `Equals`: `HashCode.Combine(Bank, Number)`.

### Code
```cs
public class AccountKey
{
    public string Bank;
    public int Number;

    public AccountKey(string bank, int number)
    {
        Bank = bank;
        Number = number;
    }

    public override bool Equals(object? o) => o is AccountKey k && k.Bank == Bank && k.Number == Number;
    public override int GetHashCode() => HashCode.Combine(Bank, Number);
}
```
`public record AccountKey(string Bank, int Number);` does all of this in one line. A second trap: if somebody changes the number while the key is in the dictionary, it is lost as well. Keys should never change.

## Add up money
easy | 7 | operators
part: Operators for your own types

Write a type `Money` with `cents`. It can be added, subtracted and compared: `+`, `-`, `==`, `<`. In C# it is a `readonly record struct` with `Cents`, and you need `<` and `>` together.

```cpp given
#include <compare>
```
```cpp head
struct Money {
    int cents;
    Money operator+(Money o) const;
    Money operator-(Money o) const;
    // == and <
};
```
```cpp tests
(Money{100} + Money{50}).cents == 150
(Money{100} - Money{150}).cents == -50
Money{5} + Money{5} == Money{10}
(Money{5} < Money{6}) == true
(Money{6} < Money{6}) == false
Money a{1};
a + a;
a.cents == 1
```
```cs head
public readonly record struct Money(int Cents)
{
    public static Money operator +(Money a, Money b) => ...;
    public static Money operator -(Money a, Money b) => ...;
    public static bool operator <(Money a, Money b) => ...;
    public static bool operator >(Money a, Money b) => ...;
}
```
```cs tests
(new Money(100) + new Money(50)).Cents == 150
(new Money(100) - new Money(150)).Cents == -50
new Money(5) + new Money(5) == new Money(10)
(new Money(5) < new Money(6)) == true
(new Money(6) < new Money(6)) == false
(new Money(6) > new Money(5)) == true
```

### Question
Does `a + b` change a, or does it make something new?

### Logic
1. Each operator makes a new Money from the two numbers.
2. In C++, `auto operator<=>(const Money&) const = default;` gives you all comparisons.
3. In C#, the record already brings `==`.

### Code
```cpp
struct Money {
    int cents;
    Money operator+(Money o) const { return {cents + o.cents}; }
    Money operator-(Money o) const { return {cents - o.cents}; }
    auto operator<=>(const Money&) const = default;
};
```
```cs
public readonly record struct Money(int Cents)
{
    public static Money operator +(Money a, Money b) => new(a.Cents + b.Cents);
    public static Money operator -(Money a, Money b) => new(a.Cents - b.Cents);
    public static bool operator <(Money a, Money b) => a.Cents < b.Cents;
    public static bool operator >(Money a, Money b) => a.Cents > b.Cents;
}
```
`Money + 5` does not compile, and that is good. 5 what?

## Does this sign make sense
easy | 3 | operators, design
kind: match
part: Operators for your own types
labels: operator | named method

What is clearer?

```pairs
Two prices, which one is higher => operator | Everybody understands price < limit
The distance between two dates => operator | date - date is a time span, as in the libraries
Add an order to a client => named method | client + order leaves open what comes out
Merge two portfolios, and equal symbols are added up => named method | The rule needs a name, such as merge
Two vectors of numbers added place by place => operator | It is the usual sign for it in mathematics
Cancel an order => named method | !order would be a riddle
```

### Question
Would somebody who has never seen the class guess right?

### Logic
1. If the meaning is known from mathematics or daily life: operator.
2. If a rule or an action hides behind it: a name.

### Code
C++ uses `<<` for shifting bits and for printing. People got used to it. That is no reason to follow the example.

## Overload, override or hide
medium | 5 | overload, override
kind: match
part: Two functions with the same name
labels: overload | override | hide

`Base` has `virtual void f(int)` and a normal `void g()`. What is it?

```pairs
Base also has void f(std::string) => overload | The same name with other parameters
Derived has void f(int) override => override | The same head, and the base version is virtual
Derived has void g() => hide | g is not virtual, so this is a second, independent function
Base has print(int) and print(double) => overload | The compiler chooses by the parameter
Derived has void f(double) without override => hide | Other parameters, so it replaces nothing and covers up f(int)
```

### Question
Same class or derived class? Same parameters? Virtual?

### Logic
1. Other parameters in the same class: overload.
2. Derived class, the same head, virtual: override.
3. Derived class with the same name and one of these missing: hide.

### Code
The last one is a nasty trap in C++. With a `Derived` object, `f(5)` calls `f(double)`, because `f(int)` is covered up. Writing `override` turns the mistake into a compiler error.

## Which version is chosen
medium | 5 | overload
kind: trace
part: Two functions with the same name

What does this print?

```cpp trace
#include <iostream>

struct Order { virtual ~Order() = default; };
struct Limit : Order {};

void show(const Order&) { std::cout << "order "; }
void show(const Limit&) { std::cout << "limit "; }

int main() {
    Limit l;
    const Order& o = l;
    show(l);
    show(o);
    show(static_cast<const Limit&>(o));
    std::cout << "\n";
}
```
```out
limit order limit
```

### Question
Is an overload chosen by the object or by the type of the variable?

### Logic
1. `l` is a Limit for the compiler.
2. `o` is an Order for the compiler, whatever stands behind it.
3. The cast tells the compiler that it is a Limit.

### Code
Only the object in front of the dot of a **virtual** call is looked at while the program runs. Parameters never are. If you need both, you have to call twice, and this trick is called the visitor pattern.
