---
title: OOP interview
about: The questions that always come, traps to read aloud, and design tasks against the clock
minutes: 40
---
This lesson is training, not theory. Everything here appeared in the lessons before. Take a clock: one minute for a spoken answer, two for a trap, twenty for a design task. And speak aloud, also when you are alone. Knowing something and saying it well are two different skills.

## The classic questions

Cover the right column, answer aloud, then compare.

| Question | A short, good answer |
|---|---|
| What are the four pillars? | **Encapsulation**: data is hidden behind methods that keep its rules. **Abstraction**: depend on what something can do. **Inheritance**: take over and extend. **Polymorphism**: one call, and each object answers in its own way |
| Class or object? | The plan, and the thing built from it |
| Abstract class or interface? | Common code and data for relatives, or a pure promise for anybody |
| Overload or override? | Same name with other parameters, chosen when compiling. Or a replaced virtual function, chosen while running |
| Why composition over inheritance? | A field can be exchanged and hides its details. A base class is fixed, and every child depends on it |
| What is the diamond problem? | Two bases with a common base, so the common part is there twice. Virtual inheritance in C++, impossible with classes in C# |
| Why a virtual destructor? | Otherwise deleting through a base pointer leaves the derived part behind |
| Struct or class in C#? | Copied by value or shared by reference. Struct for small values that never change |

Every answer has the same shape: **one sentence, one example, one limit.** "Polymorphism means that the object decides which function runs. For example, a list of orders, and each works out its own fee. In the hottest loop I would avoid it, because the call cannot be inlined."

## Read before you run

Before you say what a piece of code prints, go through this list:

1. Is there a **copy** where you expect the original? Look for a missing `&` in C++, and for a `struct` in C#.
2. Is the function **virtual**? If not, the type of the variable decides.
3. Does it say **override**? If not, compare the heads: `const`, parameter types, spelling.
4. In which **order** are the parts built and destroyed?
5. Is something **static**, and therefore shared?

```cpp run
#include <iostream>

class Order {
public:
    virtual ~Order() = default;
    virtual int fee() { return 1; }
};
class Special : public Order {
public:
    int fee() const { return 9; }
};

int main() {
    Special s;
    Order& o = s;
    std::cout << o.fee() << "\n";
}
```
```out
line 10: warning: 'Special::fee' hides overloaded virtual function
1
```
```cs run same
Order o = new Special();
Console.WriteLine(o.Fee(1));

class Order
{
    public virtual int Fee(int n) => 1;
}
class Special : Order
{
    public int Fee(long n) => 9;
}
```
```out
1
```

In both languages it looks as if the 9 would come. In C++ the `const` makes it a different function, in C# the `long` does. The C++ compiler at least warns here, C# says nothing. The word `override` would have turned both into an error.

## Design tasks that come up

These are asked again and again. For each one, know the main classes and the one hard point:

| Task | Main classes | The hard point |
|---|---|---|
| Parking garage | Garage, Ticket, Tariff | Prices that change |
| Elevator | Elevator, Request, Scheduler | Who goes where next |
| Deck of cards | Card, Deck, Hand | A fair shuffle, no card twice |
| Library | Book, Member, Loan | Who has what, and until when |
| Order book | Order, Level, Book | Best price at once, first come first served |
| Logger | Logger, Sink, Formatter | Several targets without changing the logger |
| Cache | Cache, eviction rule | Everything in constant time |

# Practice

## The word for it
easy | 4 | pillars
kind: match
part: The classic questions
labels: encapsulation | abstraction | inheritance | polymorphism

Which of the four is it?

```pairs
The balance can only be changed through deposit and withdraw => encapsulation | The data is locked in, and the methods keep the rule
A strategy asks for "somebody who gives prices" and does not care who => abstraction | It depends on the promise, not on the class
LimitOrder takes over symbol and quantity from Order => inheritance | It takes over and adds
order.fee() gives another result for each kind of order => polymorphism | One call, many answers
The list inside a portfolio is given out for reading only => encapsulation | Nobody can change the inside from outside
```

### Question
Is it about hiding, about depending on a promise, about taking over, or about different answers?

### Logic
1. Hiding data behind rules: encapsulation.
2. Leaving out how it is done: abstraction.
3. Taking over: inheritance. Different answers to the same call: polymorphism.

### Code
Encapsulation and abstraction are mixed up most often. The first one protects the inside. The second one frees the outside from having to know it.

## A better answer
medium | 4 | interview
kind: choice
part: The classic questions

"Would you use inheritance here?" The task: a `CsvReport` and a `PdfReport` share the way the numbers are collected, and differ only in the output. Which answer is the strongest?

```choices
+ I would hand the output in as a strategy, so collecting and writing can change separately | It names the decision, the reason, and what it is good for
- Yes, because both are reports | It names a fact, but no consequence
- No, inheritance is bad | A rule without a reason
- Yes, with a base class and five levels, so that everything can be extended | It prepares for wishes that nobody has
```

### Question
Which answer says what gets easier because of the decision?

### Logic
1. An interviewer listens for the reason and not for the word.
2. Two things that change for different reasons belong into two objects.

### Code
Inheritance with a gap (`write()`) would work as well. If you say that, too, and then explain your choice, the answer is perfect.

## The missing word
medium | 5 | override, const
kind: trace
part: Read before you run

What does this print?

```cpp trace
#include <iostream>

struct Base {
    virtual ~Base() = default;
    virtual void a() const { std::cout << "A"; }
    virtual void b() const { std::cout << "B"; }
    void c() const { std::cout << "C"; }
    void all() const { a(); b(); c(); }
};
struct Child : Base {
    void a() const override { std::cout << "x"; }
    void b() { std::cout << "y"; }
    void c() const { std::cout << "z"; }
};

int main() {
    Child child;
    child.all();
    std::cout << " ";
    child.b();
    child.c();
    std::cout << "\n";
}
```
```out
xBC yz
```

### Question
`all` stands in Base. Which of the three calls in it end up in Child?

### Logic
1. `a` is virtual and really replaced: x.
2. `b` in Child has no `const`, so it is another function. Base keeps B.
3. `c` is not virtual, so inside Base it is C.
4. From outside, `child.b()` and `child.c()` find the versions of Child: y and z.

### Code
A base class that calls its own virtual functions, as `all` does, is the template method. Only one of the three was really replaced here.

## Copies in a list
medium | 5 | struct, class, C#
kind: trace
part: Read before you run

What does this C# program print?

```cs trace
var a = new List<P> { new(1), new(2) };
var b = new List<P>(a);
b[0].X = 9;
b.Add(new P(3));
var s = new S { X = 1 };
var t = s;
t.X = 5;
object o = s;
s.X = 7;
Console.WriteLine($"{a[0].X} {a.Count} {b.Count} {s.X} {t.X} {((S)o).X}");

class P(int x) { public int X = x; }
struct S { public int X; }
```
```out
9 2 3 7 5 1
```

### Question
Three different kinds of copies are made here. What exactly is copied each time?

### Logic
1. `new List<P>(a)` copies the list, but the elements are references. Both lists share the two objects.
2. `t = s` copies the struct.
3. `object o = s` puts a copy into a box. Later changes to s do not reach it.

### Code
The first one is called a shallow copy. If you want independent objects, you have to copy each element as well.

## A deck of cards
medium | 12 | design, classes
part: Design tasks that come up

Write a class `Deck` with the 52 cards 0 to 51. `shuffle(rnd)` mixes them fairly: `rnd(n)` is a function that gives a random number from 0 to n - 1. Use the Fisher-Yates way: for i from 51 down to 1, swap the card at place i with the one at place `rnd(i + 1)`. `deal()` gives the last card and removes it. On an empty deck it gives -1. `left()` gives the number of cards. In C#: `Shuffle`, `Deal`, `Left`.

```cpp given
#include <functional>
#include <numeric>
#include <set>
#include <utility>
#include <vector>
```
```cpp head
class Deck {
public:
    Deck();
    void shuffle(const std::function<int(int)>& rnd);
    int deal();
    int left() const;
};
```
```cpp tests
Deck d;
d.left() == 52
d.deal() == 51
d.deal() == 50
d.left() == 50
Deck e;
e.shuffle([](int) { return 0; });
e.deal() == 0
e.deal() == 51
std::set<int> seen;
Deck f;
int x = 1;
f.shuffle([&](int n) { x = x * 7 % 101; return x % n; });
for (int i = 0; i < 52; ++i) seen.insert(f.deal());
seen.size() == 52
f.deal() == -1
```
```cs head
public class Deck
{
    public void Shuffle(Func<int, int> rnd) { ... }
    public int Deal() { ... }
    public int Left => ...;
}
```
```cs tests
var d = new Deck();
d.Left == 52
d.Deal() == 51
d.Deal() == 50
d.Left == 50
var e = new Deck();
e.Shuffle(n => 0);
e.Deal() == 0
e.Deal() == 51
var f = new Deck();
int x = 1;
f.Shuffle(n => { x = x * 7 % 101; return x % n; });
HashSet<int> seen = [];
for (int i = 0; i < 52; i++) seen.Add(f.Deal());
seen.Count == 52
f.Deal() == -1
```

### Question
Why does the random function come in from outside? And why does the limit get smaller with i?

### Logic
1. The constructor fills a list with 0 to 51.
2. Shuffle: for i from the last place down to 1, swap place i with a random place from 0 to i.
3. `deal` takes from the end, because that is cheap in a list.

### Code
```cpp
class Deck {
    std::vector<int> cards_;

public:
    Deck() : cards_(52) { std::iota(cards_.begin(), cards_.end(), 0); }

    void shuffle(const std::function<int(int)>& rnd) {
        for (int i = std::ssize(cards_) - 1; i > 0; --i) std::swap(cards_[i], cards_[rnd(i + 1)]);
    }

    int deal() {
        if (cards_.empty()) return -1;
        int card = cards_.back();
        cards_.pop_back();
        return card;
    }

    int left() const { return cards_.size(); }
};
```
```cs
public class Deck
{
    readonly List<int> cards = Enumerable.Range(0, 52).ToList();

    public int Left => cards.Count;

    public void Shuffle(Func<int, int> rnd)
    {
        for (int i = cards.Count - 1; i > 0; i--)
        {
            int j = rnd(i + 1);
            (cards[i], cards[j]) = (cards[j], cards[i]);
        }
    }

    public int Deal()
    {
        if (cards.Count == 0) return -1;
        int card = cards[^1];
        cards.RemoveAt(cards.Count - 1);
        return card;
    }
}
```
If you swap each card with a random one of **all** 52 places, some orders come more often than others. This is a well-known trap. The function from outside makes the shuffle testable, as you see in the checks.

## A logger with several targets
hard | 15 | design, open closed
part: Design tasks that come up

`Sink` is given and promises `write(line)`. Write a class `Logger`. `add(sink, level)` adds a target that wants messages from this level on (1 = info, 2 = warning, 3 = error). `log(level, text)` sends `"info: text"`, `"warning: text"` or `"error: text"` to every target whose level is at most the level of the message. It gives the number of targets that got it. In C#: `ISink`, `Write`, `Add`, `Log`.

```cpp given
#include <string>
#include <vector>

class Sink {
public:
    virtual ~Sink() = default;
    virtual void write(const std::string& line) = 0;
};
class Memory : public Sink {
public:
    std::vector<std::string> lines;
    void write(const std::string& line) override { lines.push_back(line); }
};
```
```cpp head
class Logger {
public:
    void add(Sink& sink, int level);
    int log(int level, const std::string& text);
};
```
```cpp tests
Logger l;
l.log(3, "nobody") == 0
Memory all, errors;
l.add(all, 1);
l.add(errors, 3);
l.log(1, "start") == 1
l.log(2, "slow") == 1
l.log(3, "down") == 2
all.lines == {"info: start", "warning: slow", "error: down"}
errors.lines == {"error: down"}
```
```cs given
public interface ISink
{
    void Write(string line);
}
public class Memory : ISink
{
    public List<string> Lines = [];
    public void Write(string line) => Lines.Add(line);
}
```
```cs head
public class Logger
{
    public void Add(ISink sink, int level) { ... }
    public int Log(int level, string text) { ... }
}
```
```cs tests
var l = new Logger();
l.Log(3, "nobody") == 0
Memory all = new(), errors = new();
l.Add(all, 1);
l.Add(errors, 3);
l.Log(1, "start") == 1
l.Log(2, "slow") == 1
l.Log(3, "down") == 2
all.Lines == ["info: start", "warning: slow", "error: down"]
errors.Lines == ["error: down"]
```

### Question
Who knows the wanted level: the message, the target, or the logger? What has to be kept together in the list?

### Logic
1. Keep a list of pairs: target and level.
2. Build the line once, from the name of the level and the text.
3. Go through the list, write to those whose level is not above that of the message, and count.

### Code
```cpp
class Logger {
    struct Target { Sink* sink; int level; };
    std::vector<Target> targets_;

public:
    void add(Sink& sink, int level) { targets_.push_back({&sink, level}); }

    int log(int level, const std::string& text) {
        static const char* names[] = {"", "info: ", "warning: ", "error: "};
        const std::string line = names[level] + text;
        int count = 0;
        for (const Target& t : targets_) {
            if (t.level > level) continue;
            t.sink->write(line);
            ++count;
        }
        return count;
    }
};
```
```cs
public class Logger
{
    readonly List<(ISink Sink, int Level)> targets = [];

    public void Add(ISink sink, int level) => targets.Add((sink, level));

    public int Log(int level, string text)
    {
        string name = level switch { 1 => "info", 2 => "warning", _ => "error" };
        int count = 0;
        foreach (var t in targets)
        {
            if (t.Level > level) continue;
            t.Sink.Write($"{name}: {text}");
            count++;
        }
        return count;
    }
}
```
A file, the screen or a mail are new sinks, and the logger never changes. The next question will be: "What if a sink is slow?" Then put a queue and a thread of its own behind that sink, as a decorator.

## Who goes first
hard | 15 | design, priority
part: Design tasks that come up

Write a class `Elevator` for one cabin that starts at floor 0. `request(floor)` adds a stop. Asking twice for the same floor counts once. `step()` moves to the next stop and gives its floor, or -1 when there is none. It works like this: go on in the current direction as long as there are stops in it, always to the nearest one. If there are none, turn around. It starts upwards. A request for the floor where the cabin stands is ignored. In C#: `Request`, `Step`.

```cpp given
#include <iterator>
#include <set>
```
```cpp head
class Elevator {
public:
    void request(int floor);
    int step();
};
```
```cpp tests
Elevator e;
e.step() == -1
e.request(5);
e.request(2);
e.request(5);
e.request(0);
e.step() == 2
e.request(1);
e.request(3);
e.step() == 3
e.step() == 5
e.step() == 1
e.request(4);
e.request(0);
e.step() == 0
e.step() == 4
e.step() == -1
```
```cs head
public class Elevator
{
    public void Request(int floor) { ... }
    public int Step() { ... }
}
```
```cs tests
var e = new Elevator();
e.Step() == -1
e.Request(5);
e.Request(2);
e.Request(5);
e.Request(0);
e.Step() == 2
e.Request(1);
e.Request(3);
e.Step() == 3
e.Step() == 5
e.Step() == 1
e.Request(4);
e.Request(0);
e.Step() == 0
e.Step() == 4
e.Step() == -1
```

### Question
Which structure keeps the stops sorted, without duplicates, and finds the nearest one above or below?

### Logic
1. The state: the floor, the direction, and a sorted set of stops.
2. Upwards: the smallest stop above the floor. Downwards: the largest stop below it.
3. If there is none in this direction, turn around and look again. If there is none at all, the answer is -1.
4. Move there and remove the stop.

### Code
```cpp
class Elevator {
    std::set<int> stops_;
    int floor_ = 0;
    bool up_ = true;

public:
    void request(int floor) {
        if (floor != floor_) stops_.insert(floor);
    }

    int step() {
        if (stops_.empty()) return -1;
        auto above = stops_.upper_bound(floor_);
        if (up_ && above == stops_.end()) up_ = false;
        else if (!up_ && above == stops_.begin()) up_ = true;
        auto next = up_ ? above : std::prev(above);
        floor_ = *next;
        stops_.erase(next);
        return floor_;
    }
};
```
```cs
public class Elevator
{
    readonly SortedSet<int> stops = [];
    int floor;
    bool up = true;

    public void Request(int floor)
    {
        if (floor != this.floor) stops.Add(floor);
    }

    int? Nearest() => up
        ? stops.Where(s => s > floor).Select(s => (int?)s).Min()
        : stops.Where(s => s < floor).Select(s => (int?)s).Max();

    public int Step()
    {
        if (stops.Count == 0) return -1;
        if (Nearest() == null) up = !up;
        floor = Nearest()!.Value;
        stops.Remove(floor);
        return floor;
    }
}
```
Because the current floor is never in the set, everything in it is either above or below. Such a small rule makes the rest simple. Old hard disks moved their heads in the same way, and the method is called the elevator algorithm there.

## Say what is wrong
medium | 7 | review, encapsulation
kind: bug
part: Read before you run

A class for the last trade of each symbol. When two strategies share it, one of them suddenly sees changes that it did not make. Click the line with the mistake, then repair the class so that callers get a copy they can change freely.

```cs buggy
public class Trade
{
    public string Symbol = "";
    public int Quantity;
}

public class LastTrades
{
    readonly Dictionary<string, Trade> last = [];

    public void Set(string symbol, int quantity)
    {
        last[symbol] = new Trade { Symbol = symbol, Quantity = quantity };
    }

    public Trade? Get(string symbol)
    {
        if (!last.TryGetValue(symbol, out var t)) return null;
        return t; //!bug
    }
}
```
```cs tests
var l = new LastTrades();
l.Set("AAPL", 100);
var mine = l.Get("AAPL")!;
mine.Quantity = 5;
l.Get("AAPL")!.Quantity == 100
l.Get("AAPL")!.Symbol == "AAPL"
l.Get("MSFT") == null
```

### Question
How many `Trade` objects are there after `Set` and two calls of `Get`?

### Logic
1. There is one object, and everybody gets a reference to it.
2. Whoever changes it changes it for all.
3. Hand out a new object with the same values.

### Code
```cs
public class Trade
{
    public string Symbol = "";
    public int Quantity;
}

public class LastTrades
{
    readonly Dictionary<string, Trade> last = [];

    public void Set(string symbol, int quantity)
    {
        last[symbol] = new Trade { Symbol = symbol, Quantity = quantity };
    }

    public Trade? Get(string symbol)
    {
        if (!last.TryGetValue(symbol, out var t)) return null;
        return new Trade { Symbol = t.Symbol, Quantity = t.Quantity };
    }
}
```
The better way in the long run: `public record Trade(string Symbol, int Quantity);`. What cannot be changed may be shared without fear.
