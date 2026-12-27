---
title: Patterns that connect
about: Observer, state, command, decorator and adapter: how objects talk without being glued together
minutes: 30
---
The last lesson was about making and choosing objects. This one is about objects that work together without knowing much about each other. Trading programs are full of these five.

| Pattern | The problem | Where you meet it |
|---|---|---|
| Observer | Many want to know when something happens | A new price arrives |
| State | An object behaves differently in each phase | The life of an order |
| Command | An action should be kept, repeated or taken back | Undo, order log |
| Decorator | Add something around an object without changing it | Logging, limits, retries |
| Adapter | Two things fit in content, but not in form | A foreign library |

## Observer: tell everyone who asked

The feed should not know the strategy, the screen and the recorder. It only keeps a list of functions, and calls them all when a price comes in:

```cpp run
#include <functional>
#include <iostream>
#include <vector>

class Feed {
    std::vector<std::function<void(int)>> listeners_;
public:
    void on_price(std::function<void(int)> f) { listeners_.push_back(f); }
    void publish(int price) {
        for (auto& f : listeners_) f(price);
    }
};

int main() {
    Feed feed;
    int high = 0;
    feed.on_price([&](int p) { if (p > high) high = p; });
    feed.on_price([](int p) { std::cout << "got " << p << "\n"; });
    feed.publish(101);
    feed.publish(99);
    std::cout << "high " << high << "\n";
}
```
```out
got 101
got 99
high 101
```
```cs run same
var feed = new Feed();
int high = 0;
feed.PriceCame += p => high = Math.Max(high, p);
feed.PriceCame += p => Console.WriteLine($"got {p}");
feed.Publish(101);
feed.Publish(99);
Console.WriteLine($"high {high}");

class Feed
{
    public event Action<int>? PriceCame;
    public void Publish(int price) => PriceCame?.Invoke(price);
}
```
```out
got 101
got 99
high 101
```

C# has this pattern built in: `event`. With `+=` you sign up, with `-=` you leave. `?.Invoke` avoids the exception when nobody has signed up.

The classic mistake: somebody signs up and is thrown away later, but never leaves the list. In C++ the feed then calls a function of an object that is gone. In C# the feed keeps the object alive for ever, which is the most common memory leak there.

## State: each phase in its own class

You have already written an order with a status and an `if` in every method. That is fine for four states. With ten states and rules in each of them, each state becomes a class, which knows what is allowed and what comes next. In between there is a very useful simple form: a table of the allowed steps.

```cpp run
#include <iostream>
#include <map>
#include <set>
#include <string>

class Order {
    static inline const std::map<std::string, std::set<std::string>> next_ = {
        {"new", {"sent", "cancelled"}},
        {"sent", {"filled", "cancelled"}},
    };
    std::string state_ = "new";
public:
    bool go(const std::string& to) {
        auto from = next_.find(state_);
        if (from == next_.end() || !from->second.contains(to)) return false;
        state_ = to;
        return true;
    }
    const std::string& state() const { return state_; }
};

int main() {
    Order o;
    std::cout << o.go("filled") << o.go("sent") << o.go("filled") << o.go("cancelled") << " " << o.state() << "\n";
}
```
```out
0110 filled
```
```cs run same
var o = new Order();
Console.WriteLine($"{o.Go("filled")} {o.Go("sent")} {o.Go("filled")} {o.Go("cancelled")} {o.State}");

class Order
{
    static readonly Dictionary<string, string[]> next = new()
    {
        ["new"] = ["sent", "cancelled"],
        ["sent"] = ["filled", "cancelled"],
    };
    public string State { get; private set; } = "new";

    public bool Go(string to)
    {
        if (!next.TryGetValue(State, out var allowed) || !allowed.Contains(to)) return false;
        State = to;
        return true;
    }
}
```
```out
False True True False filled
```

All rules stand in one table that you can read, print and show to others. What is not in it is not allowed.

## Command: an action you can keep

If an action is an object, you can put it into a list, send it, repeat it, or take it back. For undo, each command knows two things: how to do it and how to reverse it.

```cpp run
#include <functional>
#include <iostream>
#include <vector>

struct Command { std::function<void()> run, undo; };

int main() {
    int position = 0;
    std::vector<Command> done;
    auto trade = [&](int q) {
        Command c{[&, q] { position += q; }, [&, q] { position -= q; }};
        c.run();
        done.push_back(c);
    };
    trade(100);
    trade(-30);
    std::cout << position << " ";
    done.back().undo();
    done.pop_back();
    std::cout << position << "\n";
}
```
```out
70 100
```
```cs run same
int position = 0;
Stack<(Action Run, Action Undo)> done = new();

void Trade(int q)
{
    (Action Run, Action Undo) c = (() => position += q, () => position -= q);
    c.Run();
    done.Push(c);
}

Trade(100);
Trade(-30);
Console.Write($"{position} ");
done.Pop().Undo();
Console.WriteLine(position);
```
```out
70 100
```

The last one done is the first one undone: the commands lie on a stack.

## Decorator and adapter: the same face, or another one

Both wrap an object. The difference:

- A **decorator** has the **same** promise as the object inside and adds something: it writes a log, counts, checks a limit.
- An **adapter** gives an object **another** promise, so that it fits where it did not fit before. Like the plug for your travels.

```cpp run
#include <iostream>
#include <string>

class Sender {
public:
    virtual ~Sender() = default;
    virtual void send(const std::string& text) = 0;
};
class Wire : public Sender {
public:
    void send(const std::string& text) override { std::cout << "wire: " << text << "\n"; }
};
class Counting : public Sender {
    Sender& inner_;
    int n_ = 0;
public:
    explicit Counting(Sender& inner) : inner_(inner) {}
    void send(const std::string& text) override { ++n_; inner_.send(text); }
    int count() const { return n_; }
};

int main() {
    Wire wire;
    Counting counted(wire);
    Sender& s = counted;
    s.send("buy");
    s.send("sell");
    std::cout << counted.count() << " sent\n";
}
```
```out
wire: buy
wire: sell
2 sent
```
```cs run same
var counted = new Counting(new Wire());
ISender s = counted;
s.Send("buy");
s.Send("sell");
Console.WriteLine($"{counted.Count} sent");

interface ISender
{
    void Send(string text);
}
class Wire : ISender
{
    public void Send(string text) => Console.WriteLine($"wire: {text}");
}
class Counting(ISender inner) : ISender
{
    public int Count { get; private set; }
    public void Send(string text)
    {
        Count++;
        inner.Send(text);
    }
}
```
```out
wire: buy
wire: sell
2 sent
```

The user of `Sender` does not notice anything. And because decorators have the same face, you can stack them: a log around a limit around the wire.

# Practice

## Which pattern helps
easy | 5 | patterns
kind: match
part: Decorator and adapter: the same face, or another one
labels: observer | state | command | decorator | adapter

Which one fits?

```pairs
Five screens should redraw when a new price arrives => observer | One tells, many listen
An order may be changed before it is sent, and never after it is filled => state | What is allowed depends on the phase
The user wants to take back the last three actions => command | Actions are kept as objects
A foreign library has getPx(), and your code asks for price() => adapter | The same content in another form
Every request should be written to a log, without touching the class that sends => decorator | The same promise with something added
```

### Question
What is the word in the task that gives it away: listening, phase, taking back, not fitting, or adding?

### Logic
1. Many react to one event: observer.
2. Rules per phase: state.
3. Keep or reverse actions: command.
4. Another promise: adapter. The same promise plus something: decorator.

### Code
In an interview, first describe the problem in your own words, and then add the name. Never the other way round.

## A feed with an exit
medium | 9 | observer
part: Observer: tell everyone who asked

Write a class `Feed`. `subscribe(f)` signs a function up and gives back a number. `unsubscribe(number)` signs it off again, and gives `false` if the number is unknown. `publish(price)` calls all that are signed up, in the order in which they signed up. In C#: `Subscribe`, `Unsubscribe`, `Publish`.

```cpp given
#include <functional>
#include <map>
#include <vector>
```
```cpp head
class Feed {
public:
    int subscribe(std::function<void(int)> f);
    bool unsubscribe(int number);
    void publish(int price);
};
```
```cpp tests
Feed feed;
std::vector<int> got;
int a = feed.subscribe([&](int p) { got.push_back(p); });
int b = feed.subscribe([&](int p) { got.push_back(p * 10); });
a != b
feed.publish(5);
got == {5, 50}
feed.unsubscribe(a) == true
feed.unsubscribe(a) == false
feed.publish(6);
got == {5, 50, 60}
feed.unsubscribe(b) == true
feed.publish(7);
got.size() == 3
```
```cs head
public class Feed
{
    public int Subscribe(Action<int> f) { ... }
    public bool Unsubscribe(int number) { ... }
    public void Publish(int price) { ... }
}
```
```cs tests
var feed = new Feed();
List<int> got = [];
int a = feed.Subscribe(p => got.Add(p));
int b = feed.Subscribe(p => got.Add(p * 10));
a != b
feed.Publish(5);
got == [5, 50]
feed.Unsubscribe(a) == true
feed.Unsubscribe(a) == false
feed.Publish(6);
got == [5, 50, 60]
feed.Unsubscribe(b) == true
feed.Publish(7);
got.Count == 3
```

### Question
You need a structure that finds an entry by its number and keeps the order of the numbers. Which one is that?

### Logic
1. Keep a counter for the next number.
2. Store number and function in a sorted map: `std::map` or `SortedDictionary`. Growing numbers mean the order of signing up.
3. `publish` goes through all of them.

### Code
```cpp
class Feed {
    std::map<int, std::function<void(int)>> listeners_;
    int next_ = 1;

public:
    int subscribe(std::function<void(int)> f) {
        listeners_[next_] = f;
        return next_++;
    }

    bool unsubscribe(int number) { return listeners_.erase(number) > 0; }

    void publish(int price) {
        for (auto& [number, f] : listeners_) f(price);
    }
};
```
```cs
public class Feed
{
    readonly SortedDictionary<int, Action<int>> listeners = [];
    int next = 1;

    public int Subscribe(Action<int> f)
    {
        listeners[next] = f;
        return next++;
    }

    public bool Unsubscribe(int number) => listeners.Remove(number);

    public void Publish(int price)
    {
        foreach (var f in listeners.Values.ToList()) f(price);
    }
}
```
What if a listener signs off while the feed is calling? The list changes while you go through it, and in C# that throws an exception. That is why the C# version goes through a copy. Mention this in an interview, it shows experience.

## Who is still listening
medium | 5 | observer, lifetime
kind: choice
part: Observer: tell everyone who asked

A window signs up at the price feed when it is opened. The user opens and closes 200 windows during the day. The feed lives until the evening. In C# nobody calls `-=`. What happens?

```choices
+ All 200 windows stay in memory, and each of them still handles every price | The feed holds a reference to each, so the garbage collector may not clear them away
- Nothing, closed windows are cleared away by the garbage collector | Only what nobody can reach is cleared away, and the feed can reach them
- The program stops with an exception at the first price | The objects still exist, so the calls work
- Only the last window gets prices | An event keeps all that signed up
```

### Question
Who still has a reference to a closed window?

### Logic
1. `+=` puts a reference to the window into the list of the feed.
2. As long as the feed lives and the list is not changed, the window can be reached.
3. So sign off when closing, for example in `Dispose`.

### Code
In C++ it is worse: the window is really gone, and the feed calls a function of it. There, let signing up give back an object that signs off in its destructor.

## An order with a table
medium | 8 | state
part: State: each phase in its own class

Write a class `Machine` that gets a table of allowed steps, and the first state. `go(to)` moves there if the step is allowed, and gives `true` or `false`. `state()` gives the state, `path()` gives all states so far, the first one included. In C#: `Go`, `State`, `Path`.

```cpp given
#include <map>
#include <set>
#include <string>
#include <vector>

using Table = std::map<std::string, std::set<std::string>>;
```
```cpp head
class Machine {
public:
    Machine(Table table, std::string first);
    bool go(const std::string& to);
    std::string state() const;
    std::vector<std::string> path() const;
};
```
```cpp tests
Machine m({{"red", {"green"}}, {"green", {"yellow"}}, {"yellow", {"red"}}}, "red");
m.go("yellow") == false
m.state() == "red"
m.go("green") == true
m.go("yellow") == true
m.go("red") == true
m.path() == {"red", "green", "yellow", "red"}
Machine end({}, "done");
end.go("red") == false
end.path() == {"done"}
```
```cs head
public class Machine
{
    public Machine(Dictionary<string, string[]> table, string first) { ... }
    public bool Go(string to) { ... }
    public string State => ...;
    public List<string> Path { get; }
}
```
```cs tests
var m = new Machine(new() { ["red"] = ["green"], ["green"] = ["yellow"], ["yellow"] = ["red"] }, "red");
m.Go("yellow") == false
m.State == "red"
m.Go("green") == true
m.Go("yellow") == true
m.Go("red") == true
m.Path == ["red", "green", "yellow", "red"]
var end = new Machine([], "done");
end.Go("red") == false
end.Path == ["done"]
```

### Question
If you store the path, do you still need to store the state?

### Logic
1. The state is the last element of the path, so one list is enough.
2. `go` looks up the state in the table. If it is not there, nothing is allowed.
3. If the step is allowed, add it to the path.

### Code
```cpp
class Machine {
    Table table_;
    std::vector<std::string> path_;

public:
    Machine(Table table, std::string first) : table_(table), path_{first} {}

    bool go(const std::string& to) {
        auto from = table_.find(path_.back());
        if (from == table_.end() || !from->second.contains(to)) return false;
        path_.push_back(to);
        return true;
    }

    std::string state() const { return path_.back(); }
    std::vector<std::string> path() const { return path_; }
};
```
```cs
public class Machine(Dictionary<string, string[]> table, string first)
{
    public List<string> Path { get; } = [first];
    public string State => Path[^1];

    public bool Go(string to)
    {
        if (!table.TryGetValue(State, out var allowed) || !allowed.Contains(to)) return false;
        Path.Add(to);
        return true;
    }
}
```
This class knows nothing about traffic lights or orders. The rules came in as data.

## Is a class per state worth it
easy | 4 | state, judgement
kind: choice
part: State: each phase in its own class

An order has three states and one rule: "cannot be cancelled when it is filled". What do you choose?

```choices
+ An enum and an if in cancel() | One rule in one place needs no machinery
- One class per state, three in total | Three classes and an interface for a single if
- A table of all allowed steps, read from a file | It pays off with many states and steps
- Two bool fields, filled and cancelled | Then an order can be both at once
```

### Question
How many rules depend on the state? In how many methods do they stand?

### Logic
1. One rule, one method: an `if` is enough.
2. When the same `if` over the state stands in several methods, use a table or classes.
3. Two bools allow four combinations, and one of them makes no sense.

### Code
The last choice is a frequent mistake in real code. An `enum` can only have one value at a time, and that is exactly what a state is.

## Undo and redo
hard | 12 | command, stack
part: Command: an action you can keep

Write a class `Editor` that keeps a number, starting at 0. `apply(n)` adds n. `undo()` takes back the last change, `redo()` does again what was taken back last. Both give `false` if there is nothing to do. After a new `apply`, nothing can be redone any more. `value()` gives the number. In C#: `Apply`, `Undo`, `Redo`, `Value`.

```cpp given
#include <vector>
```
```cpp head
class Editor {
public:
    void apply(int n);
    bool undo();
    bool redo();
    int value() const;
};
```
```cpp tests
Editor e;
e.undo() == false
e.apply(5);
e.apply(3);
e.undo() == true
e.value() == 5
e.redo() == true
e.value() == 8
e.redo() == false
e.undo();
e.undo();
e.value() == 0
e.apply(7);
e.redo() == false
e.value() == 7
e.undo() == true
e.undo() == false
```
```cs head
public class Editor
{
    public void Apply(int n) { ... }
    public bool Undo() { ... }
    public bool Redo() { ... }
    public int Value { get; }
}
```
```cs tests
var e = new Editor();
e.Undo() == false
e.Apply(5);
e.Apply(3);
e.Undo() == true
e.Value == 5
e.Redo() == true
e.Value == 8
e.Redo() == false
e.Undo();
e.Undo();
e.Value == 0
e.Apply(7);
e.Redo() == false
e.Value == 7
e.Undo() == true
e.Undo() == false
```

### Question
Undo needs the last change that was done. Redo needs the last one that was undone. Which structure gives you "the last one", and how many of them do you need?

### Logic
1. Two stacks: `done` and `undone`.
2. `apply`: add, push onto `done`, and empty `undone`.
3. `undo`: move the top from `done` to `undone`, and subtract it.
4. `redo`: the other way round, and add it.

### Code
```cpp
class Editor {
    std::vector<int> done_, undone_;
    int value_ = 0;

public:
    void apply(int n) {
        value_ += n;
        done_.push_back(n);
        undone_.clear();
    }

    bool undo() {
        if (done_.empty()) return false;
        int n = done_.back();
        done_.pop_back();
        undone_.push_back(n);
        value_ -= n;
        return true;
    }

    bool redo() {
        if (undone_.empty()) return false;
        int n = undone_.back();
        undone_.pop_back();
        done_.push_back(n);
        value_ += n;
        return true;
    }

    int value() const { return value_; }
};
```
```cs
public class Editor
{
    readonly Stack<int> done = new(), undone = new();
    public int Value { get; private set; }

    public void Apply(int n)
    {
        Value += n;
        done.Push(n);
        undone.Clear();
    }

    public bool Undo()
    {
        if (!done.TryPop(out int n)) return false;
        undone.Push(n);
        Value -= n;
        return true;
    }

    public bool Redo()
    {
        if (!undone.TryPop(out int n)) return false;
        done.Push(n);
        Value += n;
        return true;
    }
}
```
The commands here are just numbers, because every action is an addition. With different kinds of actions, each one becomes an object with `run` and `undo`. The two stacks stay the same.

## What the log is good for
easy | 4 | command
kind: choice
part: Command: an action you can keep

A trading program stores every order as a command object in a file before it is carried out. What does that make possible? Pick every one that is right.

```choices
+ After a crash, the state can be built again by running the commands from the start | The file holds everything that happened, in order
+ A mistake can be replayed on a test computer | The same commands lead to the same state
- The commands run faster than normal function calls | Writing them down costs time
- The program needs no tests any more | A stored mistake is still a mistake
```

### Question
What do you know about the past if all actions are there in the right order?

### Logic
1. The start state plus all actions gives today's state.
2. That works after a crash, and also on another computer.

### Code
Databases do exactly this with their log. The idea has a name of its own, event sourcing.

## A limit around the sender
medium | 8 | decorator
part: Decorator and adapter: the same face, or another one

`Sender` promises `send(quantity)`, which says whether the order was taken. Write `Limited`, a decorator that is made with another sender and a limit. It passes orders on until the total of all **taken** quantities would go above the limit. Such an order is refused with `false`, and the inner sender does not see it. In C#: `ISender` and `Send`.

```cpp given
#include <vector>

class Sender {
public:
    virtual ~Sender() = default;
    virtual bool send(int quantity) = 0;
};
class TestSender : public Sender {
public:
    std::vector<int> seen;
    bool answer = true;
    bool send(int quantity) override { seen.push_back(quantity); return answer; }
};
```
```cpp head
class Limited : public Sender {
public:
    Limited(Sender& inner, int limit);
    bool send(int quantity) override;
};
```
```cpp tests
TestSender t;
Limited l(t, 100);
l.send(60) == true
l.send(50) == false
t.seen == {60}
l.send(40) == true
l.send(1) == false
TestSender no;
no.answer = false;
Limited m(no, 100);
m.send(80) == false
no.answer = true;
m.send(100) == true
```
```cs given
public interface ISender
{
    bool Send(int quantity);
}
public class TestSender : ISender
{
    public List<int> Seen = [];
    public bool Answer = true;
    public bool Send(int quantity) { Seen.Add(quantity); return Answer; }
}
```
```cs head
public class Limited : ISender
{
    public Limited(ISender inner, int limit) { ... }
    public bool Send(int quantity) { ... }
}
```
```cs tests
var t = new TestSender();
var l = new Limited(t, 100);
l.Send(60) == true
l.Send(50) == false
t.Seen == [60]
l.Send(40) == true
l.Send(1) == false
var no = new TestSender { Answer = false };
var m = new Limited(no, 100);
m.Send(80) == false
no.Answer = true;
m.Send(100) == true
```

### Question
When does a quantity count towards the total: when it is passed on, or when the inner sender says yes?

### Logic
1. Keep the inner sender, the limit and the total used so far.
2. If total plus quantity is above the limit, refuse without asking inside.
3. Otherwise ask inside. Only if it says yes, add the quantity to the total.

### Code
```cpp
class Limited : public Sender {
    Sender& inner_;
    int limit_, used_ = 0;

public:
    Limited(Sender& inner, int limit) : inner_(inner), limit_(limit) {}

    bool send(int quantity) override {
        if (used_ + quantity > limit_ || !inner_.send(quantity)) return false;
        used_ += quantity;
        return true;
    }
};
```
```cs
public class Limited(ISender inner, int limit) : ISender
{
    int used;

    public bool Send(int quantity)
    {
        if (used + quantity > limit || !inner.Send(quantity)) return false;
        used += quantity;
        return true;
    }
}
```
The last check finds the subtle mistake: an order that was refused inside must not use up the limit.
