---
title: Values, types and methods
about: The first C# programs: fixed types, exact prices, methods, decisions and loops
minutes: 30
---
C# is the main language of .NET. Trading firms use it for the programs around the fast core: order entry, risk checks, trader screens, reports, and often the services that talk to SQL Server. If you know a little Python or C++, most of it will look familiar. This module gives you the base: values, types, methods, decisions and loops.

| Word | In plain words |
|---|---|
| .NET | The platform: a runtime that runs your program, plus a large library |
| compiler | Reads your code before it runs and refuses it if types do not fit |
| IL | What the compiler writes: instructions for .NET, not for one processor |
| JIT | The part of the runtime that turns IL into machine code while the program runs |
| method | A function. In C# the word is method |

## A first program

```cs run
string symbol = "AAPL";
int quantity = 100;
decimal price = 190.25m;

Console.WriteLine($"{symbol}: {quantity} x {price} = {quantity * price}");
Console.WriteLine($"Rounded: {quantity * price:N0}");
```
```out
AAPL: 100 x 190.25 = 19025.00
Rounded: 19,025
```

- Every variable has a type, written in front of the name. Every statement ends with `;`.
- `Console.WriteLine` prints a line.
- `$"..."` is an interpolated string, like an f-string in Python. After the colon stands a format: `F2` means two decimals, `N0` means no decimals and commas between the thousands.

On your own computer you would type `dotnet new console` to make a project and `dotnet run` to start it. Here you only press Run.

## Types are fixed

A variable keeps its type for its whole life. The compiler checks this before anything runs:

```cs run fails
int quantity = 100;
quantity = "two hundred";
Console.WriteLine(quantity);
```
```out
line 2: Cannot implicitly convert type 'string' to 'int'. (CS0029)
```

Nothing was printed, not even an earlier line, because the program never started. In Python the same mistake would wait until somebody runs that line.

| Type | Holds | Example |
|---|---|---|
| `int` | whole numbers up to about 2.1 billion | `100` |
| `long` | whole numbers up to about 9 quintillion | `5_000_000_000` |
| `double` | numbers with a fraction, not exact | `0.1` |
| `decimal` | numbers with a fraction, exact in base ten | `0.1m` |
| `bool` | `true` or `false` | `price > 100` |
| `string` | text | `"AAPL"` |
| `char` | one character | `'B'` |

If the type is clear from the right side, you may write `var`. The variable still has a fixed type, the compiler only fills it in:

```cs run
var side = 'B';
var filled = 40;
var limit = 101.5;
Console.WriteLine($"{side.GetType().Name} {filled.GetType().Name} {limit.GetType().Name}");
```
```out
Char Int32 Double
```

`Char`, `Int32` and `Double` are the full names that .NET uses for `char`, `int` and `double`.

## Numbers that surprise

```cs run
Console.WriteLine(7 / 2);
Console.WriteLine(7 / 2.0);
Console.WriteLine((double)7 / 2);
Console.WriteLine(0.1 + 0.2 == 0.3);
Console.WriteLine(0.1m + 0.2m == 0.3m);
Console.WriteLine((int)3.99);
```
```out
3
3.5
3.5
False
True
3
```

- Two whole numbers give a whole number. The rest is cut off, as in C++. This is the most common mistake for people who come from Python.
- One `double` is enough to get a fraction. `(double)7` turns the 7 into a `double` first. This is called a **cast**.
- `double` stores fractions in base two, so 0.1 is only almost 0.1. `decimal` stores them in base ten. Put an `m` behind the number. Prices, fees and money are `decimal` in most C# code. Statistics and models use `double`, because it is many times faster.
- A cast to `int` cuts, it does not round.

C# turns an `int` into a `long`, a `double` or a `decimal` by itself. It never mixes `double` and `decimal`: you must say which one you want.

## Methods

```cs run
decimal Notional(int quantity, decimal price)
{
    return quantity * price;
}

decimal Fee(decimal notional, decimal rate = 0.0005m) => notional * rate;

decimal value = Notional(200, 50.10m);
Console.WriteLine(value);
Console.WriteLine(Fee(value));
Console.WriteLine(Fee(value, rate: 0.001m));
```
```out
10020.00
5.010000
10.02000
```

- The type in front of the name is the type of the result. A method that gives nothing back has the type `void`.
- Each parameter has a type and a name.
- `=> expression` is the short form for a method that only returns one expression.
- `rate = 0.0005m` is a default. `rate: 0.001m` names the parameter in the call, which is good for readers.

Look at the outputs: 50.10 has two decimals, so the product has two. `decimal` remembers how many decimals it had.

A method can give back several values at once. The brackets make a **tuple**:

```cs run
(double low, double high) Range(double a, double b) => a < b ? (a, b) : (b, a);

var (low, high) = Range(101.5, 99.25);
Console.WriteLine($"{low} to {high}");
```
```out
99.25 to 101.5
```

`condition ? x : y` gives `x` if the condition is true and `y` otherwise.

## Decisions and loops

```cs run
double[] closes = [100.0, 101.5, 101.5, 99.8, 102.3];

double best = closes[0];
foreach (double close in closes)
{
    if (close > best) best = close;
}
Console.WriteLine($"High {best}, {closes.Length} days");

for (int i = 1; i < closes.Length; i++)
{
    string move = (closes[i] - closes[i - 1]) switch
    {
        > 0 => "up",
        < 0 => "down",
        _ => "flat",
    };
    Console.Write($"{move} ");
}
```
```out
High 102.3, 5 days
up flat down up
```

- `double[]` is an array of doubles. Its length never changes. The first element has the index 0, and `closes.Length` is the number of elements.
- `foreach` goes through the values. `for` gives you the index, which you need to look at the day before.
- A `switch` expression compares a value with patterns from top to bottom and gives back the first one that fits. `_` means everything else.
- `&&` is and, `||` is or, `!` is not.

> The comparisons `==` and `!=` work on strings too, and compare the text. That is different from Java.

# Practice

## Find what the compiler refuses
easy | 3 | types, compiler
kind: match
part: Types are fixed
labels: compiles | refused

Which lines does the compiler accept?

```pairs
long total = 5; => compiles | Every int fits into a long, so C# converts it by itself.
int lots = 2.5; => refused | A fraction would be lost. You would have to write (int)2.5 to say that you want this.
var price = 10.5m; => compiles | The m makes it a decimal, and var takes this type over.
decimal fee = 0.1; => refused | 0.1 without an m is a double, and a double does not turn into a decimal by itself.
string s = 'B'; => refused | Single quotes make a char. A string needs double quotes.
bool big = 5 > 3; => compiles | A comparison gives a bool.
```

### Question
For every line, ask: which type does the right side have, and does it fit into the type on the left without losing anything?

### Logic
1. Find the type of the right side: `2.5` is a `double`, `10.5m` is a `decimal`, `'B'` is a `char`.
2. A small whole number type fits into a larger one.
3. Everything that could lose something needs a cast, and `double` and `decimal` never mix by themselves.

### Code
The rule behind all six lines: conversions that are always safe happen silently, conversions that may lose something must be written down.

## What var really does
easy | 2 | var, types
kind: choice
part: Types are fixed

A colleague writes `var quantity = 100;` and later `quantity = 99.5;`. What happens?

```choices
- It works, `var` can hold any type | That would be `dynamic`, a different and rarely used keyword.
- It runs and stores 99 | C# never cuts off a fraction without a cast.
+ It does not compile | `var` took the type `int` from the 100, and 99.5 is a double.
- It stops with an error when that line runs | The compiler finds it earlier, so the program never starts.
```

### Question
Which type did `quantity` get in the first line, and can it change afterwards?

### Logic
1. `var` asks the compiler to fill in the type of the right side. Here that is `int`.
2. From then on the variable is an ordinary `int`.

### Code
Use `var` when the reader can see the type at once. Write the type when they cannot.

## Read the first program
easy | 3 | printing, formats
kind: trace
part: A first program

What does this print?

```cs trace
int lots = 3;
int size = 50;
decimal price = 2.5m;
Console.WriteLine($"{lots} lots");
Console.WriteLine($"{lots * size}");
Console.WriteLine($"{lots * size * price:F2}");
```
```out
3 lots
150
375.00
```

### Question
Everything inside `{ }` is worked out first and then put into the text. What does `F2` do with the result?

### Logic
1. The first line is the value and the word.
2. 3 times 50 is 150.
3. 150 times 2.5 is 375, and `F2` always shows two decimals.

### Code
`F2` changes only the text. The number itself keeps all its digits.

## Write a ticket line
easy | 5 | strings, formats
part: A first program

Write `Ticket(side, quantity, symbol, price)`. It returns a text like `BUY 1,500 AAPL @ 190.50`: the quantity with commas between the thousands, the price with two decimals.

```cs starter
string Ticket(string side, int quantity, string symbol, decimal price)
{
    return "";
}
```
```cs tests
Ticket("BUY", 1500, "AAPL", 190.5m) == "BUY 1,500 AAPL @ 190.50"
Ticket("SELL", 20, "MSFT", 401m) == "SELL 20 MSFT @ 401.00"
Ticket("BUY", 1000000, "F", 12.345m) == "BUY 1,000,000 F @ 12.35"  // the price is rounded for the eye
```

### Question
You need one interpolated string with four values. Two of them need a format behind a colon.

### Logic
1. Start with `$"` and put the four names in `{ }` in the right order.
2. `N0` puts commas between the thousands and shows no decimals.
3. `F2` shows two decimals.

### Code
```cs
string Ticket(string side, int quantity, string symbol, decimal price)
{
    return $"{side} {quantity:N0} {symbol} @ {price:F2}";
}
```
Formats depend on the language settings of the computer: a German server prints `1.500` and `190,50`. The module about money and time shows how to fix the setting.

## The fill rate that is always zero
easy | 5 | integer division, casts
kind: bug
part: Numbers that surprise

`FillRate` should say which part of an order is filled, 0.4 for 40 of 100. The report shows 0 for every open order. Click the wrong line, then fix it.

```cs buggy
double FillRate(int filled, int quantity)
{
    if (quantity == 0) return 0;
    double rate = filled / quantity; //!bug
    return rate;
}
```
```cs tests
FillRate(40, 100) == 0.4
FillRate(1, 3) == 1.0 / 3
FillRate(100, 100) == 1.0
FillRate(0, 100) == 0.0
FillRate(0, 0) == 0.0  // no division by zero
```

### Question
The result is stored in a `double`. But what are the types of the two numbers that are divided?

### Logic
1. `filled` and `quantity` are both `int`, so the division is a whole number division: 40 / 100 is 0.
2. Only afterwards the 0 becomes a `double`. That is too late.
3. Turn one of the two into a `double` before the division.

### Code
```cs
double FillRate(int filled, int quantity)
{
    if (quantity == 0) return 0;
    double rate = (double)filled / quantity;
    return rate;
}
```
`(double)(filled / quantity)` would still be wrong: the brackets divide first and convert afterwards.

## Three divisions
easy | 3 | integer division, casts
kind: trace
part: Numbers that surprise

What does this print?

```cs trace
Console.WriteLine(9 / 4);
Console.WriteLine(9 / 4.0);
Console.WriteLine((int)(9 / 4.0 + 0.5));
Console.WriteLine(9 % 4);
```
```out
2
2.25
2
1
```

### Question
Look at the types first. Where is a `double` involved? `%` gives the rest of a division, as in Python.

### Logic
1. Two whole numbers: the fraction is cut.
2. One `double`: you get the fraction.
3. 2.25 + 0.5 is 2.75, and the cast cuts it to a whole number.
4. 9 is 2 times 4 and a rest of 1.

### Code
For negative numbers C# and Python differ. `-9 / 4` is `-2` in C# and `-9 // 4` is `-3` in Python, and `-9 % 4` is `-1` in C# and `3` in Python.

## Fee with a minimum
easy | 6 | methods, decimal, default values
part: Methods

Write `Commission(quantity, price, rate, minimum)`: the fee is quantity times price times rate, but never less than the minimum. If the caller gives no `rate`, it is 0.0005. If they give no `minimum`, it is 1.00. The starter has the wrong defaults.

```cs starter
decimal Commission(int quantity, decimal price, decimal rate = 0m, decimal minimum = 0m)
{
    return 0m;
}
```
```cs tests
Commission(1000, 50m, 0.001m, 1m) == 50m
Commission(10, 5m, 0.001m, 1m) == 1m  // 0.05 is below the minimum
Commission(1000, 50m) == 25m  // both defaults
Commission(10, 5m, minimum: 0.02m) == 0.025m
```

### Question
There are two parts: the defaults belong in the list of parameters, and the minimum is a comparison of two numbers.

### Logic
1. Correct the two values behind the `=` signs.
2. Work out the fee.
3. Return the larger one of the fee and the minimum. `Math.Max` does this for two numbers.

### Code
```cs
decimal Commission(int quantity, decimal price, decimal rate = 0.0005m, decimal minimum = 1m)
{
    decimal fee = quantity * price * rate;
    return Math.Max(fee, minimum);
}
```
Parameters with a default must stand at the end. The default is copied into the program that calls the method, so if a library changes a default, its users must be compiled again.

## Low and high of a day
medium | 7 | methods, tuples, loops
part: Methods

Write `HighLow(prices)`. It returns the highest and the lowest price as a tuple `(high, low)`. The array has at least one price. Do it with one loop, without `Max()` and `Min()`.

```cs starter
(double high, double low) HighLow(double[] prices)
{
    return (0, 0);
}
```
```cs tests
HighLow([101.0, 99.5, 103.2, 100.0]) == (103.2, 99.5)
HighLow([50.0]) == (50.0, 50.0)
HighLow([-1.0, -3.0, -2.0]) == (-1.0, -3.0)  // a spread can be negative
HighLow([5.0, 4.0]).low == 4.0
```

### Question
Before the loop you need two variables to remember the best values so far. What should they start with?

### Logic
1. Start both with the first price, not with 0. With 0 the low of positive prices would never change, and the high of negative ones neither.
2. Go through all prices.
3. If one is higher than the high, remember it. If it is lower than the low, remember that.
4. Return both in brackets.

### Code
```cs
(double high, double low) HighLow(double[] prices)
{
    double high = prices[0], low = prices[0];
    foreach (double p in prices)
    {
        if (p > high) high = p;
        if (p < low) low = p;
    }
    return (high, low);
}
```
The names in the tuple are for readers: `HighLow(x).low` is clearer than `HighLow(x).Item2`, which works too.

## Count the up days
easy | 5 | loops, arrays
part: Decisions and loops

Write `CountUpDays(closes)`: on how many days was the close higher than on the day before?

```cs starter
int CountUpDays(double[] closes)
{
    return 0;
}
```
```cs tests
CountUpDays([100.0, 101.0, 100.5, 102.0]) == 2
CountUpDays([100.0, 100.0, 100.0]) == 0  // equal is not up
CountUpDays([1.0, 2.0, 3.0, 4.0]) == 3
CountUpDays([100.0]) == 0
CountUpDays([]) == 0
```

### Question
A day needs its neighbour, so you need the index. Which is the first day that has a day before it?

### Logic
1. Start a counter at 0.
2. Let `i` run from 1 to the last index.
3. If `closes[i]` is greater than `closes[i - 1]`, add 1.
4. Return the counter. With no or one close the loop never runs, so this works by itself.

### Code
```cs
int CountUpDays(double[] closes)
{
    int up = 0;
    for (int i = 1; i < closes.Length; i++)
    {
        if (closes[i] > closes[i - 1]) up++;
    }
    return up;
}
```
If you start at 0, `closes[-1]` stops the program with an `IndexOutOfRangeException`. In Python the same mistake silently takes the last element.

## Name the spread
medium | 6 | switch, patterns
part: Decisions and loops

Write `SpreadKind(bid, ask)`. It returns

- `"crossed"` if the ask is below the bid
- `"locked"` if both are equal
- `"tight"` if the spread is at most 0.02
- `"wide"` otherwise

```cs starter
string SpreadKind(decimal bid, decimal ask)
{
    return "";
}
```
```cs tests
SpreadKind(100.00m, 100.01m) == "tight"
SpreadKind(100.00m, 100.02m) == "tight"  // exactly on the limit
SpreadKind(100.00m, 100.03m) == "wide"
SpreadKind(100.00m, 100.00m) == "locked"
SpreadKind(100.01m, 100.00m) == "crossed"
```

### Question
All four cases depend on one number, the ask minus the bid. In which order do you have to test?

### Logic
1. Work out the spread.
2. Below 0 is crossed, 0 is locked.
3. Then `<= 0.02m` is tight. The patterns are tried from top to bottom, so the first two must stand above this one.
4. Everything else is wide.

### Code
```cs
string SpreadKind(decimal bid, decimal ask)
{
    return (ask - bid) switch
    {
        < 0m => "crossed",
        0m => "locked",
        <= 0.02m => "tight",
        _ => "wide",
    };
}
```
With `double` the test on the limit is luck: 100.02 - 100.00 comes out a little below 0.02, and 100.04 - 100.02 a little above. That is the reason why prices are `decimal`, or whole numbers of ticks.
