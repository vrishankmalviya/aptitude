---
title: SOLID, five rules for classes that last
about: Five short rules, each with a broken example that you repair
minutes: 30
---
You can write classes now. These five rules help you to write **good** ones. "Good" has a simple meaning: when a wish comes in next month, you change one place, and nothing else breaks. In interviews SOLID comes up nearly always, and an example of your own counts more than the definition.

| | Name | In one sentence |
|---|---|---|
| **S** | Single responsibility | A class has one job, and one reason to change |
| **O** | Open/closed | Add new behaviour by adding code, not by changing old code |
| **L** | Liskov substitution | A derived class can stand in for its base class without surprises |
| **I** | Interface segregation | Several small promises instead of a large one |
| **D** | Dependency inversion | Depend on a promise, not on a certain class |

## S: one job

Ask: **who** would want this class to change? If two different people come to mind, it has two jobs.

```cpp run
#include <iostream>
#include <string>
#include <vector>

struct Trade { std::string symbol; double value; };

class FeeRule {
public:
    double fee(const Trade& t) const { return t.value * 0.001; }
};

class ReportText {
public:
    std::string line(const Trade& t, double fee) const {
        return t.symbol + " " + std::to_string(static_cast<int>(fee));
    }
};

int main() {
    FeeRule rule;
    ReportText text;
    for (const Trade& t : std::vector<Trade>{{"AAPL", 5000}, {"MSFT", 9000}})
        std::cout << text.line(t, rule.fee(t)) << "\n";
}
```
```out
AAPL 5
MSFT 9
```
```cs run same
var rule = new FeeRule();
var text = new ReportText();
foreach (var t in new[] { new Trade("AAPL", 5000), new Trade("MSFT", 9000) })
    Console.WriteLine(text.Line(t, rule.Fee(t)));

record Trade(string Symbol, decimal Value);

class FeeRule
{
    public decimal Fee(Trade t) => t.Value * 0.001m;
}

class ReportText
{
    public string Line(Trade t, decimal fee) => $"{t.Symbol} {fee:F0}";
}
```
```out
AAPL 5
MSFT 9
```

When the fee changes, the finance people come, and you change `FeeRule`. When the text should look different, the reader comes, and you change `ReportText`. In one class, a change for one of them could break something for the other.

A quick test: describe the class in one sentence. If you need the word "and", look closer.

## O: add, do not change

```cpp run
#include <iostream>
#include <memory>
#include <vector>

struct Order { int quantity; double price; };

class Rule {
public:
    virtual ~Rule() = default;
    virtual bool ok(const Order& o) const = 0;
};
class MaxQuantity : public Rule {
public:
    bool ok(const Order& o) const override { return o.quantity <= 1000; }
};
class MaxValue : public Rule {
public:
    bool ok(const Order& o) const override { return o.quantity * o.price <= 50000; }
};

bool allowed(const std::vector<std::unique_ptr<Rule>>& rules, const Order& o) {
    for (const auto& r : rules)
        if (!r->ok(o)) return false;
    return true;
}

int main() {
    std::vector<std::unique_ptr<Rule>> rules;
    rules.push_back(std::make_unique<MaxQuantity>());
    rules.push_back(std::make_unique<MaxValue>());
    std::cout << allowed(rules, {100, 190}) << allowed(rules, {900, 190}) << "\n";
}
```
```out
10
```
```cs run same
bool Allowed(List<IRule> rules, Order o)
{
    foreach (var r in rules)
        if (!r.Ok(o)) return false;
    return true;
}

List<IRule> rules = [new MaxQuantity(), new MaxValue()];
Console.WriteLine($"{Allowed(rules, new Order(100, 190))} {Allowed(rules, new Order(900, 190))}");

record Order(int Quantity, decimal Price);

interface IRule
{
    bool Ok(Order o);
}
class MaxQuantity : IRule
{
    public bool Ok(Order o) => o.Quantity <= 1000;
}
class MaxValue : IRule
{
    public bool Ok(Order o) => o.Quantity * o.Price <= 50000;
}
```
```out
True False
```

A new rule is a new class and one more line in the list. `allowed` has been tested, and nobody touches it. With one long function full of `if`, every new rule could break the old ones.

Do not overdo it. If there is one rule, and a second one is only a guess, a plain `if` is right. Make the opening when the second case really comes.

## L: no surprises

A derived class must keep everything that the base class promises:

- It may not **demand more**. If the base class accepts every quantity above 0, the child may not suddenly refuse odd ones.
- It may not **give less**. If the base class promises a price above 0, the child may not return -1.
- It may not **throw** where nobody expects it. `throw new NotSupportedException()` in an override is the clearest sign.

The test: take a function that works with the base class. Put in the derived one. Does it still work, without an `if (x is Child)`?

## I and D: small promises, from outside

You know these two from the last lesson. **I**: a report that only reads should not have to know `Withdraw`. **D**: the strategy asks for "somebody who can buy", and gets the real exchange or a fake.

Why "inversion"? Normally the high level (the strategy) depends on the low level (the connection to the exchange). With an interface it turns around: the strategy says what it needs, and the connection has to fit.

# Practice

## Which letter
easy | 5 | SOLID
kind: match
part: S: one job
labels: S | O | L | I | D

Which rule is broken?

```pairs
A class Report works out numbers, builds the text and sends the mail => S | Three jobs, three reasons to change
For each new order type somebody adds an else if in five functions => O | Old code is changed for every new case
FrozenAccount overrides Withdraw and throws an exception that nobody expects => L | It cannot stand in for an Account
A fake for a test has to write 14 methods, and only one is used => I | The promise is too large
The strategy creates a LiveExchange by itself in its constructor => D | It depends on a certain class instead of a promise
```

### Question
What hurts: too many jobs, changing old code, a surprise, a promise that is too large, or a fixed class?

### Logic
1. "and" in the description: S.
2. A new case touches old code: O.
3. An override that does not keep the promise: L.
4. Methods nobody needs: I.
5. `new` of something from the outside world: D.

### Code
Learn one example of your own for each letter. "Tell me about SOLID" is then a question that you look forward to.

## Two reasons to change
easy | 4 | single responsibility
kind: choice
part: S: one job

Which class has more than one job?

```choices
+ TradeStore: saves trades to a file and works out the profit | The format of the file and the formula change for different reasons
- FeeTable: finds the fee for a value, and has ten methods for it | Many methods, but one topic
- OrderBook: takes orders in, matches them and knows the best price | Matching needs the orders and the best price. That belongs together
- Clock: gives the time of day and the date | Both come from the same source for the same reason
```

### Question
Who would ask for a change of this class? Is it always the same person?

### Logic
1. One job does not mean one method.
2. Saving has to do with files and formats. Profit has to do with finance.

### Code
Splitting too much is a mistake too. Fifteen classes with three lines each are harder to read than three classes with a clear topic.

## Rules in a list
medium | 9 | open/closed, interface
part: O: add, do not change

`Rule` and `Order` are given. Write `MaxQuantity` (made with a limit), `NoSymbol` (made with a symbol that is forbidden), and `failed(rules, order)`, which gives the names of **all** rules that say no, in the order of the list. The names are `"max quantity"` and `"no "` plus the symbol. In C#: `IRule`, `Name`, `Ok` and `Failed`.

```cpp given
#include <memory>
#include <string>
#include <vector>

struct Order { std::string symbol; int quantity; };

class Rule {
public:
    virtual ~Rule() = default;
    virtual std::string name() const = 0;
    virtual bool ok(const Order& o) const = 0;
};
using Rules = std::vector<std::unique_ptr<Rule>>;
```
```cpp head
class MaxQuantity : public Rule {
public:
    explicit MaxQuantity(int limit);
    // name() and ok()
};
class NoSymbol : public Rule {
public:
    explicit NoSymbol(std::string symbol);
    // name() and ok()
};
std::vector<std::string> failed(const Rules& rules, const Order& o);
```
```cpp tests
Rules rules;
failed(rules, {"AAPL", 5}) == {}
rules.push_back(std::make_unique<MaxQuantity>(100));
rules.push_back(std::make_unique<NoSymbol>("XYZ"));
failed(rules, {"AAPL", 100}) == {}
failed(rules, {"AAPL", 101}) == {"max quantity"}
failed(rules, {"XYZ", 500}) == {"max quantity", "no XYZ"}
```
```cs given
public record Order(string Symbol, int Quantity);

public interface IRule
{
    string Name { get; }
    bool Ok(Order o);
}
```
```cs head
List<string> Failed(List<IRule> rules, Order o)

public class MaxQuantity : IRule
{
    public MaxQuantity(int limit) { ... }
}
public class NoSymbol : IRule
{
    public NoSymbol(string symbol) { ... }
}
```
```cs tests
Failed([], new Order("AAPL", 5)) == []
List<IRule> rules = [new MaxQuantity(100), new NoSymbol("XYZ")];
Failed(rules, new Order("AAPL", 100)) == []
Failed(rules, new Order("AAPL", 101)) == ["max quantity"]
Failed(rules, new Order("XYZ", 500)) == ["max quantity", "no XYZ"]
```

### Question
Which part would you have to change for a third rule? Make sure that the answer is "none".

### Logic
1. Each rule is a class with its own data, its name and its question.
2. `failed` is the loop "build": ask each rule, and add the name when it says no.

### Code
```cpp
class MaxQuantity : public Rule {
    int limit_;
public:
    explicit MaxQuantity(int limit) : limit_(limit) {}
    std::string name() const override { return "max quantity"; }
    bool ok(const Order& o) const override { return o.quantity <= limit_; }
};

class NoSymbol : public Rule {
    std::string symbol_;
public:
    explicit NoSymbol(std::string symbol) : symbol_(symbol) {}
    std::string name() const override { return "no " + symbol_; }
    bool ok(const Order& o) const override { return o.symbol != symbol_; }
};

std::vector<std::string> failed(const Rules& rules, const Order& o) {
    std::vector<std::string> names;
    for (const auto& r : rules) {
        if (!r->ok(o)) names.push_back(r->name());
    }
    return names;
}
```
```cs
List<string> Failed(List<IRule> rules, Order o)
{
    List<string> names = [];
    foreach (var r in rules)
    {
        if (!r.Ok(o)) names.Add(r.Name);
    }
    return names;
}

public class MaxQuantity(int limit) : IRule
{
    public string Name => "max quantity";
    public bool Ok(Order o) => o.Quantity <= limit;
}

public class NoSymbol(string symbol) : IRule
{
    public string Name => $"no {symbol}";
    public bool Ok(Order o) => o.Symbol != symbol;
}
```
All reasons at once are friendlier than the first one only. Whoever sends the order can fix everything in one go.

## Is it too early
medium | 4 | open/closed, judgement
kind: choice
part: O: add, do not change

Your program knows one way to work out the fee, and nobody has asked for another. A colleague suggests an interface `IFeeStrategy`, a factory and a settings file. What do you say?

```choices
+ Not yet, a plain function is enough for one fee | An abstraction with one case is a guess about the future, and it has to be read and maintained
- Yes, because code must always be open for extension | Then every line would need an interface
- Yes, because changing it later is impossible | A single function is replaced in minutes
- No, because interfaces are slow | That is not the reason. The time for one virtual call does not matter here
```

### Question
What does the opening cost today, and what does it save, if the second fee never comes?

### Logic
1. Every layer has to be understood by everybody who reads the code.
2. With the second real case you know what really differs. Before that you guess.

### Code
There is a short name for it: YAGNI, "you aren't gonna need it". In an interview it is a strong sign when you name the limits of a rule.

## The child that demands more
medium | 6 | Liskov
kind: bug
part: L: no surprises

`Sink` promises that `write` takes any text and gives back its length. `ShortSink` breaks this promise and surprises everybody who uses it. Click the line with the mistake, then repair the class: it should **store** at most the first 5 characters, but take every text and give back its full length.

```cs buggy
public abstract class Sink
{
    public abstract int Write(string text);
}

public class ShortSink : Sink
{
    public string Stored = "";

    public override int Write(string text)
    {
        if (text.Length > 5) throw new ArgumentException("too long"); //!bug
        Stored = text;
        return text.Length;
    }
}
```
```cs tests
var s = new ShortSink();
s.Write("abc") == 3
s.Stored == "abc"
s.Write("abcdefgh") == 8
s.Stored == "abcde"
s.Write("") == 0
s.Stored == ""
```

### Question
A function writes a long text into any `Sink`. What does it expect, and what happens with this one?

### Logic
1. The base class accepts every text, so the derived one has to accept every text.
2. It may do less with it inside, as long as the promise holds.
3. Cut the text for storing, and give back the length of the whole one.

### Code
```cs
public abstract class Sink
{
    public abstract int Write(string text);
}

public class ShortSink : Sink
{
    public string Stored = "";

    public override int Write(string text)
    {
        Stored = text.Length > 5 ? text[..5] : text;
        return text.Length;
    }
}
```
If cutting is not acceptable for the user, `ShortSink` is not a `Sink`. Then it needs a promise of its own that names the limit.

## Can it stand in
medium | 4 | Liskov
kind: match
part: L: no surprises
labels: fine | breaks the promise

The base class says: "`price()` gives a price above 0, and never throws." Which overrides are fine?

```pairs
Gives the price from a table that only has values above 0 => fine | It keeps everything
Gives -1 when the exchange is closed => breaks the promise | Callers multiply with it and get a wrong value
Gives the last known price when the exchange is closed => fine | Above 0, and no exception
Throws when there is no connection => breaks the promise | Nobody has a catch for something that never happens
Gives the price rounded to cents, at least 0.01 => fine | It gives a little more than was promised
```

### Question
Read the sentence of the base class, and look for one case in which the override does not keep it.

### Logic
1. The result has to be above 0 in all cases.
2. No exceptions.
3. Everything else is free.

### Code
If "closed" is a real case, the promise is wrong, not the child. Change it for everybody: give back an optional price.

## Turn the arrow around
medium | 8 | dependency inversion
part: I and D: small promises, from outside

This class can only be tested between 9 and 17 o'clock. Give it a promise instead of the real clock. Write an interface `Clock` with `hour()`, and a class `Desk` that gets a clock and whose `open()` is true from 9 to before 17. Then write `FixedClock` for tests, made with an hour. In C#: `IClock` with `int Hour { get; }`, `TradingDesk` with the property `Open`, and `FixedClock`.

```cpp head
class Clock {
public:
    virtual ~Clock() = default;
    virtual int hour() const = 0;
};
class FixedClock : public Clock {
public:
    explicit FixedClock(int hour);
    int hour() const override;
};
class Desk {
public:
    explicit Desk(const Clock& clock);
    bool open() const;
};
```
```cpp tests
FixedClock nine(9), five(17), four(16), night(3);
Desk(nine).open() == true
Desk(four).open() == true
Desk(five).open() == false
Desk(night).open() == false
std::is_abstract_v<Clock>
```
```cs head
public interface IClock
{
    int Hour { get; }
}
public class FixedClock : IClock
{
    public FixedClock(int hour) { ... }
}
public class TradingDesk
{
    public TradingDesk(IClock clock) { ... }
    public bool Open => ...;
}
```
```cs tests
new TradingDesk(new FixedClock(9)).Open == true
new TradingDesk(new FixedClock(16)).Open == true
new TradingDesk(new FixedClock(17)).Open == false
new TradingDesk(new FixedClock(3)).Open == false
typeof(IClock).IsInterface
```

### Question
What exactly does the desk want to know from the outside world? How small can the promise be?

### Logic
1. The promise has one method: the hour.
2. The desk keeps a reference to a clock and asks it each time.
3. The clock for tests always gives the same hour.

### Code
```cpp
class Clock {
public:
    virtual ~Clock() = default;
    virtual int hour() const = 0;
};

class FixedClock : public Clock {
    int hour_;
public:
    explicit FixedClock(int hour) : hour_(hour) {}
    int hour() const override { return hour_; }
};

class Desk {
    const Clock& clock_;
public:
    explicit Desk(const Clock& clock) : clock_(clock) {}
    bool open() const { return clock_.hour() >= 9 && clock_.hour() < 17; }
};
```
```cs
public interface IClock
{
    int Hour { get; }
}

public class FixedClock(int hour) : IClock
{
    public int Hour => hour;
}

public class TradingDesk(IClock clock)
{
    public bool Open => clock.Hour >= 9 && clock.Hour < 17;
}
```
In a backtest the same trick lets a year pass in a second: the clock is moved by the data, not by the wall. .NET even has a ready-made promise for it, `TimeProvider`.

## How small is small enough
easy | 4 | interface segregation
kind: choice
part: I and D: small promises, from outside

A broker class can place orders, cancel them, and give the account balance. Three other classes use it: a strategy (places and cancels), a report (balance) and a watchdog (only cancels). How do you cut the promises?

```choices
+ Three small ones: place, cancel and balance | The watchdog cannot place an order, not even by mistake
- One interface with all three methods for everybody | The watchdog could trade, and every fake needs all methods
- No interface, all three take the broker class itself | Then none of them can be tested without a real broker
- A copy of the broker class for each user | Three copies of the same code, and three places to repair
```

### Question
Look at each user. Which methods would it be better off not having?

### Logic
1. Cut along the users, not along the class.
2. The broker keeps all three promises. In C# and C++ one class can do that.

### Code
For anything that can cost money, small promises are a safety measure too. What a class cannot call, it cannot call by mistake.
