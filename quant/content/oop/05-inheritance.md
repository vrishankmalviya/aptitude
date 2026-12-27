---
title: Inheritance
about: Let a class take over everything from another one, add its own part, and know when not to
minutes: 30
---
Three kinds of orders: market, limit, stop. All have a symbol and a quantity, all can be cancelled. You could write the same fields three times. With **inheritance** you write them once, in a common class, and the three others take them over.

This lesson shows how it works. The next one shows what it is really good for. And the last part here is as important as the rest: when to leave it alone.

| Word | In plain words |
|---|---|
| base class | The common class that others build on. Also called parent |
| derived class | The class that takes everything over and adds to it. Also called child |
| protected | Private for the world, but open for derived classes |

## Take over and add

```cpp run
#include <iostream>
#include <string>

class Order {
public:
    std::string symbol;
    int quantity;
    bool open = true;

    Order(std::string s, int q) : symbol(s), quantity(q) {}
    void cancel() { open = false; }
};

class LimitOrder : public Order {
public:
    double limit;

    LimitOrder(std::string s, int q, double l) : Order(s, q), limit(l) {}
    double most() const { return quantity * limit; }
};

int main() {
    LimitOrder o("AAPL", 100, 190);
    std::cout << o.symbol << " " << o.most() << "\n";
    o.cancel();
    std::cout << (o.open ? "open" : "cancelled") << "\n";
}
```
```out
AAPL 19000
cancelled
```
```cs run same
var o = new LimitOrder("AAPL", 100, 190);
Console.WriteLine($"{o.Symbol} {o.Most}");
o.Cancel();
Console.WriteLine(o.Open ? "open" : "cancelled");

class Order
{
    public string Symbol;
    public int Quantity;
    public bool Open = true;

    public Order(string symbol, int quantity)
    {
        Symbol = symbol;
        Quantity = quantity;
    }

    public void Cancel() => Open = false;
}

class LimitOrder : Order
{
    public decimal Limit;

    public LimitOrder(string symbol, int quantity, decimal limit) : base(symbol, quantity)
    {
        Limit = limit;
    }

    public decimal Most => Quantity * Limit;
}
```
```out
AAPL 19000
cancelled
```
```py run same
class Order:
    def __init__(self, symbol, quantity):
        self.symbol = symbol
        self.quantity = quantity
        self.open = True

    def cancel(self):
        self.open = False

class LimitOrder(Order):
    def __init__(self, symbol, quantity, limit):
        super().__init__(symbol, quantity)
        self.limit = limit

    @property
    def most(self):
        return self.quantity * self.limit

o = LimitOrder("AAPL", 100, 190)
print(o.symbol, o.most)
o.cancel()
print("open" if o.open else "cancelled")
```
```out
AAPL 19000
cancelled
```

- `class LimitOrder : public Order` means: a limit order **is an** order, with everything that belongs to it. In C# you leave out the word `public`. In Python the base class stands in brackets: `class LimitOrder(Order)`.
- `LimitOrder` has `symbol`, `quantity`, `open` and `cancel()` without writing them.
- Its constructor first builds the part that belongs to `Order`: `: Order(s, q)` in C++, `: base(symbol, quantity)` in C#, `super().__init__(symbol, quantity)` in Python.

In C++, do not forget the word `public` after the colon. Without it, the inheritance of a `class` is private, and nobody outside can use the taken-over parts.

## First the base, then the rest

An object of a derived class contains a complete base object. It is built from the inside out, and destroyed in the opposite order:

```cpp run
#include <iostream>

class Base {
public:
    Base() { std::cout << "Base in, "; }
    ~Base() { std::cout << "Base out\n"; }
};

class Derived : public Base {
public:
    Derived() { std::cout << "Derived in\n"; }
    ~Derived() { std::cout << "Derived out, "; }
};

int main() {
    Derived d;
}
```
```out
Base in, Derived in
Derived out, Base out
```
```cs run same
var d = new Derived();

class Base
{
    public Base() => Console.Write("Base in, ");
}

class Derived : Base
{
    public Derived() => Console.WriteLine("Derived in");
}
```
```out
Base in, Derived in
```
```py run same
class Base:
    def __init__(self):
        print("Base in", end=", ")

class Derived(Base):
    def __init__(self):
        super().__init__()
        print("Derived in")

d = Derived()
```
```out
Base in, Derived in
```

That makes sense: the constructor of `Derived` may already use the fields of `Base`, so they have to be ready. And the destructor of `Derived` may still use them, so they go last. C# and Python have no destructors at a fixed moment, so you see only the first half there.

## What the child may see

| In the base class | The derived class itself | Everybody else |
|---|---|---|
| `public` | yes | yes |
| `protected` | yes | no |
| `private` | **no** | no |

Private fields are there, each derived object contains them, but the derived class cannot touch them. It has to use the methods of the base class like everybody else.

`protected` sounds handy. But a protected field can be changed by every derived class, also by one that somebody writes next year. The rule of the base class is then no longer safe. So: **fields private, and at most a protected method.** Python has no `protected`. A name with one underscore is used for both: outsiders keep away, and a derived class may use it with care.

## Is it really one

Inheritance is right only if this sentence is true: "A `LimitOrder` **is an** `Order`, and can be used **wherever** an `Order` is expected, without anybody being surprised."

- A limit order is an order. Right.
- A car has an engine. A car is not an engine. So the engine is a field: composition.
- A stack is not a list. A list lets you insert in the middle, and a stack must not allow that. If `Stack` inherited from `List`, everybody could break its rule.

Beginners use inheritance to save typing. The price comes later: the derived class depends on every detail of the base class, and nobody dares to change it any more. **Take composition by default, and inheritance when "is a" is really true and you want to treat different kinds in the same way.** The question "Why prefer composition over inheritance?" comes up in nearly every OOP interview.

## In Python: super and several parents

**Nobody builds the base part for you.** If a derived class has its own `__init__`, the one of the base class does not run unless you call it. Forget `super().__init__(...)`, and the fields of the base class do not exist. The error comes later and elsewhere: "object has no attribute 'symbol'". If the derived class has no `__init__` at all, the one of the base class is used, and all is well.

**A class may have several parents.** Python then needs an order in which it looks for a method. You can ask for it:

```py run
class Base:
    def note(self):
        return "base"

class Logged(Base):
    def note(self):
        return "logged, " + super().note()

class Checked(Base):
    def note(self):
        return "checked, " + super().note()

class Sender(Logged, Checked):
    pass

print(Sender().note())
print([c.__name__ for c in Sender.__mro__])
```
```out
logged, checked, base
['Sender', 'Logged', 'Checked', 'Base', 'object']
```

The list is the **method resolution order**, MRO for short: first the class itself, then its parents from left to right, and a shared base class comes after all classes that build on it. `super()` does not mean "my parent". It means "the next one in this list". That is why `Logged` calls `Checked` here, although the two know nothing of each other.

A small class that adds one ability, such as `Logged`, is called a **mixin**. More than one or two of them, and nobody can say any more what a call does. Composition is the better choice then.

# Practice

## Who has what
easy | 4 | inheritance
kind: choice
part: Take over and add

`class Bond : public Asset` adds the field `rate`. `Asset` has the field `name` and the method `value()`. Which statements are true? Pick every one.

```choices
+ A Bond object has a name and a rate | It contains everything of Asset plus its own part
+ value() can be called on a Bond | Public methods are taken over
- An Asset object has a rate | Inheritance goes in one direction only
- Bond has to write value() again before anybody can call it | It is there without a word
```

### Question
Draw a Bond as a box that contains an Asset box. What lies in the outer part?

### Logic
1. A derived object contains the whole base object.
2. The base class knows nothing of the classes that build on it.

### Code
A derived class can only add, never remove. If something of the base class does not fit, inheritance is the wrong tool.

## In and out
easy | 4 | constructor order
kind: trace
part: First the base, then the rest

What does this print?

```cpp trace
#include <iostream>

class A {
public:
    A() { std::cout << "a"; }
    ~A() { std::cout << "x"; }
};
class B : public A {
public:
    B() { std::cout << "b"; }
    ~B() { std::cout << "y"; }
};
class C : public B {
public:
    C() { std::cout << "c"; }
    ~C() { std::cout << "z"; }
};

int main() {
    { C c; }
    std::cout << " ";
    { B b; }
    std::cout << "\n";
}
```
```out
abczyx abyx
```

### Question
Which part of a C object is the innermost one? In which order are the shells put around it?

### Logic
1. C contains B, and B contains A. So a, b, c.
2. The destructors run in the opposite order: z, y, x.
3. For B alone: a, b, then y, x.

### Code
Interviewers love this question, mostly with a member object inside as well. Members of a class are built after the base part and before the body of the constructor.

## Members come in between
medium | 5 | constructor order
kind: trace
part: First the base, then the rest

What does this print?

```cpp trace
#include <iostream>

struct Log {
    explicit Log(const char* s) { std::cout << s << " "; }
};

class Base {
    Log l{"base-member"};
public:
    Base() { std::cout << "base "; }
};

class Desk : public Base {
    Log l{"desk-member"};
public:
    Desk() { std::cout << "desk "; }
};

int main() {
    Desk d;
    std::cout << "\n";
}
```
```out
base-member base desk-member desk
```

### Question
A constructor body may use the members. So when must they be ready?

### Logic
1. First the whole base part: its members, then its body.
2. Then the members of the derived class.
3. The body of the derived constructor comes last.

### Code
The rule in one line: base, members, body, and in each class the same.

## A savings account
easy | 8 | inheritance, constructor
part: Take over and add

`Account` is given. Write a class `Savings` that builds on it. Its constructor takes the start balance and a yearly rate in percent. `add_year()` adds the interest for one year to the balance. Use only what `Account` offers. In C# the method is `AddYear`.

```cpp given
class Account {
    double balance_;
public:
    explicit Account(double balance) : balance_(balance) {}
    double balance() const { return balance_; }
    void deposit(double amount) { if (amount > 0) balance_ += amount; }
};
```
```cpp head
class Savings : public Account {
public:
    Savings(double balance, double rate);
    void add_year();
};
```
```cpp tests
Savings s(1000, 5);
s.balance() == 1000
s.add_year();
near(s.balance(), 1050)
s.deposit(50);
s.add_year();
near(s.balance(), 1155)
Savings none(0, 5);
none.add_year();
none.balance() == 0
```
```cs given
public class Account
{
    public decimal Balance { get; private set; }
    public Account(decimal balance) => Balance = balance;
    public void Deposit(decimal amount) { if (amount > 0) Balance += amount; }
}
```
```cs head
public class Savings : Account
{
    public Savings(decimal balance, decimal rate) { ... }
    public void AddYear() { ... }
}
```
```cs tests
var s = new Savings(1000m, 5m);
s.Balance == 1000m
s.AddYear();
s.Balance == 1050m
s.Deposit(50m);
s.AddYear();
s.Balance == 1155m
var none = new Savings(0m, 5m);
none.AddYear();
none.Balance == 0m
```

```py given
class Account:
    def __init__(self, balance):
        self.__balance = balance

    def balance(self):
        return self.__balance

    def deposit(self, amount):
        if amount > 0:
            self.__balance += amount
```

```py head
class Savings(Account):
    def __init__(self, balance, rate): ...
    def add_year(self): ...
```

```py tests
s = Savings(1000, 5)
s.balance() == 1000
s.add_year()
near(s.balance(), 1050)
s.deposit(50)
s.add_year()
near(s.balance(), 1155)
none = Savings(0, 5)
none.add_year()
none.balance() == 0
```

### Question
The balance is private in `Account`. Which two public methods let you read it and raise it?

### Logic
1. The constructor hands the balance on to `Account` and keeps the rate.
2. `add_year` works out balance times rate divided by 100 and calls `deposit` with it.

### Code
```cpp
class Savings : public Account {
    double rate_;

public:
    Savings(double balance, double rate) : Account(balance), rate_(rate) {}
    void add_year() { deposit(balance() * rate_ / 100); }
};
```
```cs
public class Savings : Account
{
    readonly decimal rate;

    public Savings(decimal balance, decimal rate) : base(balance) => this.rate = rate;

    public void AddYear() => Deposit(Balance * rate / 100);
}
```
```py
class Savings(Account):
    def __init__(self, balance, rate):
        super().__init__(balance)
        self._rate = rate

    def add_year(self):
        self.deposit(self.balance() * self._rate / 100)
```
Because `Savings` goes through `deposit`, every check in there applies to the interest as well.

## May the child touch it
easy | 4 | private, protected
kind: match
part: What the child may see
labels: allowed | not allowed

`Base` has a private field `a`, a protected method `b()` and a public method `c()`. `Child` builds on `Base`.

```pairs
A method of Child reads a => not allowed | Private is private, for children as well
A method of Child calls b() => allowed | That is what protected is for
main calls b() on a Child object => not allowed | From outside, protected is as closed as private
main calls c() on a Child object => allowed | Public methods are taken over as public ones
A method of Base reads a of a Child object => allowed | Inside Base, and every Child contains a Base
```

### Question
For each line: in which class does the code stand?

### Logic
1. Code in Base: everything is open.
2. Code in Child: public and protected.
3. Code outside: only public.

### Code
C# has one more word, `internal`: open for everything in the same project.

## The rule that a child broke
medium | 6 | protected, invariant
kind: bug
part: What the child may see

An account must never go below zero. `Premium` breaks this rule, because it reaches for the protected field. Click the line with the mistake in `Premium`, then repair it so that the fee is only taken if there is enough money.

```cs buggy
public class Account
{
    protected decimal balance;
    public Account(decimal balance) => this.balance = balance;
    public decimal Balance => balance;

    public bool Withdraw(decimal amount)
    {
        if (amount > balance) return false;
        balance -= amount;
        return true;
    }
}

public class Premium : Account
{
    public Premium(decimal balance) : base(balance) { }

    public void TakeFee()
    {
        balance -= 10; //!bug
    }
}
```
```cs tests
var p = new Premium(15m);
p.TakeFee();
p.Balance == 5m
p.TakeFee();
p.Balance == 5m
```

### Question
Which method of the base class already knows the rule?

### Logic
1. The line changes the field directly and walks past the check.
2. `Withdraw(10)` does the same with the check.
3. After that, the field can be private again.

### Code
```cs
public class Account
{
    decimal balance;
    public Account(decimal balance) => this.balance = balance;
    public decimal Balance => balance;

    public bool Withdraw(decimal amount)
    {
        if (amount > balance) return false;
        balance -= amount;
        return true;
    }
}

public class Premium : Account
{
    public Premium(decimal balance) : base(balance) { }

    public void TakeFee() => Withdraw(10);
}
```
With a private field the compiler would have refused the mistake. This is why fields should not be protected.

## Is a, or has a
easy | 4 | design, composition
kind: match
part: Is it really one
labels: inheritance | composition

Which connection fits?

```pairs
A stop order and an order => inheritance | It is an order, and can be used wherever one is expected
A trading desk and its traders => composition | A desk is not a trader, it has some
A portfolio and the list that stores its positions => composition | Otherwise everybody could sort and clear the portfolio like a list
A share and a bond, seen from an asset => inheritance | Both are assets, and a report wants to treat them alike
An order and its price => composition | An order has a price
A square and a rectangle whose sides can be set one by one => composition | A square cannot keep the promise that the sides change independently
```

### Question
Say the sentence "a ... is a ..., and can be used wherever one is expected". Is it true without an "except"?

### Logic
1. If "has a" sounds right, it is a field.
2. If "is a" sounds right, look for exceptions. One exception is enough against it.

### Code
Square and rectangle is the classic trap. In mathematics a square is a rectangle. In a program it is not, as soon as you can change width and height separately.

## A stack without a back door
medium | 8 | composition, design
part: Is it really one

Somebody wrote `class PlateStack : public std::vector<int>`, and now everybody can insert in the middle. Write `PlateStack` with composition instead. It has `push(x)`, `pop()` which removes the top one and gives it back, `size()`, and `highest()`, the largest value that is in it now. `pop` and `highest` on an empty stack throw an exception (`std::logic_error`, `InvalidOperationException`, `IndexError`). In C#: `Push`, `Pop`, `Size`, `Highest`.

```cpp given
#include <algorithm>
#include <stdexcept>
#include <vector>
```
```cpp head
class PlateStack {
public:
    void push(int x);
    int pop();
    int size() const;
    int highest() const;
};
```
```cpp tests
PlateStack s;
s.push(3);
s.push(9);
s.push(5);
s.highest() == 9
s.pop() == 5
s.pop() == 9
s.highest() == 3
s.size() == 1
s.pop() == 3
throws<std::logic_error>([&] { s.pop(); })
throws<std::logic_error>([&] { s.highest(); })
std::is_convertible_v<PlateStack, std::vector<int>> == false
```
```cs head
public class PlateStack
{
    public void Push(int x) { ... }
    public int Pop() { ... }
    public int Size => ...;
    public int Highest => ...;
}
```
```cs tests
var s = new PlateStack();
s.Push(3);
s.Push(9);
s.Push(5);
s.Highest == 9
s.Pop() == 5
s.Pop() == 9
s.Highest == 3
s.Size == 1
s.Pop() == 3
Throws<InvalidOperationException>(() => s.Pop())
Throws<InvalidOperationException>(() => { var x = s.Highest; })
typeof(PlateStack).BaseType == typeof(object)
```

```py head
class PlateStack:
    def push(self, x): ...
    def pop(self): ...
    def size(self): ...
    def highest(self): ...
```

```py tests
s = PlateStack()
s.push(3)
s.push(9)
s.push(5)
s.highest() == 9
s.pop() == 5
s.pop() == 9
s.highest() == 3
s.size() == 1
s.pop() == 3
raises(IndexError, s.pop)
raises(IndexError, s.highest)
isinstance(s, list) == False
```

### Question
Where does the list go, if not into the head of the class? Which methods do you have to offer yourself?

### Logic
1. The list is a private field.
2. Each method checks whether there is something, then uses the list.
3. In C++, read the last element before you remove it, because `pop_back` gives nothing back.

### Code
```cpp
class PlateStack {
    std::vector<int> v_;

    void need_one() const {
        if (v_.empty()) throw std::logic_error("the stack is empty");
    }

public:
    void push(int x) { v_.push_back(x); }

    int pop() {
        need_one();
        int top = v_.back();
        v_.pop_back();
        return top;
    }

    int size() const { return v_.size(); }

    int highest() const {
        need_one();
        return *std::max_element(v_.begin(), v_.end());
    }
};
```
```cs
public class PlateStack
{
    readonly List<int> v = [];

    public int Size => v.Count;

    public void Push(int x) => v.Add(x);

    public int Pop()
    {
        if (v.Count == 0) throw new InvalidOperationException("the stack is empty");
        int top = v[^1];
        v.RemoveAt(v.Count - 1);
        return top;
    }

    public int Highest => v.Count > 0 ? v.Max() : throw new InvalidOperationException("the stack is empty");
}
```
```py
class PlateStack:
    def __init__(self):
        self._plates = []

    def push(self, x):
        self._plates.append(x)

    def pop(self):
        if not self._plates:
            raise IndexError("the stack is empty")
        return self._plates.pop()

    def size(self):
        return len(self._plates)

    def highest(self):
        if not self._plates:
            raise IndexError("the stack is empty")
        return max(self._plates)
```
You had to write four methods yourself. In return, nobody can do anything else with it. `highest` walks through everything here. Can you make it a single step? Store the highest value so far next to each plate.

## The symbol that is missing
easy | 5 | super, python
kind: bug
part: In Python: super and several parents

`StopOrder("AAPL", 10, 95).describe()` stops with "object has no attribute 'symbol'". Click the line with the mistake, then repair the class.

```py buggy
class Order:
    def __init__(self, symbol, quantity):
        self.symbol = symbol
        self.quantity = quantity

    def describe(self):
        return f"{self.quantity} {self.symbol}"

class StopOrder(Order):
    def __init__(self, symbol, quantity, stop): #!bug
        self.stop = stop

    def describe(self):
        return f"{super().describe()} stop {self.stop}"
```
```py tests
o = StopOrder("AAPL", 10, 95)
o.describe() == "10 AAPL stop 95"
o.quantity == 10
Order("X", 1).describe() == "1 X"
```

### Question
Which line gives `symbol` its value, and does it run for a stop order?

### Logic
1. `StopOrder` has an `__init__` of its own, so the one of `Order` is replaced.
2. Nobody fills symbol and quantity.
3. The first line of the new `__init__` should be `super().__init__(symbol, quantity)`.

### Code
```py
class Order:
    def __init__(self, symbol, quantity):
        self.symbol = symbol
        self.quantity = quantity

    def describe(self):
        return f"{self.quantity} {self.symbol}"

class StopOrder(Order):
    def __init__(self, symbol, quantity, stop):
        super().__init__(symbol, quantity)
        self.stop = stop

    def describe(self):
        return f"{super().describe()} stop {self.stop}"
```
C++ and C# would call the base constructor by themselves, or refuse to compile. Python trusts you to do it.

## Who is next
medium | 5 | super, python
kind: trace
part: In Python: super and several parents

What does this print?

```py trace
class A:
    def go(self):
        return "A"

class B(A):
    def go(self):
        return "B" + super().go()

class C(A):
    def go(self):
        return "C" + super().go()

class D(B, C):
    def go(self):
        return "D" + super().go()

print(D().go(), B().go())
```
```out
DBCA BA
```

### Question
Write down the order for D: the class itself, the parents from left to right, the shared base last.

### Logic
1. For a D object the order is D, B, C, A.
2. `super()` in B means the next one in this list, and that is C.
3. For a plain B object the list is B, A.

### Code
The same line in B calls C once and A the other time. It depends on the object, not on the place where the line stands. This picture has the name "diamond", and it is asked in C++ too.
