---
title: Keep the inside private
about: Hide the data, offer a few methods, and let the class guard its own rules
minutes: 25
---
An account must never go below zero. You write a method `withdraw` that checks this. But if the balance is public, anybody can write `a.balance = -500` and walk past your check. **Encapsulation** means: the data is locked in, and the only way to it leads through methods that keep the rules.

It is the first of the four big words of OOP. (The others are inheritance, polymorphism and abstraction. You will meet each of them in this course.)

## Private and public

```cpp run
#include <iostream>

class Account {
    double balance_ = 0;

public:
    void deposit(double amount) {
        if (amount > 0) balance_ += amount;
    }
    bool withdraw(double amount) {
        if (amount <= 0 || amount > balance_) return false;
        balance_ -= amount;
        return true;
    }
    double balance() const { return balance_; }
};

int main() {
    Account a;
    a.deposit(100);
    std::cout << a.withdraw(500) << " " << a.withdraw(30) << " " << a.balance() << "\n";
}
```
```out
0 1 70
```
```cs run same
var a = new Account();
a.Deposit(100);
Console.WriteLine($"{a.Withdraw(500)} {a.Withdraw(30)} {a.Balance}");

class Account
{
    public decimal Balance { get; private set; }

    public void Deposit(decimal amount)
    {
        if (amount > 0) Balance += amount;
    }

    public bool Withdraw(decimal amount)
    {
        if (amount <= 0 || amount > Balance) return false;
        Balance -= amount;
        return true;
    }
}
```
```out
False True 70
```

- `private` means: only methods of this class may use it. In both languages the members of a `class` are private if you say nothing.
- `public` means: everybody may use it.
- In C#, `{ get; private set; }` says: everybody may read it, only the class may change it.
- Many C++ programmers end private fields with `_`, so that you see at once what belongs to the object.

Whoever tries it anyway is stopped before the program even starts:

```cpp run fails
#include <iostream>

class Account {
    double balance_ = 0;
};

int main() {
    Account a;
    a.balance_ = -500;
}
```
```out
line 9: 'balance_' is a private member of 'Account'
```
```cs run fails same
var a = new Account();
a.balance = -500;

class Account
{
    decimal balance = 0;
}
```
```out
line 2: 'Account.balance' is inaccessible due to its protection level. (CS0122)
```

## A rule that always holds

Every good class has a sentence that is true at **any** time: "the balance is never negative", "the filled quantity is never above the ordered one". Such a sentence is called an **invariant**. The work is split like this:

1. The constructor makes the sentence true.
2. Each public method finds it true, and leaves it true.
3. Because the data is private, nobody else can break it.

So when you ever find a negative balance, you know that the mistake is inside this one class, and not somewhere in 100,000 lines. That is the real gain.

When you design a class, write down the sentence first. Then go through the methods and ask of each one: can it break the sentence?

## Getters and setters are not the goal

Many people make every field private and then write a `getX` and a `setX` for each. That is a public field with more typing. A `setBalance(-500)` breaks the rule just as well.

Offer **what the object can do**, not what it is made of:

| Weak | Better |
|---|---|
| `o.setFilled(o.getFilled() + 50)` | `o.fill(50)` |
| `o.setStatus("cancelled")` | `o.cancel()` |
| `if (a.getBalance() >= x) a.setBalance(a.getBalance() - x)` | `a.withdraw(x)` |

In the right column the class can check, count and refuse. In the left one it can do nothing.

A second gain: you can change the inside without anybody noticing. If `Account` stores a list of bookings tomorrow instead of a sum, `balance()` still gives the balance, and no other code has to change.

## Do not hand out the inside

There is a hole that is easy to miss. If a method gives out the private list itself, everybody can change it from outside:

```cpp run
#include <iostream>
#include <vector>

class Basket {
    std::vector<int> ids_;
public:
    void add(int id) { ids_.push_back(id); }
    std::vector<int>& leaky() { return ids_; }
    const std::vector<int>& ids() const { return ids_; }
};

int main() {
    Basket b;
    b.add(1);
    b.leaky().clear();
    std::cout << b.ids().size() << "\n";
}
```
```out
0
```
```cs run same
var b = new Basket();
b.Add(1);
b.Leaky.Clear();
Console.WriteLine(b.Ids.Count);

class Basket
{
    readonly List<int> ids = [];
    public void Add(int id) => ids.Add(id);
    public List<int> Leaky => ids;
    public IReadOnlyList<int> Ids => ids;
}
```
```out
0
```

- In C++, give out a `const` reference. It can be read, not changed. Or return a copy.
- In C#, give out an `IReadOnlyList`. Note that `readonly` on the field only means that no **other** list can be put there. The list itself can still change.

# Practice

## Who may do that
easy | 3 | private, public
kind: choice
part: Private and public

`Account` has a private field `balance_` and a public method `deposit`. Which lines are allowed? Pick every one that is right.

```choices
+ a.deposit(50); from main | A public method may be called by everybody
+ balance_ += amount; inside deposit | A method of the class may use its private fields
- a.balance_ = 50; from main | main is outside of the class
- double x = a.balance_; from main | Reading a private field is not allowed either
```

### Question
For each line, ask where it stands: inside a method of the class, or outside?

### Logic
1. Inside the class everything is allowed.
2. Outside only the public part exists.

### Code
A small surprise: a method of `Account` may also use the private fields of **another** account, for example in `transfer(Account& other)`. Private protects against other classes, not against other objects.

## An order that cannot be overfilled
easy | 8 | encapsulation, invariant
part: A rule that always holds

Write a class `Order`. It is made with a quantity above 0. `fill(n)` fills `n` more shares and gives `true`. If `n` is not above 0, or more than what is still open, nothing changes and it gives `false`. `open()` gives the shares that are still open, and `done()` says whether nothing is open. In C# these are the method `Fill` and the properties `Open` and `Done`.

```cpp head
class Order {
public:
    explicit Order(int quantity);
    bool fill(int n);
    int open() const;
    bool done() const;
};
```
```cpp tests
Order o(100);
o.fill(60) == true
o.open() == 40
o.fill(41) == false
o.open() == 40
o.fill(0) == false
o.fill(-5) == false
o.done() == false
o.fill(40) == true
o.done() == true
o.fill(1) == false
```
```cs head
public class Order
{
    public Order(int quantity) { ... }
    public bool Fill(int n) { ... }
    public int Open => ...;
    public bool Done => ...;
}
```
```cs tests
var o = new Order(100);
o.Fill(60) == true
o.Open == 40
o.Fill(41) == false
o.Open == 40
o.Fill(0) == false
o.Fill(-5) == false
o.Done == false
o.Fill(40) == true
o.Done == true
o.Fill(1) == false
```

### Question
What is the sentence that is always true for an order? Which number is enough to store?

### Logic
1. The sentence: the open quantity is between 0 and the ordered one.
2. Storing the open quantity is enough.
3. `fill` refuses everything that would break the sentence, before it changes anything.

### Code
```cpp
class Order {
    int open_;

public:
    explicit Order(int quantity) : open_(quantity) {}

    bool fill(int n) {
        if (n <= 0 || n > open_) return false;
        open_ -= n;
        return true;
    }

    int open() const { return open_; }
    bool done() const { return open_ == 0; }
};
```
```cs
public class Order
{
    public int Open { get; private set; }
    public bool Done => Open == 0;

    public Order(int quantity) => Open = quantity;

    public bool Fill(int n)
    {
        if (n <= 0 || n > Open) return false;
        Open -= n;
        return true;
    }
}
```
First check, then change. If you change first and check afterwards, you need a way back.

## Find the way around the rule
easy | 4 | invariant
kind: choice
part: A rule that always holds

The sentence of a class `Range` is "low is never above high". It has these public methods. Which one can break the sentence?

```choices
+ void set_low(int v) { low_ = v; } | set_low(100) on the range 3 to 10 gives low = 100
- int width() const { return high_ - low_; } | It only reads
- void widen(int n) { if (n > 0) high_ += n; } | high only gets larger, so it stays above low
- void move(int n) { low_ += n; high_ += n; } | Both move by the same amount, so the order stays
```

### Question
Take the range 3 to 10 and try to break the sentence with each method.

### Logic
1. Methods that only read are harmless.
2. Methods that move both ends in the same way are harmless as well.
3. A method that sets one end freely can put it past the other one.

### Code
You could let `set_low` refuse such values. Better is a method that sets both ends together, because then the two always fit.

## Say what it does
easy | 5 | getters, setters
kind: match
part: Getters and setters are not the goal
labels: keep | replace

Should this method of the class `Order` stay as it is, or be replaced by something better?

```pairs
void cancel() => keep | It says what happens, and the class can refuse it for a finished order
void setStatus(string status) => replace | Any text gets in, and a finished order can become open again
int open() const => keep | A question that somebody really asks
void setFilled(int filled) => replace | It walks past every check. fill(n) is the better method
double value() const => keep | It answers a question and hides how the value is worked out
vector<Fill>& getFills() => replace | Everybody could delete fills from outside
```

### Question
Can the class still guard its rule when this method is called?

### Logic
1. Questions that only read are fine.
2. Actions with a clear meaning are fine, because the class can check them.
3. Setters for single fields, and doors to private lists, are not.

### Code
Getters are not forbidden. A getter that nobody asks for is only noise.

## Three states of an order
medium | 9 | encapsulation, state
part: Getters and setters are not the goal

Write a class `Ticket` with a state: it is `"new"` when it is made, `send()` makes it `"sent"`, `fill()` makes it `"filled"`, and `cancel()` makes it `"cancelled"`. Only a new ticket can be sent, only a sent one can be filled, and a new or a sent one can be cancelled. Each of the three methods gives `true` if it worked, otherwise nothing changes and it gives `false`. `status()` gives the text. In C# the names are `Send`, `Fill`, `Cancel` and the property `Status`.

```cpp given
#include <string>
```
```cpp head
class Ticket {
public:
    bool send();
    bool fill();
    bool cancel();
    std::string status() const;
};
```
```cpp tests
Ticket t;
t.status() == "new"
t.fill() == false
t.send() == true
t.send() == false
t.status() == "sent"
t.fill() == true
t.cancel() == false
t.status() == "filled"
Ticket u;
u.cancel() == true
u.send() == false
u.status() == "cancelled"
```
```cs head
public class Ticket
{
    public string Status { get; private set; }
    public bool Send() { ... }
    public bool Fill() { ... }
    public bool Cancel() { ... }
}
```
```cs tests
var t = new Ticket();
t.Status == "new"
t.Fill() == false
t.Send() == true
t.Send() == false
t.Status == "sent"
t.Fill() == true
t.Cancel() == false
t.Status == "filled"
var u = new Ticket();
u.Cancel() == true
u.Send() == false
u.Status == "cancelled"
```

### Question
Draw the four states as circles and the allowed steps as arrows. What does each method have to check?

### Logic
1. `send`: only from "new".
2. `fill`: only from "sent".
3. `cancel`: from "new" or "sent".
4. If the state does not fit, return false and change nothing.

### Code
```cpp
class Ticket {
    std::string status_ = "new";

public:
    bool send() {
        if (status_ != "new") return false;
        status_ = "sent";
        return true;
    }

    bool fill() {
        if (status_ != "sent") return false;
        status_ = "filled";
        return true;
    }

    bool cancel() {
        if (status_ != "new" && status_ != "sent") return false;
        status_ = "cancelled";
        return true;
    }

    std::string status() const { return status_; }
};
```
```cs
public class Ticket
{
    public string Status { get; private set; } = "new";

    bool Go(string to, params string[] from)
    {
        if (!from.Contains(Status)) return false;
        Status = to;
        return true;
    }

    public bool Send() => Go("sent", "new");
    public bool Fill() => Go("filled", "sent");
    public bool Cancel() => Go("cancelled", "new", "sent");
}
```
The C# version puts the check into one private method. In real code the states would be an `enum`, so that a typing mistake does not compile.

## The list that leaked
medium | 5 | encapsulation, references
kind: bug
part: Do not hand out the inside

A basket keeps its total up to date in `Add`. But the caller could empty the list behind its back. Click the line with the mistake, then repair the class so that `Prices` gives a **copy** as a `List<decimal>`.

```cs buggy
public class Basket
{
    readonly List<decimal> prices = [];
    public decimal Total { get; private set; }

    public void Add(decimal price)
    {
        prices.Add(price);
        Total += price;
    }

    public List<decimal> Prices => prices; //!bug
}
```
```cs tests
var b = new Basket();
b.Add(10m);
b.Add(5m);
b.Prices.Clear();
b.Prices.Count == 2
b.Total == 15m
b.Prices[1] == 5m
```

### Question
Which object does the caller get: a list of its own, or the one inside the basket?

### Logic
1. A list is an object of a class, so only the reference is handed out.
2. The caller can then clear the list, and the total does not notice.
3. Hand out a copy: `[.. prices]` or `prices.ToList()`.

### Code
```cs
public class Basket
{
    readonly List<decimal> prices = [];
    public decimal Total { get; private set; }

    public void Add(decimal price)
    {
        prices.Add(price);
        Total += price;
    }

    public List<decimal> Prices => [.. prices];
}
```
A copy costs time for long lists. `IReadOnlyList<decimal>` costs nothing and is mostly the better choice. The copy has one advantage: it does not change while the caller goes through it.

## What the caller can change
medium | 5 | const, references
kind: trace
part: Do not hand out the inside

What does this print?

```cpp trace
#include <iostream>
#include <vector>

class Book {
    std::vector<int> v_ = {1, 2, 3};
public:
    std::vector<int> copy() const { return v_; }
    std::vector<int>& door() { return v_; }
    int size() const { return v_.size(); }
};

int main() {
    Book b;
    auto a = b.copy();
    a.push_back(4);
    std::cout << b.size() << " ";
    auto c = b.door();
    c.push_back(4);
    std::cout << b.size() << " ";
    auto& d = b.door();
    d.push_back(4);
    std::cout << b.size() << "\n";
}
```
```out
3 3 4
```

### Question
Which of a, c and d is the list inside the book, and which are copies?

### Logic
1. `a` is a copy, because the method returns a value.
2. `c` is a copy too. The method gives a reference, but `auto` without `&` copies it into a new variable.
3. `d` is a real second name for the inner list.

### Code
Only the last one changes the book. But that is luck of the caller: the class has opened the door, and should not have.

## A list of the last prices
medium | 9 | encapsulation, vectors
part: Private and public

Write a class `Recent` that keeps the last `n` prices. `add(price)` puts one in, and if there are more than `n`, the oldest one is dropped. `average()` gives the average of those that are kept, and 0 when there are none. `count()` gives their number. `n` is given to the constructor and is above 0. In C#: `Add`, and the properties `Average` and `Count`.

```cpp given
#include <deque>
```
```cpp head
class Recent {
public:
    explicit Recent(int n);
    void add(double price);
    double average() const;
    int count() const;
};
```
```cpp tests
Recent r(3);
r.average() == 0
r.add(1);
r.add(2);
r.average() == 1.5
r.add(3);
r.add(7);
r.count() == 3
r.average() == 4
r.add(2);
r.average() == 4
Recent one(1);
one.add(5);
one.add(9);
one.average() == 9
```
```cs head
public class Recent
{
    public Recent(int n) { ... }
    public void Add(decimal price) { ... }
    public decimal Average => ...;
    public int Count => ...;
}
```
```cs tests
var r = new Recent(3);
r.Average == 0m
r.Add(1m);
r.Add(2m);
r.Average == 1.5m
r.Add(3m);
r.Add(7m);
r.Count == 3
r.Average == 4m
r.Add(2m);
r.Average == 4m
var one = new Recent(1);
one.Add(5m);
one.Add(9m);
one.Average == 9m
```

### Question
What comes in at one end and leaves at the other? Can you keep the sum up to date without adding everything up again?

### Logic
1. A queue fits: new ones go to the back, the oldest one is at the front.
2. Keep the sum: plus the new price, minus the one that leaves.
3. The sentence of the class: the sum is always the sum of the kept prices, and there are never more than n.

### Code
```cpp
class Recent {
    std::deque<double> kept_;
    double sum_ = 0;
    int n_;

public:
    explicit Recent(int n) : n_(n) {}

    void add(double price) {
        kept_.push_back(price);
        sum_ += price;
        if (count() > n_) {
            sum_ -= kept_.front();
            kept_.pop_front();
        }
    }

    double average() const { return kept_.empty() ? 0 : sum_ / kept_.size(); }
    int count() const { return kept_.size(); }
};
```
```cs
public class Recent
{
    readonly Queue<decimal> kept = new();
    readonly int n;
    decimal sum;

    public Recent(int n) => this.n = n;

    public void Add(decimal price)
    {
        kept.Enqueue(price);
        sum += price;
        if (kept.Count > n) sum -= kept.Dequeue();
    }

    public decimal Average => kept.Count == 0 ? 0 : sum / kept.Count;
    public int Count => kept.Count;
}
```
This is a moving average, and a very common interview task. From outside nobody sees the queue. You could replace it by a ring buffer without changing one line of the code that uses the class.
