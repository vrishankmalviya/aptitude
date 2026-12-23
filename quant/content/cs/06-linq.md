---
title: LINQ
about: Ask lists questions as you ask tables in SQL, and know when the work really happens
minutes: 35
---
LINQ turns loops over lists into short sentences: filter, change, group, sort, sum. If you know SQL, you know the ideas already. You also need to know when a query runs, because the two classic LINQ bugs come from there.

The examples use this list:

```cs given
record Trade(int Id, string Symbol, int Quantity, decimal Price, string Trader);

static class Data
{
    public static readonly List<Trade> Trades =
    [
        new(1, "AAPL", 100, 190m, "Mia"),
        new(2, "MSFT", 50, 400m, "Ben"),
        new(3, "AAPL", -40, 192m, "Mia"),
        new(4, "NVDA", 10, 900m, "Asha"),
        new(5, "MSFT", -50, 405m, "Mia"),
    ];
}
```

## Filter, change, collect

```cs run
List<string> big = Data.Trades
    .Where(t => t.Quantity * t.Price > 15_000m)
    .Select(t => $"{t.Symbol} {t.Quantity * t.Price}")
    .ToList();
Console.WriteLine(string.Join(", ", big));

Console.WriteLine(Data.Trades.Sum(t => t.Quantity * t.Price));
Console.WriteLine(Data.Trades.Count(t => t.Quantity < 0));
Console.WriteLine(Data.Trades.Any(t => t.Symbol == "TSLA"));
Console.WriteLine(Data.Trades.MaxBy(t => t.Price)?.Symbol);
Console.WriteLine(Data.Trades.First(t => t.Trader == "Mia").Id);
```
```out
AAPL 19000, MSFT 20000
20070
2
False
NVDA
1
```

- `Where` keeps the elements for which the lambda says true. `Select` turns each element into something else. `ToList` collects the result.
- `Sum`, `Count`, `Min`, `Max` and `Average` give one number. `Any` and `All` give a yes or no.
- `MaxBy` gives the element with the largest value, not the value.
- `First` throws if nothing fits. `FirstOrDefault` gives null instead, or 0 for a list of numbers, which is easily mistaken for a real 0.
- `Average`, `Min` and `Max` throw on an empty list of numbers. `Sum` gives 0.

| SQL | LINQ |
|---|---|
| `WHERE` | `Where` |
| `SELECT a, b` | `Select(x => new { x.A, x.B })` |
| `ORDER BY a, b DESC` | `OrderBy(x => x.A).ThenByDescending(x => x.B)` |
| `GROUP BY` | `GroupBy` |
| `HAVING` | `Where` after `GroupBy` |
| `JOIN` | `Join`, or a dictionary |
| `DISTINCT` | `Distinct`, `DistinctBy` |
| `OFFSET 10 FETCH NEXT 5` | `Skip(10).Take(5)` |

`new { ... }` without a name makes a small object with exactly these properties. It is called an anonymous type and is good for steps in between.

## Groups and lookups

```cs run
var perSymbol = Data.Trades
    .GroupBy(t => t.Symbol)
    .Select(g => new { Symbol = g.Key, Net = g.Sum(t => t.Quantity), Trades = g.Count() })
    .OrderByDescending(x => x.Trades)
    .ThenBy(x => x.Symbol, StringComparer.Ordinal);
foreach (var x in perSymbol) Console.WriteLine($"{x.Symbol} {x.Net} {x.Trades}");

Dictionary<int, Trade> byId = Data.Trades.ToDictionary(t => t.Id);
Console.WriteLine(byId[4].Symbol);

ILookup<string, Trade> byTrader = Data.Trades.ToLookup(t => t.Trader);
Console.WriteLine($"{byTrader["Mia"].Count()} {byTrader["Noor"].Count()}");
```
```out
AAPL 60 2
MSFT 0 2
NVDA 10 1
NVDA
3 0
```

- A group is a list with a `Key`. Everything you know from lists works on it.
- `OrderBy` keeps equal elements in their old order. `ThenBy` sorts them by a second value.
- `ToDictionary` needs a different key for every element and throws if one appears twice. That is often useful: duplicates are found.
- `ToLookup` is a dictionary with many values per key. A missing key gives an empty list.

To add information from a second list, make a dictionary of it first and look things up. It reads better than `Join`, and you decide what happens when there is no partner:

```cs run
var sector = new Dictionary<string, string> { ["AAPL"] = "tech", ["MSFT"] = "tech" };
var value = Data.Trades
    .GroupBy(t => sector.GetValueOrDefault(t.Symbol, "unknown"))
    .ToDictionary(g => g.Key, g => g.Sum(t => t.Quantity * t.Price));
foreach (var (name, sum) in value) Console.WriteLine($"{name} {sum}");
```
```out
tech 11070
unknown 9000
```

## Nothing happens until you ask

`Where` and `Select` do not work through the list. They only describe what to do. The work happens when somebody takes the elements: `foreach`, `ToList`, `Sum`, `Count`.

```cs run
var prices = new List<int> { 1, 2, 3 };
IEnumerable<int> large = prices.Where(p => { Console.Write($"[look at {p}]"); return p > 1; });
Console.WriteLine("the query is ready");
prices.Add(10);
Console.WriteLine($" sum {large.Sum()}");
Console.WriteLine($" count {large.Count()}");
```
```out
the query is ready
[look at 1][look at 2][look at 3][look at 10] sum 15
[look at 1][look at 2][look at 3][look at 10] count 3
```

Two things to see here:

- The 10 was added after the query was written, and it is part of the result.
- The work was done **twice**, once for the sum and once for the count. If the source is a database or a slow calculation, it is asked twice, and the two answers may not even belong together.

So when you need a result more than once, collect it with `ToList()`. A variable of type `IEnumerable<T>` is a recipe, a `List<T>` is the meal.

You can write such a recipe yourself. A method with `yield return` hands out one element at a time and continues when the next one is asked for:

```cs run
IEnumerable<decimal> Moves(IEnumerable<decimal> prices)
{
    decimal? before = null;
    foreach (decimal p in prices)
    {
        if (before is decimal b) yield return p - b;
        before = p;
    }
}
Console.WriteLine(string.Join(" ", Moves([100m, 102m, 101m]).Take(1)));
```
```out
2
```

## When not to use it

LINQ makes a few small objects per query and calls a lambda per element. For a report or a request this does not matter. In code that runs for every market data message it does: write the loop there. A later module measures the difference.

> A LINQ chain should read like a sentence. If you need a comment to explain it, a loop with good names is better.

# Practice

## Follow the chain
easy | 4 | linq
kind: trace
part: Filter, change, collect

What does this print?

```cs trace
int[] lots = [5, 1, 4, 2, 3];
Console.WriteLine(string.Join(" ", lots.Where(x => x > 2).Select(x => x * 10)));
Console.WriteLine(string.Join(" ", lots.OrderBy(x => x).Skip(1).Take(2)));
Console.WriteLine(lots.Any(x => x > 5));
Console.WriteLine(lots.Where(x => x > 5).Sum());
```
```out
50 40 30
2 3
False
0
```

### Question
Go through each chain from left to right and write down the list after every step.

### Logic
1. Larger than 2: 5, 4, 3, in their old order. Then times 10.
2. Sorted: 1 2 3 4 5. Without the first: 2 3 4 5. The first two of these.
3. Nothing is above 5.
4. The sum of nothing is 0.

### Code
`Where` never changes the order. If the order matters in your result, sort at the end and do not rely on the order of the source.

## VWAP in two lines
easy | 6 | linq, vwap
part: Filter, change, collect

Write `Vwap(trades, symbol)`: the sum of price times quantity divided by the sum of the quantities, only for this symbol. If there is no trade for it, return `null`.

```cs given
public record Trade(string Symbol, int Quantity, decimal Price);
```
```cs starter
decimal? Vwap(List<Trade> trades, string symbol)
{
    return 0m;
}
```
```cs tests
var t = new List<Trade> { new("AAPL", 100, 10m), new("MSFT", 5, 400m), new("AAPL", 300, 12m) };
Vwap(t, "AAPL") == 11.5m
Vwap(t, "MSFT") == 400m
Vwap(t, "TSLA") == null
Vwap([], "AAPL") == null
```

### Question
You need two sums over the same filtered list. What would the division do without any trade?

### Logic
1. Filter by symbol and collect with `ToList()`, because you use the result more than once.
2. If the list is empty, return `null`.
3. Divide the one `Sum` by the other.

### Code
```cs
decimal? Vwap(List<Trade> trades, string symbol)
{
    var own = trades.Where(t => t.Symbol == symbol).ToList();
    if (own.Count == 0) return null;
    return own.Sum(t => t.Price * t.Quantity) / own.Sum(t => t.Quantity);
}
```
`Average(t => t.Price)` would give 11: it counts every trade the same, no matter how large it was.

## From SQL to LINQ
easy | 4 | linq, sql
kind: match
part: Filter, change, collect
labels: Where | Select | GroupBy | OrderBy | Any

Which LINQ method does the work of this piece of SQL?

```pairs
WHERE quantity > 100 => Where | It keeps rows, or elements, that fit.
SELECT symbol, price * quantity AS value => Select | It turns each row into something new.
GROUP BY symbol => GroupBy | One group per key.
HAVING COUNT(*) > 5 => Where | A Where after GroupBy. A group is an element like any other.
IF EXISTS (SELECT 1 FROM trades WHERE symbol = 'TSLA') => Any | It stops at the first hit. Counting all of them to compare with 0 would be waste.
ROW_NUMBER() is not needed, only the sorted list => OrderBy | Sort, then take what you need with Take.
```

### Question
What does each line do to the rows: keep some, change them, put them together, sort them, or only ask whether there is one?

### Logic
1. Keep: Where. Also after grouping.
2. Change: Select. Together: GroupBy.
3. Only yes or no: Any.

### Code
Entity Framework, the database library of .NET, translates LINQ into SQL. Then the filter runs in the database, and only the result travels to your program.

## First or nothing
medium | 5 | linq, default values
kind: choice
part: Filter, change, collect

`decimal price = quotes.Where(q => q.Symbol == symbol).Select(q => q.Price).FirstOrDefault();` and then an order is sent at this price. Which statement is right?

```choices
- It throws if the symbol is missing, so the order is not sent | That is `First`. `FirstOrDefault` does not throw.
- The compiler warns, because the price may be null | A `decimal` cannot be null, so there is nothing to warn about.
+ If the symbol is missing, the price is 0 and nothing tells you | The default of a decimal is 0, which looks like a price.
- If there are two quotes it throws | That is `Single`. `FirstOrDefault` takes the first one.
```

### Question
What is "default" for a decimal, and can the next line see the difference to a real price?

### Logic
1. For a class the default is null, for numbers it is 0.
2. A price of 0 goes on into the order.
3. Take the quote instead of the price: `quotes.FirstOrDefault(q => ...)` gives `Quote?`, and the compiler makes you look at the null.

### Code
Another way is `.Select(q => (decimal?)q.Price).FirstOrDefault()`. Then missing is null and 0 is 0.

## Groups in order
easy | 4 | groupby
kind: trace
part: Groups and lookups

What does this print?

```cs trace
string[] fills = ["B 10", "A 5", "B 20", "C 1", "A 5"];
var groups = fills.GroupBy(f => f[0]).Select(g => new { g.Key, Sum = g.Sum(f => int.Parse(f[2..])) });
Console.WriteLine(string.Join(", ", groups.Select(g => $"{g.Key}={g.Sum}")));
Console.WriteLine(groups.OrderBy(g => g.Sum).ThenBy(g => g.Key).First().Key);
Console.WriteLine(groups.Where(g => g.Sum > 9).Count());
```
```out
B=30, A=10, C=1
C
2
```

### Question
What is the key of each group? In which order do the groups come, if nobody sorts them?

### Logic
1. The key is the first character. `f[2..]` is the text from index 2, the number.
2. In LINQ to lists, the groups come in the order in which their key was first seen: B, A, C.
3. The sums are 30, 10 and 1. The smallest belongs to C.
4. Two sums are above 9.

### Code
In SQL there is no such order: without `ORDER BY` the groups come as the database likes. Do not carry the habit over.

## The most traded symbols
medium | 8 | groupby, orderby
part: Groups and lookups

Write `Top(trades, n)`: the `n` symbols with the largest volume, as a list of `(symbol, volume)`. Volume is the sum of the absolute quantities, a sell counts like a buy. Equal volumes are sorted by symbol, A before Z.

```cs given
public record Trade(string Symbol, int Quantity, decimal Price);
```
```cs starter
List<(string symbol, int volume)> Top(List<Trade> trades, int n)
{
    return [];
}
```
```cs tests
var t = new List<Trade> { new("MSFT", 100, 1m), new("AAPL", -80, 1m), new("AAPL", 50, 1m), new("NVDA", 100, 1m), new("F", 5, 1m) };
Top(t, 1) == [("AAPL", 130)]
Top(t, 3) == [("AAPL", 130), ("MSFT", 100), ("NVDA", 100)]
Top([.. t.AsEnumerable().Reverse()], 3) == [("AAPL", 130), ("MSFT", 100), ("NVDA", 100)]  // another order of the trades
Top(t, 10).Count == 4
Top([], 3) == []
```

### Question
Say it as a sentence: group by symbol, make a pair of symbol and volume, sort by two things, take n, collect. Each part is one method.

### Logic
1. `GroupBy(t => t.Symbol)`.
2. `Select` with a tuple: the key, and the sum of `Math.Abs(t.Quantity)`.
3. `OrderByDescending` for the volume, `ThenBy` for the symbol with `StringComparer.Ordinal`.
4. `Take(n)`, then `ToList()`.

### Code
```cs
List<(string symbol, int volume)> Top(List<Trade> trades, int n)
{
    return trades
        .GroupBy(t => t.Symbol)
        .Select(g => (symbol: g.Key, volume: g.Sum(t => Math.Abs(t.Quantity))))
        .OrderByDescending(x => x.volume)
        .ThenBy(x => x.symbol, StringComparer.Ordinal)
        .Take(n)
        .ToList();
}
```
`Take` does not mind if there are fewer elements. `StringComparer.Ordinal` compares the characters by number and is the same on every computer. The default follows the language settings.

## Bars from ticks
hard | 13 | groupby, bars
part: Groups and lookups

Write `Bars(ticks)`. It builds one bar per minute from ticks that are sorted by time. A bar has the start of the minute, the first, highest, lowest and last price, and the sum of the sizes. Minutes without a tick have no bar.

```cs given
public record Tick(DateTime Time, decimal Price, int Size);
public record Bar(DateTime Start, decimal Open, decimal High, decimal Low, decimal Close, int Volume);
```
```cs starter
List<Bar> Bars(IEnumerable<Tick> ticks)
{
    return [];
}
```
```cs tests
DateTime At(int h, int m, int s) => new DateTime(2026, 3, 2, h, m, s);
var ticks = new List<Tick> { new(At(9, 30, 0), 100m, 10), new(At(9, 30, 20), 103m, 5), new(At(9, 30, 59), 101m, 1), new(At(9, 31, 0), 99m, 7), new(At(9, 33, 5), 98m, 2), new(At(9, 33, 6), 98.5m, 2) };
var bars = Bars(ticks);
bars.Count == 3
bars[0] == new Bar(At(9, 30, 0), 100m, 103m, 100m, 101m, 16)
bars[1] == new Bar(At(9, 31, 0), 99m, 99m, 99m, 99m, 7)  // exactly 9:31:00 belongs to the new minute
bars[2] == new Bar(At(9, 33, 0), 98m, 98.5m, 98m, 98.5m, 4)
Bars([]).Count == 0
Bars([new(At(9, 30, 1), 1m, 1), new(At(10, 30, 1), 2m, 1)]).Count == 2  // the same minute of another hour
```

### Question
Which key do all ticks of one minute have in common? The minute number 30 alone is not enough. And how do you get the first and the last tick of a group?

### Logic
1. Cut the time down to the minute: `new DateTime(t.Time.Year, t.Time.Month, t.Time.Day, t.Time.Hour, t.Time.Minute, 0)`. Shorter: `t.Time.AddTicks(-(t.Time.Ticks % TimeSpan.TicksPerMinute))`.
2. Group by it. Inside a group the elements keep their order, so `First()` is the open and `Last()` the close.
3. `Max`, `Min` and `Sum` give the rest.

### Code
```cs
List<Bar> Bars(IEnumerable<Tick> ticks)
{
    return ticks
        .GroupBy(t => t.Time.AddTicks(-(t.Time.Ticks % TimeSpan.TicksPerMinute)))
        .Select(g => new Bar(g.Key, g.First().Price, g.Max(t => t.Price), g.Min(t => t.Price), g.Last().Price, g.Sum(t => t.Size)))
        .ToList();
}
```
This goes through each group several times and keeps all ticks in memory. For a day of data of one symbol that is fine. A live feed needs a loop that updates one bar.

## The query that sees the future
easy | 4 | deferred execution
kind: trace
part: Nothing happens until you ask

What does this print?

```cs trace
var list = new List<int> { 1, 2, 3 };
var query = list.Where(x => x > 1);
var copy = list.Where(x => x > 1).ToList();
list.Add(9);
list.Remove(2);
Console.WriteLine(string.Join(" ", query));
Console.WriteLine(string.Join(" ", copy));
```
```out
3 9
2 3
```

### Question
Which of the two has worked through the list before it was changed?

### Logic
1. `query` is only a description. It runs in the line that prints it, and sees the list as it is then: 1, 3, 9.
2. `copy` was collected at once, when the list was 1, 2, 3.

### Code
If a method returns an `IEnumerable<T>`, its user cannot see which of the two it is. Return a list if the result is ready, and the question does not come up.

## The report that reads the file twice
medium | 7 | multiple enumeration
kind: bug
part: Nothing happens until you ask

`Summary` gets trades from a source that reads a large file line by line. The method is far too slow, and once the count and the sum did not fit together, because the file had grown in between. The source must be read only once. Click the line where it goes wrong, then fix it.

```cs buggy
(int count, long volume, int largest) Summary(IEnumerable<int> quantities)
{
    var valid = quantities.Where(q => q > 0); //!bug
    if (!valid.Any()) return (0, 0, 0);
    int count = valid.Count();
    long volume = valid.Sum(q => (long)q);
    return (count, volume, valid.Max());
}
```
```cs tests
int reads = 0;
IEnumerable<int> File(params int[] rows) { reads++; foreach (int r in rows) yield return r; }
Summary(File(5, -1, 20, 0, 7)) == (3, 32, 20)
reads == 1  // the file was read once
Summary(File()) == (0, 0, 0)
Summary(File(-5)) == (0, 0, 0)
Summary(File(1)) == (1, 1, 1)
Summary([2_000_000_000, 2_000_000_000]) == (2, 4_000_000_000L, 2_000_000_000)
```

### Question
How often does this method go through `valid`? What does `valid` hold, numbers or a description?

### Logic
1. `Any`, `Count`, `Sum` and `Max` each start from the beginning. The file is opened four times.
2. Collect the numbers once with `ToList()`. After that all questions go to the list in memory.

### Code
```cs
(int count, long volume, int largest) Summary(IEnumerable<int> quantities)
{
    var valid = quantities.Where(q => q > 0).ToList();
    if (valid.Count == 0) return (0, 0, 0);
    int count = valid.Count;
    long volume = valid.Sum(q => (long)q);
    return (count, volume, valid.Max());
}
```
If the file is too large for the memory, write one loop that counts, adds and compares at the same time. Tools for code review warn about "possible multiple enumeration". Take it seriously.

## Where LINQ does not belong
medium | 3 | performance
kind: choice
part: When not to use it

In which of these places should a LINQ chain be replaced by a plain loop?

```choices
- In a report that sums the 5,000 trades of a day | It runs in far less than a millisecond, once a day.
- In a web request that sorts 50 orders for a screen | The network takes a thousand times longer.
+ In the method that handles each of 200,000 price updates per second | Small objects for each message add up, and the garbage collector has to remove them.
- In a test that checks the result of a strategy | Tests should be easy to read, and LINQ is.
```

### Question
How often does the code run, and does anybody wait for it?

### Logic
1. A chain costs a few objects and a call per element. That is tiny, once.
2. Multiply by the number of runs per second. Only one of the four runs very often.

### Code
Measure before you rewrite. Often the slow part is somewhere else, for example a `First` over a list inside a loop, where a dictionary belongs.

## A moving average as a recipe
medium | 9 | yield, moving average
part: When not to use it

Write `MovingAverage(prices, n)` with a loop and `yield return`. It gives the average of the last `n` prices, for the first time when `n` prices have been seen. Keep only `n` prices in memory and do not add them all up again for each step. It has to work with a source that never ends.

```cs starter
IEnumerable<decimal> MovingAverage(IEnumerable<decimal> prices, int n)
{
    yield break;
}
```
```cs tests
MovingAverage([1m, 2m, 3m, 4m, 5m], 3) == [2m, 3m, 4m]
MovingAverage([5m, 7m], 1) == [5m, 7m]
MovingAverage([1m, 2m], 3).Count() == 0
IEnumerable<decimal> Endless() { decimal p = 0m; while (true) yield return p++; }
MovingAverage(Endless(), 2).Take(3) == [0.5m, 1.5m, 2.5m]  // only as much is read as is needed
```

### Question
When the window moves by one, which price comes in and which one goes out? What happens to the sum?

### Logic
1. Keep the sum and a `Queue<decimal>` with the prices in the window.
2. A new price: put it into the queue and add it to the sum.
3. If the queue holds more than `n`, take the oldest out and subtract it.
4. If it holds exactly `n`, `yield return sum / n`.

### Code
```cs
IEnumerable<decimal> MovingAverage(IEnumerable<decimal> prices, int n)
{
    var window = new Queue<decimal>();
    decimal sum = 0m;
    foreach (decimal p in prices)
    {
        window.Enqueue(p);
        sum += p;
        if (window.Count > n) sum -= window.Dequeue();
        if (window.Count == n) yield return sum / n;
    }
}
```
With `decimal` the running sum is exact. With `double` tiny errors pile up over millions of steps, so such code works the sum out again from time to time.
