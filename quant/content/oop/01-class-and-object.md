---
title: Class and object
about: Put data and the code that works on it into one thing, and make many of that thing
minutes: 25
---
OOP means **object-oriented programming**. It is not a new language, it is a way to keep large programs in order. Until now you had data in one place and functions in another. In OOP, data and the functions that belong to it live together in one thing: an **object**.

You need the first lessons of C++ or C#: variables, `if`, loops, functions, lists. Every example can be switched between both languages with the buttons above the code.

| Word | In plain words |
|---|---|
| class | The plan: what every object of this kind has and can do |
| object | One real thing built from the plan |
| field | A variable inside the object |
| method | A function inside the object |

## From loose variables to one thing

Suppose you keep track of an account. Without classes you have a variable for the owner and one for the balance, and functions that need both. With two accounts you have four variables, and it is easy to mix them up. A class ties together what belongs together:

```cpp run
#include <iostream>
#include <string>

class Account {
public:
    std::string owner;
    double balance = 0;

    void deposit(double amount) {
        balance += amount;
    }
};

int main() {
    Account a;
    a.owner = "Mia";
    a.deposit(100);
    a.deposit(50);
    std::cout << a.owner << " has " << a.balance << "\n";
}
```
```out
Mia has 150
```
```cs run same
var a = new Account();
a.Owner = "Mia";
a.Deposit(100);
a.Deposit(50);
Console.WriteLine($"{a.Owner} has {a.Balance}");

class Account
{
    public string Owner = "";
    public decimal Balance = 0;

    public void Deposit(decimal amount)
    {
        Balance += amount;
    }
}
```
```out
Mia has 150
```

- `class Account { ... }` is only the plan. Nothing exists yet, just as a drawing of a house is not a house.
- `Account a;` in C++ and `new Account()` in C# build one object.
- `a.deposit(100)` means: ask **this** account to deposit 100. Inside the method, `balance` is the balance of that account. You do not have to hand it over.
- `public` means that everybody may use it from outside. The lesson about encapsulation is all about this word.

In C#, classes stand below the program lines. In C++ they stand above `main`, and a `;` follows the closing bracket.

## One plan, many objects

Each object has fields of its own. Changing one does nothing to the other:

```cpp run
#include <iostream>

class Counter {
public:
    int value = 0;
    void hit() { ++value; }
};

int main() {
    Counter fills, rejects;
    fills.hit();
    fills.hit();
    rejects.hit();
    std::cout << fills.value << " " << rejects.value << "\n";
}
```
```out
2 1
```
```cs run same
var fills = new Counter();
var rejects = new Counter();
fills.Hit();
fills.Hit();
rejects.Hit();
Console.WriteLine($"{fills.Value} {rejects.Value}");

class Counter
{
    public int Value = 0;
    public void Hit() { Value++; }
}
```
```out
2 1
```

The methods exist only once, the fields exist once per object. How does `hit` know which `value` it should change? The object in front of the dot is handed over in secret. Inside the method it has the name `this`. You can write `this->value` in C++ and `this.Value` in C#, but you rarely need to.

## The big difference: copy or same object

What happens when you write `b = a`? This is the **most important difference** between the two languages, and an interview question in both:

```cpp run
#include <iostream>

class Counter {
public:
    int value = 0;
};

int main() {
    Counter a;
    Counter b = a;
    b.value = 9;
    std::cout << a.value << " " << b.value << "\n";
}
```
```out
0 9
```
```cs run same
var a = new Counter();
var b = a;
b.Value = 9;
Console.WriteLine($"{a.Value} {b.Value}");

class Counter
{
    public int Value = 0;
}
```
```out
9 9
```

- In **C++** a variable **is** the object. `b = a` copies the whole object, and you have two.
- In **C#** a variable of a class only **points at** the object, like a note with an address. `b = a` copies the note. There is still one object, with two names.

If you want the behaviour of C# in C++, write a reference `Counter& b = a;` or a pointer. If you want the behaviour of C++ in C#, use a `struct` instead of a `class`.

The same goes for method calls. An object of a class in C# can be changed by the method you hand it to. In C++ the method gets a copy, unless the parameter has an `&`.

## Which methods belong in a class

Ask: **whose data does it need?** If a function needs only the data of an account, it belongs into the account. The name gets shorter too: `account_fee(owner, balance)` becomes `account.fee()`.

A method can answer a question without changing anything. In C++ you put `const` behind its head, and the compiler makes sure of it. In C#, such a small answer is often written as a **property**, which looks like a field from outside:

```cpp run
#include <iostream>

class Trade {
public:
    int quantity = 0;
    double price = 0;
    double value() const { return quantity * price; }
};

int main() {
    Trade t;
    t.quantity = 100;
    t.price = 12.5;
    std::cout << t.value() << "\n";
}
```
```out
1250
```
```cs run same
var t = new Trade { Quantity = 100, Price = 12.5m };
Console.WriteLine(t.Value);

class Trade
{
    public int Quantity;
    public decimal Price;
    public decimal Value => Quantity * Price;
}
```
```out
1250.0
```

Do not store what you can work out. If `value` were a field, somebody would change the price one day and forget the value.

# Practice

## Plan or thing
easy | 3 | class, object
kind: match
part: From loose variables to one thing
labels: class | object | field | method

What is it?

```pairs
The description that every order has a price and can be cancelled => class | The plan for all orders
The order with the number 4711 that Ben sent this morning => object | One real thing with its own values
The price inside an order => field | A value that each object keeps
cancel(), which marks this one order as cancelled => method | A function that works on one object
The word Account after new in new Account() => class | It says which plan to build from
```

### Question
Is it the plan, one thing built from it, a value in it, or something it can do?

### Logic
1. The plan exists once: class.
2. Things built from it can be counted: objects.
3. Something it has: field. Something it does: method.

### Code
Nouns in a task often become classes and fields, verbs become methods. "A client sends an order" gives you two classes and one method.

## Two counters
easy | 3 | objects, fields
kind: trace
part: One plan, many objects

What does this print?

```cpp trace
#include <iostream>

class Box {
public:
    int n = 1;
    void grow() { n = n * 2; }
};

int main() {
    Box a, b;
    a.grow();
    a.grow();
    b.grow();
    a.n += b.n;
    std::cout << a.n << " " << b.n << "\n";
}
```
```out
6 2
```

### Question
Draw two boxes, each with its own n. Which one does each call change?

### Logic
1. a doubles twice: 1, 2, 4.
2. b doubles once: 2.
3. Then a becomes 4 + 2. b stays.

### Code
For traces with objects, draw one rectangle per **object**, not per variable. In a moment you will see why.

## Your first class
easy | 6 | class, methods
part: From loose variables to one thing

Write a class `Turnstile` that counts people in a room. `enter()` lets one in, `leave()` lets one out, but never below 0. The field `inside` holds how many are there now. In C# the names are `Enter`, `Leave` and `Inside`.

```cpp head
class Turnstile {
public:
    int inside;
    void enter();
    void leave();
};
```
```cpp tests
Turnstile t;
t.inside == 0
t.enter();
t.enter();
t.leave();
t.inside == 1
t.leave();
t.leave();
t.inside == 0
Turnstile other;
other.enter();
t.inside == 0
```
```cs head
public class Turnstile
{
    public int Inside;
    public void Enter() { ... }
    public void Leave() { ... }
}
```
```cs tests
var t = new Turnstile();
t.Inside == 0
t.Enter();
t.Enter();
t.Leave();
t.Inside == 1
t.Leave();
t.Leave();
t.Inside == 0
var other = new Turnstile();
other.Enter();
t.Inside == 0
```

### Question
Which value must each object remember, and with what does it start? What has to be asked before somebody leaves?

### Logic
1. One field that starts at 0.
2. `enter` adds 1.
3. `leave` takes 1 away, but only if the number is above 0.

### Code
```cpp
class Turnstile {
public:
    int inside = 0;

    void enter() { ++inside; }

    void leave() {
        if (inside > 0) --inside;
    }
};
```
```cs
public class Turnstile
{
    public int Inside = 0;

    public void Enter() { Inside++; }

    public void Leave()
    {
        if (Inside > 0) Inside--;
    }
}
```
In C++ a field of a number type without `= 0` holds garbage. In C# it starts at 0 by itself, but writing it down helps the reader.

## How many objects are there
easy | 4 | references, copies
kind: trace
part: The big difference: copy or same object

What does this C# program print?

```cs trace
var a = new Position();
var b = a;
var c = new Position();
b.Quantity = 5;
c.Quantity = 7;
a = c;
a.Quantity = 8;
Console.WriteLine($"{a.Quantity} {b.Quantity} {c.Quantity}");

class Position
{
    public int Quantity;
}
```
```out
8 5 8
```

### Question
Count how often `new` appears. Then draw arrows from a, b and c to the objects.

### Logic
1. There are two objects. At first a and b point at the first one, c at the second one.
2. b.Quantity = 5 changes the first object.
3. `a = c` moves the arrow of a to the second object. Then it gets 8.

### Code
The first object is now only reachable through b. If b moved away too, nobody could reach it, and the garbage collector would clear it away.

## Same lines, two languages
easy | 4 | references, copies
kind: choice
part: The big difference: copy or same object

You have an order `a`. The next lines are `b = a` (with the right type in front) and then `b.quantity = 50`. What happens to `a`?

```choices
+ In C++ it stays as it was, in C# it changes as well | C++ copies the object, C# only copies the reference to it
- It changes in both languages | In C++ there are two separate objects after the copy
- It stays as it was in both languages | In C# both names mean the same object
- C# refuses to compile it, because the object has no copy method | The assignment is fine. It just does not copy the object
```

### Question
In each language, how many order objects exist after `b = a`?

### Logic
1. C++: the variable is the object. Two variables, two objects.
2. C#: the variable is a reference. Two references, one object.

### Code
This holds for a `class` in C#. A `struct` in C# behaves like C++. And in C++ you get the behaviour of C# with `Order& b = a;`.

## The method that changed nothing
easy | 5 | references, copies
kind: bug
part: The big difference: copy or same object

`give_bonus` should add 10 to the balance of the account. After the call nothing has changed. Click the line with the mistake, then repair it.

```cpp given
class Account {
public:
    double balance = 0;
};
```
```cpp buggy
void give_bonus(Account account) { //!bug
    account.balance += 10;
}
```
```cpp tests
Account a;
a.balance = 100;
give_bonus(a);
a.balance == 110
give_bonus(a);
a.balance == 120
```

### Question
Which account does the function change: yours, or one of its own?

### Logic
1. Without `&` the whole object is copied.
2. The bonus goes to the copy, and the copy is thrown away.
3. With `Account& account` the function works on your object.

### Code
```cpp
void give_bonus(Account& account) {
    account.balance += 10;
}
```
In C# the same method would work without any sign, because the reference is handed over. Better still: make it a method of the account, `a.give_bonus()`.

## A trade that knows its value
easy | 6 | class, methods
part: Which methods belong in a class

Write a class `Trade` with the fields `quantity` (negative for a sale) and `price`. `value()` gives quantity times price, `is_buy()` says whether the quantity is above 0, and `fee()` gives 0.1 percent of the value, but always as a positive number. In C# the fields are `Quantity` and `Price`, and the three answers are the properties `Value`, `IsBuy` and `Fee`.

```cpp given
#include <cmath>
```
```cpp head
class Trade {
public:
    int quantity;
    double price;
    double value() const;
    bool is_buy() const;
    double fee() const;
};
```
```cpp tests
Trade t;
t.quantity = 100;
t.price = 20;
t.value() == 2000
t.is_buy() == true
near(t.fee(), 2)
t.quantity = -50;
t.value() == -1000
t.is_buy() == false
near(t.fee(), 1)
```
```cs head
public class Trade
{
    public int Quantity;
    public decimal Price;
    public decimal Value => ...;
    public bool IsBuy => ...;
    public decimal Fee => ...;
}
```
```cs tests
var t = new Trade { Quantity = 100, Price = 20m };
t.Value == 2000m
t.IsBuy == true
t.Fee == 2m
t.Quantity = -50;
t.Value == -1000m
t.IsBuy == false
t.Fee == 1m
```

### Question
Which of these five things have to be stored, and which can be worked out?

### Logic
1. Stored: quantity and price.
2. The value is worked out from both, so it is always up to date.
3. The fee uses the absolute value: `std::abs` or `Math.Abs`.

### Code
```cpp
class Trade {
public:
    int quantity = 0;
    double price = 0;

    double value() const { return quantity * price; }
    bool is_buy() const { return quantity > 0; }
    double fee() const { return std::abs(value()) * 0.001; }
};
```
```cs
public class Trade
{
    public int Quantity;
    public decimal Price;

    public decimal Value => Quantity * Price;
    public bool IsBuy => Quantity > 0;
    public decimal Fee => Math.Abs(Value) * 0.001m;
}
```
`fee` calls `value`. Methods of the same object use each other without a dot in front.

## Highest price of the day
medium | 8 | class, state
part: One plan, many objects

Write a class `DayStats`. It gets prices one by one with `add(price)` and always knows `count()`, `high()`, `low()` and `average()`. Before the first price, all of them give 0. In C# the method is `Add`, and the answers are the properties `Count`, `High`, `Low` and `Average`.

```cpp head
class DayStats {
public:
    void add(double price);
    int count() const;
    double high() const;
    double low() const;
    double average() const;
};
```
```cpp tests
DayStats d;
d.average() == 0
d.high() == 0
d.add(10);
d.add(14);
d.add(9);
d.count() == 3
d.high() == 14
d.low() == 9
d.average() == 11
DayStats e;
e.add(-5);
e.high() == -5
```
```cs head
public class DayStats
{
    public int Count => ...;
    public decimal High => ...;
    public decimal Low => ...;
    public decimal Average => ...;
    public void Add(decimal price) { ... }
}
```
```cs tests
var d = new DayStats();
d.Average == 0m
d.High == 0m
d.Add(10m);
d.Add(14m);
d.Add(9m);
d.Count == 3
d.High == 14m
d.Low == 9m
d.Average == 11m
var e = new DayStats();
e.Add(-5m);
e.High == -5m
```

### Question
Do you have to keep all prices? Which four numbers are enough? What is special about the first price?

### Logic
1. Keep the count, the sum, the high and the low.
2. The first price is high and low at the same time. So if the count is 0, or the price is higher, it becomes the high.
3. The average is sum divided by count, and 0 when there is no price yet.

### Code
```cpp
class DayStats {
    int count_ = 0;
    double sum_ = 0, high_ = 0, low_ = 0;

public:
    void add(double price) {
        if (count_ == 0 || price > high_) high_ = price;
        if (count_ == 0 || price < low_) low_ = price;
        sum_ += price;
        ++count_;
    }

    int count() const { return count_; }
    double high() const { return high_; }
    double low() const { return low_; }
    double average() const { return count_ == 0 ? 0 : sum_ / count_; }
};
```
```cs
public class DayStats
{
    decimal sum;

    public int Count { get; private set; }
    public decimal High { get; private set; }
    public decimal Low { get; private set; }
    public decimal Average => Count == 0 ? 0 : sum / Count;

    public void Add(decimal price)
    {
        if (Count == 0 || price > High) High = price;
        if (Count == 0 || price < Low) Low = price;
        sum += price;
        Count++;
    }
}
```
You just used the loop "best so far" without a loop: the object remembers the state between the calls. That is what objects are good at. The fields are hidden here, and the next lessons explain why.

## Where does it belong
medium | 4 | design
kind: choice
part: Which methods belong in a class

You have the classes `Order` (price, quantity) and `Client` (name, list of orders). Where do you put the method that gives the total value of all open orders of a client?

```choices
+ In Client, and it asks each order for its value | The client has the list, and each order knows its own value
- In Order, because the values are there | A single order does not know the other ones
- In a class Helper that gets both | Then the data is in one place and the code in another, which is what we wanted to avoid
- Nowhere, the caller adds it up with a loop | Then the same loop stands in ten places after a year
```

### Question
Who has the list? And who knows price and quantity?

### Logic
1. The list belongs to the client, so the loop goes there.
2. Price times quantity belongs to the order.
3. Each class does the part for which it has the data.

### Code
The rule has a name: "tell, don't ask". Do not take the data out of an object to calculate somewhere else. Ask the object for the result.
