---
title: OOP interview
about: The questions that always come, traps to read aloud, and design tasks against the clock
minutes: 45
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

1. Is there a **copy** where you expect the original? Look for a missing `&` in C++, and for a `struct` in C#. In Python it is the other way round: do two names mean the same object?
2. Is the function **virtual**? If not, the type of the variable decides. In Python it always is.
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
```py run same
class Order:
    def fee(self):
        return 1

class Special(Order):
    def Fee(self):
        return 9

o = Special()
print(o.fee())
```
```out
1
```

In all of them it looks as if the 9 would come. In C++ the `const` makes it a different function, in C# the `long` does, and in Python a capital letter is enough. The C++ compiler at least warns here, C# says nothing. The word `override` would have turned both into an error.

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

## In Python: what they ask

| Question | A short, good answer |
|---|---|
| What is `self`? | The object in front of the dot. Python hands it over as the first argument |
| `is` or `==`? | The very same object, or equal content. `is` only for `None` |
| Why not `def f(x=[])`? | The list is made once, when the function is defined, and all calls share it |
| `@classmethod` or `@staticmethod`? | The first gets the class, and is mostly used to make objects in another way. The second gets nothing, and is a plain function that lives in the class |
| `_x` or `__x`? | Private by agreement. Or renamed by Python, so that a child cannot hit it by accident |
| `__str__` or `__repr__`? | For people, or for programmers. In a list, Python shows `__repr__` |
| What is the MRO? | The order in which classes are searched for a name. `super()` means the next one in it |
| What is duck typing? | What counts is what an object can do, not which class it has |
| `ABC` or `Protocol`? | A base class with gaps that must be filled. Or a list of methods that a type checker looks for, without a common base |
| What is `__slots__` for? | A fixed list of fields. Less memory for millions of small objects, and an error for a misspelled field |
| `__init__` or `__new__`? | `__new__` makes the object, `__init__` fills it. You nearly never write the first one |

And one example to read aloud. Three classic traps are in it:

```py run
class Desk:
    names = []
    limit = 100

    def __init__(self, name):
        self.names.append(name)
        self.limit += 1

a, b = Desk("a"), Desk("b")
print(a.names, a.limit, Desk.limit)
print(a.names is b.names)
```
```out
['a', 'b'] 101 100
True
```

`names` is one shared list, and `append` changes it for all. `self.limit += 1` makes a field of its own in each object, and the shared 100 stays as it was. The two lines look alike, and do opposite things.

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

```py head
class Deck:
    def shuffle(self, rnd): ...
    def deal(self): ...
    def left(self): ...
```

```py tests
d = Deck()
d.left() == 52
d.deal() == 51
d.deal() == 50
d.left() == 50
e = Deck()
e.shuffle(lambda n: 0)
e.deal() == 0
e.deal() == 51
state = [1]
def rnd(n):
    state[0] = state[0] * 7 % 101
    return state[0] % n

f = Deck()
f.shuffle(rnd)
seen = {f.deal() for _ in range(52)}
len(seen) == 52
f.deal() == -1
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
```py
class Deck:
    def __init__(self):
        self._cards = list(range(52))

    def shuffle(self, rnd):
        c = self._cards
        for i in range(len(c) - 1, 0, -1):
            j = rnd(i + 1)
            c[i], c[j] = c[j], c[i]

    def deal(self):
        return self._cards.pop() if self._cards else -1

    def left(self):
        return len(self._cards)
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

```py given
class Memory:
    def __init__(self):
        self.lines = []

    def write(self, line):
        self.lines.append(line)
```

```py head
class Logger:
    def add(self, sink, level): ...
    def log(self, level, text): ...
```

```py tests
log = Logger()
log.log(3, "nobody") == 0
everything, errors = Memory(), Memory()
log.add(everything, 1)
log.add(errors, 3)
log.log(1, "start") == 1
log.log(2, "slow") == 1
log.log(3, "down") == 2
everything.lines == ["info: start", "warning: slow", "error: down"]
errors.lines == ["error: down"]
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
```py
class Logger:
    NAMES = {1: "info", 2: "warning", 3: "error"}

    def __init__(self):
        self._targets = []

    def add(self, sink, level):
        self._targets.append((sink, level))

    def log(self, level, text):
        line = f"{self.NAMES[level]}: {text}"
        count = 0
        for sink, wanted in self._targets:
            if wanted <= level:
                sink.write(line)
                count += 1
        return count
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

```py head
class Elevator:
    def request(self, floor): ...
    def step(self): ...
```

```py tests
e = Elevator()
e.step() == -1
e.request(5)
e.request(2)
e.request(5)
e.request(0)
e.step() == 2
e.request(1)
e.request(3)
e.step() == 3
e.step() == 5
e.step() == 1
e.request(4)
e.request(0)
e.step() == 0
e.step() == 4
e.step() == -1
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
```py
class Elevator:
    def __init__(self):
        self._stops = set()
        self._floor = 0
        self._up = True

    def request(self, floor):
        if floor != self._floor:
            self._stops.add(floor)

    def step(self):
        if not self._stops:
            return -1
        above = [s for s in self._stops if s > self._floor]
        below = [s for s in self._stops if s < self._floor]
        if not (above if self._up else below):
            self._up = not self._up
        self._floor = min(above) if self._up else max(below)
        self._stops.remove(self._floor)
        return self._floor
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

## Three desks and a list
medium | 5 | class attribute, copies, python
kind: trace
part: In Python: what they ask

What does this print?

```py trace
class Book:
    fees = {"buy": 1}

    def __init__(self, fills=None):
        self.fills = fills or []

    def add(self, x):
        self.fills.append(x)
        self.fees["buy"] += 1

mine = [5]
empty = []
a = Book(mine)
b = Book(empty)
a.add(6)
b.add(7)
print(len(mine), len(empty), a.fees["buy"], Book.fees["buy"])
```
```out
2 0 3 3
```

### Question
Which lists do a and b work with? Look closely at `fills or []`: when does it take the right side?

### Logic
1. a gets the list `mine` itself, so the 6 lands there too: length 2.
2. An empty list counts as false. So b gets a new list, and `empty` stays empty.
3. `self.fees["buy"] += 1` changes the shared dictionary, because the assignment goes into the dictionary and not to `self`. Two calls: 3.

### Code
`fills or []` is a well-known trap. For "nothing was given", ask exactly that: `[] if fills is None else fills`.

## Sometimes right, sometimes wrong
easy | 4 | identity, python
kind: bug
part: In Python: what they ask

`done()` works in every test at the desk, but not with a status that was read from a message. Click the line with the mistake, then repair the class.

```py buggy
class Order:
    def __init__(self, status="new"):
        self.status = status

    def done(self):
        return self.status is "filled" #!bug
```
```py tests
from_wire = "".join(["fil", "led"])
Order("filled").done() == True
Order(from_wire).done() == True
Order().done() == False
```

### Question
Does the line ask for the same text, or for the same object?

### Logic
1. `is` asks for the same object.
2. Python often keeps equal short texts from the source code only once, so the test works by luck.
3. A text that is put together while the program runs is a new object with the same content.
4. `==` compares the content.

### Code
```py
class Order:
    def __init__(self, status="new"):
        self.status = status

    def done(self):
        return self.status == "filled"
```
Newer versions of Python give a warning for `is` with a fixed text. Better still is an `Enum`: each value exists only once there, so `is` is right, and a misspelled status is an error.

## A cache that forgets
hard | 12 | design, cache, python
part: Design tasks that come up

Write a class `Cache`, made with the seconds that a value stays valid, and with a function `clock` that gives the time in seconds. `get(key, load)` gives the value of the key. If there is none, or if it is as old as the limit or older, it calls `load(key)`, keeps the result and gives it back. If `load` raises an exception and there is an old value, the old value is given back. Without an old value, the exception goes on to the caller. `len(cache)` gives the number of keys.

```py head
class Cache:
    def __init__(self, seconds, clock): ...
    def get(self, key, load): ...
    def __len__(self): ...
```
```py tests
now, calls = [0], []
def load(key):
    calls.append(key)
    return f"{key} at {now[0]}"

def broken(key):
    calls.append(key)
    raise ConnectionError("no line")

c = Cache(10, lambda: now[0])
c.get("a", load) == "a at 0"
now[0] = 9
c.get("a", load) == "a at 0"
len(calls) == 1
now[0] = 10
c.get("a", load) == "a at 10"
len(calls) == 2
now[0] = 25
c.get("a", broken) == "a at 10"
raises(ConnectionError, c.get, "b", broken)
len(c) == 1
c.get("a", load) == "a at 25" # an old value given in need must not count as fresh
c.get("n", lambda key: None) is None
len(c) == 2
```

### Question
What do you have to keep for each key? In which of the cases must the stored time not change?

### Logic
1. A dictionary from the key to a pair: the time and the value.
2. If the pair is there and younger than the limit, give the value.
3. Otherwise call `load` inside a `try`. If it works, store the new pair.
4. If it fails and there is an old pair, give its value, and leave its time alone. The next call then tries again.
5. Ask whether the key is in the dictionary, not whether the value is `None`. `None` may be a real value.

### Code
```py
class Cache:
    def __init__(self, seconds, clock):
        self._seconds = seconds
        self._clock = clock
        self._kept = {}

    def get(self, key, load):
        now = self._clock()
        if key in self._kept:
            time, value = self._kept[key]
            if now - time < self._seconds:
                return value
        try:
            value = load(key)
        except Exception:
            if key in self._kept:
                return self._kept[key][1]
            raise
        self._kept[key] = (now, value)
        return value

    def __len__(self):
        return len(self._kept)
```
Giving out an old value has a name: "stale if error". For a company name that is fine, for a price in a trading program it may be a disaster. Say that in the interview. A good design would let the caller decide.
