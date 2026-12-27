---
title: Design rounds
about: Three complete design tasks, worked through the way an interviewer wants to see it
minutes: 35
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

Look at what is **not** there: no class `Car`, no class `Motorbike`. They would differ in nothing but the name. Many candidates begin with a family tree of vehicles, and after 20 minutes nothing can be parked. Classes are for different **behaviour**.

## When the wishes come

After the first version the interviewer adds something: "At night it is half the price." "Electric cars need a charger." Now you see whether your cut was good. A wish should lead to **one** new class or one changed place:

- Another price: the line `hours * 3` becomes a strategy that is handed in.
- A new kind of place: one more entry in the dictionary, no change in the code.
- Several entrances at the same time: a lock around `enter` and `leave`, because both change two things that belong together.

If a wish touches five classes, say so openly and explain how you would cut it now. That is not a failure, it is the best moment of the talk.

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
You have used almost everything from this course here: an interface, open for new checks, small classes with one job, and state that only its owner can change. Such a chain of checks stands in front of every real exchange connection.
