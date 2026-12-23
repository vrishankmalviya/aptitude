---
title: Interfaces, delegates and generics
about: Swap parts without touching the rest: fee models, signals, buffers and price events
minutes: 35
---
A backtest should run with any strategy, a report with any fee model, a buffer with any type of value. C# has three tools for "any": an interface for a part that can be swapped, a delegate for a single method that can be passed around, and generics for a type that is decided later. This module shows each of them on something you will build at work.

| Word | In plain words |
|---|---|
| interface | A list of methods that a class promises to have. No code, only the promise |
| delegate | A type for methods. A variable of this type holds a method |
| lambda | A small method written in place: `x => x * 2` |
| generic | With a type left open, filled in by the user: `List<int>`, `List<Order>` |
| event | A list of methods that are called when something happens |

## A promise without code

```cs run
IFeeModel[] models = [new FlatFee(2.50m), new RateFee(0.0002m)];
foreach (IFeeModel m in models)
    Console.WriteLine($"{m.GetType().Name}: {m.Fee(1000, 50m)}");

interface IFeeModel
{
    decimal Fee(int quantity, decimal price);
}

class FlatFee(decimal amount) : IFeeModel
{
    public decimal Fee(int quantity, decimal price) => amount;
}

class RateFee(decimal rate) : IFeeModel
{
    public decimal Fee(int quantity, decimal price) => quantity * price * rate;
}
```
```out
FlatFee: 2.50
RateFee: 10.0000
```

- `class FlatFee : IFeeModel` promises to have everything the interface lists. If a method is missing, it does not compile.
- The loop only knows `IFeeModel`. Which code runs is decided by the real object, while the program runs. A new fee model needs no change in the loop.
- By habit, the names of interfaces start with `I`.

Classes can also inherit code from another class. The base class marks a method as `virtual` (may be replaced) or `abstract` (must be replaced), the child writes `override`:

```cs run
Order[] orders = [new Order(), new StopOrder()];
foreach (Order o in orders) Console.WriteLine(o.Describe());

class Order { public virtual string Describe() => "order"; }
class StopOrder : Order { public override string Describe() => "stop " + base.Describe(); }
```
```out
order
stop order
```

Prefer interfaces and small classes that use each other. Deep trees of inheritance are hard to change: every class in the tree depends on all classes above it.

## Methods as values

`Func<A, B>` is a method that takes an A and returns a B. The last type is always the result. `Action<A>` takes an A and returns nothing.

```cs run
Func<double, double, double> spread = (bid, ask) => ask - bid;
Console.WriteLine(spread(99.5, 100));

double[] Map(double[] values, Func<double, double> change)
{
    var result = new double[values.Length];
    for (int i = 0; i < values.Length; i++) result[i] = change(values[i]);
    return result;
}

double factor = 10;
Console.WriteLine(string.Join(" ", Map([1, 2, 3], x => x * factor)));
```
```out
0.5
10 20 30
```

The lambda uses `factor`, which is a variable outside of it. It keeps the **variable**, not the value at that moment. This is called a closure, and it has a famous trap:

```cs run
var jobs = new List<Func<int>>();
for (int i = 0; i < 3; i++) jobs.Add(() => i);
foreach (var job in jobs) Console.Write($"{job()} ");

jobs.Clear();
foreach (int i in new[] { 0, 1, 2 }) jobs.Add(() => i);
foreach (var job in jobs) Console.Write($"{job()} ");
```
```out
3 3 3 0 1 2
```

A `for` loop has one variable `i` for all rounds, and it is 3 when the jobs run. A `foreach` makes a new variable for each round.

## Types that are filled in later

```cs run
var last = new Latest<decimal>();
last.Set(190.5m);
last.Set(191m);
Console.WriteLine($"{last.Value} after {last.Updates} updates");

Console.WriteLine(Middle(5, 1, 3));
Console.WriteLine(Middle("b", "c", "a"));

T Middle<T>(T a, T b, T c) where T : IComparable<T>
{
    T[] all = [a, b, c];
    Array.Sort(all);
    return all[1];
}

class Latest<T>
{
    public T? Value { get; private set; }
    public int Updates { get; private set; }
    public void Set(T value) { Value = value; Updates++; }
}
```
```out
191 after 2 updates
3
b
```

- `T` stands for a type. `Latest<decimal>` can only hold decimals, and the compiler knows it: no casts, no mistakes.
- `where T : IComparable<T>` is a constraint: only types that can be compared are allowed. Without it, the method could do almost nothing with a `T`.
- `where T : INumber<T>` allows all kinds of numbers and gives you `+`, `*` and `T.Zero`.

C++ templates look similar, but C# checks the generic code once, when it is written, and not for each use.

## Events

```cs run
var feed = new Feed();
Action<string, decimal> screen = (s, p) => Console.WriteLine($"screen: {s} {p}");
feed.PriceChanged += screen;
feed.PriceChanged += (s, p) => Console.WriteLine($"alert?  {p > 200m}");

feed.Publish("AAPL", 201m);
feed.PriceChanged -= screen;
feed.Publish("AAPL", 199m);

class Feed
{
    public event Action<string, decimal>? PriceChanged;
    public void Publish(string symbol, decimal price) => PriceChanged?.Invoke(symbol, price);
}
```
```out
screen: AAPL 201
alert?  True
alert?  False
```

- `+=` adds a method to the list, `-=` takes it off. Only the class itself can raise the event.
- `?.Invoke` is needed because an event without listeners is null.
- The listeners are called one after the other, on the thread of the one who raises the event. A slow listener slows down the feed, and an exception in one of them stops the rest.
- The feed holds a reference to every listener. A window that never does `-=` stays in memory as long as the feed lives. This is the most common memory leak in C#.

# Practice

## Which method runs
easy | 4 | interfaces, override
kind: trace
part: A promise without code

What does this print?

```cs trace
Strategy s = new Momentum();
Console.WriteLine(s.Name());
Console.WriteLine(s.Run());
Console.WriteLine(new Strategy().Run());

class Strategy
{
    public virtual string Name() => "base";
    public string Run() => $"run {Name()}";
}
class Momentum : Strategy { public override string Name() => "momentum"; }
```
```out
momentum
run momentum
run base
```

### Question
The variable has the type `Strategy`. The object is a `Momentum`. Which of the two decides what `Name()` does?

### Logic
1. For a `virtual` method the real object decides.
2. `Run` stands in the base class, but the `Name()` it calls is again the one of the real object.
3. `new Strategy()` is a real `Strategy`, so it says base.

### Code
In C# a method must be marked `virtual` before it can be replaced, as in C++. In Java and Python every method can be replaced.

## The cheapest broker
easy | 7 | interfaces
part: A promise without code

Two things are missing. Write the class `TieredFee`: up to 1,000 shares cost 0.01 each, and every share above costs 0.005. Then write `Cheapest`, which returns the smallest fee of all models for an order.

```cs given
public interface IFeeModel { decimal Fee(int quantity, decimal price); }
public class FlatFee(decimal amount) : IFeeModel { public decimal Fee(int quantity, decimal price) => amount; }
```
```cs starter
decimal Cheapest(List<IFeeModel> models, int quantity, decimal price)
{
    return 0m;
}

public class TieredFee : IFeeModel
{
    public decimal Fee(int quantity, decimal price) => 0m;
}
```
```cs tests
new TieredFee().Fee(500, 100m) == 5m
new TieredFee().Fee(1000, 100m) == 10m
new TieredFee().Fee(3000, 100m) == 20m  // 10 for the first 1,000 and 10 for the rest
Cheapest([new FlatFee(7m), new TieredFee()], 500, 100m) == 5m
Cheapest([new FlatFee(7m), new TieredFee()], 5000, 100m) == 7m
Cheapest([new FlatFee(3m)], 1, 1m) == 3m
```

### Question
`Cheapest` gets a list of promises. Does it need to know which classes stand behind them?

### Logic
1. `TieredFee`: split the quantity into a part up to 1,000 (`Math.Min`) and the rest above (`Math.Max` with 0).
2. `Cheapest`: remember the best fee so far. Start with `decimal.MaxValue`, or with the first model.
3. Call `Fee` on each model and keep the smaller one.

### Code
```cs
decimal Cheapest(List<IFeeModel> models, int quantity, decimal price)
{
    decimal best = decimal.MaxValue;
    foreach (IFeeModel m in models) best = Math.Min(best, m.Fee(quantity, price));
    return best;
}

public class TieredFee : IFeeModel
{
    public decimal Fee(int quantity, decimal price)
    {
        int first = Math.Min(quantity, 1000), rest = Math.Max(quantity - 1000, 0);
        return first * 0.01m + rest * 0.005m;
    }
}
```
In a test you can now use a fee model that always returns 0, without touching `Cheapest`. This is the main reason for interfaces in large programs.

## A counter in a closure
easy | 4 | closures
kind: trace
part: Methods as values

What does this print?

```cs trace
int limit = 10;
Func<int, bool> tooBig = q => q > limit;
Console.WriteLine(tooBig(15));
limit = 20;
Console.WriteLine(tooBig(15));

int calls = 0;
Action count = () => calls++;
count(); count();
Console.WriteLine(calls);
```
```out
True
False
2
```

### Question
Does the lambda remember the number 10, or the variable `limit`?

### Logic
1. It keeps the variable. With a limit of 10, 15 is too big.
2. After the change the same lambda sees 20, so 15 is fine.
3. `count` changes the variable outside of it, twice.

### Code
A closure is a small object on the heap that holds the shared variables. In code that runs millions of times this costs memory. `static x => x * 2` tells the compiler that a lambda may not use outside variables.

## All alerts have the same limit
medium | 6 | closures, loops
kind: bug
part: Methods as values

`BuildAlerts` should make one test per limit: the first says whether a price is above `limits[0]`, and so on. When the tests are used, the program stops with an `IndexOutOfRangeException`. Click the wrong line, then fix it.

```cs buggy
List<Func<decimal, bool>> BuildAlerts(decimal[] limits)
{
    var alerts = new List<Func<decimal, bool>>();
    for (int i = 0; i < limits.Length; i++)
    {
        alerts.Add(price => price > limits[i]); //!bug
    }
    return alerts;
}
```
```cs tests
var alerts = BuildAlerts([100m, 200m, 300m]);
alerts.Count == 3
alerts[0](150m) == true
alerts[1](150m) == false
alerts[1](250m) == true
alerts[2](300m) == false
```

### Question
When is `limits[i]` read: when the lambda is made, or when it is called? What is `i` then?

### Logic
1. The lambda is called after the loop. It keeps the variable `i`, which is 3 by then.
2. `limits[3]` does not exist.
3. Read the limit inside the loop into a variable of its own. Each round then has its own variable, and each lambda keeps its own.

### Code
```cs
List<Func<decimal, bool>> BuildAlerts(decimal[] limits)
{
    var alerts = new List<Func<decimal, bool>>();
    for (int i = 0; i < limits.Length; i++)
    {
        decimal limit = limits[i];
        alerts.Add(price => price > limit);
    }
    return alerts;
}
```
`foreach (decimal limit in limits)` solves it too. In Python a lambda in a loop has the same trap, and there also in a `for x in` loop.

## Any signal
medium | 9 | delegates, backtest
part: Methods as values

Write `Pnl(prices, signal)`. For each day `i` except the last, `signal(prices, i)` says how many shares to hold from the close of day `i` to the close of day `i + 1`. Return the total profit. The signal gets all prices and the index, and it is its own duty not to look ahead.

```cs starter
decimal Pnl(decimal[] prices, Func<decimal[], int, int> signal)
{
    return 0m;
}
```
```cs tests
decimal[] p = [100m, 102m, 101m, 105m];
Pnl(p, (x, i) => 1) == 5m  // always hold one share
Pnl(p, (x, i) => 0) == 0m
Pnl(p, (x, i) => i > 0 && x[i] > x[i - 1] ? 10 : 0) == -10m  // bought after the rise to 102
Pnl(p, (x, i) => -1) == -5m
Pnl([100m], (x, i) => 1) == 0m
```

### Question
On which move does the decision of day `i` earn its money? And why is the last day left out?

### Logic
1. Let `i` run from 0 to the day before the last.
2. Ask the signal for the position of day `i`.
3. Add position times (`prices[i + 1] - prices[i]`).

### Code
```cs
decimal Pnl(decimal[] prices, Func<decimal[], int, int> signal)
{
    decimal total = 0m;
    for (int i = 0; i < prices.Length - 1; i++)
    {
        int position = signal(prices, i);
        total += position * (prices[i + 1] - prices[i]);
    }
    return total;
}
```
Handing over the whole array is an invitation to cheat: a signal could read `x[i + 1]`. A safer design gives it only the prices up to day `i`, for example as `ReadOnlySpan<decimal>`.

## Why not object
easy | 3 | generics
kind: choice
part: Types that are filled in later

Before generics existed, a list held `object`, and every value had to be cast when it was read. What is the main gain of `List<int>`?

```choices
- It can hold more elements than a list of `object` | Both have the same limit.
+ Wrong types do not compile, and numbers need no wrapper | A mistake is found before the program runs, and no object per number is needed.
- It sorts its elements by itself | A list keeps the order in which you add.
- It can be used by several threads at once | No, a list needs a lock for this, generic or not.
```

### Question
What could go wrong when you read a value back as `object`? And what does an `int` need to become an `object`?

### Logic
1. With `object`, a text in a list of numbers is found only when somebody casts it.
2. An `int` that is stored as `object` is packed into a small object on the heap. This is called boxing and costs time and memory.
3. `List<int>` avoids both.

### Code
Boxing still happens today when a struct is stored in a variable of type `object` or of an interface type. The module about memory measures it.

## The last n values
medium | 11 | generics, ring buffer
part: Types that are filled in later

Write `RingBuffer<T>`: it keeps the newest `capacity` values and forgets older ones. It never makes a new array after the constructor.

- `Add(value)` stores a value. If the buffer is full, it takes the place of the oldest.
- `Count` is the number of values it holds.
- `buffer[0]` is the newest value, `buffer[1]` the one before, and so on. An index outside of `0` to `Count - 1` throws an `ArgumentOutOfRangeException`.

```cs starter
public class RingBuffer<T>(int capacity)
{
    private readonly T[] items = new T[capacity];

    public int Count { get; private set; }

    public void Add(T value)
    {
    }

    public T this[int age] => items[0];
}
```
```cs tests
var r = new RingBuffer<int>(3);
r.Count == 0
Throws<ArgumentOutOfRangeException>(() => r[0])
r.Add(1); r.Add(2);
r.Count == 2
r[0] == 2
r[1] == 1
Throws<ArgumentOutOfRangeException>(() => r[2])  // there is room, but no value yet
r.Add(3); r.Add(4); r.Add(5);
r.Count == 3
new[] { r[0], r[1], r[2] } == [5, 4, 3]
Throws<ArgumentOutOfRangeException>(() => r[-1])
var s = new RingBuffer<string>(1);
s.Add("a"); s.Add("b");
s[0] == "b"
```

### Question
Think of the array as a circle. You need to know where the next value goes. How do you get from there to the newest value, and `age` steps further back?

### Logic
1. A field `next` is the place for the next value. `Add` writes there and moves it on: `next = (next + 1) % items.Length`.
2. `Count` grows until it reaches the capacity.
3. The newest value stands at `next - 1`, the one with a given age at `next - 1 - age`.
4. This can be negative. Add the length once before you take the rest: `(next - 1 - age + items.Length) % items.Length`. Because `age` is smaller than `Count`, once is enough.

### Code
```cs
public class RingBuffer<T>(int capacity)
{
    private readonly T[] items = new T[capacity];
    private int next;

    public int Count { get; private set; }

    public void Add(T value)
    {
        items[next] = value;
        next = (next + 1) % items.Length;
        if (Count < items.Length) Count++;
    }

    public T this[int age]
    {
        get
        {
            if (age < 0 || age >= Count) throw new ArgumentOutOfRangeException(nameof(age));
            return items[(next - 1 - age + items.Length) % items.Length];
        }
    }
}
```
`this[int age]` is an indexer: it lets you use square brackets on your own class. With `next == 0` and `age == Count - 1` the sum is `items.Length - 1 - age`, which is never negative, so one addition is enough.

## Tell me only when it changes
easy | 6 | events
part: Events

`Publish` raises the event for every message. Most messages repeat the old price. Change the class so that `PriceChanged` is raised only when the price of this symbol is new or different from the last one.

```cs starter
public class Feed
{
    public event Action<string, decimal>? PriceChanged;

    public void Publish(string symbol, decimal price)
    {
        PriceChanged?.Invoke(symbol, price);
    }
}
```
```cs tests
var log = new List<string>();
var feed = new Feed();
feed.Publish("AAPL", 1m);  // nobody listens yet
feed.PriceChanged += (s, p) => log.Add($"{s} {p}");
feed.Publish("AAPL", 1m);
log == []
feed.Publish("AAPL", 2m); feed.Publish("AAPL", 2m); feed.Publish("MSFT", 2m); feed.Publish("AAPL", 1m);
log == ["AAPL 2", "MSFT 2", "AAPL 1"]
```

### Question
What must the feed remember so that it can compare? One price, or one per symbol?

### Logic
1. A `Dictionary<string, decimal>` with the last price of each symbol.
2. If the symbol is known and the price is the same, return.
3. Store the new price, then raise the event.

### Code
```cs
public class Feed
{
    private readonly Dictionary<string, decimal> last = new();

    public event Action<string, decimal>? PriceChanged;

    public void Publish(string symbol, decimal price)
    {
        if (last.TryGetValue(symbol, out decimal old) && old == price) return;
        last[symbol] = price;
        PriceChanged?.Invoke(symbol, price);
    }
}
```
Store first, then raise. A listener may call `Publish` itself, and it should then see the new state.

## The window that never goes away
medium | 4 | events, memory leak
kind: choice
part: Events

Traders open and close price windows all day. Each window does `feed.PriceChanged += OnPrice;` when it opens. The feed lives as long as the program. In the evening the program uses 4 GB. What is the right fix?

```choices
- Call `GC.Collect()` when a window is closed | The feed still points at the window, so the collector may not remove it.
- Make the event `static` | Then it lives even longer, with the same list of listeners.
+ Do `feed.PriceChanged -= OnPrice;` when the window closes | Then nothing points at the window any more, and it can be removed.
- Set the window variable to `null` | Your variable is gone, but the reference in the feed remains.
```

### Question
The collector removes objects that nobody can reach any more. Who can still reach a closed window?

### Logic
1. `+=` stores a reference to the window in the feed.
2. The feed is alive, so everything it points at is alive too.
3. Only `-=` removes this reference.

### Code
It also costs time: every price is still sent to all the closed windows. A handler added as a lambda cannot be removed with a second, equal looking lambda. Keep it in a variable, as the example with `screen` does.

## Which tool for any
easy | 4 | design
kind: match
part: Types that are filled in later
labels: interface | delegate | generic | event

Which tool fits?

```pairs
A backtest should accept any function from prices to a position => delegate | It is a single method, so Func is enough.
An order can go to a real exchange or to a simulator, with send, cancel and status => interface | Several methods that belong together.
A cache should work for quotes, orders and names => generic | The same code for different types of values.
Ten parts of the program want to know when a trade happens => event | One source, many listeners.
A method that finds the largest element of any list => generic | The type is open, with the constraint that it can be compared.
The clock should be replaced by a fake one in tests => interface | The code depends on the promise, not on the real clock.
```

### Question
Ask what is open: one method, a group of methods, a type, or the number of listeners?

### Logic
1. One method: delegate. A group: interface.
2. Only the type of the values is different: generic.
3. Something happens, and others want to hear of it: event.

### Code
For the clock .NET has a ready class, `TimeProvider`, with a real and a fake version. You will meet it in the module about services and tests.
