---
title: Classes, records and structs
about: Objects that protect their own rules, data that compares by value, and what a copy is
minutes: 35
---
A trading program is full of things that belong together: an order with its fills, a quote with bid and ask. C# gives you three ways to build such a type. The choice decides who may change it, when two of them are equal, and whether `b = a` makes a copy. The last point causes some of the hardest bugs to see.

| Word | In plain words |
|---|---|
| object | One thing made from a class: this order, not orders in general |
| property | A value of an object that you read like a variable, with rules about who may set it |
| constructor | The code that runs when an object is made with `new` |
| reference | The address of an object. Two variables can hold the same address |

## A class guards its rules

```cs run fails
var order = new Order("AAPL", 100);
order.Fill(60);
Console.WriteLine($"{order.Symbol}: {order.Left} left");
order.Fill(60);

class Order
{
    public string Symbol { get; }
    public int Quantity { get; }
    public int Filled { get; private set; }
    public int Left => Quantity - Filled;

    public Order(string symbol, int quantity)
    {
        if (quantity <= 0) throw new ArgumentOutOfRangeException(nameof(quantity));
        Symbol = symbol;
        Quantity = quantity;
    }

    public void Fill(int n)
    {
        if (n <= 0 || n > Left) throw new InvalidOperationException($"cannot fill {n}, only {Left} left");
        Filled += n;
    }
}
```
```out
AAPL: 40 left
Unhandled exception. InvalidOperationException: cannot fill 60, only 40 left
   at line 22
   at line 4
```

- `public` means everybody may use it, `private` means only the class itself.
- `{ get; }` is a property that is set once, in the constructor. `{ get; private set; }` can be read by everybody and changed only inside the class.
- `Left => ...` is worked out each time it is read, so it can never be out of date.
- `throw` stops the method with an error. An order can now never be filled more than its quantity, because the only way to change `Filled` leads through `Fill`.
- In a file with statements at the top, the types come at the end.

## Records: data with a value

Many types only carry data. A `record` writes the boring parts for you: constructor, properties, comparison and a readable text.

```cs run
var a = new Quote("AAPL", 190.10m, 190.14m);
var b = new Quote("AAPL", 190.10m, 190.14m);
Console.WriteLine(a);
Console.WriteLine($"{a == b}, {ReferenceEquals(a, b)}");

var later = a with { Bid = 190.12m };
Console.WriteLine($"{later.Bid} {a.Bid} {later.Mid}");

record Quote(string Symbol, decimal Bid, decimal Ask)
{
    public decimal Mid => (Bid + Ask) / 2;
}
```
```out
Quote { Symbol = AAPL, Bid = 190.10, Ask = 190.14, Mid = 190.12 }
True, False
190.12 190.10 190.13
```

- Two records are equal if all their values are equal. For a class, `==` only asks whether it is the same object.
- The properties of a record cannot be changed after it was made. `with` makes a new record with some values changed. The old one stays as it was, so nobody who still holds it gets a surprise.

> Equal means that each value is equal. A `List` inside a record is compared as an object, so two records with two lists that hold the same things are **not** equal.

## Copy or same object

This is the difference between `class` and `struct`:

```cs run
var c1 = new BoxClass { Value = 1 };
var c2 = c1;
c2.Value = 99;
Console.WriteLine($"class:  {c1.Value} {c2.Value}");

var s1 = new BoxStruct { Value = 1 };
var s2 = s1;
s2.Value = 99;
Console.WriteLine($"struct: {s1.Value} {s2.Value}");

class BoxClass { public int Value; }
struct BoxStruct { public int Value; }
```
```out
class:  99 99
struct: 1 99
```

- A variable of a class type holds a **reference**. `c2 = c1` copies the address, and both names mean one object. Methods get the address too, so they can change the caller's object.
- A variable of a struct type holds the **value itself**. `s2 = s1` copies everything. `int`, `decimal`, `DateTime` and tuples are structs too.

`record` alone is a class. `record struct` is a struct with the same comforts. For small values such as a price in ticks, `readonly record struct` is the best choice: no object on the heap, comparison by value, and no way to change it by accident.

A struct that can be changed is a trap, because you often hold a copy without noticing:

```cs run
var levels = new List<Level> { new Level { Size = 100 } };
levels[0].Add(50);
Console.WriteLine(levels[0].Size);

struct Level
{
    public int Size;
    public void Add(int n) => Size += n;
}
```
```out
100
```

`levels[0]` hands out a copy, `Add` changes the copy, and the copy is gone. So: small, never changing values are structs. Everything with a life of its own is a class.

## Names instead of numbers

An `enum` is a type with a few named values:

```cs run
Side side = Side.Sell;
Console.WriteLine($"{side} {(int)side}");
Console.WriteLine(Signed(side, 100));
Console.WriteLine(default(Side));

int Signed(Side side, int quantity) => side switch
{
    Side.Buy => quantity,
    Side.Sell => -quantity,
    _ => throw new ArgumentOutOfRangeException(nameof(side), side, "unknown side"),
};

enum Side { None, Buy, Sell }
```
```out
Sell 2
-100
None
```

The names stand for 0, 1, 2 and so on. A variable that nobody has set is 0. That is why the first name here is `None`: with `Buy` at the first place, a forgotten side would silently be a buy.

`static` means that something belongs to the type and not to one object, such as `Math.Max` or a counter for all orders.

# Practice

## Who changed my order
easy | 4 | references, structs
kind: trace
part: Copy or same object

What does this print?

```cs trace
var a = new Lot { Size = 10 };
var b = a;
Double(b);
Console.WriteLine($"{a.Size} {b.Size}");

int size = a.Size;
size += 5;
Console.WriteLine($"{a.Size} {size}");

void Double(Lot lot) => lot.Size *= 2;
class Lot { public int Size; }
```
```out
20 20
20 25
```

### Question
How many `Lot` objects are there? And what does the line `int size = a.Size` copy?

### Logic
1. There is only one `new`, so there is one object. `a`, `b` and `lot` are three names for it.
2. `Double` changes this object, so both names show 20.
3. `int` is a value. `size` gets a copy of the 20, and adding 5 changes only the copy.

### Code
If a method should not change what it gets, use a type that cannot be changed, such as a record. That is better than a comment that asks nicely.

## Equal or the same
easy | 4 | records, equality
kind: choice
part: Records: data with a value

`record Fill(string Symbol, int Quantity);` and `class Trade { public string Symbol = ""; public int Quantity; }`. Which statement is true?

```choices
- Two `Trade` objects with the same symbol and quantity are equal with `==` | A class compares the reference. Two objects are two different ones.
+ Two `Fill` records with the same symbol and quantity are equal with `==` | A record compares value by value.
- A `Fill` can be changed with `fill.Quantity = 5` | Its properties can only be set when it is made. Use `with`.
- `fill with { Quantity = 5 }` changes `fill` | It makes a new record. `fill` stays as it was.
```

### Question
What does `==` look at for a class, and what for a record? And which operations change an existing record?

### Logic
1. Class: is it the same object? Record: are all values the same?
2. A positional record has properties that are set once.
3. `with` always makes something new.

### Code
This makes records good keys for a dictionary: `new Dictionary<Fill, int>()` finds a key that is equal, not only the same object. For a class you would have to write `Equals` and `GetHashCode` yourself.

## A quote that answers questions
easy | 6 | records, properties
part: Records: data with a value

Write a record `Quote` with `Symbol` (string), `Bid` and `Ask` (decimal), and three properties: `Mid` is the middle, `Spread` is ask minus bid, and `IsCrossed` is true if the bid is above the ask.

```cs starter
public record Quote(string Symbol, decimal Bid, decimal Ask)
{
    public decimal Mid => 0m;
    public decimal Spread => 0m;
    public bool IsCrossed => false;
}
```
```cs tests
var q = new Quote("AAPL", 190.10m, 190.14m);
q.Mid == 190.12m
q.Spread == 0.04m
q.IsCrossed == false
(q with { Bid = 190.20m }).IsCrossed == true
(q with { Bid = 190.14m }).IsCrossed == false  // locked is not crossed
(q with { Ask = 190.20m }).Mid == 190.15m  // worked out again for the new quote
```

### Question
All three can be worked out from `Bid` and `Ask`. Should they be stored, or worked out when somebody asks?

### Logic
1. `Mid` is the sum of both, divided by 2.
2. `Spread` is a subtraction, `IsCrossed` a comparison.
3. Write them with `=>`. Then `with` can never leave an old value behind.

### Code
```cs
public record Quote(string Symbol, decimal Bid, decimal Ask)
{
    public decimal Mid => (Bid + Ask) / 2;
    public decimal Spread => Ask - Bid;
    public bool IsCrossed => Bid > Ask;
}
```
With `public decimal Mid { get; } = (Bid + Ask) / 2;` the value is stored once. `with` copies stored values, so the new quote would show the old middle. The last check finds this.

## The order that was filled twice
easy | 6 | classes, rules
kind: bug
part: A class guards its rules

An exchange sometimes sends the same fill message again. `Filled` was once larger than `Quantity`, and the position was wrong. The class should refuse such a fill with an `InvalidOperationException` and change nothing. Click the wrong line, then fix it.

```cs buggy
public class Order(int quantity)
{
    public int Quantity { get; } = quantity;
    public int Filled { get; private set; }

    public void Fill(int n)
    {
        if (n <= 0) throw new ArgumentOutOfRangeException(nameof(n));
        if (Filled > Quantity) throw new InvalidOperationException("overfilled"); //!bug
        Filled += n;
    }
}
```
```cs tests
var o = new Order(100);
o.Fill(60);
o.Filled == 60
Throws<InvalidOperationException>(() => o.Fill(60))
o.Filled == 60  // nothing changed
o.Fill(40);
o.Filled == 100  // exactly full is allowed
Throws<InvalidOperationException>(() => o.Fill(1))
Throws<ArgumentOutOfRangeException>(() => o.Fill(0))
```

### Question
At the moment of the check, does `Filled` contain the new fill already?

### Logic
1. The check looks at the old state. With 60 of 100 it is always fine.
2. The question must be: would the order be overfilled **after** this fill?
3. Compare `Filled + n` with `Quantity`, before anything is changed.

### Code
```cs
public class Order(int quantity)
{
    public int Quantity { get; } = quantity;
    public int Filled { get; private set; }

    public void Fill(int n)
    {
        if (n <= 0) throw new ArgumentOutOfRangeException(nameof(n));
        if (Filled + n > Quantity) throw new InvalidOperationException("overfilled");
        Filled += n;
    }
}
```
`class Order(int quantity)` is a primary constructor: the parameters stand behind the name of the class. It saves lines when the constructor only stores values.

## A position with an average price
medium | 11 | classes, decimal
part: A class guards its rules

Write a class `Position` with `Buy(quantity, price)` and `Sell(quantity, price)`, and the properties `Quantity`, `AveragePrice` and `RealizedPnl`.

- A buy changes the average price: it is what you paid for all shares you hold, divided by their number.
- A sell does not change the average price. It adds (price minus average price) times quantity to `RealizedPnl`.
- Selling more than you hold throws an `InvalidOperationException`.
- When the position is 0, the average price is 0.

```cs starter
public class Position
{
    public int Quantity { get; private set; }
    public decimal AveragePrice { get; private set; }
    public decimal RealizedPnl { get; private set; }

    public void Buy(int quantity, decimal price)
    {
    }

    public void Sell(int quantity, decimal price)
    {
    }
}
```
```cs tests
var p = new Position();
p.Buy(100, 10m);
p.Buy(100, 12m);
p.Quantity == 200
p.AveragePrice == 11m
p.Sell(50, 15m);
p.RealizedPnl == 200m  // 50 shares, 4 above the average
p.AveragePrice == 11m  // a sell does not change it
Throws<InvalidOperationException>(() => p.Sell(151, 20m))
p.Quantity == 150
p.Sell(150, 10m);
p.RealizedPnl == 50m
p.AveragePrice == 0m
p.Buy(10, 7m);
p.AveragePrice == 7m  // the old trades do not count any more
```

### Question
Before a buy you hold some shares at the old average. What did all of them cost together, before and after?

### Logic
1. Cost before: `Quantity * AveragePrice`. The new shares cost `quantity * price`.
2. New average: both costs together, divided by the new number of shares. Work it out before you change `Quantity`, or keep the old number.
3. Sell: check first. Then add the profit, reduce the quantity, and set the average to 0 if nothing is left.

### Code
```cs
public class Position
{
    public int Quantity { get; private set; }
    public decimal AveragePrice { get; private set; }
    public decimal RealizedPnl { get; private set; }

    public void Buy(int quantity, decimal price)
    {
        decimal cost = Quantity * AveragePrice + quantity * price;
        Quantity += quantity;
        AveragePrice = cost / Quantity;
    }

    public void Sell(int quantity, decimal price)
    {
        if (quantity > Quantity) throw new InvalidOperationException($"cannot sell {quantity}, only {Quantity} held");
        RealizedPnl += (price - AveragePrice) * quantity;
        Quantity -= quantity;
        if (Quantity == 0) AveragePrice = 0m;
    }
}
```
Many systems store the total cost instead of the average, because a division can leave a rounding error that grows with every trade.

## The fill that got lost
medium | 6 | structs, lists
kind: bug
part: Copy or same object

`FillFirst` should add `n` to the filled quantity of the first order in the list. It compiles and runs, and nothing changes. Click the line that is the cause, then fix it.

```cs buggy
public struct OpenOrder //!bug
{
    public int Quantity;
    public int Filled;
    public void Fill(int n) => Filled += n;
}

public static class Book
{
    public static void FillFirst(List<OpenOrder> orders, int n)
    {
        orders[0].Fill(n);
    }
}
```
```cs tests
var orders = new List<OpenOrder> { new OpenOrder { Quantity = 100 }, new OpenOrder { Quantity = 50 } };
Book.FillFirst(orders, 30);
orders[0].Filled == 30
Book.FillFirst(orders, 30);
orders[0].Filled == 60
orders[1].Filled == 0
```

### Question
What does `orders[0]` hand out, the order in the list or a copy? What decides that?

### Logic
1. `OpenOrder` is a struct, so the list hands out a copy of the value.
2. `Fill` changes the copy, which nobody keeps.
3. An order has a life: it is created, filled and closed. That is a class, not a value. One word fixes it.

### Code
```cs
public class OpenOrder
{
    public int Quantity;
    public int Filled;
    public void Fill(int n) => Filled += n;
}

public static class Book
{
    public static void FillFirst(List<OpenOrder> orders, int n)
    {
        orders[0].Fill(n);
    }
}
```
If it has to stay a struct for speed, take the copy, change it and put it back: `var o = orders[0]; o.Fill(n); orders[0] = o;`. With an array, `orders[0].Fill(n)` works directly, because an array hands out the place itself and not a copy.

## Class, record or record struct
easy | 4 | design
kind: match
part: Copy or same object
labels: class | record | readonly record struct

Which kind of type fits?

```pairs
An order that is filled step by step over minutes => class | It has a life of its own, and everybody must see the same state.
A message from the exchange that is read once and passed on => record | It never changes, and equal content means equal message.
A price as a number of ticks, used millions of times => readonly record struct | It is one small number. An object on the heap for each would be waste.
The connection to a database => class | There is one connection, not a value that can be copied.
The daily settings of a strategy, with 15 values => record | Data that does not change. As a struct, 15 values would be copied at every call.
A pair of row and column in a grid => readonly record struct | Two small numbers, compared by value.
```

### Question
Three questions decide: does it change over time? Do two with the same content mean the same? Is it small, about 16 bytes or less?

### Logic
1. It changes, or there is exactly one of it: class.
2. It is data and does not change: record.
3. It is data and very small: readonly record struct.

### Code
If you are not sure, take a record for data and a class for everything else. Change it to a struct when a measurement shows that the objects are a problem.

## Prices in ticks
medium | 9 | record struct, operators
part: Copy or same object

Write a `readonly record struct Price(long Ticks)` for a market where one tick is 0.01. It needs

- `Price.From(decimal)`, a static method that throws an `ArgumentException` if the value is not a whole number of ticks
- `ToDecimal()`
- the operator `price + n`, which moves the price by `n` ticks
- the operator `price - price`, which gives the distance in ticks as a `long`

```cs starter
public readonly record struct Price(long Ticks)
{
    public static Price From(decimal value) => new Price(0);
    public decimal ToDecimal() => 0m;
    public static Price operator +(Price p, int n) => p;
    public static long operator -(Price a, Price b) => 0;
}
```
```cs tests
Price.From(190.25m) == new Price(19025)
Price.From(190.25m).ToDecimal() == 190.25m
Price.From(190.25m) + 3 == Price.From(190.28m)
Price.From(10m) + -1 == Price.From(9.99m)
Price.From(190.25m) - Price.From(190.20m) == 5L
Throws<ArgumentException>(() => Price.From(190.255m))
new HashSet<Price> { Price.From(1m), Price.From(1.00m) }.Count == 1  // equal by value
```

### Question
A value of 190.25 is how many ticks? And how can you tell that 190.255 is not a whole number of them?

### Logic
1. Ticks are the value times 100.
2. Cut the fraction with `decimal.Truncate` and compare. If something was cut, the value was not on a tick.
3. Back: divide the ticks by `100m`. With `100` you would get a whole number division.
4. The operators work on `Ticks`.

### Code
```cs
public readonly record struct Price(long Ticks)
{
    public static Price From(decimal value)
    {
        decimal ticks = value * 100m;
        if (ticks != decimal.Truncate(ticks)) throw new ArgumentException($"{value} is not on a tick", nameof(value));
        return new Price((long)ticks);
    }
    public decimal ToDecimal() => Ticks / 100m;
    public static Price operator +(Price p, int n) => new Price(p.Ticks + n);
    public static long operator -(Price a, Price b) => a.Ticks - b.Ticks;
}
```
`price + price` does not compile, because nobody defined it. That is a feature: adding two prices is almost always a mistake.

## The forgotten side
easy | 3 | enums
kind: choice
part: Names instead of numbers

`enum Side { Buy, Sell }`. A message without a side arrives, and the program reads it into an order object whose `Side` nobody sets. What is the side of this order?

```choices
- It has no side, reading it throws an error | An enum is a number inside. It always has a value.
+ `Buy` | The first name stands for 0, and 0 is what a value has before somebody sets it.
- `null` | An enum is a value type and cannot be null, unless you write `Side?`.
- The compiler refuses the program | It does not notice, because a value that was never set is legal here.
```

### Question
Which number does a field have that nobody has set, and which name belongs to this number?

### Logic
1. Numbers start as 0, and an enum is a number.
2. The first name of an enum stands for 0, unless you write other numbers.
3. So the first name should never be a real choice.

### Code
Write `enum Side { None, Buy, Sell }` or `enum Side { Buy = 1, Sell = 2 }`, and refuse everything else when a message is read: `Enum.IsDefined(side)`.

## Signed quantity
easy | 5 | enums, switch
part: Names instead of numbers

Write `Exposure(side, quantity, price)`: positive for a buy, negative for a sell. Every other side throws an `ArgumentOutOfRangeException`. The enum is given.

```cs given
public enum Side { None, Buy, Sell }
```
```cs starter
decimal Exposure(Side side, int quantity, decimal price)
{
    return quantity * price;
}
```
```cs tests
Exposure(Side.Buy, 100, 10.5m) == 1050m
Exposure(Side.Sell, 100, 10.5m) == -1050m
Throws<ArgumentOutOfRangeException>(() => Exposure(Side.None, 100, 10.5m))
Throws<ArgumentOutOfRangeException>(() => Exposure((Side)7, 100, 10.5m))  // a number without a name
```

### Question
There are two good cases and "everything else". Can an enum variable hold a number that has no name?

### Logic
1. Yes, `(Side)7` is allowed. So the last case has to catch everything.
2. Use a `switch` expression with `Side.Buy`, `Side.Sell` and `_`.
3. In the `_` branch, throw.

### Code
```cs
decimal Exposure(Side side, int quantity, decimal price) => side switch
{
    Side.Buy => quantity * price,
    Side.Sell => -quantity * price,
    _ => throw new ArgumentOutOfRangeException(nameof(side), side, "unknown side"),
};
```
`if (side == Side.Buy) ... else ...` would count a missing side as a sell. In trading code, "else" should never mean "probably the other one".
