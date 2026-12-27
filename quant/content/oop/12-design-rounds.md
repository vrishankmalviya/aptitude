---
title: Design rounds
about: Three complete design tasks, worked through the way an interviewer wants to see it
minutes: 40
---
"Design a parking garage." You get 40 minutes, an empty page and a friendly face. The task is vague on purpose. What counts is not a perfect result but your way there: do you ask, do you start small, does the code still hold when a wish is added?

This lesson gives you a fixed way of working, shows it once, and then you build three systems step by step.

## A plan for forty minutes

| Minutes | What you do |
|---|---|
| 0 to 5 | **Ask.** What must it do, what not? How many? What happens in the rare cases? |
| 5 to 10 | **Nouns and verbs.** Name three to five classes and say what each is responsible for |
| 10 to 15 | **The promises.** Write the public methods, without any body |
| 15 to 35 | **Code** the most important path first, and keep it running |
| 35 to 40 | **Test and talk.** One normal case, two edge cases. What would you do next? |

Good questions to begin with, for almost any task:

- What is the **most important** thing it has to do?
- Can two people do this at the same time?
- How large does it get: hundreds or millions?
- What should happen when it is full, unknown or invalid?

Say aloud what you leave out: "I leave payment out for now, and I would add it here." That shows that you have seen it.

## An example: the garage

Say the interviewer answers: "Cars and motorbikes, a few hundred places, a ticket when you enter, a price by the hour when you leave."

- **Nouns**: garage, place, vehicle, ticket, price. The price is a rule that may change, so it becomes a strategy.
- **Always true**: a place holds at most one vehicle. A ticket is valid once.
- **Methods**: `enter(kind)` gives a ticket or nothing. `leave(ticket)` gives the price.

```cpp run
#include <iostream>
#include <map>
#include <optional>
#include <string>

struct Ticket { int id; std::string kind; int hour; };

class Garage {
    std::map<std::string, int> free_;
    std::map<int, Ticket> inside_;
    int next_ = 1;
public:
    explicit Garage(std::map<std::string, int> places) : free_(places) {}

    std::optional<Ticket> enter(const std::string& kind, int hour) {
        auto f = free_.find(kind);
        if (f == free_.end() || f->second == 0) return std::nullopt;
        --f->second;
        Ticket t{next_++, kind, hour};
        inside_[t.id] = t;
        return t;
    }
    std::optional<int> leave(int id, int hour) {
        auto t = inside_.find(id);
        if (t == inside_.end()) return std::nullopt;
        int hours = std::max(1, hour - t->second.hour);
        ++free_[t->second.kind];
        inside_.erase(t);
        return hours * 3;
    }
};

int main() {
    Garage g({{"car", 1}, {"bike", 5}});
    auto t = g.enter("car", 9);
    std::cout << "ticket " << t->id << ", second car: " << (g.enter("car", 10) ? "in" : "full") << "\n";
    std::cout << "price " << *g.leave(t->id, 12) << ", again: " << (g.leave(t->id, 13) ? "paid" : "refused") << "\n";
}
```
```out
ticket 1, second car: full
price 9, again: refused
```
```cs run same
var g = new Garage(new() { ["car"] = 1, ["bike"] = 5 });
var t = g.Enter("car", 9)!;
Console.WriteLine($"ticket {t.Id}, second car: {(g.Enter("car", 10) == null ? "full" : "in")}");
Console.WriteLine($"price {g.Leave(t.Id, 12)}, again: {(g.Leave(t.Id, 13) == null ? "refused" : "paid")}");

record Ticket(int Id, string Kind, int Hour);

class Garage(Dictionary<string, int> free)
{
    readonly Dictionary<int, Ticket> inside = [];
    int next = 1;

    public Ticket? Enter(string kind, int hour)
    {
        if (free.GetValueOrDefault(kind) == 0) return null;
        free[kind]--;
        var t = new Ticket(next++, kind, hour);
        inside[t.Id] = t;
        return t;
    }

    public int? Leave(int id, int hour)
    {
        if (!inside.Remove(id, out var t)) return null;
        free[t.Kind]++;
        return Math.Max(1, hour - t.Hour) * 3;
    }
}
```
```out
ticket 1, second car: full
price 9, again: refused
```
```py run same
from dataclasses import dataclass

@dataclass(frozen=True)
class Ticket:
    id: int
    kind: str
    hour: int

class Garage:
    def __init__(self, places):
        self._free = dict(places)
        self._inside = {}
        self._next = 1

    def enter(self, kind, hour):
        if self._free.get(kind, 0) == 0:
            return None
        self._free[kind] -= 1
        ticket = Ticket(self._next, kind, hour)
        self._next += 1
        self._inside[ticket.id] = ticket
        return ticket

    def leave(self, id, hour):
        ticket = self._inside.pop(id, None)
        if ticket is None:
            return None
        self._free[ticket.kind] += 1
        return max(1, hour - ticket.hour) * 3

g = Garage({"car": 1, "bike": 5})
t = g.enter("car", 9)
print(f"ticket {t.id}, second car:", "in" if g.enter("car", 10) else "full")
print(f"price {g.leave(t.id, 12)}, again:", "paid" if g.leave(t.id, 13) else "refused")
```
```out
ticket 1, second car: full
price 9, again: refused
```

Look at what is **not** there: no class `Car`, no class `Motorbike`. They would differ in nothing but the name. Many candidates begin with a family tree of vehicles, and after 20 minutes nothing can be parked. Classes are for different **behaviour**.

## When the wishes come

After the first version the interviewer adds something: "At night it is half the price." "Electric cars need a charger." Now you see whether your cut was good. A wish should lead to **one** new class or one changed place:

- Another price: the line `hours * 3` becomes a strategy that is handed in.
- A new kind of place: one more entry in the dictionary, no change in the code.
- Several entrances at the same time: a lock around `enter` and `leave`, because both change two things that belong together.

If a wish touches five classes, say so openly and explain how you would cut it now. That is not a failure, it is the best moment of the talk.

## In Python: quick, but not careless

Python is a good language for a design round, because you write less and so have more time to talk. Four habits help you to use that:

- **A dataclass for each noun that is mostly data.** Three lines, and you can print and compare it. `frozen=True` shows that you have thought about who may change it.
- **Types in the public methods.** `def enter(self, kind: str, hour: int) -> Ticket | None:` answers three questions before they are asked: what goes in, what comes out, and that "no place" is a normal result.
- **`None` or an exception?** `None` for a normal case that everybody must expect, such as "the garage is full". An exception for something that should not happen, such as an unknown kind of vehicle. Say the reason aloud.
- **Checks right below the class.** Three lines with `assert`, one normal case and two edge cases. Run them after every change.

```py run
from dataclasses import dataclass

@dataclass(frozen=True)
class Seat:
    row: int
    letter: str

class Plane:
    def __init__(self, rows: int):
        self._free = {Seat(r, x) for r in range(1, rows + 1) for x in "AB"}

    def book(self, seat: Seat) -> bool:
        if seat not in self._free:
            return False
        self._free.remove(seat)
        return True

p = Plane(2)
assert p.book(Seat(1, "A"))
assert not p.book(Seat(1, "A")), "twice"
assert not p.book(Seat(9, "A")), "no such row"
print("all checks passed")
```
```out
all checks passed
```

Two small traps in interviews: a dictionary that you change while a loop goes through it stops with an error, so collect first and delete afterwards. And a set has no fixed order, so sort before you show something.

# Practice

## The first five minutes
easy | 4 | design, questions
kind: choice
part: A plan for forty minutes

"Design a system that sends price alerts." What do you ask first? Pick every one that helps.

```choices
+ When exactly does an alert fire, and how often: once, or each time? | The answer changes the main class
+ How many alerts and how many prices per second? | With ten, a list is enough. With a million, you need a better structure
- Which database should I use? | Nobody can answer that before it is clear what is stored
- May I use design patterns? | They are a tool, not a question for the interviewer
```

### Question
Which answers would change your classes or your data structure?

### Logic
1. Behaviour and size decide the design.
2. Technical details come later, and you decide them yourself.

### Code
Two or three good questions are enough. After that say what you assume, and begin.

## The order of work
easy | 4 | design
kind: order
part: A plan for forty minutes

Put the steps of a design round into a good order.

```steps
Ask what it must do and what happens in the rare cases
Name the main classes and give each one a sentence
Write the public methods without a body
Code the most important path and try it
Go through edge cases, and say what you would do next
```

### Question
What do you need before you can write a method? And before you can write its body?

### Logic
1. First the wishes, then the classes, then the promises.
2. Code comes after that, the main path first.
3. The rare cases at the end, but aloud.

### Code
Something small that runs beats something large that does not. Interviewers remember whether they saw it work.

## Alerts for prices
medium | 12 | design, classes
part: An example: the garage

Write a class `Alerts`. `add(symbol, above)` makes an alert that fires when the price of the symbol is **above** the value, and gives back its number, starting with 1. `price(symbol, value)` tells the system a new price, and gives back the numbers of all alerts that fire now, the smallest number first. Each alert fires **once**. `cancel(number)` removes one, and gives `false` if it is unknown or has fired already. In C#: `Add`, `Price`, `Cancel`.

```cpp given
#include <map>
#include <string>
#include <vector>
```
```cpp head
class Alerts {
public:
    int add(const std::string& symbol, int above);
    std::vector<int> price(const std::string& symbol, int value);
    bool cancel(int number);
};
```
```cpp tests
Alerts a;
a.add("AAPL", 100) == 1
a.add("AAPL", 90) == 2
a.add("MSFT", 50) == 3
a.price("AAPL", 90) == {}
a.price("AAPL", 95) == {2}
a.price("AAPL", 120) == {1}
a.price("AAPL", 130) == {}
a.cancel(1) == false
a.cancel(3) == true
a.price("MSFT", 999) == {}
a.cancel(77) == false
```
```cs head
public class Alerts
{
    public int Add(string symbol, int above) { ... }
    public List<int> Price(string symbol, int value) { ... }
    public bool Cancel(int number) { ... }
}
```
```cs tests
var a = new Alerts();
a.Add("AAPL", 100) == 1
a.Add("AAPL", 90) == 2
a.Add("MSFT", 50) == 3
a.Price("AAPL", 90) == []
a.Price("AAPL", 95) == [2]
a.Price("AAPL", 120) == [1]
a.Price("AAPL", 130) == []
a.Cancel(1) == false
a.Cancel(3) == true
a.Price("MSFT", 999) == []
a.Cancel(77) == false
```

```py head
class Alerts:
    def add(self, symbol, above): ...
    def price(self, symbol, value): ...
    def cancel(self, number): ...
```

```py tests
a = Alerts()
a.add("AAPL", 100) == 1
a.add("AAPL", 90) == 2
a.add("MSFT", 50) == 3
a.price("AAPL", 90) == []
a.price("AAPL", 95) == [2]
a.price("AAPL", 120) == [1]
a.price("AAPL", 130) == []
a.cancel(1) == False
a.cancel(3) == True
a.price("MSFT", 999) == []
a.cancel(77) == False
```

### Question
What is an alert made of? How does the system know that an alert has fired already? The simplest way needs no flag.

### Logic
1. An alert is a symbol and a value. Keep them in a sorted map from the number to the alert.
2. A new price: go through all, collect those that fire, and **remove** them.
3. An alert that has fired is gone. So `cancel` gives false for it by itself.

### Code
```cpp
class Alerts {
    struct Alert { std::string symbol; int above; };
    std::map<int, Alert> open_;
    int next_ = 1;

public:
    int add(const std::string& symbol, int above) {
        open_[next_] = {symbol, above};
        return next_++;
    }

    std::vector<int> price(const std::string& symbol, int value) {
        std::vector<int> fired;
        for (const auto& [number, a] : open_) {
            if (a.symbol == symbol && value > a.above) fired.push_back(number);
        }
        for (int number : fired) open_.erase(number);
        return fired;
    }

    bool cancel(int number) { return open_.erase(number) > 0; }
};
```
```cs
public class Alerts
{
    readonly SortedDictionary<int, (string Symbol, int Above)> open = [];
    int next = 1;

    public int Add(string symbol, int above)
    {
        open[next] = (symbol, above);
        return next++;
    }

    public List<int> Price(string symbol, int value)
    {
        List<int> fired = [];
        foreach (var (number, a) in open)
        {
            if (a.Symbol == symbol && value > a.Above) fired.Add(number);
        }
        foreach (int number in fired) open.Remove(number);
        return fired;
    }

    public bool Cancel(int number) => open.Remove(number);
}
```
```py
class Alerts:
    def __init__(self):
        self._open = {}
        self._next = 1

    def add(self, symbol, above):
        number = self._next
        self._next += 1
        self._open[number] = (symbol, above)
        return number

    def price(self, symbol, value):
        fired = [n for n, (s, above) in self._open.items() if s == symbol and value > above]
        for n in fired:
            del self._open[n]
        return fired

    def cancel(self, number):
        return self._open.pop(number, None) is not None
```
Next question of the interviewer: "What if there are a million alerts?" Then each price should only look at the alerts of its symbol, sorted by the value. So a map from the symbol to a sorted map. The outside stays the same.

## Why not five vehicle classes
easy | 4 | design, inheritance
kind: choice
part: An example: the garage

Somebody starts the garage with `Vehicle`, `Car`, `Motorbike`, `Truck` and `Bus`. All have only a constructor. What is the best comment?

```choices
+ The kind is only data here, so an enum is enough | Classes would pay off if a truck really did something else
- Right, every noun of the task has to be a class | Nouns are candidates, not a duty
- Right, because of polymorphism | There is no function that answers differently
- Wrong, because inheritance is always wrong | It is the right tool when behaviour differs
```

### Question
Is there a single method that would be different in `Car` and `Truck`?

### Logic
1. Without different behaviour, the classes are only names.
2. A name is a value.

### Code
If a truck needs two places, that is still data: a number per kind. If the way of finding the places differs, it becomes a strategy.

## Prices that change at night
medium | 9 | strategy, design
part: When the wishes come

The garage gets its price from outside now. `Tariff` promises `price(from, to)` for whole hours. Write `PerHour`, made with a rate: each hour that has begun costs the rate, and at least one hour is charged. And write `NightHalf`, made with another tariff: if the stay begins at 18 o'clock or later, it costs half of what the other tariff says, rounded down. In C#: `ITariff`, `Price`.

```cpp given
#include <algorithm>

class Tariff {
public:
    virtual ~Tariff() = default;
    virtual int price(int from, int to) const = 0;
};
```
```cpp head
class PerHour : public Tariff {
public:
    explicit PerHour(int rate);
    int price(int from, int to) const override;
};
class NightHalf : public Tariff {
public:
    explicit NightHalf(const Tariff& day);
    int price(int from, int to) const override;
};
```
```cpp tests
PerHour day(3);
day.price(9, 12) == 9
day.price(9, 9) == 3
NightHalf both(day);
both.price(9, 12) == 9
both.price(18, 21) == 4
both.price(17, 21) == 12
both.price(22, 22) == 1
```
```cs given
public interface ITariff
{
    int Price(int from, int to);
}
```
```cs head
public class PerHour : ITariff
{
    public PerHour(int rate) { ... }
}
public class NightHalf : ITariff
{
    public NightHalf(ITariff day) { ... }
}
```
```cs tests
var day = new PerHour(3);
day.Price(9, 12) == 9
day.Price(9, 9) == 3
var both = new NightHalf(day);
both.Price(9, 12) == 9
both.Price(18, 21) == 4
both.Price(17, 21) == 12
both.Price(22, 22) == 1
```

```py head
class PerHour:
    def __init__(self, rate): ...
    def price(self, start, end): ...

class NightHalf:
    def __init__(self, day): ...
    def price(self, start, end): ...
```

```py tests
day = PerHour(3)
day.price(9, 12) == 9
day.price(9, 9) == 3
both = NightHalf(day)
both.price(9, 12) == 9
both.price(18, 21) == 4
both.price(17, 21) == 12
both.price(22, 22) == 1
```

### Question
Which two patterns are in this task? Which class wraps another one with the same promise?

### Logic
1. `Tariff` is a strategy: the garage does not know which one it has.
2. `NightHalf` is a decorator: the same promise, around another tariff.
3. It asks the inner one and halves the answer if the stay begins late enough.

### Code
```cpp
class PerHour : public Tariff {
    int rate_;
public:
    explicit PerHour(int rate) : rate_(rate) {}
    int price(int from, int to) const override { return std::max(1, to - from) * rate_; }
};

class NightHalf : public Tariff {
    const Tariff& day_;
public:
    explicit NightHalf(const Tariff& day) : day_(day) {}
    int price(int from, int to) const override {
        int full = day_.price(from, to);
        return from >= 18 ? full / 2 : full;
    }
};
```
```cs
public class PerHour(int rate) : ITariff
{
    public int Price(int from, int to) => Math.Max(1, to - from) * rate;
}

public class NightHalf(ITariff day) : ITariff
{
    public int Price(int from, int to)
    {
        int full = day.Price(from, to);
        return from >= 18 ? full / 2 : full;
    }
}
```
```py
class PerHour:
    def __init__(self, rate):
        self._rate = rate

    def price(self, start, end):
        return max(1, end - start) * self._rate


class NightHalf:
    def __init__(self, day):
        self._day = day

    def price(self, start, end):
        full = self._day.price(start, end)
        return full // 2 if start >= 18 else full
```
The garage itself has not changed by one line. That is the answer the interviewer hoped for.

## Two entrances
medium | 5 | design, threads
kind: choice
part: When the wishes come

The garage gets a second entrance, and both run in threads of their own. `enter` asks whether a place is free, and then takes it. What can go wrong, and what helps?

```choices
+ Both see the last free place and take it. A lock around asking and taking helps | The two steps have to happen together, without anybody in between
- Nothing, because each thread has its own copy of the garage | Both work on the same object
- The count gets negative. An if (free < 0) free = 0 afterwards helps | Then two cars have a ticket for one place
- A lock around the asking is enough | Between asking and taking, the other one still gets in
```

### Question
Imagine both threads stop right after the question "is a place free?". What does each of them do next?

### Logic
1. Asking and taking are two steps.
2. If somebody can get in between, the answer is old when it is used.
3. One lock has to cover both.

### Code
The name for this is "check then act". You find it everywhere: booking a seat, withdrawing money, taking a username.

## A vending machine
hard | 14 | design, state
part: An example: the garage

Write a class `Machine`. `stock(name, price, count)` fills in a product. `insert(cents)` puts in money. `buy(name)` gives `"ok"` if it worked, `"unknown"` if there is no such product, `"empty"` if it is sold out, and `"money"` if there is not enough. Checked in this order. On `"ok"`, the count goes down and the price is taken from the money that was put in. `change()` gives back the rest of the money, and afterwards nothing is left in the machine. In C#: `Stock`, `Insert`, `Buy`, `Change`.

```cpp given
#include <string>
#include <unordered_map>
```
```cpp head
class Machine {
public:
    void stock(const std::string& name, int price, int count);
    void insert(int cents);
    std::string buy(const std::string& name);
    int change();
};
```
```cpp tests
Machine m;
m.stock("tea", 120, 2);
m.stock("cola", 200, 0);
m.buy("milk") == "unknown"
m.buy("cola") == "empty"
m.buy("tea") == "money"
m.insert(200);
m.insert(100);
m.buy("tea") == "ok"
m.buy("tea") == "ok"
m.buy("tea") == "empty"
m.change() == 60
m.change() == 0
m.stock("tea", 120, 1);
m.insert(119);
m.buy("tea") == "money"
m.change() == 119
```
```cs head
public class Machine
{
    public void Stock(string name, int price, int count) { ... }
    public void Insert(int cents) { ... }
    public string Buy(string name) { ... }
    public int Change() { ... }
}
```
```cs tests
var m = new Machine();
m.Stock("tea", 120, 2);
m.Stock("cola", 200, 0);
m.Buy("milk") == "unknown"
m.Buy("cola") == "empty"
m.Buy("tea") == "money"
m.Insert(200);
m.Insert(100);
m.Buy("tea") == "ok"
m.Buy("tea") == "ok"
m.Buy("tea") == "empty"
m.Change() == 60
m.Change() == 0
m.Stock("tea", 120, 1);
m.Insert(119);
m.Buy("tea") == "money"
m.Change() == 119
```

```py head
class Machine:
    def stock(self, name, price, count): ...
    def insert(self, cents): ...
    def buy(self, name): ...
    def change(self): ...
```

```py tests
m = Machine()
m.stock("tea", 120, 2)
m.stock("cola", 200, 0)
m.buy("milk") == "unknown"
m.buy("cola") == "empty"
m.buy("tea") == "money"
m.insert(200)
m.insert(100)
m.buy("tea") == "ok"
m.buy("tea") == "ok"
m.buy("tea") == "empty"
m.change() == 60
m.change() == 0
m.stock("tea", 120, 1)
m.insert(119)
m.buy("tea") == "money"
m.change() == 119
```

### Question
Which two things does the machine have to remember? What is a product made of? In which order do you check?

### Logic
1. The machine keeps a dictionary from the name to the product (price and count), and the money.
2. `buy` consists of three guards, then two changes.
3. `change` gives the money and sets it to 0. Remember the amount before you set it.

### Code
```cpp
class Machine {
    struct Product { int price; int count; };
    std::unordered_map<std::string, Product> products_;
    int money_ = 0;

public:
    void stock(const std::string& name, int price, int count) { products_[name] = {price, count}; }
    void insert(int cents) { money_ += cents; }

    std::string buy(const std::string& name) {
        auto it = products_.find(name);
        if (it == products_.end()) return "unknown";
        Product& p = it->second;
        if (p.count == 0) return "empty";
        if (money_ < p.price) return "money";
        --p.count;
        money_ -= p.price;
        return "ok";
    }

    int change() {
        int rest = money_;
        money_ = 0;
        return rest;
    }
};
```
```cs
public class Machine
{
    class Product
    {
        public int Price, Count;
    }

    readonly Dictionary<string, Product> products = [];
    int money;

    public void Stock(string name, int price, int count) => products[name] = new Product { Price = price, Count = count };
    public void Insert(int cents) => money += cents;

    public string Buy(string name)
    {
        if (!products.TryGetValue(name, out var p)) return "unknown";
        if (p.Count == 0) return "empty";
        if (money < p.Price) return "money";
        p.Count--;
        money -= p.Price;
        return "ok";
    }

    public int Change()
    {
        int rest = money;
        money = 0;
        return rest;
    }
}
```
```py
class Machine:
    def __init__(self):
        self._products = {}
        self._money = 0

    def stock(self, name, price, count):
        self._products[name] = {"price": price, "count": count}

    def insert(self, cents):
        self._money += cents

    def buy(self, name):
        p = self._products.get(name)
        if p is None:
            return "unknown"
        if p["count"] == 0:
            return "empty"
        if self._money < p["price"]:
            return "money"
        p["count"] -= 1
        self._money -= p["price"]
        return "ok"

    def change(self):
        rest, self._money = self._money, 0
        return rest
```
A possible next wish: "It can only give change in coins of 50 and 20." Where would you put that? Into a class of its own, that the machine asks before it says ok.

## Risk checks in a row
hard | 14 | design, chain
part: When the wishes come

A small risk desk, from the last lessons put together. `Check` and `Order` are given. Write `MaxSize` (made with a limit for the quantity), `Position` (made with a limit) and `Desk`. `Position` keeps the sum of all quantities per symbol that were **taken**, and refuses an order if the sum would go above the limit or below minus the limit. The desk gets its checks with `use(check)`. `send(order)` asks all checks in this order. The first one that refuses gives its reason, `"size"` or `"position"`, and nothing changes. If all agree, every check is told with `taken(order)`, and the result is `"ok"`. In C#: `ICheck`, `Ok`, `Reason`, `Taken`, `Use`, `Send`, and the desk is called `RiskDesk`.

```cpp given
#include <cstdlib>
#include <memory>
#include <string>
#include <unordered_map>
#include <vector>

struct Order { std::string symbol; int quantity; };

class Check {
public:
    virtual ~Check() = default;
    virtual std::string reason() const = 0;
    virtual bool ok(const Order& o) const = 0;
    virtual void taken(const Order&) {}
};
```
```cpp head
class MaxSize : public Check {
public:
    explicit MaxSize(int limit);
};
class Position : public Check {
public:
    explicit Position(int limit);
};
class Desk {
public:
    void use(std::unique_ptr<Check> check);
    std::string send(const Order& o);
};
```
```cpp tests
Desk d;
d.send({"A", 9999}) == "ok"
d.use(std::make_unique<MaxSize>(100));
d.use(std::make_unique<Position>(150));
d.send({"A", 101}) == "size"
d.send({"A", -101}) == "size"
d.send({"A", 100}) == "ok"
d.send({"A", 60}) == "position"
d.send({"A", 50}) == "ok"
d.send({"B", 100}) == "ok"
d.send({"A", -100}) == "ok"
d.send({"A", -100}) == "ok"
d.send({"A", -100}) == "ok"
d.send({"A", -100}) == "position"
```
```cs given
public record Order(string Symbol, int Quantity);

public interface ICheck
{
    string Reason { get; }
    bool Ok(Order o);
    void Taken(Order o) { }
}
```
```cs head
public class MaxSize : ICheck
{
    public MaxSize(int limit) { ... }
}
public class Position : ICheck
{
    public Position(int limit) { ... }
}
public class RiskDesk
{
    public void Use(ICheck check) { ... }
    public string Send(Order o) { ... }
}
```
```cs tests
var d = new RiskDesk();
d.Send(new Order("A", 9999)) == "ok"
d.Use(new MaxSize(100));
d.Use(new Position(150));
d.Send(new Order("A", 101)) == "size"
d.Send(new Order("A", -101)) == "size"
d.Send(new Order("A", 100)) == "ok"
d.Send(new Order("A", 60)) == "position"
d.Send(new Order("A", 50)) == "ok"
d.Send(new Order("B", 100)) == "ok"
d.Send(new Order("A", -100)) == "ok"
d.Send(new Order("A", -100)) == "ok"
d.Send(new Order("A", -100)) == "ok"
d.Send(new Order("A", -100)) == "position"
```

```py given
from dataclasses import dataclass

@dataclass
class Order:
    symbol: str
    quantity: int

class Check:
    def reason(self):
        raise NotImplementedError

    def ok(self, order):
        raise NotImplementedError

    def taken(self, order):
        pass
```

```py head
class MaxSize(Check):
    def __init__(self, limit): ...

class Position(Check):
    def __init__(self, limit): ...

class Desk:
    def use(self, check): ...
    def send(self, order): ...
```

```py tests
d = Desk()
d.send(Order("A", 9999)) == "ok"
d.use(MaxSize(100))
d.use(Position(150))
d.send(Order("A", 101)) == "size"
d.send(Order("A", -101)) == "size"
d.send(Order("A", 100)) == "ok"
d.send(Order("A", 60)) == "position"
d.send(Order("A", 50)) == "ok"
d.send(Order("B", 100)) == "ok"
d.send(Order("A", -100)) == "ok"
d.send(Order("A", -100)) == "ok"
d.send(Order("A", -100)) == "ok"
d.send(Order("A", -100)) == "position"
```

### Question
Why are there two functions, `ok` and `taken`? What would go wrong if the position were changed inside `ok`?

### Logic
1. `ok` only asks and changes nothing. A later check may still refuse the order.
2. `send`: a loop over all checks with an early return, then a second loop that tells all of them.
3. `Position` adds up per symbol in a dictionary, but only in `taken`.
4. Compare with the absolute value, so that both directions are covered.

### Code
```cpp
class MaxSize : public Check {
    int limit_;
public:
    explicit MaxSize(int limit) : limit_(limit) {}
    std::string reason() const override { return "size"; }
    bool ok(const Order& o) const override { return std::abs(o.quantity) <= limit_; }
};

class Position : public Check {
    int limit_;
    std::unordered_map<std::string, int> held_;
public:
    explicit Position(int limit) : limit_(limit) {}
    std::string reason() const override { return "position"; }
    bool ok(const Order& o) const override {
        auto h = held_.find(o.symbol);
        int now = h == held_.end() ? 0 : h->second;
        return std::abs(now + o.quantity) <= limit_;
    }
    void taken(const Order& o) override { held_[o.symbol] += o.quantity; }
};

class Desk {
    std::vector<std::unique_ptr<Check>> checks_;
public:
    void use(std::unique_ptr<Check> check) { checks_.push_back(std::move(check)); }

    std::string send(const Order& o) {
        for (const auto& c : checks_) {
            if (!c->ok(o)) return c->reason();
        }
        for (const auto& c : checks_) c->taken(o);
        return "ok";
    }
};
```
```cs
public class MaxSize(int limit) : ICheck
{
    public string Reason => "size";
    public bool Ok(Order o) => Math.Abs(o.Quantity) <= limit;
}

public class Position(int limit) : ICheck
{
    readonly Dictionary<string, int> held = [];

    public string Reason => "position";
    public bool Ok(Order o) => Math.Abs(held.GetValueOrDefault(o.Symbol) + o.Quantity) <= limit;
    public void Taken(Order o) => held[o.Symbol] = held.GetValueOrDefault(o.Symbol) + o.Quantity;
}

public class RiskDesk
{
    readonly List<ICheck> checks = [];

    public void Use(ICheck check) => checks.Add(check);

    public string Send(Order o)
    {
        foreach (var c in checks)
        {
            if (!c.Ok(o)) return c.Reason;
        }
        foreach (var c in checks) c.Taken(o);
        return "ok";
    }
}
```
```py
class MaxSize(Check):
    def __init__(self, limit):
        self._limit = limit

    def reason(self):
        return "size"

    def ok(self, order):
        return abs(order.quantity) <= self._limit


class Position(Check):
    def __init__(self, limit):
        self._limit = limit
        self._held = {}

    def reason(self):
        return "position"

    def ok(self, order):
        return abs(self._held.get(order.symbol, 0) + order.quantity) <= self._limit

    def taken(self, order):
        self._held[order.symbol] = self._held.get(order.symbol, 0) + order.quantity


class Desk:
    def __init__(self):
        self._checks = []

    def use(self, check):
        self._checks.append(check)

    def send(self, order):
        for check in self._checks:
            if not check.ok(order):
                return check.reason()
        for check in self._checks:
            check.taken(order)
        return "ok"
```
You have used almost everything from this course here: an interface, open for new checks, small classes with one job, and state that only its owner can change. Such a chain of checks stands in front of every real exchange connection.

## Shared costs
hard | 15 | design, dictionaries, python
part: In Python: quick, but not careless

Friends travel together and settle up at the end. Write a class `Trip`. `pay(who, cents, people)` says that `who` paid for all in `people`, and each of them bears the same share. The amount can always be divided evenly. `balance(name)` gives what somebody gets back, negative if they owe money, and 0 for an unknown name. `settle()` gives the payments that make everything even, as a list of `(from, to, cents)`. It works like this: the one who owes most pays the one who gets most, as much as possible, and so on. With equal amounts, the name that comes first in the alphabet goes first. `settle` changes nothing in the trip.

```py head
class Trip:
    def pay(self, who, cents, people): ...
    def balance(self, name): ...
    def settle(self): ...
```
```py tests
t = Trip()
t.settle() == []
t.pay("Mia", 9000, ["Mia", "Ben", "Asha"])
t.balance("Mia") == 6000
t.balance("Ben") == -3000
t.balance("Noor") == 0
t.settle() == [("Asha", "Mia", 3000), ("Ben", "Mia", 3000)]
t.pay("Ben", 6000, ["Asha", "Noor"])
t.balance("Ben") == 3000
t.settle() == [("Asha", "Mia", 6000), ("Noor", "Ben", 3000)]
t.balance("Asha") == -6000
even = Trip()
even.pay("Mia", 100, ["Ben"])
even.pay("Ben", 100, ["Mia"])
even.settle() == []
```

### Question
What is the smallest thing you have to remember about each person? What do all balances add up to at any time?

### Logic
1. One dictionary from the name to the balance is enough. Who paid what is not needed.
2. `pay`: the payer gets the whole amount, and every person in the list loses one share.
3. Always true: the sum of all balances is 0.
4. `settle` works on a copy. Find the lowest and the highest balance, move the smaller of the two amounts, and repeat until everything is 0.
5. For equal amounts: `min` over the names in alphabetical order takes the first one.

### Code
```py
class Trip:
    def __init__(self):
        self._balance = {}

    def pay(self, who, cents, people):
        share = cents // len(people)
        self._add(who, cents)
        for name in people:
            self._add(name, -share)

    def balance(self, name):
        return self._balance.get(name, 0)

    def settle(self):
        left = dict(sorted(self._balance.items()))
        payments = []
        while any(left.values()):
            debtor = min(left, key=left.get)
            creditor = max(left, key=left.get)
            cents = min(-left[debtor], left[creditor])
            left[debtor] += cents
            left[creditor] -= cents
            payments.append((debtor, creditor, cents))
        return payments

    def _add(self, name, cents):
        self._balance[name] = self._balance.get(name, 0) + cents
```
Each payment brings at least one person to 0, so with n people there are at most n - 1 payments. That is the sentence the interviewer wants to hear. The next wish is mostly "amounts that cannot be divided evenly": then somebody has to bear the last cent, and you should say who.

## Two ways to say no
easy | 4 | design, exceptions, python
kind: match
part: In Python: quick, but not careless
labels: None or False | exception

You write the public methods of a system. How should each of them report this case?

```pairs
The garage has no free place any more => None or False | It happens every day, and the caller has to deal with it anyway
A client looks for an order number that does not exist => None or False | A question may have the answer "there is none"
Somebody calls pay with a negative amount => exception | The caller has a mistake in their code, and it should not go unnoticed
The settings file is missing when the program starts => exception | Nothing sensible can be done without it
An order is refused because the limit is reached => None or False | That is what the check is there for
The program makes an order without a symbol => exception | An object that makes no sense must not come into existence
```

### Question
Does this belong to normal daily business? Or does it mean that somebody has made a mistake?

### Logic
1. Normal cases are results. The caller sees them in the type: `Ticket | None`.
2. Mistakes and missing foundations are exceptions. Nobody can overlook them.

### Code
The danger of `None` is that somebody forgets to ask, and the error shows up three functions later. Types help here: with `-> Ticket | None`, mypy complains about every place that does not ask.
